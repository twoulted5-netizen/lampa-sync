const COLLECTIONS = ['movies', 'shows', 'anime'];
const MEDIA_TYPES = { movies: 'movies', tv: 'shows', anime: 'anime' };

function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function invalid(message) { const error = new Error(message); error.code = 'SIMKL_FAVORITES_INVALID_RESPONSE'; return error; }

function rows(value, name) {
  const result = Array.isArray(value) ? value : value?.[name] ?? value?.lists ?? value?.items;
  if (!Array.isArray(result)) throw invalid('Simkl returned an invalid favorites ' + name + ' response');
  return result;
}

function rejectPremium(value) {
  if (value?.error === 'premium_only' || value?.code === 'premium_only') {
    const error = new Error('Simkl Favorites require PRO/VIP');
    error.code = 'SIMKL_FAVORITES_PREMIUM_ONLY';
    throw error;
  }
  if (!object(value) && !Array.isArray(value)) throw invalid('Simkl returned an invalid favorites response');
}

function pageCount(value, fallback) {
  const pages = Number(value?.pagination?.total_pages ?? value?.pagination?.pages ?? value?.total_pages ?? value?.pages);
  return Number.isInteger(pages) && pages > 0 ? pages : fallback;
}

export function createSimklFavoritesRepository({ provider, activitiesProvider = null, now = () => Date.now() } = {}) {
  if (!provider || typeof provider.request !== 'function' || typeof provider.getAccountId !== 'function') {
    throw new TypeError('Simkl provider adapter is required');
  }

  function accountId() {
    const id = String(provider.getAccountId() || '');
    if (!id) throw new Error('Simkl account is not available');
    return id;
  }

  function assertAccount(expected) {
    if (accountId() !== expected) {
      const error = new Error('Simkl account changed during favorites request');
      error.code = 'ACCOUNT_CONTEXT_CHANGED';
      throw error;
    }
  }

  async function getActivities(force = false) {
    const expected = accountId();
    if (activitiesProvider?.getActivities) {
      const value = await activitiesProvider.getActivities(force);
      assertAccount(expected);
      return value;
    }
    const value = await provider.request('GET', '/sync/activities', null, { cacheKey: 'activities', cacheTtlMs: force ? 0 : 20_000, retryReadOnce: true });
    assertAccount(expected);
    rejectPremium(value);
    if (!object(value)) throw invalid('Simkl returned an invalid activities response');
    return value;
  }

  async function getFavoriteLists(expected = accountId()) {
    const id = expected;
    const result = [];
    let page = 1;
    let expectedPages = Infinity;
    while (page <= expectedPages) {
      const value = await provider.request('GET', '/lists/user/' + encodeURIComponent(id) + '?limit=500&page=' + page, null, {
        cacheKey: null, retryReadOnce: true
      });
      assertAccount(id);
      rejectPremium(value);
      const current = rows(value, 'lists');
      for (const list of current) {
        if (!object(list) || String(list.type || '').toLowerCase() !== 'favorite') continue;
        const mediaType = String(list.media_type || list.mediaType || '').toLowerCase();
        const collection = MEDIA_TYPES[mediaType];
        if (collection) result.push({ ...list, media_type: collection, _provider_media_type: mediaType });
      }
      expectedPages = Math.min(expectedPages, pageCount(value, current.length >= 500 ? page + 1 : page));
      if (!current.length || page >= expectedPages) break;
      page += 1;
    }
    if (!result.length) return result;
    return result;
  }

  async function getListItems(list, expected = accountId()) {
    const id = list?.id ?? list?.list_id;
    if (id === null || typeof id === 'undefined' || id === '') throw invalid('Simkl favorite list has no id');
    const mediaType = String(list._provider_media_type || list.media_type || list.mediaType || '').toLowerCase();
    const collection = MEDIA_TYPES[mediaType] || (COLLECTIONS.includes(mediaType) ? mediaType : '');
    if (!collection) throw invalid('Simkl favorite list has no supported media type');
    const result = [];
    let page = 1;
    let expectedPages = Infinity;
    while (page <= expectedPages) {
      const value = await provider.request('GET', '/lists/' + encodeURIComponent(String(id)) + '?limit=500&page=' + page, null, {
        cacheKey: null, retryReadOnce: true
      });
      assertAccount(expected);
      rejectPremium(value);
      const current = rows(value, 'items');
      if (current.some((item) => !object(item) || !object(item.ids) || item.ids.simkl_id === null || typeof item.ids.simkl_id === 'undefined')) {
        throw invalid('Simkl returned a malformed favorites item');
      }
      result.push(...current.map((item) => ({ ...item, _collection: collection })));
      expectedPages = Math.min(expectedPages, pageCount(value, current.length >= 500 ? page + 1 : page));
      if (!current.length || page >= expectedPages) break;
      page += 1;
    }
    return result;
  }

  async function getSnapshot() {
    const expected = accountId();
    const lists = await getFavoriteLists(expected);
    assertAccount(expected);
    const byCollection = Object.fromEntries(COLLECTIONS.map((collection) => [collection, []]));
    for (const list of lists) {
      assertAccount(expected);
      const collection = list.media_type || list.mediaType;
      if (!COLLECTIONS.includes(collection)) throw invalid('Simkl favorite list has an invalid media type');
      const items = await getListItems(list, expected);
      assertAccount(expected);
      byCollection[collection].push(...items);
    }
    return byCollection;
  }

  function payload(items) {
    const result = { movies: [], shows: [], anime: [] };
    for (const item of items) if (COLLECTIONS.includes(item.collection)) result[item.collection].push(item.body);
    return result;
  }

  async function mutate(method, items) {
    const expected = accountId();
    if (!Array.isArray(items)) throw invalid('Simkl favorites mutation items must be an array');
    const result = method === 'add'
      ? { added: 0, updated: 0, existing: 0, not_found: [], wrong_type: [], lists: {} }
      : { deleted: 0, not_found: [], lists: {} };

    for (let offset = 0; offset < items.length; offset += 1000) {
      const grouped = payload(items.slice(offset, offset + 1000));
      const count = COLLECTIONS.reduce((total, collection) => total + grouped[collection].length, 0);
      if (!count) continue;

      const response = await provider.request('POST', method === 'add' ? '/lists/favorites' : '/lists/favorites/remove', grouped, { deduplicate: false });
      assertAccount(expected);
      rejectPremium(response);
      if (!object(response) || !Object.keys(response).length || response.error || response.status === 429
        || !object(response.lists) || !Array.isArray(response.not_found)) {
        throw invalid('Simkl returned an invalid favorites mutation response');
      }

      if (method === 'add') {
        if (!Number.isInteger(response.added) || !Number.isInteger(response.updated) || !Number.isInteger(response.existing)
          || !Array.isArray(response.wrong_type) || response.not_found.length || response.wrong_type.length) {
          throw invalid('Simkl rejected a favorites add mutation');
        }
        result.added += response.added;
        result.updated += response.updated;
        result.existing += response.existing;
        result.not_found.push(...response.not_found);
        result.wrong_type.push(...response.wrong_type);
      } else {
        if (!Number.isInteger(response.deleted)) throw invalid('Simkl returned an invalid favorites remove response');
        result.deleted += response.deleted;
        result.not_found.push(...response.not_found);
      }
      result.lists = response.lists;
    }
    return result;
  }

  return Object.freeze({ getActivities, getFavoriteLists, getListItems, getSnapshot, add: (items) => mutate('add', items), remove: (items) => mutate('remove', items), now });
}
