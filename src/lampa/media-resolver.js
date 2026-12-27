function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeTitle(value) {
  return String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function yearOf(value) {
  const year = Number.parseInt(value?.year || value?.release_date?.slice?.(0, 4) ||
    value?.first_air_date?.slice?.(0, 4), 10);
  return Number.isInteger(year) && year > 1800 ? year : null;
}

function titleAliases(value) {
  return [value?.title, value?.name, value?.original_title, value?.original_name]
    .map(normalizeTitle).filter(Boolean);
}

function titleYearMatch(expected, actual) {
  const expectedTitles = titleAliases(expected);
  const actualTitles = titleAliases(actual);
  if (!expectedTitles.some((title) => actualTitles.includes(title))) return false;
  const expectedYear = yearOf(expected);
  const actualYear = yearOf(actual);
  return !(expectedYear && actualYear && expectedYear !== actualYear);
}

function externalIdMatches(ids, card) {
  if (!isObject(ids) || !isObject(card)) return false;
  const expected = {
    imdb: ids.imdb || ids.imdb_id,
    tvdb: ids.tvdb || ids.tvdb_id
  };
  const actual = {
    imdb: card.imdb_id || card.external_ids?.imdb_id || card.ids?.imdb,
    tvdb: card.tvdb_id || card.external_ids?.tvdb_id || card.ids?.tvdb
  };
  return ['imdb', 'tvdb'].some((key) => expected[key] && actual[key] &&
    String(expected[key]).toLowerCase() === String(actual[key]).toLowerCase());
}

export function createLampaMediaResolver({ Lampa, cardContext, logger = null } = {}) {
  if (!cardContext?.remember) throw new TypeError('Lampa card context adapter is required');
  const tmdb = Lampa?.Api?.sources?.tmdb || null;

  function request(method) {
    if (!tmdb || typeof tmdb.get !== 'function') {
      return Promise.reject(new Error('Lampa TMDB source is unavailable'));
    }
    return new Promise((resolve, reject) => {
      try {
        tmdb.get(method, {}, (data) => {
          if (isObject(data)) resolve(data);
          else reject(new Error('TMDB returned an incomplete response'));
        }, () => reject(new Error('TMDB request failed')), { life: 10080 });
      } catch (error) {
        reject(error);
      }
    });
  }

  function mediaFormat(collection, entry) {
    if (collection === 'movies') return 'movie';
    if (collection === 'shows') return 'tv';
    const animeType = String(entry?.anime_type || '').toLowerCase();
    return animeType === 'movie' ? 'movie' : 'tv';
  }

  function expectedMethods(collection, format) {
    if (collection === 'anime') return [format];
    return [format];
  }

  function withSimklIdentity(card, media, collection, format) {
    const resolved = {
      ...card,
      title: card.title || card.name || media.title || media.name || '',
      year: yearOf(card) || yearOf(media) || undefined,
      media_type: format,
      lampa_sync_catalog: collection,
      ids: { ...(card.ids || {}), ...(media.ids || {}), tmdb: card.id }
    };
    cardContext.remember(resolved, {
      catalog: collection,
      source: 'tmdb',
      mediaFormat: format
    });
    return resolved;
  }

  function validateCandidate(card, media) {
    if (!card?.id) return { valid: false, reason: 'missing-tmdb-id' };
    const externalMatch = externalIdMatches(media.ids || {}, card);
    const titleMatch = titleYearMatch(media, card);
    const expectedTitles = titleAliases(media);
    const actualTitles = titleAliases(card);
    const expectedYear = yearOf(media);
    const actualYear = yearOf(card);
    const titleContradiction = expectedTitles.length > 0 && actualTitles.length > 0 &&
      !expectedTitles.some((title) => actualTitles.includes(title));
    const yearContradiction = Boolean(expectedYear && actualYear && expectedYear !== actualYear);

    // External IDs are references, not unique identities: Simkl can associate
    // the same TMDB/IMDb ID with distinct cuts or related titles. An ID match
    // must never override contradictory title/year metadata.
    if (titleContradiction || yearContradiction) {
      return { valid: false, reason: titleContradiction ? 'title-mismatch' : 'year-mismatch', externalMatch };
    }
    return externalMatch || titleMatch
      ? { valid: true, externalMatch, titleMatch }
      : { valid: false, reason: 'identity-mismatch' };
  }

  async function loadCandidate(id, method, media, collection, format) {
    const card = await request(method + '/' + encodeURIComponent(String(id)));
    const validation = validateCandidate(card, media);
    if (!validation.valid) return { state: 'mismatch', method, card };
    return {
      state: 'resolved',
      method,
      card: withSimklIdentity(card, media, collection, method),
      externalMatch: validation.externalMatch,
      titleMatch: validation.titleMatch
    };
  }

  function selectCandidates(results) {
    const matches = results.filter((result) => result?.state === 'resolved');
    const externalMatches = matches.filter((result) => result.externalMatch);
    if (externalMatches.length === 1) return externalMatches[0].card;
    if (externalMatches.length > 1) {
      const error = new Error('TMDB external identifier matched multiple cards');
      error.code = 'AMBIGUOUS_TMDB_MATCH';
      throw error;
    }
    if (matches.length === 1) return matches[0].card;
    if (matches.length > 1) {
      const error = new Error('TMDB returned multiple title/year matches');
      error.code = 'AMBIGUOUS_TMDB_MATCH';
      throw error;
    }
    const error = new Error('TMDB could not confirm the Simkl identity');
    error.code = 'TMDB_IDENTITY_NOT_FOUND';
    throw error;
  }

  async function resolve(entry, collection) {
    if (!isObject(entry) || !['movies', 'shows', 'anime'].includes(collection)) {
      throw new TypeError('A Simkl entry and collection are required');
    }
    const media = entry.movie || entry.show || entry.anime;
    if (!isObject(media)) throw new Error('Simkl media data is missing');
    const ids = media.ids || {};
    const format = mediaFormat(collection, entry);
    const methods = expectedMethods(collection, format);
    const tmdbId = ids.tmdb || ids.tmdb_id;
    const externalId = ids.imdb || ids.imdb_id || ids.tvdb || ids.tvdb_id;
    const externalSource = ids.imdb || ids.imdb_id ? 'imdb_id' : 'tvdb_id';

    if (tmdbId) {
      const results = await Promise.all(methods.map((method) =>
        loadCandidate(tmdbId, method, media, collection, format)
          .catch((error) => ({ state: 'error', error, method }))));
      try {
        return selectCandidates(results);
      } catch (error) {
        if (!externalId) throw error;
        log('warn', 'tmdb_id_identity_mismatch', {
          collection,
          simklId: ids.simkl || ids.simkl_id || null,
          tmdbId: String(tmdbId),
          reason: error.code || 'TMDB_IDENTITY_NOT_FOUND'
        });
      }
    }

    if (externalId) {
      const found = await request('find/' + encodeURIComponent(String(externalId)) +
        '?external_source=' + externalSource);
      const candidates = [];
      for (const method of methods) {
        const rows = found?.[method + '_results'];
        for (const item of Array.isArray(rows) ? rows : []) {
          if (item?.id) candidates.push({ id: item.id, method });
        }
      }
      if (!candidates.length) {
        const error = new Error('TMDB external-ID search returned no matching candidates');
        error.code = 'TMDB_IDENTITY_NOT_FOUND';
        throw error;
      }
      const results = await Promise.all(candidates.map(({ id, method }) =>
        loadCandidate(id, method, media, collection, format)
          .catch((error) => ({ state: 'error', error, method }))));
      return selectCandidates(results);
    }

    throw new Error('Simkl item has no usable TMDB, IMDb or TVDB identifier');
  }

  function log(level, event, details) {
    logger?.[level]?.('media_resolver.' + event, details);
  }

  return Object.freeze({ resolve });
}