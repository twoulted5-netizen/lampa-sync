import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageAdapter, migrateLegacyStorage } from '../src/runtime/storage.js';
import { createRequestGovernor, ProviderCooldownError } from '../src/infrastructure/request-governor.js';
import { normalizeLampaCard } from '../src/lampa/card-context.js';
import { createFavoriteRemovalInterceptor } from '../src/lampa/favorite-removal-interceptor.js';
import { simklCollectionFromLampa, simklEntryIdentity } from '../src/providers/simkl/identity.js';
import { SIMKL_CAPABILITIES } from '../src/providers/simkl/capabilities.js';
import { resolveMediaIdentity } from '../src/shared/media-identity-resolver.js';
import { setInstalledPluginName } from '../src/lampa/plugin-registration.js';
import { accountStatusDescription, rateLimitDescription, SETTINGS_COMPONENT_ICON, settingsComponentName } from '../src/ui/settings-presentation.js';
import { nextSimklQuotaResetAt } from '../src/infrastructure/simkl-rate-limit.js';
import { SIMKL_STATUS_ICONS, simklStatusSvg } from '../src/ui/status-icons.js';

function fakeStorage(initial = {}, options = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get(key, fallback) { return data.has(key) ? structuredClone(data.get(key)) : fallback; },
    set(key, value) {
      if (options.failSetKey === key) throw new Error('write failed');
      data.set(key, structuredClone(value));
    },
    remove(key) {
      // This represents Lampa.Storage.remove(fieldName, value), not key deletion.
      if (options.failRemoveKey === key) throw new Error('remove failed');
    },
    removeKey(key) { data.delete(key); }
  };
}

test('legacy refresh token and settings migrate, verify, and remove old keys', () => {
  const native = fakeStorage({
    bylampa_simkl_client_id: 'public-client-id',
    bylampa_simkl_remember_auth: true,
    bylampa_simkl_remembered_refresh_v1: {
      client_id: 'public-client-id',
      refresh_token: 'secret-token',
      refresh_expires_at: 1900000000000
    }
  });
  const report = migrateLegacyStorage({ storage: createStorageAdapter(native) });

  assert.ok(report.migrated.includes('simkl-client-id'));
  assert.ok(report.migrated.includes('remember-auth'));
  assert.ok(report.migrated.includes('simkl-refresh-token'));
  assert.equal(native.data.has('bylampa_simkl_client_id'), false);
  assert.equal(native.data.has('bylampa_simkl_remember_auth'), false);
  assert.equal(native.data.has('bylampa_simkl_remembered_refresh_v1'), false);
  assert.equal(native.data.get('lampa_sync_simkl_client_id'), 'public-client-id');
  assert.equal(native.data.get('lampa_sync_simkl_refresh_token_v1').refresh_token, 'secret-token');
});

test('failed legacy write retains old value and does not mark migration complete', () => {
  const native = fakeStorage({ bylampa_simkl_client_id: 'client-id' }, {
    failSetKey: 'lampa_sync_simkl_client_id'
  });
  const report = migrateLegacyStorage({
    storage: createStorageAdapter(native),
    migrations: [{ id: 'client', from: 'bylampa_simkl_client_id', to: 'lampa_sync_simkl_client_id', validate: (v) => typeof v === 'string' }]
  });

  assert.deepEqual(report.failed, ['client']);
  assert.equal(native.data.get('bylampa_simkl_client_id'), 'client-id');
  assert.equal(native.data.has('lampa_sync_simkl_client_id'), false);
});

test('conflicting pre-existing new value is not overwritten and legacy is retained', () => {
  const native = fakeStorage({
    bylampa_simkl_client_id: 'old-client',
    lampa_sync_simkl_client_id: 'new-client'
  });
  const report = migrateLegacyStorage({
    storage: createStorageAdapter(native),
    migrations: [{ id: 'client', from: 'bylampa_simkl_client_id', to: 'lampa_sync_simkl_client_id', validate: (v) => typeof v === 'string' }]
  });

  assert.deepEqual(report.conflicts, ['client']);
  assert.equal(native.data.get('lampa_sync_simkl_client_id'), 'new-client');
  assert.equal(native.data.get('bylampa_simkl_client_id'), 'old-client');
});

test('migration is idempotent', () => {
  const native = fakeStorage({ bylampa_simkl_scrobble_enabled: false });
  const storage = createStorageAdapter(native);
  const mapping = [{ id: 'scrobble', from: 'bylampa_simkl_scrobble_enabled', to: 'lampa_sync_scrobble_enabled', validate: (v) => typeof v === 'boolean' }];

  migrateLegacyStorage({ storage, migrations: mapping });
  const second = migrateLegacyStorage({ storage, migrations: mapping });

  assert.deepEqual(second.alreadyPresent, ['scrobble']);
  assert.equal(native.data.get('lampa_sync_scrobble_enabled'), false);
});

test('request governor applies provider-wide cooldown after 429 and resumes queued requests', async () => {
  let calls = 0;
  const clock = createFakeClock(1000);
  const governor = createRequestGovernor({
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    defaultCooldownMs: 5000
  });

  const first = governor.execute({
    providerId: 'simkl',
    accountId: 'account-1',
    operation: 'GET list',
    run: async () => {
      calls += 1;
      const error = new Error('user limit');
      error.status = 429;
      error.apiCode = 'user_limit_exceeded';
      error.retryAfterMs = 4000;
      throw error;
    }
  });
  const second = governor.execute({
    providerId: 'simkl',
    accountId: 'account-1',
    operation: 'POST scrobble',
    run: async () => { calls += 1; return 'resumed'; }
  });

  await assert.rejects(first, (error) => error.status === 429);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.equal(governor.getCooldown('simkl', 'account-1'), 5000);
  assert.equal(governor.getQueueState('simkl', 'account-1').queued, 1);
  await clock.advance(3999);
  assert.equal(calls, 1);
  await clock.advance(1);
  assert.equal(await second, 'resumed');
  assert.equal(calls, 2);
  assert.equal(governor.getCooldown('simkl', 'account-1'), 0);
});

test('request governor de-duplicates same scoped cache request', async () => {
  let calls = 0;
  const governor = createRequestGovernor();
  const run = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return { items: [1] };
  };
  const args = {
    providerId: 'simkl',
    accountId: 'account-1',
    operation: 'GET anime',
    cacheKey: 'anime',
    run
  };

  const [left, right] = await Promise.all([governor.execute(args), governor.execute(args)]);
  assert.equal(calls, 1);
  assert.deepEqual(left, right);
});

test('Anime movie catalog remains Simkl Anime and receives all five statuses', () => {
  const card = normalizeLampaCard({ id: 14092, title: 'Ghost in the Shell', media_type: 'movie' }, {
    catalog: 'anime',
    source: 'cub'
  });
  const resolved = simklCollectionFromLampa(card);

  assert.equal(card.mediaFormat, 'movie');
  assert.equal(resolved.collection, 'anime');
  assert.deepEqual(SIMKL_CAPABILITIES.statuses.anime, [
    'watching', 'plantowatch', 'hold', 'completed', 'dropped'
  ]);
  assert.deepEqual(SIMKL_CAPABILITIES.statuses.movies, ['plantowatch', 'completed', 'dropped']);
});

test('Lampa card context preserves explicit anime type even when media format is movie', () => {
  const anime = { id: 3, source: 'tmdb', type: 'anime', media_type: 'movie', title: 'Anime film' };
  assert.equal(normalizeLampaCard(anime).catalog, 'anime');
});

test('different canonical Simkl IDs never match through a shared TMDB ID', () => {
  const target = {
    provider: { id: '39956', collection: 'anime' },
    externalIds: { tmdb: '14092', imdb: 'tt1260502' },
    title: 'Ghost in the Shell 2.0',
    year: 2008
  };
  const candidate = {
    provider: { id: '37585', collection: 'anime' },
    externalIds: { tmdb: '14092', imdb: 'tt1260502' },
    title: 'Ghost in the Shell',
    year: 1995
  };

  assert.equal(resolveMediaIdentity(target, [candidate]).state, 'not-found');
});

test('ambiguous shared external ID is not guessed', () => {
  const target = {
    provider: { id: null, collection: 'anime' },
    externalIds: { tmdb: '14092' },
    title: 'Ghost in the Shell',
    year: 1995
  };
  const candidates = ['37585', '39956'].map((id) => ({
    provider: { id, collection: 'anime' },
    externalIds: { tmdb: '14092' },
    title: 'Ghost in the Shell',
    year: 1995
  }));

  assert.equal(resolveMediaIdentity(target, candidates).state, 'ambiguous');
});


test('shared identity resolver does not compare series runtime as if it were movie duration', () => {
  const target = {
    provider: { id: null, collection: 'shows' },
    externalIds: { tmdb: '123' },
    title: 'Example Series', year: 2020, runtime: 42, mediaFormat: 'tv'
  };
  const candidate = {
    provider: { id: '456', collection: 'shows' },
    externalIds: { tmdb: '123' },
    title: 'Example Series', year: 2020, runtime: 1600, mediaFormat: 'tv'
  };

  const result = resolveMediaIdentity(target, [candidate]);
  assert.equal(result.state, 'resolved');
  assert.equal(result.candidate.provider.id, '456');
});

test('shared identity resolver accepts a one-year release-date difference but rejects larger drift', () => {
  const target = {
    provider: { id: null, collection: 'movies' },
    externalIds: { tmdb: '15635' },
    title: 'Beethoven', year: 1991, runtime: 87, mediaFormat: 'movie'
  };
  const oneYearDrift = {
    provider: { id: '66374', collection: 'movies' },
    externalIds: { tmdb: '15635' },
    title: 'Beethoven', year: 1992, runtime: 87, mediaFormat: 'movie'
  };
  const twoYearDrift = { ...oneYearDrift, year: 1993 };

  assert.equal(resolveMediaIdentity(target, [oneYearDrift]).state, 'resolved');
  assert.equal(resolveMediaIdentity(target, [twoYearDrift]).state, 'not-found');
});

test('shared identity resolver selects the Beethoven feature by runtime in either sync direction', () => {
  const target = {
    provider: { id: null, collection: 'movies' },
    externalIds: { tmdb: '15635' },
    title: 'Beethoven',
    year: 1991,
    runtime: 87
  };
  const candidates = [
    { provider: { id: '2934727', collection: 'movies' }, externalIds: { tmdb: '15635' }, title: 'Beethoven', year: 1991, runtime: 4 },
    { provider: { id: '66374', collection: 'movies' }, externalIds: { tmdb: '15635' }, title: 'Beethoven', year: 1992, runtime: 87 }
  ];

  const result = resolveMediaIdentity(target, candidates);
  assert.equal(result.state, 'resolved');
  assert.equal(result.candidate.provider.id, '66374');
  assert.equal(result.method, 'external-id-metadata');
});

test('shared identity resolver refuses duplicate records when runtime evidence is absent', () => {
  const target = {
    provider: { id: null, collection: 'movies' },
    externalIds: { tmdb: '15635' },
    title: 'Beethoven',
    year: 1991
  };
  const candidates = ['2934727', '66374'].map((id) => ({
    provider: { id, collection: 'movies' },
    externalIds: { tmdb: '15635' },
    title: 'Beethoven',
    year: 1991
  }));

  assert.equal(resolveMediaIdentity(target, candidates).state, 'ambiguous');
});

test('shared identity resolver stays ambiguous when one duplicate lacks runtime evidence', () => {
  const target = {
    provider: { id: null, collection: 'movies' },
    externalIds: { tmdb: '15635' },
    title: 'Beethoven', year: 1991, runtime: 87, mediaFormat: 'movie'
  };
  const candidates = [
    { provider: { id: '2934727', collection: 'movies' }, externalIds: { tmdb: '15635' }, title: 'Beethoven', year: 1991, runtime: 4, mediaFormat: 'movie' },
    { provider: { id: '66374', collection: 'movies' }, externalIds: { tmdb: '15635' }, title: 'Beethoven', year: 1991, mediaFormat: 'movie' }
  ];

  const result = resolveMediaIdentity(target, candidates);
  assert.equal(result.state, 'ambiguous');
  assert.equal(result.method, 'external-id-metadata-runtime-incomplete');
});

test('TMDB resolver refuses duplicate Simkl records when their runtime evidence is missing', async () => {
  const { createLampaMediaResolver } = await import('../src/lampa/media-resolver.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  let requestCount = 0;
  const resolver = createLampaMediaResolver({
    Lampa: { Api: { sources: { tmdb: { get(_path, _params, success) {
      requestCount += 1;
      success({ id: 15635, title: 'Beethoven', release_date: '1991-04-03', runtime: 87 });
    } } } } },
    cardContext: createCardContextAdapter()
  });
  const entry = { movie: { title: 'Beethoven', year: 1991, ids: { simkl: 2934727, tmdb: 15635 } } };
  const candidates = [
    entry,
    { movie: { title: 'Beethoven', year: 1992, ids: { simkl: 66374, tmdb: 15635 } } }
  ];

  await assert.rejects(resolver.resolve(entry, 'movies', { candidates }),
    (error) => error.code === 'AMBIGUOUS_SIMKL_IDENTITY');
  assert.equal(requestCount, 0, 'ambiguous Simkl identity must be rejected before a TMDB lookup');
});

test('TMDB resolver enriches duplicate Simkl identities and rejects the wrong Beethoven cut', async () => {
  const { createLampaMediaResolver } = await import('../src/lampa/media-resolver.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const tmdbRequests = [];
  const detailRequests = [];
  const repository = createSimklLibraryRepository({
    provider: {
      getAccountId: () => '101',
      async request(_method, path) {
        detailRequests.push(path);
        if (path === '/movies/2934727') return { runtime: 4 };
        if (path === '/movies/66374') return { year: 1992, runtime: 87 };
        throw new Error('Unexpected request: ' + path);
      },
      invalidateCache() {}
    },
    storage: createStorageAdapter(fakeStorage({}))
  });
  let enrichedCandidates = null;
  const resolver = createLampaMediaResolver({
    Lampa: { Api: { sources: { tmdb: { get(path, _params, success) {
      tmdbRequests.push(path);
      success({ id: 15635, title: 'Beethoven', original_title: 'Beethoven', release_date: '1991-04-03', runtime: 87 });
    } } } } },
    cardContext: createCardContextAdapter(),
    enrichIdentityCandidates: async (...args) => {
      enrichedCandidates = await repository.enrichIdentityCandidates(...args);
      return enrichedCandidates;
    }
  });
  const makeEntry = (simklId) => ({
    status: 'plantowatch',
    movie: { title: 'Beethoven', year: 1991, ids: { simkl: simklId, tmdb: 15635 } }
  });
  const short = makeEntry(2934727);
  const feature = makeEntry(66374);
  const candidates = [short, feature];

  await assert.rejects(resolver.resolve(short, 'movies', { candidates }),
    (error) => error.code === 'TMDB_IDENTITY_NOT_FOUND');
  const resolved = await resolver.resolve(feature, 'movies', { candidates: enrichedCandidates });
  assert.equal(resolved.id, 15635);
  assert.equal(resolved.runtime, 87);
  assert.deepEqual(detailRequests, ['/movies/2934727', '/movies/66374']);
  assert.deepEqual(tmdbRequests, ['movie/15635', 'movie/15635']);
});

test('completion threshold migrates as percentage without unit conversion', () => {
  const native = fakeStorage({ bylampa_simkl_min_progress: 80 });
  const report = migrateLegacyStorage({
    storage: createStorageAdapter(native),
    migrations: [{
      id: 'completion',
      from: 'bylampa_simkl_min_progress',
      to: 'lampa_sync_scrobble_completion_percent',
      validate: (value) => Number.isFinite(value) && value >= 50 && value <= 100
    }]
  });

  assert.deepEqual(report.migrated, ['completion']);
  assert.equal(native.data.get('lampa_sync_scrobble_completion_percent'), 80);
});

test('obsolete remote Watchlist cache fills only missing fields for the same account', async () => {
  const { migrateLegacyWatchlistCacheDonor } = await import('../src/runtime/storage.js');
  const native = fakeStorage({
    lampa_sync_watchlist_cache_v1: {
      account_id: '123',
      movies: [{ id: 'canonical-movie' }]
    },
    bylampa_simkl_remote_watchlist_sync_v1: {
      account_id: '123',
      movies: [{ id: 'stale-movie' }],
      shows: [{ id: 'show-1' }],
      anime: [{ id: 'anime-1' }],
      activity_movies: { all: 'old' },
      activity_tv_shows: { all: 'show-snapshot' }
    }
  });
  const result = migrateLegacyWatchlistCacheDonor({ storage: createStorageAdapter(native) });
  const migrated = native.data.get('lampa_sync_watchlist_cache_v1');

  assert.equal(result.state, 'merged');
  assert.deepEqual(migrated.movies, [{ id: 'canonical-movie' }]);
  assert.deepEqual(migrated.shows, [{ id: 'show-1' }]);
  assert.deepEqual(migrated.anime, [{ id: 'anime-1' }]);
  assert.deepEqual(migrated.activity_movies, { all: 'old' });
  assert.equal(native.data.has('bylampa_simkl_remote_watchlist_sync_v1'), false);
});

test('obsolete remote Watchlist cache from another account is retained, not merged', async () => {
  const { migrateLegacyWatchlistCacheDonor } = await import('../src/runtime/storage.js');
  const native = fakeStorage({
    lampa_sync_watchlist_cache_v1: { account_id: '123', movies: [] },
    bylampa_simkl_remote_watchlist_sync_v1: { account_id: '999', movies: [{ id: 'foreign' }] }
  });
  const result = migrateLegacyWatchlistCacheDonor({ storage: createStorageAdapter(native) });

  assert.equal(result.state, 'account-conflict');
  assert.deepEqual(native.data.get('lampa_sync_watchlist_cache_v1'), { account_id: '123', movies: [] });
  assert.equal(native.data.has('bylampa_simkl_remote_watchlist_sync_v1'), true);
});


test('Lampa Anime catalog context survives a cloned movie card', async () => {
  const { createCardContextAdapter, normalizeLampaCard } = await import('../src/lampa/card-context.js');
  const adapter = createCardContextAdapter();
  const original = {
    id: 14092,
    source: 'cub',
    media_type: 'movie',
    ids: { tmdb: 14092 }
  };
  adapter.remember(original, { catalog: 'anime', source: 'cub' });
  const cloned = structuredClone(original);
  const context = adapter.resolve(cloned);
  const card = normalizeLampaCard(cloned, context);

  assert.equal(context.state, 'resolved');
  assert.equal(card.catalog, 'anime');
  assert.equal(card.mediaFormat, 'movie');
});

test('card context refuses to guess when the same identity appeared in Anime and Movies catalogs', async () => {
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const adapter = createCardContextAdapter();
  const animeCard = { id: 14092, source: 'cub', media_type: 'movie', ids: { tmdb: 14092 } };
  const movieCard = { id: 14092, source: 'cub', media_type: 'movie', ids: { tmdb: 14092 } };
  adapter.remember(animeCard, { catalog: 'anime', source: 'cub' });
  adapter.remember(movieCard, { catalog: 'movies', source: 'cub' });

  const cloneWithoutToken = { id: 14092, source: 'tmdb', media_type: 'movie', ids: { tmdb: 14092 } };
  assert.equal(adapter.resolve(cloneWithoutToken).state, 'ambiguous');
});

test('status service gives Anime movies all five statuses, unlike Movies collection', async () => {
  const { createStatusService } = await import('../src/features/watchlist/status-service.js');
  const provider = { capabilities: SIMKL_CAPABILITIES };
  const service = createStatusService(provider);
  const animeMovie = { provider: { collection: 'anime' }, mediaFormat: 'movie' };
  const ordinaryMovie = { provider: { collection: 'movies' }, mediaFormat: 'movie' };

  assert.deepEqual(service.listAvailable(animeMovie), [
    'watching', 'plantowatch', 'hold', 'completed', 'dropped'
  ]);
  assert.equal(service.assertAllowed(animeMovie, 'watching'), true);
  assert.throws(() => service.assertAllowed(ordinaryMovie, 'watching'), (error) => error.code === 'UNSUPPORTED_STATUS');
});


test('a 429 pauses queued work from every feature module without discarding it', async () => {
  let releaseFirst;
  let laterCalls = 0;
  const clock = createFakeClock(1000);
  const governor = createRequestGovernor({
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    maxConcurrent: 1,
    maxQueued: 10
  });
  const gate = new Promise((resolve) => { releaseFirst = resolve; });

  const first = governor.execute({
    providerId: 'simkl',
    accountId: 'account-1',
    operation: 'GET library',
    run: async () => {
      await gate;
      const error = new Error('limited');
      error.status = 429;
      error.apiCode = 'user_limit_exceeded';
      error.retryAfterMs = 10_000;
      throw error;
    }
  });
  const second = governor.execute({
    providerId: 'simkl',
    accountId: 'account-1',
    operation: 'POST scrobble',
    run: async () => { laterCalls += 1; return true; }
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(governor.getQueueState('simkl', 'account-1').queued, 1);
  releaseFirst();
  await assert.rejects(first, (error) => error.status === 429);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(laterCalls, 0);
  assert.equal(governor.getQueueState('simkl', 'account-1').queued, 1);
  await clock.advance(9999);
  assert.equal(laterCalls, 0);
  await clock.advance(1);
  assert.equal(await second, true);
  assert.equal(laterCalls, 1);
  assert.equal(governor.getQueueState('simkl', 'account-1').queued, 0);
});

test('Simkl 400 RATE_LIMIT applies a shared 20-second cooldown', async () => {
  const clock = createFakeClock(1000);
  const governor = createRequestGovernor({
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    scrobbleCooldownMs: 20_000
  });
  const first = governor.execute({
    providerId: 'simkl', accountId: 'account-1', method: 'POST', operation: 'POST /scrobble/start',
    run: async () => {
      const error = new Error('Scrobble rate limit');
      error.status = 400;
      error.apiCode = '400RATE_LIMIT';
      throw error;
    }
  });
  await assert.rejects(first, (error) => error.status === 400);
  assert.equal(governor.getCooldown('simkl', 'account-1'), 21_000);
});

test('AUTH V2 device flow stores only refresh token when remember is enabled', async () => {
  const { createSimklAuthAdapter } = await import('../src/providers/simkl/auth.js');
  const native = fakeStorage({
    lampa_sync_simkl_client_id: 'client-1',
    lampa_sync_remember_auth: true
  });
  const calls = [];
  const http = {
    async oauthPost(path, values) {
      calls.push({ path, values });
      if (path === '/oauth2/device') {
        return { device_code: 'device-code', user_code: 'ABCD-EFGH', interval: 5, expires_in: 900 };
      }
      return {
        access_token: 'access-secret',
        refresh_token: 'refresh-secret',
        expires_in: 3600,
        scope: 'media:read media:write'
      };
    }
  };
  const auth = createSimklAuthAdapter({ storage: createStorageAdapter(native), http, now: () => 1000 });
  const device = await auth.requestDeviceCode();
  const connected = await auth.exchangeDeviceCode(device.device_code);

  assert.equal(connected.client_id, 'client-1');
  assert.equal(auth.isConnected(), true);
  assert.equal(calls[0].path, '/oauth2/device');
  assert.equal(calls[0].values.scope, 'media:read media:write');
  assert.equal(native.data.get('lampa_sync_simkl_auth_v2'), null);
  assert.equal(native.data.get('lampa_sync_simkl_refresh_token_v1').refresh_token, 'refresh-secret');
  assert.equal(JSON.stringify(Object.fromEntries(native.data)).includes('access-secret'), false);
});

test('AUTH V2 restores remembered refresh token after a new Runtime instance', async () => {
  const { createSimklAuthAdapter } = await import('../src/providers/simkl/auth.js');
  const native = fakeStorage({
    lampa_sync_simkl_client_id: 'client-1',
    lampa_sync_remember_auth: true,
    lampa_sync_simkl_refresh_token_v1: {
      client_id: 'client-1',
      refresh_token: 'refresh-secret',
      refresh_expires_at: 9_000_000
    }
  });
  const calls = [];
  const auth = createSimklAuthAdapter({
    storage: createStorageAdapter(native),
    now: () => 1000,
    http: {
      async oauthPost(path, values) {
        calls.push({ path, values });
        return {
          access_token: 'new-access-secret',
          refresh_token: 'rotated-refresh-secret',
          expires_in: 3600,
          scope: 'media:read media:write'
        };
      }
    }
  });

  const result = await auth.restore();
  assert.deepEqual(result, { state: 'restored' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].values.grant_type, 'refresh_token');
  assert.equal(auth.isConnected(), true);
  assert.equal(await auth.getAccessToken(), 'new-access-secret');
  assert.equal(native.data.get('lampa_sync_simkl_refresh_token_v1').refresh_token, 'rotated-refresh-secret');
  assert.equal(JSON.stringify(Object.fromEntries(native.data)).includes('new-access-secret'), false);
});

test('AUTH V2 discards a legacy session for a different configured Client ID', async () => {
  const { createSimklAuthAdapter } = await import('../src/providers/simkl/auth.js');
  const native = fakeStorage({
    lampa_sync_simkl_client_id: 'new-client',
    lampa_sync_simkl_auth_v2: {
      client_id: 'old-client',
      access_token: 'old-access',
      refresh_token: 'old-refresh',
      expires_at: 99_000_000
    },
    lampa_sync_remember_auth: false
  });
  const auth = createSimklAuthAdapter({
    storage: createStorageAdapter(native),
    http: { oauthPost: async () => { throw new Error('must not call network'); } }
  });

  const result = await auth.restore();
  assert.deepEqual(result, { state: 'not-remembering' });
  assert.equal(native.data.get('lampa_sync_simkl_auth_v2'), null);
  assert.equal(auth.isConnected(), false);
});

test('AUTH V2 rejects token responses without media:write', async () => {
  const { createSimklAuthAdapter } = await import('../src/providers/simkl/auth.js');
  const native = fakeStorage({ lampa_sync_simkl_client_id: 'client-1' });
  const auth = createSimklAuthAdapter({
    storage: createStorageAdapter(native),
    http: {
      oauthPost: async () => ({
        access_token: 'access',
        refresh_token: 'refresh',
        expires_in: 3600,
        scope: 'media:read'
      })
    }
  });

  await assert.rejects(auth.exchangeDeviceCode('device-code'), /media:write/);
  assert.equal(auth.isConnected(), false);
});

test('Simkl provider adapter routes requests through the shared governor and refreshes 401 once', async () => {
  const { createSimklProviderAdapter } = await import('../src/providers/simkl/adapter.js');
  let tokenCalls = 0;
  let httpCalls = 0;
  const governorCalls = [];
  const auth = {
    getAccountId: () => '123',
    getClientId: () => 'client-1',
    async getAccessToken() {
      tokenCalls += 1;
      if (tokenCalls === 1) return 'expired-token';
      return 'fresh-token';
    },
    async refreshAccessToken() { return 'fresh-token'; }
  };
  const governor = {
    async execute(args) {
      governorCalls.push(args.operation);
      return args.run();
    },
    invalidate() {}
  };
  const provider = createSimklProviderAdapter({
    auth,
    governor,
    http: {
      async request(args) {
        httpCalls += 1;
        if (httpCalls === 1) {
          const error = new Error('unauthorized');
          error.status = 401;
          throw error;
        }
        assert.equal(args.accessToken, 'fresh-token');
        return { ok: true };
      }
    }
  });

  const result = await provider.request('GET', '/sync/all-items/anime');
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(governorCalls, ['GET /sync/all-items/anime']);
  assert.equal(httpCalls, 2);
  assert.equal(tokenCalls, 2);
});

test('Settings are registered before a critical migration can block Runtime startup', async () => {
  const { createRuntime } = await import('../src/runtime/create-runtime.js');
  const native = fakeStorage({
    bylampa_simkl_client_id: 42
  });
  const components = [];
  const params = [];
  const Lampa = {
    Storage: native,
    SettingsApi: {
      removeComponent() {},
      addComponent(value) { components.push(value); },
      addParam(value) { params.push(value); }
    },
    Favorite: { get: () => [], add: () => true, remove: () => true },
    Listener: { follow() {} },
    Api: { sources: { tmdb: { get() { throw new Error('network should not be called'); } } } }
  };
  const root = {
    fetch: async () => { throw new Error('network should not be called'); },
    setTimeout: () => 1, clearTimeout() {},
    setInterval: () => 2, clearInterval() {},
    document: { hidden: true, addEventListener() {}, removeEventListener() {} }
  };
  const runtime = createRuntime({ Lampa, root });
  const result = await runtime.start();

  assert.equal(result.state, 'migration-blocked');
  assert.equal(components.some((entry) => entry.component === 'lampa_sync_settings'), true);
  assert.ok(params.length >= 10);
  await runtime.stop();
});


test('Runtime exposes Simkl quota headers received during an existing account request and clears them on disconnect', async () => {
  const { createRuntime } = await import('../src/runtime/create-runtime.js');
  const now = Date.now();
  const native = fakeStorage({
    lampa_sync_simkl_client_id: 'test-client',
    lampa_sync_simkl_auth_v2: {
      client_id: 'test-client',
      access_token: 'test-access-token',
      refresh_token: 'test-refresh-token',
      expires_at: now + 60 * 60 * 1000,
      scope: 'media:read media:write'
    }
  });
  const headerValues = new Map([
    ['x-ratelimit-limit', '1000'],
    ['x-ratelimit-remaining', '876']
  ]);
  let fetchCalls = 0;
  const Lampa = {
    Storage: native,
    Favorite: {
      get: () => [],
      add: () => true,
      remove: () => true,
      listener: { follow() {}, remove() {} }
    },
    Listener: { follow() {}, remove() {} }
  };
  const root = {
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 2,
    clearInterval() {},
    document: { hidden: true, addEventListener() {}, removeEventListener() {} }
  };
  const runtime = createRuntime({
    Lampa,
    root,
    fetchImpl: async () => {
      fetchCalls += 1;
      return {
        ok: true,
        status: 200,
        headers: { get: (name) => headerValues.get(String(name).toLowerCase()) ?? null },
        text: async () => '{"account":{"id":123,"type":"pro"}}'
      };
    }
  });

  await runtime.start();
  const state = runtime.api.getState();
  assert.equal(state.connected, true);
  assert.equal(state.rateLimitStatus.limit, 1000);
  assert.equal(state.rateLimitStatus.remaining, 876);
  assert.ok(state.rateLimitStatus.resetAt > state.rateLimitStatus.observedAt);
  assert.equal(fetchCalls, 1);

  runtime.api.disconnect();
  assert.equal(runtime.api.getState().rateLimitStatus, null);
  await runtime.stop();
});

test('Runtime starts after migrations and exposes only a narrow public API', async () => {
  const { createRuntime } = await import('../src/runtime/create-runtime.js');
  const native = fakeStorage({});
  const Lampa = {
    Storage: native,
    Favorite: {
      get: () => [],
      add: () => true,
      remove: () => true,
      listener: { follow() {}, remove() {} }
    },
    Listener: { follow() {} },
    Api: { sources: { tmdb: { get() { throw new Error('network should not be called'); } } } }
  };
  const root = {
    fetch: async () => { throw new Error('network should not be called'); },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 2,
    clearInterval() {},
    document: { hidden: true, addEventListener() {}, removeEventListener() {} }
  };
  const runtime = createRuntime({ Lampa, root });
  const result = await runtime.start();
  const state = runtime.api.getState();

  assert.equal(result.state, 'ready');
  assert.equal(state.provider, 'simkl');
  assert.equal(state.connected, false);
  assert.equal(state.started, true);
  assert.equal('auth' in runtime.api, false);
  assert.equal('storage' in runtime.api, false);
  await runtime.stop();
});


function createFakePlayback() {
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

function createFakeClock(start = 1000) {
  let current = start;
  let sequence = 0;
  const timers = new Map();
  return {
    now: () => current,
    setTimer(fn, delay) {
      const id = ++sequence;
      timers.set(id, { at: current + delay, fn });
      return id;
    },
    clearTimer(id) { timers.delete(id); },
    async advance(ms) {
      current += ms;
      let runs = 0;
      while (true) {
        const ready = [...timers.entries()].filter(([, timer]) => timer.at <= current);
        if (!ready.length) break;
        for (const [id, timer] of ready) {
          timers.delete(id);
          timer.fn();
          runs += 1;
          await new Promise((resolve) => setImmediate(resolve));
        }
        if (runs > 50) throw new Error('Fake timer loop exceeded limit');
      }
      await new Promise((resolve) => setImmediate(resolve));
    },
    count: () => timers.size
  };
}

test('Scrobbling sends an Anime Movie to the Anime collection and preserves Simkl timing', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const playback = createFakePlayback();
  const clock = createFakeClock();
  const native = fakeStorage({
    lampa_sync_scrobble_enabled: true,
    lampa_sync_scrobble_completion_percent: 80,
    lampa_sync_auto_add_show_watching: false
  });
  const storage = createStorageAdapter(native);
  const cardContext = createCardContextAdapter();
  const card = {
    id: 14092,
    source: 'tmdb',
    media_type: 'movie',
    title: 'Ghost in the Shell',
    year: 1995,
    ids: { tmdb: 14092 }
  };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb' });

  const calls = [];
  const provider = {
    async request(method, path, body, options) {
      options?.onDispatch?.();
      calls.push({ method, path, body });
      return { action: path.split('/').pop().split('?')[0] };
    }
  };
  const feature = createScrobblingFeature({
    provider,
    storage,
    playback,
    cardContext,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer
  });
  feature.start();

  playback.emit({
    type: 'player:start',
    playdata: { card },
    activity: { movie: card }
  });
  playback.emit({
    type: 'video:play',
    details: { currentTime: 0, videoDuration: 100, readyState: 3, ended: false }
  });

  assert.equal(calls.length, 0);
  await clock.advance(2999);
  assert.equal(calls.length, 0);
  await clock.advance(1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/scrobble/start?min_progress=80');
  assert.ok(calls[0].body.movie);
  assert.equal(calls[0].body.anime, undefined);

  playback.emit({
    type: 'video:timeupdate',
    details: { currentTime: 40, videoDuration: 100, readyState: 3, paused: false }
  });
  playback.emit({
    type: 'video:pause',
    details: { currentTime: 40, videoDuration: 100, readyState: 3, paused: true }
  });

  await clock.advance(20_999);
  assert.equal(calls.length, 1);
  await clock.advance(1);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].path, '/scrobble/pause');
  assert.equal(calls[1].body.progress, 40);

  playback.emit({ type: 'player:close' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 2);
  assert.equal(feature.getState().pendingCount, 0);
  feature.stop();
});

test('Scrobbling refuses to guess an Anime series is a movie when episode metadata is missing', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const playback = createFakePlayback();
  const clock = createFakeClock();
  const native = fakeStorage({ lampa_sync_scrobble_enabled: true });
  const storage = createStorageAdapter(native);
  const cardContext = createCardContextAdapter();
  const card = {
    id: 14092,
    source: 'tmdb',
    media_type: 'tv',
    title: 'Example Anime Series',
    year: 2020,
    ids: { tmdb: 14092 }
  };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb' });
  const calls = [];
  const feature = createScrobblingFeature({
    provider: { request: async (...args) => { calls.push(args); } },
    storage,
    playback,
    cardContext,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer
  });
  feature.start();
  playback.emit({ type: 'player:start', playdata: { card }, activity: { movie: card } });
  playback.emit({ type: 'video:play', details: { currentTime: 0, videoDuration: 100, readyState: 3 } });
  await clock.advance(5000);

  assert.equal(calls.length, 0);
  assert.equal(feature.getState().pendingCount, 0);
  feature.stop();
});

[executed on device: dc-agent (ab7f56f5-56c5-4ecb-91dc-9e8ba30589cf)]