export function createFavoriteRemovalInterceptor({
  Lampa,
  favorites,
  isEnabled = () => true,
  isInternalMutation = () => false,
  onRemove
} = {}) {
  const api = Lampa?.Favorite;

  let originals = null;
  let wrappers = null;

  function isInLater(card) {
    if (!card || card.id === null || typeof card.id === 'undefined') return false;
    try {
      const state = api.check?.(card);
      if (state && typeof state.wath !== 'undefined') return Boolean(state.wath);
    } catch {}
    try {
      return favorites.get('wath').some((item) => item && String(item.id) === String(card.id));
    } catch {
      return false;
    }
  }

  function intercept(where, card) {
    if (where !== 'wath' || !isEnabled() || isInternalMutation() || !isInLater(card)) return false;
    try {
      onRemove(card);
    } catch {}
    return true;
  }

  function start() {
    if (wrappers) return false;
    if (!api || typeof onRemove !== 'function' ||
        typeof api.toggle !== 'function' || typeof api.remove !== 'function' || typeof api.clear !== 'function') {
      return false;
    }

    originals = {
      toggle: api.toggle,
      remove: api.remove,
      clear: api.clear
    };

    wrappers = {
      toggle: function (where, card) {
        if (intercept(where, card)) return false;
        return originals.toggle.apply(this, arguments);
      },
      remove: function (where, card) {
        if (intercept(where, card)) return false;
        return originals.remove.apply(this, arguments);
      },
      clear: function (where, card) {
        if (where !== 'wath' || !isEnabled() || isInternalMutation()) {
          return originals.clear.apply(this, arguments);
        }

        if (card) {
          if (intercept(where, card)) return false;
          return originals.clear.apply(this, arguments);
        }

        let cards = [];
        try {
          cards = favorites.get('wath').slice();
        } catch {}
        cards.forEach((item) => intercept('wath', item));
        return false;
      }
    };

    api.toggle = wrappers.toggle;
    api.remove = wrappers.remove;
    api.clear = wrappers.clear;
    return true;
  }

  function stop() {
    if (!wrappers) return false;
    if (api.toggle === wrappers.toggle) api.toggle = originals.toggle;
    if (api.remove === wrappers.remove) api.remove = originals.remove;
    if (api.clear === wrappers.clear) api.clear = originals.clear;
    wrappers = null;
    originals = null;
    return true;
  }

  return Object.freeze({ start, stop, isInLater });
}
