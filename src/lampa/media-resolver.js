import { resolveMediaIdentity } from '../shared/media-identity-resolver.js';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function yearOf(value) {
  const year = Number.parseInt(value?.year || value?.release_date?.slice?.(0, 4) ||
    value?.first_air_date?.slice?.(0, 4), 10);
  return Number.isInteger(year) && year > 1800 ? year : null;
}

function runtimeOf(value) {
  const runtime = Number.parseFloat(value?.runtime || value?.duration || '');
  return Number.isFinite(runtime) && runtime > 0 ? runtime : null;
}

function simklMedia(entry) {
  return entry?.movie || entry?.show || entry?.anime || null;
}

function simklIdentity(media, collection, format) {
  const ids = media?.ids || {};
  return {
    provider: { id: null, collection },
    externalIds: Object.fromEntries(Object.entries(ids)
      .filter(([namespace, value]) => namespace !== 'simkl' && namespace !== 'simkl_id' && value !== null && typeof value !== 'undefined' && value !== '')
      .map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
    title: media?.title || media?.name || '',
    originalTitle: media?.original_title || media?.original_name || '',
    year: yearOf(media),
    runtime: runtimeOf(media),
    mediaFormat: format || (collection === 'movies' ? 'movie' : 'tv')
  };
}

function tmdbIdentity(card, collection, format) {
  return {
    provider: { id: null, collection },
    externalIds: {
      tmdb: card?.id === null || typeof card?.id === 'undefined' ? null : String(card.id),
      imdb: card?.imdb_id || card?.external_ids?.imdb_id || card?.ids?.imdb || null,
      tvdb: card?.tvdb_id || card?.external_ids?.tvdb_id || card?.ids?.tvdb || null
    },
    title: card?.title || card?.name || '',
    originalTitle: card?.original_title || card?.original_name || '',
    year: yearOf(card),
    runtime: runtimeOf(card),
    mediaFormat: format || (collection === 'movies' ? 'movie' : 'tv')
  };
}

export function createLampaMediaResolver({ Lampa, cardContext, logger = null, enrichIdentityCandidates = null } = {}) {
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

  function withSimklIdentity(card, media, collection, format) {
    const resolved = {
      ...card,
      title: card.title || card.name || media.title || media.name || '',
      year: yearOf(card) || yearOf(media) || undefined,
      runtime: runtimeOf(card) || runtimeOf(media) || undefined,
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

  async function enrichCardIdentity(card, collection) {
    if (!isObject(card) || !['movies', 'shows', 'anime'].includes(collection)) return card;
    const cardContextFormat = cardContext.resolve?.(card)?.mediaFormat || '';
    const format = collection === 'movies' ||
      (collection === 'anime' && String(card.media_type || card.type || cardContextFormat).toLowerCase() === 'movie')
      ? 'movie' : 'tv';
    if (format !== 'movie' || runtimeOf(card)) return card;
    const tmdbId = card.ids?.tmdb || (String(card.source || card._source || '').toLowerCase() === 'tmdb' ? card.id : null);
    if (tmdbId === null || typeof tmdbId === 'undefined' || tmdbId === '') return card;

    const detail = await request('movie/' + encodeURIComponent(String(tmdbId)));
    const targetIdentity = {
      provider: { id: null, collection },
      externalIds: {
        ...(card.ids || {}),
        tmdb: String(tmdbId)
      },
      title: card.title || card.name || '',
      year: yearOf(card),
      mediaFormat: format
    };
    const match = resolveMediaIdentity(targetIdentity, [tmdbIdentity(detail, collection, format)]);
    const runtime = runtimeOf(detail);
    if (match.state !== 'resolved' || !runtime) return card;

    const enriched = { ...card, runtime };
    cardContext.remember(enriched, {
      catalog: collection,
      source: card.source || card._source || 'tmdb',
      mediaFormat: format
    });
    return enriched;
  }

  function candidateResult(card, method, media, collection, format) {
    if (!card?.id) return { state: 'mismatch', method, reason: 'missing-tmdb-id' };
    const identity = tmdbIdentity(card, collection, format);
    const match = resolveMediaIdentity(simklIdentity(media, collection, format), [identity]);
    if (match.state !== 'resolved') {
      return { state: 'mismatch', method, reason: match.method, card, identity };
    }
    return {
      state: 'resolved',
      method,
      card: withSimklIdentity(card, media, collection, format),
      identity,
      matchMethod: match.method
    };
  }

  function selectCandidates(results, media, collection, format) {
    const valid = results.filter((result) => result?.state === 'resolved');
    const identities = valid.map((result) => result.identity);
    const match = resolveMediaIdentity(simklIdentity(media, collection, format), identities);
    if (match.state === 'resolved') {
      const selected = valid.find((result) => result.identity === match.candidate);
      return selected.card;
    }
    const error = new Error(match.state === 'ambiguous'
      ? 'TMDB returned multiple cards for the same external identity'
      : 'TMDB could not confirm the Simkl identity');
    error.code = match.state === 'ambiguous' ? 'AMBIGUOUS_TMDB_MATCH' : 'TMDB_IDENTITY_NOT_FOUND';
    error.details = { method: match.method, candidateCount: identities.length, collection, format };
    throw error;
  }

  async function loadCandidate(id, method, media, collection, format) {
    const card = await request(method + '/' + encodeURIComponent(String(id)));
    return candidateResult(card, method, media, collection, format);
  }

  async function resolve(entry, collection, { candidates = [] } = {}) {
    if (!isObject(entry) || !['movies', 'shows', 'anime'].includes(collection)) {
      throw new TypeError('A Simkl entry and collection are required');
    }
    let resolvedEntry = entry;
    let media = simklMedia(resolvedEntry);
    if (!isObject(media)) throw new Error('Simkl media data is missing');
    const format = mediaFormat(collection, resolvedEntry);
    let identity = simklIdentity(media, collection, format);
    if (Array.isArray(candidates) && candidates.length > 1) {
      let peerIdentities = candidates
        .map((candidate) => simklMedia(candidate))
        .filter(Boolean)
        .map((peer) => simklIdentity(peer, collection, format));
      let peerMatch = resolveMediaIdentity(identity, peerIdentities);
      if (peerMatch.state === 'ambiguous' && typeof enrichIdentityCandidates === 'function') {
        const enriched = await enrichIdentityCandidates(collection, candidates, identity);
        const simklId = String(media.ids?.simkl ?? media.ids?.simkl_id ?? '');
        candidates = enriched;
        resolvedEntry = candidates.find((candidate) => {
          const peer = simklMedia(candidate);
          return String(peer?.ids?.simkl ?? peer?.ids?.simkl_id ?? '') === simklId;
        }) || entry;
        media = simklMedia(resolvedEntry);
        identity = simklIdentity(media, collection, format);
        peerIdentities = candidates
          .map((candidate) => simklMedia(candidate))
          .filter(Boolean)
          .map((peer) => simklIdentity(peer, collection, format));
        peerMatch = resolveMediaIdentity(identity, peerIdentities);
      }
      if (peerMatch.state === 'ambiguous') {
        const error = new Error('Multiple Simkl records share this external identity and cannot be distinguished safely');
        error.code = 'AMBIGUOUS_SIMKL_IDENTITY';
        error.details = { collection, method: peerMatch.method, candidates: peerMatch.candidates.length };
        throw error;
      }
    }
    const ids = media.ids || {};
    const methods = [format];
    const tmdbId = ids.tmdb || ids.tmdb_id;
    const externalId = ids.imdb || ids.imdb_id || ids.tvdb || ids.tvdb_id;
    const externalSource = ids.imdb || ids.imdb_id ? 'imdb_id' : 'tvdb_id';

    if (tmdbId) {
      const results = await Promise.all(methods.map((method) =>
        loadCandidate(tmdbId, method, media, collection, format)
          .catch((error) => ({ state: 'error', error, method }))));
      try {
        return selectCandidates(results, media, collection, format);
      } catch (error) {
        if (!externalId || error.code === 'AMBIGUOUS_TMDB_MATCH') throw error;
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
      return selectCandidates(results, media, collection, format);
    }

    throw new Error('Simkl item has no usable TMDB, IMDb or TVDB identifier');
  }

  function log(level, event, details) {
    logger?.[level]?.('media_resolver.' + event, details);
  }

  return Object.freeze({ resolve, enrichCardIdentity });
}