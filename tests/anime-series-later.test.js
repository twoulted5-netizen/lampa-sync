import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageAdapter } from '../src/runtime/storage.js';
import { normalizeLampaCard, createCardContextAdapter } from '../src/lampa/card-context.js';
import { createFavoriteRemovalInterceptor } from '../src/lampa/favorite-removal-interceptor.js';
import { createWatchlistService } from '../src/features/watchlist/watchlist-service.js';
import { createWatchlistUI } from '../src/ui/watchlist-ui.js';
import { SIMKL_CAPABILITIES } from '../src/providers/simkl/capabilities.js';

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get(key, fallback) { return data.has(key) ? structuredClone(data.get(key)) : fallback; },
    set(key, value) { data.set(key, structuredClone(value)); },
    remove() {},
    removeKey(key) { data.delete(key); }
  };
}

test('Watch Later removal can use the selected Lampa card when provider identity is unavailable', async () => {
  const requestedCard = { id: 881, media_type: 'tv' };
  const storedCard = { id: 881, media_type: 'tv' };
  const list = [storedCard];
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => { throw new Error('provider write must not be used'); } },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ movies: [], shows: [], anime: [] }),
      getCachedCollections: () => ({ movies: [], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage()),
    favorites: {
      get: () => list,
      add() {},
      remove(card) { const index = list.indexOf(card); if (index >= 0) list.splice(index, 1); },
      on() { return () => {}; }
    },
    cardContext: createCardContextAdapter(),
    statusService: { assertAllowed: () => true }
  });

  const result = await service.removeFromLater(requestedCard);
  assert.equal(result.state, 'removed');
  assert.equal(result.card, storedCard);
  assert.deepEqual(list, []);
  service.stop();
});

test('Anime detail opened from the CUB Anime category retains Anime context and its TMDB identity', async () => {
  const card = { id: 1429, source: 'cub', name: 'Attack on Titan', first_air_date: '2013-04-07' };
  let listener = null;
  const stack = [
    { component: 'category', url: 'anime', source: 'cub' },
    { component: 'full', method: 'tv' }
  ];
  const cardContext = createCardContextAdapter();
  const Lampa = {
    Activity: { all: () => stack },
    Listener: { follow: (_name, callback) => { listener = callback; }, remove() {} },
    Storage: { get: (_key, fallback) => fallback },
    Favorite: {}
  };
  const ui = createWatchlistUI({
    Lampa, root: {}, watchlist: { onStatusChange: () => () => {} },
    provider: { getAccountId: () => null, capabilities: { statuses: {} } },
    favorites: { get: () => [] }, cardContext,
    createRemovalInterceptor: () => ({ start: () => true, stop() {} })
  });

  ui.start();
  listener({ type: 'start', data: { movie: card }, object: stack[1] });
  const context = cardContext.resolve(card);
  const normalized = normalizeLampaCard(card, context);
  assert.equal(context.catalog, 'anime');
  assert.equal(context.source, 'cub');
  assert.equal(context.mediaFormat, 'tv');
  assert.equal(normalized.ids.tmdb, '1429');
  ui.stop();
});

test('A CUB Anime series can read and set its Simkl status using its TMDB ID', async () => {
  const cardContext = createCardContextAdapter();
  const card = { id: 1429, source: 'cub', media_type: 'tv', title: 'Attack on Titan', year: 2013 };
  cardContext.remember(card, { catalog: 'anime', source: 'cub', mediaFormat: 'tv' });
  let remoteStatus = null;
  const calls = [];
  const animeEntry = () => ({
    status: remoteStatus,
    anime_type: 'tv',
    anime: { title: 'Attack on Titan', year: 2013, ids: { simkl: 831411, tmdb: '1429' } }
  });
  const list = [];
  const favorites = {
    get: () => list,
    add(item, type) { assert.equal(type, 'wath'); list.push(item); },
    remove(item, type) { assert.equal(type, 'wath'); const index = list.indexOf(item); if (index >= 0) list.splice(index, 1); },
    on() { return () => {}; }
  };
  const library = {
    getAccountId: () => '101',
    getCollections: async (collections) => ({
      movies: [],
      shows: [],
      anime: collections.includes('anime') && remoteStatus ? [animeEntry()] : []
    }),
    getCachedCollections: () => ({ movies: [], shows: [], anime: remoteStatus ? [animeEntry()] : [] }),
    invalidate() {}
  };
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, body) {
        calls.push({ method, path, body });
        assert.equal(method, 'POST');
        assert.equal(path, '/sync/add-to-list');
        assert.equal(body.anime[0].to, 'plantowatch');
        assert.equal(body.anime[0].ids.tmdb, '1429');
        remoteStatus = body.anime[0].to;
        return { added: { shows: [{ to: remoteStatus, ids: { simkl: 831411, tmdb: '1429' }, type: 'show', anime_type: 'tv' }] }, not_found: { shows: [] } };
      }
    },
    library,
    storage: createStorageAdapter(fakeStorage()),
    favorites,
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const updated = await service.setStatus(card, 'plantowatch');
  assert.equal(updated.state, 'resolved');
  assert.equal(updated.collection, 'anime');
  assert.equal(updated.status, 'plantowatch');
  assert.equal(calls.length, 1);
  assert.equal(list.length, 1);
  service.stop();
});

test('Manual Later removal still removes an Anime card locally when Simkl identity is unresolved', async () => {
  const card = { id: 1881, source: 'cub', media_type: 'tv', title: 'Unmatched anime' };
  const list = [card];
  const notices = [];
  const calls = [];
  const favorite = {
    check: () => ({ wath: true }),
    toggle: () => 'native-toggle',
    remove: () => 'native-remove',
    clear: () => 'native-clear'
  };
  const Lampa = {
    Favorite: favorite,
    Listener: { follow() {}, remove() {} },
    Storage: { get: (key, fallback) => key === 'language' ? 'ru' : fallback },
    Notice: { show: (message) => notices.push(message) }
  };
  const favorites = { get: () => list };
  const watchlist = {
    getStatus: async () => ({ state: 'unresolved', reason: 'lampa_catalog_context_missing' }),
    async removeFromLater(item) {
      calls.push(['removeFromLater', item]);
      const index = list.indexOf(item);
      if (index >= 0) list.splice(index, 1);
      return { state: 'removed' };
    },
    onStatusChange: () => () => {}
  };
  const ui = createWatchlistUI({
    Lampa, root: {}, watchlist,
    provider: { getAccountId: () => '101', capabilities: SIMKL_CAPABILITIES },
    favorites,
    cardContext: { resolve: () => ({ state: 'unknown' }) },
    createRemovalInterceptor: (onRemove) => createFavoriteRemovalInterceptor({
      Lampa, favorites, isEnabled: () => true, onRemove
    })
  });

  ui.start();
  assert.equal(favorite.toggle('wath', card), false, 'interceptor owns the user action');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(list, [], 'the selected Later card is removed locally');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'removeFromLater');
  assert.equal(calls[0][1], card);
  assert.ok(notices.some((message) => message.includes('статус Simkl не менялся')));
  ui.stop();
});
test('A TV-format full card opened from Lampa Favorites still resolves an Anime Simkl record', async () => {
  const card = {
    id: 30983,
    source: 'cub',
    media_type: 'tv',
    title: 'Detective Conan',
    year: 1996,
    first_air_date: '1996-01-08'
  };
  const fullActivity = {
    component: 'full',
    method: 'tv',
    source: 'cub',
    card
  };
  const stack = [
    { component: 'favorite', url: '', type: 'wath', source: 'cub' },
    fullActivity
  ];
  const cardContext = createCardContextAdapter();
  let fullListener = null;
  const Lampa = {
    Activity: { all: () => stack },
    Listener: {
      follow: (name, callback) => { if (name === 'full') fullListener = callback; },
      remove() {}
    },
    Storage: { get: (_key, fallback) => fallback },
    Favorite: {}
  };
  const ui = createWatchlistUI({
    Lampa,
    root: {},
    watchlist: { onStatusChange: () => () => {} },
    provider: { getAccountId: () => null, capabilities: { statuses: {} } },
    favorites: { get: () => [] },
    cardContext,
    createRemovalInterceptor: () => ({ start: () => true, stop() {} })
  });

  ui.start();
  // This is the actual Lampa full-event contract: Full sends data.movie and
  // the Activity object; method='tv' describes format, not catalog.
  fullListener({
    type: 'start',
    data: { movie: card },
    object: fullActivity
  });

  const context = cardContext.resolve(card);
  assert.equal(context.state, 'resolved');
  assert.equal(context.catalog, 'unknown');

  const animeEntry = {
    status: 'plantowatch',
    anime_type: 'tv',
    show: {
      title: 'Meitantei Conan',
      year: 1996,
      ids: { simkl: 41422, tmdb: '30983' }
    }
  };
  const requestedCollections = [];
  const library = {
    getAccountId: () => '101',
    async getCollections(collections) {
      requestedCollections.push(collections);
      return {
        movies: [],
        shows: [],
        anime: collections.includes('anime') ? [animeEntry] : []
      };
    },
    getCachedCollections: () => ({ movies: [], shows: [], anime: [animeEntry] }),
    invalidate() {}
  };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library,
    storage: createStorageAdapter(fakeStorage()),
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);
  assert.deepEqual(requestedCollections, [['movies', 'shows', 'anime']]);
  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'anime');
  assert.equal(result.status, 'plantowatch');
  assert.equal(result.item.ids.simkl, 41422);

  ui.stop();
  service.stop();
});
