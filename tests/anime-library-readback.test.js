import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageAdapter } from '../src/runtime/storage.js';
import { createCardContextAdapter } from '../src/lampa/card-context.js';
import { createSimklLibraryRepository } from '../src/providers/simkl/library-repository.js';
import { createWatchlistService } from '../src/features/watchlist/watchlist-service.js';

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get(key, fallback) { return data.has(key) ? structuredClone(data.get(key)) : fallback; },
    set(key, value) { data.set(key, structuredClone(value)); },
    remove() {},
    removeKey(key) { data.delete(key); }
  };
}

function createAnimeStatusReader(detailType = 'tv', detailError = null) {
  const simklCalls = [];
  const entry = {
    status: 'plantowatch',
    // This is the documented TMDB-primary /sync/all-items/anime shape:
    // the media is under "show" and anime_type is not in the list response.
    show: {
      title: 'Meitantei Conan',
      year: 1996,
      ids: { simkl: 41422, tmdb: '30983' }
    },
    mapped_tvdb_seasons: [1]
  };
  const provider = {
    getAccountId: () => '101',
    async request(method, path, _body, options = {}) {
      simklCalls.push({ method, path, options });
      if (method === 'GET' && path === '/sync/activities') {
        return { anime: { all: '2026-12-28T00:00:00Z', plantowatch: '2026-12-28T00:00:00Z' } };
      }
      if (method === 'GET' && path === '/sync/all-items') {
        return { movies: [], shows: [], anime: [entry] };
      }
      if (method === 'GET' && path === '/anime/41422') {
        if (detailError) throw detailError;
        return {
          title: 'Meitantei Conan',
          year: 1996,
          ids: { simkl: 41422, tmdb: '30983' },
          anime_type: detailType
        };
      }
      throw new Error('Unexpected Simkl request: ' + method + ' ' + path);
    },
    async getAllItems() {
      throw new Error('Bulk TV + Anime reads must use /sync/all-items');
    },
    invalidateCache() {}
  };
  const library = createSimklLibraryRepository({
    provider,
    storage: createStorageAdapter(fakeStorage())
  });
  const cardContext = createCardContextAdapter();
  const card = {
    id: 30983,
    source: 'tmdb',
    name: 'Detective Conan',
    type: 'Scripted',
    first_air_date: '1996-01-08',
    year: 1996,
    imdb_id: 'tt0131179'
  };
  // Lampa full-card metadata can incorrectly label this TV-format Anime as
  // Shows. Status resolution must still search both Shows and Anime.
  cardContext.remember(card, { catalog: 'shows', source: 'tmdb', mediaFormat: 'tv' });
  const service = createWatchlistService({
    provider,
    library,
    storage: createStorageAdapter(fakeStorage()),
    favorites: { get: () => [] },
    cardContext,
    statusService: { assertAllowed: () => true }
  });
  return { service, simklCalls, card };
}

test('Anime TV status reads the documented TMDB-primary list shape with missing anime_type', async () => {
  const { service, simklCalls, card } = createAnimeStatusReader('tv');

  const result = await service.getStatus(card);

  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'anime');
  assert.equal(result.status, 'plantowatch');
  assert.equal(result.item.ids.simkl, 41422);
  assert.deepEqual(simklCalls.map((call) => call.path), ['/sync/activities', '/sync/all-items', '/anime/41422']);
  assert.equal(simklCalls[2].options.cacheKey, 'media-detail:anime:41422');
  assert.equal(simklCalls[2].options.cacheTtlMs, 30 * 24 * 60 * 60 * 1000);
  service.stop();
});

test('Anime TV status read does not guess when the detail endpoint confirms a different anime_type', async () => {
  const { service, card } = createAnimeStatusReader('ova');

  const result = await service.getStatus(card);

  assert.notEqual(result.state, 'resolved');
  service.stop();
});

test('Anime detail rate limits remain visible and stop further enrichment', async () => {
  const rateLimit = Object.assign(new Error('Simkl rate limit exceeded'), {
    status: 429,
    apiCode: 'user_limit_exceeded'
  });
  const { service, card, simklCalls } = createAnimeStatusReader('tv', rateLimit);

  await assert.rejects(service.getStatus(card), (error) => error === rateLimit);
  assert.deepEqual(simklCalls.map((call) => call.path), ['/sync/activities', '/sync/all-items', '/anime/41422']);
  service.stop();
});
test('Movie-format status reads Movies and Anime even when Lampa context says Movies', async () => {
  const simklCalls = [];
  const entry = {
    status: 'completed',
    anime_type: 'movie',
    anime: {
      title: 'Ghost in the Shell',
      year: 1995,
      ids: { simkl: 37585, tmdb: '14092' }
    }
  };
  const provider = {
    getAccountId: () => '101',
    async request(method, path, _body, options = {}) {
      simklCalls.push({ method, path, options });
      if (method === 'GET' && path === '/sync/activities') {
        return { anime: { all: '2026-12-31T00:00:00Z', completed: '2026-12-31T00:00:00Z' } };
      }
      if (method === 'GET' && path === '/sync/all-items') {
        return { movies: [], shows: [], anime: [entry] };
      }
      if (method === 'GET' && path === '/anime/37585') {
        return {
          title: 'Ghost in the Shell',
          year: 1995,
          ids: { simkl: 37585, tmdb: '14092' },
          anime_type: 'movie'
        };
      }
      throw new Error('Unexpected Simkl request: ' + method + ' ' + path);
    },
    async getAllItems() {
      throw new Error('Bulk Movies + Anime reads must use /sync/all-items');
    },
    invalidateCache() {}
  };
  const library = createSimklLibraryRepository({
    provider,
    storage: createStorageAdapter(fakeStorage())
  });
  const cardContext = createCardContextAdapter();
  const card = {
    id: 14092,
    source: 'tmdb',
    media_type: 'movie',
    title: 'Ghost in the Shell',
    year: 1995,
    ids: { tmdb: '14092' }
  };
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb', mediaFormat: 'movie' });
  const service = createWatchlistService({
    provider,
    library,
    storage: createStorageAdapter(fakeStorage()),
    favorites: { get: () => [] },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);

  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'anime');
  assert.equal(result.status, 'completed');
  assert.equal(result.item.ids.simkl, 37585);
  assert.deepEqual(simklCalls.map((call) => call.path), ['/sync/activities', '/sync/all-items']);
  service.stop();
});
