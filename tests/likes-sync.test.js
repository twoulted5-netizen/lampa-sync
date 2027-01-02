import test from 'node:test';
import assert from 'node:assert/strict';
import { createLikesSyncFeature } from '../src/features/likes/likes-sync.js';
import { createCardContextAdapter } from '../src/lampa/card-context.js';

function setup({ remote = {}, local = [], stateDelay = 0, account = 'acct-1', rememberLocal = true, visible = false } = {}) {
  const remoteLists = {
    movies: (remote.movies || []).map((item) => structuredClone(item)),
    shows: (remote.shows || []).map((item) => structuredClone(item)),
    anime: (remote.anime || []).map((item) => structuredClone(item))
  };
  const cards = local.slice();
  const watchLater = [];
  const stateListeners = new Set();
  const eventListeners = new Map([['add', new Set()], ['remove', new Set()]]);
  const context = createCardContextAdapter();
  const remember = (card) => {
    const catalog = card.lampa_sync_catalog || 'movies';
    const mediaFormat = card.anime_type || (card.media_type === 'tv' ? 'tv' : card.media_type === 'movie' ? 'movie' : 'movie');
    context.remember(card, { catalog, source: 'tmdb', mediaFormat });
  };
  if (rememberLocal) cards.forEach(remember);
  let accountId = account;
  let activity = 'activity-1';
  let cachedActivity = null;
  let nextSimklId = 1000;
  let snapshotCalls = 0;
  let activityCalls = 0;
  const activityArguments = [];
  const provider = { getAccountId: () => accountId, isConnected: () => true };
  const repository = {
    remote: remoteLists,
    getActivities: async (force = false) => { activityCalls += 1; activityArguments.push(force); if (force || cachedActivity === null) cachedActivity = activity; return { custom_lists: { lists: { favorites: cachedActivity } } }; },
    getSnapshot: async () => { snapshotCalls += 1; return structuredClone(repository.remote); },
    add: async (items) => {
      for (const entry of items) {
        const ids = entry.body.ids || {};
        const exists = repository.remote[entry.collection].some((row) =>
          Object.entries(ids).some(([name, value]) => value !== null && typeof value !== 'undefined' && String(row.ids?.[name]) === String(value))
        );
        if (exists) continue;
        repository.remote[entry.collection].push({
          title: entry.body.title,
          year: entry.body.year,
          ids: { ...ids, simkl_id: ids.simkl_id || nextSimklId++ },
          ...(entry.collection === 'anime' ? { anime_type: entry.animeType || 'tv' } : {})
        });
      }
      return { ok: true };
    },
    remove: async (items) => {
      for (const entry of items) {
        const ids = entry.body.ids || {};
        repository.remote[entry.collection] = repository.remote[entry.collection].filter((row) =>
          !Object.entries(ids).some(([name, value]) => value !== null && typeof value !== 'undefined' && String(row.ids?.[name]) === String(value))
        );
      }
      return { ok: true };
    }
  };

  async function emitState() {
    for (const listener of [...stateListeners]) await listener({ target: 'favorite' });
  }
  async function emitEvent(name, card, where = 'like') {
    for (const listener of [...eventListeners.get(name)]) listener({ where, card });
  }
  const favorites = {
    get: (type = 'like') => type === 'like' ? cards : watchLater,
    add: async (card, type = 'like') => {
      const target = type === 'like' ? cards : watchLater;
      if (!target.some((item) => String(item.id) === String(card.id))) target.push(card);
      await emitEvent('add', card, type);
      if (stateDelay) await new Promise((resolve) => setTimeout(resolve, stateDelay));
      await emitState();
    },
    remove: async (card, type = 'like') => {
      const target = type === 'like' ? cards : watchLater;
      const index = target.findIndex((item) => String(item.id) === String(card.id));
      if (index >= 0) target.splice(index, 1);
      await emitEvent('remove', card, type);
      if (stateDelay) await new Promise((resolve) => setTimeout(resolve, stateDelay));
      await emitState();
    },
    on: (type, listener) => {
      const names = String(type).split(',').map((value) => value.trim()).filter(Boolean);
      names.forEach((name) => eventListeners.get(name)?.add(listener));
      return () => names.forEach((name) => eventListeners.get(name)?.delete(listener));
    },
    onStateChange: (listener) => { stateListeners.add(listener); return () => stateListeners.delete(listener); }
  };
  const mediaResolver = {
    resolve: async (entry, collection) => {
      const media = entry.movie || entry.show || entry.anime;
      const animeType = entry.anime_type || media.anime_type || null;
      const mediaFormat = collection === 'movies' ? 'movie' : collection === 'shows' ? 'tv' : animeType;
      const card = {
        id: String(media.ids?.tmdb || media.ids?.simkl_id),
        title: media.title,
        year: media.year,
        ids: media.ids,
        lampa_sync_catalog: collection,
        media_type: collection === 'anime' ? 'anime' : mediaFormat,
        ...(collection === 'anime' ? { anime_type: animeType } : {})
      };
      context.remember(card, { catalog: collection, source: 'tmdb', mediaFormat });
      return card;
    }
  };
  const storageData = new Map();
  const visibilityListeners = new Set();
  const root = {
    document: {
      hidden: !visible,
      addEventListener: (name, listener) => { if (name === 'visibilitychange') visibilityListeners.add(listener); },
      removeEventListener: (name, listener) => { if (name === 'visibilitychange') visibilityListeners.delete(listener); }
    }
  };
  const feature = createLikesSyncFeature({
    provider, repository, favorites, cardContext: context, mediaResolver,
    storage: { get: (key, fallback) => storageData.has(key) ? storageData.get(key) : fallback, set: (key, value) => storageData.set(key, structuredClone(value)) },
    root
  });
  return {
    feature, provider, repository, favorites, cards, watchLater, context, stateListeners, eventListeners, storageData,
    setActivity: (value) => { activity = value; },
    getActivityArguments: () => activityArguments.slice(),
    setAccount: (value) => { accountId = value; },
    getSnapshotCalls: () => snapshotCalls,
    getActivityCalls: () => activityCalls,
    visibilityListeners,
    emitEvent,
    emitState
  };
}

test('initial sync unions local TMDB-only and Simkl-only Likes without duplicates', async () => {
  const local = { id: 'tmdb-local', title: 'Local film', year: 2020, ids: { tmdb: 'tmdb-local' }, lampa_sync_catalog: 'movies', media_type: 'movie' };
  const h = setup({ local: [local], remote: { movies: [{ ids: { simkl_id: 77, tmdb: 'tmdb-remote' }, title: 'Remote film', year: 2021 }] } });
  const result = await h.feature.reconcile({ forceRemote: true });
  assert.equal(result.state, 'complete');
  assert.equal(h.repository.remote.movies.length, 2);
  assert.ok(h.repository.remote.movies.some((item) => item.ids.tmdb === 'tmdb-local'));
  assert.ok(h.cards.some((card) => String(card.ids?.simkl_id) === '77'));
  assert.equal(h.feature.getState().initialized, true);
  assert.equal(Object.hasOwn(h.feature.getState(), 'state'), false);
});

test('Lampa Like additions and removals propagate to Simkl; Watch Later changes are ignored', async () => {
  const h = setup();
  assert.equal((await h.feature.reconcile({ forceRemote: true })).state, 'complete');
  h.feature.start();

  const card = { id: 'tmdb-3', title: 'Local addition', year: 2022, ids: { tmdb: 'tmdb-3' }, lampa_sync_catalog: 'movies', media_type: 'movie' };
  h.context.remember(card, { catalog: 'movies', source: 'tmdb', mediaFormat: 'movie' });
  await h.favorites.add(card, 'like');
  assert.ok(h.repository.remote.movies.some((item) => item.ids.tmdb === 'tmdb-3'));

  await h.favorites.remove(card, 'like');
  assert.equal(h.repository.remote.movies.some((item) => item.ids.tmdb === 'tmdb-3'), false);

  const before = h.getSnapshotCalls();
  await h.favorites.add({ id: 'later-1', title: 'Later only' }, 'wath');
  assert.equal(h.getSnapshotCalls(), before);
  h.feature.stop();
});

test('Simkl Favorites additions and removals propagate to Lampa through native state confirmation', async () => {
  const h = setup({ remote: { movies: [{ ids: { simkl_id: 1 }, title: 'First', year: 2020 }] }, stateDelay: 20 });
  assert.equal((await h.feature.reconcile({ forceRemote: true })).state, 'complete');
  h.feature.start();

  h.repository.remote.movies.push({ ids: { simkl_id: 2 }, title: 'Remote addition', year: 2021 });
  h.setActivity('activity-2');
  const added = await h.feature.poll({ refreshActivities: true });
  assert.equal(added.state, 'complete');
  assert.deepEqual(h.getActivityArguments(), [true]);
  const imported = h.cards.find((card) => String(card.ids?.simkl_id) === '2');
  assert.ok(imported);

  h.repository.remote.movies = h.repository.remote.movies.filter((item) => String(item.ids.simkl_id) !== '2');
  h.setActivity('activity-3');
  const removed = await h.feature.poll({ refreshActivities: true });
  assert.equal(removed.state, 'complete');
  assert.equal(h.cards.some((card) => String(card.ids?.simkl_id) === '2'), false);
  h.feature.stop();
});

test('Anime movie and TV collections stay separate and missing anime_type is unresolved', async () => {
  const movie = { ids: { simkl_id: 41, mal: 'mal-movie' }, title: 'Anime Movie', year: 2020, anime_type: 'movie' };
  const tv = { ids: { simkl_id: 42, mal: 'mal-tv' }, title: 'Anime Series', year: 2021, anime_type: 'tv' };
  const h = setup({ remote: { anime: [movie, tv] } });
  const result = await h.feature.reconcile({ forceRemote: true });
  assert.equal(result.state, 'complete');
  const importedMovie = h.cards.find((card) => String(card.ids?.simkl_id) === '41');
  const importedTv = h.cards.find((card) => String(card.ids?.simkl_id) === '42');
  assert.equal(h.context.resolve(importedMovie).mediaFormat, 'movie');
  assert.equal(h.context.resolve(importedTv).mediaFormat, 'tv');
  assert.equal(h.repository.remote.movies.length, 0);
  assert.equal(h.repository.remote.shows.length, 0);

  const invalid = setup({ remote: { anime: [{ ids: { simkl_id: 43 }, title: 'Unknown anime format', year: 2022 }] } });
  assert.equal((await invalid.feature.reconcile({ forceRemote: true })).state, 'unresolved');
  assert.equal(invalid.cards.length, 0);
});

test('local Anime Movie is uploaded to Simkl anime, not movies', async () => {
  const card = { id: 'anime-movie-tmdb', title: 'Anime Movie', year: 2020, ids: { tmdb: 'anime-movie-tmdb' }, lampa_sync_catalog: 'anime', media_type: 'anime', anime_type: 'movie' };
  const h = setup({ local: [card] });
  h.context.remember(card, { catalog: 'anime', source: 'tmdb', mediaFormat: 'movie' });
  const result = await h.feature.reconcile({ forceRemote: true });
  assert.equal(result.state, 'complete');
  assert.equal(h.repository.remote.movies.length, 0);
  assert.equal(h.repository.remote.anime.length, 1);
  assert.equal(h.repository.remote.anime[0].anime_type, 'movie');
});


test('a cross-collection identity is unresolved rather than duplicated into the wrong Simkl list', async () => {
  const local = { id: 'shared-tmdb', title: 'Same title', year: 2020, ids: { tmdb: 'shared-tmdb' }, lampa_sync_catalog: 'movies', media_type: 'movie' };
  const h = setup({ local: [local], remote: { anime: [{ ids: { simkl_id: 501, tmdb: 'shared-tmdb' }, title: 'Same title', year: 2020, anime_type: 'movie' }] } });
  const result = await h.feature.reconcile({ forceRemote: true });
  assert.equal(result.state, 'unresolved');
  assert.equal(h.repository.remote.movies.length, 0);
  assert.equal(h.repository.remote.anime.length, 1);
});

test('persisted Lampa movie and TV cards recover collection without transient context', async () => {
  const movie = { id: 'movie-11', source: 'tmdb', title: 'Persisted Movie', release_date: '2020-04-01' };
  const show = { id: 'show-12', source: 'tmdb', name: 'Persisted Show', number_of_seasons: 2 };
  const h = setup({ local: [movie, show], rememberLocal: false });
  const result = await h.feature.reconcile({ forceRemote: true });
  assert.equal(result.state, 'complete');
  assert.deepEqual(h.repository.remote.movies.map((item) => item.ids.tmdb), ['movie-11']);
  assert.deepEqual(h.repository.remote.shows.map((item) => item.ids.tmdb), ['show-12']);
  assert.deepEqual(h.repository.remote.anime, []);
});

test('persisted clearCard-shaped TV uses a unique remote TMDB ID and removes a remotely deleted Show', async () => {
  const h = setup({
    local: [{ id: 'tv-123', source: 'tmdb', name: 'Título localizado', number_of_seasons: 3, first_air_date: '2021-04-01' }],
    rememberLocal: false
  });
  h.storageData.set('lampa_sync_likes_sync_v1', {
    account_id: 'acct-1',
    initialized: true,
    remote_activity: 'activity-0',
    baseline: { 'shows:77': true },
    remote: { shows: [{ ids: { simkl_id: 77, tmdb: 'tv-123' }, title: 'Original title', year: 2020 }], movies: [], anime: [] }
  });
  const adds = [];
  const originalAdd = h.repository.add;
  h.repository.add = async (items) => { adds.push(items); return originalAdd(items); };

  const result = await h.feature.poll({ refreshActivities: true });

  assert.equal(result.state, 'complete');
  assert.equal(h.cards.length, 0);
  assert.deepEqual(adds, []);
  assert.deepEqual(h.repository.remote.shows, []);
});

test('duplicate remote Show external IDs remain unresolved and are never uploaded', async () => {
  const h = setup({
    local: [{ id: 'tv-duplicate', source: 'tmdb', name: 'Localized duplicate', number_of_seasons: 2, first_air_date: '2021-01-01' }],
    remote: { shows: [
      { ids: { simkl_id: 81, tmdb: 'tv-duplicate' }, title: 'First row', year: 2021 },
      { ids: { simkl_id: 82, tmdb: 'tv-duplicate' }, title: 'Second row', year: 2021 }
    ] },
    rememberLocal: false
  });
  h.storageData.set('lampa_sync_likes_sync_v1', {
    account_id: 'acct-1', initialized: true, remote_activity: 'activity-0',
    baseline: { 'shows:81': true, 'shows:82': true },
    remote: { shows: [
      { ids: { simkl_id: 81, tmdb: 'tv-duplicate' }, title: 'First row', year: 2021 },
      { ids: { simkl_id: 82, tmdb: 'tv-duplicate' }, title: 'Second row', year: 2021 }
    ], movies: [], anime: [] }
  });
  const adds = [];
  const removes = [];
  h.repository.add = async (items) => { adds.push(items); return { ok: true }; };
  h.repository.remove = async (items) => { removes.push(items); return { ok: true }; };

  const result = await h.feature.poll({ refreshActivities: true });

  assert.equal(result.state, 'unresolved');
  assert.equal(result.unresolved.some((row) => row.unresolved === 'ambiguous:external-id'), true);
  assert.deepEqual(adds, []);
  assert.deepEqual(removes, []);
  assert.equal(h.repository.remote.shows.length, 2);
  assert.equal(h.cards.length, 1);
});

test('one unresolved favorite does not block unrelated safe reconciliation', async () => {
  const safe = { id: 'safe-1', source: 'tmdb', type: 'movie', title: 'Safe Movie', year: 2020 };
  const unknown = { id: 'unknown-1', title: 'Unknown Catalog', year: 2020 };
  const h = setup({ local: [safe, unknown], rememberLocal: false });
  const result = await h.feature.reconcile({ forceRemote: true });
  assert.equal(result.state, 'partial');
  assert.equal(h.repository.remote.movies.length, 1);
  assert.equal(h.repository.remote.movies[0].ids.tmdb, 'safe-1');
  assert.equal(h.feature.getState().initialized, true);
});

test('failed remote mutation never advances baseline and retry converges without duplication', async () => {
  const first = { id: 'retry-1', source: 'tmdb', type: 'movie', title: 'Retry One', year: 2020 };
  const second = { id: 'retry-2', source: 'tmdb', type: 'movie', title: 'Retry Two', year: 2021 };
  const h = setup({ local: [first, second], rememberLocal: false });
  const add = h.repository.add;
  let fail = true;
  h.repository.add = async (items) => {
    await add(items.slice(0, 1));
    if (fail) {
      fail = false;
      throw new Error('simulated partial remote write');
    }
    return add(items.slice(1));
  };
  assert.equal((await h.feature.reconcile({ forceRemote: true })).state, 'failed');
  assert.equal(h.storageData.size, 0);
  assert.equal(h.repository.remote.movies.length, 1);
  assert.equal((await h.feature.reconcile({ forceRemote: true })).state, 'complete');
  assert.equal(h.repository.remote.movies.length, 2);
  assert.equal(h.feature.getState().baseline_count, 2);
});

test('Likes start only binds local Favorite events; remote polling is owned by the shared Sync Engine', async () => {
  const remote = { movies: [{ ids: { simkl_id: 88, tmdb: 'startup-1' }, title: 'Startup Movie', year: 2022 }] };
  const h = setup({ remote, visible: true });
  await h.feature.start();
  assert.equal(h.cards.some((card) => String(card.ids?.simkl_id) === '88'), false);
  assert.equal(h.feature.getState().initialized, false);
  assert.equal(h.visibilityListeners.size, 0);
  h.feature.stop();
});

test('Favorite event payloads distinguish Like from Watch Later and tolerate add/remove event types', async () => {
  const h = setup();
  await h.feature.reconcile({ forceRemote: true });
  h.feature.start();
  const card = { id: 'event-1', source: 'tmdb', type: 'movie', title: 'Event Movie', year: 2022 };
  h.context.remember(card, { catalog: 'movies', source: 'tmdb', mediaFormat: 'movie' });
  await h.favorites.add(card, 'like');
  await h.emitEvent('add', card, 'wath');
  await h.emitEvent('add', card, 'like');
  assert.ok(h.repository.remote.movies.some((item) => item.ids.tmdb === 'event-1'));
  h.feature.stop();
});

test('account switch during a pending snapshot aborts without saving another account baseline', async () => {
  const h = setup();
  let resolveSnapshot;
  h.repository.getSnapshot = () => new Promise((resolve) => { resolveSnapshot = resolve; });
  const pending = h.feature.reconcile({ forceRemote: true });
  await new Promise((resolve) => setImmediate(resolve));
  h.setAccount('acct-2');
  resolveSnapshot({ movies: [], shows: [], anime: [] });
  const result = await pending;
  assert.equal(result.state, 'failed');
  assert.equal(h.storageData.size, 0);
});

test('likes polling uses activities only as a change signal and creates no interval', async () => {
  const h = setup();
  const initial = await h.feature.poll();
  assert.equal(initial.state, 'complete');
  const before = h.getSnapshotCalls();
  const beforeActivities = h.getActivityCalls();
  const result = await h.feature.poll();
  assert.equal(result.state, 'complete');
  assert.equal(h.getSnapshotCalls(), before);
  assert.equal(h.getActivityCalls() - beforeActivities, 1);
});
