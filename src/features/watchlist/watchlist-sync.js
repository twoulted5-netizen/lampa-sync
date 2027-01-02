import { resolveMediaIdentity } from '../../shared/media-identity-resolver.js';
import { simklEntryIdentity } from '../../providers/simkl/identity.js';

const COLLECTIONS = ['shows', 'movies', 'anime'];
const INITIAL_SYNC_REVISION = 6;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function canonicalSimklId(ids) {
  const value = ids?.simkl ?? ids?.simkl_id ?? null;
  return value === null || typeof value === 'undefined' || value === '' ? '' : String(value);
}

function mediaFromEntry(entry) {
  return entry?.movie || entry?.show || entry?.anime || null;
}

function linkIdentity(link, collection) {
  const ids = link?.ids || {};
  return {
    provider: { id: canonicalSimklId(ids) || null, collection },
    externalIds: Object.fromEntries(Object.entries(ids)
      .filter(([namespace, value]) => namespace !== 'simkl' && namespace !== 'simkl_id' && value !== null && typeof value !== 'undefined' && value !== '')
      .map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
    title: link?.title || '',
    year: Number.parseInt(link?.year, 10) || null,
    runtime: Number.parseFloat(link?.runtime || '') || null,
    mediaFormat: link?.lampa_collection === 'shows' ? 'tv' : 'movie'
  };
}

function linkMatchesEntry(link, entry, collection) {
  if (!link || link.collection !== collection) return false;
  const result = resolveMediaIdentity(linkIdentity(link, collection), [simklEntryIdentity(entry, collection)]);
  return result.state === 'resolved';
}

export function createWatchlistSyncFeature({
  library,
  watchlist,
  favorites,
  mediaResolver,
  activity = null,
  storage,
  logger = null,
  now = () => Date.now()
} = {}) {
  if (!library || typeof library.getCollections !== 'function') throw new TypeError('Simkl library repository is required');
  if (!watchlist || typeof watchlist.importFromProvider !== 'function') throw new TypeError('Watchlist service is required');
  if (!favorites || typeof favorites.get !== 'function') throw new TypeError('Lampa Favorites adapter is required');
  if (!mediaResolver || typeof mediaResolver.resolve !== 'function') throw new TypeError('Lampa media resolver is required');
  if (!storage || typeof storage.get !== 'function') throw new TypeError('Storage adapter is required');

  let started = false;
  let pollPromise = null;
  let lastPollAt = 0;
  let lastReport = null;

  function log(level, event, details = {}) {
    logger?.[level]?.('watchlist_sync.' + event, details);
  }

  function accountId() {
    try { return String(library.getAccountId() || ''); }
    catch { return ''; }
  }

  function saveCheckpoint(patch) {
    const state = watchlist.getLocalState();
    Object.assign(state, patch, { account_id: accountId() });
    watchlist.saveLocalState(state);
  }

  function entryKey(entry, collection) {
    const media = mediaFromEntry(entry);
    const simklId = canonicalSimklId(media?.ids || {});
    if (simklId) return collection + ':' + simklId;
    const ids = media?.ids || {};
    const external = Object.keys(ids).sort()
      .filter((key) => ids[key] !== null && typeof ids[key] !== 'undefined' && ids[key] !== '')
      .map((key) => key + ':' + String(ids[key])).join('|');
    return collection + ':' + external + ':' + normalizedTitle(media?.title || media?.name) + ':' + String(media?.year || '');
  }

  async function reconcileCollections(itemsByCollection) {
    const report = {
      imported: 0,
      alreadyPresent: 0,
      removed: 0,
      collisions: [],
      unresolved: [],
      failures: []
    };

    for (const collection of COLLECTIONS) {
      const items = Array.isArray(itemsByCollection[collection]) ? itemsByCollection[collection] : [];
      const state = watchlist.getLocalState();
      const linkedKeys = Object.keys(state.links || {}).filter((key) => state.links[key]?.collection === collection);

      for (const key of linkedKeys) {
        const link = watchlist.getLocalState().links?.[key];
        if (!link) continue;
        const matched = items.find((entry) => linkMatchesEntry(link, entry, collection));
        if (!matched) {
          try {
            const result = await watchlist.removeMissingLink(key);
            if (result.state === 'removed' || result.state === 'already-absent') report.removed += 1;
            else if (result.state === 'collision') report.collisions.push({ collection, key, reason: 'local-id-collision' });
            else if (result.state === 'failed') report.failures.push({ collection, key, status: Number(result.status) || 0, code: String(result.code || ''), message: String(result.message || 'watchlist removal failed').slice(0, 180) });
          } catch (error) {
            report.failures.push({ collection, key, status: Number(error?.status) || 0, code: String(error?.apiCode || error?.code || ''), message: String(error?.message || 'unknown').slice(0, 180) });
          }
        } else if (matched.status !== 'plantowatch') {
          try {
            const result = await watchlist.removeFromProvider(matched, collection);
            if (result.state === 'removed' || result.state === 'already-absent') report.removed += 1;
            else if (result.state === 'collision') report.collisions.push({ collection, key, reason: 'local-id-collision' });
            else if (result.state === 'failed') report.failures.push({ collection, key, status: Number(result.status) || 0, code: String(result.code || ''), message: String(result.message || 'provider removal failed').slice(0, 180) });
          } catch (error) {
            report.failures.push({
              collection,
              key,
              simklId: canonicalSimklId(mediaFromEntry(matched)?.ids || '') || null,
              status: Number(error?.status) || 0,
              code: String(error?.apiCode || error?.code || ''),
              message: String(error?.message || 'unknown').slice(0, 180)
            });
          }
        }
      }

      for (const entry of items) {
        if (entry?.status !== 'plantowatch') continue;
        try {
          const result = await watchlist.importFromProvider(
            entry,
            collection,
            () => mediaResolver.resolve(entry, collection, { candidates: items })
          );
          if (result.state === 'imported') report.imported += 1;
          else if (result.state === 'already-present' || result.state === 'already-linked') report.alreadyPresent += 1;
          else if (result.state === 'collision') {
            report.collisions.push({
              collection,
              simklId: canonicalSimklId(mediaFromEntry(entry)?.ids || '') || null,
              title: mediaFromEntry(entry)?.title || mediaFromEntry(entry)?.name || '',
              existing: result.existing,
              incoming: result.incoming
            });
          } else if (result.state === 'failed') report.failures.push({
            collection,
            simklId: canonicalSimklId(mediaFromEntry(entry)?.ids || '') || null,
            status: Number(result.status) || 0,
            code: String(result.code || ''),
            message: String(result.message || 'watchlist import failed').slice(0, 180)
          });
          else report.unresolved.push({
            collection,
            simklId: canonicalSimklId(mediaFromEntry(entry)?.ids || '') || null,
            title: mediaFromEntry(entry)?.title || mediaFromEntry(entry)?.name || '',
            state: result.state
          });
        } catch (error) {
          report.failures.push({
            collection,
            simklId: canonicalSimklId(mediaFromEntry(entry)?.ids || '') || null,
            status: Number(error?.status) || 0,
            code: String(error?.apiCode || error?.code || ''),
            message: String(error?.message || 'unknown').slice(0, 180)
          });
        }
      }
    }
    return report;
  }

  async function poll({ forceFull = false, refreshActivities = false } = {}) {
    if (!started) return { state: 'stopped' };
    if (!accountId()) return { state: 'disconnected' };
    if (pollPromise) return pollPromise;

    const task = (async () => {
      let items;
      let libraryError = null;
      try {
        items = await library.getCollections(COLLECTIONS, { forceFull, refreshActivities });
      } catch (error) {
        libraryError = error;
      }
      if (libraryError) {
        throw libraryError;
      }
      if (!accountId()) return { state: 'account-changed' };
      const report = await reconcileCollections(items);
      lastPollAt = now();
      lastReport = report;
      if (report.imported || report.removed) {
        try { activity?.refreshWatchLater?.(); }
        catch (error) {
          log('warn', 'later_view_refresh_failed', {
            message: String(error?.message || 'unknown').slice(0, 180)
          });
        }
      }
      saveCheckpoint({
        last_remote_sync_at: new Date(lastPollAt).toISOString(),
        last_remote_sync_account: accountId()
      });
      log(report.failures.length ? 'warn' : 'info', 'poll_complete', {
        forceFull,
        refreshActivities,
        imported: report.imported,
        removed: report.removed,
        collisions: report.collisions.length,
        unresolved: report.unresolved.length,
        failures: report.failures.length
      });
      return { state: 'complete', ...report };
    })();

    pollPromise = task;
    try {
      return await task;
    } catch (error) {
      log('warn', 'poll_failed', {
        status: Number(error?.status) || 0,
        code: String(error?.apiCode || error?.code || ''),
        message: String(error?.message || 'unknown').slice(0, 180)
      });
      return {
        state: 'failed',
        status: Number(error?.status) || 0,
        code: String(error?.apiCode || error?.code || ''),
        message: String(error?.message || 'unknown').slice(0, 180)
      };
    } finally {
      if (pollPromise === task) pollPromise = null;
    }
  }

  async function runInitialSync({ decisions = {} } = {}) {
    if (!accountId()) return { state: 'disconnected' };
    const state = watchlist.getLocalState();
    if (state.initial_sync_completed_at && Number(state.initial_sync_revision || 0) >= INITIAL_SYNC_REVISION) {
      return { state: 'already-completed', completedAt: state.initial_sync_completed_at };
    }

    const report = {
      uploaded: 0,
      unchanged: 0,
      conflicts: [],
      unresolved: [],
      failures: []
    };

    await library.getCollections(COLLECTIONS, { forceFull: true });
    const localCards = favorites.get('wath').slice();
    const toUpload = [];

    for (const card of localCards) {
      try {
        const current = await watchlist.getStatus(card);
        if (current.state === 'not-found') {
          toUpload.push(card);
          continue;
        }
        if (current.state === 'resolved' && current.status === 'plantowatch') {
          report.unchanged += 1;
          continue;
        }
        if (current.state === 'resolved') {
          const key = String(current.collection) + ':' + String(card.id ?? entryKey(current.entry, current.collection));
          const choice = decisions[key] || '';
          const conflict = {
            key,
            card,
            collection: current.collection,
            currentStatus: current.status,
            simklId: canonicalSimklId(current.item?.ids || {}) || null,
            title: current.item?.title || card.title || card.name || ''
          };
          if (choice === 'lampa') toUpload.push(card);
          else if (choice === 'simkl') await watchlist.removeFromLater(card);
          else report.conflicts.push(conflict);
          continue;
        }
        report.unresolved.push({
          card,
          state: current.state,
          reason: current.reason || 'identity-unresolved'
        });
      } catch (error) {
        report.failures.push({
          title: card?.title || card?.name || '',
          message: String(error?.message || 'unknown').slice(0, 180)
        });
      }
    }

    if (toUpload.length) {
      const uploadReport = await watchlist.setStatuses(toUpload, 'plantowatch', { force: true });
      report.uploaded += uploadReport.uploaded || 0;
      report.unchanged += uploadReport.unchanged || 0;
      report.conflicts.push(...(uploadReport.conflicts || []).map((conflict) => ({
        key: String(conflict.target?.collection || 'unknown') + ':' + String(conflict.card?.id ?? ''),
        card: conflict.card,
        collection: conflict.target?.collection || 'unknown',
        currentStatus: conflict.target?.status || 'unknown',
        simklId: canonicalSimklId(conflict.target?.item?.ids || {}) || null,
        title: conflict.target?.item?.title || conflict.card?.title || conflict.card?.name || ''
      })));
      report.unresolved.push(...(uploadReport.unresolved || []));
      report.failures.push(...(uploadReport.failed || []));
    }

    const refreshed = await library.getCollections(COLLECTIONS);
    const reverse = await reconcileCollections(refreshed);
    report.reverse = reverse;

    if (report.conflicts.length || report.unresolved.length || report.failures.length ||
        reverse.collisions.length || reverse.unresolved.length || reverse.failures.length) {
      log('warn', 'initial_sync_incomplete', {
        conflicts: report.conflicts.length,
        unresolved: report.unresolved.length,
        failures: report.failures.length
      });
      return { state: 'incomplete', ...report };
    }

    const completedAt = new Date(now()).toISOString();
    saveCheckpoint({
      initial_sync_completed_at: completedAt,
      initial_sync_revision: INITIAL_SYNC_REVISION
    });
    log('info', 'initial_sync_complete', {
      uploaded: report.uploaded,
      unchanged: report.unchanged,
      imported: reverse.imported
    });
    return { state: 'complete', completedAt, ...report };
  }

  function start() {
    if (started) return;
    started = true;
  }

  function stop() {
    if (!started) return;
    started = false;
  }

  return Object.freeze({
    id: 'watchlist-sync-engine',
    syncParticipantId: 'watchlist-sync',
    syncOrder: 0,
    start,
    stop,
    poll,
    runInitialSync,
    getState: () => ({
      started,
      queuedPoll: null,
      lastPollAt,
      polling: Boolean(pollPromise),
      lastReport,
      last_successful_poll_at: lastPollAt ? new Date(lastPollAt).toISOString() : null
    }),
    shouldRetry(result) {
      if (!result || result.state === 'disconnected' || result.state === 'stopped') return false;
      if (result.state === 'failed') {
        const status = Number(result.status || result.error?.status) || 0;
        const code = String(result.code || result.error?.apiCode || result.error?.code || '');
        const message = String(result.message || result.error?.message || '');
        return status !== 429 && !/(user_limit_exceeded|rate[_ -]?limit(?:ed)?|quota)/i.test(code + ' ' + message) &&
          (status === 0 || status === 408 || status === 425 || status >= 500);
      }
      if (result.collisions?.length || result.unresolved?.length) return false;
      return Array.isArray(result.failures) && result.failures.some((failure) => {
        const status = Number(failure?.status) || 0;
        const signature = String(failure?.code || '') + ' ' + String(failure?.message || '');
        return !/(user_limit_exceeded|rate[_ -]?limit(?:ed)?|quota)/i.test(signature) &&
          (status === 0 || status === 408 || status === 425 || status >= 500);
      });
    }
  });
}
