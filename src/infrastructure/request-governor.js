export class ProviderCooldownError extends Error {
  constructor(scope, retryAt) {
    super('Provider requests are paused by the shared rate-limit cooldown');
    this.name = 'ProviderCooldownError';
    this.code = 'PROVIDER_COOLDOWN';
    this.scope = scope;
    this.retryAt = retryAt;
  }
}

export class ProviderQueueOverflowError extends Error {
  constructor(scope, limit) {
    super('Provider request queue is full');
    this.name = 'ProviderQueueOverflowError';
    this.code = 'PROVIDER_QUEUE_FULL';
    this.scope = scope;
    this.limit = limit;
  }
}

function isScrobbleLock(error) {
  const code = String(error?.apiCode || error?.code || '');
  return Number(error?.status) === 400 && /rate.?limit/i.test(code + ' ' + String(error?.message || ''));
}

function isRateLimit(error) {
  return Number(error?.status) === 429 ||
    error?.apiCode === 'user_limit_exceeded' ||
    error?.code === 'user_limit_exceeded' ||
    isScrobbleLock(error);
}

function rateLimitDelay(error, defaultCooldownMs, scrobbleCooldownMs, now) {
  if (Number.isFinite(error?.retryAfterMs) && error.retryAfterMs > 0) return error.retryAfterMs;
  if (Number.isFinite(error?.resetAt) && error.resetAt > now) return error.resetAt - now;
  if (isScrobbleLock(error)) return scrobbleCooldownMs;
  return defaultCooldownMs;
}

function isTransient(error) {
  const status = Number(error?.status || 0);
  return status === 0 || status >= 500;
}

export function createRequestGovernor({
  now = () => Date.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  defaultCooldownMs = 60_000,
  scrobbleCooldownMs = 20_000,
  maxConcurrent = 1,
  maxQueued = 100,
  getIntervalMs = 100,
  postIntervalMs = 1000,
  otherIntervalMs = 1000
} = {}) {
  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) throw new TypeError('maxConcurrent must be >= 1');
  if (!Number.isInteger(maxQueued) || maxQueued < 0) throw new TypeError('maxQueued must be >= 0');

  const cooldowns = new Map();
  const inflight = new Map();
  const cache = new Map();
  const queues = new Map();

  function scopeKey(providerId, accountId) {
    return String(providerId) + ':' + String(accountId || 'anonymous');
  }

  function intervalFor(method) {
    if (method === 'GET') return Math.max(0, getIntervalMs);
    if (method === 'POST') return Math.max(0, postIntervalMs);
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
    const lastDispatchAt = scheduler.lastDispatchAt[job.method] ?? -Infinity;
    const nextDispatchAt = lastDispatchAt + interval;
    if (nextDispatchAt > now()) {
      scheduleDrain(scope, nextDispatchAt - now());
      return;
    }

    scheduler.queue.shift();
    scheduler.active += 1;
    scheduler.lastDispatchAt[job.method] = now();
    try { job.onDispatch?.(); } catch {}

    Promise.resolve()
      .then(job.run)
      .then(job.resolve, job.reject)
      .finally(() => {
        scheduler.active -= 1;
        drain(scope);
      });
  }

  function enqueue(scope, method, run, onDispatch = null) {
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
      scheduler.queue.push({ method, run, onDispatch, resolve, reject });
    });
    drain(scope);
    return promise;
  }

  function execute({
    providerId,
    accountId,
    operation,
    method = String(operation || '').trim().split(/\s+/, 1)[0].toUpperCase(),
    run,
    cacheKey = null,
    cacheTtlMs = 0,
    deduplicate = true,
    retryReadOnce = false,
    onDispatch = null
  }) {
    if (!providerId || typeof run !== 'function') throw new TypeError('providerId and run() are required');

    const scope = scopeKey(providerId, accountId);
    const normalizedMethod = String(method || 'GET').toUpperCase();
    const timestamp = now();

    const requestKey = cacheKey ? scope + ':cache:' + cacheKey : null;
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

    const task = enqueue(scope, normalizedMethod, runWithPolicy, onDispatch);
    if (requestKey && deduplicate) {
      inflight.set(requestKey, task);
      task.finally(() => {
        if (inflight.get(requestKey) === task) inflight.delete(requestKey);
      }).catch(() => {});
    }
    return task;
  }

  function invalidate({ providerId, accountId, cacheKey = null }) {
    const scope = scopeKey(providerId, accountId);
    if (cacheKey) cache.delete(scope + ':cache:' + cacheKey);
    else for (const key of cache.keys()) if (key.startsWith(scope + ':cache:')) cache.delete(key);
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