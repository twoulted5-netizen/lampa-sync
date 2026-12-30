import test from 'node:test';
import assert from 'node:assert/strict';
import { createScrobblingFeature } from '../src/features/scrobbling/scrobbling.js';
import { createCardContextAdapter } from '../src/lampa/card-context.js';
import { createSimklLibraryRepository } from '../src/providers/simkl/library-repository.js';

function createPlayback() {
  const listeners = new Set();
  return {
    start() {},
    stop() {},
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(event) {
      for (const listener of [...listeners]) listener(event);
    }
  };
}

function createStorage(values = {}) {
  return {
    get(key, fallback) {
      return Object.hasOwn(values, key) ? values[key] : fallback;
    }
  };
}

async function flushPromises() {
  for (let index = 0; index < 5; index += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

function makeShowCard({ id = 777, title = 'New series', catalog = 'shows' } = {}) {
  return {
    id,
    source: 'tmdb',
    media_type: 'tv',
    title,
    first_air_date: '2025-01-01',
    ids: { tmdb: id, tvdb: id + 1000 },
    lampa_sync_catalog: catalog
  };
}

function createFeature({ card, library, settings = {}, calls = [], logger = null }) {
  const playback = createPlayback();
  const cardContext = createCardContextAdapter();
  cardContext.remember(card, { catalog: card.lampa_sync_catalog || 'shows', source: 'tmdb' });
  const provider = {
    isConnected: () => true,
    async request(method, path, body, options) {
      options?.onDispatch?.();
      calls.push({ method, path, body });
      return { added: { shows: { ids: { simkl: 123 } } } };
    }
  };
  const feature = createScrobblingFeature({
    provider,
    library,
    storage: createStorage({
      lampa_sync_scrobble_enabled: false,
      ...settings
    }),
    cardContext,
    playback,
    logger
  });
  return { feature, playback };
}

function startPlayback(playback, card) {
  playback.emit({
    type: 'player:start',
    playdata: { card },
    activity: { movie: card, fields: { type: 'tv' } }
  });
  playback.emit({
    type: 'video:play',
    details: { currentTime: 0, videoDuration: 1200, readyState: 3 }
  });
}

test('auto-Watching adds a new show even when playback scrobbling is disabled', async () => {
  const card = makeShowCard();
  const calls = [];
  const libraryCalls = [];
  const library = {
    async getCollections(collections) {
      libraryCalls.push(collections);
      return { shows: [], anime: [] };
    },
    invalidate() {}
  };
  const { feature, playback } = createFeature({ card, library, calls });
  feature.start();
  startPlayback(playback, card);
  // Duplicate play notifications in one player session must not duplicate reads/writes.
  playback.emit({ type: 'video:play', details: { currentTime: 1, videoDuration: 1200, readyState: 3 } });
  await flushPromises();

  assert.deepEqual(libraryCalls, [['shows', 'anime']]);
  assert.deepEqual(calls, [{
    method: 'POST',
    path: '/sync/add-to-list',
    body: { shows: [{ ids: { tmdb: 777, tvdb: 1777 }, to: 'watching' }] }
  }]);
  feature.stop();
});

test('auto-Watching leaves an existing Shows status unchanged', async () => {
  const card = makeShowCard();
  const calls = [];
  let reads = 0;
  const library = {
    async getCollections() {
      reads += 1;
      return {
        shows: [{
          status: 'completed',
          show: { ids: { simkl: 987, tmdb: 777, tvdb: 1777 } }
        }],
        anime: []
      };
    }
  };
  const { feature, playback } = createFeature({ card, library, calls });
  feature.start();
  startPlayback(playback, card);
  await flushPromises();

  assert.equal(reads, 1);
  assert.deepEqual(calls, []);
  feature.stop();
});

test('auto-Watching leaves an existing Anime status unchanged', async () => {
  const card = makeShowCard({ id: 42, title: 'Anime series', catalog: 'anime' });
  const calls = [];
  const library = {
    async getCollections() {
      return {
        shows: [],
        anime: [{
          status: 'plantowatch',
          show: { ids: { simkl: 41422, tmdb: 42, tvdb: 1042 } }
        }]
      };
    }
  };
  const { feature, playback } = createFeature({ card, library, calls });
  feature.start();
  startPlayback(playback, card);
  await flushPromises();

  assert.deepEqual(calls, []);
  feature.stop();
});

test('auto-Watching uses the shared Simkl library repository before adding a new show', async () => {
  const card = makeShowCard({ id: 888, title: 'Repository-backed show' });
  const calls = [];
  const stored = new Map();
  const repositoryStorage = {
    get(key, fallback) { return stored.has(key) ? stored.get(key) : fallback; },
    set(key, value) { stored.set(key, structuredClone(value)); }
  };
  const provider = {
    getAccountId: () => 'account-1',
    invalidateCache() {},
    async request(method, path, body, options) {
      options?.onDispatch?.();
      calls.push({ method, path, body });
      if (method === 'GET' && path === '/sync/activities') {
        return {
          tv_shows: { all: '2026-12-30T00:00:00Z' },
          anime: { all: '2026-12-30T00:00:00Z' }
        };
      }
      if (method === 'GET' && path === '/sync/all-items') {
        return { shows: [], anime: [] };
      }
      return { added: { shows: { ids: { simkl: 456 } } } };
    }
  };
  const library = createSimklLibraryRepository({ provider, storage: repositoryStorage });
  const playback = createPlayback();
  const cardContext = createCardContextAdapter();
  cardContext.remember(card, { catalog: 'shows', source: 'tmdb' });
  const feature = createScrobblingFeature({
    provider,
    library,
    storage: createStorage({ lampa_sync_scrobble_enabled: false }),
    cardContext,
    playback
  });

  feature.start();
  startPlayback(playback, card);
  await flushPromises();

  assert.deepEqual(calls.map(({ method, path }) => [method, path]), [
    ['GET', '/sync/activities'],
    ['GET', '/sync/all-items'],
    ['POST', '/sync/add-to-list']
  ]);
  assert.deepEqual(calls[2].body, {
    shows: [{ ids: { tmdb: 888, tvdb: 1888 }, to: 'watching' }]
  });
  feature.stop();
});

test('auto-Watching fails closed when either library collection is missing', async () => {
  const card = makeShowCard();
  const calls = [];
  const library = {
    async getCollections() { return { shows: [], anime: null }; }
  };
  const { feature, playback } = createFeature({ card, library, calls });
  feature.start();
  startPlayback(playback, card);
  await flushPromises();

  assert.deepEqual(calls, []);
  feature.stop();
});

test('disabling auto-Watching skips the library read and add request', async () => {
  const card = makeShowCard();
  const calls = [];
  let reads = 0;
  const library = {
    async getCollections() {
      reads += 1;
      return { shows: [], anime: [] };
    }
  };
  const { feature, playback } = createFeature({
    card,
    library,
    calls,
    settings: { lampa_sync_auto_add_show_watching: false }
  });
  feature.start();
  startPlayback(playback, card);
  await flushPromises();

  assert.equal(reads, 0);
  assert.deepEqual(calls, []);
  feature.stop();
});
