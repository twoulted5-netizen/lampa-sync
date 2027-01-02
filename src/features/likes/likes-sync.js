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
function remoteEntry(item, collection) { const media = { ...item }; delete media._collection; delete media._provider_media_type; const key = collection === 'movies' ? 'movie' : collection === 'shows' ? 'show' : 'anime'; return { [key]: media, ...(collection === 'anime' ? { anime_type: item.anime_type } : {}) }; }
function remoteIdentity(item, collection) {
  if (collection === 'anime' && !validAnimeType(item.anime_type)) return null;
  return { provider: { id: idOf(item.ids), collection }, externalIds: external(item.ids), title: titleOf(item), year: yearOf(item), mediaFormat: collection === 'movies' || (collection === 'anime' && String(item.anime_type).toLowerCase() === 'movie') ? 'movie' : 'tv', animeType: collection === 'anime' ? item.anime_type : null };
}
function key(identity) { return identity.provider.collection + ':' + (identity.provider.id || Object.entries(identity.externalIds || {}).sort().map(([k, v]) => k + '=' + v).join('&') + ':' + identity.title.toLowerCase() + ':' + String(identity.year || '')); }

export function createLikesSyncFeature({ provider, repository, favorites, cardContext, mediaResolver, storage, logger = null, root = typeof window === 'undefined' ? null : window, now = () => Date.now() } = {}) {
  if (!provider?.getAccountId || !repository?.getSnapshot || !favorites?.get || !cardContext?.resolve || !mediaResolver?.resolve || !storage?.get || !storage?.set) throw new TypeError('Likes sync dependencies are required');
  let started = false, inFlight = null, queued = false, queuedForceRemote = false, unsubscribe = null, visibilityHandler = null;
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
      const match = resolveMediaIdentity(result.identity, scoped.map((row) => row.identity));
      if (match.state === 'resolved') {
        const remote = scoped.find((row) => row.identity === match.candidate);
        return { ...entry, identity: remote.identity, key: remote.key, canonical: remote, card: entry.card };
      }
      if (match.state === 'ambiguous') return { ...entry, unresolved: 'ambiguous:' + (match.method || 'identity') };
      const otherCollections = [...new Set(unique.map((row) => row.identity.provider.collection).filter((value) => value !== result.identity.provider.collection))];
      for (const collection of otherCollections) {
        const peers = unique.filter((row) => row.identity.provider.collection === collection);
        const alternateTarget = { ...result.identity, provider: { ...result.identity.provider, collection } };
        const alternateMatch = resolveMediaIdentity(alternateTarget, peers.map((row) => row.identity));
        if (alternateMatch.state === 'resolved' || alternateMatch.state === 'ambiguous') return { ...entry, unresolved: 'catalog-mismatch' };
      }
      const supported = Object.fromEntries(Object.entries(result.identity.externalIds || {}).filter(([name]) => SUPPORTED_IDS.has(name)));
      if (!Object.keys(supported).length) return { ...entry, unresolved: 'not-found:' + (match.method || 'identity') };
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
      if (unresolved.length || conflicts.length) {
        report('warn', 'reconcile_unresolved', { unresolved: unresolved.length, conflicts: conflicts.length });
        return { state: conflicts.length ? 'conflict' : 'unresolved', unresolved: [...unresolved, ...conflicts] };
      }
      for (const method of ['add', 'remove']) { const rows = method === 'add' ? toAddRemote : toRemoveRemote; const batch = rows.filter((row) => row?.identity).map((row) => ({ collection: row.identity.provider.collection, body: body(row.identity, row.normalized || row.item), animeType: row.identity.animeType || null })); if (batch.length) { await repository[method](batch); assertAccount(expected); } }
      await importRows(toAddLocal.filter(Boolean), expected); await removeRows(toRemoveLocal.filter((row) => row?.card), expected);
      const changed = toAddRemote.length || toRemoveRemote.length || toAddLocal.length || toRemoveLocal.length;
      const verified = changed ? await readRemote(expected) : remote; const afterLocal = mapRows(canonicalLocal(verified, verified)); const afterRemote = mapRows(canonicalRemoteRows(verified));
      if (afterLocal.size !== afterRemote.size || [...afterLocal.keys()].some((k) => !afterRemote.has(k))) return { state: 'verification-failed', unresolved };
      const nextBaseline = {}; for (const k of afterLocal.keys()) nextBaseline[k] = true; save({ initialized: true, remote_activity: old.remote_activity, baseline: nextBaseline, remote: verified, checked_at: new Date(now()).toISOString() }, expected); return { state: 'complete', addedRemote: toAddRemote.length, removedRemote: toRemoveRemote.length, imported: toAddLocal.length, removedLocal: toRemoveLocal.length };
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
  async function poll() { if (!provider.isConnected?.()) return { state: 'disconnected' }; try { const expected = account(); const current = state(); const activities = await repository.getActivities(); assertAccount(expected); const timestamp = activities?.custom_lists?.lists?.favorites ?? null; const result = await reconcile({ forceRemote: !current.initialized || timestamp === null || timestamp !== current.remote_activity }); assertAccount(expected); if (result.state === 'complete') { const saved = state(); saved.remote_activity = timestamp; save(saved, expected); } return result; } catch (error) { report('warn', 'poll_failed', { code: error.code || '', status: error.status || 0 }); return { state: 'failed', error }; } }
  let pendingUserChange = false;
  let pendingUserChangeAt = 0;
  function onFavoriteEvent(event) { if (internalWrites || event?.where !== 'like') return; pendingUserChange = true; pendingUserChangeAt = now(); }
  function onStateChange() {
    if (internalWrites || !pendingUserChange) return;
    const fresh = now() - pendingUserChangeAt <= 10_000;
    pendingUserChange = false;
    pendingUserChangeAt = 0;
    if (fresh) return reconcile({ forceRemote: false });
  }
  function start() { if (started) return; started = true; const unbindEvents = favorites.on?.('add,remove', onFavoriteEvent) || (() => {}); const unbindState = typeof favorites.onStateChange === 'function' ? favorites.onStateChange(onStateChange) : (() => {}); unsubscribe = () => { unbindEvents(); unbindState(); }; if (!root?.document?.hidden) poll(); if (root?.document?.addEventListener) { visibilityHandler = () => { if (!root.document.hidden) poll(); }; root.document.addEventListener('visibilitychange', visibilityHandler); } }
  function stop() { unsubscribe?.(); unsubscribe = null; if (visibilityHandler) root.document.removeEventListener('visibilitychange', visibilityHandler); visibilityHandler = null; started = false; }
  return Object.freeze({ id: 'likes-sync', start, stop, poll, reconcile, getState: () => {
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
