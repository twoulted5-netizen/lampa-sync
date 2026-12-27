[Reading 1000 lines from start (total: 5889 lines, 4889 remaining)]

/*
 * @name Lampa Sync
 * @description Lampa client integration for Simkl AUTH V2, playback scrobbling and Watchlist synchronization.
 * @version 0.1.6-alpha.1
 */
(() => {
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

  // src/runtime/legacy-migrations.js
  var STORAGE_MIGRATION_VERSION = 1;
  var STORAGE_MIGRATION_MARKER = "lampa_sync_storage_migration_v1";
  var isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;
  var isBoolean = (value) => typeof value === "boolean";
  var isNumber = (value) => Number.isFinite(value);
  var isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  var isArray = Array.isArray;
  var LEGACY_STORAGE_MIGRATIONS = [
    { id: "simkl-client-id", from: "bylampa_simkl_client_id", to: "lampa_sync_simkl_client_id", validate: isNonEmptyString },
    { id: "simkl-auth-v2", from: "bylampa_simkl_auth_v2", to: "lampa_sync_simkl_auth_v2", validate: (v) => isObject(v) && isNonEmptyString(v.client_id) && isNonEmptyString(v.access_token) && isNonEmptyString(v.refresh_token) },
    { id: "remember-auth", from: "bylampa_simkl_remember_auth", to: "lampa_sync_remember_auth", validate: isBoolean },
    { id: "simkl-refresh-token", from: "bylampa_simkl_remembered_refresh_v1", to: "lampa_sync_simkl_refresh_token_v1", validate: (v) => isObject(v) && isNonEmptyString(v.client_id) && isNonEmptyString(v.refresh_token) },
    { id: "scrobble-enabled", from: "bylampa_simkl_scrobble_enabled", to: "lampa_sync_scrobble_enabled", validate: isBoolean },
    { id: "auto-add-watching", from: "bylampa_simkl_auto_add_show_watching", to: "lampa_sync_auto_add_show_watching", validate: isBoolean },
    { id: "completion-threshold", from: "bylampa_simkl_min_progress", to: "lampa_sync_scrobble_completion_percent", validate: (v) => isNumber(v) && v >= 50 && v <= 100 },
    { id: "provider-account-status", from: "bylampa_simkl_account_status", to: "lampa_sync_provider_account_status", validate: isObject },
    { id: "main-diagnostics", from: "bylampa_simkl_diag_logs", to: "lampa_sync_diagnostics_logs", validate: isArray, optional: true },
    { id: "debug-enabled", from: "bylampa_simkl_debug_enabled", to: "lampa_sync_debug_enabled", validate: isBoolean, optional: true },
    { id: "watchlist-cache", from: "bylampa_simkl_watchlist_cache_v1", to: "lampa_sync_watchlist_cache_v1", validate: (v) => isObject(v) && (isNonEmptyString(String(v.account_id || "")) || Number(v.account_id) > 0) },
    { id: "watchlater-sync", from: "bylampa_simkl_favorites_sync_v1", to: "lampa_sync_watchlater_sync_v1", validate: (v) => isObject(v) && (isNonEmptyString(String(v.account_id || "")) || Number(v.account_id) > 0) },
    { id: "watchlist-diagnostics", from: "bylampa_simkl_watchlist_diagnostics_v1", to: "lampa_sync_watchlist_diagnostics_v1", validate: isArray, optional: true }
  ];
  var LEGACY_WATCHLIST_CACHE_DONOR = {
    from: "bylampa_simkl_remote_watchlist_sync_v1",
    mergeInto: "lampa_sync_watchlist_cache_v1"
  };

  // src/runtime/storage.js
  var MISSING = Object.freeze({ __lampaSyncMissing: true });
  var isMissing = (value) => value === MISSING || value === null || typeof value === "undefined";
  function stableSerialize(value) {
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value)) return "[" + value.map(stableSerialize).join(",") + "]";
    return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + stableSerialize(value[key])).join(",") + "}";
  }
  function sameValue(left, right) {
    try {
      return stableSerialize(left) === stableSerialize(right);
    } catch {
      return false;
    }
  }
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
  function readMarker(storage) {
    const stored = storage.get(STORAGE_MIGRATION_MARKER, null);
    const marker = stored || { version: STORAGE_MIGRATION_VERSION, completed: {} };
    if (marker.version !== STORAGE_MIGRATION_VERSION || !marker.completed || typeof marker.completed !== "object") {
      throw new Error("Unsupported Lampa Sync storage migration marker");
    }
    return marker;
  }
  function writeMarker(storage, marker) {
    storage.set(STORAGE_MIGRATION_MARKER, marker);
    const saved = storage.get(STORAGE_MIGRATION_MARKER, null);
    if (!saved || !sameValue(saved, marker)) throw new Error("Storage migration marker verification failed");
  }
  function migrateLegacyStorage({ storage, logger = null, migrations = LEGACY_STORAGE_MIGRATIONS } = {}) {
    var _a, _b, _c;
    if (!storage) throw new TypeError("Storage adapter is required");
    const marker = readMarker(storage);
    const report = { migrated: [], alreadyPresent: [], absent: [], conflicts: [], invalid: [], removalPending: [], failed: [] };
    for (const migration of migrations) {
      try {
        const state = marker.completed[migration.id];
        const legacy = storage.get(migration.from, MISSING);
        const current = storage.get(migration.to, MISSING);
        if (state && state.verified) {
          if (!isMissing(legacy) && !state.oldRemoved) {
            const removed2 = storage.remove(migration.from);
            state.oldRemoved = removed2;
            writeMarker(storage, marker);
            if (!removed2) report.removalPending.push(migration.id);
          }
          report.alreadyPresent.push(migration.id);
          continue;
        }
        if (isMissing(legacy)) {
          marker.completed[migration.id] = { verified: true, source: "absent", oldRemoved: true };
          writeMarker(storage, marker);
          report.absent.push(migration.id);
          continue;
        }
        if (!migration.validate(legacy)) {
          report.invalid.push(migration.id);
          (_a = logger == null ? void 0 : logger.warn) == null ? void 0 : _a.call(logger, "storage_migration_invalid", { id: migration.id });
          continue;
        }
        if (!isMissing(current) && !sameValue(current, legacy)) {
          report.conflicts.push(migration.id);
          (_b = logger == null ? void 0 : logger.warn) == null ? void 0 : _b.call(logger, "storage_migration_conflict", { id: migration.id });
          continue;
        }
        if (isMissing(current)) storage.set(migration.to, legacy);
        const verified = storage.get(migration.to, MISSING);
        if (isMissing(verified) || !sameValue(verified, legacy)) throw new Error("New storage value verification failed");
        marker.completed[migration.id] = { verified: true, source: isMissing(current) ? "legacy" : "new-equal", oldRemoved: false };
        writeMarker(storage, marker);
        const removed = storage.remove(migration.from);
        marker.completed[migration.id].oldRemoved = removed;
        writeMarker(storage, marker);
        report.migrated.push(migration.id);
        if (!removed) report.removalPending.push(migration.id);
      } catch (error) {
        report.failed.push(migration.id);
        (_c = logger == null ? void 0 : logger.error) == null ? void 0 : _c.call(logger, "storage_migration_failed", {
          id: migration.id,
          error: error && error.message ? error.message : "unknown"
        });
      }
    }
    return report;
  }
  function migrateLegacyWatchlistCacheDonor({ storage, logger = null } = {}) {
    var _a, _b;
    if (!storage) throw new TypeError("Storage adapter is required");
    const marker = readMarker(storage);
    const id = "watchlist-cache-donor";
    const state = marker.completed[id];
    const legacy = storage.get(LEGACY_WATCHLIST_CACHE_DONOR.from, null);
    if (state == null ? void 0 : state.verified) {
      if (!isMissing(legacy) && !state.oldRemoved) {
        const removed2 = storage.remove(LEGACY_WATCHLIST_CACHE_DONOR.from);
        state.oldRemoved = removed2;
        writeMarker(storage, marker);
        return { state: removed2 ? "already-migrated" : "removal-pending" };
      }
      return { state: "already-migrated" };
    }
    if (isMissing(legacy)) {
      marker.completed[id] = { verified: true, source: "absent", oldRemoved: true };
      writeMarker(storage, marker);
      return { state: "absent" };
    }
    if (typeof legacy !== "object" || Array.isArray(legacy) || !legacy.account_id) {
      (_a = logger == null ? void 0 : logger.warn) == null ? void 0 : _a.call(logger, "storage_migration_invalid", { id });
      return { state: "invalid" };
    }
    const current = storage.get(LEGACY_WATCHLIST_CACHE_DONOR.mergeInto, null);
    if (!isMissing(current) && String(current.account_id || "") !== String(legacy.account_id)) {
      (_b = logger == null ? void 0 : logger.warn) == null ? void 0 : _b.call(logger, "storage_migration_account_conflict", { id });
      return { state: "account-conflict" };
    }
    const merged = !isMissing(current) && typeof current === "object" && !Array.isArray(current) ? { ...current } : { account_id: legacy.account_id };
    for (const collection of ["shows", "movies", "anime"]) {
      if (!Array.isArray(merged[collection]) && Array.isArray(legacy[collection])) {
        merged[collection] = legacy[collection];
      }
      const snapshotKey = collection === "shows" ? "activity_tv_shows" : "activity_" + collection;
      if ((!merged[snapshotKey] || typeof merged[snapshotKey] !== "object") && legacy[snapshotKey] && typeof legacy[snapshotKey] === "object") {
        merged[snapshotKey] = legacy[snapshotKey];
      }
    }
    if ((!merged.remote_activity_snapshot || typeof merged.remote_activity_snapshot !== "object") && legacy.remote_activity_snapshot && typeof legacy.remote_activity_snapshot === "object") {
      merged.remote_activity_snapshot = legacy.remote_activity_snapshot;
    }
    storage.set(LEGACY_WATCHLIST_CACHE_DONOR.mergeInto, merged);
    const verified = storage.get(LEGACY_WATCHLIST_CACHE_DONOR.mergeInto, null);
    if (isMissing(verified) || !sameValue(verified, merged)) throw new Error("Merged Watchlist cache verification failed");
    marker.completed[id] = { verified: true, source: "legacy-donor", oldRemoved: false, accountId: String(legacy.account_id) };
    writeMarker(storage, marker);
    const removed = storage.remove(LEGACY_WATCHLIST_CACHE_DONOR.from);
    marker.completed[id].oldRemoved = removed;
    writeMarker(storage, marker);
    return { state: "merged", oldRemoved: removed };
  }

  // package.json
  var package_default = {
    name: "lampa-sync",
    version: "0.1.6-alpha.1",
    private: true,
    description: "Modular Lampa client with provider adapters and synchronization modules",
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
  function isObject2(value) {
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
      return isObject2(check) && check.client_id === saved.client_id && check.refresh_token === saved.refresh_token;
    }
    function acceptTokenResponse(tokenData, clientId, { resetAccount = false } = {}) {
      if (!isObject2(tokenData) || !tokenData.access_token || !tokenData.refresh_token) {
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
      if (isObject2(legacySession) && legacySession.client_id !== clientId) storage.set(AUTH_KEY, null);
      if (isObject2(legacySession) && legacySession.client_id === clientId && legacySession.access_token && legacySession.refresh_token) {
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
      if (!isObject2(saved) || !saved.refresh_token) return { state: "not-connected" };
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
      if (!isObject2(device) || !device.device_code) throw new TypeError("Simkl device authorization response is invalid");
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
      if (!isObject2(status) || !Number.isFinite(Number(status.account_id)) || Number(status.account_id) <= 0) {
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
      if (!isObject2(accountStatus) || accountStatus.client_id !== getClientId()) return "";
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
  function supportsStatus(provider, collection, status) {
    var _a;
    const allowed = ((_a = provider.capabilities.statuses) == null ? void 0 : _a[collection]) || [];
    return allowed.includes(status);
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

  // src/lampa/favorites-adapter.js
  function createFavoritesAdapter(Lampa) {
    const favorite = Lampa == null ? void 0 : Lampa.Favorite;
    function requireMethod(name) {
      if (!favorite || typeof favorite[name] !== "function") {

[executed on device: dc-agent (ab7f56f5-56c5-4ecb-91dc-9e8ba30589cf)]