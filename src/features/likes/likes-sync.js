import { normalizeLampaCard } from '../../lampa/card-context.js';
import { resolveMediaIdentity } from '../../shared/media-identity-resolver.js';

const COLLECTIONS = ['movies', 'shows', 'anime'];
const STATE_KEY = 'lampa_sync_likes_sync_v1';
const SUPPORTED_IDS = new Set(['tmdb', 'imdb', 'tvdb', 'mal', 'anidb', 'anilist', 'kitsu']);
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function idOf(ids) { const value = ids?.simkl ?? ids?.simkl_id; return value === null || typeof value === 'undefined' || value === '' ? '' : String(value); }
function titleOf(item) { return String(item?.title || item?.name || '').trim(); }
function yearOf(item) { return Number.parseInt(item?.year || item?.release_date?.slice?.(0, 4) || item?.first_air_date?.slice?.(0, 4), 10) || null; }
function external(ids) { return Object.fromEntries(Object.entries(ids || {}).filter(([name, value]) => SUPPORTED_IDS.has(name.toLowerCase()) && value !== null && typeof value !== 'undefined' && value !== '').map(([name, value]) => [name.toLowerCase(), String(value)])); }
function validAnimeType(value) { const type = String(value || '').toLowerCase(); return type === 'movie' || type === 'tv'; }
function retryableError(error) {
  const status = Number(error?.status) || 0;
  const text = String(error?.apiCode || error?.code || error?.message || '');
  if (status === 429 || /user_limit_exceeded|rate[_ -]?limit(?:ed)?|quota/i.test(text)) return false;
  return status === 0 || status === 408 || status === 425 || status >= 500;
}
function remoteEntry(item, collection) { const media = { ...item }; delete media._collection; delete media._provider_media_type; const key = collection === 'movies' ? 'movie' : collection === 'shows' ? 'show' : 'anime'; return { [key]: media, ...(collection === 'anime' ? { anime_type: item.anime_type } : {}) }; }
function remoteIdentity(item, collection) {
  if (collection === 'anime' && !validAnimeType(item.anime_type)) return null;
  return { provider: { id: idOf(item.ids), collection }, externalIds: external(item.ids), title: titleOf(item), year: yearOf(item), mediaFormat: collection === 'movies' || (collection === 'anime' && String(item.anime_type).toLowerCase() === 'movie') ? 'movie' : 'tv', animeType: collection === 'anime' ? item.anime_type : null };
}
function key(identity) { return identity.provider.collection + ':' + (identity.provider.id || Object.entries(identity.externalIds || {}).sort().map(([k, v]) => k + '=' + v).join('&') + ':' + identity.title.toLowerCase() + ':' + String(identity.year || '')); }

export function createLikesSyncFeature({ provider, repository, favorites, cardContext, mediaResolver, storage, logger = null, now = () => Date.now() } = {}) {
  if (!provider?.getAccountId || !repository?.getSnapshot || !favorites?.get || !cardContext?.resolve || !mediaResolver?.resolve || !storage?.get || !storage?.set) throw new TypeError('Likes sync dependencies are required');
  let started = false, inFlight = null, queued = false, queuedForceRemote = false, unsubscribe = null;
  let internalWrites = 0;
  function account() { return String(provider.getAccountId() || ''); }
  function assertAccount(expected) { if (account() !== expected) { const error = new Error('Simkl account changed during likes synchronization'); error.code = 'ACCOUNT_CONTEXT_CHANGED'; throw error; } }
  function state() { const value = storage.get(STATE_KEY, null); return object(value) && String(value.account_id || '') === account() ? value : { account_id: account(), initialized: false, remote_activity: null, baseline: {}, remote: {} }; }
  function save(value, expected = account()) { assertAccount(expected); value.account_id = expected; storage.set(STATE_KEY, value); }
  function localCards() { return favorites.get('like').map((card) => { const context = cardContext.resolve(card); return { card, context, normalized: normalizeLampaCard(card, context) }; }); }
  function localIdentity(entry) { const catalog = entry.normalized.catalog; if (!COLLECTIONS.includes(catalog)) return { state: 'unresolved', reason: 'catalog-ambiguous' }; const ids = entry.normalized.ids; const rawAnimeType = entry.card.anime_type || entry.context?.mediaFormat || entry.normalized.mediaFormat; const animeType = catalog === 'anime' && validAnimeType(rawAnimeType) ? String(rawAnimeType).toLowerCase() : null; if (catalog === 'anime' && !validAnimeType(animeType)) return { state: 'unresolved', reason: 'anime-type-invalid' }; return { state: 'candidate', identity: { provider: { id: idOf(ids) || null, collection: catalog }, externalIds: external(ids), title: entry.normalized.title, year: entry.normalized.year, mediaFormat: entry.normalized.mediaFormat, animeType } }; }
  function body(identity, item) { return { ids: { ...external(identity.externalIds), ...(identity.provider.id ? { simkl_id: identity.provider.id } : {}) }, title: item?.title || identity.title, year: item?.year || identity.year }; }
  function report(level, event, details = {}) { logger?.[level]?.('likes.' + event, details); }
  function canonicalRemoteRows(snapshot) {
    return COLLECTIONS.flatMap((collection) => (snapshot[collection] || []).map((value) => {
      const wrapped = object(value?.item);
      const item = wrapped ? value.item : value;
      const identity = value?.identity || remoteIdentity(item, collection);
      if (!identity) return { ...(wrapped ? value : {}), item, identity: null, unresolved: value?.unresolved || 'anime-type-invalid' };
      return { ...(wrapped ? value : {}), item, identity, key: value?.key || key(identity) };
    }));
  }
  async function readRemote(expected) { const snapshot = await repository.getSnapshot(); assertAccount(expected); return Object.fromEntries(COLLECTIONS.map((collection) => [collection, (snapshot[collection] || []).map((item) => { const identity = remoteIdentity(item, collection); return identity ? { item, identity, key: key(identity) } : { item, identity: null, unresolved: 'anime-type-invalid' }; })])); }
  function canonicalLocal(previous, current) {
    const candidates = [...canonicalRemoteRows(current), ...canonicalRemoteRows(previous)].filter((row) => row.identity);
    const unique = [...new Map(candidates.map((row) => [row.identity.provider.collection + ':' + (row.key || ''), row])).values()];
    return localCards().map((entry) => {
      const result = localIdentity(entry);
      if (result.state !== 'candidate') return { ...entry, unresolved: result.reason };
      if (result.identity.provider.id) {
        const sameId = unique.filter((row) => row.identity.provider.id === result.identity.provider.id);
        if (sameId.some((row) => row.identity.provider.collection !== result.identity.provider.collection)) return { ...entry, unresolved: 'catalog-mismatch' };
        return { ...entry, identity: result.identity, key: key(result.identity), card: entry.card };
      }
      const scoped = unique.filter((row) => row.identity.provider.collection === result.identity.provider.collection);
      if (result.identity.provider.collection === 'shows') {
        const exactExternalMatches = scoped.filter((row) => Object.entries(result.identity.externalIds || {}).some(([namespace, value]) =>
          ['tmdb', 'tvdb'].includes(namespace) && row.identity.externalIds?.[namespace] !== null &&
          typeof row.identity.externalIds?.[namespace] !== 'undefined' &&
          String(row.identity.externalIds[namespace]).trim() === String(value).trim()));
        if (exactExternalMatches.length === 1) {
          const remote = exactExternalMatches[0];
          return { ...entry, identity: remote.identity, key: remote.key, canonical: remote, card: entry.card };
        }
        if (exactExternalMatches.length > 1) {
          return { ...entry, identity: result.identity, unresolved: 'ambiguous:external-id' };
        }
      }
      const match = resolveMediaIdentity(result.identity, scoped.map((row) => row.identity));
      if (match.state === 'resolved') {
        const remote = scoped.find((row) => row.identity === match.candidate);
        return { ...entry, identity: remote.identity, key: remote.key, canonical: remote, card: entry.card };
      }
      if (match.state === 'ambiguous') return { ...entry, identity: result.identity, unresolved: 'ambiguous:' + (match.method || 'identity') };
      const otherCollections = [...new Set(unique.map((row) => row.identity.provider.collection).filter((value) => value !== result.identity.provider.collection))];
      for (const collection of otherCollections) {
        const peers = unique.filter((row) => row.identity.provider.collection === collection);
        const alternateTarget = { ...result.identity, provider: { ...result.identity.provider, collection } };
        const alternateMatch = resolveMediaIdentity(alternateTarget, peers.map((row) => row.identity));
        if (alternateMatch.state === 'resolved' || alternateMatch.state === 'ambiguous') return { ...entry, identity: result.identity, unresolved: 'catalog-mismatch' };
      }
      const supported = Object.fromEntries(Object.entries(result.identity.externalIds || {}).filter(([name]) => SUPPORTED_IDS.has(name)));
      if (!Object.keys(supported).length) return { ...entry, identity: result.identity, unresolved: 'not-found:' + (match.method || 'identity') };
      const fallback = { ...result.identity, externalIds: supported };
      return { ...entry, identity: fallback, key: key(fallback), fallback: true, card: entry.card };
    });
  }
  function mapRows(rows) { return new Map(rows.filter((row) => row.key).map((row) => [row.key, row])); }
  function waitForNativeState(wanted, card, action, expected) {
    if (typeof favorites.onStateChange !== 'function') return Promise.reject(new Error('Lampa Favorite state confirmation is unavailable'));
    return new Promise((resolve, reject) => {
      let done = false;
      let timer = null;
      let unsubscribe = null;
      const finish = (error) => { if (done) return; done = true; if (timer) clearTimeout(timer); unsubscribe?.(); error ? reject(error) : resolve(); };
      const confirmed = () => favorites.get('like').some((item) => item === card || (card?.id !== null && typeof card?.id !== 'undefined' && String(item?.id) === String(card.id)));
      let actionDone = false;
      let stateDone = false;
      const check = () => {
        try { assertAccount(expected); } catch (error) { finish(error); return; }
        if (confirmed() === wanted) stateDone = true;
        if (actionDone && stateDone) finish();
      };
      unsubscribe = favorites.onStateChange(() => check());
      timer = setTimeout(() => finish(Object.assign(new Error('Lampa favorite state confirmation timed out'), { code: 'LAMPA_FAVORITE_CONFIRMATION_TIMEOUT' })), 10_000);
      Promise.resolve().then(action).then(() => { assertAccount(expected); actionDone = true; check(); }).catch((error) => finish(error));
    });
  }
  async function importRows(rows, expected) { for (const row of rows) { const entry = remoteEntry(row.item, row.identity.provider.collection); internalWrites += 1; try { const card = await mediaResolver.resolve(entry, row.identity.provider.collection, { candidates: [entry] }); assertAccount(expected); if (!card || card.id === null || typeof card.id === 'undefined') throw new Error('Resolved Lampa card has no stable id'); await waitForNativeState(true, card, () => Promise.resolve(favorites.add(card, 'like')), expected); } finally { internalWrites -= 1; } } }
  async function removeRows(rows, expected) { for (const row of rows) { const card = row.card; if (!card) continue; internalWrites += 1; try { await waitForNativeState(false, card, () => Promise.resolve(favorites.remove(card, 'like')), expected); } finally { internalWrites -= 1; } } }
  async function runReconcile(forceRemote, expected) {
      const old = state(); const previous = old.remote || {}; const remote = forceRemote || !old.initialized ? await readRemote(expected) : previous; const canonical = canonicalLocal(previous, remote); const remoteCanonical = canonicalRemoteRows(remote); const unresolved = [...canonical.filter((row) => row.unresolved), ...remoteCanonical.filter((row) => row.unresolved)]; const local = mapRows(canonical); const remoteRows = mapRows(remoteCanonical); const baseline = new Map(Object.entries(old.baseline || {})); const toAddRemote = [], toRemoveRemote = [], toAddLocal = [], toRemoveLocal = [], conflicts = [];
      const all = new Set([...baseline.keys(), ...local.keys(), ...remoteRows.keys()]);
      for (const k of all) { const was = baseline.has(k), hasLocal = local.has(k), hasRemote = remoteRows.has(k); if (!old.initialized) { if (hasLocal && !hasRemote) toAddRemote.push(local.get(k)); else if (hasRemote && !hasLocal) toAddLocal.push(remoteRows.get(k)); continue; } const localChanged = hasLocal !== was, remoteChanged = hasRemote !== was; if (localChanged && remoteChanged && hasLocal !== hasRemote) conflicts.push({ key: k, reason: 'opposite-concurrent-edits' }); else if (localChanged && hasLocal !== hasRemote) (hasLocal ? toAddRemote : toRemoveRemote).push(local.get(k) || remoteRows.get(k)); else if (remoteChanged && hasLocal !== hasRemote) (hasRemote ? toAddLocal : toRemoveLocal).push(hasRemote ? remoteRows.get(k) : local.get(k)); }
      const blockedKeys = new Set(conflicts.map((row) => row.key).filter(Boolean));
      for (const row of unresolved) {
        if (!row.identity) continue;
        const ids = row.identity.externalIds || {};
        for (const candidate of remoteCanonical) {
          if (!candidate.identity) continue;
          const sameShowsExternalId = row.identity.provider.collection === 'shows' &&
            candidate.identity.provider.collection === 'shows' &&
            Object.entries(ids).some(([name, value]) => ['tmdb', 'tvdb'].includes(name) &&
              candidate.identity.externalIds?.[name] !== null &&
              typeof candidate.identity.externalIds?.[name] !== 'undefined' &&
              String(candidate.identity.externalIds[name]).trim() === String(value).trim());
          if (sameShowsExternalId) {
            blockedKeys.add(candidate.key);
            continue;
          }
          if (candidate.identity.provider.collection === row.identity.provider.collection) continue;
          const sameProviderId = row.identity.provider.id && candidate.identity.provider.id &&
            row.identity.provider.id === candidate.identity.provider.id;
          const sameExternalId = Object.entries(ids).some(([name, value]) =>
            candidate.identity.externalIds?.[name] && String(candidate.identity.externalIds[name]) === String(value));
          if (sameProviderId || sameExternalId) blockedKeys.add(candidate.key);
        }
      }
      // An unsupported/ambiguous row is never mutated, but it must not strand
      // unrelated rows that have safe identities. Keep its activity unadvanced
      // so a later retry can resolve it, and only baseline rows we actually
      // reconciled.
      const blocked = [...unresolved, ...conflicts];
      if (blocked.length) {
        report('warn', 'reconcile_partial', { unresolved: unresolved.length, conflicts: conflicts.length });
      }
      const allowed = (row) => row && !row.unresolved && !blockedKeys.has(row.key);
      const filterRows = (rows) => rows.filter(allowed);
      const safeToAddRemote = filterRows(toAddRemote);
      const safeToRemoveRemote = filterRows(toRemoveRemote);
      const safeToAddLocal = filterRows(toAddLocal);
      const safeToRemoveLocal = filterRows(toRemoveLocal);
      for (const method of ['add', 'remove']) { const rows = method === 'add' ? safeToAddRemote : safeToRemoveRemote; const batch = rows.filter((row) => row?.identity).map((row) => ({ collection: row.identity.provider.collection, body: body(row.identity, row.normalized || row.item), animeType: row.identity.animeType || null })); if (batch.length) { await repository[method](batch); assertAccount(expected); } }
      await importRows(safeToAddLocal.filter(Boolean), expected); await removeRows(safeToRemoveLocal.filter((row) => row?.card), expected);
      const changed = safeToAddRemote.length || safeToRemoveRemote.length || safeToAddLocal.length || safeToRemoveLocal.length;
      const verified = changed ? await readRemote(expected) : remote; const afterLocal = mapRows(canonicalLocal(verified, verified)); const afterRemote = mapRows(canonicalRemoteRows(verified));
      const verifiedUnresolved = canonicalRemoteRows(verified).some((row) => row.unresolved) || canonicalLocal(verified, verified).some((row) => row.unresolved);
      const comparableLocal = [...afterLocal.keys()].filter((k) => afterRemote.has(k));
      if (!verifiedUnresolved && (afterLocal.size !== afterRemote.size || [...afterLocal.keys()].some((k) => !afterRemote.has(k)))) return { state: 'verification-failed', unresolved: blocked };
      const nextBaseline = {}; for (const k of comparableLocal) nextBaseline[k] = true;
      save({ initialized: true, remote_activity: old.remote_activity, baseline: nextBaseline, remote: verified, checked_at: new Date(now()).toISOString() }, expected);
      const safeChanges = safeToAddRemote.length + safeToRemoveRemote.length + safeToAddLocal.length + safeToRemoveLocal.length;
      return { state: blocked.length || verifiedUnresolved ? (safeChanges ? 'partial' : conflicts.length ? 'conflict' : 'unresolved') : 'complete', unresolved: blocked, addedRemote: safeToAddRemote.length, removedRemote: safeToRemoveRemote.length, imported: safeToAddLocal.length, removedLocal: safeToRemoveLocal.length };
  }
  async function reconcile({ forceRemote = false } = {}) {
    const expected = account(); if (!expected) return { state: 'disconnected' };
    if (inFlight) { queued = true; queuedForceRemote = queuedForceRemote || forceRemote; return inFlight; }
    inFlight = runReconcile(forceRemote, expected).catch((error) => { report('warn', 'reconcile_failed', { code: error.code || '', status: error.status || 0 }); return { state: 'failed', error }; });
    const result = await inFlight;
    inFlight = null;
    if (queued) { const nextForce = queuedForceRemote; queued = false; queuedForceRemote = false; return reconcile({ forceRemote: nextForce }); }
    return result;
  }
  async function poll({ refreshActivities = false } = {}) { if (!provider.isConnected?.()) return { state: 'disconnected' }; try { const expected = account(); const current = state(); const activities = await repository.getActivities(refreshActivities); assertAccount(expected); const timestamp = activities?.custom_lists?.lists?.favorites ?? null; const result = await reconcile({ forceRemote: !current.initialized || timestamp === null || timestamp !== current.remote_activity }); assertAccount(expected); if (result.state === 'complete') { const saved = state(); saved.remote_activity = timestamp; save(saved, expected); } return result; } catch (error) { report('warn', 'poll_failed', { code: error.code || '', status: error.status || 0 }); return { state: 'failed', error }; } }
  let pendingUserChange = false;
  let pendingUserChangeAt = 0;
  function onFavoriteEvent(event) {
    if (internalWrites) return;
    const eventType = String(event?.type || '').toLowerCase();
    const where = String(event?.where || event?.group || event?.category ||
      (eventType && !['add', 'remove'].includes(eventType) ? eventType : '')).toLowerCase();
    if (where && where !== 'like') return;
    pendingUserChange = true;
    pendingUserChangeAt = now();
  }
  function onStateChange() {
    if (internalWrites || !pendingUserChange) return;
    const fresh = now() - pendingUserChangeAt <= 10_000;
    pendingUserChange = false;
    pendingUserChangeAt = 0;
    if (fresh) return reconcile({ forceRemote: false });
  }
  function start() { if (started) return; started = true; const unbindEvents = favorites.on?.('add,remove', onFavoriteEvent) || (() => {}); const unbindState = typeof favorites.onStateChange === 'function' ? favorites.onStateChange(onStateChange) : (() => {}); unsubscribe = () => { unbindEvents(); unbindState(); }; }
  function stop() { unsubscribe?.(); unsubscribe = null; started = false; }
  return Object.freeze({ id: 'likes-sync', syncOrder: 10, start, stop, poll, reconcile, shouldRetry(result) {
    return result?.state === 'failed' && retryableError(result.error || result);
  }, getState: () => {
    const current = state();
    return {
      started,
      syncing: Boolean(inFlight),
      account_id: account(),
      initialized: Boolean(current.initialized),
      remote_activity: current.remote_activity || null,
      baseline_count: Object.keys(current.baseline || {}).length,
      checked_at: current.checked_at || null
    };
  } });
}
