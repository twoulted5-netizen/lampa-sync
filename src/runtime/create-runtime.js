import { createLogger } from './logger.js';
import { createStorageAdapter } from './storage.js';
import { createHttpTransport } from '../infrastructure/http-transport.js';
import { nextSimklQuotaResetAt } from '../infrastructure/simkl-rate-limit.js';
import { createRequestGovernor } from '../infrastructure/request-governor.js';
import { createSimklAuthAdapter } from '../providers/simkl/auth.js';
import { createSimklProviderAdapter } from '../providers/simkl/adapter.js';
import { createSimklAccountService } from '../providers/simkl/account.js';
import { createFavoritesAdapter } from '../lampa/favorites-adapter.js';
import { createFavoriteRemovalInterceptor } from '../lampa/favorite-removal-interceptor.js';
import { createLampaActivityAdapter } from '../lampa/activity-adapter.js';
import { createPlaybackAdapter } from '../lampa/playback-adapter.js';
import { createPlaybackNormalizer } from '../playback/normalizer.js';
import { createLampaMediaResolver } from '../lampa/media-resolver.js';
import { createCardContextAdapter } from '../lampa/card-context.js';
import { createStatusService } from '../features/watchlist/status-service.js';
import { createScrobblingFeature } from '../features/scrobbling/scrobbling.js';
import { createSimklLibraryRepository } from '../providers/simkl/library-repository.js';
import { createWatchlistService } from '../features/watchlist/watchlist-service.js';
import { createWatchlistSyncFeature } from '../features/watchlist/watchlist-sync.js';
import { createWatchlistUI } from '../ui/watchlist-ui.js';
import { createSimklFavoritesRepository } from '../providers/simkl/favorites-repository.js';
import { createLikesSyncFeature } from '../features/likes/likes-sync.js';
import { createSettingsUI } from '../ui/settings-ui.js';
import { createSyncEngine } from '../sync/sync-engine.js';
import { LAMPA_SYNC_VERSION } from '../version.js';

const DEBUG_LOG_STORAGE_KEY = 'lampa_sync_debug_log_v1';

function sanitizeDebugValue(value, key = '', depth = 0) {
  if (/(?:access|refresh)?_?token|authorization|client.?id|account.?id|password|cookie|secret/i.test(key)) return '[redacted]';
  if (/(?:url|uri|src|stream|playlist)/i.test(key)) return '[redacted]';
  if (typeof value === 'string') return value.replace(/https?:\/\/[^\s"'<>]+/gi, '[redacted-url]').slice(0, 320);
  if (value === null || typeof value === 'undefined' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 6) return Array.isArray(value)
    ? { type: 'array', length: value.length }
    : { type: 'object', keys: Object.keys(value).slice(0, 60) };
  if (Array.isArray(value)) return value.slice(0, 30).map((item) => sanitizeDebugValue(item, '', depth + 1));
  if (typeof value !== 'object') return String(value).slice(0, 160);
  return Object.fromEntries(Object.entries(value).slice(0, 60)
    .map(([childKey, childValue]) => [childKey, sanitizeDebugValue(childValue, childKey, depth + 1)]));
}

function createDebugSink(root) {
  let fs = null;
  let filePath = '';
  try {
    const nodeRequire = typeof root?.require === 'function' ? root.require : (typeof require === 'function' ? require : null);
    if (nodeRequire) {
      fs = nodeRequire('fs');
      const path = nodeRequire('path');
      const cwd = root?.process?.cwd?.();
      if (cwd) {
        filePath = path.join(cwd, 'lampa-sync-debug.jsonl');
        fs.writeFileSync(filePath, '', 'utf8');
      } else fs = null;
    }
  } catch {
    fs = null;
    filePath = '';
  }

  const buffer = [];
  try { root?.localStorage?.setItem(DEBUG_LOG_STORAGE_KEY, '[]'); } catch {}
  const sink = (entry) => {
    const safeEntry = sanitizeDebugValue(entry);
    const line = JSON.stringify(safeEntry);
    if (fs && filePath) {
      try { fs.appendFileSync(filePath, line + '\n', 'utf8'); } catch {}
    }
    try {
      buffer.push(safeEntry);
      while (buffer.length > 500 || JSON.stringify(buffer).length > 750000) buffer.shift();
      root?.localStorage?.setItem(DEBUG_LOG_STORAGE_KEY, JSON.stringify(buffer));
    } catch {}
    const method = safeEntry.level === 'error' ? 'error' : safeEntry.level === 'warn' ? 'warn' :
      safeEntry.level === 'debug' ? 'debug' : 'info';
    try { root?.console?.[method]?.('[Lampa Sync Debug]', safeEntry); } catch {}
  };
  sink.target = filePath || 'localStorage';
  return sink;
}

export { LAMPA_SYNC_VERSION };

export function createRuntime({
  Lampa,
  root = typeof window !== 'undefined' ? window : null,
  logger = null,
  requestGovernor = null,
  fetchImpl = root?.fetch?.bind(root),
  debug = false
} = {}) {
  if (!Lampa?.Storage) throw new TypeError('Lampa.Storage is required');

  const debugSink = debug ? createDebugSink(root) : null;
  const runtimeLogger = logger || (debug
    ? createLogger({ debug: true, sink: debugSink })
    : createLogger());
  if (debug) runtimeLogger.info('debug_log_ready', { target: debugSink?.target || 'console' });
  const storage = createStorageAdapter(Lampa.Storage, root?.localStorage || null);
  const governor = requestGovernor || createRequestGovernor();
  let rateLimitStatus = null;
  let settingsUI = null;
  let auth = null;
  const http = createHttpTransport({
    baseUrl: 'https://api.simkl.com',
    fetchImpl,
    onRateLimit(snapshot) {
      if (!auth?.isConnected()) return;
      const observedAt = Number(snapshot.observedAt) || Date.now();
      const retryAfterMs = Number(snapshot.retryAfterMs);
      rateLimitStatus = {
        limit: snapshot.limit,
        remaining: snapshot.remaining,
        observedAt,
        resetAt: Number.isFinite(retryAfterMs) && retryAfterMs > 0
          ? observedAt + retryAfterMs
          : nextSimklQuotaResetAt(observedAt)
      };
      settingsUI?.updateRateLimit?.();
    }
  });
  auth = createSimklAuthAdapter({ storage, http });
  const provider = createSimklProviderAdapter({ http, auth, governor });
  const account = createSimklAccountService({ auth, provider });
  const favorites = createFavoritesAdapter(Lampa);
  const activity = createLampaActivityAdapter({ Lampa });
  const cardContext = createCardContextAdapter();
  const playback = createPlaybackAdapter({ Lampa });
  const playbackNormalizer = createPlaybackNormalizer({ Lampa });
  const statusService = createStatusService(provider);
  const library = createSimklLibraryRepository({ provider, storage });
  const likesRepository = createSimklFavoritesRepository({ provider, activitiesProvider: library });
  const mediaResolver = createLampaMediaResolver({
    Lampa, cardContext, logger: runtimeLogger,
    enrichIdentityCandidates: library.enrichIdentityCandidates
  });
  const watchlist = createWatchlistService({
    provider, library, storage, favorites, cardContext, statusService,
    enrichCardIdentity: mediaResolver.enrichCardIdentity,
    logger: runtimeLogger
  });
  const watchlistUI = createWatchlistUI({
    Lampa, root, watchlist, provider, favorites, cardContext, logger: runtimeLogger,
    createRemovalInterceptor: (onRemove) => createFavoriteRemovalInterceptor({
      Lampa, favorites, isEnabled: () => Boolean(provider.getAccountId()),
      isInternalMutation: () => watchlist.isMutating(), onRemove
    })
  });
  const watchlistSync = createWatchlistSyncFeature({
    library, watchlist, favorites, mediaResolver, activity, storage,
    logger: runtimeLogger
  });
  const likesSync = createLikesSyncFeature({
    provider, repository: likesRepository, favorites, cardContext, mediaResolver, storage, logger: runtimeLogger, root
  });
  const scrobbling = createScrobblingFeature({
    Lampa, provider, library, storage, cardContext, playback, playbackNormalizer, logger: runtimeLogger,
    onScrobbleStop: () => syncEngine.poll({ refreshActivities: true })
  });
  const syncEngine = createSyncEngine({
    provider,
    modules: [scrobbling, watchlist, watchlistSync, likesSync, watchlistUI],
    activity,
    playback,
    root,
    logger: runtimeLogger
  });

  let started = false;
  let startupState = 'not-started';
  let authRestoreState = 'not-attempted';

  async function refreshAccountStatus() {
    if (!provider.isConnected()) {
      settingsUI?.setAccountStatusState?.({ loading: false, error: false });
      return null;
    }
    settingsUI?.setAccountStatusState?.({ loading: true, error: false });
    try {
      const status = await account.refresh();
      settingsUI?.setAccountStatusState?.({ loading: false, error: false });
      return status;
    } catch (error) {
      settingsUI?.setAccountStatusState?.({ loading: false, error: true });
      throw error;
    }
  }

  const api = Object.freeze({
    name: 'Lampa Sync',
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
        authRestoreState,
        watchlistSync: watchlistSync.getState(),
        likesSync: likesSync.getState()
      });
    },

    getCapabilities() {
      return provider.capabilities;
    },

    getSettings() {
      return Object.freeze({
        clientId: auth.getClientId(),
        rememberAuthorization: auth.rememberEnabled(),
        scrobblingEnabled: storage.get('lampa_sync_scrobble_enabled', false) === true,
        addNewShowsToWatching: storage.get('lampa_sync_auto_add_show_watching', true) !== false,
        completionPercent: Number(storage.get('lampa_sync_scrobble_completion_percent', 80))
      });
    },

    setClientId(value) {
      const previous = auth.getClientId();
      const next = auth.setClientId(value);
      if (previous !== next) {
        rateLimitStatus = null;
        settingsUI?.updateRateLimit?.();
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
      rateLimitStatus = null;
      settingsUI?.updateRateLimit?.();
      await auth.exchangeDeviceCode(deviceCode);
      await refreshAccountStatus();
      settingsUI?.updateAccount?.();
      void syncEngine.poll({ refreshActivities: true });
      return api.getState();
    },

    refreshAccountStatus,

    runInitialWatchLaterSync(options = {}) {
      return watchlistSync.runInitialSync(options);
    },

    retryWatchlistSync() {
      return syncEngine.poll({ target: 'watchlist-sync', forceFull: true, refreshActivities: true });
    },

    disconnect() {
      auth.disconnect();
      rateLimitStatus = null;
      settingsUI?.updateRateLimit?.();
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
    if (started) return api.getState();
    startupState = 'registering-settings';

    // Register settings before auth restoration and feature initialization
    // so account controls remain reachable if an integration fails.
    try {
      settingsUI?.start();
    } catch (error) {
      runtimeLogger.error('settings_registration_failed', {
        message: String(error?.message || 'unknown').slice(0, 180)
      });
      try { Lampa.Noty?.show?.('Lampa Sync: settings registration failed.'); } catch {}
    }

    startupState = 'restoring-auth';
    startupState = 'restoring-auth';
    try {
      const restored = await auth.restore();
      authRestoreState = restored.state;
      if (provider.isConnected()) {
        try { await refreshAccountStatus(); }
        catch (accountError) {
          runtimeLogger.warn('account_status_refresh_failed', {
            status: Number(accountError?.status) || 0,
            code: String(accountError?.apiCode || accountError?.code || ''),
            message: String(accountError?.message || 'unknown').slice(0, 180)
          });
        }
      }
    } catch (error) {
      authRestoreState = 'restore-failed';
      settingsUI?.setAccountStatusState?.({ loading: false, error: provider.isConnected() });
      runtimeLogger.warn('auth_restore_failed', {
        status: Number(error?.status) || 0,
        code: String(error?.apiCode || error?.code || ''),
        message: String(error?.message || 'unknown').slice(0, 180)
      });
    }
    settingsUI?.updateAccount?.();

    await syncEngine.start({
      Lampa,
      storage,
      favorites,
      cardContext,
      statusService,
      logger: runtimeLogger
    });

    started = true;
    startupState = 'ready';
    runtimeLogger.info('runtime_started', {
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
      settingsUI?.stop();
    } catch (error) {
      stopError = error;
      runtimeLogger.error('runtime_stop_failed', {
        code: String(error?.code || ''),
        message: String(error?.message || 'unknown').slice(0, 180)
      });
    } finally {
      started = false;
      startupState = 'stopped';
      runtimeLogger.info('runtime_stopped', { version: LAMPA_SYNC_VERSION });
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
    favorites,
    cardContext,
    statusService,
    library,
    watchlist,
    watchlistUI,
    settingsUI,
    watchlistSync,
    likesSync,
    playback,
    playbackNormalizer,
    scrobbling,
    syncEngine
  });
}
