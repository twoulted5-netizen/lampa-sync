import { createRuntime } from './runtime/create-runtime.js';
import { setInstalledPluginName } from './lampa/plugin-registration.js';

// Keep verbose playback diagnostics isolated to the dedicated debug artifact.
const DEBUG_BUILD = typeof __LAMPA_SYNC_DEBUG__ !== 'undefined' && __LAMPA_SYNC_DEBUG__ === true;

(function bootstrapLampaSync(root) {
  if (!root || !root.Lampa) return;
  if (root.__lampaSyncInstance === true || root.__lampaSyncInstance === 'starting') return;

  function launch() {
    const Lampa = root.Lampa;
    if (!Lampa?.Storage || root.__lampaSyncInstance === true || root.__lampaSyncInstance === 'starting') return;

    root.__lampaSyncInstance = 'starting';
    try {
      setInstalledPluginName(Lampa);
      const runtime = createRuntime({ Lampa, root, debug: DEBUG_BUILD });
      root.__lampaSync = runtime.api;
      runtime.start().then((state) => {
        if (state.state === 'migration-blocked') {
          root.__lampaSyncInstance = false;
          root.console?.error?.('[Lampa Sync] Startup blocked by local storage migration validation', state.migration);
          return;
        }
        root.__lampaSyncInstance = true;
      }).catch((error) => {
        root.__lampaSyncInstance = false;
        root.console?.error?.('[Lampa Sync] Runtime startup failed', {
          message: error?.message || 'unknown'
        });
      });
    } catch (error) {
      root.__lampaSyncInstance = false;
      root.console?.error?.('[Lampa Sync] Runtime initialization failed', {
        message: error?.message || 'unknown'
      });
    }
  }

  if (root.appready) {
    root.setTimeout(launch, 750);
    return;
  }

  if (typeof root.Lampa.Listener?.follow === 'function') {
    root.Lampa.Listener.follow('app', (event) => {
      if (event?.type === 'ready') root.setTimeout(launch, 750);
    });
  }
})(typeof window !== 'undefined' ? window : null);