import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimklFavoritesRepository } from '../src/providers/simkl/favorites-repository.js';

const lists = { movies: { id: 1 }, tv: { id: 2 }, anime: { id: 3 } };
function addResponse(overrides = {}) {
  return { added: 0, updated: 0, existing: 0, not_found: [], wrong_type: [], lists, ...overrides };
}
function removeResponse(overrides = {}) {
  return { deleted: 0, not_found: [], lists, ...overrides };
}
function provider(request, getAccountId = () => 'acct-1') {
  return { getAccountId, request };
}

test('favorites repository paginates lists and items and maps Simkl tv to internal shows', async () => {
  const calls = [];
  const repo = createSimklFavoritesRepository({ provider: provider(async (_method, path) => {
    calls.push(path);
    if (path === '/lists/user/acct-1?limit=500&page=1') return { lists: [{ id: 7, type: 'favorite', media_type: 'movies' }, { id: 8, type: 'favorite', media_type: 'tv' }], pagination: { total_pages: 2 } };
    if (path === '/lists/user/acct-1?limit=500&page=2') return { lists: [{ id: 9, type: 'favorite', media_type: 'anime' }] };
    if (path === '/lists/7?limit=500&page=1') return { items: [{ ids: { simkl_id: 101 }, title: 'One' }], pagination: { total_pages: 2 } };
    if (path === '/lists/7?limit=500&page=2') return { items: [{ ids: { simkl_id: 102 }, title: 'Two' }] };
    if (path === '/lists/8?limit=500&page=1') return { items: [{ ids: { simkl_id: 301 }, title: 'Show' }] };
    if (path === '/lists/9?limit=500&page=1') return { items: [{ ids: { simkl_id: 201 }, title: 'Anime', anime_type: 'movie' }] };
    throw new Error('unexpected ' + path);
  }) });
  const snapshot = await repo.getSnapshot();
  assert.deepEqual(snapshot.movies.map((item) => item.ids.simkl_id), [101, 102]);
  assert.deepEqual(snapshot.shows.map((item) => item.ids.simkl_id), [301]);
  assert.deepEqual(snapshot.anime.map((item) => item.ids.simkl_id), [201]);
  assert.equal(snapshot.anime[0].anime_type, 'movie');
  assert.equal(calls.length, 6);
});

test('empty favorites is valid; PRO, malformed and 429 responses are not treated as empty', async () => {
  const empty = createSimklFavoritesRepository({ provider: provider(async () => ({ lists: [], pagination: { total_pages: 1 } })) });
  assert.deepEqual(await empty.getSnapshot(), { movies: [], shows: [], anime: [] });

  for (const response of [{ error: 'premium_only' }, {}, { lists: null }, { error: 'not_found' }]) {
    const repo = createSimklFavoritesRepository({ provider: provider(async () => response) });
    await assert.rejects(() => repo.getFavoriteLists(), (error) => error.code === (response.error === 'premium_only' ? 'SIMKL_FAVORITES_PREMIUM_ONLY' : 'SIMKL_FAVORITES_INVALID_RESPONSE'));
  }

  const rateLimited = Object.assign(new Error('too many requests'), { status: 429 });
  const repo = createSimklFavoritesRepository({ provider: provider(async () => { throw rateLimited; }) });
  await assert.rejects(() => repo.getFavoriteLists(), { status: 429 });
});

test('favorites repository batches all media types in one add and one remove request', async () => {
  const calls = [];
  const repo = createSimklFavoritesRepository({ provider: provider(async (method, path, body) => {
    calls.push({ method, path, body });
    return method === 'POST' && path === '/lists/favorites'
      ? addResponse({ added: 3 })
      : removeResponse({ deleted: 3 });
  }) });

  const items = [
    { collection: 'movies', body: { ids: { tmdb: 'm1' } } },
    { collection: 'shows', body: { ids: { tvdb: 's1' } } },
    { collection: 'anime', body: { ids: { mal: 'a1' } } }
  ];
  const added = await repo.add(items);
  assert.equal(added.added, 3);
  assert.equal(calls.length, 1);
  assert.deepEqual(Object.keys(calls[0].body), ['movies', 'shows', 'anime']);
  assert.equal(calls[0].body.shows[0].ids.tvdb, 's1');

  const removed = await repo.remove(items);
  assert.equal(removed.deleted, 3);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].path, '/lists/favorites/remove');
});

test('favorites repository accepts the first TV favorite and returns the remote Shows list', async () => {
  const calls = [];
  const repo = createSimklFavoritesRepository({ provider: provider(async (method, path, body) => {
    calls.push({ method, path, body });
    return addResponse({ added: 1, lists: { tv: { id: 42, media_type: 'tv' } } });
  }) });

  const result = await repo.add([{ collection: 'shows', body: { title: 'Persisted Show', ids: { tmdb: 'show-12' } } }]);

  assert.equal(result.added, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].path, '/lists/favorites');
  assert.deepEqual(calls[0].body.movies, []);
  assert.deepEqual(calls[0].body.anime, []);
  assert.deepEqual(calls[0].body.shows, [{ title: 'Persisted Show', ids: { tmdb: 'show-12' } }]);
  assert.deepEqual(result.lists.tv, { id: 42, media_type: 'tv' });
});

test('favorites repository rejects not_found and wrong_type add responses and malformed remove responses', async () => {
  for (const response of [
    { movies: [] },
    addResponse({ not_found: [{ ids: { tmdb: 'missing' } }] }),
    addResponse({ wrong_type: [{ ids: { tmdb: 'wrong' }, type: 'tv' }] })
  ]) {
    const repo = createSimklFavoritesRepository({ provider: provider(async () => response) });
    await assert.rejects(() => repo.add([{ collection: 'movies', body: { ids: { tmdb: 'm1' } } }]), { code: 'SIMKL_FAVORITES_INVALID_RESPONSE' });
  }

  const badRemove = createSimklFavoritesRepository({ provider: provider(async () => ({ deleted: [], not_found: [] })) });
  await assert.rejects(() => badRemove.remove([{ collection: 'movies', body: { ids: { simkl_id: 1 } } }]), { code: 'SIMKL_FAVORITES_INVALID_RESPONSE' });
});


test('favorites repository chunks mutations at the documented 1000-item limit', async () => {
  const calls = [];
  const repo = createSimklFavoritesRepository({ provider: provider(async (method, path, body) => {
    calls.push({ method, path, body });
    const count = Object.values(body).reduce((total, rows) => total + rows.length, 0);
    return addResponse({ added: count });
  }) });
  const items = Array.from({ length: 1001 }, (_, index) => ({
    collection: 'movies',
    body: { ids: { tmdb: 'tmdb-' + index } }
  }));
  const result = await repo.add(items);
  assert.equal(result.added, 1001);
  assert.equal(calls.length, 2);
  assert.equal(Object.values(calls[0].body).reduce((total, rows) => total + rows.length, 0), 1000);
  assert.equal(Object.values(calls[1].body).reduce((total, rows) => total + rows.length, 0), 1);
});

test('favorites repository shares the library activity reader and checks account changes during snapshots', async () => {
  let sharedActivityCalls = 0;
  const sharedActivityForces = [];
  let providerCalls = 0;
  const repo = createSimklFavoritesRepository({
    provider: provider(async () => { providerCalls += 1; return { lists: [] }; }),
    activitiesProvider: { getActivities: async (force) => { sharedActivityCalls += 1; sharedActivityForces.push(force); return { custom_lists: { lists: { favorites: 't1' } } }; } }
  });
  const activities = await repo.getActivities();
  assert.equal(activities.custom_lists.lists.favorites, 't1');
  assert.equal(sharedActivityCalls, 1);
  assert.deepEqual(sharedActivityForces, [false]);
  await repo.getActivities(true);
  assert.deepEqual(sharedActivityForces, [false, true]);
  assert.equal(providerCalls, 0);

  let account = 'acct-1';
  const changing = createSimklFavoritesRepository({
    provider: provider(async (_method, path) => {
      if (path.includes('/lists/user/')) account = 'acct-2';
      return { lists: [], pagination: { total_pages: 1 } };
    }, () => account)
  });
  await assert.rejects(() => changing.getSnapshot(), { code: 'ACCOUNT_CONTEXT_CHANGED' });
});

test('favorites repository direct activity fallback bypasses cache when forced', async () => {
  const calls = [];
  const repo = createSimklFavoritesRepository({
    provider: provider(async (_method, _path, _body, options) => { calls.push(options); return { custom_lists: { lists: { favorites: 't1' } } }; })
  });

  await repo.getActivities();
  await repo.getActivities(true);
  assert.equal(calls[0].cacheTtlMs, 20_000);
  assert.equal(calls[1].cacheTtlMs, 0);
});
