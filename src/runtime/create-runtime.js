import { createLogger } from './logger.js';
import {
  createStorageAdapter,
  migrateLegacyStorage,
  migrateLegacyWatchlistCacheDonor
} from './storage.js';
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
import { createLampaMediaResolver } from '../lampa/media-resolver.js';
import { createCardContextAdapter } from '../lampa/card-context.js';
import { createStatusService } from '../features/watchlist/status-service.js';
import { createScrobblingFeature } from '../features/scrobbling/scrobbling.js';
import { createSimklLibraryRepository } from '../providers/simkl/library-repository.js';
import { createWatchlistService } from '../features/watchlist/watchlist-service.js';
import { createWatchlistSyncFeature } from '../features/watchlist/watchlist-sync.js';
import { createWatchlistUI } from '../ui/watchlist-ui.js';
import { createSettingsUI } from '../ui/settings-ui.js';
import { createSyncEngine } from '../sync/sync-engine.js';
import { LAMPA_SYNC_VERSION } from '../version.js';

export { LAMPA_SYNC_VERSION };

const CRITICAL_MIGRATIONS = new Set([
  'simkl-client-id',
  'remember-auth',
  'simkl-refresh-token',
  'watchlist-cache',
  'watchlater-sync'
]);

function migrationBlocked(report) {
  return ['invalid', 'failed'].some((key) =>
    (report[key] || []).some((id) => CRITICAL_MIGRATIONS.has(id))
  );
}

export function createRuntime({
  Lampa,
  root = typeof window !== 'undefined' ? window : null,
  logger = null,
  requestGovernor = null,
  fetchImpl = root?.fetch?.bind(root)
} = {}) {
  if (!Lampa?.Storage) throw new TypeError('Lampa.Storage is required');

  const runtimeLogger = logger || createLogger();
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
  const statusService = createStatusService(provider);
  const library = createSimklLibraryRepository({ provider, storage });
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
    library, watchlist, favorites, mediaResolver, activity, playback, storage, logger: runtimeLogger, root
  });
  const scrobbling = createScrobblingFeature({
    Lampa, provider, library, storage, cardContext, playback, logger: runtimeLogger,
    onScrobbleStop: () => watchlistSync.poll({ refreshActivities: true })
  });
  const syncEngine = createSyncEngine({ provider, modules: [scrobbling, watchlist, watchlistSync, watchlistUI], logger: runtimeLogger });

  let started = false;
  let startupState = 'not-started';
  let migrationReport = null;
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
        migration: migrationReport ? {
          migrated: migrationReport.migrated.length,
          conflicts: migrationReport.conflicts.length,
          invalid: migrationReport.invalid.length,
          failed: migrationReport.failed.length,
          watchlistCacheDonor: migrationReport.watchlistCacheDonor?.state || 'not-run'
        } : null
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
      return api.getState();
    },

    refreshAccountStatus,

    runInitialWatchLaterSync(options = {}) {
      return watchlistSync.runInitialSync(options);
    },

    retryWatchlistSync() {
      return watchlistSync.poll({ forceFull: true });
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

    // Settings must remain reachable even when a migration or an optional
    // playback/Watchlist integration fails during startup. Register them
    // before migration and feature initialization, not as the last feature.
    try {
      settingsUI?.start();
    } catch (error) {
      runtimeLogger.error('settings_registration_failed', {
        message: String(error?.message || 'unknown').slice(0, 180)
      });
      try { Lampa.Noty?.show?.('Lampa Sync: settings registration failed.'); } catch {}
    }

    startupState = 'migrating';
    const baseReport = migrateLegacyStorage({ storage, logger: runtimeLogger });
    let watchlistCacheDonor;
    try {
      watchlistCacheDonor = migrateLegacyWatchlistCacheDonor({ storage, logger: runtimeLogger });
    } catch (error) {
      watchlistCacheDonor = { state: 'failed' };
      runtimeLogger.error('watchlist_cache_donor_migration_failed', {
        message: error?.message || 'unknown'
      });
    }
    migrationReport = { ...baseReport, watchlistCacheDonor };

    if (migrationBlocked(migrationReport)) {
      startupState = 'migration-blocked';
      runtimeLogger.error('runtime_migration_blocked', {
        conflicts: migrationReport.conflicts.filter((id) => CRITICAL_MIGRATIONS.has(id)),
        invalid: migrationReport.invalid.filter((id) => CRITICAL_MIGRATIONS.has(id)),
        failed: migrationReport.failed.filter((id) => CRITICAL_MIGRATIONS.has(id))
      });
      return api.getState();
    }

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
    playback,
    scrobbling,
    syncEngine
  });
}