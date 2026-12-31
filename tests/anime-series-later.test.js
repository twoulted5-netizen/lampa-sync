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

test('Detective Conan opened from the TMDB Anime filter retains Anime catalog context', async () => {
  const card = {
    id: 30983,
    source: 'tmdb',
    name: 'Detective Conan',
    original_name: '名探偵コナン',
    first_air_date: '1996-01-08',
    type: 'Scripted',
    imdb_id: 'tt0131179'
  };
  let listener = null;
  const stack = [
    { component: 'main', title: 'Home - TMDB' },
    {
      component: 'category_full',
      title: 'Фильтр',
      url: 'discover/tv?with_original_language=ja',
      source: 'tmdb',
      card_type: true
    },
    { component: 'full', method: 'tv', id: 30983, source: 'tmdb' }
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
  listener({ type: 'start', data: { movie: card }, object: stack[2] });
  const context = cardContext.resolve(card);
  const normalized = normalizeLampaCard(card, context);
  assert.equal(context.catalog, 'anime');
  assert.equal(context.source, 'tmdb');
  assert.equal(context.mediaFormat, 'tv');
  assert.equal(normalized.ids.tmdb, '30983');
  ui.stop();
});

test('A Japanese Series-filter result is not classified as Anime', async () => {
  const card = {
    id: 991234,
    source: 'tmdb',
    name: 'Japanese Live Action Series',
    first_air_date: '2022-01-01',
    type: 'Scripted'
  };
  let listener = null;
  const stack = [
    { component: 'main', title: 'Home - TMDB' },
    {
      component: 'category_full',
      title: 'Filter',
      url: 'discover/tv?without_genres=16&with_original_language=ja',
      source: 'tmdb',
      card_type: true
    },
    { component: 'full', method: 'tv', id: 991234, source: 'tmdb' }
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
  listener({ type: 'start', data: { movie: card }, object: stack[2] });
  const context = cardContext.resolve(card);
  assert.equal(context.catalog, 'shows');
  assert.equal(context.source, 'tmdb');
  assert.equal(context.mediaFormat, 'tv');
  ui.stop();
});

test('A Lampa full TV card resolves a Simkl Anime status while querying Shows and Anime', async () => {
  const card = {
    id: 30983,
    source: 'tmdb',
    name: 'Detective Conan',
    first_air_date: '1996-01-08',
    type: 'Scripted',
    imdb_id: 'tt0131179'
  };
  let fullListener = null;
  const fullActivity = { component: 'full', method: 'tv', id: 30983, source: 'tmdb' };
  const cardContext = createCardContextAdapter();
  const Lampa = {
    Activity: { all: () => [{ component: 'main' }, fullActivity] },
    Listener: {
      follow: (name, callback) => { if (name === 'full') fullListener = callback; },
      remove() {}
    },
    Storage: { get: (_key, fallback) => fallback },
    Favorite: {}
  };
  const ui = createWatchlistUI({
    Lampa, root: {},
    watchlist: { onStatusChange: () => () => {} },
    provider: { getAccountId: () => null, capabilities: { statuses: {} } },
    favorites: { get: () => [] },
    cardContext,
    createRemovalInterceptor: () => ({ start: () => true, stop() {} })
  });
  ui.start();
  fullListener({ type: 'start', data: { movie: card }, object: fullActivity });

  const context = cardContext.resolve(card);
  assert.equal(context.catalog, 'shows');
  assert.equal(context.mediaFormat, 'tv');

  const entry = {
    status: 'watching',
    anime_type: 'tv',
    anime: {
      title: 'Meitantei Conan',
      year: 1996,
      ids: { simkl: 41422, tmdb: '30983' }
    }
  };
  const requested = [];
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library: {
      getAccountId: () => '101',
      async getCollections(collections) {
        requested.push(collections);
        return {
          movies: [],
          shows: collections.includes('shows') ? [] : undefined,
          anime: collections.includes('anime') ? [entry] : undefined
        };
      },
      getCachedCollections: () => ({ movies: [], shows: [], anime: [entry] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage()),
    favorites: { get: () => [] },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);

  assert.deepEqual(requested, [['shows', 'anime']]);
  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'anime');
  assert.equal(result.status, 'watching');
  assert.equal(result.item.ids.simkl, 41422);

  service.stop();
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


test('Selecting an already-current Simkl Plan to Watch status restores a missing Lampa Later card without a provider write', async () => {
  const cardContext = createCardContextAdapter();
  const card = {
    id: 30983,
    source: 'tmdb',
    media_type: 'tv',
    type: 'Scripted',
    title: 'Detective Conan',
    year: 1996,
    first_air_date: '1996-01-08',
    ids: { tmdb: '30983' }
  };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb', mediaFormat: 'tv' });

  const entry = {
    status: 'plantowatch',
    anime_type: 'tv',
    anime: {
      title: 'Meitantei Conan',
      year: 1996,
      ids: { simkl: 41422, tmdb: '30983' }
    }
  };
  const later = [];
  let providerWrites = 0;
  let favoritesAdds = 0;
  const favorites = {
    get: () => later,
    add(item, type) {
      assert.equal(type, 'wath');
      favoritesAdds += 1;
      later.push(item);
    },
    remove(item, type) {
      assert.equal(type, 'wath');
      const index = later.indexOf(item);
      if (index >= 0) later.splice(index, 1);
    },
    on: () => () => {}
  };
  const library = {
    getAccountId: () => '101',
    getCollections: async (collections) => {
      assert.deepEqual(collections, ['shows', 'anime']);
      return { movies: [], shows: [], anime: [entry] };
    },
    getCachedCollections: () => ({ movies: [], shows: [], anime: [entry] }),
    invalidate() {}
  };
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request() {
        providerWrites += 1;
        throw new Error('An unchanged Simkl status must not be written again');
      }
    },
    library,
    storage: createStorageAdapter(fakeStorage()),
    favorites,
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.setStatus(card, 'plantowatch');

  assert.equal(result.state, 'resolved');
  assert.equal(result.status, 'plantowatch');
  assert.equal(result.unchanged, true);
  assert.equal(result.local.changed, true);
  assert.equal(providerWrites, 0);
  assert.equal(favoritesAdds, 1);
  assert.deepEqual(later, [card]);
  const links = service.getLocalState().links;
  assert.equal(links['anime:41422'].catalog, 'anime');
  assert.equal(links['anime:41422'].lampa_collection, 'shows');
  service.stop();
});

test('Adding a card to Lampa Later immediately sets Simkl Plan to Watch', async () => {
  const cardContext = createCardContextAdapter();
  const card = {
    id: 30983,
    source: 'tmdb',
    media_type: 'tv',
    type: 'Scripted',
    title: 'Detective Conan',
    year: 1996,
    first_air_date: '1996-01-08',
    ids: { tmdb: '30983' }
  };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb', mediaFormat: 'tv' });

  let remoteStatus = null;
  let providerWrites = 0;
  const later = [card];
  const listeners = new Map();
  const entry = {
    status: remoteStatus,
    anime_type: 'tv',
    anime: {
      title: 'Meitantei Conan',
      year: 1996,
      ids: { simkl: 41422, tmdb: '30983' }
    }
  };
  const favorites = {
    get: () => later,
    add(item, type) {
      assert.equal(type, 'wath');
      later.push(item);
    },
    remove(item, type) {
      assert.equal(type, 'wath');
      const index = later.indexOf(item);
      if (index >= 0) later.splice(index, 1);
    },
    on(type, listener) {
      listeners.set(type, listener);
      return () => listeners.delete(type);
    }
  };
  const library = {
    getAccountId: () => '101',
    getCollections: async (collections) => ({
      movies: [],
      shows: [],
      anime: collections.includes('anime') && remoteStatus
        ? [{ ...entry, status: remoteStatus }]
        : []
    }),
    getCachedCollections: () => ({
      movies: [],
      shows: [],
      anime: remoteStatus ? [{ ...entry, status: remoteStatus }] : []
    }),
    invalidate() {}
  };
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, body) {
        providerWrites += 1;
        assert.equal(method, 'POST');
        assert.equal(path, '/sync/add-to-list');
        assert.equal(body.anime[0].to, 'plantowatch');
        assert.equal(body.anime[0].ids.tmdb, '30983');
        remoteStatus = body.anime[0].to;
        return { added: { anime: [{ ids: { simkl: 41422, tmdb: '30983' } }] } };
      }
    },
    library,
    storage: createStorageAdapter(fakeStorage()),
    favorites,
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  service.start();
  assert.equal(typeof listeners.get('add'), 'function');
  await listeners.get('add')({ where: 'wath', card });

  assert.equal(remoteStatus, 'plantowatch');
  assert.equal(providerWrites, 1);
  assert.deepEqual(later, [card]);
  assert.equal(service.getLocalState().links['anime:41422'].catalog, 'anime');
  service.stop();
});

test('Selecting the current Plan to Watch item in the Simkl menu still invokes local Later reconciliation', async () => {
  const card = {
    id: 30983,
    source: 'tmdb',
    media_type: 'tv',
    type: 'Scripted',
    title: 'Detective Conan',
    year: 1996,
    first_air_date: '1996-01-08',
    ids: { tmdb: '30983' }
  };
  const stack = [
    { component: 'main', title: 'Home - TMDB' },
    {
      component: 'category_full',
      url: 'discover/tv?with_original_language=ja',
      source: 'tmdb',
      card_type: true
    },
    { component: 'full', method: 'tv', id: 30983, source: 'tmdb' }
  ];
  let fullListener = null;
  let menu = null;
  let enterHandler = null;
  let setStatusCalls = 0;
  let currentButton = null;

  function createButton() {
    return {
      length: 1,
      attributes: {},
      attr(name, value) { this.attributes[name] = value; return this; },
      find(selector) {
        if (selector === 'svg') return { html() { return this; } };
        if (selector === 'span') return { text() { return this; } };
        return { length: 0 };
      },
      on(name, callback) {
        if (name === 'hover:enter') enterHandler = callback;
        return this;
      }
    };
  }
  const actions = {
    length: 1,
    find(selector) {
      if (selector === '.lampa-sync-watchlist-button') return currentButton || { length: 0 };
      if (selector === '.button--book') return { last: () => ({ length: 0 }) };
      return { length: 0 };
    },
    append(button) { currentButton = button; return this; }
  };
  const body = { find: () => actions };
  const cardContext = createCardContextAdapter();
  const Lampa = {
    Activity: { all: () => stack },
    Listener: {
      follow(name, listener) { assert.equal(name, 'full'); fullListener = listener; },
      remove() {}
    },
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    Select: { show(value) { menu = value; } },
    Notice: { show() {} },
    Favorite: {}
  };
  const provider = {
    getAccountId: () => '101',
    capabilities: { statuses: { anime: ['watching', 'plantowatch', 'hold', 'completed', 'dropped'] } }
  };
  const watchlist = {
    async getStatus() {
      return {
        state: 'resolved',
        collection: 'anime',
        status: 'plantowatch',
        normalized: { catalog: 'anime', mediaFormat: 'tv' }
      };
    },
    async setStatus(_card, status) {
      setStatusCalls += 1;
      return { status, unchanged: true, local: { changed: true } };
    },
    onStatusChange: () => () => {}
  };
  const root = {
    jQuery(value) {
      if (value === '.full-start-new__buttons .lampa-sync-watchlist-button') {
        return currentButton || { length: 0 };
      }
      if (typeof value === 'string' && value.includes('lampa-sync-watchlist-button')) return createButton();
      return { text() { return this; } };
    },
    console
  };
  const ui = createWatchlistUI({
    Lampa, root, watchlist, provider,
    favorites: { get: () => [], on: () => () => {} },
    cardContext,
    createRemovalInterceptor: () => ({ start: () => true, stop() {} })
  });

  ui.start();
  fullListener({ type: 'start', data: { movie: card }, object: stack[2] });
  fullListener({ type: 'complite', data: { movie: card }, body, object: stack[2] });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(typeof enterHandler, 'function');

  await enterHandler();
  assert.ok(menu);
  const currentPlanItem = menu.items.find((item) => item.title === 'Plan to Watch');
  assert.ok(currentPlanItem);
  await currentPlanItem.onSelect();

  assert.equal(setStatusCalls, 1);
  ui.stop();
});
