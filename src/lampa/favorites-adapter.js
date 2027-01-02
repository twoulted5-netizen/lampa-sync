export function createFavoritesAdapter(Lampa) {
  const favorite = Lampa?.Favorite;
  function requireMethod(name) {
    if (!favorite || typeof favorite[name] !== 'function') {
      throw new Error('Lampa Favorite.' + name + ' is unavailable');
    }
    return favorite[name].bind(favorite);
  }

  return Object.freeze({
    get(type = 'wath') {
      const result = requireMethod('get')({ type });
      return Array.isArray(result) ? result : [];
    },
    add(card, type = 'wath') {
      return requireMethod('add')(type, card);
    },
    remove(card, type = 'wath') {
      return requireMethod('remove')(type, card);
    },
    find(predicate, type = 'wath') {
      return this.get(type).filter(predicate);
    },
    on(type, listener) {
      const source = favorite?.listener;
      if (!source?.follow || typeof listener !== 'function') return () => {};
      const events = String(type).split(',').map((value) => value.trim()).filter(Boolean);
      events.forEach((eventName) => source.follow(eventName, listener));
      return () => events.forEach((eventName) => source.remove?.(eventName, listener));
    },
    onStateChange(listener) {
      const source = Lampa?.Listener;
      if (!source?.follow || typeof listener !== 'function') return () => {};
      source.follow('state:changed', listener);
      return () => source.remove?.('state:changed', listener);
    }
  });
}
