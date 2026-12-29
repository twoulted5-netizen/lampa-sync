export function createLampaActivityAdapter({ Lampa, intervalMs = 1000 } = {}) {
  function isWatchLaterActive() {
    try {
      if (typeof Lampa?.Activity?.active !== 'function') return false;
      const active = Lampa.Activity.active();
      return Boolean(active && active.component === 'favorite' && active.type === 'wath');
    } catch {
      return false;
    }
  }

  function onChange(listener) {
    if (typeof listener !== 'function') throw new TypeError('Activity listener must be a function');

    const timer = Lampa.Timer;
    let previous = isWatchLaterActive();
    let active = true;
    if (previous) listener({ watchLaterActive: true, initial: true });
    if (typeof timer?.add !== 'function' || typeof timer?.remove !== 'function') {
      return () => { active = false; };
    }
    const check = () => {
      if (!active) return;
      const current = isWatchLaterActive();
      if (current === previous) return;
      previous = current;
      listener({ watchLaterActive: current });
    };

    timer.add(intervalMs, check);

    return () => {
      if (!active) return;
      active = false;
      try { timer.remove(check); } catch {}
    };
  }

  function refreshWatchLater() {
    if (!isWatchLaterActive()) return false;
    if (typeof Lampa.Listener?.send !== 'function') return false;
    Lampa.Listener.send('state:changed', {
      target: 'favorite',
      reason: 'read'
    });
    return true;
  }

  return Object.freeze({
    isWatchLaterActive,
    onChange,
    refreshWatchLater
  });
}
