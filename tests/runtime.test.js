import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageAdapter } from '../src/runtime/storage.js';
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

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get(key, fallback) { return data.has(key) ? structuredClone(data.get(key)) : fallback; },
    set(key, value) {
      data.set(key, structuredClone(value));
    },
    remove() {
      // This represents Lampa.Storage.remove(fieldName, value), not key deletion.
    },
    removeKey(key) { data.delete(key); }
  };
}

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

test('retired ByLampa storage keys are ignored during Runtime startup', async () => {
  const { createRuntime } = await import('../src/runtime/create-runtime.js');
  const native = fakeStorage({ bylampa_simkl_client_id: 42 });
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

  assert.equal(result.state, 'ready');
  assert.equal(native.data.get('bylampa_simkl_client_id'), 42);
  assert.equal(native.data.has('lampa_sync_simkl_client_id'), false);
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

  headerValues.clear();
  await runtime.api.refreshAccountStatus();
  assert.equal(runtime.api.getState().rateLimitStatus.limit, 1000);
  assert.equal(runtime.api.getState().rateLimitStatus.remaining, 876);
  assert.equal(fetchCalls, 2);

  runtime.api.disconnect();
  assert.equal(runtime.api.getState().rateLimitStatus, null);
  await runtime.stop();
});

test('Runtime device authorization refreshes Watch Later through the shared activity refresh', async () => {
  const { createRuntime } = await import('../src/runtime/create-runtime.js');
  const native = fakeStorage({ lampa_sync_simkl_client_id: 'test-client' });
  const requests = [];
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
    fetchImpl: async (url) => {
      const path = new URL(url).pathname;
      requests.push(path);
      let body = {};
      if (path === '/oauth2/token') body = { access_token: 'access', refresh_token: 'refresh', expires_in: 3600, scope: 'media:read media:write' };
      else if (path === '/users/settings') body = { account: { id: 101, type: 'pro' } };
      else if (path === '/sync/activities') body = { all: 'all', movies: {}, tv_shows: {}, anime: {}, custom_lists: { lists: { favorites: 'favorites' } } };
      else if (path === '/sync/all-items') body = { movies: [], shows: [], anime: [] };
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body) };
    }
  });

  await runtime.start();
  await runtime.api.exchangeDeviceCode('device-code');
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(requests.filter((path) => path === '/sync/activities').length, 1,
    'authorization should use the shared Watch Later refresh rather than a standalone Likes poll');
  await runtime.stop();
});

test('Runtime starts and exposes only a narrow public API', async () => {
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
  assert.equal('migration' in state, false);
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

test('Scrobbling session IDs stay unique when the clock timestamp is unchanged', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const playback = createFakePlayback();
  const sessionLogs = [];
  const feature = createScrobblingFeature({
    provider: { async request() { return {}; } },
    storage: { get: (_key, fallback) => fallback },
    playback,
    cardContext: { resolve: () => ({ state: 'unknown', catalog: 'unknown' }) },
    now: () => 12345,
    logger: { info: (event, details) => sessionLogs.push({ event, details }) }
  });

  feature.start();
  playback.emit({ type: 'player:start' });
  playback.emit({ type: 'player:start' });

  const sessionIds = sessionLogs
    .filter((entry) => entry.event === 'scrobbling.session_started')
    .map((entry) => entry.details.sessionId);
  assert.equal(sessionIds.length, 2);
  assert.notEqual(sessionIds[0], sessionIds[1]);
  feature.stop();
});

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

test('Scrobbling sends TMDB Anime TV episodes through the standard show payload', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const playback = createFakePlayback();
  const clock = createFakeClock();
  const storage = createStorageAdapter(fakeStorage({ lampa_sync_scrobble_enabled: true }));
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
    provider: { request: async (method, path, body, options) => { options?.onDispatch?.(); calls.push({ method, path, body }); return {}; } },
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
    playdata: { card, fields: { season: 1, episode: 2 } },
    activity: { movie: card, fields: { type: 'tv' } }
  });
  playback.emit({ type: 'video:play', details: { currentTime: 0, videoDuration: 100, readyState: 3 } });
  await clock.advance(3000);

  assert.equal(calls.length, 1);
  assert.ok(calls[0].body.show);
  assert.equal(calls[0].body.anime, undefined);
  assert.deepEqual(calls[0].body.episode, { season: 1, number: 2 });
  feature.stop();
});


test('Simkl library repository loads each collection once and caches an empty collection', async () => {
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const native = fakeStorage({});
  const calls = [];
  const provider = {
    id: 'simkl',
    getAccountId: () => '101',
    async request(method, path, body, options) {
      calls.push({ method, path, options });
      if (path === '/sync/activities') {
        return {
          movies: { all: 'm1', completed: 'm1' },
          tv_shows: { all: 's1', watching: 's1' },
          anime: { all: 'a1', completed: 'a1' }
        };
      }
      throw new Error('Unexpected request: ' + path);
    },
    async getAllItems(collection) {
      calls.push({ method: 'GET', path: '/sync/all-items/' + collection });
      return { [collection]: null };
    },
    invalidateCache() {}
  };
  const repository = createSimklLibraryRepository({
    provider,
    storage: createStorageAdapter(native),
    now: () => 1000
  });

  assert.deepEqual(await repository.getCollection('anime'), []);
  assert.deepEqual(await repository.getCollection('anime'), []);
  assert.deepEqual(calls.map((call) => call.path), [
    '/sync/activities',
    '/sync/all-items/anime'
  ]);
  assert.deepEqual(native.data.get('lampa_sync_watchlist_cache_v1').anime, []);
  assert.equal(native.data.get('lampa_sync_watchlist_cache_v1').activity_anime.all, 'a1');
});

test('Simkl library enriches only ambiguous identities through cached detail endpoints', async () => {
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const calls = [];
  const repository = createSimklLibraryRepository({
    provider: {
      getAccountId: () => '101',
      async request(method, path, _body, options) {
        calls.push({ method, path, options });
        if (path === '/movies/2934727') return { title: 'Beethoven', year: 1991, runtime: 4 };
        if (path === '/movies/66374') return { title: 'Beethoven', year: 1991, runtime: 87 };
        throw new Error('Unexpected request: ' + path);
      },
      invalidateCache() {}
    },
    storage: createStorageAdapter(fakeStorage({}))
  });
  const entries = [
    { status: 'plantowatch', movie: { title: 'Beethoven', year: 1991, ids: { simkl: 2934727, tmdb: 15635 } } },
    { status: 'plantowatch', movie: { title: 'Beethoven', year: 1992, ids: { simkl: 66374, tmdb: 15635 } } }
  ];
  const target = {
    provider: { id: null, collection: 'movies' },
    externalIds: { tmdb: '15635' },
    title: 'Beethoven', year: 1991, runtime: 87
  };

  const enriched = await repository.enrichIdentityCandidates('movies', entries, target);
  const result = resolveMediaIdentity(target, enriched.map((entry) => simklEntryIdentity(entry, 'movies')));
  assert.equal(result.state, 'resolved');
  assert.equal(result.candidate.provider.id, '66374');
  assert.deepEqual(enriched.map((entry) => entry.movie.runtime), [4, 87]);
  assert.deepEqual(calls.map((call) => call.path), ['/movies/2934727', '/movies/66374']);
  assert.ok(calls.every((call) => call.options.cacheTtlMs === 30 * 24 * 60 * 60 * 1000));
});

test('Simkl library delta replaces a changed canonical record and preserves unrelated entries', async () => {
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const native = fakeStorage({
    lampa_sync_watchlist_cache_v1: {
      account_id: '101',
      movies: [
        { status: 'completed', movie: { title: 'Old title', year: 2001, ids: { simkl: 11, tmdb: 1 } } },
        { status: 'plantowatch', movie: { title: 'Keep title', year: 2002, ids: { simkl: 22, tmdb: 2 } } }
      ],
      shows: [],
      anime: [],
      activity_movies: { all: 'old-all', completed: 'old-completed', plantowatch: 'same' }
    }
  });
  const calls = [];
  const provider = {
    getAccountId: () => '101',
    async request(method, path) {
      calls.push(path);
      if (path === '/sync/activities') {
        return { movies: { all: 'new-all', completed: 'new-completed', plantowatch: 'same' } };
      }
      if (path === '/sync/all-items/movies?date_from=old-all') {
        return { movies: [
          { status: 'plantowatch', movie: { title: 'New title', year: 2001, ids: { simkl: 11, tmdb: 1 } } }
        ] };
      }
      throw new Error('Unexpected request: ' + path);
    },
    async getAllItems() { throw new Error('Full snapshot should not be requested'); },
    invalidateCache() {}
  };
  const repository = createSimklLibraryRepository({ provider, storage: createStorageAdapter(native) });
  const rows = await repository.getCollection('movies');

  assert.deepEqual(calls, ['/sync/activities', '/sync/all-items/movies?date_from=old-all']);
  assert.equal(rows.length, 2);
  assert.equal(rows.find((entry) => entry.movie.ids.simkl === 11).status, 'plantowatch');
  assert.equal(rows.find((entry) => entry.movie.ids.simkl === 22).status, 'plantowatch');
  assert.equal(native.data.get('lampa_sync_watchlist_cache_v1').activity_movies.all, 'new-all');
});

test('Simkl library removes records absent from the ID-only response', async () => {
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const native = fakeStorage({
    lampa_sync_watchlist_cache_v1: {
      account_id: '101',
      movies: [
        { status: 'completed', movie: { title: 'Keep', year: 2001, ids: { simkl: 11 } } },
        { status: 'completed', movie: { title: 'Remove', year: 2002, ids: { simkl: 22 } } }
      ],
      shows: [],
      anime: [],
      activity_movies: { all: 'same', completed: 'same', removed_from_list: 'old-remove' }
    }
  });
  const calls = [];
  const provider = {
    getAccountId: () => '101',
    async request(method, path) {
      calls.push(path);
      if (path === '/sync/activities') {
        return { movies: { all: 'same', completed: 'same', removed_from_list: 'new-remove' } };
      }
      if (path === '/sync/all-items/movies?extended=simkl_ids_only') {
        return { movies: [{ movie: { ids: { simkl: 11 } } }] };
      }
      throw new Error('Unexpected request: ' + path);
    },
    async getAllItems() { throw new Error('Full snapshot should not be requested'); },
    invalidateCache() {}
  };
  const repository = createSimklLibraryRepository({ provider, storage: createStorageAdapter(native) });
  const rows = await repository.getCollection('movies');

  assert.deepEqual(calls, ['/sync/activities', '/sync/all-items/movies?extended=simkl_ids_only']);
  assert.deepEqual(rows.map((entry) => entry.movie.ids.simkl), [11]);
});

test('Simkl library in-flight work is scoped by account ID', async () => {
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const native = fakeStorage({});
  let accountId = '101';
  const pending = [];
  const provider = {
    getAccountId: () => accountId,
    request(method, path) {
      return new Promise((resolve) => pending.push({ accountId, path, resolve }));
    },
    getAllItems(collection) {
      return Promise.resolve({ [collection]: [{ movie: { ids: { simkl: accountId === '101' ? 1 : 2 } } }] });
    },
    invalidateCache() {}
  };
  const repository = createSimklLibraryRepository({ provider, storage: createStorageAdapter(native) });

  const oldRequest = repository.getCollection('movies');
  await new Promise((resolve) => setImmediate(resolve));
  accountId = '202';
  const newRequest = repository.getCollection('movies');
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(pending.length, 2);
  pending.find((item) => item.accountId === '101').resolve({ movies: { all: 'old' } });
  pending.find((item) => item.accountId === '202').resolve({ movies: { all: 'new' } });

  const [oldResult, newRows] = await Promise.allSettled([oldRequest, newRequest]);
  assert.equal(oldResult.status, 'rejected');
  assert.equal(oldResult.reason.code, 'ACCOUNT_CONTEXT_CHANGED');
  assert.equal(newRows.status, 'fulfilled');
  assert.equal(newRows.value[0].movie.ids.simkl, 2);
  assert.equal(native.data.get('lampa_sync_watchlist_cache_v1').account_id, '202');
});

test('Watchlist infers Movies collection from media_type when Lampa omits catalog context', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const card = { id: 100, source: 'tmdb', media_type: 'movie', title: 'The Accountant 2', year: 2025, ids: { tmdb: 100 } };
  const movie = { status: 'plantowatch', movie: { title: 'The Accountant 2', year: 2025, ids: { simkl: 200, tmdb: 100 } } };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library: {
      getAccountId: () => '101',
      getCollections: async (collections) => ({
        movies: collections.includes('movies') ? [movie] : undefined,
        shows: collections.includes('shows') ? [] : undefined,
        anime: collections.includes('anime') ? [] : undefined
      }),
      getCachedCollections: () => ({ movies: [movie], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext: createCardContextAdapter(),
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);
  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'movies');
  assert.equal(result.status, 'plantowatch');
});

test('An unclassified movie with no Simkl match defaults new status writes to Movies', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const card = { id: 100, source: 'tmdb', title: 'The Accountant 2', year: 2025, release_date: '2025-04-25', ids: { tmdb: 100 } };
  const cardContext = createCardContextAdapter();
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb', mediaFormat: 'movie' });
  let movieEntry = null;
  const writes = [];
  const favorites = { get: () => [card], add() {}, remove() {}, on: () => () => {} };
  const library = {
    getAccountId: () => '101',
    async getCollections() { return { movies: movieEntry ? [movieEntry] : [], shows: [], anime: [] }; },
    getCachedCollections() { return { movies: movieEntry ? [movieEntry] : [], shows: [], anime: [] }; },
    invalidate() {}
  };
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, body) {
        writes.push({ method, path, body });
        const item = body.movies[0];
        assert.equal(item.to, 'plantowatch');
        assert.equal(body.to, undefined);
        movieEntry = { status: item.to, movie: { title: 'The Accountant 2', year: 2025, ids: { simkl: 200, tmdb: 100 } } };
        return { added: { movies: 1 } };
      }
    },
    library,
    storage: createStorageAdapter(fakeStorage({})),
    favorites,
    cardContext,
    statusService: { assertAllowed(identity) { assert.equal(identity.provider.collection, 'movies'); } }
  });

  const before = await service.getStatus(card);
  assert.equal(before.state, 'not-found');
  assert.equal(before.collection, 'movies');
  const after = await service.setStatus(card, 'plantowatch');
  assert.equal(after.state, 'resolved');
  assert.equal(after.collection, 'movies');
  assert.equal(after.status, 'plantowatch');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].body.movies[0].ids.tmdb, '100');
});

test('Watchlist status resolution enriches duplicate Simkl identities and selects the matching cut', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const detailCalls = [];
  const repository = createSimklLibraryRepository({
    provider: {
      getAccountId: () => '101',
      async request(_method, path) {
        detailCalls.push(path);
        if (path === '/movies/2934727') return { runtime: 4 };
        if (path === '/movies/66374') return { year: 1992, runtime: 87 };
        throw new Error('Unexpected request: ' + path);
      },
      invalidateCache() {}
    },
    storage: createStorageAdapter(fakeStorage({}))
  });
  const entries = [
    { status: 'completed', movie: { title: 'Beethoven', year: 1991, ids: { simkl: 2934727, tmdb: 15635 } } },
    { status: 'plantowatch', movie: { title: 'Beethoven', year: 1992, ids: { simkl: 66374, tmdb: 15635 } } }
  ];
  const card = {
    id: 15635, source: 'tmdb', media_type: 'movie', title: 'Beethoven', year: 1991,
    ids: { tmdb: 15635 }
  };
  const cardContext = createCardContextAdapter();
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  const tmdbRequests = [];
  const mediaResolver = (await import('../src/lampa/media-resolver.js')).createLampaMediaResolver({
    Lampa: { Api: { sources: { tmdb: { get(path, _params, success) {
      tmdbRequests.push(path);
      success({ id: 15635, title: 'Beethoven', original_title: 'Beethoven', release_date: '1991-04-03', runtime: 87 });
    } } } } },
    cardContext
  });
  const library = {
    ...repository,
    getAccountId: () => '101',
    getCollections: async () => ({ movies: entries, shows: [], anime: [] }),
    getCachedCollections: () => ({ movies: entries, shows: [], anime: [] })
  };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library,
    storage: createStorageAdapter(fakeStorage({})),
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext,
    statusService: { assertAllowed: () => true },
    enrichCardIdentity: mediaResolver.enrichCardIdentity
  });

  const result = await service.getStatus(card);
  assert.equal(result.state, 'resolved');
  assert.equal(result.item.ids.simkl, 66374);
  assert.equal(result.status, 'plantowatch');
  assert.equal(result.item.runtime, 87);
  assert.deepEqual(tmdbRequests, ['movie/15635']);
  assert.deepEqual(detailCalls, ['/movies/2934727', '/movies/66374']);
});

test('Watchlist searches Anime before defaulting an unclassified movie card to Movies', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const card = { id: 14092, source: 'tmdb', media_type: 'movie', title: 'Ghost in the Shell', year: 1995, ids: { tmdb: 14092 } };
  const animeEntry = { status: 'completed', anime_type: 'movie', show: { title: 'Ghost in the Shell', year: 1995, ids: { simkl: 37585, tmdb: 14092 } } };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ movies: [], shows: [], anime: [animeEntry] }),
      getCachedCollections: () => ({ movies: [], shows: [], anime: [animeEntry] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext: createCardContextAdapter(),
    statusService: { assertAllowed: () => true }
  });
  const result = await service.getStatus(card);
  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'anime');
  assert.equal(result.status, 'completed');
});

test('Watchlist resolves an Anime Movie from Simkl Anime, reads status and saves its link', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const native = fakeStorage({});
  const cardContext = createCardContextAdapter();
  const card = {
    id: 14092,
    source: 'tmdb',
    media_type: 'movie',
    title: 'Ghost in the Shell',
    year: 1995,
    ids: { tmdb: 14092, imdb: 'tt0113568' }
  };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb' });
  const animeEntry = {
    status: 'completed',
    anime_type: 'movie',
    show: { title: 'Ghost in the Shell', year: 1995, ids: { simkl: 37585, tmdb: 14092, imdb: 'tt0113568' } }
  };
  const library = {
    getAccountId: () => '101',
    getCollections: async (collections) => ({
      movies: collections.includes('movies') ? [] : undefined,
      shows: collections.includes('shows') ? [] : undefined,
      anime: collections.includes('anime') ? [animeEntry] : undefined
    }),
    getCachedCollections: () => ({ movies: [], shows: [], anime: [animeEntry] }),
    invalidate() {}
  };
  const favorites = {
    get: () => [],
    add() {},
    remove() {},
    on: () => () => {}
  };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library,
    storage: createStorageAdapter(native),
    favorites,
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);
  assert.equal(result.state, 'resolved');
  assert.equal(result.collection, 'anime');
  assert.equal(result.status, 'completed');
  assert.equal(native.data.get('lampa_sync_watchlater_sync_v1').links['anime:37585'].catalog, 'anime');
});

test('Watchlist does not match two Simkl versions that share TMDB ID and year/title context is required', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 7, source: 'tmdb', media_type: 'movie', title: 'Ghost in the Shell', year: 1995, ids: { tmdb: 14092 } };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb' });
  const rows = [
    { status: 'completed', anime_type: 'movie', show: { title: 'Ghost in the Shell', year: 1995, ids: { simkl: 37585, tmdb: 14092 } } },
    { status: 'plantowatch', anime_type: 'movie', show: { title: 'Ghost in the Shell 2.0', year: 2008, ids: { simkl: 39956, tmdb: 14092 } } }
  ];
  const storage = createStorageAdapter(fakeStorage({}));
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ anime: rows, movies: [], shows: [] }),
      getCachedCollections: () => ({ anime: rows, movies: [], shows: [] }),
      invalidate() {}
    },
    storage,
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);
  assert.equal(result.state, 'resolved');
  assert.equal(result.item.ids.simkl, 37585);
  assert.equal(result.status, 'completed');
});

test('Watchlist refuses ambiguous catalog matches and does not mutate Simkl', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 7, source: 'tmdb', media_type: 'movie', title: 'Ghost in the Shell', year: 1995, ids: { tmdb: 14092 } };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb' });
  const rows = ['37585', '39956'].map((id) => ({
    status: 'completed',
    anime_type: 'movie',
    show: { title: 'Ghost in the Shell', year: 1995, ids: { simkl: id, tmdb: 14092 } }
  }));
  let writeCount = 0;
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => { writeCount += 1; return {}; } },
    library: { getAccountId: () => '101', getCollections: async () => ({ anime: rows, movies: [], shows: [] }), getCachedCollections: () => ({ anime: rows, movies: [], shows: [] }), invalidate() {} },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  await assert.rejects(service.setStatus(card, 'completed'), (error) => error.code === 'AMBIGUOUS_IDENTITY');
  assert.equal(writeCount, 0);
});

test('Watchlist updates Simkl and adds/removes the same card in Lampa Watch Later', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 7, source: 'tmdb', media_type: 'movie', title: 'Movie', year: 2020, ids: { tmdb: 700 } };
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  const list = [];
  const calls = [];
  const listeners = {};
  const favorites = {
    get: () => list,
    add(item, type) {
      assert.equal(type, 'wath');
      list.push(item);
      listeners.add?.({ where: 'wath', card: item });
    },
    remove(item, type) {
      assert.equal(type, 'wath');
      const index = list.indexOf(item);
      if (index >= 0) list.splice(index, 1);
      listeners.remove?.({ where: 'wath', method: 'id', card: item });
    },
    on(type, fn) { listeners[type] = fn; return () => { delete listeners[type]; }; }
  };
  let remoteStatus = null;
  const statusChanges = [];
  const library = {
    getAccountId: () => '101',
    getCollections: async (collections = ['movies']) => ({
      movies: collections.includes('movies') && remoteStatus ? [{ status: remoteStatus, movie: { title: 'Movie', year: 2020, ids: { simkl: 777, tmdb: 700 } } }] : [],
      shows: [],
      anime: []
    }),
    getCachedCollections: () => ({ movies: [], shows: [], anime: [] }),
    invalidate() {}
  };
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, body) {
        calls.push({ method, path, body });
        assert.equal(body.to, undefined);
        remoteStatus = body.movies[0].to;
        return { added: { movies: [{ ...body.movies[0] }] } };
      }
    },
    library,
    storage: createStorageAdapter(fakeStorage({})),
    favorites,
    cardContext,
    statusService: { assertAllowed: () => true }
  });
  const unsubscribeStatusChange = service.onStatusChange((change) => statusChanges.push(change));
  service.start();

  const added = await service.setStatus(card, 'plantowatch');
  assert.equal(calls[0].path, '/sync/add-to-list');
  assert.equal(calls[0].body.to, undefined);
  assert.equal(calls[0].body.movies[0].to, 'plantowatch');
  assert.equal(list.length, 1);
  assert.equal(added.local.changed, true);
  assert.equal(calls.length, 1);
  assert.deepEqual(statusChanges.map((change) => change.status), ['plantowatch']);

  // A later real user action on the same item must not be swallowed by the
  // marker created for the synchronous Favorite.add event above.
  listeners.add({ where: 'wath', card });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 1, 'reselecting the existing Plan to Watch status must not send a duplicate POST');
  assert.deepEqual(statusChanges.map((change) => change.status), ['plantowatch', 'plantowatch']);

  const completed = await service.setStatus(card, 'completed');
  assert.equal(calls[1].body.to, undefined);
  assert.equal(calls[1].body.movies[0].to, 'completed');
  assert.equal(list.length, 0);
  assert.equal(completed.local.changed, true);
  assert.deepEqual(Object.keys(service.getLocalState().links), []);
  assert.equal(service.getLocalState().suppressed, undefined);
  assert.deepEqual(statusChanges.map((change) => change.status), ['plantowatch', 'plantowatch', 'completed']);
  unsubscribeStatusChange();
  service.stop();
});

test('Confirmed Simkl status refreshes the UI even when Lampa Watch Later reconciliation fails', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 8, source: 'tmdb', media_type: 'movie', title: 'Local failure', year: 2021, ids: { tmdb: 808 } };
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  let remoteStatus = null;
  const changes = [];
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, body) {
        assert.equal(method, 'POST');
        assert.equal(path, '/sync/add-to-list');
        remoteStatus = body.movies[0].to;
        return { added: { movies: [{}] } };
      }
    },
    library: {
      getAccountId: () => '101',
      async getCollections(collections) {
        return { movies: collections.includes('movies') && remoteStatus
          ? [{ status: remoteStatus, movie: { title: 'Local failure', year: 2021, ids: { simkl: 888, tmdb: 808 } } }]
          : [], shows: [], anime: [] };
      },
      getCachedCollections: () => ({ movies: [], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: { get: () => [], add() { throw new Error('Lampa Favorites write failed'); }, remove() {}, on: () => () => {} },
    cardContext,
    statusService: { assertAllowed: () => true }
  });
  service.onStatusChange((change) => changes.push(change));

  const result = await service.setStatus(card, 'plantowatch');
  assert.equal(remoteStatus, 'plantowatch');
  assert.equal(result.status, 'plantowatch');
  assert.equal(result.local.changed, false);
  assert.match(result.local.error, /Favorites write failed/);
  assert.deepEqual(changes.map((change) => change.status), ['plantowatch']);
});

test('Confirmed Simkl deletion refreshes the UI even when Lampa Later cleanup fails', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 18, source: 'tmdb', media_type: 'movie', title: 'Local delete failure', year: 2021, ids: { tmdb: 818 } };
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  let remoteStatus = 'completed';
  const changes = [];
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path) {
        assert.equal(method, 'POST');
        assert.equal(path, '/sync/history/remove');
        remoteStatus = null;
        return { removed: { movies: 1 } };
      }
    },
    library: {
      getAccountId: () => '101',
      async getCollections(collections) {
        return { movies: collections.includes('movies') && remoteStatus
          ? [{ status: remoteStatus, movie: { title: 'Local delete failure', year: 2021, ids: { simkl: 898, tmdb: 818 } } }]
          : [], shows: [], anime: [] };
      },
      getCachedCollections: () => ({ movies: [], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: {
      get: () => [card],
      add() {},
      remove() { throw new Error('Lampa Favorites remove failed'); },
      on: () => () => {}
    },
    cardContext,
    statusService: { assertAllowed: () => true }
  });
  service.onStatusChange((change) => changes.push(change));

  const result = await service.removeFromSimkl(card);
  assert.equal(remoteStatus, null);
  assert.equal(result.state, 'not-found');
  assert.equal(result.status, null);
  assert.equal(result.local.changed, false);
  assert.match(result.local.error, /Favorites remove failed/);
  assert.deepEqual(changes.map((change) => change.status), [null]);
});

test('Plugin-owned status reconciliation bypasses the manual Later removal interceptor', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createFavoritesAdapter } = await import('../src/lampa/favorites-adapter.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const card = { id: 100, source: 'tmdb', media_type: 'movie', title: 'The Accountant', year: 2016, ids: { tmdb: 100 } };
  let later = [card];
  let providerStatus = 'plantowatch';
  let intercepted = 0;
  const Favorite = {
    get({ type }) { return type === 'wath' ? later : []; },
    check(item) { return { wath: later.some((entry) => String(entry.id) === String(item.id)) }; },
    toggle() { throw new Error('unexpected native toggle'); },
    remove(type, item) {
      assert.equal(type, 'wath');
      later = later.filter((entry) => String(entry.id) !== String(item.id));
      return true;
    },
    clear() { later = []; return true; }
  };
  const Lampa = { Favorite };
  const favorites = createFavoritesAdapter(Lampa);
  const cardContext = createCardContextAdapter();
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  const entry = { status: providerStatus, movie: { title: 'The Accountant', year: 2016, ids: { simkl: 600, tmdb: 100 } } };
  const library = {
    getAccountId: () => '101',
    async getCollections() { return { movies: [entry], shows: [], anime: [] }; },
    getCachedCollections() { return { movies: [entry], shows: [], anime: [] }; },
    invalidate() {}
  };
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, body) {
        assert.equal(method, 'POST');
        assert.equal(path, '/sync/add-to-list');
        assert.equal(body.to, undefined);
        providerStatus = body.movies[0].to;
        entry.status = providerStatus;
        return { added: { movies: 1 } };
      }
    },
    library,
    storage: createStorageAdapter(fakeStorage({})),
    favorites,
    cardContext,
    statusService: { assertAllowed() { return true; } }
  });
  const interceptor = createFavoriteRemovalInterceptor({
    Lampa, favorites, isEnabled: () => true,
    isInternalMutation: () => service.isMutating(),
    onRemove: () => { intercepted += 1; }
  });
  interceptor.start();

  const result = await service.setStatus(card, 'completed');

  assert.equal(result.status, 'completed');
  assert.deepEqual(later, [], 'the linked Later card must be removed after Simkl leaves Plan to Watch');
  assert.equal(intercepted, 0, 'the sync-owned Favorite.remove must not be treated as a manual user action');
  interceptor.stop();
});

test('Manual Watch Later removal never persists a local suppression exception', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 7, source: 'tmdb', media_type: 'movie', title: 'Movie', year: 2020, ids: { tmdb: 700 } };
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  const list = [card];
  const storage = createStorageAdapter(fakeStorage({
    lampa_sync_watchlater_sync_v1: {
      account_id: '101', links: {}, suppressed: [{ collection: 'movies', ids: { tmdb: 700 } }],
      initial_sync_completed_at: ''
    }
  }));
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => { throw new Error('must not call Simkl'); } },
    library: { getAccountId: () => '101', getCollections: async () => ({ movies: [], shows: [], anime: [] }), getCachedCollections: () => ({ movies: [], shows: [], anime: [] }), invalidate() {} },
    storage,
    favorites: {
      get: () => list,
      add() {},
      remove(item) { const index = list.indexOf(item); if (index >= 0) list.splice(index, 1); },
      on() { return () => {}; }
    },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.removeFromLater(card);
  assert.equal(result.state, 'removed');
  assert.deepEqual(list, []);
  assert.equal(service.getLocalState().suppressed, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(storage.get('lampa_sync_watchlater_sync_v1', {}), 'suppressed'), false);
});

test('A Lampa Later card absent from every Simkl collection can still be removed without a local exception', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 700, source: 'tmdb', media_type: 'movie', title: 'Not in Simkl', year: 2020 };
  const list = [card];
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => { throw new Error('no provider write expected'); } },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ movies: [], shows: [], anime: [] }),
      getCachedCollections: () => ({ movies: [], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: {
      get: () => list,
      add() {},
      remove(item) { const index = list.indexOf(item); if (index >= 0) list.splice(index, 1); },
      on() { return () => {}; }
    },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const target = await service.getStatus(card);
  assert.equal(target.state, 'not-found');
  const result = await service.removeFromLater(card);
  assert.equal(result.state, 'removed');
  assert.deepEqual(list, []);
  assert.equal(service.getLocalState().suppressed, undefined);
});

test('Favorite removal interceptor catches toggle, direct remove, and bulk clear before mutation', () => {
  const first = { id: 1, media_type: 'movie' };
  const second = { id: 2, media_type: 'tv' };
  const later = [first, second];
  const nativeCalls = [];
  const queued = [];
  let internalMutation = false;
  const favorite = {
    check(card) { return { wath: later.some((item) => String(item.id) === String(card.id)) }; },
    toggle(where, card) { nativeCalls.push(['toggle', where, card.id]); return 'native-toggle'; },
    remove(where, card) { nativeCalls.push(['remove', where, card.id]); return 'native-remove'; },
    clear(where, card) { nativeCalls.push(['clear', where, card?.id]); return 'native-clear'; }
  };
  const Lampa = { Favorite: favorite };
  const favorites = { get(type) { assert.equal(type, 'wath'); return later; } };
  const interceptor = createFavoriteRemovalInterceptor({
    Lampa, favorites, isEnabled: () => true,
    isInternalMutation: () => internalMutation,
    onRemove: (card) => queued.push(card.id)
  });

  assert.equal(interceptor.start(), true);
  assert.equal(favorite.toggle('wath', first), false);
  assert.equal(favorite.remove('wath', first), false);
  assert.equal(favorite.clear('wath'), false);
  assert.equal(favorite.toggle('like', first), 'native-toggle');
  assert.equal(favorite.toggle('wath', { id: 3 }), 'native-toggle');
  assert.deepEqual(queued, [1, 1, 1, 2]);
  assert.deepEqual(nativeCalls, [['toggle', 'like', 1], ['toggle', 'wath', 3]]);

  internalMutation = true;
  assert.equal(favorite.remove('wath', first), 'native-remove');
  internalMutation = false;
  assert.deepEqual(queued, [1, 1, 1, 2], 'plugin-owned removal must not open the manual-removal flow');
  assert.deepEqual(nativeCalls.at(-1), ['remove', 'wath', 1]);

  assert.equal(interceptor.stop(), true);
  assert.equal(favorite.toggle('wath', first), 'native-toggle');
  assert.deepEqual(nativeCalls.at(-1), ['toggle', 'wath', 1]);
});


test('Lampa full event retains source metadata when catalog is not explicit', async () => {
  const { createWatchlistUI } = await import('../src/ui/watchlist-ui.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const card = { id: 14092, _source: 'tmdb', media_type: 'movie', title: 'Ghost in the Shell' };
  let listener = null;
  const cardContext = createCardContextAdapter();
  const Lampa = {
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
  listener({ type: 'start', data: { movie: card }, object: { component: 'full', method: 'movie' } });
  const context = cardContext.resolve(card);
  const normalized = normalizeLampaCard(card, context);
  assert.equal(context.state, 'resolved');
  assert.equal(context.catalog, 'movies');
  assert.equal(context.mediaFormat, 'movie');
  assert.equal(context.source, 'tmdb');
  assert.equal(normalized.ids.tmdb, '14092');

  const tvCard = { id: 14093, _source: 'tmdb', title: 'Example series', first_air_date: '2024-01-01' };
  listener({ type: 'start', data: { movie: tvCard }, object: { component: 'full', method: 'tv' } });
  const tvContext = cardContext.resolve(tvCard);
  assert.equal(tvContext.catalog, 'shows');
  assert.equal(tvContext.mediaFormat, 'tv');
  ui.stop();
});

test('An open Lampa card refreshes its Simkl status icon after a Watch Later status change', async () => {
  const { createWatchlistUI } = await import('../src/ui/watchlist-ui.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');

  const card = { id: 700, source: 'tmdb', media_type: 'movie', type: 'movie', title: 'Live status test', year: 2020, ids: { tmdb: 700 } };
  const cardContext = createCardContextAdapter();
  let fullListener = null;
  let statusListener = null;

  function createButton() {
    return {
      length: 1,
      attributes: {},
      icon: '',
      textValue: '',
      attr(name, value) { this.attributes[name] = value; return this; },
      find(selector) {
        if (selector === 'svg') return { html: (value) => { this.icon = value; return this; } };
        if (selector === 'span') return { text: (value) => { this.textValue = value; return this; } };
        return { length: 0 };
      },
      on() { return this; }
    };
  }
  let renderedButton = null;
  let bodyButton = null;
  const actions = {
    length: 1,
    find(selector) {
      if (selector === '.lampa-sync-watchlist-button') return bodyButton || { length: 0 };
      if (selector === '.button--book') return { last: () => ({ length: 0 }) };
      return { length: 0 };
    },
    append(value) { bodyButton = value; renderedButton = value; return this; }
  };
  const body = { find: () => actions };
  let activityRenderCalls = 0;
  const activity = { render: () => {
    activityRenderCalls += 1;
    return { find: () => ({ find: () => ({ length: 0 }) }) };
  } };
  const Lampa = {
    Listener: {
      follow(name, listener) { assert.equal(name, 'full'); fullListener = listener; },
      remove(name, listener) { if (name === 'full' && fullListener === listener) fullListener = null; }
    },
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    Favorite: {},
    Select: { show() {} },
    Notice: { show() {} }
  };
  const provider = {
    getAccountId: () => '101',
    capabilities: { statuses: { movies: ['plantowatch', 'completed', 'dropped'] } }
  };
  let currentStatus = 'dropped';
  let statusReads = 0;
  let resolveStaleRead = null;
  const watchlist = {
    getStatus() {
      statusReads += 1;
      if (statusReads === 1) return Promise.resolve({ state: 'resolved', collection: 'movies', status: currentStatus });
      return new Promise((resolve) => { resolveStaleRead = resolve; });
    },
    async setStatus(_card, status) { currentStatus = status; return { status, local: { changed: true } }; },
    onStatusChange(listener) { statusListener = listener; return () => { statusListener = null; }; }
  };
  const favorites = { get: () => [], on: () => () => {} };
  const root = {
    jQuery: (value) => {
      if (value === '.full-start-new__buttons .lampa-sync-watchlist-button') {
        return renderedButton || { length: 0 };
      }
      if (typeof value === 'string' && value.includes('lampa-sync-watchlist-button')) {
        return createButton();
      }
      return { text() { return this; } };
    },
    console
  };
  const ui = createWatchlistUI({
    Lampa, root, watchlist, provider, favorites, cardContext,
    createRemovalInterceptor: () => ({ start: () => true, stop() {} })
  });

  ui.start();
  fullListener({ type: 'start', data: { movie: card }, object: { activity: { catalog: 'movies' } } });
  fullListener({ type: 'complite', data: { movie: card }, body, object: { activity } });
  await new Promise((resolve) => setImmediate(resolve));
  const originalButton = renderedButton;
  assert.equal(originalButton.attributes['data-lampa-sync-status'], 'dropped');
  assert.equal(activityRenderCalls, 0, 'the active detail-card DOM must come from the full event body');

  // A repeated completion event may start another initial status read. Keep
  // that response pending to prove it cannot overwrite a newer event.
  fullListener({ type: 'complite', data: { movie: card }, body, object: { activity } });
  assert.equal(statusReads, 2);

  // This is the event emitted after the native Lampa Later action has been
  // confirmed by Simkl. The detail view remains open throughout.
  // Lampa may replace the complete action strip while keeping the same detail
  // card open. The event.body and its old button are now stale; a fresh document
  // query must locate the current button.
  renderedButton = createButton();
  const currentButton = renderedButton;
  currentStatus = 'plantowatch';
  // Reconciliation returns the Later favorite, while Lampa keeps a separate
  // detail-card object open. Identity, not object reference, must associate
  // the event with the active card.
  statusListener({ card: { ...card }, status: 'plantowatch', collection: 'movies' });
  assert.equal(currentButton.attributes['data-lampa-sync-status'], 'plantowatch');
  assert.equal(currentButton.textValue, 'Plan to Watch');
  assert.notEqual(originalButton.attributes['data-lampa-sync-status'], 'plantowatch',
    'the detached button mock must not be mistaken for the currently rendered button');
  resolveStaleRead({ state: 'resolved', collection: 'movies', status: 'dropped' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(currentButton.attributes['data-lampa-sync-status'], 'plantowatch');

  // An unrelated title must not change the currently open card's icon.
  statusListener({
    card: { id: 999, source: 'tmdb', media_type: 'movie', type: 'movie', title: 'Other movie', year: 2021, ids: { tmdb: 999 } },
    status: 'completed',
    collection: 'movies'
  });
  assert.equal(currentButton.attributes['data-lampa-sync-status'], 'plantowatch');

  ui.stop();
  assert.equal(statusListener, null);
});

test('Playback reconciliation refreshes the open card with the matched Later card identity', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');

  const detailCard = {
    id: 1700, source: 'tmdb', media_type: 'movie', title: 'Playback completion refresh',
    year: 2026, ids: { tmdb: 1700 }
  };
  const laterCard = { ...detailCard, ids: { tmdb: 1700 } };
  const entry = {
    status: 'completed',
    movie: { title: detailCard.title, year: detailCard.year, ids: { simkl: 17700, tmdb: 1700 } }
  };
  const cardContext = createCardContextAdapter();
  cardContext.remember(detailCard, { catalog: 'movies', source: 'tmdb' });
  cardContext.remember(laterCard, { catalog: 'movies', source: 'tmdb' });
  const list = [laterCard];
  const storage = createStorageAdapter(fakeStorage({}));
  const library = {
    getAccountId: () => '101',
    async getCollections(collections) {
      return { movies: collections.includes('movies') ? [entry] : [], shows: [], anime: [] };
    },
    getCachedCollections: () => ({ movies: [entry], shows: [], anime: [] }),
    invalidate() {}
  };
  const favorites = {
    get: () => list,
    remove(item) { const index = list.indexOf(item); if (index >= 0) list.splice(index, 1); },
    add(item) { list.push(item); },
    on: () => () => {}
  };
  const watchlist = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library, storage, favorites, cardContext, statusService: { assertAllowed: () => true }
  });
  await watchlist.getStatus(laterCard);
  const changes = [];
  watchlist.onStatusChange((change) => changes.push(change));
  const sync = createWatchlistSyncFeature({
    library, watchlist, favorites, mediaResolver: { resolve: async () => null },
    playback: createFakePlayback(), storage, setTimer: () => 1, clearTimer() {}
  });

  sync.start();
  const result = await sync.poll({ refreshActivities: true });
  sync.stop();

  assert.equal(result.state, 'complete');
  assert.equal(result.removed, 1);
  assert.deepEqual(list, []);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].card, laterCard, 'the event uses the actual Later card');
  assert.notEqual(changes[0].card, detailCard, 'the event is not the open-card object by reference');
  assert.equal(changes[0].status, 'completed');
  assert.equal(changes[0].collection, 'movies');
});

test('Manual Later removal offers only supported replacement statuses and a separately confirmed full deletion', async () => {
  const { createWatchlistUI } = await import('../src/ui/watchlist-ui.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');

  async function run(collection, expectedStatuses, action = 'delete', expectedStatus = '') {
    const card = { id: 90, media_type: collection === 'movies' ? 'movie' : 'tv', title: 'Removal test' };
    let menu = null;
    let modal = null;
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
      Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
      Select: { show: (value) => { menu = value; }, close() {} },
      Modal: { open: (value) => { modal = value; }, close() {} },
      Notice: { show() {} }
    };
    const favorites = { get: () => [card], remove() {} };
    const provider = {
      getAccountId: () => '101',
      capabilities: SIMKL_CAPABILITIES
    };
    const watchlist = {
      getStatus: async () => ({ state: 'resolved', collection, status: 'plantowatch' }),
      setStatus: async (_card, status) => { calls.push(status); return { status, local: { changed: true } }; },
      removeFromSimkl: async () => { calls.push('full-remove'); return { state: 'not-found' }; },
      removeFromLater: async () => { calls.push('local-remove'); return { state: 'removed' }; }
    };
    const root = {
      jQuery: () => ({ text(value) { this.value = value; return this; } }),
      console
    };
    const ui = createWatchlistUI({
      Lampa, root, watchlist, provider, favorites, cardContext: createCardContextAdapter(),
      createRemovalInterceptor: (onRemove) => createFavoriteRemovalInterceptor({
        Lampa, favorites, isEnabled: () => true, onRemove
      })
    });

    ui.start();
    assert.equal(favorite.toggle('wath', card), false);
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(menu);
    const titles = menu.items.map((item) => item.title);
    assert.deepEqual(titles.slice(0, expectedStatuses.length), expectedStatuses);
    const cancelItem = menu.items[expectedStatuses.length];
    assert.equal(cancelItem.title, 'Cancel');
    assert.equal(cancelItem.template, 'selectbox_icon');
    assert.match(cancelItem.icon, /M19 12H5/);
    assert.equal(titles.at(-1), 'Remove from Simkl');

    if (action === 'status') {
      await menu.items[0].onSelect();
      assert.deepEqual(calls, [expectedStatus]);
      assert.equal(modal, null);
    } else if (action === 'cancel') {
      await menu.items[expectedStatuses.length].onSelect();
      assert.deepEqual(calls, []);
      assert.equal(modal, null);
    } else {
      const removePromise = menu.items.at(-1).onSelect();
      assert.ok(modal);
      assert.equal(modal.buttons.length, 2);
      assert.equal(calls.includes('full-remove'), false);
      await modal.buttons[1].onSelect();
      await removePromise;
      assert.deepEqual(calls, ['full-remove']);
    }
    ui.stop();
  }

  await run('movies', ['Completed', 'Dropped'], 'delete');
  await run('movies', ['Completed', 'Dropped'], 'status', 'completed');
  await run('shows', ['Watching', 'Completed', 'On Hold', 'Dropped'], 'status', 'watching');
  await run('anime', ['Watching', 'Completed', 'On Hold', 'Dropped'], 'cancel');
});

test('Watchlist Sync imports only Simkl Plan to Watch entries and persists remote checkpoint', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const card = { id: 55, media_type: 'tv', title: 'Example Show', year: 2022, ids: { tmdb: 55 } };
  const entry = { status: 'plantowatch', show: { title: 'Example Show', year: 2022, ids: { simkl: 555, tmdb: 55 } } };
  const imported = [];
  let saved = { account_id: '101', links: {}, initial_sync_completed_at: '' };
  let libraryCalls = 0;
  const watchlist = {
    getLocalState: () => structuredClone(saved),
    saveLocalState: (value) => { saved = structuredClone(value); },
    importFromProvider: async (item, collection, resolve) => {
      const resolved = await resolve();
      imported.push({ item, collection, resolved });
      return { state: 'imported', card: resolved };
    }
  };
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      getCollections: async () => {
        libraryCalls += 1;
        return { movies: [], shows: [entry], anime: [] };
      }
    },
    watchlist,
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => card },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer: () => 1,
    clearTimer() {},
    setRepeater: () => 2,
    clearRepeater() {}
  });

  feature.start();
  const report = await feature.poll();
  assert.equal(report.state, 'complete');
  assert.equal(imported.length, 1);
  assert.equal(imported[0].collection, 'shows');
  assert.equal(imported[0].resolved, card);
  assert.equal(libraryCalls, 1);
  assert.ok(saved.last_remote_sync_at);
  feature.stop();
});

// Superseded by coordinator-level playback deferral coverage in sync-engine.test.js.
test.skip('Watchlist Sync defers provider list reads while playback is active', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  let calls = 0;
  const feature = createWatchlistSyncFeature({
    library: { getAccountId: () => '101', getCollections: async () => { calls += 1; return { movies: [], shows: [], anime: [] }; } },
    watchlist: { getLocalState: () => ({ account_id: '101', links: {} }), saveLocalState() {}, importFromProvider: async () => ({ state: 'already-present' }) },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer: () => 1,
    clearTimer() {},
    setRepeater: () => 2,
    clearRepeater() {}
  });
  feature.start();

  playback.emit({ type: 'player:start' });
  const deferred = await feature.poll();
  assert.equal(deferred.state, 'deferred-playback');
  assert.equal(calls, 0);

  playback.emit({ type: 'player:close' });
  const completed = await feature.poll();
  assert.equal(completed.state, 'complete');
  assert.equal(calls, 1);
  feature.stop();
});

test('Watchlist Sync removes linked Later cards when Simkl status leaves Plan to Watch', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const entry = { status: 'completed', movie: { title: 'Movie', year: 2020, ids: { simkl: 77 } } };
  const removed = [];
  const saved = {
    account_id: '101',
    links: { 'movies:77': { collection: 'movies', ids: { simkl: 77 }, title: 'Movie', year: 2020, lampa_id: 7 } },
  };
  const feature = createWatchlistSyncFeature({
    library: { getAccountId: () => '101', getCollections: async () => ({ movies: [entry], shows: [], anime: [] }) },
    watchlist: {
      getLocalState: () => structuredClone(saved),
      saveLocalState() {},
        findLinkForProviderEntry: () => ({ key: 'movies:77', link: saved.links['movies:77'] }),
      removeFromProvider: async (item, collection) => { removed.push({ item, collection }); return { state: 'removed' }; },
      importFromProvider: async () => ({ state: 'already-present' })
    },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer: () => 1,
    clearTimer() {},
    setRepeater: () => 2,
    clearRepeater() {}
  });
  feature.start();
  const report = await feature.poll();
  assert.equal(report.removed, 1);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].collection, 'movies');
  feature.stop();
});

test('Initial Watch Later sync uploads Lampa-only entries and marks completion only after reconcile', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const card = { id: 7, media_type: 'movie', title: 'Local Movie', year: 2020, ids: { tmdb: 700 } };
  let addedToSimkl = false;
  let saved = { account_id: '101', links: {}, initial_sync_completed_at: '' };
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      async getCollections(_collections, options = {}) {
        return {
          movies: addedToSimkl ? [{ status: 'plantowatch', movie: { title: 'Local Movie', year: 2020, ids: { simkl: 777, tmdb: 700 } } }] : [],
          shows: [],
          anime: []
        };
      }
    },
    watchlist: {
      getLocalState: () => structuredClone(saved),
      saveLocalState: (value) => { saved = structuredClone(value); },
      getStatus: async () => ({ state: 'not-found', collection: 'movies' }),
      setStatuses: async (cards, status) => { assert.equal(status, 'plantowatch'); assert.equal(cards.length, 1); addedToSimkl = true; return { uploaded: 1, unchanged: 0, conflicts: [], unresolved: [], failed: [] }; },
        importFromProvider: async () => ({ state: 'already-present' })
    },
    favorites: { get: () => [card] },
    mediaResolver: { resolve: async () => card },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer: () => 1,
    clearTimer() {},
    setRepeater: () => 2,
    clearRepeater() {}
  });

  const result = await feature.runInitialSync();
  assert.equal(result.state, 'complete');
  assert.equal(result.uploaded, 1);
  assert.equal(saved.initial_sync_revision, 6);
  assert.ok(saved.initial_sync_completed_at);
});

test('Initial Watch Later sync leaves the completion marker unset when a conflict is unresolved', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const card = { id: 7, media_type: 'movie', title: 'Local Movie', year: 2020, ids: { tmdb: 700 } };
  let saved = { account_id: '101', links: {}, initial_sync_completed_at: '' };
  const feature = createWatchlistSyncFeature({
    library: { getAccountId: () => '101', getCollections: async () => ({ movies: [], shows: [], anime: [] }) },
    watchlist: {
      getLocalState: () => structuredClone(saved),
      saveLocalState: (value) => { saved = structuredClone(value); },
      getStatus: async () => ({ state: 'resolved', status: 'completed', collection: 'movies', item: { ids: { simkl: 1 }, title: 'Local Movie', year: 2020 } }),
      setStatus: async () => { throw new Error('must not overwrite without a conflict choice'); },
        importFromProvider: async () => ({ state: 'already-present' })
    },
    favorites: { get: () => [card] },
    mediaResolver: { resolve: async () => card },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer: () => 1,
    clearTimer() {},
    setRepeater: () => 2,
    clearRepeater() {}
  });

  const result = await feature.runInitialSync();
  assert.equal(result.state, 'incomplete');
  assert.equal(result.conflicts.length, 1);
  assert.equal(saved.initial_sync_completed_at, '');
});


test('Request Governor enforces Simkl 10 GET/s and 1 POST/s limits in one sequential queue', async () => {
  const clock = createFakeClock(1000);
  const governor = createRequestGovernor({
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    maxConcurrent: 1
  });
  const calls = [];
  const getOne = governor.execute({
    providerId: 'simkl',
    accountId: '101',
    method: 'GET',
    operation: 'GET /sync/activities',
    run: async () => { calls.push(['GET', clock.now()]); return 1; }
  });
  const getTwo = governor.execute({
    providerId: 'simkl',
    accountId: '101',
    method: 'GET',
    operation: 'GET /sync/all-items/anime',
    run: async () => { calls.push(['GET', clock.now()]); return 2; }
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 1);
  await clock.advance(99);
  assert.equal(calls.length, 1);
  await clock.advance(1);
  assert.deepEqual(await Promise.all([getOne, getTwo]), [1, 2]);
  assert.equal(calls[1][1] - calls[0][1], 100);

  const postOne = governor.execute({
    providerId: 'simkl',
    accountId: '101',
    method: 'POST',
    operation: 'POST /sync/add-to-list',
    run: async () => { calls.push(['POST', clock.now()]); return 3; }
  });
  const postTwo = governor.execute({
    providerId: 'simkl',
    accountId: '101',
    method: 'POST',
    operation: 'POST /scrobble/start',
    run: async () => { calls.push(['POST', clock.now()]); return 4; }
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.filter((entry) => entry[0] === 'POST').length, 1);
  await clock.advance(999);
  assert.equal(calls.filter((entry) => entry[0] === 'POST').length, 1);
  await clock.advance(1);
  assert.deepEqual(await Promise.all([postOne, postTwo]), [3, 4]);
  const posts = calls.filter((entry) => entry[0] === 'POST');
  assert.equal(posts[1][1] - posts[0][1], 1000);
});

test.skip('Watchlist Sync does not create a periodic background polling timer', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  let timeoutCount = 0;
  const feature = createWatchlistSyncFeature({
    library: { getAccountId: () => '', getCollections: async () => ({ movies: [], shows: [], anime: [] }) },
    watchlist: { getLocalState: () => ({ account_id: '', links: {} }), saveLocalState() {}, importFromProvider: async () => ({ state: 'already-present' }) },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer: () => { timeoutCount += 1; return timeoutCount; },
    clearTimer() {},
    setRepeater: () => { throw new Error('periodic timers are not allowed'); },
    clearRepeater() {}
  });
  feature.start();
  assert.equal(timeoutCount, 1);
  feature.stop();
});


test('Watchlist batch upload sends at most one add-to-list POST per collection and verifies links', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const cards = [
    { id: 1, source: 'tmdb', media_type: 'movie', title: 'Movie One', year: 2020, ids: { tmdb: 101 } },
    { id: 2, source: 'tmdb', media_type: 'movie', title: 'Movie Two', year: 2021, ids: { tmdb: 102 } },
    { id: 3, source: 'tmdb', media_type: 'tv', title: 'Show One', year: 2022, ids: { tmdb: 103 } }
  ];
  cardContext.remember(cards[0], { catalog: 'movies', source: 'tmdb' });
  cardContext.remember(cards[1], { catalog: 'movies', source: 'tmdb' });
  cardContext.remember(cards[2], { catalog: 'shows', source: 'tmdb' });

  let remote = { movies: [], shows: [], anime: [] };
  const posts = [];
  const favoriteCards = [];
  const storage = createStorageAdapter(fakeStorage({}));
  const library = {
    getAccountId: () => '101',
    getCollections: async () => structuredClone(remote),
    getCachedCollections: () => structuredClone(remote),
    invalidate(collection) {
      if (collection) remote[collection] = remote[collection] || [];
    },
    async getCollection(collection) { return remote[collection]; }
  };
  const favorites = {
    get: () => favoriteCards,
    add(card, type) { assert.equal(type, 'wath'); favoriteCards.push(card); },
    remove(card, type) { const index = favoriteCards.indexOf(card); if (index >= 0) favoriteCards.splice(index, 1); },
    on: () => () => {}
  };
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, payload) {
        posts.push({ method, path, payload });
        const collection = ['movies', 'shows', 'anime'].find((name) => Array.isArray(payload[name]));
        remote[collection] = payload[collection].map((item, index) => {
          assert.equal(item.to, 'plantowatch');
          const simklId = collection === 'movies' ? 500 + index : 700;
          return {
            status: item.to,
            ...(collection === 'movies'
              ? { movie: { ...item, ids: { ...item.ids, simkl: simklId } } }
              : { show: { ...item, ids: { ...item.ids, simkl: simklId } } })
          };
        });
        return { added: { [collection]: payload[collection].map((item) => ({ ...item })) } };
      }
    },
    library,
    storage,
    favorites,
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const report = await service.setStatuses(cards, 'plantowatch');
  assert.equal(posts.length, 2);
  assert.ok(posts.every((entry) => entry.payload.to === undefined));
  assert.deepEqual(posts.map((entry) => entry.payload.movies?.[0]?.to || entry.payload.shows?.[0]?.to), [
    'plantowatch', 'plantowatch'
  ]);
  assert.equal(posts.find((entry) => entry.payload.movies)?.payload.movies.length, 2);
  assert.equal(posts.find((entry) => entry.payload.shows)?.payload.shows.length, 1);
  assert.equal(report.uploaded, 3);
  assert.equal(favoriteCards.length, 3);
  assert.equal(Object.keys(service.getLocalState().links).length, 3);
});

test('Watchlist identity resolution writes the matched Simkl catalog back to Lampa context', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 14092, source: 'tmdb', media_type: 'movie', title: 'Ghost in the Shell', year: 1995, ids: { tmdb: 14092 } };
  const animeEntry = {
    status: 'completed',
    anime_type: 'movie',
    show: { title: 'Ghost in the Shell', year: 1995, ids: { simkl: 37585, tmdb: 14092 } }
  };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ movies: [], shows: [], anime: [animeEntry] }),
      getCachedCollections: () => ({ movies: [], shows: [], anime: [animeEntry] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);
  assert.equal(result.collection, 'anime');
  assert.equal(cardContext.resolve(card).catalog, 'anime');
  const cloned = structuredClone(card);
  assert.equal(cardContext.resolve(cloned).catalog, 'anime');
});


test('Three-collection Simkl sync uses one full request, one delta request, and one deletion diff', async () => {
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const native = fakeStorage({});
  let now = 1000;
  let activities = {
    all: 'snapshot-1',
    movies: { all: 'm1', completed: 'm1' },
    tv_shows: { all: 's1', watching: 's1' },
    anime: { all: 'a1', completed: 'a1' }
  };
  const calls = [];
  let phase = 0;
  const provider = {
    getAccountId: () => '101',
    async request(method, path) {
      calls.push({ method, path });
      if (path === '/sync/activities') return structuredClone(activities);
      if (path === '/sync/all-items') return { movies: [], shows: [], anime: [] };
      if (path === '/sync/all-items?date_from=snapshot-1' && phase === 1) {
        return {
          movies: [{ status: 'plantowatch', movie: { title: 'New movie', year: 2020, ids: { simkl: 10 } } }],
          shows: [{ status: 'watching', show: { title: 'New show', year: 2021, ids: { simkl: 20 } } }],
          anime: [{ status: 'completed', show: { title: 'New anime', year: 2022, ids: { simkl: 30 } }, anime_type: 'movie' }]
        };
      }
      if (path === '/sync/all-items?extended=simkl_ids_only' && phase === 2) {
        return {
          movies: [{ movie: { ids: { simkl: 10 } } }],
          shows: [{ show: { ids: { simkl: 20 } } }],
          anime: [{ show: { ids: { simkl: 30 } } }]
        };
      }
      throw new Error('Unexpected request: ' + path);
    },
    async getAllItems(collection) { throw new Error('Per-collection request is not expected: ' + collection); },
    invalidateCache() {}
  };
  const repository = createSimklLibraryRepository({
    provider,
    storage: createStorageAdapter(native),
    now: () => now
  });

  const initial = await repository.getCollections(['movies', 'shows', 'anime'], { forceFull: true });
  assert.deepEqual(Object.keys(initial), ['movies', 'shows', 'anime']);
  assert.deepEqual(calls.map((call) => call.path), ['/sync/activities', '/sync/all-items']);

  phase = 1;
  now += 20_001;
  activities = {
    all: 'snapshot-2',
    movies: { all: 'm2', completed: 'm2', plantowatch: 'm2' },
    tv_shows: { all: 's2', watching: 's2' },
    anime: { all: 'a2', completed: 'a2' }
  };
  const delta = await repository.getCollections(['movies', 'shows', 'anime']);
  assert.equal(delta.movies.length, 1);
  assert.equal(delta.shows.length, 1);
  assert.equal(delta.anime.length, 1);
  assert.deepEqual(calls.slice(2).map((call) => call.path), ['/sync/activities', '/sync/all-items?date_from=snapshot-1']);

  phase = 2;
  now += 20_001;
  activities = {
    all: 'snapshot-3',
    movies: { all: 'm3', completed: 'm2', plantowatch: 'm2', removed_from_list: 'mr3' },
    tv_shows: { all: 's3', watching: 's2', removed_from_list: 'sr3' },
    anime: { all: 'a3', completed: 'a2', removed_from_list: 'ar3' }
  };
  const afterRemoval = await repository.getCollections(['movies', 'shows', 'anime']);
  assert.deepEqual(afterRemoval.movies.map((item) => item.movie.ids.simkl), [10]);
  assert.deepEqual(afterRemoval.shows.map((item) => item.show.ids.simkl), [20]);
  assert.deepEqual(afterRemoval.anime.map((item) => item.show.ids.simkl), [30]);
  assert.deepEqual(calls.slice(4).map((call) => call.path), ['/sync/activities', '/sync/all-items?extended=simkl_ids_only']);
});


test('AUTH V2 Device Authorization respects authorization_pending and slow_down intervals', async () => {
  const { createSimklAuthAdapter } = await import('../src/providers/simkl/auth.js');
  let currentTime = 1000;
  const native = fakeStorage({
    lampa_sync_simkl_client_id: 'client-1',
    lampa_sync_remember_auth: true
  });
  const calls = [];
  const sleeps = [];
  const auth = createSimklAuthAdapter({
    storage: createStorageAdapter(native),
    now: () => currentTime,
    http: {
      async oauthPost(path, values) {
        calls.push({ path, values });
        if (calls.length === 1 || calls.length === 2) {
          const error = new Error(calls.length === 1 ? 'pending' : 'slow down');
          error.status = 400;
          error.apiCode = calls.length === 1 ? 'authorization_pending' : 'slow_down';
          throw error;
        }
        return {
          access_token: 'device-access',
          refresh_token: 'device-refresh',
          expires_in: 604800,
          scope: 'media:read media:write'
        };
      }
    }
  });
  const result = await auth.pollDeviceAuthorization({
    device_code: 'device-code',
    expires_in: 900,
    interval: 5
  }, {
    sleep: async (milliseconds) => { sleeps.push(milliseconds); currentTime += milliseconds; }
  });

  assert.deepEqual(sleeps, [5000, 5000, 10000]);
  assert.equal(calls.length, 3);
  assert.equal(result.access_token, 'device-access');
  assert.equal(auth.isConnected(), true);
});

test('AUTH V2 Device Authorization cancels without accepting a late token', async () => {
  const { createSimklAuthAdapter } = await import('../src/providers/simkl/auth.js');
  const native = fakeStorage({ lampa_sync_simkl_client_id: 'client-1' });
  const auth = createSimklAuthAdapter({
    storage: createStorageAdapter(native),
    http: {
      oauthPost: async () => {
        const error = new Error('authorization pending');
        error.status = 400;
        error.apiCode = 'authorization_pending';
        throw error;
      }
    }
  });

  await assert.rejects(auth.pollDeviceAuthorization({
    device_code: 'device-code',
    expires_in: 900,
    interval: 5
  }, {
    sleep: async () => auth.cancelDeviceAuthorization()
  }), (error) => error.code === 'AUTH_CANCELLED');
  assert.equal(auth.isConnected(), false);
});

test('AUTH V2 Device Authorization reports expiry instead of polling past the deadline', async () => {
  const { createSimklAuthAdapter } = await import('../src/providers/simkl/auth.js');
  const native = fakeStorage({ lampa_sync_simkl_client_id: 'client-1' });
  let currentTime = 1000;
  const auth = createSimklAuthAdapter({
    storage: createStorageAdapter(native),
    now: () => currentTime,
    http: { oauthPost: async () => { throw new Error('must not poll after expiry'); } }
  });

  await assert.rejects(auth.pollDeviceAuthorization({
    device_code: 'device-code',
    expires_in: 1,
    interval: 5
  }, {
    sleep: async (milliseconds) => { currentTime += milliseconds; }
  }), (error) => error.code === 'EXPIRED_TOKEN');
});


test('Single-collection full refresh persists the global activities.all baseline', async () => {
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const native = fakeStorage({});
  const repository = createSimklLibraryRepository({
    provider: {
      getAccountId: () => '101',
      request: async (_method, path) => {
        assert.equal(path, '/sync/activities');
        return { all: 'global-activity-time', anime: { all: 'anime-activity-time', completed: 'anime-completed' } };
      },
      getAllItems: async (collection) => ({ [collection]: [] }),
      invalidateCache() {}
    },
    storage: createStorageAdapter(native)
  });

  await repository.getCollection('anime');
  const cache = native.data.get('lampa_sync_watchlist_cache_v1');
  assert.equal(cache.activity_all, 'global-activity-time');
  assert.equal(cache.activity_anime.all, 'anime-activity-time');
});

test('TMDB Anime episode scrobbling uses show coordinates; anime-native IDs use flat anime episode numbers', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');

  async function scrobble(card, fields) {
    const playback = createFakePlayback();
    const clock = createFakeClock();
    const storage = createStorageAdapter(fakeStorage({ lampa_sync_scrobble_enabled: true }));
    const cardContext = createCardContextAdapter();
    cardContext.remember(card, { catalog: 'anime', source: card.source || 'tmdb' });
    const calls = [];
    const feature = createScrobblingFeature({
      provider: { request: async (_method, _path, body, options) => { options?.onDispatch?.(); calls.push(body); return {}; } },
      storage, playback, cardContext, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer
    });
    feature.start();
    playback.emit({
      type: 'player:start',
      playdata: { card, fields },
      activity: { movie: card, fields: { media_type: card.media_type } }
    });
    playback.emit({ type: 'video:play', details: { currentTime: 0, videoDuration: 100, readyState: 3 } });
    await clock.advance(3000);
    feature.stop();
    return calls[0];
  }

  const westernCoordinates = await scrobble({
    id: 10, source: 'tmdb', media_type: 'tv', title: 'Anime TV', year: 2024, ids: { tmdb: 10, tvdb: 20 }
  }, { season: 2, episode: 4 });
  assert.ok(westernCoordinates.show);
  assert.deepEqual(westernCoordinates.episode, { season: 2, number: 4 });
  assert.equal(westernCoordinates.anime, undefined);

  const absoluteCoordinates = await scrobble({
    id: 11, source: 'anilist', media_type: 'tv', title: 'Anime TV', year: 2024,
    ids: { anilist: 123, mal: 456 }
  }, { episode: 31 });
  assert.ok(absoluteCoordinates.anime);
  assert.deepEqual(absoluteCoordinates.episode, { number: 31 });
  assert.equal(absoluteCoordinates.show, undefined);
});


test('TMDB resolver refuses a shared IMDb/TMDB ID when the returned cut has a different title and year', async () => {
  const { createLampaMediaResolver } = await import('../src/lampa/media-resolver.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const returnedMovie = {
    id: 14092,
    title: 'Ghost in the Shell',
    original_title: 'Ghost in the Shell',
    release_date: '1995-11-18',
    imdb_id: 'tt1260502',
    ids: { tmdb: 14092, imdb: 'tt1260502' }
  };
  const resolver = createLampaMediaResolver({
    Lampa: {
      Api: {
        sources: {
          tmdb: {
            get: (_path, _params, success) => success(returnedMovie)
          }
        }
      }
    },
    cardContext
  });
  const entry = {
    status: 'plantowatch',
    anime_type: 'movie',
    show: {
      title: 'Ghost in the Shell 2.0',
      year: 2008,
      ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' }
    }
  };

  await assert.rejects(
    resolver.resolve(entry, 'anime'),
    (error) => error.code === 'TMDB_IDENTITY_NOT_FOUND'
  );
});

test('TMDB resolver accepts an exact title/year match even when TMDB and IMDb IDs overlap', async () => {
  const { createLampaMediaResolver } = await import('../src/lampa/media-resolver.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const resolver = createLampaMediaResolver({
    Lampa: {
      Api: {
        sources: {
          tmdb: {
            get: (_path, _params, success) => success({
              id: 14092,
              title: 'Ghost in the Shell',
              original_title: 'Ghost in the Shell',
              release_date: '1995-11-18',
              imdb_id: 'tt1260502',
              ids: { tmdb: 14092, imdb: 'tt1260502' }
            })
          }
        }
      }
    },
    cardContext
  });
  const entry = {
    status: 'completed',
    anime_type: 'movie',
    show: {
      title: 'Ghost in the Shell',
      year: 1995,
      ids: { simkl: 37585, tmdb: 14092, imdb: 'tt1260502' }
    }
  };

  const resolved = await resolver.resolve(entry, 'anime');
  assert.equal(resolved.title, 'Ghost in the Shell');
  assert.equal(resolved.year, 1995);
  assert.equal(cardContext.resolve(resolved).catalog, 'anime');
});


test('Sync Engine rolls back already-started modules when a later module fails to start', async () => {
  const { createSyncEngine } = await import('../src/sync/sync-engine.js');
  const order = [];
  const provider = {
    id: 'simkl',
    capabilities: SIMKL_CAPABILITIES,
    request: async () => ({})
  };
  const engine = createSyncEngine({
    provider,
    modules: [
      { id: 'first', start: () => { order.push('start:first'); }, stop: () => { order.push('stop:first'); } },
      { id: 'broken', start: () => { order.push('start:broken'); throw new Error('startup failure'); }, stop: () => { order.push('stop:broken'); } },
      { id: 'never', start: () => { order.push('start:never'); }, stop: () => { order.push('stop:never'); } }
    ]
  });

  await assert.rejects(engine.start(), /startup failure/);
  assert.deepEqual(order, ['start:first', 'start:broken', 'stop:first']);
  assert.equal(engine.isStarted(), false);
  assert.deepEqual(engine.getStartedModules(), []);
});

test('Sync Engine attempts every module cleanup even when one stop handler fails', async () => {
  const { createSyncEngine } = await import('../src/sync/sync-engine.js');
  const order = [];
  const provider = { id: 'simkl', capabilities: SIMKL_CAPABILITIES, request: async () => ({}) };
  const engine = createSyncEngine({
    provider,
    modules: [
      { id: 'first', start() {}, stop() { order.push('first'); throw new Error('cannot stop first'); } },
      { id: 'second', start() {}, stop() { order.push('second'); } }
    ]
  });

  await engine.start();
  await assert.rejects(engine.stop(), (error) => error.code === 'FEATURE_STOP_FAILED');
  assert.deepEqual(order, ['second', 'first']);
  assert.equal(engine.isStarted(), false);
});

test('Watchlist Sync reports disconnected rather than throwing when Simkl AUTH V2 is absent', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId() { throw new Error('Simkl account is not available'); },
      getCollections: async () => { throw new Error('must not call API'); }
    },
    watchlist: { getLocalState: () => ({}), saveLocalState() {}, importFromProvider: async () => ({ state: 'already-present' }) },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer: () => 1,
    clearTimer() {}
  });

  feature.start();
  assert.deepEqual(await feature.poll(), { state: 'disconnected' });
  assert.deepEqual(await feature.runInitialSync(), { state: 'disconnected' });
  feature.stop();
});


test('Remote status changes remove linked Later cards regardless of their original owner', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 7, media_type: 'movie', title: 'My local movie', year: 2020, ids: { tmdb: 700 } };
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  const list = [card];
  const entry = {
    status: 'completed',
    movie: { title: 'My local movie', year: 2020, ids: { simkl: 77, tmdb: 700 } }
  };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ movies: [entry], shows: [], anime: [] }),
      getCachedCollections: () => ({ movies: [entry], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: { get: () => list, add() {}, remove(item) { list.splice(list.indexOf(item), 1); }, on: () => () => {} },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  await service.getStatus(card);
  assert.equal(service.getLocalState().links['movies:77'].imported, undefined);
  const result = await service.removeFromProvider(entry, 'movies');
  assert.equal(result.state, 'removed');
  assert.deepEqual(list, []);
  assert.equal(service.getLocalState().links['movies:77'], undefined);
});

test('Confirmed provider status is emitted when the linked Lampa Later card is already absent', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const entry = {
    status: 'completed',
    movie: { title: 'Finished movie', year: 2024, ids: { simkl: 8801, tmdb: 801 } }
  };
  const native = fakeStorage({
    lampa_sync_watchlater_sync_v1: {
      account_id: '101',
      links: {
        'movies:8801': {
          collection: 'movies', ids: { simkl: 8801, tmdb: 801 }, title: 'Finished movie',
          year: 2024, lampa_collection: 'movies', catalog: 'movies', lampa_id: 801
        }
      },
      initial_sync_completed_at: ''
    }
  });
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ movies: [entry], shows: [], anime: [] }),
      getCachedCollections: () => ({ movies: [entry], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(native),
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext,
    statusService: { assertAllowed: () => true }
  });
  const changes = [];
  service.onStatusChange((change) => changes.push(change));

  const result = await service.removeFromProvider(entry, 'movies');
  assert.equal(result.state, 'already-absent');
  assert.equal(service.getLocalState().links['movies:8801'], undefined);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].status, 'completed');
  assert.equal(changes[0].card.id, 801);
  assert.deepEqual(changes[0].card.ids, { simkl: 8801, tmdb: 801 });
  assert.equal(cardContext.resolve(changes[0].card).catalog, 'movies');
});

test('When a remote Simkl item disappears, every linked Later card is removed regardless of origin', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();

  async function run(imported) {
    const card = { id: imported ? 8 : 9, media_type: 'movie', title: 'Local movie', year: 2020, ids: { tmdb: 800 } };
    cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
    const list = [card];
    const native = fakeStorage({
      lampa_sync_watchlater_sync_v1: {
        account_id: '101',
        links: {
          'movies:88': {
            collection: 'movies', ids: { simkl: 88, tmdb: 800 }, title: 'Local movie',
            year: 2020, lampa_collection: 'movies', catalog: 'movies', lampa_id: card.id,
            imported
          }
        },
        initial_sync_completed_at: ''
      }
    });
    const service = createWatchlistService({
      provider: { getAccountId: () => '101', request: async () => ({}) },
      library: {
        getAccountId: () => '101',
        getCollections: async () => ({ movies: [], shows: [], anime: [] }),
        getCachedCollections: () => ({ movies: [], shows: [], anime: [] }),
        invalidate() {}
      },
      storage: createStorageAdapter(native),
      favorites: {
        get: () => list,
        add(item) { list.push(item); },
        remove(item) { const index = list.indexOf(item); if (index >= 0) list.splice(index, 1); },
        on: () => () => {}
      },
      cardContext,
      statusService: { assertAllowed: () => true }
    });

    const changes = [];
    service.onStatusChange((change) => changes.push(change));
    const result = await service.removeMissingLink('movies:88');
    return { result, list, state: service.getLocalState(), changes };
  }
  const importedResult = await run(true);
  assert.equal(importedResult.result.state, 'removed');
  assert.equal(importedResult.list.length, 0);
  assert.equal(importedResult.state.links['movies:88'], undefined);
  assert.deepEqual(importedResult.changes.map((change) => change.status), [null]);

  const userResult = await run(false);
  assert.equal(userResult.result.state, 'removed');
  assert.equal(userResult.list.length, 0);
  assert.equal(userResult.state.links['movies:88'], undefined);
  assert.deepEqual(userResult.changes.map((change) => change.status), [null]);
});


test('Explicit Lampa-wins initial-sync decision force-moves an existing Simkl record to Plan to Watch', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = { id: 18, source: 'tmdb', media_type: 'movie', title: 'Conflict Movie', year: 2021, ids: { tmdb: 1800 } };
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  let remoteStatus = 'completed';
  const calls = [];
  const list = [card];
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path, body) {
        calls.push({ method, path, body });
        assert.equal(body.to, undefined);
        remoteStatus = body.movies[0].to;
        return { added: { movies: [{ ...body.movies[0] }] } };
      }
    },
    library: {
      getAccountId: () => '101',
      async getCollections(collections = ['movies']) {
        return {
          movies: collections.includes('movies') ? [{
            status: remoteStatus,
            movie: { title: 'Conflict Movie', year: 2021, ids: { simkl: 918, tmdb: 1800 } }
          }] : [],
          shows: [],
          anime: []
        };
      },
      getCachedCollections: () => ({ movies: [], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: {
      get: () => list,
      add(item) { list.push(item); },
      remove(item) { const index = list.indexOf(item); if (index >= 0) list.splice(index, 1); },
      on: () => () => {}
    },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const guarded = await service.setStatuses([card], 'plantowatch');
  assert.equal(guarded.conflicts.length, 1);
  assert.equal(calls.length, 0);

  const forced = await service.setStatuses([card], 'plantowatch', { force: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.to, undefined);
  assert.equal(calls[0].body.movies[0].to, 'plantowatch');
  assert.deepEqual(calls[0].body.movies[0].ids, { tmdb: 1800, simkl: 918 });
  assert.equal(forced.uploaded, 1);
  assert.equal(remoteStatus, 'plantowatch');
});


test('Lampa playback adapter prefers the live Player start payload over stale Player.playdata', async () => {
  const { createPlaybackAdapter } = await import('../src/lampa/playback-adapter.js');
  const playerHandlers = new Map();
  const videoHandlers = new Map();
  const stale = { card: { title: 'Old episode' }, fields: { season: 1, episode: 1 } };
  const current = { card: { title: 'Current episode' }, fields: { season: 4, episode: 9 } };
  const Lampa = {
    Player: {
      listener: {
        follow(name, handler) { playerHandlers.set(name, handler); },
        remove() {}
      },
      playdata: () => stale
    },
    PlayerVideo: {
      listener: {
        follow(name, handler) { videoHandlers.set(name, handler); },
        remove() {}
      },
      video: () => null
    },
    Activity: { active: () => null }
  };
  const playback = createPlaybackAdapter({ Lampa });
  const events = [];
  playback.onEvent((event) => events.push(event));
  playback.start();
  playerHandlers.get('start')(current);

  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'player:start');
  assert.equal(events[0].playdata, current);
  assert.notEqual(events[0].playdata, stale);
  playback.stop();
});

test('Player start payload drives episode scrobbling even when Player.playdata is stale', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const playback = createFakePlayback();
  const clock = createFakeClock();
  const storage = createStorageAdapter(fakeStorage({ lampa_sync_scrobble_enabled: true }));
  const cardContext = createCardContextAdapter();
  const card = {
    id: 321, source: 'tmdb', media_type: 'tv', title: 'Currently playing series',
    first_air_date: '2024-01-01', ids: { tmdb: 321, tvdb: 654 }
  };
  cardContext.remember(card, { catalog: 'shows', source: 'tmdb' });
  const calls = [];
  const feature = createScrobblingFeature({
    provider: {
      isConnected: () => true,
      request: async (method, path, body, options) => {
        options?.onDispatch?.();
        calls.push({ method, path, body });
        return { action: 'scrobble_started' };
      }
    },
    storage, playback, cardContext,
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer
  });
  feature.start();

  playback.emit({
    type: 'player:start',
    playdata: {
      card,
      fields: { season: 3, episode: 7, title: 'Episode title' }
    },
    activity: { movie: card, fields: { type: 'tv' } }
  });
  playback.emit({ type: 'video:play', details: { currentTime: 0, videoDuration: 1200, readyState: 3 } });
  await clock.advance(3000);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/scrobble/start?min_progress=80');
  assert.deepEqual(calls[0].body.show.ids, { tmdb: 321, tvdb: 654 });
  assert.deepEqual(calls[0].body.episode, { season: 3, number: 7, title: 'Episode title' });
  feature.stop();
});

test('New series can be added to Watching when playback progress scrobbling is disabled', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const playback = createFakePlayback();
  const cardContext = createCardContextAdapter();
  const card = {
    id: 777, source: 'tmdb', media_type: 'tv', title: 'New series',
    first_air_date: '2025-01-01', ids: { tmdb: 777 }
  };
  cardContext.remember(card, { catalog: 'shows', source: 'tmdb' });
  const libraryCalls = [];
  const providerCalls = [];
  const storage = createStorageAdapter(fakeStorage({
    lampa_sync_scrobble_enabled: false,
    lampa_sync_auto_add_show_watching: true
  }));
  const feature = createScrobblingFeature({
    provider: {
      isConnected: () => true,
      async request(method, path, body) {
        providerCalls.push({ method, path, body });
        return { added: { shows: 1 } };
      }
    },
    library: {
      async getCollections(collections) {
        libraryCalls.push(collections);
        return { shows: [], anime: [] };
      },
      invalidate() {}
    },
    storage, playback, cardContext
  });
  feature.start();
  playback.emit({
    type: 'player:start',
    playdata: { card },
    activity: { movie: card, fields: { type: 'tv' } }
  });
  playback.emit({ type: 'video:play', details: { currentTime: 0, videoDuration: 1200, readyState: 3 } });
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(libraryCalls, [['shows', 'anime']]);
  assert.equal(providerCalls.length, 1);
  assert.equal(providerCalls[0].method, 'POST');
  assert.equal(providerCalls[0].path, '/sync/add-to-list');
  assert.deepEqual(providerCalls[0].body, { shows: [{ ids: { tmdb: 777 }, to: 'watching' }] });
  assert.equal(feature.getState().pendingCount, 0);
  feature.stop();
});

test('Scrobbling does not duplicate Watching when an Anime series already exists in Simkl Anime', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const playback = createFakePlayback();
  const clock = createFakeClock();
  const storage = createStorageAdapter(fakeStorage({
    lampa_sync_scrobble_enabled: true,
    lampa_sync_auto_add_show_watching: true
  }));
  const cardContext = createCardContextAdapter();
  const card = {
    id: 42, source: 'tmdb', media_type: 'tv', title: 'Anime series', year: 2024,
    ids: { tmdb: 42, tvdb: 420 }
  };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb' });
  const libraryCalls = [];
  const providerCalls = [];
  const feature = createScrobblingFeature({
    provider: {
      isConnected: () => true,
      request: async (method, path, body, options) => {
        options?.onDispatch?.();
        providerCalls.push({ method, path, body });
        return {};
      }
    },
    library: {
      async getCollections(collections) {
        libraryCalls.push(collections);
        return {
          shows: [],
          anime: [{
            status: 'watching',
            show: { title: 'Anime series', year: 2024, ids: { simkl: 4200, tmdb: 42, tvdb: 420 } }
          }]
        };
      }
    },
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
    playdata: { card, fields: { season: 1, episode: 1 } },
    activity: { movie: card, fields: { type: 'tv' } }
  });
  playback.emit({ type: 'video:play', details: { currentTime: 0, videoDuration: 100, readyState: 3 } });
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(libraryCalls, [['shows', 'anime']]);
  assert.equal(providerCalls.some((call) => call.path === '/sync/add-to-list'), false);
  feature.stop();
});


test('Removing one Simkl cut does not erase a sibling link that shares the same Lampa/TMDB card ID', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const cardContext = createCardContextAdapter();
  const card = {
    id: 14092, source: 'tmdb', media_type: 'movie', title: 'Ghost in the Shell',
    year: 1995, ids: { tmdb: 14092, imdb: 'tt1260502' }
  };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb' });
  const list = [card];
  const original = {
    status: 'completed',
    anime_type: 'movie',
    show: { title: 'Ghost in the Shell', year: 1995, ids: { simkl: 37585, tmdb: 14092, imdb: 'tt1260502' } }
  };
  const remote = [original];
  const native = fakeStorage({
    lampa_sync_watchlater_sync_v1: {
      account_id: '101',
      links: {
        'anime:37585': {
          collection: 'anime', ids: { simkl: 37585, tmdb: 14092, imdb: 'tt1260502' },
          title: 'Ghost in the Shell', year: 1995, lampa_collection: 'movies', catalog: 'anime',
          lampa_id: 14092
        },
        'anime:39956': {
          collection: 'anime', ids: { simkl: 39956, tmdb: 14092, imdb: 'tt1260502' },
          title: 'Ghost in the Shell 2.0', year: 2008, lampa_collection: 'movies', catalog: 'anime',
          lampa_id: 14092
        }
      },
        initial_sync_completed_at: ''
    }
  });
  const service = createWatchlistService({
    provider: {
      getAccountId: () => '101',
      async request(method, path) {
        assert.equal(path, '/sync/history/remove');
        remote.splice(0, 1);
        return { removed: { anime: 1 } };
      }
    },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ movies: [], shows: [], anime: remote }),
      getCachedCollections: () => ({ movies: [], shows: [], anime: remote }),
      invalidate() {}
    },
    storage: createStorageAdapter(native),
    favorites: {
      get: () => list,
      add(item) { list.push(item); },
      remove(item) { const index = list.indexOf(item); if (index >= 0) list.splice(index, 1); },
      on: () => () => {}
    },
    cardContext,
    statusService: { assertAllowed: () => true }
  });

  const result = await service.removeFromSimkl(card);
  assert.equal(result.state, 'not-found');
  assert.equal(list.length, 0);
  const links = service.getLocalState().links;
  assert.equal(links['anime:37585'], undefined);
  assert.ok(links['anime:39956']);
});


test('manual production and test URL installs receive distinct display names', () => {
  const installed = [
    { url: 'https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js?cache=true', status: 1 },
    { url: 'https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync-test.js', status: 1 },
    { url: 'https://example.com/other.js', status: 1, name: 'Other Plugin' }
  ];
  let saved = 0;
  const Lampa = {
    Plugins: {
      get: () => installed,
      save: () => { saved += 1; }
    }
  };

  const result = setInstalledPluginName(Lampa);
  assert.deepEqual(result, { matched: true, changed: true });
  assert.equal(installed[0].name, 'Lampa Sync');
  assert.equal(installed[1].name, 'Lampa Sync Test');
  assert.equal(installed[2].name, 'Other Plugin');
  assert.equal(saved, 1);
});

test('plugin name registration does nothing when the current Pages URL is not installed', () => {
  const installed = [{ url: 'https://example.com/plugin.js', status: 1 }];
  let saved = 0;
  const result = setInstalledPluginName({
    Plugins: { get: () => installed, save: () => { saved += 1; } }
  });
  assert.deepEqual(result, { matched: false, changed: false });
  assert.equal(saved, 0);
});


test('Lampa Sync settings entry includes the actual runtime version and an original sync icon', () => {
  assert.equal(settingsComponentName('0.1.0-alpha.1'), 'Lampa Sync · 0.1.0-alpha.1');
  assert.equal(settingsComponentName(' 2.4.1 '), 'Lampa Sync · 2.4.1');
  assert.equal(settingsComponentName('', 'Custom name'), 'Custom name');
  assert.match(SETTINGS_COMPONENT_ICON, /^<svg\b/);
  assert.match(SETTINGS_COMPONENT_ICON, /viewBox="0 0 24 24"/);
  const iconStrokeColors = [...SETTINGS_COMPONENT_ICON.matchAll(/stroke="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(iconStrokeColors)], ['currentColor']);
  assert.doesNotMatch(SETTINGS_COMPONENT_ICON, /#FFBF00|yellow/i);
  assert.doesNotMatch(SETTINGS_COMPONENT_ICON, /Simkl|<text/i);
});

test('account subscription status explains connection, plan, verification date and stale state', () => {
  assert.equal(
    accountStatusDescription({ connected: false, language: 'ru' }),
    'Подключите Simkl, чтобы проверить тариф аккаунта.'
  );
  assert.equal(
    accountStatusDescription({ connected: true, language: 'en' }),
    'The Simkl account plan has not been checked yet.'
  );
  const accountStatus = { plan: 'free', checked_at: '2026-12-25T10:15:00.000Z' };
  const formatDate = () => '25.12.2026 14:15';
  assert.equal(
    accountStatusDescription({ accountStatus, connected: true, language: 'ru', formatDate }),
    'Тариф: FREE · проверено: 25.12.2026 14:15'
  );
  assert.equal(
    accountStatusDescription({ accountStatus, connected: true, loading: true, language: 'en', formatDate }),
    'Checking… Last known plan: FREE · checked: 25.12.2026 14:15'
  );
  assert.equal(
    accountStatusDescription({ accountStatus, connected: true, error: true, language: 'ru', formatDate }),
    'Не удалось обновить. Последнее значение: FREE · проверено: 25.12.2026 14:15'
  );
  assert.equal(
    accountStatusDescription({ connected: true, error: true, language: 'en' }),
    'Could not retrieve the Simkl account status.'
  );
});


test('Simkl daily quota reset is calculated at midnight in New York across DST', () => {
  const winterNow = Date.parse('2026-12-25T02:00:00.000Z');
  assert.equal(nextSimklQuotaResetAt(winterNow), Date.parse('2026-12-25T05:00:00.000Z'));

  // On the 2026 spring-forward date, the following local midnight is EDT.
  const dstNow = Date.parse('2026-03-08T06:30:00.000Z');
  assert.equal(nextSimklQuotaResetAt(dstNow), Date.parse('2026-03-09T04:00:00.000Z'));
});

test('API quota setting shows daily AUTH V2 usage, remaining requests and reset countdown', () => {
  const status = {
    limit: 1000,
    remaining: 983,
    observedAt: Date.parse('2026-12-25T01:50:00.000Z'),
    resetAt: Date.parse('2026-12-25T05:00:00.000Z')
  };
  const en = rateLimitDescription({
    rateLimitStatus: status,
    connected: true,
    now: Date.parse('2026-12-25T02:00:00.000Z'),
    language: 'en',
    formatTime: () => '20:50'
  });
  assert.match(en, /Daily AUTH V2 quota \(429 user_limit_exceeded\): 17 \/ 1,000 used · 983 left/);
  assert.match(en, /updated 20:50/);
  assert.match(en, /API usage totals are separate/);
  assert.match(en, /resets in 3h 0m/);
  assert.match(en, /429 user_limit_exceeded/);

  const ru = rateLimitDescription({
    rateLimitStatus: status,
    connected: true,
    now: Date.parse('2026-12-25T02:00:00.000Z'),
    language: 'ru',
    formatTime: () => '20:50'
  });
  assert.match(ru, /Дневная квота AUTH V2 \(429 user_limit_exceeded\): 17 \/ 1\u00a0000 использовано · осталось 983/);
  assert.match(ru, /общая статистика API usage — отдельный счётчик/);
  assert.match(ru, /сброс через 3 ч 0 мин/);
  assert.match(ru, /429 user_limit_exceeded/);
});

test('API quota setting does not present expired or missing headers as a live balance', () => {
  const waiting = rateLimitDescription({ connected: true, language: 'ru' });
  assert.match(waiting, /Ожидаю заголовки лимита Simkl/);

  const expired = rateLimitDescription({
    rateLimitStatus: {
      limit: 500, remaining: 0,
      observedAt: Date.parse('2026-12-24T22:00:00.000Z'),
      resetAt: Date.parse('2026-12-25T05:00:00.000Z')
    },
    connected: true,
    now: Date.parse('2026-12-25T05:01:00.000Z'),
    language: 'en'
  });
  assert.match(expired, /Waiting for Simkl rate-limit headers/);
});

test('Watchlist status icons follow Simkl status metaphors and keep remove distinct from Dropped', () => {
  assert.match(SIMKL_STATUS_ICONS.watching, /M2\.5 12s.*circle cx="12" cy="12"/s);
  assert.match(SIMKL_STATUS_ICONS.plantowatch, /<rect x="3\.6" y="4\.6"/);
  assert.match(SIMKL_STATUS_ICONS.plantowatch, /circle cx="16\.6" cy="16\.2"/);
  assert.doesNotMatch(SIMKL_STATUS_ICONS.plantowatch, /M6\.2 3\.25h11\.6v17\.5/);
  assert.match(SIMKL_STATUS_ICONS.completed, /circle cx="12" cy="12".*m7\.3 12\.2/s);
  assert.match(SIMKL_STATUS_ICONS.hold, /M9\.2 8\.2v7\.6m5\.6/);
  assert.match(SIMKL_STATUS_ICONS.dropped, /M17 14V2/);
  assert.match(SIMKL_STATUS_ICONS.remove, /M4 7h16/);
  assert.notEqual(SIMKL_STATUS_ICONS.dropped, SIMKL_STATUS_ICONS.remove);
  for (const status of ['watching', 'plantowatch', 'completed', 'hold', 'dropped', 'remove']) {
    assert.match(simklStatusSvg(status), /^<svg viewBox="0 0 24 24"/);
  }
});

test('Simkl Client ID is visually truncated without changing its full value', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');
  const params = [];
  const clientId = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const rendered = { styles: null, attributes: {}, value: '' };
  const valueElement = {
    css(styles) { rendered.styles = styles; return this; },
    text(value) { rendered.value = value; return this; },
    attr(name, value) { rendered.attributes[name] = value; return this; }
  };
  const Lampa = {
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    SettingsApi: {
      removeComponent() {},
      addComponent() {},
      addParam(value) { params.push(value); }
    }
  };
  const runtime = {
    version: '0.1.6-alpha.28',
    getSettings: () => ({ clientId }),
    getState: () => ({ connected: false, accountStatus: null })
  };
  const ui = createSettingsUI({
    Lampa,
    root: { jQuery: () => valueElement },
    storage: fakeStorage({}),
    getRuntime: () => runtime
  });
  ui.start();

  const clientIdParam = params.find((entry) => entry.param.name === 'lampa_sync_client_id');
  const appended = [];
  clientIdParam.onRender({ append(value) { appended.push(value); } });

  assert.equal(appended[0], valueElement);
  assert.equal(rendered.value, clientId, 'the full Client ID remains in the rendered element');
  assert.equal(rendered.attributes.title, clientId, 'the full value remains available as a title');
  assert.deepEqual(rendered.styles, {
    'max-width': '48%',
    'min-width': '0',
    'overflow': 'hidden',
    'text-overflow': 'ellipsis',
    'white-space': 'nowrap'
  });
  assert.equal(runtime.getSettings().clientId, clientId, 'display styling must not mutate the configured Client ID');
});

test('Settings component registration uses the current runtime version and component SVG icon', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');
  const components = [];
  const params = [];
  const Lampa = {
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    SettingsApi: {
      removeComponent() {},
      addComponent(value) { components.push(value); },
      addParam(value) { params.push(value); }
    }
  };
  const runtime = {
    version: '0.1.0-alpha.1',
    getSettings: () => ({ clientId: '' }),
    getState: () => ({ connected: false, accountStatus: null })
  };
  const ui = createSettingsUI({
    Lampa,
    root: {},
    storage: fakeStorage({}),
    getRuntime: () => runtime
  });

  assert.equal(ui.start(), undefined);
  assert.equal(components[0].name, 'Lampa Sync · 0.1.0-alpha.1');
  assert.equal(components[0].icon, SETTINGS_COMPONENT_ICON);
  assert.ok(params.some((entry) => entry.param.name === 'lampa_sync_account_status'));
  assert.ok(params.some((entry) => entry.param.name === 'lampa_sync_api_quota'));
});

test('Settings are split into native root navigation and three subpages', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');
  const components = [];
  const params = [];
  const templates = [];
  const navigations = [];
  const Lampa = {
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    Template: { add: (...args) => templates.push(args) },
    Settings: { create: (component, options) => navigations.push({ component, options }) },
    SettingsApi: {
      removeComponent() {},
      addComponent(value) { components.push(value); },
      addParam(value) { params.push(value); }
    }
  };
  const ui = createSettingsUI({
    Lampa,
    root: {},
    storage: fakeStorage({}),
    getRuntime: () => ({
      version: '0.1.0-alpha.5',
      getSettings: () => ({ clientId: '' }),
      getState: () => ({ connected: false, accountStatus: null })
    })
  });

  ui.start();
  assert.deepEqual(components.map((entry) => entry.component), ['lampa_sync_settings']);
  assert.deepEqual(templates, [
    ['settings_lampa_sync_settings_account', '<div></div>'],
    ['settings_lampa_sync_settings_playback', '<div></div>'],
    ['settings_lampa_sync_settings_watchlist', '<div></div>']
  ]);
  const byComponent = (component) => params.filter((entry) => entry.component === component);
  assert.deepEqual(byComponent('lampa_sync_settings').map((entry) => entry.param.name), [
    'lampa_sync_open_account', 'lampa_sync_open_playback', 'lampa_sync_open_watchlist'
  ]);
  assert.deepEqual(byComponent('lampa_sync_settings_account').map((entry) => entry.param.name), [
    'lampa_sync_client_id', 'lampa_sync_connect', 'lampa_sync_account_status',
    'lampa_sync_api_quota', 'lampa_sync_refresh_account', 'lampa_sync_remember_auth',
    'lampa_sync_disconnect'
  ]);
  assert.deepEqual(byComponent('lampa_sync_settings_playback').map((entry) => entry.param.name), [
    'lampa_sync_scrobble_enabled', 'lampa_sync_auto_add_show_watching', 'lampa_sync_scrobble_completion_percent'
  ]);
  assert.deepEqual(byComponent('lampa_sync_settings_watchlist').map((entry) => entry.param.name), [
    'lampa_sync_watchlist_now', 'lampa_sync_initial_watchlater'
  ]);
  assert.equal(byComponent('lampa_sync_settings_account').find((entry) => entry.param.name === 'lampa_sync_remember_auth').param.default, false);
  assert.equal(byComponent('lampa_sync_settings_playback').find((entry) => entry.param.name === 'lampa_sync_scrobble_enabled').param.default, false);
  assert.equal(byComponent('lampa_sync_settings_playback').find((entry) => entry.param.name === 'lampa_sync_auto_add_show_watching').param.default, true);
  assert.equal(byComponent('lampa_sync_settings_playback').find((entry) => entry.param.name === 'lampa_sync_scrobble_completion_percent').param.default, 80);

  const navigation = params.find((entry) => entry.param.name === 'lampa_sync_open_playback');
  assert.equal(navigation.param.type, 'button');
  navigation.onChange();
  assert.equal(navigations[0].component, 'lampa_sync_settings_playback');
  assert.equal(typeof navigations[0].options.onBack, 'function');
  navigations[0].options.onBack();
  assert.equal(navigations[1].component, 'lampa_sync_settings');
});

test('Remember Authorization displays the refresh-token security warning in both locales', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');

  for (const { language, expected } of [
    {
      language: 'en',
      expected: 'Store only the refresh token in Lampa Storage to restore the connection after a restart. WARNING: other Lampa plugins running in the same app may be able to read the refresh token from the shared Lampa Storage. Enable this setting only on a trusted device.'
    },
    {
      language: 'ru',
      expected: 'Сохранять только refresh token в Lampa Storage, чтобы восстанавливать подключение после перезапуска. ВНИМАНИЕ: другие плагины Lampa, работающие в том же приложении, потенциально могут прочитать refresh token из общего Lampa Storage. Включайте эту настройку только на доверенном устройстве.'
    }
  ]) {
    const params = [];
    const Lampa = {
      Storage: { get: (key, fallback) => key === 'language' ? language : fallback },
      SettingsApi: {
        removeComponent() {},
        addComponent() {},
        addParam(value) { params.push(value); }
      }
    };
    const ui = createSettingsUI({
      Lampa,
      root: {},
      storage: fakeStorage({}),
      getRuntime: () => ({
        version: '0.1.6-alpha.14',
        getSettings: () => ({ clientId: 'test-client-id' }),
        getState: () => ({ connected: false, accountStatus: null, rateLimitStatus: null })
      })
    });

    ui.start();
    const rememberParam = params.find((entry) => entry.param.name === 'lampa_sync_remember_auth');
    assert.ok(rememberParam, 'Remember Authorization setting should exist for ' + language);
    assert.equal(rememberParam.field.description, expected);
  }
});

test('Simkl authorization action is localized as connect or reconnect according to account state', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');

  for (const { language, connect, reconnect } of [
    { language: 'en', connect: 'Connect Simkl', reconnect: 'Reconnect Simkl' },
    { language: 'ru', connect: 'Подключить Simkl', reconnect: 'Переподключить Simkl' }
  ]) {
    const params = [];
    let connected = false;
    const runtime = {
      version: '0.1.6-alpha.25',
      getSettings: () => ({ clientId: 'test-client-id' }),
      getState: () => ({ connected, accountStatus: null, rateLimitStatus: null })
    };
    const Lampa = {
      Storage: { get: (key, fallback) => key === 'language' ? language : fallback },
      SettingsApi: {
        removeComponent() {},
        addComponent() {},
        addParam(value) { params.push(value); }
      }
    };
    const ui = createSettingsUI({
      Lampa,
      root: {},
      storage: fakeStorage({}),
      getRuntime: () => runtime
    });

    ui.start();
    const connectButton = params.find((entry) => entry.param.name === 'lampa_sync_connect');
    assert.ok(connectButton, `authorization action should exist for ${language}`);
    assert.equal(connectButton.field.name, connect);

    let visibleLabel = '';
    const item = {
      find(selector) {
        assert.equal(selector, '.settings-param__name');
        return { text(value) { visibleLabel = value; return this; } };
      }
    };
    connectButton.onRender(item);
    assert.equal(visibleLabel, connect);

    connected = true;
    ui.updateAccount();
    assert.equal(visibleLabel, reconnect);

    connected = false;
    ui.updateAccount();
    assert.equal(visibleLabel, connect);
    ui.stop();
  }
});

test('Manual disconnect confirms that Simkl was disconnected in both locales', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');

  for (const { language, expected } of [
    { language: 'en', expected: 'Simkl disconnected.' },
    { language: 'ru', expected: 'Simkl отключён.' }
  ]) {
    const params = [];
    const notices = [];
    let connected = true;
    let disconnectCalls = 0;
    const runtime = {
      version: '0.1.6-alpha.11',
      getSettings: () => ({ clientId: 'test-client-id' }),
      getState: () => ({ connected, accountStatus: null, rateLimitStatus: null }),
      disconnect() {
        disconnectCalls += 1;
        connected = false;
      }
    };
    const Lampa = {
      Storage: { get: (key, fallback) => key === 'language' ? language : fallback },
      Noty: { show: (message) => notices.push(message) },
      SettingsApi: {
        removeComponent() {},
        addComponent() {},
        addParam(value) { params.push(value); }
      }
    };
    const ui = createSettingsUI({
      Lampa,
      root: {},
      storage: fakeStorage({}),
      getRuntime: () => runtime
    });

    ui.start();
    const disconnectButton = params.find((entry) => entry.param.name === 'lampa_sync_disconnect');
    assert.ok(disconnectButton, `disconnect action should exist for ${language}`);
    disconnectButton.onChange();

    assert.equal(disconnectCalls, 1);
    assert.equal(connected, false);
    assert.deepEqual(notices, [expected]);
  }
});

test('Refreshing Simkl account status while disconnected shows an explicit message without an API call', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');

  for (const { language, expected } of [
    { language: 'en', expected: 'Simkl is not connected.' },
    { language: 'ru', expected: 'Simkl не подключён.' }
  ]) {
    const params = [];
    const notices = [];
    let refreshCalls = 0;
    const runtime = {
      version: '0.1.6-alpha.14',
      getSettings: () => ({ clientId: 'test-client-id' }),
      getState: () => ({ connected: false, accountStatus: null, rateLimitStatus: null }),
      async refreshAccountStatus() { refreshCalls += 1; return null; }
    };
    const Lampa = {
      Storage: { get: (key, fallback) => key === 'language' ? language : fallback },
      Noty: { show: (message) => notices.push(message) },
      SettingsApi: {
        removeComponent() {},
        addComponent() {},
        addParam(value) { params.push(value); }
      }
    };
    const ui = createSettingsUI({
      Lampa,
      root: {},
      storage: fakeStorage({}),
      getRuntime: () => runtime
    });

    ui.start();
    const refreshButton = params.find((entry) => entry.param.name === 'lampa_sync_refresh_account');
    assert.ok(refreshButton, `refresh account action should exist for ${language}`);
    await refreshButton.onChange();

    assert.equal(refreshCalls, 0);
    assert.deepEqual(notices, [expected]);
  }
});

test('Refreshing Simkl account status reports success and failure in both locales', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');

  for (const { language, success, failure } of [
    {
      language: 'en',
      success: 'Simkl account status updated.',
      failure: 'Could not refresh Simkl account: Simkl API unavailable'
    },
    {
      language: 'ru',
      success: 'Статус аккаунта Simkl обновлён.',
      failure: 'Не удалось обновить аккаунт Simkl: Simkl API unavailable'
    }
  ]) {
    for (const outcome of ['success', 'failure']) {
      const params = [];
      const notices = [];
      let refreshCalls = 0;
      const runtime = {
        version: '0.1.6-alpha.14',
        getSettings: () => ({ clientId: 'test-client-id' }),
        getState: () => ({ connected: true, accountStatus: null, rateLimitStatus: null }),
        async refreshAccountStatus() {
          refreshCalls += 1;
          if (outcome === 'failure') throw new Error('Simkl API unavailable');
          return { plan: 'free', account_id: 123 };
        }
      };
      const Lampa = {
        Storage: { get: (key, fallback) => key === 'language' ? language : fallback },
        Noty: { show: (message) => notices.push(message) },
        SettingsApi: {
          removeComponent() {},
          addComponent() {},
          addParam(value) { params.push(value); }
        }
      };
      const ui = createSettingsUI({
        Lampa,
        root: {},
        storage: fakeStorage({}),
        getRuntime: () => runtime
      });

      ui.start();
      const refreshButton = params.find((entry) => entry.param.name === 'lampa_sync_refresh_account');
      assert.ok(refreshButton, `refresh account action should exist for ${language}`);
      await refreshButton.onChange();

      assert.equal(refreshCalls, 1);
      assert.deepEqual(notices, [outcome === 'success' ? success : failure]);
    }
  }
});

test('Device authorization restores the active controller and a stale Back callback cannot cancel a newer attempt', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');
  const params = [];
  const controllerToggles = [];
  const modals = [];
  let modalCloses = 0;
  let requestCount = 0;
  let pollCount = 0;
  let resolveSecondPoll;
  let cancelCalls = 0;
  const Lampa = {
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    Controller: {
      enabled: () => ({ name: 'settings' }),
      toggle: (name) => controllerToggles.push(name)
    },
    Modal: {
      open: (value) => { modals.push(value); },
      close: () => { modalCloses += 1; }
    },
    SettingsApi: {
      removeComponent() {},
      addComponent() {},
      addParam(value) { params.push(value); }
    }
  };
  const runtime = {
    version: '0.1.0-alpha.11',
    getSettings: () => ({ clientId: 'client-id' }),
    getState: () => ({ connected: true, accountStatus: null }),
    requestDeviceCode: async () => ({ device_code: `device-${++requestCount}`, user_code: 'ABCD' }),
    pollDeviceAuthorization: () => {
      pollCount += 1;
      if (pollCount === 1) return Promise.resolve();
      return new Promise((resolve) => { resolveSecondPoll = resolve; });
    },
    refreshAccountStatus: async () => {},
    retryWatchlistSync: async () => {},
    cancelDeviceAuthorization() { cancelCalls += 1; },
    disconnect() { throw new Error('Back must not disconnect'); }
  };
  const makeElement = () => ({
    length: 1,
    append() { return this; },
    text() { return this; },
    find() { return { last: () => ({ text() { return this; } }) }; }
  });
  const ui = createSettingsUI({
    Lampa,
    root: { jQuery: () => makeElement(), console },
    storage: fakeStorage({}),
    getRuntime: () => runtime
  });
  ui.start();
  const connect = params.find((entry) => entry.param.name === 'lampa_sync_connect').onChange;

  await connect();
  assert.deepEqual(controllerToggles, ['settings']);
  assert.equal(modalCloses, 1);
  const staleBack = modals[0].onBack;

  const secondAttempt = connect();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(modals.length, 2);
  staleBack();
  assert.equal(cancelCalls, 0, 'the previous modal callback must not cancel the new authorization attempt');
  assert.equal(modalCloses, 1, 'the previous modal callback must not close the new modal');
  assert.deepEqual(controllerToggles, ['settings']);

  modals[1].onBack();
  resolveSecondPoll();
  await secondAttempt;
  assert.equal(cancelCalls, 1);
  assert.equal(modalCloses, 2);
  assert.deepEqual(controllerToggles, ['settings', 'settings']);
});

test('Back from device authorization restores the active controller without disconnecting or changing auth state', async () => {
  const { createSettingsUI } = await import('../src/ui/settings-ui.js');
  const params = [];
  const controllerToggles = [];
  let modal = null;
  let resolvePoll;
  let cancelCalls = 0;
  const Lampa = {
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    Controller: {
      enabled: () => ({ name: 'account-settings' }),
      toggle: (name) => controllerToggles.push(name)
    },
    Modal: { open: (value) => { modal = value; }, close() {} },
    SettingsApi: {
      removeComponent() {},
      addComponent() {},
      addParam(value) { params.push(value); }
    }
  };
  const runtime = {
    version: '0.1.0-alpha.10',
    getSettings: () => ({ clientId: 'client-id' }),
    getState: () => ({ connected: true, accountStatus: { account_id: 7 } }),
    requestDeviceCode: async () => ({ device_code: 'device-code', user_code: 'ABCD' }),
    pollDeviceAuthorization: () => new Promise((resolve) => { resolvePoll = resolve; }),
    cancelDeviceAuthorization() { cancelCalls += 1; },
    disconnect() { throw new Error('Back must not disconnect'); }
  };
  const makeElement = () => ({
    length: 1,
    append() { return this; },
    text() { return this; },
    find() { return { last: () => ({ text() { return this; } }) }; }
  });
  const ui = createSettingsUI({
    Lampa,
    root: { jQuery: () => makeElement(), console },
    storage: fakeStorage({}),
    getRuntime: () => runtime
  });
  ui.start();
  const connectPromise = params.find((entry) => entry.param.name === 'lampa_sync_connect').onChange();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(modal);

  modal.onBack();
  resolvePoll();
  await connectPromise;
  assert.deepEqual(controllerToggles, ['account-settings']);
  assert.equal(cancelCalls, 1);
  assert.equal(runtime.getState().connected, true);
  assert.equal(runtime.getState().accountStatus.account_id, 7);
});

test('Simkl account service owns account endpoint parsing and preserves the service contract', async () => {
  const { createSimklAccountService } = await import('../src/providers/simkl/account.js');
  const calls = [];
  let status = null;
  const auth = {
    isConnected: () => true,
    setAccountStatus: (value) => { status = value; return value; },
    getAccountStatus: () => status,
    getAccountId: () => status?.account_id ? String(status.account_id) : ''
  };
  const service = createSimklAccountService({
    auth,
    provider: { request: async (...args) => { calls.push(args); return { account: { id: 123, type: 'VIP' } }; } },
    now: () => Date.parse('2026-12-25T10:15:00.000Z')
  });

  assert.deepEqual(await service.refresh(), {
    account_id: 123,
    plan: 'vip',
    checked_at: '2026-12-25T10:15:00.000Z'
  });
  assert.deepEqual(calls[0].slice(0, 2), ['GET', '/users/settings']);
  assert.equal(service.getStatus().plan, 'vip');

  const invalid = createSimklAccountService({
    auth,
    provider: { request: async () => ({ account: { id: 123, type: 'enterprise' } }) }
  });
  await assert.rejects(invalid.refresh, /invalid account settings response/);
});
test('Simkl library refreshes activities on Later entry without discarding cached collections', async () => {
  const { createSimklLibraryRepository } = await import('../src/providers/simkl/library-repository.js');
  const native = fakeStorage({
    lampa_sync_watchlist_cache_v1: {
      account_id: '101',
      movies: [],
      shows: [],
      anime: [],
      activity_all: 'old-all',
      activity_movies: { all: 'old-all', plantowatch: 'old-plan' },
      activity_tv_shows: { all: 'old-shows' },
      activity_anime: { all: 'old-anime' }
    }
  });
  const calls = [];
  let activitiesRead = 0;
  const beethoven = {
    status: 'plantowatch',
    movie: { title: 'Beethoven', year: 1991, ids: { simkl: 500, tmdb: 100 } }
  };
  const provider = {
    getAccountId: () => '101',
    async request(method, path, body, options) {
      calls.push({ method, path, options });
      if (path === '/sync/activities') {
        activitiesRead += 1;
        if (activitiesRead === 1) {
          return {
            all: 'old-all',
            movies: { all: 'old-all', plantowatch: 'old-plan' },
            tv_shows: { all: 'old-shows' },
            anime: { all: 'old-anime' }
          };
        }
        return {
          all: 'new-all',
          movies: { all: 'new-all', plantowatch: 'new-plan' },
          tv_shows: { all: 'old-shows' },
          anime: { all: 'old-anime' }
        };
      }
      if (path === '/sync/all-items?date_from=old-all') {
        return { movies: [beethoven], shows: [], anime: [] };
      }
      throw new Error('Unexpected request: ' + path);
    },
    async getAllItems() { throw new Error('A delta refresh must not request full collections'); },
    invalidateCache() {}
  };
  const repository = createSimklLibraryRepository({
    provider,
    storage: createStorageAdapter(native),
    now: () => 1000
  });

  await repository.getCollections(['shows', 'movies', 'anime']);
  const refreshed = await repository.getCollections(['shows', 'movies', 'anime'], { refreshActivities: true });

  assert.equal(activitiesRead, 2, 'fresh activities must bypass the in-memory TTL cache');
  assert.equal(calls[1].options.cacheTtlMs, 0);
  assert.equal(calls.some((call) => call.path === '/sync/all-items?date_from=old-all'), true);
  assert.equal(refreshed.movies.some((entry) => entry.movie?.ids?.simkl === 500), true);
  assert.equal(native.data.get('lampa_sync_watchlist_cache_v1').movies.length, 1);
});

test.skip('Opening Lampa Later triggers a fresh reconciliation and refreshes the visible list after import', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const card = { id: 100, media_type: 'movie', title: 'Beethoven', year: 1991, ids: { tmdb: 100 } };
  const entry = { status: 'plantowatch', movie: { title: 'Beethoven', year: 1991, ids: { simkl: 500, tmdb: 100 } } };
  let activityListener = null;
  let listRefreshes = 0;
  let optionsSeen = null;
  const imported = [];
  let auxiliaryPolls = 0;
  const saved = { account_id: '101', links: {}, initial_sync_completed_at: '' };
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      async getCollections(collections, options) {
        optionsSeen = { collections, ...options };
        return { movies: [entry], shows: [], anime: [] };
      }
    },
    watchlist: {
      getLocalState: () => structuredClone(saved),
      saveLocalState() {},
        importFromProvider: async (item, collection, resolve) => {
        imported.push({ item, collection, card: await resolve() });
        return { state: 'imported', card };
      }
    },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => card },
    auxiliaryPoll: async () => { auxiliaryPolls += 1; },
    activity: {
      onChange(listener) { activityListener = listener; return () => { activityListener = null; }; },
      refreshWatchLater() { listRefreshes += 1; return true; }
    },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer: () => 1,
    clearTimer() {},
    setRepeater: () => 2,
    clearRepeater() {}
  });
  feature.start();

  const result = await activityListener({ watchLaterActive: true });

  assert.equal(result.state, 'complete');
  assert.equal(auxiliaryPolls, 1);
  assert.equal(optionsSeen.refreshActivities, true);
  assert.equal(optionsSeen.forceFull, false);
  assert.deepEqual(optionsSeen.collections, ['shows', 'movies', 'anime']);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].collection, 'movies');
  assert.equal(imported[0].card, card);
  assert.equal(listRefreshes, 1);
  feature.stop();
  assert.equal(activityListener, null);
});

test('Watchlist polling isolates auxiliary Like failures and still completes its own reconciliation', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  let libraryCalls = 0;
  let saved = { account_id: '101', links: {} };
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      async getCollections() { libraryCalls += 1; return { movies: [], shows: [], anime: [] }; }
    },
    watchlist: {
      getLocalState: () => structuredClone(saved),
      saveLocalState: (value) => { saved = structuredClone(value); },
      importFromProvider: async () => ({ state: 'already-present' })
    },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    auxiliaryPoll: async () => { throw new Error('Like endpoint failed'); },
    playback,
    storage: createStorageAdapter(fakeStorage({}))
  });

  feature.start();
  const report = await feature.poll();
  assert.equal(report.state, 'complete');
  assert.equal(libraryCalls, 1);
  feature.stop();
});

test.skip('Transient auxiliary Like failures use the shared bounded retry and rerun Likes', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const timers = new Map();
  let timerId = 0;
  let auxiliaryCalls = 0;
  const saved = { account_id: '101', links: {}, last_remote_sync_at: '' };
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      async getCollections() { return { movies: [], shows: [], anime: [] }; }
    },
    watchlist: {
      getLocalState: () => structuredClone(saved),
      saveLocalState(value) { Object.assign(saved, value); },
      importFromProvider: async () => ({ state: 'already-present' })
    },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    auxiliaryPoll: async () => {
      auxiliaryCalls += 1;
      if (auxiliaryCalls === 1) {
        const error = new Error('temporary Likes network failure');
        error.status = 503;
        return { state: 'failed', error };
      }
      return { state: 'complete' };
    },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer(fn, delay) { const id = ++timerId; timers.set(id, { fn, delay }); return id; },
    clearTimer(id) { timers.delete(id); }
  });

  feature.start();
  const first = await feature.poll();
  assert.equal(first.state, 'complete');
  assert.equal(auxiliaryCalls, 1);
  assert.equal(feature.getState().pendingPoll, true);
  const retry = [...timers.entries()].find(([, timer]) => timer.delay === 15_000);
  assert.ok(retry, 'a transient auxiliary failure must schedule the first bounded retry');

  timers.delete(retry[0]);
  await retry[1].fn();
  assert.equal(auxiliaryCalls, 2, 'the shared retry must invoke the auxiliary poll again');
  assert.equal(feature.getState().pendingPoll, false);
  assert.notEqual(saved.last_remote_sync_at, '', 'Watch Later reconciliation must still checkpoint');
  feature.stop();
});

test.skip('Rate-limited auxiliary Like failures do not schedule a short retry', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const timers = new Map();
  let timerId = 0;
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      async getCollections() { return { movies: [], shows: [], anime: [] }; }
    },
    watchlist: {
      getLocalState: () => ({ account_id: '101', links: {} }),
      saveLocalState() {},
      importFromProvider: async () => ({ state: 'already-present' })
    },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    auxiliaryPoll: async () => {
      const error = new Error('Simkl quota reached');
      error.status = 429;
      error.apiCode = 'user_limit_exceeded';
      return { state: 'failed', error };
    },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer(fn, delay) { const id = ++timerId; timers.set(id, { fn, delay }); return id; },
    clearTimer(id) { timers.delete(id); }
  });

  feature.start();
  const result = await feature.poll();
  assert.equal(result.state, 'complete');
  assert.equal(feature.getState().pendingPoll, false);
  assert.equal([...timers.values()].some((timer) => timer.delay === 15_000), false);
  feature.stop();
});

test.skip('Later stays synchronized with a low-frequency refresh while its screen remains open', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const timers = new Map();
  let timerId = 0;
  let activityListener = null;
  let collectionReads = 0;
  const saved = { account_id: '101', links: {}, initial_sync_completed_at: '' };
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      async getCollections() { collectionReads += 1; return { movies: [], shows: [], anime: [] }; }
    },
    watchlist: {
      getLocalState: () => structuredClone(saved),
      saveLocalState() {},
      async importFromProvider() { return { state: 'already-present' }; }
    },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    activity: {
      onChange(listener) { activityListener = listener; return () => { activityListener = null; }; }
    },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    focusIntervalMs: 60_000,
    setTimer(fn, delay) { const id = ++timerId; timers.set(id, { fn, delay }); return id; },
    clearTimer(id) { timers.delete(id); }
  });
  feature.start();

  await activityListener({ watchLaterActive: true });
  assert.equal(collectionReads, 1);
  assert.equal(feature.getState().laterViewActive, true);
  let refresh = [...timers.entries()].find(([, timer]) => timer.delay === 60_000);
  assert.ok(refresh, 'an active Later screen should schedule a throttled refresh');
  timers.delete(refresh[0]);
  await refresh[1].fn();
  assert.equal(collectionReads, 2);
  assert.ok([...timers.values()].some((timer) => timer.delay === 60_000), 'refresh should reschedule while Later remains active');

  await activityListener({ watchLaterActive: false });
  assert.equal(feature.getState().laterViewActive, false);
  assert.equal([...timers.values()].some((timer) => timer.delay === 60_000), false, 'leaving Later must stop the active-view refresh timer');
  feature.stop();
});

test.skip('Later reconciliation retries a transient Beethoven resolver failure with bounded backoff', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const timers = new Map();
  let timerId = 0;
  let activityListener = null;
  let resolveCalls = 0;
  let importCalls = 0;
  const card = { id: 100, media_type: 'movie', title: 'Beethoven', year: 1991, ids: { tmdb: 100 } };
  const entry = { status: 'plantowatch', movie: { title: 'Beethoven', year: 1991, ids: { simkl: 500, tmdb: 100 } } };
  const saved = { account_id: '101', links: {}, initial_sync_completed_at: '' };
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      async getCollections() { return { movies: [entry], shows: [], anime: [] }; }
    },
    watchlist: {
      getLocalState: () => structuredClone(saved),
      saveLocalState() {},
      async importFromProvider(_item, _collection, resolve) {
        importCalls += 1;
        const resolved = await resolve();
        return { state: 'imported', card: resolved };
      }
    },
    favorites: { get: () => [] },
    mediaResolver: {
      async resolve() {
        resolveCalls += 1;
        if (resolveCalls === 1) throw new Error('TMDB temporarily unavailable');
        return card;
      }
    },
    activity: {
      onChange(listener) { activityListener = listener; return () => { activityListener = null; }; },
      refreshWatchLater() {}
    },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer(fn, delay) { const id = ++timerId; timers.set(id, { fn, delay }); return id; },
    clearTimer(id) { timers.delete(id); }
  });
  feature.start();

  const first = await activityListener({ watchLaterActive: true });
  assert.equal(first.state, 'complete');
  assert.equal(first.failures.length, 1);
  assert.equal(feature.getState().pendingPoll, true);
  const retry = [...timers.entries()].find(([, timer]) => timer.delay === 15_000);
  assert.ok(retry, 'a transient resolver failure must schedule the first bounded retry');
  timers.delete(retry[0]);
  retry[1].fn();
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(resolveCalls, 2);
  assert.equal(importCalls, 2);
  assert.equal(feature.getState().pendingPoll, false);
  feature.stop();
});

test('Confirmed Simkl scrobble stop notifies Later sync after API success', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const playback = createFakePlayback();
  const clock = createFakeClock();
  const storage = createStorageAdapter(fakeStorage({
    lampa_sync_scrobble_enabled: true,
    lampa_sync_scrobble_completion_percent: 80,
    lampa_sync_auto_add_show_watching: false
  }));
  const cardContext = createCardContextAdapter();
  const card = { id: 100, source: 'tmdb', media_type: 'movie', title: 'The Accountant', year: 2016, ids: { tmdb: 100 } };
  cardContext.remember(card, { catalog: 'movies', source: 'tmdb' });
  const calls = [];
  const reconciliations = [];
  const feature = createScrobblingFeature({
    provider: {
      async request(method, path, body, options) {
        options?.onDispatch?.();
        calls.push({ method, path, body });
        return { action: path.includes('/stop') ? 'completed' : 'start' };
      }
    },
    storage,
    playback,
    cardContext,
    onScrobbleStop: (details) => { reconciliations.push(details); },
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer
  });
  feature.start();

  playback.emit({ type: 'player:start', playdata: { card }, activity: { movie: card } });
  playback.emit({ type: 'video:play', details: { currentTime: 0, videoDuration: 100, readyState: 3 } });
  await clock.advance(3000);
  playback.emit({ type: 'video:ended', details: { currentTime: 100, videoDuration: 100, readyState: 4, ended: true } });
  await clock.advance(21_000);

  assert.equal(calls.some((call) => call.path.startsWith('/scrobble/stop')), true);
  assert.equal(reconciliations.length, 1);
  assert.equal(reconciliations[0].progress, 100);
  feature.stop();
});


test.skip('Later entry refresh is retained when playback is active and runs after player close', async () => {
  const { createWatchlistSyncFeature } = await import('../src/features/watchlist/watchlist-sync.js');
  const playback = createFakePlayback();
  const timers = new Map();
  let timerId = 0;
  let activityListener = null;
  const libraryCalls = [];
  const feature = createWatchlistSyncFeature({
    library: {
      getAccountId: () => '101',
      async getCollections(collections, options) {
        libraryCalls.push({ collections, options });
        return { movies: [], shows: [], anime: [] };
      }
    },
    watchlist: {
      getLocalState: () => ({ account_id: '101', links: {} }),
      saveLocalState() {},
        importFromProvider: async () => ({ state: 'already-present' })
    },
    favorites: { get: () => [] },
    mediaResolver: { resolve: async () => null },
    activity: {
      onChange(listener) { activityListener = listener; return () => { activityListener = null; }; },
      refreshWatchLater() { return true; }
    },
    playback,
    storage: createStorageAdapter(fakeStorage({})),
    setTimer(fn, delay) {
      const id = ++timerId;
      timers.set(id, { fn, delay });
      return id;
    },
    clearTimer(id) { timers.delete(id); }
  });
  feature.start();
  playback.emit({ type: 'player:start' });

  const deferred = await activityListener({ watchLaterActive: true });
  assert.equal(deferred.state, 'deferred-playback');
  assert.equal(libraryCalls.length, 0);
  assert.equal(feature.getState().queuedPoll.refreshActivities, true);

  playback.emit({ type: 'player:close' });
  const resume = [...timers.entries()].find(([, timer]) => timer.delay === 1000);
  assert.ok(resume, 'player close must schedule a deferred reconciliation');
  timers.delete(resume[0]);
  await resume[1].fn();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(libraryCalls.length, 1);
  assert.equal(libraryCalls[0].options.refreshActivities, true);
  feature.stop();
});


test('Watchlist infers Movies collection from plural media_type when no Simkl entry exists', async () => {
  const { createWatchlistService } = await import('../src/features/watchlist/watchlist-service.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const card = { id: 101, source: 'tmdb', media_type: 'movies', title: 'Untracked feature', year: 2024, ids: { tmdb: 101 } };
  const service = createWatchlistService({
    provider: { getAccountId: () => '101', request: async () => ({}) },
    library: {
      getAccountId: () => '101',
      getCollections: async () => ({ movies: [], shows: [], anime: [] }),
      getCachedCollections: () => ({ movies: [], shows: [], anime: [] }),
      invalidate() {}
    },
    storage: createStorageAdapter(fakeStorage({})),
    favorites: { get: () => [], add() {}, remove() {}, on: () => () => {} },
    cardContext: createCardContextAdapter(),
    statusService: { assertAllowed: () => true }
  });

  const result = await service.getStatus(card);
  assert.equal(result.state, 'not-found');
  assert.equal(result.collection, 'movies');
});


test('a movie without a Simkl entry opens the available status menu instead of an empty Select', async () => {
  const { createWatchlistUI } = await import('../src/ui/watchlist-ui.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');

  // TMDB's Full detail payload has source/id/date fields but does not add
  // media_type. Lampa supplies the movie-vs-TV discriminator on event.object.
  const card = {
    id: 701,
    source: 'tmdb',
    title: 'Untracked movie',
    year: 2024,
    release_date: '2024-01-01',
    ids: { tmdb: 701 }
  };
  let fullListener = null;
  let menu = null;
  let button = null;
  const calls = [];

  function makeButton() {
    const handlers = {};
    return {
      length: 1,
      attributes: {},
      icon: '',
      textValue: '',
      attr(name, value) { this.attributes[name] = value; return this; },
      find(selector) {
        if (selector === 'svg') return { html: (value) => { this.icon = value; return this; } };
        if (selector === 'span') return { text: (value) => { this.textValue = value; return this; } };
        return { length: 0 };
      },
      on(name, handler) { handlers[name] = handler; return this; },
      trigger(name) { return handlers[name]?.(); }
    };
  }

  const actions = {
    length: 1,
    find(selector) {
      if (selector === '.lampa-sync-watchlist-button') return button || { length: 0 };
      if (selector === '.button--book') return { last: () => ({ length: 0 }) };
      return { length: 0 };
    },
    append(value) { button = value; return this; }
  };
  const body = { find: () => actions };
  const Lampa = {
    Listener: {
      follow(name, listener) { assert.equal(name, 'full'); fullListener = listener; },
      remove() { fullListener = null; }
    },
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    Select: { show(value) { menu = value; } },
    Notice: { show(message) { calls.push(['notice', message]); } },
    Favorite: {}
  };
  const provider = {
    getAccountId: () => '101',
    capabilities: { statuses: { movies: ['plantowatch', 'completed', 'dropped'] } }
  };
  const watchlist = {
    async getStatus() {
      return {
        state: 'not-found',
        collection: null,
        status: null,
        normalized: { catalog: 'unknown', mediaFormat: 'unknown' },
        context: { state: 'unknown', catalog: 'unknown' }
      };
    },
    async setStatus(_card, status) {
      calls.push(['setStatus', status]);
      return { status, local: { changed: false } };
    },
    onStatusChange() { return () => {}; }
  };
  const root = {
    jQuery(value) {
      if (value === '.full-start-new__buttons .lampa-sync-watchlist-button') return button || { length: 0 };
      if (typeof value === 'string' && value.includes('lampa-sync-watchlist-button')) return makeButton();
      return { text() { return this; } };
    },
    console
  };
  const ui = createWatchlistUI({
    Lampa, root, watchlist, provider,
    favorites: { get: () => [] },
    cardContext: createCardContextAdapter(),
    createRemovalInterceptor: () => ({ start: () => true, stop() {} })
  });

  ui.start();
  fullListener({ type: 'start', data: { movie: card }, object: { component: 'full', method: 'movie' } });
  fullListener({ type: 'complite', data: { movie: card }, object: { component: 'full', method: 'movie' }, body });
  await new Promise((resolve) => setImmediate(resolve));
  await button.trigger('hover:enter');

  assert.ok(menu, 'status menu must be opened');
  assert.deepEqual(menu.items.map((item) => item.title), ['Plan to Watch', 'Completed', 'Dropped']);
  await menu.items[0].onSelect();
  assert.deepEqual(calls.filter(([kind]) => kind === 'setStatus'), [['setStatus', 'plantowatch']]);

  ui.stop();
});

test('buffers a completed status received while the detail card is inactive', async () => {
  const { createWatchlistUI } = await import('../src/ui/watchlist-ui.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const movie = { id: 801, source: 'tmdb', title: 'Finished movie', year: 2024, release_date: '2024-01-01', ids: { tmdb: 801 } };
  const laterCard = { id: 801, title: 'Finished movie', year: 2024, media_type: 'movie', ids: { simkl: 8801, tmdb: 801 } };
  const cardContext = createCardContextAdapter();
  cardContext.remember(laterCard, { catalog: 'movies', mediaFormat: 'movie' });
  const unrelated = { id: 802, source: 'tmdb', title: 'Other movie', year: 2024, release_date: '2024-01-01', ids: { tmdb: 802 } };
  let fullListener = null;
  let statusListener = null;
  let currentButton = null;
  let staleReadResolve;
  const staleRead = new Promise((resolve) => { staleReadResolve = resolve; });

  function makeButton() {
    const handlers = {};
    return {
      length: 1,
      attributes: {},
      icon: '',
      textValue: '',
      attr(name, value) { this.attributes[name] = value; return this; },
      find(selector) {
        if (selector === 'svg') return { html: (value) => { this.icon = value; return this; } };
        if (selector === 'span') return { text: (value) => { this.textValue = value; return this; } };
        return { length: 0 };
      },
      on(name, handler) { handlers[name] = handler; return this; },
      trigger(name) { return handlers[name]?.(); }
    };
  }

  function makeBody() {
    currentButton = null;
    const actions = {
      length: 1,
      find(selector) {
        if (selector === '.lampa-sync-watchlist-button') return currentButton || { length: 0 };
        if (selector === '.button--book') return { last: () => ({ length: 0 }) };
        return { length: 0 };
      },
      append(value) { currentButton = value; return this; }
    };
    return { find: () => actions };
  }

  const Lampa = {
    Listener: {
      follow(name, listener) { assert.equal(name, 'full'); fullListener = listener; },
      remove() { fullListener = null; }
    },
    Storage: { get: (key, fallback) => key === 'language' ? 'en' : fallback },
    Favorite: {}
  };
  const watchlist = {
    getStatus(card) {
      if (card === movie) return staleRead;
      return Promise.resolve({ state: 'not-found', status: null, collection: 'movies' });
    },
    onStatusChange(listener) { statusListener = listener; return () => { statusListener = null; }; }
  };
  const root = {
    jQuery(value) {
      if (value === '.full-start-new__buttons .lampa-sync-watchlist-button') return currentButton || { length: 0 };
      if (typeof value === 'string' && value.includes('lampa-sync-watchlist-button')) return makeButton();
      return { text() { return this; } };
    },
    console
  };
  const ui = createWatchlistUI({
    Lampa, root, watchlist,
    provider: { getAccountId: () => '101', capabilities: { statuses: { movies: ['plantowatch', 'completed'] } } },
    favorites: { get: () => [] },
    cardContext,
    createRemovalInterceptor: () => ({ start: () => true, stop() {} })
  });

  ui.start();
  const start = (card) => fullListener({ type: 'start', data: { movie: card }, object: { component: 'full', method: 'movie' } });
  const complete = (card) => fullListener({ type: 'complite', data: { movie: card }, object: { component: 'full', method: 'movie' }, body: makeBody() });

  start(movie);
  statusListener({ card: laterCard, status: 'completed', collection: 'movies' });
  start(unrelated);
  complete(unrelated);
  await new Promise((resolve) => setImmediate(resolve));
  assert.notEqual(currentButton.attributes['data-lampa-sync-status'], 'completed', 'unrelated card must not consume the pending movie update');

  start(movie);
  complete(movie);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(currentButton.attributes['data-lampa-sync-status'], 'completed', 'pending notification should render on reopen');

  staleReadResolve({ state: 'resolved', status: 'plantowatch', collection: 'movies' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(currentButton.attributes['data-lampa-sync-status'], 'completed', 'stale initial read must not regress the notified status');
  ui.stop();
});

test('Online Mod playback label drives the Simkl episode coordinates without becoming its title', async () => {
  const { createScrobblingFeature } = await import('../src/features/scrobbling/scrobbling.js');
  const { createCardContextAdapter } = await import('../src/lampa/card-context.js');
  const playback = createFakePlayback();
  const clock = createFakeClock();
  const storage = createStorageAdapter(fakeStorage({
    lampa_sync_scrobble_enabled: true,
    lampa_sync_auto_add_show_watching: false
  }));
  const cardContext = createCardContextAdapter();
  const card = {
    id: 30983,
    source: 'tmdb',
    media_type: 'tv',
    title: 'Detective Conan',
    first_air_date: '1996-01-08',
    ids: { tmdb: 30983 }
  };
  cardContext.remember(card, { catalog: 'anime', source: 'tmdb' });
  const calls = [];
  const feature = createScrobblingFeature({
    provider: {
      isConnected: () => true,
      request: async (method, path, body, options) => {
        options?.onDispatch?.();
        calls.push({ method, path, body });
        return { action: 'scrobble_started' };
      }
    },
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
    playdata: { title: 'S0 / Series 1' },
    activity: {
      movie: card,
      fields: { component: 'online_mod', type: 'Scripted' }
    }
  });
  playback.emit({
    type: 'video:play',
    details: { currentTime: 0, videoDuration: 1200, readyState: 3 }
  });
  await clock.advance(3000);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].path, '/scrobble/start?min_progress=80');
  assert.deepEqual(calls[0].body.show.ids, { tmdb: 30983 });
  assert.deepEqual(calls[0].body.episode, { season: 1, number: 1 });
  feature.stop();
});
