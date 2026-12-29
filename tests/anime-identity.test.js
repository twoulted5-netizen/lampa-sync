import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageAdapter } from '../src/runtime/storage.js';
import { createCardContextAdapter } from '../src/lampa/card-context.js';
import { createWatchlistService } from '../src/features/watchlist/watchlist-service.js';
import { resolveMediaIdentity } from '../src/shared/media-identity-resolver.js';

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get(key, fallback) { return data.has(key) ? structuredClone(data.get(key)) : fallback; },
    set(key, value) { data.set(key, structuredClone(value)); },
    remove() {},
    removeKey(key) { data.delete(key); }
  };
}

function conanIdentity(overrides = {}) {
  return {
    provider: { id: null, collection: 'anime' },
    externalIds: { tmdb: '30983' },
    title: 'Detective Conan',
    year: 1996,
    mediaFormat: 'tv',
    animeType: 'tv',
    ...overrides
  };
}

test('Anime TV status can resolve a verified alternate title through exact TMDB ID, year, and anime type', () => {
  const target = conanIdentity();
  const candidate = {
    provider: { id: '41422', collection: 'anime' },
    externalIds: { tmdb: '30983' },
    title: 'Meitantei Conan',
    year: 1996,
    mediaFormat: 'tv',
    animeType: 'tv'
  };

  const result = resolveMediaIdentity(target, [candidate]);
  assert.equal(result.state, 'resolved');
  assert.equal(result.candidate.provider.id, '41422');
  assert.equal(result.method, 'external-id-metadata-anime-type-year');
});

test('Anime alternate-title fallback rejects a different year or anime type', () => {
  const target = conanIdentity();
  const wrongYear = {
    ...conanIdentity(),
    provider: { id: '3373941', collection: 'anime' },
    title: 'Detective Conan',
    year: 2011
  };
  const ova = {
    ...conanIdentity(),
    provider: { id: '90001', collection: 'anime' },
    title: 'Meitantei Conan',
    animeType: 'ova'
  };

  assert.equal(resolveMediaIdentity(target, [wrongYear]).state, 'not-found');
  assert.equal(resolveMediaIdentity(target, [ova]).state, 'not-found');
});

test('A TV-format card with an exact title can still match an Anime OVA record', () => {
  const target = { ...conanIdentity(), title: 'Meitantei Conan', animeType: null };
  const candidate = {
    ...conanIdentity(),
    provider: { id: '90001', collection: 'anime' },
    title: 'Meitantei Conan',
    animeType: 'ova'
  };

  const result = resolveMediaIdentity(target, [candidate]);
  assert.equal(result.state, 'resolved');
  assert.equal(result.candidate.provider.id, '90001');
});

test('Anime alternate-title fallback remains ambiguous when multiple records share the exact external ID, year, and type', () => {
  const target = conanIdentity();
  const candidates = ['41422', '41423'].map((id, index) => ({
    ...conanIdentity(),
    provider: { id, collection: 'anime' },
    title: index ? 'Case Closed Special' : 'Meitantei Conan'
  }));

  const result = resolveMediaIdentity(target, candidates);
  assert.equal(result.state, 'ambiguous');
  assert.equal(result.method, 'external-id-metadata-anime-type-year');
});

test('Watchlist reads and confirms a differently titled Anime TV record by exact TMDB ID, year, and anime type', async () => {
  const cardContext = createCardContextAdapter();
  const card = {
    id: 30983,
    source: 'cub',
    media_type: 'tv',
    title: 'Detective Conan',
    year: 1996
  };
  cardContext.remember(card, { catalog: 'anime', source: 'cub', mediaFormat: 'tv' });

  let remoteStatus = 'plantowatch';
  const animeEntry = () => ({
    status: remoteStatus,
    anime_type: 'tv',
    show: {
      title: 'Meitantei Conan',
      year: 1996,
      ids: { simkl: 41422, tmdb: '30983' }
    }
  });
  const storage = createStorageAdapter(fakeStorage({}));
  const favorites = {
    get: () => [],
    add() {},
    remove() {},
    on() { return () => {}; }
  };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', async request() { throw new Error('read-only test'); } },
    library: {
      getAccountId: () => '101',
      getCollections: async (collections) => ({
        movies: [],
        shows: [],
        anime: collections.includes('anime') ? [animeEntry()] : []
      }),
      getCachedCollections: () => ({ movies: [], shows: [], anime: [animeEntry()] }),
      invalidate() {}
    },
    storage,
    favorites,
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);
  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'anime');
  assert.equal(result.item.ids.simkl, 41422);
  assert.equal(result.status, 'plantowatch');
  service.stop();
});

test('Successful Anime status write is not reported as failed when read-back uses the verified alternate title', async () => {
  const cardContext = createCardContextAdapter();
  const card = {
    id: 30983,
    source: 'cub',
    media_type: 'tv',
    title: 'Detective Conan',
    year: 1996
  };
  cardContext.remember(card, { catalog: 'anime', source: 'cub', mediaFormat: 'tv' });

  let remoteStatus = null;
  const entry = () => ({
    status: remoteStatus,
    anime_type: 'tv',
    show: {
      title: 'Meitantei Conan',
      year: 1996,
      ids: { simkl: 41422, tmdb: '30983' }
    }
  });
  const calls = [];
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, body) {
        calls.push({ method, path, body });
        assert.equal(method, 'POST');
        assert.equal(path, '/sync/add-to-list');
        assert.equal(body.anime[0].to, 'plantowatch');
        assert.equal(body.anime[0].ids.tmdb, '30983');
        remoteStatus = 'plantowatch';
        return { added: { anime: [] }, not_found: { anime: [] } };
      }
    },
    library: {
      getAccountId: () => '101',
      getCollections: async (collections) => ({
        movies: [],
        shows: [],
        anime: collections.includes('anime') && remoteStatus ? [entry()] : []
      }),
      getCachedCollections: () => ({ movies: [], shows: [], anime: remoteStatus ? [entry()] : [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: {
      get: () => [],
      add() {},
      remove() {},
      on() { return () => {}; }
    },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.setStatus(card, 'plantowatch');
  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'anime');
  assert.equal(result.item.ids.simkl, 41422);
  assert.equal(result.status, 'plantowatch');
  assert.equal(calls.length, 1);
  service.stop();
});
