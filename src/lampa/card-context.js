const ALLOWED_CATALOGS = new Set(['anime', 'movies', 'shows', 'unknown']);

function normalizeCatalog(value) {
  const normalized = String(value || '').toLowerCase();
  if (normalized === 'movie') return 'movies';
  if (normalized === 'tv' || normalized === 'show') return 'shows';
  return ALLOWED_CATALOGS.has(normalized) ? normalized : 'unknown';
}

function normalizeMediaFormat(card, context) {
  const canonical = (value) => {
    const format = String(value || '').toLowerCase().replace(/[\s_-]+/g, '');
    if (['movie', 'movies', 'film', 'films'].includes(format)) return 'movie';
    if (['tv', 'show', 'shows', 'series', 'tvshow', 'tvshows'].includes(format)) return 'tv';
    if (format === 'anime') return 'anime';
    return '';
  };

  return canonical(card.media_type) ||
    canonical(context.mediaFormat) ||
    canonical(card.type) ||
    (card.number_of_seasons || card.first_air_date ? 'tv' :
      card.release_date && !card.first_air_date ? 'movie' : 'unknown');
}

function normalizeIds(ids = {}) {
  const result = {};
  for (const [namespace, value] of Object.entries(ids || {})) {
    if (value === null || typeof value === 'undefined' || value === '') continue;
    result[String(namespace).toLowerCase()] = String(value);
  }
  return result;
}

function cardIdentityKeys(card) {
  const mediaFormat = String(card.media_type || card.type || 'unknown').toLowerCase();
  const ids = normalizeIds(card.ids || {});
  const keys = Object.keys(ids).sort().map((namespace) => 'external:' + namespace + ':' + ids[namespace] + ':' + mediaFormat);
  if (card.id !== null && typeof card.id !== 'undefined') {
    keys.push('lampa-id:' + String(card.id) + ':' + mediaFormat);
  }
  return keys;
}

export function normalizeLampaCard(card, context = {}) {
  if (!card || typeof card !== 'object') throw new TypeError('Lampa card must be an object');

  const mediaFormat = normalizeMediaFormat(card, context);
  const explicitCatalog = normalizeCatalog(context.catalog || card.lampa_sync_catalog || card.catalog || card.category ||
    (String(card.type || '').toLowerCase() === 'anime' ? 'anime' : ''));
  // Favorite cards are persisted independently of the card-context WeakMap.
  // A native movie/tv format is sufficient to recover its Simkl collection;
  // an anime card still needs an explicit anime marker because anime TV and
  // movie records can otherwise be indistinguishable from ordinary media.
  const catalog = explicitCatalog !== 'unknown' ? explicitCatalog :
    mediaFormat === 'movie' ? 'movies' : mediaFormat === 'tv' ? 'shows' : 'unknown';
  const source = String(context.source || card.source || card._source || 'unknown');

  const ids = normalizeIds({
    ...(card.ids || {}),
    ...(card.tmdb_id !== null && typeof card.tmdb_id !== 'undefined' && card.tmdb_id !== '' ? { tmdb: card.tmdb_id } : {}),
    ...(card.imdb_id !== null && typeof card.imdb_id !== 'undefined' && card.imdb_id !== '' ? { imdb: card.imdb_id } : {}),
    ...(card.tvdb_id !== null && typeof card.tvdb_id !== 'undefined' && card.tvdb_id !== '' ? { tvdb: card.tvdb_id } : {})
  });
  const sourceName = source.toLowerCase();
  if (!ids.tmdb && ['tmdb', 'cub'].includes(sourceName) && card.id !== null && typeof card.id !== 'undefined' && card.id !== '') {
    ids.tmdb = String(card.id);
  }
  if (!ids.imdb && sourceName === 'imdb' && card.id !== null && typeof card.id !== 'undefined' && card.id !== '') {
    ids.imdb = String(card.id);
  }
  if (!ids.tvdb && sourceName === 'tvdb' && card.id !== null && typeof card.id !== 'undefined' && card.id !== '') {
    ids.tvdb = String(card.id);
  }

  return Object.freeze({
    title: String(card.title || card.name || '').trim(),
    year: Number.parseInt(card.year || (card.release_date || card.first_air_date || '').slice(0, 4), 10) || null,
    runtime: Number.parseFloat(card.runtime || card.duration || '') || null,
    source,
    catalog,
    mediaFormat,
    ids,
    lampaId: card.id === null || typeof card.id === 'undefined' ? null : String(card.id),
    raw: card
  });
}

export function createCardContextAdapter() {
  const byObject = new WeakMap();
  const byToken = new Map();
  const byIdentity = new Map();
  let sequence = 0;

  function remember(card, context = {}) {
    if (!card || typeof card !== 'object') throw new TypeError('Lampa card must be an object');
    const normalized = Object.freeze({
      catalog: normalizeCatalog(context.catalog),
      source: String(context.source || card.source || card._source || 'unknown'),
      mediaFormat: String(context.mediaFormat || card.media_type || card.type || 'unknown').toLowerCase()
    });
    const token = 'ctx-' + (++sequence);
    byObject.set(card, normalized);
    byToken.set(token, normalized);
    for (const identity of cardIdentityKeys(card)) {
      const contexts = byIdentity.get(identity) || [];
      if (!contexts.some((entry) => entry.catalog === normalized.catalog && entry.source === normalized.source)) {
        contexts.push(normalized);
      }
      byIdentity.set(identity, contexts);
    }

    try {
      Object.defineProperty(card, 'lampa_sync_context_token', {
        configurable: true, enumerable: true, writable: true, value: token
      });
      Object.defineProperty(card, 'lampa_sync_catalog', {
        configurable: true, enumerable: true, writable: true, value: normalized.catalog
      });
    } catch {
      card.lampa_sync_context_token = token;
      card.lampa_sync_catalog = normalized.catalog;
    }
    return card;
  }

  function resolve(card) {
    if (!card || typeof card !== 'object') return { state: 'unknown', catalog: 'unknown' };
    const direct = byObject.get(card);
    if (direct) return { state: 'resolved', ...direct };
    const token = card.lampa_sync_context_token;
    if (token && byToken.has(token)) return { state: 'resolved', ...byToken.get(token) };

    const matches = cardIdentityKeys(card).flatMap((key) => byIdentity.get(key) || []);
    const unique = [...new Map(matches.map((entry) => [entry.source + ':' + entry.catalog, entry])).values()];
    if (unique.length === 1) return { state: 'resolved', ...unique[0] };
    if (unique.length > 1) return { state: 'ambiguous', catalog: 'unknown' };
    return { state: 'unknown', catalog: 'unknown' };
  }

  return Object.freeze({ remember, resolve });
}

export function attachCatalogContext(card, context) {
  if (!card || typeof card !== 'object') throw new TypeError('Lampa card must be an object');
  card.lampa_sync_catalog = normalizeCatalog(context?.catalog);
  return card;
}
