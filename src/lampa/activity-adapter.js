export function createLampaActivityAdapter({ Lampa, intervalMs = 1000 } = {}) {
  function current() {
    try {
      if (typeof Lampa?.Activity?.active !== 'function') return null;
      const active = Lampa.Activity.active();
      if (!active || typeof active !== 'object') return null;
      return { component: active.component || null, type: active.type || null };
    } catch {
      return null;
    }
  }

  function isWatchLaterActive() {
    const active = current();
    return Boolean(active && active.component === 'favorite' && active.type === 'wath');
  }

  function onChange(listener) {
    if (typeof listener !== 'function') throw new TypeError('Activity listener must be a function');

    const timer = Lampa.Timer;
    let previous = current();
    let active = true;
    if (previous) listener({ current: previous, previous: null, initial: true });
    if (typeof timer?.add !== 'function' || typeof timer?.remove !== 'function') {
      return () => { active = false; };
    }
    const check = () => {
      if (!active) return;
      const next = current();
      if (next?.component === previous?.component && next?.type === previous?.type) return;
      const before = previous;
      previous = next;
      listener({ current: next, previous: before, initial: false });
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
    current,
    onChange,
    refreshWatchLater
  });
}
