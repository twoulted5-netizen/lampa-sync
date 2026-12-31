/*
 * @name Lampa Sync
 * @description Lampa playback scrobbling and optional new-show Watching for Simkl AUTH V2.
 * @version 0.1.4
 */
(() => {
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });

  // src/runtime/logger.js
  var LEVELS = ["debug", "info", "warn", "error"];
  function createLogger({ sink = null, debug = false } = {}) {
    function write(level, event, details = {}) {
      if (!LEVELS.includes(level)) return;
      if (level === "debug" && !debug) return;
      const entry = { at: (/* @__PURE__ */ new Date()).toISOString(), level, event: String(event || "event"), details };
      if (typeof sink === "function") {
        sink(entry);
        return;
      }
      const method = level === "debug" ? "log" : level;
      if (typeof console !== "undefined" && typeof console[method] === "function") {
        console[method]("[Lampa Sync]", entry);
      }
    }
    return Object.freeze({
      debug: (event, details) => write("debug", event, details),
      info: (event, details) => write("info", event, details),
      warn: (event, details) => write("warn", event, details),
      error: (event, details) => write("error", event, details)
    });
  }

  // src/runtime/storage.js
  var MISSING = Object.freeze({ __lampaSyncMissing: true });
  var isMissing = (value) => value === MISSING || value === null || typeof value === "undefined";
  function parseStoredValue(raw) {
    if (raw === null || typeof raw === "undefined") return MISSING;
    if (raw === "true") return true;
    if (raw === "false") return false;
    if (raw === "null") return null;
    if (/^-?\d+$/.test(raw)) return Number.parseInt(raw, 10);
    if (raw[0] === "{" || raw[0] === "[") {
      try {
        return JSON.parse(raw);
      } catch {
      }
    }
    return raw;
  }
  function createStorageAdapter(nativeStorage, browserStorage = null) {
    if (!nativeStorage || typeof nativeStorage.get !== "function" || typeof nativeStorage.set !== "function") {
      throw new TypeError("Lampa.Storage.get and Lampa.Storage.set are required");
    }
    function get(key, fallback = null) {
      if (browserStorage && typeof browserStorage.getItem === "function") {
        try {
          const raw = browserStorage.getItem(key);
          if (raw !== null) {
            const value2 = parseStoredValue(raw);
            return value2 === MISSING ? fallback : value2;
          }
        } catch {
        }
      }
      const value = nativeStorage.get(key, MISSING);
      return isMissing(value) ? fallback : value;
    }
    return {
      get,
      has(key) {
        return !isMissing(get(key, MISSING));
      },
      set(key, value) {
        nativeStorage.set(key, value);
        return value;
      },
      remove(key) {
        if (browserStorage && typeof browserStorage.removeItem === "function") {
          try {
            nativeStorage.set(key, null);
            browserStorage.removeItem(key);
            return browserStorage.getItem(key) === null;
          } catch {
            return false;
          }
        }
        if (typeof nativeStorage.removeKey === "function") {
          nativeStorage.removeKey(key);
          return true;
        }
        return false;
      }
    };
  }

  // package.json
  var package_default = {
    name: "lampa-sync",
    version: "0.1.4",
    private: true,
    description: "Lampa playback scrobbling and optional new-show Watching for Simkl AUTH V2",
    type: "module",
    scripts: {
      build: "node scripts/build.mjs",
      test: "node --test tests/*.test.js",
      check: "npm test && node scripts/check-import-boundaries.mjs && npm run build && node --check dist/Lampa-Sync.js && node scripts/check-bundle.mjs",
      "release:alpha": "node scripts/release-alpha.mjs"
    },
    devDependencies: {
      esbuild: "^0.28.2"
    }
  };

  // src/version.js
  var LAMPA_SYNC_VERSION = package_default.version;

  // src/infrastructure/http-transport.js
  function parseRetryAfter(response) {
    var _a, _b;
    const header = (_b = (_a = response.headers) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "retry-after");
    if (!header) return null;
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1e3;
    const at = Date.parse(header);
    return Number.isFinite(at) && at > Date.now() ? at - Date.now() : null;
  }
  function readRateLimitHeaders(response) {
    var _a, _b, _c, _d;
    const limitHeader = (_b = (_a = response.headers) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "x-ratelimit-limit");
    const remainingHeader = (_d = (_c = response.headers) == null ? void 0 : _c.get) == null ? void 0 : _d.call(_c, "x-ratelimit-remaining");
    if (limitHeader === null || typeof limitHeader === "undefined" || remainingHeader === null || typeof remainingHeader === "undefined") return null;
    const limit = Number(limitHeader);
    const remaining = Number(remainingHeader);
    if (!Number.isSafeInteger(limit) || limit <= 0 || !Number.isSafeInteger(remaining) || remaining < 0 || remaining > limit) return null;
    return { limit, remaining };
  }
  async function readResponse(response, onRateLimit = null) {
    var _a, _b;
    const rateLimit = readRateLimitHeaders(response);
    const text = await response.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { message: text.slice(0, 300) };
      }
    }
    if (rateLimit && typeof onRateLimit === "function") {
      const snapshot = { ...rateLimit, observedAt: Date.now() };
      if (!response.ok && data.error === "user_limit_exceeded") {
        snapshot.retryAfterMs = parseRetryAfter(response);
      }
      try {
        onRateLimit(snapshot);
      } catch {
      }
    }
    if (!response.ok) {
      const error = new Error(String(data.message || data.error_description || data.error || "HTTP " + response.status).slice(0, 300));
      error.status = response.status;
      error.apiCode = data.error || data.code || "";
      error.retryAfterMs = parseRetryAfter(response);
      const reset = (_b = (_a = response.headers) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "x-ratelimit-reset");
      if (reset && Number.isFinite(Number(reset))) error.resetAt = Number(reset) * 1e3;
      throw error;
    }
    return data;
  }
  function createHttpTransport({
    baseUrl = "https://api.simkl.com",
    fetchImpl = globalThis.fetch,
    timeoutMs = 15e3,
    onRateLimit = null
  } = {}) {
    if (typeof fetchImpl !== "function") throw new TypeError("Fetch API is required");
    async function send(url, options) {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const response = await fetchImpl(url, {
          ...options,
          signal: controller ? controller.signal : void 0
        });
        return await readResponse(response, onRateLimit);
      } finally {
        if (timeout !== null) clearTimeout(timeout);
      }
    }
    function apiRequest({ method, path, body = null, accessToken, clientId, appName = "lampa-sync", appVersion = LAMPA_SYNC_VERSION }) {
      if (!clientId) throw new Error("Simkl AUTH V2 Client ID is not configured");
      if (!accessToken) throw new Error("Simkl access token is unavailable");
      const url = new URL(String(path || ""), baseUrl.replace(/\/$/, "") + "/");
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("app-name", appName);
      url.searchParams.set("app-version", appVersion);
      const headers = { Authorization: "Bearer " + accessToken };
      const options = { method: String(method || "GET").toUpperCase(), headers };
      if (body !== null && typeof body !== "undefined") {
        headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(body);
      }
      return send(url.toString(), options);
    }
    function oauthPost(path, values) {
      const url = new URL(String(path || ""), baseUrl.replace(/\/$/, "") + "/");
      const body = Object.keys(values || {}).map(
        (key) => encodeURIComponent(key) + "=" + encodeURIComponent(String(values[key]))
      ).join("&");
      return send(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body
      });
    }
    return Object.freeze({ request: apiRequest, oauthPost });
  }

  // src/infrastructure/simkl-rate-limit.js
  var EASTERN_TIME_ZONE = "America/New_York";
  var easternDateTime = new Intl.DateTimeFormat("en-US-u-ca-gregory-nu-latn", {
    timeZone: EASTERN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  function partsAt(timestamp) {
    const parts = Object.fromEntries(easternDateTime.formatToParts(new Date(timestamp)).filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
    return {
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second
    };
  }
  function nextSimklQuotaResetAt(now = Date.now()) {
    const current = partsAt(now);
    const targetWallClock = Date.UTC(current.year, current.month - 1, current.day + 1);
    let candidate = targetWallClock;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const local = partsAt(candidate);
      const representedAsUtc = Date.UTC(
        local.year,
        local.month - 1,
        local.day,
        local.hour,
        local.minute,
        local.second
      );
      const correction = targetWallClock - representedAsUtc;
      candidate += correction;
      if (correction === 0) break;
    }
    return candidate;
  }

  // src/infrastructure/request-governor.js
  var ProviderQueueOverflowError = class extends Error {
    constructor(scope, limit) {
      super("Provider request queue is full");
      this.name = "ProviderQueueOverflowError";
      this.code = "PROVIDER_QUEUE_FULL";
      this.scope = scope;
      this.limit = limit;
    }
  };
  function isScrobbleLock(error) {
    const code = String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || "");
    return Number(error == null ? void 0 : error.status) === 400 && /rate.?limit/i.test(code + " " + String((error == null ? void 0 : error.message) || ""));
  }
  function isRateLimit(error) {
    return Number(error == null ? void 0 : error.status) === 429 || (error == null ? void 0 : error.apiCode) === "user_limit_exceeded" || (error == null ? void 0 : error.code) === "user_limit_exceeded" || isScrobbleLock(error);
  }
  function rateLimitDelay(error, defaultCooldownMs, scrobbleCooldownMs, now) {
    if (Number.isFinite(error == null ? void 0 : error.retryAfterMs) && error.retryAfterMs > 0) return error.retryAfterMs;
    if (Number.isFinite(error == null ? void 0 : error.resetAt) && error.resetAt > now) return error.resetAt - now;
    if (isScrobbleLock(error)) return scrobbleCooldownMs;
    return defaultCooldownMs;
  }
  function isTransient(error) {
    const status = Number((error == null ? void 0 : error.status) || 0);
    return status === 0 || status >= 500;
  }
  function createRequestGovernor({
    now = () => Date.now(),
    setTimer = setTimeout,
    clearTimer = clearTimeout,
    defaultCooldownMs = 6e4,
    scrobbleCooldownMs = 2e4,
    maxConcurrent = 1,
    maxQueued = 100,
    getIntervalMs = 100,
    postIntervalMs = 1e3,
    otherIntervalMs = 1e3
  } = {}) {
    if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) throw new TypeError("maxConcurrent must be >= 1");
    if (!Number.isInteger(maxQueued) || maxQueued < 0) throw new TypeError("maxQueued must be >= 0");
    const cooldowns = /* @__PURE__ */ new Map();
    const inflight = /* @__PURE__ */ new Map();
    const cache = /* @__PURE__ */ new Map();
    const queues = /* @__PURE__ */ new Map();
    function scopeKey(providerId, accountId) {
      return String(providerId) + ":" + String(accountId || "anonymous");
    }
    function intervalFor(method) {
      if (method === "GET") return Math.max(0, getIntervalMs);
      if (method === "POST") return Math.max(0, postIntervalMs);
      return Math.max(0, otherIntervalMs);
    }
    function scheduleDrain(scope, delay) {
      const scheduler = queues.get(scope);
      if (!scheduler || scheduler.timer !== null) return;
      scheduler.timer = setTimer(() => {
        scheduler.timer = null;
        drain(scope);
      }, Math.max(0, delay));
    }
    function drain(scope) {
      var _a;
      const scheduler = queues.get(scope);
      if (!scheduler || scheduler.active >= maxConcurrent || !scheduler.queue.length) return;
      const retryAt = cooldowns.get(scope) || 0;
      if (retryAt > now()) {
        scheduleDrain(scope, retryAt - now());
        return;
      }
      if (retryAt) cooldowns.delete(scope);
      const job = scheduler.queue[0];
      const interval = intervalFor(job.method);
      const lastDispatchAt = (_a = scheduler.lastDispatchAt[job.method]) != null ? _a : -Infinity;
      const nextDispatchAt = lastDispatchAt + interval;
      if (nextDispatchAt > now()) {
        scheduleDrain(scope, nextDispatchAt - now());
        return;
      }
      scheduler.queue.shift();
      scheduler.active += 1;
      scheduler.lastDispatchAt[job.method] = now();
      Promise.resolve().then(job.run).then(job.resolve, job.reject).finally(() => {
        scheduler.active -= 1;
        drain(scope);
      });
    }
    function enqueue(scope, method, run) {
      const scheduler = queues.get(scope) || {
        active: 0,
        queue: [],
        timer: null,
        lastDispatchAt: {}
      };
      queues.set(scope, scheduler);
      if (scheduler.queue.length >= maxQueued) {
        return Promise.reject(new ProviderQueueOverflowError(scope, maxQueued));
      }
      const promise = new Promise((resolve, reject) => {
        scheduler.queue.push({ method, run, resolve, reject });
      });
      drain(scope);
      return promise;
    }
    function execute({
      providerId,
      accountId,
      operation,
      method = String(operation || "").trim().split(/\s+/, 1)[0].toUpperCase(),
      run,
      cacheKey = null,
      cacheTtlMs = 0,
      deduplicate = true,
      retryReadOnce = false
    }) {
      if (!providerId || typeof run !== "function") throw new TypeError("providerId and run() are required");
      const scope = scopeKey(providerId, accountId);
      const normalizedMethod = String(method || "GET").toUpperCase();
      const timestamp = now();
      const requestKey = cacheKey ? scope + ":cache:" + cacheKey : null;
      if (requestKey && cacheTtlMs > 0) {
        const cached = cache.get(requestKey);
        if (cached && cached.expiresAt > timestamp) return Promise.resolve(cached.value);
      }
      if (requestKey && deduplicate && inflight.has(requestKey)) return inflight.get(requestKey);
      const runWithPolicy = async () => {
        let attempt = 0;
        while (true) {
          try {
            const value = await run();
            if (requestKey && cacheTtlMs > 0) cache.set(requestKey, { value, expiresAt: now() + cacheTtlMs });
            return value;
          } catch (error) {
            if (isRateLimit(error)) {
              const proposedRetryAt = now() + rateLimitDelay(error, defaultCooldownMs, scrobbleCooldownMs, now());
              const existingRetryAt = cooldowns.get(scope) || 0;
              cooldowns.set(scope, Math.max(existingRetryAt, proposedRetryAt));
              throw error;
            }
            if (!retryReadOnce || attempt >= 1 || !isTransient(error)) throw error;
            attempt += 1;
          }
        }
      };
      const task = enqueue(scope, normalizedMethod, runWithPolicy);
      if (requestKey && deduplicate) {
        inflight.set(requestKey, task);
        task.finally(() => {
          if (inflight.get(requestKey) === task) inflight.delete(requestKey);
        }).catch(() => {
        });
      }
      return task;
    }
    function invalidate({ providerId, accountId, cacheKey = null }) {
      const scope = scopeKey(providerId, accountId);
      if (cacheKey) cache.delete(scope + ":cache:" + cacheKey);
      else for (const key of cache.keys()) if (key.startsWith(scope + ":cache:")) cache.delete(key);
    }
    function getCooldown(providerId, accountId) {
      const scope = scopeKey(providerId, accountId);
      const retryAt = cooldowns.get(scope) || 0;
      return retryAt > now() ? retryAt : 0;
    }
    function getQueueState(providerId, accountId) {
      const scheduler = queues.get(scopeKey(providerId, accountId)) || { active: 0, queue: [], timer: null };
      return {
        active: scheduler.active,
        queued: scheduler.queue.length,
        cooldownUntil: cooldowns.get(scopeKey(providerId, accountId)) || 0
      };
    }
    return Object.freeze({ execute, invalidate, getCooldown, getQueueState });
  }

  // src/providers/simkl/auth.js
  var CLIENT_ID_KEY = "lampa_sync_simkl_client_id";
  var AUTH_KEY = "lampa_sync_simkl_auth_v2";
  var REMEMBER_KEY = "lampa_sync_remember_auth";
  var REFRESH_KEY = "lampa_sync_simkl_refresh_token_v1";
  var ACCOUNT_STATUS_KEY = "lampa_sync_provider_account_status";
  var REFRESH_LIFETIME_MS = 180 * 24 * 60 * 60 * 1e3;
  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function nowIso(now) {
    return new Date(now()).toISOString();
  }
  function createSimklAuthAdapter({ storage, http, now = () => Date.now() } = {}) {
    if (!storage || !http || typeof http.oauthPost !== "function") {
      throw new TypeError("Storage and Simkl OAuth transport are required");
    }
    let auth = null;
    let refreshPromise = null;
    let devicePollId = 0;
    let accountStatus = storage.get(ACCOUNT_STATUS_KEY, null);
    function getClientId() {
      return String(storage.get(CLIENT_ID_KEY, "") || "").trim();
    }
    function rememberEnabled() {
      const value = storage.get(REMEMBER_KEY, false);
      return value === true || value === "true" || value === 1;
    }
    function clearRememberedRefresh() {
      storage.set(REFRESH_KEY, null);
    }
    function clearAuth() {
      auth = null;
      storage.set(AUTH_KEY, null);
      clearRememberedRefresh();
      storage.set(ACCOUNT_STATUS_KEY, null);
      accountStatus = null;
    }
    function persistRefreshToken(value) {
      if (!rememberEnabled() || !(value == null ? void 0 : value.client_id) || !(value == null ? void 0 : value.refresh_token)) return false;
      const saved = {
        client_id: String(value.client_id),
        refresh_token: String(value.refresh_token),
        refresh_expires_at: now() + REFRESH_LIFETIME_MS,
        saved_at: nowIso(now)
      };
      storage.set(REFRESH_KEY, saved);
      const check = storage.get(REFRESH_KEY, null);
      return isObject(check) && check.client_id === saved.client_id && check.refresh_token === saved.refresh_token;
    }
    function acceptTokenResponse(tokenData, clientId, { resetAccount = false } = {}) {
      if (!isObject(tokenData) || !tokenData.access_token || !tokenData.refresh_token) {
        throw new Error("Simkl OAuth token response is incomplete");
      }
      const scope = String(tokenData.scope || "");
      if (!scope.split(/\s+/).includes("media:write")) {
        throw new Error("Simkl AUTH V2 did not grant media:write");
      }
      if (resetAccount) {
        accountStatus = null;
        storage.set(ACCOUNT_STATUS_KEY, null);
      }
      auth = {
        client_id: String(clientId),
        access_token: String(tokenData.access_token),
        refresh_token: String(tokenData.refresh_token),
        expires_at: now() + (Number(tokenData.expires_in) || 604800) * 1e3,
        scope,
        connected_at: nowIso(now)
      };
      if (rememberEnabled() && !persistRefreshToken(auth)) {
        throw new Error("Could not persist the Simkl refresh token");
      }
      storage.set(AUTH_KEY, null);
      return auth;
    }
    async function refreshAccessToken() {
      if (refreshPromise) return refreshPromise;
      if (!(auth == null ? void 0 : auth.refresh_token)) throw new Error("Simkl is not connected");
      const current = auth;
      refreshPromise = http.oauthPost("/oauth2/token", {
        grant_type: "refresh_token",
        client_id: current.client_id,
        refresh_token: current.refresh_token
      }).then((data) => acceptTokenResponse(data, current.client_id)).then((value) => value.access_token).catch((error) => {
        if (Number(error.status) === 400 || Number(error.status) === 401) clearAuth();
        throw error;
      }).finally(() => {
        refreshPromise = null;
      });
      return refreshPromise;
    }
    async function restore() {
      const clientId = getClientId();
      if (!clientId) return { state: "client-id-missing" };
      const legacySession = storage.get(AUTH_KEY, null);
      if (isObject(legacySession) && legacySession.client_id !== clientId) storage.set(AUTH_KEY, null);
      if (isObject(legacySession) && legacySession.client_id === clientId && legacySession.access_token && legacySession.refresh_token) {
        auth = {
          ...legacySession,
          expires_at: Number(legacySession.expires_at) || 0
        };
        storage.set(AUTH_KEY, null);
        if (rememberEnabled()) persistRefreshToken(auth);
        return { state: "session-restored" };
      }
      if (!rememberEnabled()) {
        clearRememberedRefresh();
        return { state: "not-remembering" };
      }
      const saved = storage.get(REFRESH_KEY, null);
      if (!isObject(saved) || !saved.refresh_token) return { state: "not-connected" };
      if (saved.client_id !== clientId) {
        clearRememberedRefresh();
        return { state: "client-id-mismatch" };
      }
      if (Number(saved.refresh_expires_at) <= now()) {
        clearRememberedRefresh();
        return { state: "refresh-expired" };
      }
      auth = {
        client_id: clientId,
        access_token: "",
        refresh_token: String(saved.refresh_token),
        expires_at: 0,
        scope: "media:read media:write",
        connected_at: saved.saved_at || nowIso(now)
      };
      await refreshAccessToken();
      return { state: "restored" };
    }
    function setClientId(value) {
      const next = String(value || "").trim();
      if (!next) throw new TypeError("Simkl Client ID cannot be empty");
      if (getClientId() !== next) clearAuth();
      storage.set(CLIENT_ID_KEY, next);
      return next;
    }
    function setRememberEnabled(enabled) {
      storage.set(REMEMBER_KEY, Boolean(enabled));
      if (!enabled) clearRememberedRefresh();
      else if (auth) persistRefreshToken(auth);
    }
    async function requestDeviceCode() {
      const clientId = getClientId();
      if (!clientId) throw new Error("Simkl AUTH V2 Client ID is not configured");
      return http.oauthPost("/oauth2/device", {
        client_id: clientId,
        scope: "media:read media:write"
      });
    }
    async function exchangeDeviceCode(deviceCode) {
      const clientId = getClientId();
      if (!deviceCode) throw new TypeError("Device code is required");
      const tokenData = await http.oauthPost("/oauth2/token", {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        client_id: clientId,
        device_code: deviceCode
      });
      return acceptTokenResponse(tokenData, clientId, { resetAccount: true });
    }
    function cancelDeviceAuthorization() {
      devicePollId += 1;
    }
    async function pollDeviceAuthorization(device, {
      onPending = null,
      isCancelled = () => false,
      sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
    } = {}) {
      if (!isObject(device) || !device.device_code) throw new TypeError("Simkl device authorization response is invalid");
      const clientId = getClientId();
      const pollId = ++devicePollId;
      const expiresAt = now() + Math.max(1, Number(device.expires_in) || 900) * 1e3;
      let intervalMs = Math.max(5, Number(device.interval) || 5) * 1e3;
      while (now() < expiresAt) {
        if (pollId !== devicePollId || isCancelled()) {
          const error2 = new Error("Simkl device authorization was cancelled");
          error2.code = "AUTH_CANCELLED";
          throw error2;
        }
        await sleep(Math.min(intervalMs, Math.max(0, expiresAt - now())));
        if (pollId !== devicePollId || isCancelled()) {
          const error2 = new Error("Simkl device authorization was cancelled");
          error2.code = "AUTH_CANCELLED";
          throw error2;
        }
        if (now() >= expiresAt) break;
        try {
          const tokenData = await http.oauthPost("/oauth2/token", {
            grant_type: "urn:ietf:params:oauth:grant-type:device_code",
            client_id: clientId,
            device_code: String(device.device_code)
          });
          if (pollId !== devicePollId || isCancelled()) {
            const error2 = new Error("Simkl device authorization was cancelled");
            error2.code = "AUTH_CANCELLED";
            throw error2;
          }
          return acceptTokenResponse(tokenData, clientId, { resetAccount: true });
        } catch (error2) {
          const code = String((error2 == null ? void 0 : error2.apiCode) || (error2 == null ? void 0 : error2.code) || "").toLowerCase();
          if (code === "authorization_pending") {
            onPending == null ? void 0 : onPending({ intervalMs, expiresAt });
            continue;
          }
          if (code === "slow_down") {
            intervalMs += 5e3;
            onPending == null ? void 0 : onPending({ intervalMs, expiresAt, slowDown: true });
            continue;
          }
          if (code === "access_denied" || code === "expired_token" || code === "AUTH_CANCELLED") throw error2;
          throw error2;
        }
      }
      const error = new Error("Simkl device authorization code expired");
      error.code = "EXPIRED_TOKEN";
      throw error;
    }
    async function getAccessToken() {
      if (!(auth == null ? void 0 : auth.refresh_token)) throw new Error("Simkl is not connected");
      if (auth.access_token && Number(auth.expires_at) > now() + 6e4) return auth.access_token;
      return refreshAccessToken();
    }
    function setAccountStatus(status) {
      if (!isObject(status) || !Number.isFinite(Number(status.account_id)) || Number(status.account_id) <= 0) {
        throw new TypeError("Invalid Simkl account status");
      }
      accountStatus = {
        client_id: getClientId(),
        account_id: Number(status.account_id),
        plan: String(status.plan || "unknown"),
        checked_at: String(status.checked_at || nowIso(now))
      };
      storage.set(ACCOUNT_STATUS_KEY, accountStatus);
      return accountStatus;
    }
    function getAccountId() {
      if (!isObject(accountStatus) || accountStatus.client_id !== getClientId()) return "";
      return Number(accountStatus.account_id) > 0 ? String(accountStatus.account_id) : "";
    }
    function isConnected() {
      return Boolean((auth == null ? void 0 : auth.client_id) === getClientId() && (auth == null ? void 0 : auth.refresh_token));
    }
    function disconnect() {
      clearAuth();
    }
    return Object.freeze({
      getClientId,
      setClientId,
      rememberEnabled,
      setRememberEnabled,
      restore,
      requestDeviceCode,
      exchangeDeviceCode,
      pollDeviceAuthorization,
      cancelDeviceAuthorization,
      getAccessToken,
      refreshAccessToken,
      isConnected,
      getAccountId,
      getAccountStatus: () => (accountStatus == null ? void 0 : accountStatus.client_id) === getClientId() ? accountStatus : null,
      setAccountStatus,
      disconnect
    });
  }

  // src/providers/simkl/capabilities.js
  var SIMKL_CAPABILITIES = Object.freeze({
    collections: Object.freeze(["movies", "shows", "anime"]),
    statuses: Object.freeze({
      movies: Object.freeze(["plantowatch", "completed", "dropped"]),
      shows: Object.freeze(["watching", "plantowatch", "hold", "completed", "dropped"]),
      anime: Object.freeze(["watching", "plantowatch", "hold", "completed", "dropped"])
    }),
    features: Object.freeze({
      scrobbling: true,
      watchlist: true,
      history: true,
      ratings: true,
      removeFromLibrary: true
    })
  });

  // src/providers/contracts.js
  var ITEM_COLLECTIONS = Object.freeze(["movies", "shows", "anime"]);
  var SIMKL_STATUSES = Object.freeze(["watching", "plantowatch", "hold", "completed", "dropped"]);
  function assertProvider(provider) {
    if (!provider || typeof provider.id !== "string" || !provider.id) throw new TypeError("Provider id is required");
    if (!provider.capabilities || typeof provider.request !== "function") {
      throw new TypeError("Provider must expose capabilities and request()");
    }
    return provider;
  }

  // src/providers/simkl/adapter.js
  function createSimklProviderAdapter({ http, auth, governor }) {
    if (!http || typeof http.request !== "function") throw new TypeError("Simkl HTTP transport is required");
    if (!auth || typeof auth.getAccountId !== "function") throw new TypeError("Simkl AUTH V2 adapter is required");
    if (!governor || typeof governor.execute !== "function") throw new TypeError("Shared request governor is required");
    const provider = {
      id: "simkl",
      capabilities: SIMKL_CAPABILITIES,
      isConnected: () => auth.isConnected(),
      getAccountId: () => auth.getAccountId(),
      invalidateCache(cacheKey = null) {
        governor.invalidate({ providerId: "simkl", accountId: auth.getAccountId(), cacheKey });
      },
      request(method, path, body = null, options = {}) {
        const accountId = auth.getAccountId();
        const normalizedMethod = String(method).toUpperCase();
        const request = governor.execute({
          providerId: "simkl",
          accountId,
          operation: normalizedMethod + " " + path,
          method: normalizedMethod,
          cacheKey: options.cacheKey || null,
          cacheTtlMs: options.cacheTtlMs || 0,
          deduplicate: options.deduplicate !== false,
          retryReadOnce: options.retryReadOnce === true && normalizedMethod === "GET",
          run: async () => {
            const requestClientId = auth.getClientId();
            const send = async () => {
              const accessToken = await auth.getAccessToken();
              if (auth.getClientId() !== requestClientId || accountId && auth.getAccountId() !== accountId) {
                const contextError = new Error("Simkl account changed before request dispatch");
                contextError.code = "ACCOUNT_CONTEXT_CHANGED";
                throw contextError;
              }
              return http.request({ method: normalizedMethod, path, body, accessToken, clientId: requestClientId });
            };
            try {
              return await send();
            } catch (error) {
              if (Number(error.status) !== 401 || error.apiCode === "user_token_required") throw error;
              await auth.refreshAccessToken();
              return send();
            }
          }
        });
        if (normalizedMethod === "GET") return request;
        return request.then((result) => {
          governor.invalidate({ providerId: "simkl", accountId });
          return result;
        });
      },
      async getAllItems(collection, options = {}) {
        if (!SIMKL_CAPABILITIES.collections.includes(collection)) throw new TypeError("Unknown Simkl collection");
        return provider.request("GET", "/sync/all-items/" + collection, null, {
          cacheKey: options.cacheKey || "all-items:" + collection,
          cacheTtlMs: options.cacheTtlMs || 0,
          retryReadOnce: true
        });
      }
    };
    return assertProvider(provider);
  }

  // src/providers/simkl/account.js
  var ACCOUNT_PLANS = /* @__PURE__ */ new Set(["free", "pro", "vip"]);
  function createSimklAccountService({ auth, provider, now = () => Date.now() } = {}) {
    if (!auth || typeof auth.isConnected !== "function" || typeof auth.setAccountStatus !== "function") {
      throw new TypeError("Simkl AUTH V2 adapter is required");
    }
    if (!provider || typeof provider.request !== "function") {
      throw new TypeError("Simkl provider adapter is required");
    }
    async function refresh() {
      if (!auth.isConnected()) return null;
      const data = await provider.request("GET", "/users/settings", null, {
        cacheKey: null,
        cacheTtlMs: 0,
        retryReadOnce: true
      });
      const account = data == null ? void 0 : data.account;
      const accountId = Number(account == null ? void 0 : account.id);
      const plan = String((account == null ? void 0 : account.type) || "").toLowerCase();
      if (!Number.isFinite(accountId) || accountId <= 0 || !ACCOUNT_PLANS.has(plan)) {
        throw new Error("Simkl returned an invalid account settings response");
      }
      return auth.setAccountStatus({
        account_id: accountId,
        plan,
        checked_at: new Date(now()).toISOString()
      });
    }
    return Object.freeze({
      id: "simkl-account",
      refresh,
      getStatus: () => auth.getAccountStatus(),
      getAccountId: () => auth.getAccountId()
    });
  }

  // src/providers/simkl/identity.js
  function simklEntryIdentity(entry, collection) {
    var _a, _b;
    const media = collection === "movies" ? entry == null ? void 0 : entry.movie : (entry == null ? void 0 : entry.show) || (entry == null ? void 0 : entry.anime) || (entry == null ? void 0 : entry.movie);
    const ids = (media == null ? void 0 : media.ids) || (entry == null ? void 0 : entry.ids) || {};
    const simklId = (_b = (_a = ids.simkl) != null ? _a : ids.simkl_id) != null ? _b : null;
    return {
      provider: { id: simklId === null ? null : String(simklId), collection },
      externalIds: Object.fromEntries(
        Object.entries(ids).filter(([key, value]) => key !== "simkl" && key !== "simkl_id" && value !== null && typeof value !== "undefined").map(([key, value]) => [key.toLowerCase(), String(value)])
      ),
      title: (media == null ? void 0 : media.title) || (media == null ? void 0 : media.name) || "",
      year: Number.parseInt(media == null ? void 0 : media.year, 10) || null,
      runtime: Number.parseFloat((media == null ? void 0 : media.runtime) || (media == null ? void 0 : media.duration) || "") || null,
      mediaFormat: collection === "movies" || collection === "anime" && String((entry == null ? void 0 : entry.anime_type) || "").toLowerCase() === "movie" ? "movie" : "tv",
      animeType: collection === "anime" ? (entry == null ? void 0 : entry.anime_type) || (media == null ? void 0 : media.anime_type) || null : null,
      status: (entry == null ? void 0 : entry.status) || null
    };
  }

  // src/shared/media-identity-resolver.js
  function canonicalId(item) {
    var _a;
    const value = (_a = item == null ? void 0 : item.provider) == null ? void 0 : _a.id;
    return value === null || typeof value === "undefined" || value === "" ? null : String(value);
  }
  function collectionOf(item) {
    var _a;
    return String(((_a = item == null ? void 0 : item.provider) == null ? void 0 : _a.collection) || (item == null ? void 0 : item.collection) || "");
  }
  function normalizedTitle(value) {
    return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }
  function titleSet(item) {
    return [
      item == null ? void 0 : item.title,
      item == null ? void 0 : item.name,
      item == null ? void 0 : item.originalTitle,
      item == null ? void 0 : item.original_title,
      item == null ? void 0 : item.originalName,
      item == null ? void 0 : item.original_name
    ].map(normalizedTitle).filter(Boolean);
  }
  function yearOf(item) {
    var _a, _b, _c, _d, _e, _f, _g;
    const value = (_g = (_d = (_a = item == null ? void 0 : item.year) != null ? _a : item == null ? void 0 : item.releaseYear) != null ? _d : (_c = (_b = item == null ? void 0 : item.release_date) == null ? void 0 : _b.slice) == null ? void 0 : _c.call(_b, 0, 4)) != null ? _g : (_f = (_e = item == null ? void 0 : item.first_air_date) == null ? void 0 : _e.slice) == null ? void 0 : _f.call(_e, 0, 4);
    const year = Number.parseInt(value, 10);
    return Number.isInteger(year) && year > 1800 ? year : null;
  }
  function animeTypeOf(item) {
    var _a, _b;
    const value = (_b = (_a = item == null ? void 0 : item.animeType) != null ? _a : item == null ? void 0 : item.anime_type) != null ? _b : null;
    return value === null || typeof value === "undefined" ? "" : String(value).toLowerCase();
  }
  function runtimeOf(item) {
    var _a, _b, _c;
    const format = String((item == null ? void 0 : item.mediaFormat) || (item == null ? void 0 : item.media_format) || (collectionOf(item) === "movies" ? "movie" : "")).toLowerCase();
    if (format !== "movie" && format !== "film") return null;
    const value = (_c = (_b = (_a = item == null ? void 0 : item.runtime) != null ? _a : item == null ? void 0 : item.duration) != null ? _b : item == null ? void 0 : item.runtime_minutes) != null ? _c : null;
    const runtime = Number.parseFloat(value);
    return Number.isFinite(runtime) && runtime > 0 ? runtime : null;
  }
  function externalIdMatches(left, right) {
    const leftIds = (left == null ? void 0 : left.externalIds) || (left == null ? void 0 : left.ids) || {};
    const rightIds = (right == null ? void 0 : right.externalIds) || (right == null ? void 0 : right.ids) || {};
    return Object.entries(leftIds).some(([namespace, value]) => {
      if (namespace === "simkl" || namespace === "simkl_id" || value === null || typeof value === "undefined" || value === "") return false;
      const candidate = rightIds[String(namespace).toLowerCase()];
      return candidate !== null && typeof candidate !== "undefined" && candidate !== "" && String(value).toLowerCase() === String(candidate).toLowerCase();
    });
  }
  function metadataCompatibility(target, candidate) {
    if (collectionOf(target) === "anime" && animeTypeOf(target)) {
      if (animeTypeOf(candidate) !== animeTypeOf(target)) {
        return { compatible: false, reason: "anime-type-mismatch" };
      }
    }
    const targetTitles = titleSet(target);
    const candidateTitles = titleSet(candidate);
    if (targetTitles.length && candidateTitles.length && !targetTitles.some((title) => candidateTitles.includes(title))) {
      return { compatible: false, reason: "title-mismatch" };
    }
    const targetYear = yearOf(target);
    const candidateYear = yearOf(candidate);
    if (targetYear && candidateYear && Math.abs(targetYear - candidateYear) > 1) {
      return { compatible: false, reason: "year-mismatch" };
    }
    const targetRuntime = runtimeOf(target);
    const candidateRuntime = runtimeOf(candidate);
    if (targetRuntime && candidateRuntime) {
      const tolerance = Math.max(3, Math.min(5, targetRuntime * 0.05));
      if (Math.abs(targetRuntime - candidateRuntime) > tolerance) {
        return { compatible: false, reason: "runtime-mismatch", runtimeKnown: true };
      }
    }
    return { compatible: true, runtimeKnown: Boolean(targetRuntime && candidateRuntime) };
  }
  function resolveCompatibleCandidates(target, candidates, method) {
    const compatible = candidates.map((candidate) => ({
      candidate,
      evidence: metadataCompatibility(target, candidate)
    })).filter((item) => item.evidence.compatible);
    const targetAnimeType = animeTypeOf(target) || (String((target == null ? void 0 : target.mediaFormat) || (target == null ? void 0 : target.media_format) || "").toLowerCase() === "tv" ? "tv" : String((target == null ? void 0 : target.mediaFormat) || (target == null ? void 0 : target.media_format) || "").toLowerCase() === "movie" ? "movie" : "");
    if (collectionOf(target) === "anime" && targetAnimeType && yearOf(target)) {
      const exactAnimeMatches = candidates.filter(
        (candidate) => animeTypeOf(candidate) === targetAnimeType && yearOf(candidate) === yearOf(target)
      );
      if (exactAnimeMatches.length) {
        return uniqueResult(
          [.../* @__PURE__ */ new Set([...compatible.map((item) => item.candidate), ...exactAnimeMatches])],
          method + "-anime-type-year"
        );
      }
    }
    if (runtimeOf(target) && candidates.length > 1 && compatible.some((item) => !item.evidence.runtimeKnown)) {
      return {
        state: "ambiguous",
        candidates: compatible.map((item) => item.candidate),
        method: method + "-runtime-incomplete"
      };
    }
    return uniqueResult(compatible.map((item) => item.candidate), method);
  }
  function uniqueResult(candidates, method) {
    if (candidates.length === 1) return { state: "resolved", candidate: candidates[0], method };
    if (candidates.length > 1) return { state: "ambiguous", candidates, method };
    return { state: "not-found", method };
  }
  function resolveMediaIdentity(target, candidates) {
    if (!target || !Array.isArray(candidates)) throw new TypeError("target and candidates are required");
    const collection = collectionOf(target);
    const scoped = candidates.filter((candidate) => !collection || !collectionOf(candidate) || collectionOf(candidate) === collection);
    const targetId = canonicalId(target);
    if (targetId) {
      const exact = scoped.filter((candidate) => canonicalId(candidate) === targetId);
      if (exact.length) return uniqueResult(exact, "canonical-provider-id");
      if (scoped.some((candidate) => canonicalId(candidate))) {
        return { state: "not-found", method: "canonical-provider-id-mismatch" };
      }
    }
    const externalMatches = scoped.filter((candidate) => externalIdMatches(target, candidate));
    if (externalMatches.length) {
      return resolveCompatibleCandidates(target, externalMatches, "external-id-metadata");
    }
    if (!yearOf(target) || !titleSet(target).length) return { state: "not-found", method: "insufficient-metadata" };
    const titleYearMatches = scoped.filter((candidate) => yearOf(candidate) && titleSet(target).some((title) => titleSet(candidate).includes(title)));
    return resolveCompatibleCandidates(target, titleYearMatches, "title-year-metadata");
  }

  // src/providers/simkl/library-repository.js
  var COLLECTIONS = ["shows", "movies", "anime"];
  var STATUS_BUCKETS = ["watching", "plantowatch", "hold", "completed", "dropped"];
  function isObject2(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function snapshotBlock(collection) {
    return collection === "shows" ? "tv_shows" : collection;
  }
  function simklEntryCollection(entry) {
    if (!isObject2(entry)) return "";
    if (entry.movie) return "movies";
    if (entry.show && entry.anime_type) return "anime";
    if (entry.show) return "shows";
    if (entry.anime) return "anime";
    return "";
  }
  function mergeBySimklId(previous, delta, collectionHint = "") {
    const rows = /* @__PURE__ */ new Map();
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
    return keys.some((key) => ((current == null ? void 0 : current[key]) || null) !== ((previous == null ? void 0 : previous[key]) || null));
  }
  function normalizeRows(response, collection) {
    const value = response === null ? null : response == null ? void 0 : response[collection];
    if (value === null || typeof value === "undefined") return [];
    if (!Array.isArray(value)) throw new Error("Simkl returned an invalid " + collection + " library response");
    return value;
  }
  function normalizeSnapshot(activities, collection) {
    const value = activities == null ? void 0 : activities[snapshotBlock(collection)];
    return isObject2(value) ? value : {};
  }
  function createSimklLibraryRepository({
    provider,
    storage,
    now = () => Date.now(),
    activitiesTtlMs = 2e4
  } = {}) {
    if (!provider || typeof provider.request !== "function" || typeof provider.getAccountId !== "function") {
      throw new TypeError("Simkl provider adapter is required");
    }
    if (!storage || typeof storage.get !== "function" || typeof storage.set !== "function") {
      throw new TypeError("Storage adapter is required");
    }
    const cacheKey = "lampa_sync_watchlist_cache_v1";
    const inFlight = /* @__PURE__ */ new Map();
    const activitiesByAccount = /* @__PURE__ */ new Map();
    const activitiesInFlight = /* @__PURE__ */ new Map();
    function accountId() {
      const value = String(provider.getAccountId() || "");
      if (!value) throw new Error("Simkl account is not available");
      return value;
    }
    function assertAccount(expected) {
      if (accountId() !== expected) {
        const error = new Error("Simkl account changed while a library request was in flight");
        error.code = "ACCOUNT_CONTEXT_CHANGED";
        throw error;
      }
    }
    async function enrichIdentityCandidates(collection, entries, targetIdentity) {
      if (!COLLECTIONS.includes(collection) || !Array.isArray(entries) || !targetIdentity) return entries;
      if (collection === "anime") {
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
            if (key === "simkl" || key === "simkl_id" || value === null || typeof value === "undefined" || value === "") return false;
            const candidateValue = ids[key];
            return candidateValue !== null && typeof candidateValue !== "undefined" && candidateValue !== "" && String(value).toLowerCase() === String(candidateValue).toLowerCase();
          });
        });
        if (!candidates.length) return entries;
        const expectedAccountId2 = accountId();
        const animeTypeByEntry = /* @__PURE__ */ new Map();
        for (const { entry, identity } of candidates) {
          const simklId = identity.provider.id;
          try {
            const detail = await provider.request("GET", "/anime/" + encodeURIComponent(simklId), null, {
              cacheKey: "media-detail:anime:" + simklId,
              cacheTtlMs: 30 * 24 * 60 * 60 * 1e3,
              retryReadOnce: true
            });
            assertAccount(expectedAccountId2);
            const media = (detail == null ? void 0 : detail.anime) || (detail == null ? void 0 : detail.show) || (detail == null ? void 0 : detail.movie) || detail;
            const animeType = String((media == null ? void 0 : media.anime_type) || (detail == null ? void 0 : detail.anime_type) || "").trim().toLowerCase();
            if (animeType) animeTypeByEntry.set(entry, animeType);
          } catch (error) {
            if ((error == null ? void 0 : error.code) === "ACCOUNT_CONTEXT_CHANGED") throw error;
            if (Number(error == null ? void 0 : error.status) === 429 || (error == null ? void 0 : error.apiCode) === "user_limit_exceeded" || (error == null ? void 0 : error.apiCode) === "RATE_LIMIT" || (error == null ? void 0 : error.code) === "RATE_LIMITED") {
              throw error;
            }
            if (Number(error == null ? void 0 : error.status) !== 404) throw error;
          }
        }
        if (!animeTypeByEntry.size) return entries;
        return entries.map((entry) => {
          const animeType = animeTypeByEntry.get(entry);
          return animeType ? { ...entry, anime_type: animeType } : entry;
        });
      }
      const format = String(targetIdentity.mediaFormat || (collection === "movies" ? "movie" : "")).toLowerCase();
      if (format !== "movie" && format !== "film") return entries;
      const pairs = entries.map((entry) => {
        const identity = simklEntryIdentity(entry, collection);
        return { entry, identity, comparable: { ...identity, provider: { id: null, collection } } };
      }).filter((pair) => pair.identity.provider.id);
      const externalTarget = { ...targetIdentity, provider: { id: null, collection } };
      const match = resolveMediaIdentity(externalTarget, pairs.map((pair) => pair.comparable));
      if (match.state !== "ambiguous") return entries;
      const ambiguous = new Set(match.candidates);
      const expectedAccountId = accountId();
      const details = await Promise.all(pairs.map(async ({ entry, identity, comparable }) => {
        if (!ambiguous.has(comparable) || identity.runtime) return null;
        const simklId = identity.provider.id;
        const endpoint = collection === "movies" ? "movies" : collection === "shows" ? "tv" : "anime";
        try {
          const detail = await provider.request("GET", "/" + endpoint + "/" + encodeURIComponent(simklId), null, {
            cacheKey: "media-detail:" + collection + ":" + simklId,
            cacheTtlMs: 30 * 24 * 60 * 60 * 1e3,
            retryReadOnce: true
          });
          assertAccount(expectedAccountId);
          const media = (detail == null ? void 0 : detail.movie) || (detail == null ? void 0 : detail.show) || (detail == null ? void 0 : detail.anime) || detail;
          const runtime = Number.parseFloat((media == null ? void 0 : media.runtime) || (media == null ? void 0 : media.duration) || "");
          if (!Number.isFinite(runtime) || runtime <= 0) return null;
          return { entry, runtime };
        } catch (error) {
          if ((error == null ? void 0 : error.code) === "ACCOUNT_CONTEXT_CHANGED") throw error;
          return null;
        }
      }));
      const runtimeByEntry = new Map(details.filter(Boolean).map((item) => [item.entry, item.runtime]));
      if (!runtimeByEntry.size) return entries;
      return entries.map((entry) => {
        const runtime = runtimeByEntry.get(entry);
        if (!runtime) return entry;
        const key = entry.movie ? "movie" : entry.show ? "show" : entry.anime ? "anime" : "";
        if (!key) return entry;
        return { ...entry, [key]: { ...entry[key], runtime } };
      });
    }
    function readCache() {
      const id = accountId();
      const raw = storage.get(cacheKey, {});
      if (isObject2(raw) && String(raw.account_id || "") === id) {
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
      const task = provider.request("GET", "/sync/activities", null, {
        cacheKey: "activities",
        cacheTtlMs: force ? 0 : activitiesTtlMs,
        retryReadOnce: true
      }).then((value) => {
        if (!isObject2(value)) throw new Error("Simkl returned an invalid activities response");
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
      cache.activity_all = (activities == null ? void 0 : activities.all) || cache.activity_all || null;
    }
    function snapshotKey(collection) {
      return collection === "shows" ? "activity_tv_shows" : "activity_" + collection;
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
      const response = await provider.request("GET", "/sync/all-items", null, {
        cacheKey: null,
        retryReadOnce: true
      });
      assertAccount(expectedAccountId);
      for (const collection of collections) {
        cache[collection] = normalizeRows(response, collection);
        applySnapshot(cache, activities, collection);
      }
      cache.activity_all = (activities == null ? void 0 : activities.all) || cache.activity_all || null;
      writeCache(cache);
      return Object.fromEntries(collections.map((collection) => [collection, cache[collection]]));
    }
    function oldestKnownActivity(cache, collections) {
      const timestamps = collections.map((collection) => {
        var _a;
        return (_a = cache[snapshotKey(collection)]) == null ? void 0 : _a.all;
      }).filter((value) => typeof value === "string" && value.length > 0);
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
        if (!isObject2(previous)) {
          return loadFullCollections(collections, cache, activities, expectedAccountId);
        }
        if (activityChanged(current, previous, STATUS_BUCKETS)) statusChanged = true;
        if ((current.removed_from_list || null) !== (previous.removed_from_list || null)) removedChanged = true;
      }
      if (statusChanged) {
        const previousAll = cache.activity_all || oldestKnownActivity(cache, collections);
        const basePath = collections.length === 1 ? "/sync/all-items/" + collections[0] : "/sync/all-items";
        const path = basePath + (previousAll ? "?date_from=" + encodeURIComponent(previousAll) : "");
        const response = await provider.request("GET", path, null, {
          cacheKey: null,
          retryReadOnce: true
        });
        assertAccount(expectedAccountId);
        for (const collection of collections) {
          cache[collection] = mergeBySimklId(cache[collection], normalizeRows(response, collection), collection);
        }
      }
      if (removedChanged) {
        const basePath = collections.length === 1 ? "/sync/all-items/" + collections[0] : "/sync/all-items";
        const response = await provider.request("GET", basePath + "?extended=simkl_ids_only", null, {
          cacheKey: null,
          retryReadOnce: true
        });
        assertAccount(expectedAccountId);
        for (const collection of collections) {
          const ids = new Set(normalizeRows(response, collection).map((entry) => simklEntryIdentity(entry, collection).provider.id).filter(Boolean));
          cache[collection] = cache[collection].filter((entry) => ids.has(simklEntryIdentity(entry, collection).provider.id));
        }
      }
      for (const collection of collections) applySnapshot(cache, activities, collection);
      cache.activity_all = (activities == null ? void 0 : activities.all) || cache.activity_all || null;
      writeCache(cache);
      return Object.fromEntries(collections.map((collection) => [collection, cache[collection]]));
    }
    async function getCollection(collection, { forceFull = false, refreshActivities = false, activitiesSnapshot = null } = {}) {
      if (!COLLECTIONS.includes(collection)) throw new TypeError("Unknown Simkl collection");
      const id = accountId();
      const key = id + ":" + collection;
      if (inFlight.has(key)) return inFlight.get(key);
      const task = (async () => {
        const cache = readCache();
        const activities = activitiesSnapshot || await getActivities(forceFull || refreshActivities);
        assertAccount(id);
        if (forceFull || !isObject2(cache[snapshotKey(collection)])) {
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
      if (unique.some((collection) => !COLLECTIONS.includes(collection))) throw new TypeError("Unknown Simkl collection");
      if (unique.length === 1) {
        return { [unique[0]]: await getCollection(unique[0], options) };
      }
      const id = accountId();
      const key = id + ":bulk:" + unique.slice().sort().join(",");
      if (inFlight.has(key)) return inFlight.get(key);
      const task = (async () => {
        const cache = readCache();
        const activities = options.activitiesSnapshot || await getActivities(Boolean(options.forceFull || options.refreshActivities));
        assertAccount(id);
        const needsFull = Boolean(options.forceFull) || unique.some((collection) => !isObject2(cache[snapshotKey(collection)]) || !Array.isArray(cache[collection]));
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
      var _a, _b;
      if (collection && !COLLECTIONS.includes(collection)) throw new TypeError("Unknown Simkl collection");
      const id = accountId();
      activitiesByAccount.delete(id);
      (_a = provider.invalidateCache) == null ? void 0 : _a.call(provider, collection ? "all-items:" + collection : null);
      (_b = provider.invalidateCache) == null ? void 0 : _b.call(provider, "activities");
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

  // src/lampa/playback-adapter.js
  function safeVideoState(Lampa, event) {
    var _a, _b;
    const state = {};
    if (event && typeof event === "object") {
      for (const key of ["current", "duration", "percent", "down", "width", "height", "fatal"]) {
        const value = event[key];
        if (typeof value === "number" || typeof value === "boolean") state[key] = value;
      }
      if (event.error) state.error = String(event.error).slice(0, 300);
      if (event.code) state.errorCode = String(event.code).slice(0, 80);
    }
    const video = (_b = (_a = Lampa == null ? void 0 : Lampa.PlayerVideo) == null ? void 0 : _a.video) == null ? void 0 : _b.call(_a);
    if (video) {
      for (const key of ["currentTime", "duration", "paused", "ended", "seeking", "readyState", "networkState"]) {
        const value = video[key];
        if (typeof value === "number" && Number.isFinite(value)) state[key === "duration" ? "videoDuration" : key] = value;
        else if (typeof value === "boolean") state[key] = value;
      }
    }
    return state;
  }
  function readActivity(Lampa) {
    var _a, _b;
    try {
      const active = (_b = (_a = Lampa == null ? void 0 : Lampa.Activity) == null ? void 0 : _a.active) == null ? void 0 : _b.call(_a);
      if (!active || typeof active !== "object") return null;
      return {
        fields: {
          component: active.component,
          title: active.title,
          method: active.method,
          id: active.id,
          source: active.source,
          type: active.type
        },
        movie: active.movie || null,
        card: active.card || null
      };
    } catch {
      return null;
    }
  }
  function readPlayData(Lampa) {
    var _a, _b;
    try {
      return ((_b = (_a = Lampa == null ? void 0 : Lampa.Player) == null ? void 0 : _a.playdata) == null ? void 0 : _b.call(_a)) || null;
    } catch {
      return null;
    }
  }
  function subscribeLampaPlayback(Lampa, publish) {
    var _a, _b;
    const removers = [];
    const playerEvents = {
      start: (data) => publish({
        type: "player:start",
        data: data || null,
        // The Player listener carries the live start payload. Player.playdata()
        // may still be stale when the start event fires.
        playdata: data || readPlayData(Lampa),
        activity: readActivity(Lampa)
      }),
      ready: (data) => publish({
        type: "player:ready",
        data: data || null,
        playdata: data || readPlayData(Lampa),
        activity: readActivity(Lampa)
      }),
      destroy: () => publish({
        type: "player:destroy",
        playdata: readPlayData(Lampa),
        activity: readActivity(Lampa),
        videoState: safeVideoState(Lampa, null)
      }),
      close: (event) => publish({
        type: "player:close",
        data: (event == null ? void 0 : event.data) || null,
        playdata: (event == null ? void 0 : event.data) || null,
        activity: readActivity(Lampa)
      }),
      external: (data) => publish({
        type: "player:external",
        data: data || null,
        playdata: data || readPlayData(Lampa),
        activity: readActivity(Lampa)
      })
    };
    const videoEvents = ["play", "pause", "timeupdate", "seeking", "seeked", "ended", "error", "loadeddata", "canplay"];
    const playerListener = (_a = Lampa == null ? void 0 : Lampa.Player) == null ? void 0 : _a.listener;
    const videoListener = (_b = Lampa == null ? void 0 : Lampa.PlayerVideo) == null ? void 0 : _b.listener;
    if (playerListener == null ? void 0 : playerListener.follow) {
      for (const [name, handler] of Object.entries(playerEvents)) {
        playerListener.follow(name, handler);
        if (playerListener.remove) removers.push(() => playerListener.remove(name, handler));
      }
    }
    if (videoListener == null ? void 0 : videoListener.follow) {
      for (const name of videoEvents) {
        const handler = (event) => publish({
          type: "video:" + name,
          details: safeVideoState(Lampa, event),
          activity: readActivity(Lampa)
        });
        videoListener.follow(name, handler);
        if (videoListener.remove) removers.push(() => videoListener.remove(name, handler));
      }
    }
    return () => {
      for (const remove of removers.splice(0)) {
        try {
          remove();
        } catch {
        }
      }
    };
  }
  function createPlaybackAdapter({ Lampa = null, subscribe = null } = {}) {
    const listeners = /* @__PURE__ */ new Set();
    let unsubscribeSource = null;
    function publish(event) {
      for (const listener of [...listeners]) {
        try {
          listener(Object.freeze({ ...event }));
        } catch (error) {
          console.error("[Lampa Sync] Playback listener failed", error);
        }
      }
    }
    return Object.freeze({
      start() {
        if (unsubscribeSource) return;
        const subscribeFn = subscribe || (Lampa ? (listener) => subscribeLampaPlayback(Lampa, listener) : null);
        if (typeof subscribeFn === "function") unsubscribeSource = subscribeFn(publish) || null;
      },
      stop() {
        if (typeof unsubscribeSource === "function") unsubscribeSource();
        unsubscribeSource = null;
      },
      onEvent(listener) {
        if (typeof listener !== "function") throw new TypeError("Playback listener must be a function");
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      publish
    });
  }

  // src/playback/normalizer.js
  function isObject3(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function toInteger(value) {
    if (value === null || typeof value === "undefined" || value === "") return null;
    const number = Number.parseInt(value, 10);
    return Number.isSafeInteger(number) ? number : null;
  }
  function readPlaybackFields(session) {
    const activity = isObject3(session == null ? void 0 : session.activity) ? session.activity : {};
    const playdata = isObject3(session == null ? void 0 : session.playdata) ? session.playdata : {};
    return Object.assign(
      {},
      isObject3(activity.fields) ? activity.fields : {},
      isObject3(activity.timeline) ? activity.timeline : {},
      playdata,
      isObject3(playdata.timeline) ? playdata.timeline : {},
      isObject3(playdata.fields) ? playdata.fields : {}
    );
  }
  function parseOnlineModEpisodeCoordinates(label) {
    if (typeof label !== "string") return null;
    const match = label.trim().match(/^S(\d+)\s*\/\s*Series\s+(\d+)$/i);
    if (!match) return null;
    const seasonIndex = Number.parseInt(match[1], 10);
    const episode = Number.parseInt(match[2], 10);
    if (!Number.isSafeInteger(seasonIndex) || !Number.isSafeInteger(episode) || episode < 1) return null;
    return { season: seasonIndex + 1, episode };
  }
  function createOnlineModPluginAdapter() {
    return Object.freeze({
      id: "online-mod",
      resolve(session) {
        var _a, _b, _c;
        const component = String(((_b = (_a = session == null ? void 0 : session.activity) == null ? void 0 : _a.fields) == null ? void 0 : _b.component) || "").toLowerCase();
        if (component !== "online_mod") return null;
        const coordinates = parseOnlineModEpisodeCoordinates((_c = session == null ? void 0 : session.playdata) == null ? void 0 : _c.title);
        return {
          source: "plugin:online-mod",
          priority: 100,
          ...coordinates || {},
          suppressPlayerTitle: true
        };
      }
    });
  }
  function createTemplateSelectionCoordinatesAdapter({ Lampa } = {}) {
    const itemData = /* @__PURE__ */ new WeakMap();
    const timelineData = /* @__PURE__ */ new Map();
    let started = false;
    const restorers = [];
    function rememberTimeline(data) {
      const timeline = data == null ? void 0 : data.timeline;
      const season = toInteger(data == null ? void 0 : data.season);
      const episode = toInteger(data == null ? void 0 : data.episode);
      if (timeline === null || typeof timeline === "undefined" || season === null || season < 0 || episode === null || episode < 1) return;
      timelineData.set(timeline, {
        season,
        episode,
        episodeTitle: typeof data.title === "string" ? data.title : null
      });
      while (timelineData.size > 1e3) timelineData.delete(timelineData.keys().next().value);
    }
    function decorate(entry) {
      if (!isObject3(entry)) return entry;
      const coordinates = timelineData.get(entry.timeline);
      if (!coordinates) return entry;
      return {
        ...entry,
        season: coordinates.season,
        episode: coordinates.episode,
        lampa_sync_playback: {
          adapter: "template-selection-coordinates",
          season: coordinates.season,
          episode: coordinates.episode,
          episodeTitle: coordinates.episodeTitle
        }
      };
    }
    function patch(owner, key, makeWrapper) {
      if (!owner || typeof owner[key] !== "function") return;
      const original = owner[key];
      const wrapped = makeWrapper(original);
      owner[key] = wrapped;
      restorers.push(() => {
        if (owner[key] === wrapped) owner[key] = original;
      });
    }
    return Object.freeze({
      id: "template-selection-coordinates",
      start() {
        if (started) return;
        started = true;
        const template = Lampa == null ? void 0 : Lampa.Template;
        if (template && typeof template.get === "function") {
          patch(template, "get", (original) => function(name, data, ...args) {
            const item = original.call(this, name, data, ...args);
            if (!isObject3(data) || !isObject3(item) || typeof item.on !== "function") return item;
            if (toInteger(data.season) === null || toInteger(data.episode) === null) return item;
            itemData.set(item, data);
            const originalOn = item.on;
            let wrappedOn;
            wrappedOn = function(eventName, ...onArgs) {
              if (eventName === "hover:enter") rememberTimeline(itemData.get(item));
              return originalOn.call(this, eventName, ...onArgs);
            };
            item.on = wrappedOn;
            return item;
          });
        }
        const player = Lampa == null ? void 0 : Lampa.Player;
        patch(player, "play", (original) => function(data, ...args) {
          const enriched = decorate(data);
          if (isObject3(enriched) && Array.isArray(enriched.playlist)) {
            enriched.playlist = enriched.playlist.map(decorate);
          }
          return original.call(this, enriched, ...args);
        });
        patch(player, "playlist", (original) => function(items, ...args) {
          return original.call(this, Array.isArray(items) ? items.map(decorate) : items, ...args);
        });
      },
      stop() {
        if (!started) return;
        for (const restore of restorers.splice(0).reverse()) {
          try {
            restore();
          } catch {
          }
        }
        timelineData.clear();
        started = false;
      },
      resolve(session) {
        var _a;
        const marker = (_a = session == null ? void 0 : session.playdata) == null ? void 0 : _a.lampa_sync_playback;
        if (!isObject3(marker) || marker.adapter !== "template-selection-coordinates") return null;
        return {
          source: "balancer:template-selection-coordinates",
          priority: 200,
          season: toInteger(marker.season),
          episode: toInteger(marker.episode),
          episodeTitle: typeof marker.episodeTitle === "string" ? marker.episodeTitle : null
        };
      }
    });
  }
  function createPlaybackNormalizer({
    Lampa = null,
    pluginAdapters = [createOnlineModPluginAdapter()],
    balancerAdapters = [createTemplateSelectionCoordinatesAdapter({ Lampa })]
  } = {}) {
    const plugins = /* @__PURE__ */ new Map();
    const balancers = /* @__PURE__ */ new Map();
    const activeStops = /* @__PURE__ */ new Map();
    let started = false;
    function register(target, adapter, kind) {
      if (!adapter || typeof adapter.id !== "string" || !adapter.id || typeof adapter.resolve !== "function") {
        throw new TypeError("A playback " + kind + " adapter requires id and resolve()");
      }
      if (target.has(adapter.id)) throw new Error("Duplicate playback " + kind + " adapter: " + adapter.id);
      target.set(adapter.id, adapter);
      if (kind === "balancer" && started && typeof adapter.start === "function") {
        const stop2 = adapter.start();
        if (typeof stop2 === "function") activeStops.set(adapter.id, stop2);
        else if (typeof adapter.stop === "function") activeStops.set(adapter.id, () => adapter.stop());
      }
      let registered = true;
      return () => {
        var _a;
        if (!registered) return;
        registered = false;
        if (kind === "balancer") {
          (_a = activeStops.get(adapter.id)) == null ? void 0 : _a();
          activeStops.delete(adapter.id);
        }
        if (target.get(adapter.id) === adapter) target.delete(adapter.id);
      };
    }
    function start() {
      if (started) return;
      started = true;
      for (const adapter of balancers.values()) {
        if (typeof adapter.start !== "function") continue;
        const stop2 = adapter.start();
        if (typeof stop2 === "function") activeStops.set(adapter.id, stop2);
        else if (typeof adapter.stop === "function") activeStops.set(adapter.id, () => adapter.stop());
      }
    }
    function stop() {
      if (!started) return;
      for (const stop2 of [...activeStops.values()].reverse()) {
        try {
          stop2();
        } catch {
        }
      }
      activeStops.clear();
      started = false;
    }
    function resolve(session, { card = null, fields = null } = {}) {
      const mergedFields = fields || readPlaybackFields(session);
      const episodeField = mergedFields.episode;
      const nestedEpisode = isObject3(episodeField) ? episodeField : null;
      const candidates = [];
      const direct = {
        source: "lampa-event",
        priority: 300,
        season: toInteger(mergedFields.season),
        episode: toInteger(nestedEpisode ? nestedEpisode.number : episodeField)
      };
      if (direct.season === null && nestedEpisode) direct.season = toInteger(nestedEpisode.season);
      if (direct.season === null) direct.season = toInteger(card == null ? void 0 : card.season);
      if (direct.episode === null) direct.episode = toInteger(card == null ? void 0 : card.episode);
      if (direct.season !== null || direct.episode !== null) candidates.push(direct);
      for (const adapter of balancers.values()) {
        try {
          const value = adapter.resolve(session, { card, fields: mergedFields });
          if (value) candidates.push(value);
        } catch {
        }
      }
      for (const adapter of plugins.values()) {
        try {
          const value = adapter.resolve(session, { card, fields: mergedFields });
          if (value) candidates.push(value);
        } catch {
        }
      }
      const valuesFor = (key) => [...new Set(candidates.map((candidate) => toInteger(candidate[key])).filter((value) => value !== null))];
      const seasons = valuesFor("season");
      const episodes = valuesFor("episode");
      const conflict = seasons.length > 1 || episodes.length > 1;
      const best = (key) => candidates.filter((candidate) => candidate[key] !== null && typeof candidate[key] !== "undefined").sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];
      const suppressPlayerTitle = candidates.some((candidate) => candidate.suppressPlayerTitle === true);
      const titleCandidate = candidates.filter((candidate) => typeof candidate.episodeTitle === "string" && candidate.episodeTitle.trim()).sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];
      const rawTitle = typeof mergedFields.title === "string" && mergedFields.title !== (card == null ? void 0 : card.title) ? mergedFields.title : null;
      const episodeTitle = (titleCandidate == null ? void 0 : titleCandidate.episodeTitle) || (!suppressPlayerTitle ? rawTitle : null);
      const season = best("season");
      const episode = best("episode");
      return {
        state: conflict ? "conflict" : season && episode && toInteger(season.season) >= 0 && toInteger(episode.episode) > 0 ? "resolved" : "incomplete",
        reason: conflict ? "conflicting_episode_coordinates" : null,
        season: season ? toInteger(season.season) : null,
        episode: episode ? toInteger(episode.episode) : null,
        episodeTitle: episodeTitle || null,
        provenance: {
          season: (season == null ? void 0 : season.source) || null,
          episode: (episode == null ? void 0 : episode.source) || null,
          candidates: candidates.map((candidate) => ({
            source: candidate.source || "unknown",
            season: toInteger(candidate.season),
            episode: toInteger(candidate.episode)
          }))
        }
      };
    }
    for (const adapter of pluginAdapters) register(plugins, adapter, "plugin");
    for (const adapter of balancerAdapters) register(balancers, adapter, "balancer");
    return Object.freeze({
      start,
      stop,
      resolve,
      registerPluginAdapter: (adapter) => register(plugins, adapter, "plugin"),
      registerBalancerAdapter: (adapter) => register(balancers, adapter, "balancer")
    });
  }

  // src/lampa/card-context.js
  var ALLOWED_CATALOGS = /* @__PURE__ */ new Set(["anime", "movies", "shows", "unknown"]);
  function normalizeCatalog(value) {
    const normalized = String(value || "").toLowerCase();
    if (normalized === "movie") return "movies";
    if (normalized === "tv" || normalized === "show") return "shows";
    return ALLOWED_CATALOGS.has(normalized) ? normalized : "unknown";
  }
  function normalizeIds(ids = {}) {
    const result = {};
    for (const [namespace, value] of Object.entries(ids || {})) {
      if (value === null || typeof value === "undefined" || value === "") continue;
      result[String(namespace).toLowerCase()] = String(value);
    }
    return result;
  }
  function cardIdentityKeys(card) {
    const mediaFormat = String(card.media_type || card.type || "unknown").toLowerCase();
    const ids = normalizeIds(card.ids || {});
    const keys = Object.keys(ids).sort().map((namespace) => "external:" + namespace + ":" + ids[namespace] + ":" + mediaFormat);
    if (card.id !== null && typeof card.id !== "undefined") {
      keys.push("lampa-id:" + String(card.id) + ":" + mediaFormat);
    }
    return keys;
  }
  function createCardContextAdapter() {
    const byObject = /* @__PURE__ */ new WeakMap();
    const byToken = /* @__PURE__ */ new Map();
    const byIdentity = /* @__PURE__ */ new Map();
    let sequence = 0;
    function remember(card, context = {}) {
      if (!card || typeof card !== "object") throw new TypeError("Lampa card must be an object");
      const normalized = Object.freeze({
        catalog: normalizeCatalog(context.catalog),
        source: String(context.source || card.source || card._source || "unknown"),
        mediaFormat: String(context.mediaFormat || card.media_type || card.type || "unknown").toLowerCase()
      });
      const token = "ctx-" + ++sequence;
      byObject.set(card, normalized);
      byToken.set(token, normalized);
      for (const identity of cardIdentityKeys(card)) {
        const contexts = byIdentity.get(identity) || [];
        if (!contexts.some((entry) => entry.catalog === normalized.catalog && entry.source === normalized.source)) {
          contexts.push(normalized);
        }
        byIdentity.set(identity, contexts);
      }
      try {
        Object.defineProperty(card, "lampa_sync_context_token", {
          configurable: true,
          enumerable: true,
          writable: true,
          value: token
        });
        Object.defineProperty(card, "lampa_sync_catalog", {
          configurable: true,
          enumerable: true,
          writable: true,
          value: normalized.catalog
        });
      } catch {
        card.lampa_sync_context_token = token;
        card.lampa_sync_catalog = normalized.catalog;
      }
      return card;
    }
    function resolve(card) {
      if (!card || typeof card !== "object") return { state: "unknown", catalog: "unknown" };
      const direct = byObject.get(card);
      if (direct) return { state: "resolved", ...direct };
      const token = card.lampa_sync_context_token;
      if (token && byToken.has(token)) return { state: "resolved", ...byToken.get(token) };
      const matches = cardIdentityKeys(card).flatMap((key) => byIdentity.get(key) || []);
      const unique = [...new Map(matches.map((entry) => [entry.source + ":" + entry.catalog, entry])).values()];
      if (unique.length === 1) return { state: "resolved", ...unique[0] };
      if (unique.length > 1) return { state: "ambiguous", catalog: "unknown" };
      return { state: "unknown", catalog: "unknown" };
    }
    return Object.freeze({ remember, resolve });
  }

  // src/features/scrobbling/scrobbling.js
  var SCROBBLE_MIN_INTERVAL_MS = 21e3;
  var START_SETTLE_MS = 3e3;
  var STARTUP_PAUSE_IGNORE_MS = 3e3;
  var VIDEO_EVENT_MIN_READY_STATE = 2;
  function isObject4(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function debugSnapshot(value, depth = 0, key = "") {
    if (/(?:access|refresh)?_?token|authorization|client.?id|account.?id|password|cookie|secret/i.test(key)) return "[redacted]";
    if (/(?:url|uri|src|stream|playlist)/i.test(key)) return "[redacted]";
    if (typeof value === "string") return value.replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]").slice(0, 320);
    if (value === null || typeof value === "undefined" || typeof value === "number" || typeof value === "boolean") return value;
    if (depth >= 5) return Array.isArray(value) ? { type: "array", length: value.length } : { type: "object", keys: Object.keys(value).slice(0, 60) };
    if (Array.isArray(value)) return value.slice(0, 30).map((item) => debugSnapshot(item, depth + 1));
    if (!isObject4(value)) return String(value).slice(0, 160);
    return Object.fromEntries(Object.entries(value).slice(0, 60).map(([childKey, childValue]) => [childKey, debugSnapshot(childValue, depth + 1, childKey)]));
  }
  function parseInteger(value) {
    const number = Number.parseInt(value, 10);
    return Number.isFinite(number) ? number : null;
  }
  function hasExternalIds(ids) {
    return isObject4(ids) && Object.values(ids).some(
      (value) => value !== null && typeof value !== "undefined" && value !== ""
    );
  }
  function showIdsMatch(left, right) {
    if (!isObject4(left) || !isObject4(right)) return false;
    const keys = ["simkl", "imdb", "tmdb", "tvdb", "mal", "anidb", "anilist", "kitsu"];
    return keys.some((key) => left[key] !== null && typeof left[key] !== "undefined" && left[key] !== "" && right[key] !== null && typeof right[key] !== "undefined" && right[key] !== "" && String(left[key]).toLowerCase() === String(right[key]).toLowerCase());
  }
  function cardIds(card) {
    const result = {};
    if (!isObject4(card)) return result;
    const allowed = [
      "simkl",
      "imdb",
      "tmdb",
      "tvdb",
      "anidb",
      "mal",
      "anilist",
      "kitsu",
      "animeplanet",
      "anisearch"
    ];
    const ids = isObject4(card.ids) ? card.ids : {};
    for (const key of allowed) {
      if (ids[key] !== null && typeof ids[key] !== "undefined" && ids[key] !== "") {
        result[key] = ids[key];
      }
    }
    const direct = isObject4(card.direct_ids) ? card.direct_ids : {};
    if (direct.tmdb_id && !result.tmdb) result.tmdb = direct.tmdb_id;
    if (direct.imdb_id && !result.imdb) result.imdb = direct.imdb_id;
    if (direct.tvdb_id && !result.tvdb) result.tvdb = direct.tvdb_id;
    const source = String(card.source || "").toLowerCase();
    if (card.id !== null && typeof card.id !== "undefined") {
      if (source === "tmdb" && !result.tmdb) result.tmdb = card.id;
      else if (source === "imdb" && !result.imdb) result.imdb = String(card.id);
      else if (source === "tvdb" && !result.tvdb) result.tvdb = card.id;
    }
    return result;
  }
  function cardYear(card) {
    const year = parseInteger(card == null ? void 0 : card.year);
    if (year) return year;
    const date = String((card == null ? void 0 : card.first_air_date) || (card == null ? void 0 : card.release_date) || "");
    const match = date.match(/^(\d{4})/);
    return match ? Number.parseInt(match[1], 10) : void 0;
  }
  function buildPlaybackMetadata(session, cardContext, playbackNormalizer) {
    var _a;
    const activity = isObject4(session == null ? void 0 : session.activity) ? session.activity : {};
    const playdata = isObject4(session == null ? void 0 : session.playdata) ? session.playdata : {};
    const candidates = [
      activity.movie,
      activity.card,
      playdata.card,
      playdata.movie,
      playdata.object,
      playdata.show,
      playdata.series,
      playdata
    ];
    const card = candidates.find(
      (value) => isObject4(value) && Boolean(value.title || value.name)
    );
    if (!card) return null;
    const title = String(card.title || card.name || "").trim();
    if (!title) return null;
    const context = cardContext.resolve(card);
    if (context.state === "ambiguous") return null;
    const catalog = context.state === "resolved" ? context.catalog : card.lampa_sync_catalog || card.catalog || "unknown";
    const ids = cardIds(card);
    const year = cardYear(card);
    const fields = Object.assign(
      {},
      isObject4(activity.fields) ? activity.fields : {},
      isObject4(activity.timeline) ? activity.timeline : {},
      playdata,
      isObject4(playdata.timeline) ? playdata.timeline : {},
      isObject4(playdata.fields) ? playdata.fields : {}
    );
    const normalizedPlayback = playbackNormalizer.resolve(session, { card, fields });
    const season = normalizedPlayback.season;
    const episode = normalizedPlayback.episode;
    const mediaType = String(
      card.media_type || fields.media_type || card.type || fields.type || ((_a = activity.fields) == null ? void 0 : _a.type) || ""
    ).toLowerCase();
    const isAnime = catalog === "anime" || mediaType.includes("anime") || mediaType.includes("\u0430\u043D\u0438\u043C\u0435");
    const hasAnimeNativeIds = [
      "mal",
      "anidb",
      "anilist",
      "kitsu",
      "animeplanet",
      "anisearch",
      "livechart"
    ].some((key) => ids[key] !== null && typeof ids[key] !== "undefined" && ids[key] !== "");
    const isSeries = /(^|[^a-z])(tv|show|series|scripted)([^a-z]|$)/.test(mediaType) || Boolean(card.first_air_date || card.number_of_seasons || card.number_of_episodes) || season !== null && season >= 0 || episode !== null && episode > 0;
    let show = null;
    if (isSeries) {
      show = { title, ids };
      if (year) show.year = year;
    }
    return {
      card,
      title,
      ids,
      year,
      fields,
      season,
      episode,
      episodeTitle: normalizedPlayback.episodeTitle,
      coordinateState: normalizedPlayback.state,
      coordinateReason: normalizedPlayback.reason,
      coordinateProvenance: normalizedPlayback.provenance,
      mediaType,
      isAnime,
      hasAnimeNativeIds,
      isSeries,
      show
    };
  }
  function buildSimklItem(session, metadata) {
    if (!metadata || metadata.coordinateState === "conflict") return null;
    const {
      title,
      ids,
      year,
      season,
      episode,
      mediaType,
      isAnime,
      hasAnimeNativeIds,
      isSeries
    } = metadata;
    if (episode !== null && episode > 0) {
      const series = metadata.show || { title, ids };
      if (year) series.year = year;
      if (isAnime && season === null && hasAnimeNativeIds) {
        const result = { anime: series, episode: { number: episode } };
        if (metadata.episodeTitle) result.episode.title = metadata.episodeTitle;
        return result;
      }
      if (season !== null && season >= 0) {
        const result = { show: series, episode: { season, number: episode } };
        if (metadata.episodeTitle) result.episode.title = metadata.episodeTitle;
        return result;
      }
      return null;
    }
    if (isAnime && (mediaType === "movie" || mediaType === "film")) {
      const movie2 = { title, ids };
      if (year) movie2.year = year;
      return { movie: movie2 };
    }
    if (isSeries || mediaType.includes("scripted") || mediaType.includes("series") || mediaType === "tv" || mediaType === "show" || isAnime) return null;
    const movie = { title, ids };
    if (year) movie.year = year;
    return { movie };
  }
  function progressFromState(state) {
    if (!isObject4(state) || typeof state.videoDuration !== "number" || !Number.isFinite(state.videoDuration) || state.videoDuration <= 0 || typeof state.currentTime !== "number" || !Number.isFinite(state.currentTime) || state.currentTime < 0) return 0;
    if (state.ended === true) return 100;
    const progress = state.currentTime / state.videoDuration * 100;
    return Math.max(0, Math.min(100, Math.round(progress * 100) / 100));
  }
  function createScrobblingFeature({
    Lampa,
    provider,
    library = null,
    storage,
    cardContext,
    playback = null,
    logger = null,
    playbackNormalizer = null,
    now = () => Date.now(),
    setTimer = setTimeout,
    clearTimer = clearTimeout
  } = {}) {
    if (!provider || typeof provider.request !== "function") throw new TypeError("Provider adapter is required");
    if (!storage || typeof storage.get !== "function") throw new TypeError("Storage adapter is required");
    if (!cardContext || typeof cardContext.resolve !== "function") throw new TypeError("Card context adapter is required");
    const events = playback || createPlaybackAdapter({ Lampa });
    const normalizer = playbackNormalizer || createPlaybackNormalizer({ Lampa });
    let currentSession = null;
    let pending = [];
    let inFlight = null;
    let drainTimer = null;
    let lastRequestAt = 0;
    let unsubscribe = null;
    let started = false;
    let sessionSequence = 0;
    function setting(key, fallback) {
      return storage.get(key, fallback);
    }
    function enabled() {
      const value = setting("lampa_sync_scrobble_enabled", false);
      return value === true || value === "true";
    }
    function completionPercent() {
      const value = parseInteger(setting("lampa_sync_scrobble_completion_percent", 80));
      return value !== null && value >= 50 && value <= 100 ? value : 80;
    }
    function autoAddEnabled() {
      const value = setting("lampa_sync_auto_add_show_watching", true);
      return value !== false && value !== "false";
    }
    function log(level, event, details = {}) {
      var _a;
      const method = level === "debug" ? "debug" : level === "error" ? "error" : level === "warn" ? "warn" : "info";
      (_a = logger == null ? void 0 : logger[method]) == null ? void 0 : _a.call(logger, "scrobbling." + event, details);
    }
    function readSessionCardContext(session) {
      var _a, _b, _c;
      const card = ((_a = session == null ? void 0 : session.activity) == null ? void 0 : _a.movie) || ((_b = session == null ? void 0 : session.activity) == null ? void 0 : _b.card) || ((_c = session == null ? void 0 : session.playdata) == null ? void 0 : _c.card) || (session == null ? void 0 : session.playdata);
      return card ? cardContext.resolve(card) : { state: "unknown", catalog: "unknown" };
    }
    function createSession(event) {
      var _a, _b, _c, _d, _e, _f, _g, _h;
      sessionSequence += 1;
      currentSession = {
        id: "p" + now().toString(36) + sessionSequence.toString(36),
        startedAt: now(),
        playdata: event.playdata || event.data || null,
        activity: event.activity || null,
        latestVideoState: null,
        simklItem: null,
        scrobbleStarted: false,
        scrobbleActive: false,
        scrobbleFinalized: false,
        metadataWarned: false,
        lastPlayEventAt: 0,
        lastAction: null,
        showWatchingCheckStarted: false,
        playbackStarted: false
      };
      const context = readSessionCardContext(currentSession);
      log("info", "session_started", {
        sessionId: currentSession.id,
        catalog: context.catalog || "unknown",
        mediaFormat: String(
          ((_d = ((_a = currentSession.activity) == null ? void 0 : _a.movie) || ((_b = currentSession.activity) == null ? void 0 : _b.card) || ((_c = currentSession.playdata) == null ? void 0 : _c.card) || currentSession.playdata) == null ? void 0 : _d.media_type) || ((_h = ((_e = currentSession.activity) == null ? void 0 : _e.movie) || ((_f = currentSession.activity) == null ? void 0 : _f.card) || ((_g = currentSession.playdata) == null ? void 0 : _g.card) || currentSession.playdata) == null ? void 0 : _h.type) || "unknown"
        )
      });
      log("debug", "session_input", {
        sessionId: currentSession.id,
        playdata: debugSnapshot(currentSession.playdata),
        activity: debugSnapshot(currentSession.activity)
      });
    }
    function rememberVideoState(eventName, details) {
      if (!currentSession || !isObject4(details)) return;
      const currentTime = details.currentTime;
      const duration = details.videoDuration;
      const readyState = details.readyState;
      if (typeof currentTime !== "number" || !Number.isFinite(currentTime) || currentTime < 0 || typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0 || typeof readyState !== "number" || readyState < VIDEO_EVENT_MIN_READY_STATE) return;
      const state = {
        event: eventName,
        observedAt: now(),
        currentTime,
        videoDuration: duration,
        percent: Math.round(currentTime / duration * 1e4) / 100
      };
      for (const key of ["paused", "ended", "seeking", "readyState", "networkState"]) {
        if (typeof details[key] === "boolean" || typeof details[key] === "number") state[key] = details[key];
      }
      currentSession.latestVideoState = state;
    }
    function findPending(sessionId) {
      return pending.find((item) => item.session.id === sessionId) || null;
    }
    function hasQueued(sessionId) {
      return Boolean(findPending(sessionId) || inFlight && inFlight.session.id === sessionId);
    }
    function scheduleDrain() {
      if (inFlight || !pending.length) return;
      if (drainTimer !== null) clearTimer(drainTimer);
      drainTimer = null;
      let nextAllowedAt = lastRequestAt ? lastRequestAt + SCROBBLE_MIN_INTERVAL_MS : now();
      const item = pending[0];
      if (item.action === "start") {
        nextAllowedAt = Math.max(nextAllowedAt, item.queuedAt + START_SETTLE_MS);
      }
      drainTimer = setTimer(() => {
        drainTimer = null;
        drain();
      }, Math.max(0, nextAllowedAt - now()));
    }
    function upsertPending(item, front = false) {
      const existing = findPending(item.session.id);
      if (existing) {
        existing.action = item.action;
        existing.progress = item.progress;
        existing.queuedAt = now();
        existing.retryCount = item.retryCount;
        return existing;
      }
      if (front) pending.unshift(item);
      else pending.push(item);
      return item;
    }
    async function drain() {
      if (inFlight || !pending.length) return;
      const item = pending.shift();
      inFlight = item;
      const body = JSON.parse(JSON.stringify(item.session.simklItem));
      body.progress = Math.max(0, Math.min(100, Math.round(item.progress * 100) / 100));
      const minProgress = item.action === "pause" ? "" : "?min_progress=" + completionPercent();
      const path = "/scrobble/" + item.action + minProgress;
      log("debug", "simkl_request", {
        sessionId: item.session.id,
        method: "POST",
        path,
        body: debugSnapshot(body)
      });
      try {
        const response = await provider.request("POST", path, body, {
          deduplicate: false,
          onDispatch: () => {
            lastRequestAt = now();
          }
        });
        item.session.lastAction = item.action;
        log("info", item.action, {
          sessionId: item.session.id,
          progress: body.progress,
          responseAction: (response == null ? void 0 : response.action) || item.action,
          responseId: response == null ? void 0 : response.id
        });
        log("debug", "simkl_response", {
          sessionId: item.session.id,
          action: item.action,
          response: debugSnapshot(response)
        });
      } catch (error) {
        if (item.action === "stop" && Number(error.status) === 409) {
          item.session.lastAction = "stop";
          log("info", "already_finalized", { sessionId: item.session.id, progress: body.progress });
        } else {
          const rateLimited = Number(error.status) === 400 && /rate.?limit/i.test(String(error.apiCode || error.message || ""));
          if (rateLimited && item.retryCount < 1) {
            const latest = item.followUp || item;
            latest.followUp = null;
            latest.retryCount = item.retryCount + 1;
            upsertPending(latest, true);
            log("warn", "rate_limited_retry_queued", { sessionId: latest.session.id, action: latest.action });
          } else {
            log("warn", "failed", {
              sessionId: item.session.id,
              action: item.action,
              progress: item.progress,
              status: Number(error.status) || 0,
              code: String(error.apiCode || error.code || ""),
              message: String(error.message || "unknown").slice(0, 180)
            });
          }
        }
      } finally {
        if (item.followUp) upsertPending(item.followUp, false);
        inFlight = null;
        scheduleDrain();
      }
    }
    function enqueue(session, action, progress) {
      if (!(session == null ? void 0 : session.simklItem)) return;
      const item = {
        session,
        action,
        progress: Math.max(0, Math.min(100, Math.round(progress * 100) / 100)),
        queuedAt: now(),
        retryCount: 0
      };
      const queued = findPending(session.id);
      if (queued) {
        queued.action = item.action;
        queued.progress = item.progress;
        queued.queuedAt = item.queuedAt;
      } else if (inFlight && inFlight.session.id === session.id) {
        if (!inFlight.followUp) inFlight.followUp = item;
        else {
          inFlight.followUp.action = item.action;
          inFlight.followUp.progress = item.progress;
          inFlight.followUp.queuedAt = item.queuedAt;
        }
      } else {
        pending.push(item);
      }
      log("debug", "queued", {
        sessionId: session.id,
        action,
        progress: item.progress,
        pendingCount: pending.length
      });
      scheduleDrain();
    }
    async function ensureShowWatching(session, show) {
      var _a, _b;
      if (!show || !hasExternalIds(show.ids) || !library || typeof library.getCollections !== "function") return false;
      try {
        const collections = await library.getCollections(["shows", "anime"]);
        if (!isObject4(collections) || !Array.isArray(collections.shows) || !Array.isArray(collections.anime)) {
          throw new Error("Simkl returned an invalid shows/anime library response");
        }
        const items = [...collections.shows, ...collections.anime];
        const exists = items.some((entry) => {
          const media = (entry == null ? void 0 : entry.show) || (entry == null ? void 0 : entry.anime);
          return isObject4(media) && showIdsMatch(show.ids, media.ids || entry.ids);
        });
        if (exists) {
          log("info", "auto_add_show_already_in_library", { sessionId: session.id });
          return false;
        }
        const result = await provider.request("POST", "/sync/add-to-list", {
          shows: [{ ids: show.ids, to: "watching" }]
        }, { deduplicate: false });
        (_a = library.invalidate) == null ? void 0 : _a.call(library);
        log("info", "auto_add_show_added", {
          sessionId: session.id,
          added: Boolean((_b = result == null ? void 0 : result.added) == null ? void 0 : _b.shows)
        });
        return true;
      } catch (error) {
        log("warn", "auto_add_show_failed", {
          sessionId: session.id,
          status: Number(error == null ? void 0 : error.status) || 0,
          code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
        return false;
      }
    }
    function maybeAddShowToWatching(session) {
      if (!session || !autoAddEnabled() || session.showWatchingCheckStarted || !library || typeof library.getCollections !== "function") return;
      try {
        const metadata = buildPlaybackMetadata(session, cardContext, normalizer);
        const show = metadata == null ? void 0 : metadata.show;
        if (!show || !hasExternalIds(show.ids)) return;
        session.showIdentity = show;
        session.showWatchingCheckStarted = true;
        void ensureShowWatching(session, show);
      } catch (error) {
        log("warn", "auto_add_show_metadata_failed", {
          sessionId: session.id,
          message: String((error == null ? void 0 : error.message) || error).slice(0, 180)
        });
      }
    }
    function finalize(session, state, reason) {
      if (!session || session.scrobbleFinalized) return;
      session.scrobbleFinalized = true;
      session.scrobbleActive = false;
      if (!session.scrobbleStarted || !session.simklItem) return;
      let progress = progressFromState(state || session.latestVideoState);
      if ((state == null ? void 0 : state.ended) === true) progress = 100;
      if (session.lastAction === "pause" && progress < completionPercent() && !hasQueued(session.id)) {
        log("info", "finalize_already_paused", {
          sessionId: session.id,
          progress,
          reason: reason || "player.destroy"
        });
        return;
      }
      enqueue(session, "stop", progress);
      log("info", "finalize_queued", { sessionId: session.id, progress, reason });
    }
    function handleVideoEvent(eventName, details) {
      var _a, _b;
      const session = currentSession;
      if (!session || session.scrobbleFinalized) {
        log("debug", "video_event_ignored", { eventName, reason: !session ? "no_current_session" : "session_finalized" });
        return;
      }
      const connected = typeof provider.isConnected !== "function" || provider.isConnected();
      if (!connected) {
        log("debug", "video_event_ignored", { eventName, reason: "provider_disconnected" });
        return;
      }
      if (eventName === "play") {
        session.playbackStarted = true;
        maybeAddShowToWatching(session);
      }
      const scrobblingEnabled = enabled();
      if (!scrobblingEnabled) {
        if (eventName === "play") log("debug", "scrobbling_disabled", {
          sessionId: session.id,
          setting: setting("lampa_sync_scrobble_enabled", false)
        });
        return;
      }
      const progress = progressFromState(session.latestVideoState);
      if (eventName === "play") {
        if (session.scrobbleActive) return;
        let metadata = null;
        if (!session.simklItem) {
          metadata = buildPlaybackMetadata(session, cardContext, normalizer);
          const context = readSessionCardContext(session);
          log("debug", "metadata_resolved", {
            sessionId: session.id,
            context: debugSnapshot(context),
            metadata: metadata ? {
              title: metadata.title,
              ids: debugSnapshot(metadata.ids),
              year: metadata.year,
              catalog: context.catalog || ((_a = metadata.card) == null ? void 0 : _a.lampa_sync_catalog) || ((_b = metadata.card) == null ? void 0 : _b.catalog) || "unknown",
              mediaType: metadata.mediaType,
              season: metadata.season,
              episode: metadata.episode,
              isSeries: metadata.isSeries,
              isAnime: metadata.isAnime,
              fields: debugSnapshot(metadata.fields),
              card: debugSnapshot(metadata.card)
            } : null
          });
          session.simklItem = buildSimklItem(session, metadata);
          log("debug", "simkl_item_prepared", { sessionId: session.id, item: debugSnapshot(session.simklItem) });
        }
        if (!session.simklItem) {
          if (!session.metadataWarned) {
            session.metadataWarned = true;
            const context = readSessionCardContext(session);
            log("warn", "skipped_missing_metadata", {
              sessionId: session.id,
              catalog: context.catalog || "unknown",
              reason: context.state === "ambiguous" ? "ambiguous_lampa_catalog_context" : (metadata == null ? void 0 : metadata.coordinateReason) || "insufficient_media_metadata_or_episode_coordinates"
            });
          }
          return;
        }
        session.scrobbleStarted = true;
        session.scrobbleActive = true;
        session.lastPlayEventAt = now();
        enqueue(session, "start", progress);
        return;
      }
      if (eventName === "pause") {
        if (!session.scrobbleStarted || !session.scrobbleActive) return;
        if (now() - session.lastPlayEventAt < STARTUP_PAUSE_IGNORE_MS && progress < 1) {
          session.scrobbleActive = false;
          log("debug", "startup_pause_ignored", { sessionId: session.id, progress });
          return;
        }
        session.scrobbleActive = false;
        enqueue(session, "pause", progress);
        return;
      }
      if (eventName === "ended") {
        const validEnd = isObject4(details) && typeof details.readyState === "number" && details.readyState >= VIDEO_EVENT_MIN_READY_STATE && typeof details.videoDuration === "number" && details.videoDuration > 0 && (details.ended === true || progress >= 99.9);
        if (validEnd) finalize(session, { ended: true }, "video.ended");
      }
    }
    function onPlaybackEvent(event) {
      if ([
        "player:start",
        "player:ready",
        "player:destroy",
        "player:close",
        "player:external",
        "video:play",
        "video:pause",
        "video:ended",
        "video:error"
      ].includes(event == null ? void 0 : event.type)) {
        log("debug", "lampa_event", { type: event.type, payload: debugSnapshot(event) });
      }
      switch (event.type) {
        case "player:start":
          if (currentSession) finalize(currentSession, currentSession.latestVideoState, "player.replaced");
          createSession(event);
          break;
        case "player:ready":
          if (currentSession) {
            currentSession.playdata = event.playdata || currentSession.playdata;
            currentSession.activity = event.activity || currentSession.activity;
            if (currentSession.playbackStarted) {
              handleVideoEvent("play", currentSession.latestVideoState);
            }
          }
          break;
        case "video:play":
        case "video:pause":
        case "video:timeupdate":
        case "video:seeking":
        case "video:seeked":
        case "video:ended":
        case "video:error":
        case "video:loadeddata":
        case "video:canplay": {
          const name = event.type.slice("video:".length);
          rememberVideoState(name, event.details);
          handleVideoEvent(name, event.details);
          break;
        }
        case "player:destroy":
          if (currentSession) finalize(currentSession, currentSession.latestVideoState, "player.destroy");
          currentSession = null;
          break;
        case "player:close":
          if (currentSession) finalize(currentSession, currentSession.latestVideoState, "player.close");
          currentSession = null;
          break;
        case "player:external":
          if (currentSession) finalize(currentSession, currentSession.latestVideoState, "player.external");
          currentSession = null;
          break;
      }
    }
    function start() {
      if (started) return;
      started = true;
      normalizer.start();
      unsubscribe = events.onEvent(onPlaybackEvent);
      events.start();
      log("info", "feature_started", {
        completionPercent: completionPercent(),
        autoAddShowToWatching: autoAddEnabled(),
        scrobblingEnabled: enabled()
      });
    }
    function stop() {
      if (!started) return;
      if (currentSession) finalize(currentSession, currentSession.latestVideoState, "runtime.stop");
      currentSession = null;
      events.stop();
      normalizer.stop();
      if (unsubscribe) unsubscribe();
      unsubscribe = null;
      started = false;
      if (drainTimer !== null) clearTimer(drainTimer);
      drainTimer = null;
    }
    function cancelPending() {
      if (drainTimer !== null) clearTimer(drainTimer);
      drainTimer = null;
      pending = [];
    }
    return Object.freeze({
      id: "scrobbling",
      start,
      stop,
      cancelPending,
      getState: () => ({
        started,
        hasCurrentSession: Boolean(currentSession),
        pendingCount: pending.length,
        requestInFlight: Boolean(inFlight),
        lastRequestAt
      })
    });
  }

  // src/ui/settings-presentation.js
  var ACCOUNT_TEXT = {
    en: {
      notConnected: "Connect Simkl to check the account plan.",
      unknown: "The Simkl account plan has not been checked yet.",
      checking: "Checking the Simkl account plan\u2026",
      checkingLast: "Checking\u2026 Last known plan: {plan} \xB7 checked: {date}",
      value: "Plan: {plan} \xB7 checked: {date}",
      stale: "Could not refresh. Last known plan: {plan} \xB7 checked: {date}",
      unavailable: "Could not retrieve the Simkl account status."
    },
    ru: {
      notConnected: "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u0435 Simkl, \u0447\u0442\u043E\u0431\u044B \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0442\u0430\u0440\u0438\u0444 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430.",
      unknown: "\u0422\u0430\u0440\u0438\u0444 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 Simkl \u0435\u0449\u0451 \u043D\u0435 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D.",
      checking: "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u044E \u0442\u0430\u0440\u0438\u0444 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 Simkl\u2026",
      checkingLast: "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u044E\u2026 \u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435: {plan} \xB7 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E: {date}",
      value: "\u0422\u0430\u0440\u0438\u0444: {plan} \xB7 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E: {date}",
      stale: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C. \u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435: {plan} \xB7 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E: {date}",
      unavailable: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0441\u0442\u0430\u0442\u0443\u0441 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 Simkl."
    }
  };
  var SETTINGS_COMPONENT_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M7.2 7.1A7 7 0 0 1 19 8.5l1.1 1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M20.1 5.8v3.9h-3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.8 16.9A7 7 0 0 1 5 15.5l-1.1-1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.9 18.2v-3.9h3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.7 11h6.6M8.7 13.5h4.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  function settingsComponentName(version, baseName = "Lampa Sync") {
    const current = String(version || "").trim();
    return current ? `${baseName} \xB7 ${current}` : baseName;
  }
  function accountStatusDescription({
    accountStatus = null,
    connected = false,
    loading = false,
    error = false,
    language = "en",
    formatDate = (value) => String(value || "")
  } = {}) {
    const text = ACCOUNT_TEXT[language === "ru" ? "ru" : "en"];
    if (!connected) return text.notConnected;
    const plan = String((accountStatus == null ? void 0 : accountStatus.plan) || "").toUpperCase();
    const dateValue = String((accountStatus == null ? void 0 : accountStatus.checked_at) || "");
    const date = dateValue ? String(formatDate(dateValue) || dateValue) : "";
    const validPlan = ["FREE", "PRO", "VIP"].includes(plan);
    const lastKnown = validPlan && date ? { plan, date } : null;
    if (loading) {
      return lastKnown ? text.checkingLast.replace("{plan}", lastKnown.plan).replace("{date}", lastKnown.date) : text.checking;
    }
    if (error) {
      return lastKnown ? text.stale.replace("{plan}", lastKnown.plan).replace("{date}", lastKnown.date) : text.unavailable;
    }
    if (!lastKnown) return text.unknown;
    return text.value.replace("{plan}", lastKnown.plan).replace("{date}", lastKnown.date);
  }
  var RATE_LIMIT_TEXT = {
    en: {
      notConnected: "Connect Simkl to read the API quota.",
      waiting: "Waiting for Simkl rate-limit headers. They may be absent on the first request after authorization or on cached responses.",
      value: "Daily AUTH V2 quota (429 user_limit_exceeded): {used} / {limit} used \xB7 {remaining} left \xB7 updated {time} \xB7 API usage totals are separate \xB7 resets in {reset} (New York)"
    },
    ru: {
      notConnected: "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u0435 Simkl, \u0447\u0442\u043E\u0431\u044B \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435 \u043E \u043A\u0432\u043E\u0442\u0435 API.",
      waiting: "\u041E\u0436\u0438\u0434\u0430\u044E \u0437\u0430\u0433\u043E\u043B\u043E\u0432\u043A\u0438 \u043B\u0438\u043C\u0438\u0442\u0430 Simkl. \u0418\u0445 \u043C\u043E\u0436\u0435\u0442 \u043D\u0435 \u0431\u044B\u0442\u044C \u0432 \u043F\u0435\u0440\u0432\u043E\u043C \u0437\u0430\u043F\u0440\u043E\u0441\u0435 \u043F\u043E\u0441\u043B\u0435 \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438 \u0438 \u0432 \u043E\u0442\u0432\u0435\u0442\u0430\u0445 \u0438\u0437 \u043A\u044D\u0448\u0430.",
      value: "\u0414\u043D\u0435\u0432\u043D\u0430\u044F \u043A\u0432\u043E\u0442\u0430 AUTH V2 (429 user_limit_exceeded): {used} / {limit} \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u043E \xB7 \u043E\u0441\u0442\u0430\u043B\u043E\u0441\u044C {remaining} \xB7 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E {time} \xB7 \u043E\u0431\u0449\u0430\u044F \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0430 API usage \u2014 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u0441\u0447\u0451\u0442\u0447\u0438\u043A \xB7 \u0441\u0431\u0440\u043E\u0441 \u0447\u0435\u0440\u0435\u0437 {reset} (\u041D\u044C\u044E-\u0419\u043E\u0440\u043A)"
    }
  };
  function rateLimitDescription({
    rateLimitStatus = null,
    connected = false,
    now = Date.now(),
    language = "en",
    formatTime = (value) => new Date(value).toLocaleTimeString()
  } = {}) {
    const text = RATE_LIMIT_TEXT[language === "ru" ? "ru" : "en"];
    if (!connected) return text.notConnected;
    const limit = Number(rateLimitStatus == null ? void 0 : rateLimitStatus.limit);
    const remaining = Number(rateLimitStatus == null ? void 0 : rateLimitStatus.remaining);
    const observedAt = Number(rateLimitStatus == null ? void 0 : rateLimitStatus.observedAt);
    const resetAt = Number(rateLimitStatus == null ? void 0 : rateLimitStatus.resetAt);
    if (!Number.isSafeInteger(limit) || limit <= 0 || !Number.isSafeInteger(remaining) || remaining < 0 || remaining > limit || !Number.isFinite(observedAt) || !Number.isFinite(resetAt) || resetAt <= now) {
      return text.waiting;
    }
    const totalMinutes = Math.max(1, Math.ceil((resetAt - now) / 6e4));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    let reset;
    if (language === "ru") {
      reset = hours > 0 ? `${hours} \u0447 ${minutes} \u043C\u0438\u043D` : `${minutes} \u043C\u0438\u043D`;
    } else {
      reset = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
    }
    const locale = language === "ru" ? "ru-RU" : "en-US";
    const used = limit - remaining;
    const formattedLimit = new Intl.NumberFormat(locale).format(limit);
    const formattedUsed = new Intl.NumberFormat(locale).format(used);
    const formattedRemaining = new Intl.NumberFormat(locale).format(remaining);
    const updatedAt = String(formatTime(observedAt) || "");
    return text.value.replace("{used}", formattedUsed).replace("{limit}", formattedLimit).replace("{remaining}", formattedRemaining).replace("{time}", updatedAt).replace("{reset}", reset);
  }

  // src/ui/settings-ui.js
  var TEXT = {
    en: {
      component: "Lampa Sync",
      accountPage: "Simkl account",
      playbackPage: "Playback",
      openAccount: "Simkl account",
      openPlayback: "Playback",
      clientId: "Simkl Client ID",
      clientIdDesc: "Public Client ID for Simkl AUTH V2.",
      unset: "Not set",
      saveClient: "Set / change Client ID",
      connect: "Connect Simkl",
      connectDesc: "Device Authorization (AUTH V2).",
      remember: "Remember authorization",
      rememberDesc: "Store only the refresh token in Lampa Storage to restore the connection after a restart. WARNING: other Lampa plugins running in the same app may be able to read the refresh token from the shared Lampa Storage. Enable this setting only on a trusted device.",
      disconnect: "Disconnect Simkl",
      account: "Simkl subscription",
      accountMissing: "Not connected",
      notConnected: "Simkl is not connected.",
      accountRefreshSuccess: "Simkl account status updated.",
      refreshAccount: "Refresh account status",
      apiQuota: "Simkl API quota",
      scrobble: "Playback scrobbling",
      scrobbleDesc: "Send playback start, pause and stop to Simkl.",
      autoWatching: "Add new shows to Watching",
      autoWatchingDesc: "When playback starts, add a show to Watching only if it is absent from both Simkl Shows and Anime. Existing statuses are left unchanged.",
      threshold: "Completion threshold",
      thresholdDesc: "Simkl start/stop min_progress threshold.",
      connecting: "Requesting a device code\u2026",
      authIntro: "Open the Simkl page and enter this code. Keep Lampa open until authorization completes.",
      authWaiting: "Waiting for authorization\u2026",
      copyCode: "Copy code",
      copyUrl: "Copy link",
      open: "Open Simkl",
      cancel: "Cancel",
      connected: "Simkl connected.",
      disconnected: "Simkl disconnected.",
      connectFailed: "Simkl authorization failed: ",
      copied: "Copied.",
      copyFailed: "Could not copy.",
      accountRefreshFailed: "Could not refresh Simkl account: ",
      expired: "The device code expired. Start again.",
      denied: "Authorization was denied.",
      authCancelled: "Authorization cancelled."
    },
    ru: {
      component: "Lampa Sync",
      accountPage: "\u0410\u043A\u043A\u0430\u0443\u043D\u0442 Simkl",
      playbackPage: "\u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435",
      openAccount: "\u0410\u043A\u043A\u0430\u0443\u043D\u0442 Simkl",
      openPlayback: "\u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435",
      clientId: "Simkl Client ID",
      clientIdDesc: "\u041F\u0443\u0431\u043B\u0438\u0447\u043D\u044B\u0439 Client ID \u0434\u043B\u044F Simkl AUTH V2.",
      unset: "\u041D\u0435 \u0437\u0430\u0434\u0430\u043D",
      saveClient: "\u0423\u043A\u0430\u0437\u0430\u0442\u044C / \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C Client ID",
      connect: "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C Simkl",
      connectDesc: "Device Authorization (AUTH V2).",
      remember: "\u0417\u0430\u043F\u043E\u043C\u0438\u043D\u0430\u0442\u044C \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u044E",
      rememberDesc: "\u0421\u043E\u0445\u0440\u0430\u043D\u044F\u0442\u044C \u0442\u043E\u043B\u044C\u043A\u043E refresh token \u0432 Lampa Storage, \u0447\u0442\u043E\u0431\u044B \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0442\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043F\u043E\u0441\u043B\u0435 \u043F\u0435\u0440\u0435\u0437\u0430\u043F\u0443\u0441\u043A\u0430. \u0412\u041D\u0418\u041C\u0410\u041D\u0418\u0415: \u0434\u0440\u0443\u0433\u0438\u0435 \u043F\u043B\u0430\u0433\u0438\u043D\u044B Lampa, \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0449\u0438\u0435 \u0432 \u0442\u043E\u043C \u0436\u0435 \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u0438, \u043F\u043E\u0442\u0435\u043D\u0446\u0438\u0430\u043B\u044C\u043D\u043E \u043C\u043E\u0433\u0443\u0442 \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C refresh token \u0438\u0437 \u043E\u0431\u0449\u0435\u0433\u043E Lampa Storage. \u0412\u043A\u043B\u044E\u0447\u0430\u0439\u0442\u0435 \u044D\u0442\u0443 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0443 \u0442\u043E\u043B\u044C\u043A\u043E \u043D\u0430 \u0434\u043E\u0432\u0435\u0440\u0435\u043D\u043D\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435.",
      disconnect: "\u041E\u0442\u043A\u043B\u044E\u0447\u0438\u0442\u044C Simkl",
      account: "\u041F\u043E\u0434\u043F\u0438\u0441\u043A\u0430 Simkl",
      accountMissing: "\u041D\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D",
      notConnected: "Simkl \u043D\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D.",
      accountRefreshSuccess: "\u0421\u0442\u0430\u0442\u0443\u0441 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 Simkl \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D.",
      refreshAccount: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0441\u0442\u0430\u0442\u0443\u0441 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430",
      apiQuota: "\u041A\u0432\u043E\u0442\u0430 Simkl API",
      scrobble: "\u041E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u0432 Simkl",
      scrobbleDesc: "\u041F\u0435\u0440\u0435\u0434\u0430\u0432\u0430\u0442\u044C \u043D\u0430\u0447\u0430\u043B\u043E, \u043F\u0430\u0443\u0437\u0443 \u0438 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u0435 \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u044F.",
      autoWatching: "\u0414\u043E\u0431\u0430\u0432\u043B\u044F\u0442\u044C \u043D\u043E\u0432\u044B\u0435 \u0441\u0435\u0440\u0438\u0430\u043B\u044B \u0432 Watching",
      autoWatchingDesc: "\u041F\u0440\u0438 \u043F\u0435\u0440\u0432\u043E\u043C \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0438 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u0442\u044C \u0441\u0435\u0440\u0438\u0430\u043B \u0432 Watching, \u0442\u043E\u043B\u044C\u043A\u043E \u0435\u0441\u043B\u0438 \u0435\u0433\u043E \u043D\u0435\u0442 \u043D\u0438 \u0432 Shows, \u043D\u0438 \u0432 Anime Simkl. \u0421\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0435 \u0441\u0442\u0430\u0442\u0443\u0441\u044B \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F.",
      threshold: "\u041F\u043E\u0440\u043E\u0433 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F",
      thresholdDesc: "\u041F\u043E\u0440\u043E\u0433 min_progress \u0434\u043B\u044F start/stop \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u0432 Simkl.",
      connecting: "\u0417\u0430\u043F\u0440\u0430\u0448\u0438\u0432\u0430\u044E \u043A\u043E\u0434 \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438\u2026",
      authIntro: "\u041E\u0442\u043A\u0440\u043E\u0439 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 Simkl \u0438 \u0432\u0432\u0435\u0434\u0438 \u044D\u0442\u043E\u0442 \u043A\u043E\u0434. \u041D\u0435 \u0437\u0430\u043A\u0440\u044B\u0432\u0430\u0439 Lampa \u0434\u043E \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438.",
      authWaiting: "\u041E\u0436\u0438\u0434\u0430\u043D\u0438\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F\u2026",
      copyCode: "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043A\u043E\u0434",
      copyUrl: "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443",
      open: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C Simkl",
      cancel: "\u041E\u0442\u043C\u0435\u043D\u0430",
      connected: "Simkl \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D.",
      disconnected: "Simkl \u043E\u0442\u043A\u043B\u044E\u0447\u0451\u043D.",
      connectFailed: "\u041E\u0448\u0438\u0431\u043A\u0430 \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438 Simkl: ",
      copied: "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E.",
      copyFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C.",
      accountRefreshFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0430\u043A\u043A\u0430\u0443\u043D\u0442 Simkl: ",
      expired: "\u0421\u0440\u043E\u043A \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u043A\u043E\u0434\u0430 \u0438\u0441\u0442\u0451\u043A. \u041D\u0430\u0447\u043D\u0438 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0437\u0430\u043D\u043E\u0432\u043E.",
      denied: "\u0410\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u044F \u043E\u0442\u043A\u043B\u043E\u043D\u0435\u043D\u0430.",
      authCancelled: "\u0410\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u044F \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u0430."
    }
  };
  var COMPONENT = "lampa_sync_settings";
  var ACCOUNT_COMPONENT = "lampa_sync_settings_account";
  var PLAYBACK_COMPONENT = "lampa_sync_settings_playback";
  var RETIRED_WATCHLIST_COMPONENT = "lampa_sync_settings_watchlist";
  var KEYS = {
    remember: "lampa_sync_remember_auth",
    scrobble: "lampa_sync_scrobble_enabled",
    autoWatching: "lampa_sync_auto_add_show_watching",
    threshold: "lampa_sync_scrobble_completion_percent"
  };
  function createSettingsUI({ Lampa, root = typeof window !== "undefined" ? window : null, storage, getRuntime, logger = null } = {}) {
    if (!storage || typeof getRuntime !== "function") {
      return Object.freeze({ id: "settings-ui", start() {
        return false;
      }, stop() {
      }, available: false });
    }
    const $ = root.jQuery || root.$;
    let started = false;
    let clientIdValue = null;
    let accountItem = null;
    let rateLimitItem = null;
    let rateLimitTimer = null;
    let accountStatusLoading = false;
    let accountStatusError = false;
    let authModalOpen = false;
    let activeModalContent = null;
    let authSession = null;
    let activeModalSession = null;
    let activeModalController = null;
    function t(key) {
      var _a, _b;
      let language = "en";
      try {
        language = String(((_b = (_a = Lampa.Storage) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "language", "en")) || "en").toLowerCase().split(/[-_]/)[0];
      } catch {
      }
      return TEXT[language === "ru" ? "ru" : "en"][key] || TEXT.en[key] || key;
    }
    function notify(message) {
      var _a, _b, _c, _d;
      try {
        if (typeof ((_a = Lampa.Noty) == null ? void 0 : _a.show) === "function") Lampa.Noty.show(message);
        else if (typeof ((_b = Lampa.Notice) == null ? void 0 : _b.show) === "function") Lampa.Notice.show(message);
        else (_d = (_c = root.console) == null ? void 0 : _c.info) == null ? void 0 : _d.call(_c, "[Lampa Sync]", message);
      } catch {
      }
    }
    function log(level, event, details = {}) {
      var _a;
      (_a = logger == null ? void 0 : logger[level]) == null ? void 0 : _a.call(logger, "settings." + event, details);
    }
    function formatCheckedAt(value) {
      var _a, _b;
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return String(value || "");
      try {
        const parsed = (_b = (_a = Lampa.Utils) == null ? void 0 : _a.parseTime) == null ? void 0 : _b.call(_a, date.getTime());
        if (parsed == null ? void 0 : parsed.briefly) return parsed.briefly;
      } catch {
      }
      return date.toLocaleString();
    }
    function accountDescription() {
      var _a, _b, _c;
      const state = (_a = getRuntime()) == null ? void 0 : _a.getState();
      return accountStatusDescription({
        accountStatus: state == null ? void 0 : state.accountStatus,
        connected: Boolean(state == null ? void 0 : state.connected),
        loading: accountStatusLoading,
        error: accountStatusError,
        language: String(((_c = (_b = Lampa.Storage) == null ? void 0 : _b.get) == null ? void 0 : _c.call(_b, "language", "en")) || "en").toLowerCase().split(/[-_]/)[0],
        formatDate: formatCheckedAt
      });
    }
    function renderClientId(item) {
      var _a, _b;
      if (!$ || !(item == null ? void 0 : item.append)) return;
      clientIdValue = $('<div class="settings-param__value"></div>');
      clientIdValue.text(((_b = (_a = getRuntime()) == null ? void 0 : _a.getSettings()) == null ? void 0 : _b.clientId) || t("unset"));
      item.append(clientIdValue);
    }
    function updateClientId() {
      var _a, _b, _c;
      (_c = clientIdValue == null ? void 0 : clientIdValue.text) == null ? void 0 : _c.call(clientIdValue, ((_b = (_a = getRuntime()) == null ? void 0 : _a.getSettings()) == null ? void 0 : _b.clientId) || t("unset"));
    }
    function renderAccount(item) {
      var _a;
      if (!$ || !(item == null ? void 0 : item.find)) return;
      accountItem = item;
      (_a = item.removeClass) == null ? void 0 : _a.call(item, "selector");
      item.find(".settings-param__descr").text(accountDescription());
    }
    function updateAccount() {
      if (accountItem == null ? void 0 : accountItem.length) accountItem.find(".settings-param__descr").text(accountDescription());
    }
    function formatRateLimitTime(value) {
      var _a, _b, _c, _d;
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return "";
      try {
        const parsed = (_b = (_a = Lampa.Utils) == null ? void 0 : _a.parseTime) == null ? void 0 : _b.call(_a, date.getTime());
        if (parsed == null ? void 0 : parsed.briefly) return parsed.briefly;
      } catch {
      }
      const language = String(((_d = (_c = Lampa.Storage) == null ? void 0 : _c.get) == null ? void 0 : _d.call(_c, "language", "en")) || "en").toLowerCase().split(/[-_]/)[0];
      return date.toLocaleTimeString(language === "ru" ? "ru-RU" : "en-US", {
        hour: "2-digit",
        minute: "2-digit"
      });
    }
    function rateLimitDescriptionText() {
      var _a, _b, _c;
      const state = (_a = getRuntime()) == null ? void 0 : _a.getState();
      const language = String(((_c = (_b = Lampa.Storage) == null ? void 0 : _b.get) == null ? void 0 : _c.call(_b, "language", "en")) || "en").toLowerCase().split(/[-_]/)[0];
      return rateLimitDescription({
        rateLimitStatus: state == null ? void 0 : state.rateLimitStatus,
        connected: Boolean(state == null ? void 0 : state.connected),
        language,
        now: Date.now(),
        formatTime: formatRateLimitTime
      });
    }
    function renderRateLimit(item) {
      var _a;
      if (!$ || !(item == null ? void 0 : item.find)) return;
      rateLimitItem = item;
      (_a = item.removeClass) == null ? void 0 : _a.call(item, "selector");
      item.find(".settings-param__descr").text(rateLimitDescriptionText());
    }
    function updateRateLimit() {
      if (rateLimitItem == null ? void 0 : rateLimitItem.length) {
        rateLimitItem.find(".settings-param__descr").text(rateLimitDescriptionText());
      }
    }
    function editClientId() {
      var _a, _b, _c;
      if (!((_a = Lampa.Input) == null ? void 0 : _a.edit)) {
        notify(t("copyFailed"));
        return;
      }
      Lampa.Input.edit({
        title: t("clientId"),
        value: ((_c = (_b = getRuntime()) == null ? void 0 : _b.getSettings()) == null ? void 0 : _c.clientId) || "",
        free: true,
        nosave: true,
        nomic: true,
        confirmOnly: true
      }, (value) => {
        try {
          getRuntime().setClientId(String(value || "").trim());
          updateClientId();
          updateAccount();
        } catch (error) {
          notify(String((error == null ? void 0 : error.message) || error));
        }
      });
    }
    async function copyValue(value) {
      var _a;
      try {
        if ((_a = Lampa.Utils) == null ? void 0 : _a.copyTextToClipboard) {
          Lampa.Utils.copyTextToClipboard(value, () => notify(t("copied")), () => notify(t("copyFailed")));
          return;
        }
        await root.navigator.clipboard.writeText(value);
        notify(t("copied"));
      } catch {
        notify(t("copyFailed"));
      }
    }
    function captureActiveController() {
      var _a, _b;
      try {
        const active = (_b = (_a = Lampa.Controller) == null ? void 0 : _a.enabled) == null ? void 0 : _b.call(_a);
        const name = typeof active === "string" ? active : active == null ? void 0 : active.name;
        return typeof name === "string" && name ? name : null;
      } catch {
        return null;
      }
    }
    function closeAuthModal(session) {
      var _a, _b, _c;
      if (!session || session !== activeModalSession) return;
      authModalOpen = false;
      activeModalContent = null;
      try {
        (_b = (_a = Lampa.Modal) == null ? void 0 : _a.close) == null ? void 0 : _b.call(_a);
      } catch {
      }
      const controller = activeModalController;
      activeModalSession = null;
      activeModalController = null;
      if (controller && typeof ((_c = Lampa.Controller) == null ? void 0 : _c.toggle) === "function") {
        try {
          Lampa.Controller.toggle(controller);
        } catch {
        }
      }
    }
    function cancelAuthorization(session = authSession) {
      var _a, _b;
      if (!session || authSession !== session || session.cancelled || session.finished || !authModalOpen || activeModalSession !== session) return;
      session.cancelled = true;
      authSession = null;
      (_b = (_a = getRuntime()) == null ? void 0 : _a.cancelDeviceAuthorization) == null ? void 0 : _b.call(_a);
      closeAuthModal(session);
      notify(t("authCancelled"));
    }
    function showDeviceCode(device, session) {
      var _a;
      if (!((_a = Lampa.Modal) == null ? void 0 : _a.open) || !$) throw new Error("Lampa Modal is unavailable");
      if (authSession !== session || session.cancelled) return false;
      const url = String(device.verification_uri_complete || device.verification_uri || "https://simkl.com/pin");
      const content = $('<div style="text-align:center;padding:.5em .2em"></div>');
      content.append($('<div style="line-height:1.5;margin-bottom:.8em"></div>').text(t("authIntro")));
      content.append($('<div style="overflow-wrap:anywhere;margin:.5em 0 1em"></div>').text(url));
      content.append($('<div style="font-size:.9em;opacity:.75;margin-bottom:.35em"></div>').text("Code"));
      content.append($('<div style="font-size:2em;font-weight:bold;letter-spacing:.18em;line-height:1.5;padding:.35em .5em;background:rgba(128,128,128,.18);border-radius:.35em;user-select:text"></div>').text(device.user_code));
      content.append($('<div style="font-size:.9em;opacity:.7;line-height:1.5;margin-top:.9em"></div>').text(t("authWaiting")));
      activeModalSession = session;
      activeModalController = captureActiveController();
      activeModalContent = content;
      authModalOpen = true;
      Lampa.Modal.open({
        title: t("connect"),
        html: content,
        size: "medium",
        mask: true,
        buttons: [
          { name: t("copyCode"), onSelect: () => copyValue(String(device.user_code)) },
          { name: t("copyUrl"), onSelect: () => copyValue(url) },
          { name: t("open"), onSelect: () => {
            try {
              root.open(url, "_blank");
            } catch {
              notify(t("copyFailed"));
            }
          } },
          { name: t("cancel"), onSelect: () => cancelAuthorization(session) }
        ],
        onBack: () => cancelAuthorization(session)
      });
      return true;
    }
    async function connect() {
      const runtime = getRuntime();
      if (!runtime || authSession) return;
      const session = { cancelled: false, finished: false };
      authSession = session;
      notify(t("connecting"));
      try {
        const device = await runtime.requestDeviceCode();
        if (!(device == null ? void 0 : device.device_code) || !(device == null ? void 0 : device.user_code)) throw new Error("Simkl did not return a valid device code");
        if (authSession !== session || session.cancelled) return;
        showDeviceCode(device, session);
        await runtime.pollDeviceAuthorization(device, {
          isCancelled: () => session.cancelled || authSession !== session,
          onPending: ({ slowDown }) => {
            if (slowDown && authSession === session && activeModalContent) {
              activeModalContent.find("div").last().text(t("authWaiting"));
            }
          }
        });
        if (session.cancelled || authSession !== session) return;
        session.finished = true;
        authSession = null;
        closeAuthModal(session);
        try {
          await runtime.refreshAccountStatus();
        } catch (accountError) {
          notify(t("accountRefreshFailed") + String((accountError == null ? void 0 : accountError.message) || accountError).slice(0, 180));
        }
        updateAccount();
        notify(t("connected"));
      } catch (error) {
        if (session.cancelled || authSession !== session) return;
        authSession = null;
        closeAuthModal(session);
        if ((error == null ? void 0 : error.code) === "AUTH_CANCELLED") return;
        if ((error == null ? void 0 : error.code) === "EXPIRED_TOKEN") notify(t("expired"));
        else if ((error == null ? void 0 : error.apiCode) === "access_denied") notify(t("denied"));
        else notify(t("connectFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
        log("warn", "connect_failed", {
          status: Number(error == null ? void 0 : error.status) || 0,
          code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
      }
    }
    async function refreshAccount() {
      var _a;
      try {
        const runtime = getRuntime();
        if (!((_a = runtime.getState()) == null ? void 0 : _a.connected)) {
          notify(t("notConnected"));
          return;
        }
        const status = await runtime.refreshAccountStatus();
        if (!status) {
          notify(t("notConnected"));
          return;
        }
        notify(t("accountRefreshSuccess"));
      } catch (error) {
        notify(t("accountRefreshFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
      } finally {
        updateAccount();
      }
    }
    function setAccountStatusState(state = {}) {
      accountStatusLoading = state.loading === true;
      accountStatusError = state.error === true;
      updateAccount();
    }
    function addParam(name, type, title, description, onChange = null, extra = {}) {
      const { component = COMPONENT, ...paramExtra } = extra;
      Lampa.SettingsApi.addParam({
        component,
        param: { name, type, ...paramExtra },
        field: { name: title, description: description || "" },
        ...onChange ? { onChange } : {}
      });
    }
    function openSettings(component) {
      var _a, _b;
      try {
        (_b = (_a = Lampa.Settings) == null ? void 0 : _a.create) == null ? void 0 : _b.call(_a, component, {
          onBack: () => {
            var _a2, _b2;
            return (_b2 = (_a2 = Lampa.Settings) == null ? void 0 : _a2.create) == null ? void 0 : _b2.call(_a2, COMPONENT);
          }
        });
      } catch (error) {
        log("warn", "navigation_failed", { component, message: String((error == null ? void 0 : error.message) || error).slice(0, 180) });
      }
    }
    function addNavigationParam(name, title, component) {
      addParam(name, "button", title, "", () => openSettings(component));
    }
    function start() {
      var _a, _b, _c, _d, _e, _f;
      if (started) return true;
      const settings = Lampa == null ? void 0 : Lampa.SettingsApi;
      if (!settings || typeof settings.addComponent !== "function" || typeof settings.addParam !== "function") {
        log("warn", "unavailable", { reason: "Lampa SettingsApi.addComponent/addParam unavailable" });
        try {
          (_b = (_a = Lampa == null ? void 0 : Lampa.Noty) == null ? void 0 : _a.show) == null ? void 0 : _b.call(_a, "Lampa Sync: Settings API is unavailable in this Lampa build.");
        } catch {
        }
        return false;
      }
      started = true;
      try {
        for (const component of [COMPONENT, ACCOUNT_COMPONENT, PLAYBACK_COMPONENT, RETIRED_WATCHLIST_COMPONENT]) {
          (_c = settings.removeComponent) == null ? void 0 : _c.call(settings, component);
        }
        settings.addComponent({
          component: COMPONENT,
          name: settingsComponentName((_d = getRuntime()) == null ? void 0 : _d.version, t("component")),
          icon: SETTINGS_COMPONENT_ICON
        });
        for (const component of [ACCOUNT_COMPONENT, PLAYBACK_COMPONENT]) {
          (_f = (_e = Lampa.Template) == null ? void 0 : _e.add) == null ? void 0 : _f.call(_e, "settings_" + component, "<div></div>");
        }
        addNavigationParam("lampa_sync_open_account", t("openAccount"), ACCOUNT_COMPONENT);
        addNavigationParam("lampa_sync_open_playback", t("openPlayback"), PLAYBACK_COMPONENT);
        settings.addParam({
          component: ACCOUNT_COMPONENT,
          param: { name: "lampa_sync_client_id", type: "button" },
          field: { name: t("clientId"), description: t("clientIdDesc") },
          onRender: renderClientId,
          onChange: editClientId
        });
        addParam("lampa_sync_connect", "button", t("connect"), t("connectDesc"), connect, { component: ACCOUNT_COMPONENT });
        settings.addParam({
          component: ACCOUNT_COMPONENT,
          param: { name: "lampa_sync_account_status", type: "static", default: false },
          field: { name: t("account"), description: " " },
          onRender: renderAccount
        });
        settings.addParam({
          component: ACCOUNT_COMPONENT,
          param: { name: "lampa_sync_api_quota", type: "static", default: false },
          field: { name: t("apiQuota"), description: " " },
          onRender: renderRateLimit
        });
        addParam("lampa_sync_refresh_account", "button", t("refreshAccount"), "", refreshAccount, { component: ACCOUNT_COMPONENT });
        addParam(KEYS.remember, "trigger", t("remember"), t("rememberDesc"), (value) => {
          const enabled = value === true || value === "true";
          getRuntime().setRememberAuthorization(enabled);
        }, { default: false, component: ACCOUNT_COMPONENT });
        addParam("lampa_sync_disconnect", "button", t("disconnect"), "", () => {
          getRuntime().disconnect();
          setAccountStatusState({ loading: false, error: false });
          updateAccount();
          notify(t("disconnected"));
        }, { component: ACCOUNT_COMPONENT });
        addParam(KEYS.scrobble, "trigger", t("scrobble"), t("scrobbleDesc"), (value) => {
          const enabled = value === true || value === "true";
          if (enabled && !getRuntime().getState().connected) {
            storage.set(KEYS.scrobble, false);
            notify(t("connect"));
            return;
          }
          storage.set(KEYS.scrobble, enabled);
        }, { default: false, component: PLAYBACK_COMPONENT });
        addParam(KEYS.autoWatching, "trigger", t("autoWatching"), t("autoWatchingDesc"), (value) => {
          storage.set(KEYS.autoWatching, value === true || value === "true");
        }, { default: true, component: PLAYBACK_COMPONENT });
        addParam(KEYS.threshold, "select", t("threshold"), t("thresholdDesc"), null, {
          values: { 50: "50%", 60: "60%", 70: "70%", 80: "80%", 85: "85%", 90: "90%", 95: "95%", 100: "100%" },
          default: 80,
          component: PLAYBACK_COMPONENT
        });
        if (typeof (root == null ? void 0 : root.setInterval) === "function") {
          rateLimitTimer = root.setInterval(updateRateLimit, 6e4);
        }
      } catch (error) {
        started = false;
        log("error", "registration_failed", { message: String((error == null ? void 0 : error.message) || error).slice(0, 180) });
        throw error;
      }
    }
    function stop() {
      var _a, _b;
      if (!started) return;
      if (authModalOpen) cancelAuthorization();
      for (const component of [COMPONENT, ACCOUNT_COMPONENT, PLAYBACK_COMPONENT, RETIRED_WATCHLIST_COMPONENT]) {
        try {
          (_b = (_a = Lampa.SettingsApi).removeComponent) == null ? void 0 : _b.call(_a, component);
        } catch {
        }
      }
      accountItem = null;
      rateLimitItem = null;
      if (rateLimitTimer !== null && typeof (root == null ? void 0 : root.clearInterval) === "function") {
        root.clearInterval(rateLimitTimer);
      }
      rateLimitTimer = null;
      started = false;
    }
    return Object.freeze({ id: "settings-ui", start, stop, updateAccount, updateRateLimit, setAccountStatusState, available: true });
  }

  // src/sync/sync-engine.js
  function createSyncEngine({ provider, modules = [], logger = null } = {}) {
    const activeProvider = assertProvider(provider);
    const registered = /* @__PURE__ */ new Map();
    const startedModules = [];
    let started = false;
    let transition = null;
    for (const module of modules) {
      if (!module || typeof module.id !== "string" || typeof module.start !== "function") {
        throw new TypeError("Every feature module must expose id and start()");
      }
      if (registered.has(module.id)) throw new Error("Duplicate feature module: " + module.id);
      registered.set(module.id, module);
    }
    async function stopStartedModules() {
      var _a, _b;
      const errors = [];
      for (const module of startedModules.splice(0).reverse()) {
        if (typeof module.stop !== "function") continue;
        try {
          await module.stop();
          (_a = logger == null ? void 0 : logger.info) == null ? void 0 : _a.call(logger, "feature_stopped", { id: module.id, provider: activeProvider.id });
        } catch (error) {
          errors.push({ id: module.id, message: (error == null ? void 0 : error.message) || "unknown" });
          (_b = logger == null ? void 0 : logger.error) == null ? void 0 : _b.call(logger, "feature_stop_failed", { id: module.id, message: (error == null ? void 0 : error.message) || "unknown" });
        }
      }
      started = false;
      return errors;
    }
    return Object.freeze({
      provider: activeProvider,
      async start(context = {}) {
        if (started) return;
        if (transition) return transition;
        transition = (async () => {
          var _a, _b, _c;
          let currentModule = null;
          try {
            for (const module of registered.values()) {
              currentModule = module;
              await module.start({ ...context, provider: activeProvider });
              startedModules.push(module);
              (_a = logger == null ? void 0 : logger.info) == null ? void 0 : _a.call(logger, "feature_started", { id: module.id, provider: activeProvider.id });
            }
            started = true;
          } catch (error) {
            (_b = logger == null ? void 0 : logger.error) == null ? void 0 : _b.call(logger, "feature_start_failed", { id: (currentModule == null ? void 0 : currentModule.id) || "unknown", message: (error == null ? void 0 : error.message) || "unknown" });
            const cleanupErrors = await stopStartedModules();
            if (cleanupErrors.length) {
              (_c = logger == null ? void 0 : logger.error) == null ? void 0 : _c.call(logger, "feature_start_cleanup_failed", { count: cleanupErrors.length });
            }
            throw error;
          } finally {
            transition = null;
          }
        })();
        return transition;
      },
      async stop() {
        if (transition) await transition;
        if (!started && !startedModules.length) return;
        const errors = await stopStartedModules();
        if (errors.length) {
          const error = new Error("One or more feature modules failed to stop");
          error.code = "FEATURE_STOP_FAILED";
          error.failures = errors;
          throw error;
        }
      },
      listModules() {
        return [...registered.keys()];
      },
      isStarted() {
        return started;
      },
      getStartedModules() {
        return startedModules.map((module) => module.id);
      }
    });
  }

  // src/runtime/create-runtime.js
  var DEBUG_LOG_STORAGE_KEY = "lampa_sync_debug_log_v1";
  function sanitizeDebugValue(value, key = "", depth = 0) {
    if (/(?:access|refresh)?_?token|authorization|client.?id|account.?id|password|cookie|secret/i.test(key)) return "[redacted]";
    if (/(?:url|uri|src|stream|playlist)/i.test(key)) return "[redacted]";
    if (typeof value === "string") return value.replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]").slice(0, 320);
    if (value === null || typeof value === "undefined" || typeof value === "number" || typeof value === "boolean") return value;
    if (depth >= 6) return Array.isArray(value) ? { type: "array", length: value.length } : { type: "object", keys: Object.keys(value).slice(0, 60) };
    if (Array.isArray(value)) return value.slice(0, 30).map((item) => sanitizeDebugValue(item, "", depth + 1));
    if (typeof value !== "object") return String(value).slice(0, 160);
    return Object.fromEntries(Object.entries(value).slice(0, 60).map(([childKey, childValue]) => [childKey, sanitizeDebugValue(childValue, childKey, depth + 1)]));
  }
  function createDebugSink(root) {
    var _a, _b, _c;
    let fs = null;
    let filePath = "";
    try {
      const nodeRequire = typeof (root == null ? void 0 : root.require) === "function" ? root.require : typeof __require === "function" ? __require : null;
      if (nodeRequire) {
        fs = nodeRequire("fs");
        const path = nodeRequire("path");
        const cwd = (_b = (_a = root == null ? void 0 : root.process) == null ? void 0 : _a.cwd) == null ? void 0 : _b.call(_a);
        if (cwd) {
          filePath = path.join(cwd, "lampa-sync-debug.jsonl");
          fs.writeFileSync(filePath, "", "utf8");
        } else fs = null;
      }
    } catch {
      fs = null;
      filePath = "";
    }
    const buffer = [];
    try {
      (_c = root == null ? void 0 : root.localStorage) == null ? void 0 : _c.setItem(DEBUG_LOG_STORAGE_KEY, "[]");
    } catch {
    }
    const sink = (entry) => {
      var _a2, _b2, _c2;
      const safeEntry = sanitizeDebugValue(entry);
      const line = JSON.stringify(safeEntry);
      if (fs && filePath) {
        try {
          fs.appendFileSync(filePath, line + "\n", "utf8");
        } catch {
        }
      }
      try {
        buffer.push(safeEntry);
        while (buffer.length > 500 || JSON.stringify(buffer).length > 75e4) buffer.shift();
        (_a2 = root == null ? void 0 : root.localStorage) == null ? void 0 : _a2.setItem(DEBUG_LOG_STORAGE_KEY, JSON.stringify(buffer));
      } catch {
      }
      const method = safeEntry.level === "error" ? "error" : safeEntry.level === "warn" ? "warn" : safeEntry.level === "debug" ? "debug" : "info";
      try {
        (_c2 = (_b2 = root == null ? void 0 : root.console) == null ? void 0 : _b2[method]) == null ? void 0 : _c2.call(_b2, "[Lampa Sync Debug]", safeEntry);
      } catch {
      }
    };
    sink.target = filePath || "localStorage";
    return sink;
  }
  function createRuntime({
    Lampa,
    root = typeof window !== "undefined" ? window : null,
    logger = null,
    requestGovernor = null,
    fetchImpl = ((_a) => (_a = root == null ? void 0 : root.fetch) == null ? void 0 : _a.bind(root))(),
    debug = false
  } = {}) {
    if (!(Lampa == null ? void 0 : Lampa.Storage)) throw new TypeError("Lampa.Storage is required");
    const debugSink = debug ? createDebugSink(root) : null;
    const runtimeLogger = logger || (debug ? createLogger({ debug: true, sink: debugSink }) : createLogger());
    if (debug) runtimeLogger.info("debug_log_ready", { target: (debugSink == null ? void 0 : debugSink.target) || "console" });
    const storage = createStorageAdapter(Lampa.Storage, (root == null ? void 0 : root.localStorage) || null);
    const governor = requestGovernor || createRequestGovernor();
    let rateLimitStatus = null;
    let settingsUI = null;
    let auth = null;
    const http = createHttpTransport({
      baseUrl: "https://api.simkl.com",
      fetchImpl,
      onRateLimit(snapshot) {
        var _a2;
        if (!(auth == null ? void 0 : auth.isConnected())) return;
        const observedAt = Number(snapshot.observedAt) || Date.now();
        const retryAfterMs = Number(snapshot.retryAfterMs);
        rateLimitStatus = {
          limit: snapshot.limit,
          remaining: snapshot.remaining,
          observedAt,
          resetAt: Number.isFinite(retryAfterMs) && retryAfterMs > 0 ? observedAt + retryAfterMs : nextSimklQuotaResetAt(observedAt)
        };
        (_a2 = settingsUI == null ? void 0 : settingsUI.updateRateLimit) == null ? void 0 : _a2.call(settingsUI);
      }
    });
    auth = createSimklAuthAdapter({ storage, http });
    const provider = createSimklProviderAdapter({ http, auth, governor });
    const account = createSimklAccountService({ auth, provider });
    const library = createSimklLibraryRepository({ provider, storage });
    const cardContext = createCardContextAdapter();
    const playback = createPlaybackAdapter({ Lampa });
    const playbackNormalizer = createPlaybackNormalizer({ Lampa });
    const scrobbling = createScrobblingFeature({
      Lampa,
      provider,
      library,
      storage,
      cardContext,
      playback,
      playbackNormalizer,
      logger: runtimeLogger
    });
    const syncEngine = createSyncEngine({ provider, modules: [scrobbling], logger: runtimeLogger });
    let started = false;
    let startupState = "not-started";
    let authRestoreState = "not-attempted";
    async function refreshAccountStatus() {
      var _a2, _b, _c, _d;
      if (!provider.isConnected()) {
        (_a2 = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _a2.call(settingsUI, { loading: false, error: false });
        return null;
      }
      (_b = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _b.call(settingsUI, { loading: true, error: false });
      try {
        const status = await account.refresh();
        (_c = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _c.call(settingsUI, { loading: false, error: false });
        return status;
      } catch (error) {
        (_d = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _d.call(settingsUI, { loading: false, error: true });
        throw error;
      }
    }
    const api = Object.freeze({
      name: "Lampa Sync",
      version: LAMPA_SYNC_VERSION,
      getState() {
        return Object.freeze({
          started,
          state: startupState,
          provider: provider.id,
          connected: provider.isConnected(),
          accountId: account.getAccountId() || null,
          accountStatus: account.getStatus(),
          rateLimitStatus: provider.isConnected() && rateLimitStatus ? { ...rateLimitStatus } : null,
          authRestoreState
        });
      },
      getCapabilities() {
        return provider.capabilities;
      },
      getSettings() {
        return Object.freeze({
          clientId: auth.getClientId(),
          rememberAuthorization: auth.rememberEnabled(),
          scrobblingEnabled: storage.get("lampa_sync_scrobble_enabled", false) === true,
          completionPercent: Number(storage.get("lampa_sync_scrobble_completion_percent", 80))
        });
      },
      setClientId(value) {
        var _a2;
        const previous = auth.getClientId();
        const next = auth.setClientId(value);
        if (previous !== next) {
          rateLimitStatus = null;
          (_a2 = settingsUI == null ? void 0 : settingsUI.updateRateLimit) == null ? void 0 : _a2.call(settingsUI);
        }
        return next;
      },
      setRememberAuthorization(enabled) {
        return auth.setRememberEnabled(enabled);
      },
      requestDeviceCode() {
        return auth.requestDeviceCode();
      },
      pollDeviceAuthorization(device, options) {
        return auth.pollDeviceAuthorization(device, options);
      },
      cancelDeviceAuthorization() {
        auth.cancelDeviceAuthorization();
      },
      async exchangeDeviceCode(deviceCode) {
        var _a2, _b;
        rateLimitStatus = null;
        (_a2 = settingsUI == null ? void 0 : settingsUI.updateRateLimit) == null ? void 0 : _a2.call(settingsUI);
        await auth.exchangeDeviceCode(deviceCode);
        await refreshAccountStatus();
        (_b = settingsUI == null ? void 0 : settingsUI.updateAccount) == null ? void 0 : _b.call(settingsUI);
        return api.getState();
      },
      refreshAccountStatus,
      disconnect() {
        var _a2;
        auth.disconnect();
        rateLimitStatus = null;
        (_a2 = settingsUI == null ? void 0 : settingsUI.updateRateLimit) == null ? void 0 : _a2.call(settingsUI);
        return api.getState();
      }
    });
    settingsUI = createSettingsUI({
      Lampa,
      root,
      storage,
      getRuntime: () => api,
      logger: runtimeLogger
    });
    async function start() {
      var _a2, _b, _c, _d;
      if (started) return api.getState();
      startupState = "registering-settings";
      try {
        settingsUI == null ? void 0 : settingsUI.start();
      } catch (error) {
        runtimeLogger.error("settings_registration_failed", {
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
        try {
          (_b = (_a2 = Lampa.Noty) == null ? void 0 : _a2.show) == null ? void 0 : _b.call(_a2, "Lampa Sync: settings registration failed.");
        } catch {
        }
      }
      startupState = "restoring-auth";
      startupState = "restoring-auth";
      try {
        const restored = await auth.restore();
        authRestoreState = restored.state;
        if (provider.isConnected()) {
          try {
            await refreshAccountStatus();
          } catch (accountError) {
            runtimeLogger.warn("account_status_refresh_failed", {
              status: Number(accountError == null ? void 0 : accountError.status) || 0,
              code: String((accountError == null ? void 0 : accountError.apiCode) || (accountError == null ? void 0 : accountError.code) || ""),
              message: String((accountError == null ? void 0 : accountError.message) || "unknown").slice(0, 180)
            });
          }
        }
      } catch (error) {
        authRestoreState = "restore-failed";
        (_c = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _c.call(settingsUI, { loading: false, error: provider.isConnected() });
        runtimeLogger.warn("auth_restore_failed", {
          status: Number(error == null ? void 0 : error.status) || 0,
          code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
      }
      (_d = settingsUI == null ? void 0 : settingsUI.updateAccount) == null ? void 0 : _d.call(settingsUI);
      await syncEngine.start({ Lampa, storage, cardContext, logger: runtimeLogger });
      started = true;
      startupState = "ready";
      runtimeLogger.info("runtime_started", {
        version: LAMPA_SYNC_VERSION,
        provider: provider.id,
        connected: provider.isConnected(),
        authRestoreState
      });
      return api.getState();
    }
    async function stop() {
      let stopError = null;
      try {
        await syncEngine.stop();
        settingsUI == null ? void 0 : settingsUI.stop();
      } catch (error) {
        stopError = error;
        runtimeLogger.error("runtime_stop_failed", {
          code: String((error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
      } finally {
        started = false;
        startupState = "stopped";
        runtimeLogger.info("runtime_stopped", { version: LAMPA_SYNC_VERSION });
      }
      if (stopError) throw stopError;
    }
    return Object.freeze({
      api,
      start,
      stop,
      provider,
      auth,
      storage,
      governor,
      cardContext,
      settingsUI,
      playback,
      playbackNormalizer,
      scrobbling,
      syncEngine
    });
  }

  // src/lampa/plugin-registration.js
  var INSTALL_HOST = "twoulted5-netizen.github.io";
  var INSTALL_NAMES = /* @__PURE__ */ new Map([
    ["/lampa-sync/lampa-sync.js", "Lampa Sync"],
    ["/lampa-sync/lampa-sync-test.js", "Lampa Sync Test"]
  ]);
  function installedPluginName(value) {
    try {
      const url = new URL(String(value || ""));
      if (url.hostname.toLowerCase() !== INSTALL_HOST) return null;
      return INSTALL_NAMES.get(url.pathname.toLowerCase()) || null;
    } catch {
      return null;
    }
  }
  function setInstalledPluginName(Lampa) {
    var _a, _b, _c, _d;
    const pluginsApi = Lampa == null ? void 0 : Lampa.Plugins;
    let installed = null;
    let usePluginsApi = false;
    if (typeof (pluginsApi == null ? void 0 : pluginsApi.get) === "function") {
      installed = pluginsApi.get();
      usePluginsApi = Array.isArray(installed);
    }
    if (!Array.isArray(installed)) {
      installed = (_b = (_a = Lampa == null ? void 0 : Lampa.Storage) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "plugins", []);
      usePluginsApi = false;
    }
    if (!Array.isArray(installed)) return { matched: false, changed: false };
    let matched = false;
    let changed = false;
    for (const item of installed) {
      if (!item || typeof item !== "object") continue;
      const name = installedPluginName(item.url || item.link);
      if (!name) continue;
      matched = true;
      if (item.name !== name) {
        item.name = name;
        changed = true;
      }
    }
    if (changed) {
      if (usePluginsApi && typeof (pluginsApi == null ? void 0 : pluginsApi.save) === "function") pluginsApi.save();
      else (_d = (_c = Lampa == null ? void 0 : Lampa.Storage) == null ? void 0 : _c.set) == null ? void 0 : _d.call(_c, "plugins", installed);
    }
    return { matched, changed };
  }

  // src/index.js
  var DEBUG_BUILD = false;
  (function bootstrapLampaSync(root) {
    var _a;
    if (!root || !root.Lampa) return;
    if (root.__lampaSyncInstance === true || root.__lampaSyncInstance === "starting") return;
    function launch() {
      var _a2, _b;
      const Lampa = root.Lampa;
      if (!(Lampa == null ? void 0 : Lampa.Storage) || root.__lampaSyncInstance === true || root.__lampaSyncInstance === "starting") return;
      root.__lampaSyncInstance = "starting";
      try {
        setInstalledPluginName(Lampa);
        const runtime = createRuntime({ Lampa, root, debug: DEBUG_BUILD });
        root.__lampaSync = runtime.api;
        runtime.start().then((state) => {
          var _a3, _b2;
          if (state.state === "migration-blocked") {
            root.__lampaSyncInstance = false;
            (_b2 = (_a3 = root.console) == null ? void 0 : _a3.error) == null ? void 0 : _b2.call(_a3, "[Lampa Sync] Startup blocked by local storage migration validation", state.migration);
            return;
          }
          root.__lampaSyncInstance = true;
        }).catch((error) => {
          var _a3, _b2;
          root.__lampaSyncInstance = false;
          (_b2 = (_a3 = root.console) == null ? void 0 : _a3.error) == null ? void 0 : _b2.call(_a3, "[Lampa Sync] Runtime startup failed", {
            message: (error == null ? void 0 : error.message) || "unknown"
          });
        });
      } catch (error) {
        root.__lampaSyncInstance = false;
        (_b = (_a2 = root.console) == null ? void 0 : _a2.error) == null ? void 0 : _b.call(_a2, "[Lampa Sync] Runtime initialization failed", {
          message: (error == null ? void 0 : error.message) || "unknown"
        });
      }
    }
    if (root.appready) {
      root.setTimeout(launch, 750);
      return;
    }
    if (typeof ((_a = root.Lampa.Listener) == null ? void 0 : _a.follow) === "function") {
      root.Lampa.Listener.follow("app", (event) => {
        if ((event == null ? void 0 : event.type) === "ready") root.setTimeout(launch, 750);
      });
    }
  })(typeof window !== "undefined" ? window : null);
})();
