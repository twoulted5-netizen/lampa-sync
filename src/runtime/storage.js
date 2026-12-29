const MISSING = Object.freeze({ __lampaSyncMissing: true });
const isMissing = (value) => value === MISSING || value === null || typeof value === 'undefined';

function parseStoredValue(raw) {
  if (raw === null || typeof raw === 'undefined') return MISSING;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  if (/^-?\d+$/.test(raw)) return Number.parseInt(raw, 10);
  if (raw[0] === '{' || raw[0] === '[') {
    try { return JSON.parse(raw); }
    catch {}
  }
  return raw;
}

export function createStorageAdapter(nativeStorage, browserStorage = null) {
  if (!nativeStorage || typeof nativeStorage.get !== 'function' || typeof nativeStorage.set !== 'function') {
    throw new TypeError('Lampa.Storage.get and Lampa.Storage.set are required');
  }

  function get(key, fallback = null) {
    // Read the raw localStorage representation first. Lampa.Storage.get() is
    // intentionally convenient for UI settings, but its `value || fallback`
    // behavior loses cached false/zero values and cannot accept Symbol fallbacks.
    if (browserStorage && typeof browserStorage.getItem === 'function') {
      try {
        const raw = browserStorage.getItem(key);
        if (raw !== null) {
          const value = parseStoredValue(raw);
          return value === MISSING ? fallback : value;
        }
      } catch {}
    }

    // Quota-fallback values may live in Lampa's IndexedDB reserve rather than
    // localStorage. The object sentinel is safe for Lampa.Storage.get().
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
      // Lampa.Storage.remove() removes an item from a synchronized collection;
      // it does NOT remove a localStorage key. Clear its in-memory read cache,
      // then remove the actual key through the browser Storage API.
      if (browserStorage && typeof browserStorage.removeItem === 'function') {
        try {
          nativeStorage.set(key, null);
          browserStorage.removeItem(key);
          return browserStorage.getItem(key) === null;
        } catch {
          return false;
        }
      }
      if (typeof nativeStorage.removeKey === 'function') {
        nativeStorage.removeKey(key);
        return true;
      }
      return false;
    }
  };
}
