import { simklEntryIdentity } from './identity.js';
import { resolveMediaIdentity } from '../../shared/media-identity-resolver.js';

const COLLECTIONS = ['shows', 'movies', 'anime'];
const STATUS_BUCKETS = ['watching', 'plantowatch', 'hold', 'completed', 'dropped'];

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function snapshotBlock(collection) {
  return collection === 'shows' ? 'tv_shows' : collection;
}

function simklEntryCollection(entry) {
  if (!isObject(entry)) return '';
  if (entry.movie) return 'movies';
  if (entry.show && entry.anime_type) return 'anime';
  if (entry.show) return 'shows';
  if (entry.anime) return 'anime';
  return '';
}

function mergeBySimklId(previous, delta, collectionHint = '') {
  const rows = new Map();
  for (const entry of Array.isArray(previous) ? previous : []) {
    const collection = collectionHint || simklEntryCollection(entry);
    const id = simklEntryIdentity(entry, collection).provider.id;
    if (id) rows.set(id, entry);
  }
  for (const entry of Array.isArray(delta) ? delta : []) {
    const collection = collectionHint || simklEntryCollection(entry);
    const id = simklEntryIdentity(entry, collection).provider.id;
    if (id) rows.set(id, entry);
  }
  return [...rows.values()];
}

function activityChanged(current, previous, keys) {
  return keys.some((key) => (current?.[key] || null) !== (previous?.[key] || null));
}

function normalizeRows(response, collection) {
  const value = response === null ? null : response?.[collection];
  if (value === null || typeof value === 'undefined') return [];
  if (!Array.isArray(value)) throw new Error('Simkl returned an invalid ' + collection + ' library response');
  return value;
}

function normalizeSnapshot(activities, collection) {
  const value = activities?.[snapshotBlock(collection)];
  return isObject(value) ? value : {};
}

export function createSimklLibraryRepository({
  provider,
  storage,
  now = () => Date.now(),
  activitiesTtlMs = 20_000
} = {}) {
  if (!provider || typeof provider.request !== 'function' || typeof provider.getAccountId !== 'function') {
    throw new TypeError('Simkl provider adapter is required');
  }
  if (!storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') {
    throw new TypeError('Storage adapter is required');
  }

  const cacheKey = 'lampa_sync_watchlist_cache_v1';
  const inFlight = new Map();
  const activitiesByAccount = new Map();
  const activitiesInFlight = new Map();

  function accountId() {
    const value = String(provider.getAccountId() || '');
    if (!value) throw new Error('Simkl account is not available');
    return value;
  }

  function assertAccount(expected) {
    if (accountId() !== expected) {
      const error = new Error('Simkl account changed while a library request was in flight');
      error.code = 'ACCOUNT_CONTEXT_CHANGED';
      throw error;
    }
  }

  async function enrichIdentityCandidates(collection, entries, targetIdentity) {
    if (!COLLECTIONS.includes(collection) || !Array.isArray(entries) || !targetIdentity) return entries;

    if (collection === 'anime') {
      // TMDB-primary Anime library entries can be returned as { show: ... }
      // without anime_type. The catalog detail endpoint is authoritative for
      // the missing format, so only request it for exact external-ID + year
      // candidates. Never infer "tv" from the Anime collection alone.
      const targetYear = Number.parseInt(targetIdentity.year, 10) || null;
      const targetIds = targetIdentity.externalIds || targetIdentity.ids || {};
      if (!targetYear) return entries;

      const candidates = entries.map((entry) => ({
        entry,
        identity: simklEntryIdentity(entry, collection)
      })).filter(({ identity }) => {
        if (identity.animeType || !identity.provider.id || identity.year !== targetYear) return false;
        const ids = identity.externalIds || {};
        return Object.entries(targetIds).some(([namespace, value]) => {
          const key = String(namespace).toLowerCase();
          if (key === 'simkl' || key === 'simkl_id' || value === null ||
              typeof value === 'undefined' || value === '') return false;
          const candidateValue = ids[key];
          return candidateValue !== null && typeof candidateValue !== 'undefined' &&
            candidateValue !== '' && String(value).toLowerCase() === String(candidateValue).toLowerCase();
        });
      });
      if (!candidates.length) return entries;

      const expectedAccountId = accountId();
      const animeTypeByEntry = new Map();
      // Keep detail reads sequential: if Simkl reports a rate limit, do not
      // leave additional candidate lookups queued behind the failing request.
      for (const { entry, identity } of candidates) {
        const simklId = identity.provider.id;
        try {
          const detail = await provider.request('GET', '/anime/' + encodeURIComponent(simklId), null, {
            cacheKey: 'media-detail:anime:' + simklId,
            cacheTtlMs: 30 * 24 * 60 * 60 * 1000,
            retryReadOnce: true
          });
          assertAccount(expectedAccountId);
          const media = detail?.anime || detail?.show || detail?.movie || detail;
          const animeType = String(media?.anime_type || detail?.anime_type || '').trim().toLowerCase();
          if (animeType) animeTypeByEntry.set(entry, animeType);
        } catch (error) {
          if (error?.code === 'ACCOUNT_CONTEXT_CHANGED') throw error;
          if (Number(error?.status) === 429 || error?.apiCode === 'user_limit_exceeded' ||
              error?.apiCode === 'RATE_LIMIT' || error?.code === 'RATE_LIMITED') {
            throw error;
          }
          if (Number(error?.status) !== 404) throw error;
        }
      }
      if (!animeTypeByEntry.size) return entries;
      return entries.map((entry) => {
        const animeType = animeTypeByEntry.get(entry);
        return animeType ? { ...entry, anime_type: animeType } : entry;
      });
    }

    const format = String(targetIdentity.mediaFormat || (collection === 'movies' ? 'movie' : '')).toLowerCase();
    if (format !== 'movie' && format !== 'film') return entries;
    const pairs = entries.map((entry) => {
      const identity = simklEntryIdentity(entry, collection);
      return { entry, identity, comparable: { ...identity, provider: { id: null, collection } } };
    }).filter((pair) => pair.identity.provider.id);
    const externalTarget = { ...targetIdentity, provider: { id: null, collection } };
    const match = resolveMediaIdentity(externalTarget, pairs.map((pair) => pair.comparable));
    if (match.state !== 'ambiguous') return entries;

    const ambiguous = new Set(match.candidates);
    const expectedAccountId = accountId();
    const details = await Promise.all(pairs.map(async ({ entry, identity, comparable }) => {
      if (!ambiguous.has(comparable) || identity.runtime) return null;
      const simklId = identity.provider.id;
      const endpoint = collection === 'movies' ? 'movies' : collection === 'shows' ? 'tv' : 'anime';
      try {
        const detail = await provider.request('GET', '/' + endpoint + '/' + encodeURIComponent(simklId), null, {
          cacheKey: 'media-detail:' + collection + ':' + simklId,
          cacheTtlMs: 30 * 24 * 60 * 60 * 1000,
          retryReadOnce: true
        });
        assertAccount(expectedAccountId);
        const media = detail?.movie || detail?.show || detail?.anime || detail;
        const runtime = Number.parseFloat(media?.runtime || media?.duration || '');
        if (!Number.isFinite(runtime) || runtime <= 0) return null;
        return { entry, runtime };
      } catch (error) {
        if (error?.code === 'ACCOUNT_CONTEXT_CHANGED') throw error;
        return null;
      }
    }));

    const runtimeByEntry = new Map(details.filter(Boolean).map((item) => [item.entry, item.runtime]));
    if (!runtimeByEntry.size) return entries;
    return entries.map((entry) => {
      const runtime = runtimeByEntry.get(entry);
      if (!runtime) return entry;
      const key = entry.movie ? 'movie' : entry.show ? 'show' : entry.anime ? 'anime' : '';
      if (!key) return entry;
      return { ...entry, [key]: { ...entry[key], runtime } };
    });
  }

  function readCache() {
    const id = accountId();
    const raw = storage.get(cacheKey, {});
    if (isObject(raw) && String(raw.account_id || '') === id) {
      for (const collection of COLLECTIONS) {
        if (!Array.isArray(raw[collection])) raw[collection] = [];
      }
      return raw;
    }
    return { account_id: id, movies: [], shows: [], anime: [], activity_all: null };
  }

  function writeCache(cache) {
    assertAccount(String(cache.account_id));
    storage.set(cacheKey, cache);
  }

  async function getActivities(force = false) {
    const id = accountId();
    const cached = activitiesByAccount.get(id);
    if (!force && cached && now() - cached.readAt < activitiesTtlMs) return cached.value;
    if (activitiesInFlight.has(id)) return activitiesInFlight.get(id);

    const task = provider.request('GET', '/sync/activities', null, {
      cacheKey: 'activities',
      cacheTtlMs: force ? 0 : activitiesTtlMs,
      retryReadOnce: true
    }).then((value) => {
      if (!isObject(value)) throw new Error('Simkl returned an invalid activities response');
      assertAccount(id);
      activitiesByAccount.set(id, { value, readAt: now() });
      return value;
    }).finally(() => {
      if (activitiesInFlight.get(id) === task) activitiesInFlight.delete(id);
    });
    activitiesInFlight.set(id, task);
    return task;
  }

  function applySnapshot(cache, activities, collection) {
    cache[snapshotKey(collection)] = normalizeSnapshot(activities, collection);
    cache.activity_all = activities?.all || cache.activity_all || null;
  }

  function snapshotKey(collection) {
    return collection === 'shows' ? 'activity_tv_shows' : 'activity_' + collection;
  }

  async function loadFullCollection(collection, cache, activities, expectedAccountId = accountId()) {
    const response = await provider.getAllItems(collection);
    assertAccount(expectedAccountId);
    cache[collection] = normalizeRows(response, collection);
    applySnapshot(cache, activities, collection);
    writeCache(cache);
    return cache[collection];
  }

  async function loadFullCollections(collections, cache, activities, expectedAccountId) {
    const response = await provider.request('GET', '/sync/all-items', null, {
      cacheKey: null,
      retryReadOnce: true
    });
    assertAccount(expectedAccountId);
    for (const collection of collections) {
      cache[collection] = normalizeRows(response, collection);
      applySnapshot(cache, activities, collection);
    }
    cache.activity_all = activities?.all || cache.activity_all || null;
    writeCache(cache);
    return Object.fromEntries(collections.map((collection) => [collection, cache[collection]]));
  }

  function oldestKnownActivity(cache, collections) {
    const timestamps = collections.map((collection) => cache[snapshotKey(collection)]?.all)
      .filter((value) => typeof value === 'string' && value.length > 0);
    if (!timestamps.length) return null;
    return timestamps.sort((left, right) => {
      const a = Date.parse(left);
      const b = Date.parse(right);
      if (Number.isFinite(a) && Number.isFinite(b)) return a - b;
      return left.localeCompare(right);
    })[0];
  }

  async function loadDeltaCollections(collections, cache, activities, expectedAccountId) {
    let statusChanged = false;
    let removedChanged = false;

    for (const collection of collections) {
      const current = normalizeSnapshot(activities, collection);
      const previous = cache[snapshotKey(collection)];
      if (!isObject(previous)) {
        return loadFullCollections(collections, cache, activities, expectedAccountId);
      }
      if (activityChanged(current, previous, STATUS_BUCKETS)) statusChanged = true;
      if ((current.removed_from_list || null) !== (previous.removed_from_list || null)) removedChanged = true;
    }

    if (statusChanged) {
      const previousAll = cache.activity_all || oldestKnownActivity(cache, collections);
      const basePath = collections.length === 1 ? '/sync/all-items/' + collections[0] : '/sync/all-items';
      const path = basePath + (previousAll ? '?date_from=' + encodeURIComponent(previousAll) : '');
      const response = await provider.request('GET', path, null, {
        cacheKey: null,
        retryReadOnce: true
      });
      assertAccount(expectedAccountId);
      for (const collection of collections) {
        cache[collection] = mergeBySimklId(cache[collection], normalizeRows(response, collection), collection);
      }
    }

    if (removedChanged) {
      const basePath = collections.length === 1 ? '/sync/all-items/' + collections[0] : '/sync/all-items';
      const response = await provider.request('GET', basePath + '?extended=simkl_ids_only', null, {
        cacheKey: null,
        retryReadOnce: true
      });
      assertAccount(expectedAccountId);
      for (const collection of collections) {
        const ids = new Set(normalizeRows(response, collection)
          .map((entry) => simklEntryIdentity(entry, collection).provider.id)
          .filter(Boolean));
        cache[collection] = cache[collection].filter((entry) =>
          ids.has(simklEntryIdentity(entry, collection).provider.id));
      }
    }

    for (const collection of collections) applySnapshot(cache, activities, collection);
    cache.activity_all = activities?.all || cache.activity_all || null;
    writeCache(cache);
    return Object.fromEntries(collections.map((collection) => [collection, cache[collection]]));
  }

  async function getCollection(collection, { forceFull = false, refreshActivities = false, activitiesSnapshot = null } = {}) {
    if (!COLLECTIONS.includes(collection)) throw new TypeError('Unknown Simkl collection');
    const id = accountId();
    const key = id + ':' + collection;
    if (inFlight.has(key)) return inFlight.get(key);

    const task = (async () => {
      const cache = readCache();
      const activities = activitiesSnapshot || await getActivities(forceFull || refreshActivities);
      assertAccount(id);
      if (forceFull || !isObject(cache[snapshotKey(collection)])) {
        return loadFullCollection(collection, cache, activities, id);
      }
      const result = await loadDeltaCollections([collection], cache, activities, id);
      return result[collection];
    })();

    inFlight.set(key, task);
    try {
      return await task;
    } finally {
      if (inFlight.get(key) === task) inFlight.delete(key);
    }
  }

  async function getCollections(collections = COLLECTIONS, options = {}) {
    const unique = [...new Set(collections)];
    if (!unique.length) return {};
    if (unique.some((collection) => !COLLECTIONS.includes(collection))) throw new TypeError('Unknown Simkl collection');
    if (unique.length === 1) {
      return { [unique[0]]: await getCollection(unique[0], options) };
    }

    const id = accountId();
    const key = id + ':bulk:' + unique.slice().sort().join(',');
    if (inFlight.has(key)) return inFlight.get(key);

    const task = (async () => {
      const cache = readCache();
      const activities = options.activitiesSnapshot || await getActivities(Boolean(options.forceFull || options.refreshActivities));
      assertAccount(id);
      const needsFull = Boolean(options.forceFull) ||
        unique.some((collection) => !isObject(cache[snapshotKey(collection)]) || !Array.isArray(cache[collection]));
      if (needsFull) {
        return loadFullCollections(unique, cache, activities, id);
      }
      return loadDeltaCollections(unique, cache, activities, id);
    })();

    inFlight.set(key, task);
    try {
      return await task;
    } finally {
      if (inFlight.get(key) === task) inFlight.delete(key);
    }
  }

  function getCachedCollections() {
    const cache = readCache();
    return { movies: cache.movies, shows: cache.shows, anime: cache.anime };
  }

  function invalidate(collection = null) {
    if (collection && !COLLECTIONS.includes(collection)) throw new TypeError('Unknown Simkl collection');
    const id = accountId();
    activitiesByAccount.delete(id);
    provider.invalidateCache?.(collection ? 'all-items:' + collection : null);
    provider.invalidateCache?.('activities');
    const cache = readCache();
    cache.activity_all = null;
    if (collection) {
      cache[collection] = [];
      delete cache[snapshotKey(collection)];
    } else {
      for (const type of COLLECTIONS) {
        cache[type] = [];
        delete cache[snapshotKey(type)];
      }
    }
    writeCache(cache);
  }

  return Object.freeze({
    collections: Object.freeze(COLLECTIONS.slice()),
    getCollection,
    getCollections,
    getActivities,
    getCachedCollections,
    enrichIdentityCandidates,
    invalidate,
    getAccountId: accountId
  });
}