import { resolveMediaIdentity } from '../../shared/media-identity-resolver.js';
import { simklEntryIdentity } from '../../providers/simkl/identity.js';

const COLLECTIONS = ['shows', 'movies', 'anime'];
const FOCUS_REFRESH_MS = 15 * 60 * 1000;
const RETRY_DELAYS_MS = [15_000, 30_000, 60_000, 120_000, 240_000];
const INITIAL_SYNC_REVISION = 6;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function errorDetails(error) {
  return {
    status: Number(error?.status) || 0,
    code: String(error?.apiCode || error?.code || '').toLowerCase(),
    message: String(error?.message || '').toLowerCase()
  };
}

function isRateLimited(error) {
  const details = errorDetails(error);
  return details.status === 429 || /(?:user_limit_exceeded|rate[_ -]?limited|rate[_ -]?limit|quota)/i.test(
    details.code + ' ' + details.message
  );
}

function isTransient(error) {
  if (isRateLimited(error)) return false;
  const status = errorDetails(error).status;
  return status === 0 || status === 408 || status === 425 || status >= 500;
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
  playback,
  storage,
  auxiliaryPoll = null,
  logger = null,
  root = typeof window !== 'undefined' ? window : null,
  now = () => Date.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  focusIntervalMs = FOCUS_REFRESH_MS
} = {}) {
  if (!library || typeof library.getCollections !== 'function') throw new TypeError('Simkl library repository is required');
  if (!watchlist || typeof watchlist.importFromProvider !== 'function') throw new TypeError('Watchlist service is required');
  if (!favorites || typeof favorites.get !== 'function') throw new TypeError('Lampa Favorites adapter is required');
  if (!mediaResolver || typeof mediaResolver.resolve !== 'function') throw new TypeError('Lampa media resolver is required');
  if (activity && typeof activity.onChange !== 'function') throw new TypeError('Lampa activity adapter is invalid');
  if (!playback || typeof playback.onEvent !== 'function') throw new TypeError('Shared playback adapter is required');
  if (!storage || typeof storage.get !== 'function') throw new TypeError('Storage adapter is required');
  if (auxiliaryPoll !== null && typeof auxiliaryPoll !== 'function') throw new TypeError('Auxiliary poll callback is invalid');

  let started = false;
  let playerActive = false;
  let pendingPoll = false;
  let pollPromise = null;
  let trailingPollOptions = null;
  let startupTimer = null;
  let resumeTimer = null;
  let laterRefreshTimer = null;
  let laterViewActive = false;
  let unsubscribePlayback = null;
  let unsubscribeActivity = null;
  let visibilityHandler = null;
  let lastPollAt = 0;
  let lastReport = null;
  let retryAttempt = 0;

  function log(level, event, details = {}) {
    logger?.[level]?.('watchlist_sync.' + event, details);
  }

  function queuePollOptions(options = {}) {
    if (!trailingPollOptions) trailingPollOptions = { forceFull: false, refreshActivities: false };
    trailingPollOptions.forceFull = trailingPollOptions.forceFull || options.forceFull === true;
    trailingPollOptions.refreshActivities = trailingPollOptions.refreshActivities || options.refreshActivities === true;
  }

  function schedulePoll(options = {}, delayMs = 0) {
    if (resumeTimer !== null) clearTimer(resumeTimer);
    resumeTimer = setTimer(() => {
      resumeTimer = null;
      return poll(options);
    }, delayMs);
  }

  function scheduleLaterRefresh() {
    if (laterRefreshTimer !== null) clearTimer(laterRefreshTimer);
    laterRefreshTimer = null;
    if (!started || !laterViewActive) return;
    laterRefreshTimer = setTimer(async () => {
      laterRefreshTimer = null;
      if (!started || !laterViewActive) return;
      if (!root?.document?.hidden && accountId()) {
        await poll({ refreshActivities: true });
      }
      scheduleLaterRefresh();
    }, focusIntervalMs);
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
          } catch (error) {
            report.failures.push({ collection, key, message: String(error?.message || 'unknown').slice(0, 180) });
          }
        } else if (matched.status !== 'plantowatch') {
          try {
            const result = await watchlist.removeFromProvider(matched, collection);
            if (result.state === 'removed' || result.state === 'already-absent') report.removed += 1;
            else if (result.state === 'collision') report.collisions.push({ collection, key, reason: 'local-id-collision' });
          } catch (error) {
            report.failures.push({
              collection,
              key,
              simklId: canonicalSimklId(mediaFromEntry(matched)?.ids || '') || null,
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
          } else report.unresolved.push({
            collection,
            simklId: canonicalSimklId(mediaFromEntry(entry)?.ids || '') || null,
            title: mediaFromEntry(entry)?.title || mediaFromEntry(entry)?.name || '',
            state: result.state
          });
        } catch (error) {
          report.failures.push({
            collection,
            simklId: canonicalSimklId(mediaFromEntry(entry)?.ids || '') || null,
            message: String(error?.message || 'unknown').slice(0, 180)
          });
        }
      }
    }
    return report;
  }

  async function poll({ forceFull = false, refreshActivities = false } = {}) {
    if (!started && !forceFull) return { state: 'stopped' };
    if (!accountId()) return { state: 'disconnected' };
    if (refreshActivities) retryAttempt = 0;
    if (playerActive) {
      pendingPoll = true;
      if (forceFull || refreshActivities) queuePollOptions({ forceFull, refreshActivities });
      return { state: 'deferred-playback' };
    }
    if (pollPromise) {
      if (forceFull || refreshActivities) queuePollOptions({ forceFull, refreshActivities });
      return pollPromise;
    }

    const task = (async () => {
      let items;
      let libraryError = null;
      let auxiliaryRetry = false;
      try {
        items = await library.getCollections(COLLECTIONS, { forceFull, refreshActivities });
      } catch (error) {
        libraryError = error;
      }

      if (auxiliaryPoll) {
        try {
          const result = await auxiliaryPoll();
          if (result?.state === 'failed') {
            const error = result.error || result;
            auxiliaryRetry = isTransient(error);
            log('warn', 'auxiliary_poll_failed', {
              status: errorDetails(error).status,
              code: errorDetails(error).code,
              retryable: auxiliaryRetry,
              message: String(error?.message || result.message || 'unknown').slice(0, 180)
            });
          }
        } catch (error) {
          auxiliaryRetry = isTransient(error);
          log('warn', 'auxiliary_poll_failed', {
            status: errorDetails(error).status,
            code: errorDetails(error).code,
            retryable: auxiliaryRetry,
            message: String(error?.message || 'unknown').slice(0, 180)
          });
        }
      }
      if (libraryError) {
        libraryError.auxiliaryRetry = auxiliaryRetry;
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
      // Collisions require an identity decision; transient resolver/API failures
      // are retried with bounded backoff instead of waiting for another UI event.
      pendingPoll = auxiliaryRetry || report.unresolved.length > 0 || report.failures.length > 0;
      if (!pendingPoll) retryAttempt = 0;
      return { state: 'complete', ...report };
    })();

    pollPromise = task;
    try {
      return await task;
    } catch (error) {
      pendingPoll = error?.auxiliaryRetry === true || !isRateLimited(error);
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
      if (trailingPollOptions && started && !playerActive && resumeTimer === null) {
        const options = trailingPollOptions;
        trailingPollOptions = null;
        schedulePoll(options);
      } else if (pendingPoll && started && !playerActive && resumeTimer === null && retryAttempt < RETRY_DELAYS_MS.length) {
        const delay = RETRY_DELAYS_MS[retryAttempt++];
        log('warn', 'poll_retry_scheduled', { attempt: retryAttempt, delayMs: delay });
        schedulePoll({}, delay);
      }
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

  function onPlaybackEvent(event) {
    if (event.type === 'player:start') {
      playerActive = true;
      return;
    }
    if (event.type === 'player:destroy' || event.type === 'player:close' || event.type === 'player:external') {
      playerActive = false;
      if (pendingPoll || trailingPollOptions) {
        pendingPoll = false;
        const options = trailingPollOptions || {};
        trailingPollOptions = null;
        schedulePoll(options, 1000);
      }
    }
  }

  function onVisibilityChange() {
    const visible = !root?.document?.hidden;
    if (!visible || !accountId()) return;
    if (!lastPollAt || now() - lastPollAt >= focusIntervalMs) poll();
  }

  function start() {
    if (started) return;
    started = true;
    unsubscribePlayback = playback.onEvent(onPlaybackEvent);
    unsubscribeActivity = activity?.onChange?.((change) => {
      laterViewActive = change?.watchLaterActive === true;
      scheduleLaterRefresh();
      if (!laterViewActive) return;
      log('info', 'later_view_opened', { refreshActivities: true, initial: change.initial === true });
      return poll({ refreshActivities: true });
    }) || null;
    playback.start();
    startupTimer = setTimer(() => {
      startupTimer = null;
      if (!lastPollAt) poll();
    }, 5000);
    if (root?.document?.addEventListener) {
      visibilityHandler = onVisibilityChange;
      root.document.addEventListener('visibilitychange', visibilityHandler);
    }
  }

  function stop() {
    if (!started) return;
    if (startupTimer !== null) clearTimer(startupTimer);
    if (resumeTimer !== null) clearTimer(resumeTimer);
    if (laterRefreshTimer !== null) clearTimer(laterRefreshTimer);
    startupTimer = null;
    resumeTimer = null;
    laterRefreshTimer = null;
    laterViewActive = false;
    if (root?.document?.removeEventListener && visibilityHandler) {
      root.document.removeEventListener('visibilitychange', visibilityHandler);
    }
    visibilityHandler = null;
    unsubscribePlayback?.();
    unsubscribePlayback = null;
    unsubscribeActivity?.();
    unsubscribeActivity = null;
    trailingPollOptions = null;
    started = false;
  }

  return Object.freeze({
    id: 'watchlist-sync-engine',
    start,
    stop,
    poll,
    runInitialSync,
    getState: () => ({
      started,
      playerActive,
      laterViewActive,
      pendingPoll,
      queuedPoll: trailingPollOptions ? { ...trailingPollOptions } : null,
      lastPollAt,
      polling: Boolean(pollPromise),
      lastReport
    })
  });
}
