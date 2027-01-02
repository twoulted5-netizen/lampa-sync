import { normalizeLampaCard } from '../../lampa/card-context.js';
import { resolveMediaIdentity } from '../../shared/media-identity-resolver.js';

const COLLECTION_BY_CATALOG = Object.freeze({ anime: 'anime', movies: 'movies', shows: 'shows' });
const COLLECTIONS = ['movies', 'shows', 'anime'];

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function canonicalSimklId(ids) {
  const value = ids?.simkl ?? ids?.simkl_id ?? null;
  return value === null || typeof value === 'undefined' || value === '' ? '' : String(value);
}

function mediaFromEntry(entry) {
  return entry?.movie || entry?.show || entry?.anime || null;
}

function externalKey(ids) {
  return Object.keys(ids || {}).sort()
    .filter((key) => ids[key] !== null && typeof ids[key] !== 'undefined' && ids[key] !== '')
    .map((key) => key + ':' + String(ids[key])).join('|');
}

function collectionFromMediaFormat(value) {
  const format = String(value || '').toLowerCase().replace(/[\s_-]+/g, '');
  if (['movie', 'movies', 'film', 'films'].includes(format)) return 'movies';
  if (['tv', 'show', 'shows', 'series', 'tvshow', 'tvshows'].includes(format)) return 'shows';
  return null;
}

// Lampa's media format describes presentation, not Simkl's catalogue.
// TV-format cards can live in Shows or Anime; movie-format cards can live in
// Movies or Anime. Always read both possible collections before concluding
// that an item is absent. If the format is genuinely unknown, fall back to an
// explicit catalogue hint; without one, inspect all supported collections.
function collectionsForStatusRead(mediaFormat, catalogHint) {
  const formatCollection = collectionFromMediaFormat(mediaFormat);
  if (formatCollection === 'shows') return ['shows', 'anime'];
  if (formatCollection === 'movies') return ['movies', 'anime'];
  const hintedCollection = COLLECTION_BY_CATALOG[catalogHint] || null;
  return hintedCollection ? [hintedCollection] : COLLECTIONS;
}

function lampaFavoriteCollection(card) {
  return collectionFromMediaFormat(card.mediaFormat) || 'unknown';
}

function candidateIdentity(entry, collection) {
  const media = mediaFromEntry(entry);
  if (!media) return null;
  return {
    provider: { id: canonicalSimklId(media.ids || {}) || null, collection },
    externalIds: Object.fromEntries(Object.entries(media.ids || {})
      .filter(([key, value]) => key !== 'simkl' && key !== 'simkl_id' &&
        value !== null && typeof value !== 'undefined' && value !== '')
      .map(([key, value]) => [key.toLowerCase(), String(value)])),
    title: media.title || media.name || '',
    year: Number.parseInt(media.year, 10) || null,
    runtime: Number.parseFloat(media.runtime || media.duration || '') || null,
    mediaFormat: collection === 'movies' || (collection === 'anime' && String(entry?.anime_type || '').toLowerCase() === 'movie') ? 'movie' : 'tv',
    animeType: collection === 'anime' ? entry?.anime_type || media?.anime_type || null : null,
    status: entry.status || null
  };
}

function normalizedTarget(normalized, collection) {
  return {
    provider: { id: canonicalSimklId(normalized.ids) || null, collection },
    externalIds: Object.fromEntries(Object.entries(normalized.ids || {})
      .filter(([key, value]) => key !== 'simkl' && key !== 'simkl_id' &&
        value !== null && typeof value !== 'undefined' && value !== '')
      .map(([key, value]) => [key.toLowerCase(), String(value)])),
    title: normalized.title,
    year: normalized.year || null,
    runtime: normalized.runtime || null,
    mediaFormat: normalized.mediaFormat || 'unknown',
    animeType: collection === 'anime' ? normalized.animeType || normalized.raw?.anime_type || null : null
  };
}

export function createWatchlistService({
  provider, library, storage, favorites, cardContext, statusService, enrichCardIdentity = null, logger = null
} = {}) {
  if (!provider || typeof provider.request !== 'function') throw new TypeError('Provider adapter is required');
  if (!library || typeof library.getCollections !== 'function') throw new TypeError('Simkl library repository is required');
  if (!storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') throw new TypeError('Storage adapter is required');
  if (!favorites || typeof favorites.get !== 'function') throw new TypeError('Lampa Favorites adapter is required');
  if (!cardContext || typeof cardContext.resolve !== 'function') throw new TypeError('Card context adapter is required');
  if (!statusService) throw new TypeError('Status service is required');

  const stateKey = 'lampa_sync_watchlater_sync_v1';
  let mutationDepth = 0;
  const expectedLocalMutations = new Map();
  const statusListeners = new Set();
  let unsubscribeAdd = null;
  let unsubscribeRemove = null;

  function localMutationKey(method, card) {
    return method + ':' + String(card?.id ?? '') + ':' + String(lampaFavoriteCollection({ mediaFormat: card?.media_type || card?.type }));
  }

  function markLocalMutation(method, card) {
    const now = Date.now();
    for (const [key, expiresAt] of expectedLocalMutations) if (expiresAt <= now) expectedLocalMutations.delete(key);
    expectedLocalMutations.set(localMutationKey(method, card), now + 2500);
  }

  function consumeLocalMutation(method, card) {
    const key = localMutationKey(method, card);
    const expiresAt = expectedLocalMutations.get(key) || 0;
    expectedLocalMutations.delete(key);
    return expiresAt > Date.now();
  }

  function log(level, event, details = {}) {
    logger?.[level]?.('watchlist.' + event, details);
  }

  function emitStatusChange(card, status, target) {
    const change = Object.freeze({
      card,
      status: status || null,
      collection: target?.collection || null,
      target: target || null
    });
    for (const listener of statusListeners) {
      try { listener(change); }
      catch (error) {
        log('warn', 'status_listener_failed', {
          message: String(error?.message || 'unknown').slice(0, 160)
        });
      }
    }
  }

  function onStatusChange(listener) {
    if (typeof listener !== 'function') throw new TypeError('Status change listener must be a function');
    statusListeners.add(listener);
    return () => statusListeners.delete(listener);
  }

  function getState() {
    const accountId = library.getAccountId();
    const value = storage.get(stateKey, null);
    if (isObject(value) && String(value.account_id || '') === accountId) {
      if (!isObject(value.links)) value.links = {};
      // Older builds persisted local suppression and ownership exceptions.
      // Neither participates in synchronization: Simkl status is authoritative.
      let legacyStateCleaned = false;
      if (Object.prototype.hasOwnProperty.call(value, 'suppressed')) {
        delete value.suppressed;
        legacyStateCleaned = true;
      }
      Object.values(value.links).forEach((link) => {
        if (link && typeof link === 'object' && Object.prototype.hasOwnProperty.call(link, 'imported')) {
          delete link.imported;
          legacyStateCleaned = true;
        }
      });
      if (typeof value.initial_sync_completed_at !== 'string') value.initial_sync_completed_at = '';
      if (legacyStateCleaned) {
        try { saveState(value); }
        catch (error) {
          log('warn', 'legacy_local_exceptions_cleanup_failed', {
            message: String(error.message || 'unknown').slice(0, 160)
          });
        }
      }
      return value;
    }
    return { account_id: accountId, links: {}, initial_sync_completed_at: '' };
  }

  function saveState(state) {
    state.account_id = library.getAccountId();
    storage.set(stateKey, state);
    const verify = storage.get(stateKey, null);
    if (!isObject(verify) || String(verify.account_id || '') !== state.account_id) {
      throw new Error('Watch Later state verification failed');
    }
    return state;
  }

  function normalizeCard(card) {
    if (!isObject(card)) throw new TypeError('Lampa card is missing');
    const context = cardContext.resolve(card);
    let normalized = normalizeLampaCard(card, context.state === 'resolved' ? context : {});
    const localCollection = lampaFavoriteCollection(normalized);
    let linked = null;
    try {
      if (provider.getAccountId() && card.id !== null && typeof card.id !== 'undefined') {
        const matchingLinks = Object.values(getState().links).filter((link) => link &&
          String(link.lampa_id) === String(card.id) &&
          (!link.lampa_collection || localCollection === 'unknown' || link.lampa_collection === localCollection));
        linked = matchingLinks.length === 1 ? matchingLinks[0] : null;
      }
    } catch {}

    let catalog = context.state === 'resolved' ? context.catalog : normalized.catalog;
    let collection = COLLECTION_BY_CATALOG[catalog] || null;
    if (linked) {
      catalog = linked.catalog || catalog;
      collection = linked.collection || collection;
      normalized = {
        ...normalized,
        catalog,
        ids: { ...(normalized.ids || {}), ...(linked.ids || {}) },
        year: normalized.year || linked.year || null,
        title: normalized.title || linked.title || '',
        runtime: normalized.runtime || linked.runtime || null
      };
    } else if (!collection) {
      const ids = normalized.ids || {};
      if (ids.mal || ids.anidb || ids.anilist || ids.kitsu || ids.animeplanet || ids.anisearch || normalized.catalog === 'anime') {
        collection = 'anime';
        normalized = { ...normalized, catalog: 'anime' };
      }
    }
    return { normalized, context, collection, linked };
  }

  function resolveCandidate(target, collection, rows) {
    const candidates = [];
    for (const entry of Array.isArray(rows) ? rows : []) {
      const identity = candidateIdentity(entry, collection);
      if (identity) candidates.push({ identity, entry });
    }
    const result = resolveMediaIdentity(target, candidates.map((item) => item.identity));
    if (result.state === 'resolved') {
      const found = candidates.find((item) => item.identity === result.candidate);
      return { state: 'resolved', collection, identity: found.identity, entry: found.entry };
    }
    return result;
  }

  async function resolveCard(card, { load = true } = {}) {
    let { normalized, context, collection: hint } = normalizeCard(card);
    const collections = collectionsForStatusRead(normalized.mediaFormat, hint);
    const itemsByCollection = load
      ? await library.getCollections(collections)
      : library.getCachedCollections();

    const matches = [];
    const ambiguous = [];
    const identityConflicts = [];
    for (const collection of collections) {
      let target = normalizedTarget(normalized, collection);
      let rows = itemsByCollection[collection];
      let result = resolveCandidate(target, collection, rows);
      if (result.state === 'ambiguous' && !normalized.runtime && typeof enrichCardIdentity === 'function') {
        try {
          const enrichedCard = await enrichCardIdentity(card, collection);
          const enrichedNormalized = normalizeLampaCard(enrichedCard, context);
          if (enrichedNormalized.runtime) {
            normalized = enrichedNormalized;
            target = normalizedTarget(normalized, collection);
            result = resolveCandidate(target, collection, rows);
          }
        } catch (error) {
          log('warn', 'card_identity_enrichment_failed', {
            collection,
            message: String(error?.message || 'unknown').slice(0, 160)
          });
        }
      }
      const missingAnimeType = collection === 'anime' &&
        result.state === 'not-found' && result.method === 'external-id-metadata';
      if ((result.state === 'ambiguous' || missingAnimeType) &&
          typeof library.enrichIdentityCandidates === 'function') {
        rows = await library.enrichIdentityCandidates(collection, rows, target);
        result = resolveCandidate(target, collection, rows);
      }
      if (result.state === 'resolved') matches.push(result);
      else if (result.state === 'ambiguous') ambiguous.push({ collection, candidates: result.candidates || [] });
      else if (result.state === 'not-found' && result.method === 'external-id-metadata') {
        identityConflicts.push({ collection, method: result.method });
      }
    }

    if (matches.length === 1 && ambiguous.length === 0 && identityConflicts.length === 0) {
      const match = matches[0];
      const media = mediaFromEntry(match.entry);
      const resolvedTarget = {
        state: 'resolved',
        collection: match.collection,
        status: match.entry.status || null,
        entry: match.entry,
        identity: match.identity,
        item: {
          ids: media.ids || {},
          title: media.title || media.name || normalized.title,
          year: Number.parseInt(media.year, 10) || normalized.year || undefined,
          runtime: Number.parseFloat(media.runtime || media.duration || '') || normalized.runtime || undefined
        },
        card,
        normalized: { ...normalized, catalog: match.collection },
        context: { ...context, state: 'resolved', catalog: match.collection }
      };
      if (card && typeof card === 'object') {
        cardContext.remember(card, {
          catalog: match.collection,
          source: normalized.source || card.source || 'lampa',
          mediaFormat: normalized.mediaFormat || card.media_type || card.type || 'unknown'
        });
      }
      return resolvedTarget;
    }

    if (matches.length > 1 || ambiguous.length > 0 || identityConflicts.length > 0) {
      return {
        state: 'ambiguous',
        reason: identityConflicts.length ? 'external_identity_conflict' : 'multiple_provider_records',
        candidates: matches.concat(ambiguous, identityConflicts),
        normalized,
        context
      };
    }

    if (!hint) {
      if (externalKey(normalized.ids)) {
        // Search all Simkl collections first: a Lampa movie-format card may
        // still be an Anime Movie. Only choose a default collection after no
        // existing Simkl identity was found anywhere.
        const fallbackCollection = collectionFromMediaFormat(normalized.mediaFormat);
        const fallbackNormalized = fallbackCollection
          ? { ...normalized, catalog: fallbackCollection }
          : normalized;
        return {
          state: 'not-found',
          collection: fallbackCollection,
          status: null,
          identity: normalizedTarget(fallbackNormalized, fallbackCollection),
          item: { ids: normalized.ids, title: normalized.title, year: normalized.year || undefined },
          card,
          normalized: fallbackNormalized,
          context
        };
      }
      return { state: 'unresolved', reason: 'lampa_catalog_context_missing', normalized, context };
    }

    return {
      state: 'not-found',
      collection: hint,
      status: null,
      identity: normalizedTarget(normalized, hint),
      item: { ids: normalized.ids, title: normalized.title, year: normalized.year || undefined },
      card, normalized, context
    };
  }

  function linkKey(target) {
    const ids = target.item?.ids || target.identity?.externalIds || {};
    const key = canonicalSimklId(ids) || externalKey(ids);
    return key ? target.collection + ':' + key : '';
  }

  function localCardIdentity(card, collection) {
    const normalized = normalizeLampaCard(card, cardContext.resolve(card));
    const resolvedCollection = collection && collection !== 'unknown'
      ? collection
      : lampaFavoriteCollection(normalized);
    return {
      provider: { id: null, collection: resolvedCollection === 'unknown' ? '' : resolvedCollection },
      externalIds: Object.fromEntries(Object.entries(normalized.ids || {})
        .filter(([namespace, value]) => namespace !== 'simkl' && namespace !== 'simkl_id' && value !== null && typeof value !== 'undefined' && value !== '')
        .map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
      title: normalized.title,
      year: normalized.year,
      runtime: normalized.runtime,
      mediaFormat: normalized.mediaFormat
    };
  }

  function findLocalLaterCard(card) {
    const cards = favorites.get('wath');
    const byReference = cards.find((item) => item === card);
    if (byReference) return byReference;
    if (card?.id === null || typeof card?.id === 'undefined') return null;

    const requestedFormat = String(card.media_type || card.type || cardContext.resolve(card)?.mediaFormat || '').toLowerCase();
    const matches = cards.filter((item) => {
      if (!item || String(item.id) !== String(card.id)) return false;
      const itemFormat = String(item.media_type || item.type || cardContext.resolve(item)?.mediaFormat || '').toLowerCase();
      return !requestedFormat || !itemFormat || requestedFormat === itemFormat;
    });
    return matches.length === 1 ? matches[0] : null;
  }

  async function waitForLocalCardRemoval(card, timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() <= deadline) {
      if (!favorites.get('wath').includes(card)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Lampa did not confirm Watch Later removal');
  }

  function findLaterCard(target) {
    const cards = favorites.get('wath');
    const expectedCollection = lampaFavoriteCollection(target.normalized || {});
    const targetIdentity = {
      provider: { id: null, collection: expectedCollection === 'unknown' ? '' : expectedCollection },
      externalIds: Object.fromEntries(Object.entries(target.item?.ids || {})
        .filter(([namespace, value]) => namespace !== 'simkl' && namespace !== 'simkl_id' && value !== null && typeof value !== 'undefined' && value !== '')
        .map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
      // Match the user's local card using Lampa's own title first. Simkl may
      // store the same Anime under a romanized/original title (e.g. Meitantei
      // Conan), while an exact shared TMDB ID links it to the Lampa title.
      // The title here disambiguates local Favorites entries; it is not the
      // cross-provider identity key.
      title: target.normalized?.title || target.card?.title || target.card?.name || target.item?.title || '',
      year: target.normalized?.year || target.card?.year || target.item?.year || null,
      runtime: target.item?.runtime || target.normalized?.runtime || null,
      mediaFormat: target.normalized?.mediaFormat || 'unknown'
    };
    const candidates = cards
      .filter((item) => {
        const actual = lampaFavoriteCollection(normalizeLampaCard(item, cardContext.resolve(item)));
        return !expectedCollection || expectedCollection === 'unknown' || !actual || actual === 'unknown' || actual === expectedCollection;
      })
      .map((card) => ({ card, identity: localCardIdentity(card, expectedCollection) }));
    const result = resolveMediaIdentity(targetIdentity, candidates.map((item) => item.identity));
    if (result.state !== 'resolved') return null;
    return candidates.find((item) => item.identity === result.candidate)?.card || null;
  }

  function saveLink(target) {
    const key = linkKey(target);
    if (!key || target.card?.id === null || typeof target.card?.id === 'undefined') return false;
    const state = getState();
    const ids = { ...(target.item?.ids || {}) };
    state.links[key] = {
      collection: target.collection,
      ids,
      title: target.item?.title || target.normalized?.title || '',
      year: target.item?.year || target.normalized?.year || null,
      runtime: target.item?.runtime || target.normalized?.runtime || null,
      lampa_collection: lampaFavoriteCollection(target.normalized || {}),
      catalog: target.normalized?.catalog || 'unknown',
      lampa_id: target.card.id
    };
    saveState(state);
    return true;
  }

  function linkedCardForStatusChange(link) {
    const card = {
      id: link?.lampa_id,
      title: link?.title || '',
      year: link?.year || null,
      ids: { ...(link?.ids || {}) }
    };
    const mediaFormat = link?.lampa_collection === 'shows'
      ? 'tv'
      : link?.lampa_collection === 'movies' ? 'movie' : '';
    if (mediaFormat) card.media_type = mediaFormat;
    const catalog = link?.catalog || (link?.collection === 'anime' ? 'anime' : link?.collection || 'unknown');
    cardContext.remember(card, { catalog, mediaFormat: mediaFormat || 'unknown' });
    return card;
  }

  function removeLink(target, card = null) {
    const state = getState();
    const key = linkKey(target);
    if (key) delete state.links[key];
    Object.keys(state.links).forEach((entryKey) => {
      const link = state.links[entryKey];
      if (!link || link.collection !== target.collection) return;
      const targetSimklId = canonicalSimklId(target.item?.ids || {});
      const linkSimklId = canonicalSimklId(link.ids || {});
      const sameSimklId = targetSimklId && linkSimklId && linkSimklId === targetSimklId;
      // Distinct Simkl cuts can share one Lampa/TMDB card ID. Once a
      // canonical Simkl ID is known, do not erase sibling links by card ID.
      const sameCard = !targetSimklId && card && String(link.lampa_id) === String(card.id);
      if (sameCard || sameSimklId) delete state.links[entryKey];
    });
    saveState(state);
  }

  async function updateLater(target, status) {
    if (!target.card) return { changed: false, reason: 'no-local-card' };
    const existing = findLaterCard(target);

    if (status === 'plantowatch') {
      if (!existing) {
        markLocalMutation('add', target.card);
        mutationDepth += 1;
        try { favorites.add(target.card, 'wath'); }
        catch (error) { consumeLocalMutation('add', target.card); throw error; }
        finally { mutationDepth -= 1; }
      }
      const confirmed = findLaterCard(target);
      if (!confirmed) throw new Error('Lampa did not confirm Watch Later insertion');
      saveLink(target);
      return { changed: !existing, card: confirmed };
    }

    if (existing) {
      markLocalMutation('remove', existing);
      mutationDepth += 1;
      try { favorites.remove(existing, 'wath'); }
      catch (error) { consumeLocalMutation('remove', existing); throw error; }
      finally { mutationDepth -= 1; }
      const remains = findLaterCard(target);
      if (remains) throw new Error('Lampa did not confirm Watch Later removal');
    }
    removeLink(target, existing);
    return { changed: Boolean(existing) };
  }

  function targetFromProviderEntry(entry, collection, card = null) {
    const media = mediaFromEntry(entry);
    if (!media) throw new Error('Simkl entry media is missing');
    const animeType = String(entry?.anime_type || media?.anime_type || '').toLowerCase();
    const mediaFormat = collection === 'movies' || (collection === 'anime' && animeType === 'movie') ? 'movie' : 'tv';
    const catalog = collection === 'anime' ? 'anime' : collection;
    const normalized = card
      ? normalizeLampaCard(card, cardContext.resolve(card))
      : { title: media.title || media.name || '', year: Number.parseInt(media.year, 10) || null, ids: media.ids || {}, mediaFormat, catalog, source: 'simkl' };
    normalized.catalog = catalog;
    normalized.mediaFormat = normalized.mediaFormat || mediaFormat;
    return {
      collection,
      item: { ids: media.ids || {}, title: media.title || media.name || '', year: Number.parseInt(media.year, 10) || undefined, runtime: Number.parseFloat(media.runtime || media.duration || '') || undefined },
      identity: candidateIdentity(entry, collection),
      normalized,
      card,
      entry
    };
  }

  function findLinkForProviderEntry(entry, collection) {
    const media = mediaFromEntry(entry);
    if (!media) return null;
    const targetIdentity = candidateIdentity(entry, collection);
    const state = getState();
    const keyedLinks = Object.entries(state.links).filter(([, link]) => link?.collection === collection);
    const candidates = keyedLinks.map(([key, link]) => ({
      key,
      link,
      identity: {
        provider: { id: canonicalSimklId(link.ids || {}) || null, collection },
        externalIds: Object.fromEntries(Object.entries(link.ids || {})
          .filter(([namespace, value]) => namespace !== 'simkl' && namespace !== 'simkl_id' && value !== null && typeof value !== 'undefined' && value !== '')
          .map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
        title: link.title || '',
        year: link.year || null,
        runtime: link.runtime || null,
        mediaFormat: link.lampa_collection === 'shows' ? 'tv' : 'movie'
      }
    }));
    const targetSimklId = targetIdentity.provider.id;
    let eligible = candidates;
    let identityTarget = targetIdentity;
    if (targetSimklId) {
      const exact = candidates.filter((item) => item.identity.provider.id === targetSimklId);
      if (exact.length === 1) return { key: exact[0].key, link: exact[0].link };
      if (exact.length > 1) return null;
      // Only legacy links without a canonical Simkl ID may use external-ID recovery.
      eligible = candidates.filter((item) => !item.identity.provider.id);
      identityTarget = { ...targetIdentity, provider: { id: null, collection } };
    }
    const result = resolveMediaIdentity(identityTarget, eligible.map((item) => item.identity));
    if (result.state !== 'resolved') return null;
    const found = eligible.find((item) => item.identity === result.candidate);
    return found ? { key: found.key, link: found.link } : null;
  }

  function cardIdCollision(card) {
    if (!card || card.id === null || typeof card.id === 'undefined') return null;
    const expectedCollection = lampaFavoriteCollection(normalizeLampaCard(card, cardContext.resolve(card)));
    return favorites.get('wath').find((existing) => {
      if (!existing || String(existing.id) !== String(card.id)) return false;
      const existingCollection = lampaFavoriteCollection(normalizeLampaCard(existing, cardContext.resolve(existing)));
      if (expectedCollection !== 'unknown' && existingCollection !== 'unknown' && expectedCollection !== existingCollection) return true;
      const targetIdentity = localCardIdentity(card, expectedCollection);
      const existingIdentity = localCardIdentity(existing, existingCollection);
      return resolveMediaIdentity(targetIdentity, [existingIdentity]).state !== 'resolved';
    }) || null;
  }

  async function waitForLaterCard(target, shouldExist, timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() <= deadline) {
      const card = findLaterCard(target);
      if (shouldExist && card) return card;
      if (!shouldExist && !card) return null;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(shouldExist ? 'Lampa did not confirm Watch Later insertion' : 'Lampa did not confirm Watch Later removal');
  }

  async function importFromProvider(entry, collection, cardOrResolver) {
    const linked = findLinkForProviderEntry(entry, collection);
    const target = targetFromProviderEntry(entry, collection);

    if (linked) {
      const linkedTarget = {
        ...target,
        card: { id: linked.link.lampa_id, media_type: linked.link.lampa_collection === 'shows' ? 'tv' : 'movie' },
        normalized: { ...target.normalized, mediaFormat: linked.link.lampa_collection === 'shows' ? 'tv' : 'movie', catalog: linked.link.catalog || target.normalized.catalog }
      };
      const linkedCard = findLaterCard(linkedTarget);
      if (linkedCard) return { state: 'already-linked', card: linkedCard, link: linked.link };
    }

    const existing = findLaterCard(target);
    if (existing) {
      saveLink({ ...target, card: existing });
      return { state: 'already-present', card: existing };
    }

    const card = typeof cardOrResolver === 'function' ? await cardOrResolver() : cardOrResolver;
    if (!card || !isObject(card)) return { state: 'unresolved' };
    const resolvedTarget = targetFromProviderEntry(entry, collection, card);
    const collision = cardIdCollision(card);
    if (collision) return { state: 'collision', existing: collision, incoming: card };

    markLocalMutation('add', card);
    mutationDepth += 1;
    try { favorites.add(card, 'wath'); }
    catch (error) { consumeLocalMutation('add', card); throw error; }
    finally { mutationDepth -= 1; }

    const confirmed = await waitForLaterCard(resolvedTarget, true);
    saveLink({ ...resolvedTarget, card: confirmed });
    return { state: 'imported', card: confirmed };
  }

  async function removeFromLater(card) {
    const { normalized, collection } = normalizeCard(card);
    const target = {
      collection,
      item: { ids: normalized.ids || {}, title: normalized.title, year: normalized.year },
      normalized,
      card
    };
    const existing = findLaterCard(target) || findLocalLaterCard(card);
    if (!existing) return { state: 'already-absent' };
    markLocalMutation('remove', existing);
    mutationDepth += 1;
    try { favorites.remove(existing, 'wath'); }
    catch (error) { consumeLocalMutation('remove', existing); throw error; }
    finally { mutationDepth -= 1; }
    await waitForLocalCardRemoval(existing);
    removeLink(target, existing);
    return { state: 'removed', card: existing };
  }

  async function removeFromProvider(entry, collection) {
    const linked = findLinkForProviderEntry(entry, collection);
    if (!linked) return { state: 'unlinked' };
    const target = targetFromProviderEntry(entry, collection);
    target.item = { ids: linked.link.ids || target.item.ids, title: linked.link.title || target.item.title, year: linked.link.year || target.item.year };
    target.card = { id: linked.link.lampa_id, media_type: linked.link.lampa_collection === 'shows' ? 'tv' : 'movie' };
    target.normalized.mediaFormat = linked.link.lampa_collection === 'shows' ? 'tv' : 'movie';
    target.normalized.catalog = linked.link.catalog || (collection === 'anime' ? 'anime' : collection);
    const card = findLaterCard(target);
    if (!card) {
      const collision = favorites.get('wath').some((item) => item && String(item.id) === String(linked.link.lampa_id));
      if (collision) return { state: 'collision' };
      const state = getState();
      delete state.links[linked.key];
      saveState(state);
      const changeCard = linkedCardForStatusChange(linked.link);
      emitStatusChange(changeCard, entry.status || null, { ...target, card: changeCard });
      return { state: 'already-absent', card: changeCard };
    }

    markLocalMutation('remove', card);
    mutationDepth += 1;
    try { favorites.remove(card, 'wath'); }
    catch (error) { consumeLocalMutation('remove', card); throw error; }
    finally { mutationDepth -= 1; }
    await waitForLaterCard(target, false);
    const state = getState();
    delete state.links[linked.key];
    saveState(state);
    // Reconciliation has confirmed the provider status and removed the
    // linked Later card. Notify the open-card UI with the actual Later card,
    // rather than the synthetic resolver card used internally above.
    emitStatusChange(card, entry.status || null, target);
    return { state: 'removed', card };
  }

  async function removeMissingLink(linkKeyValue) {
    const state = getState();
    const link = state.links[linkKeyValue];
    if (!link) return { state: 'already-unlinked' };
    const changeCard = linkedCardForStatusChange(link);
    const target = {
      collection: link.collection,
      item: { ids: link.ids || {}, title: link.title || '', year: link.year || null, runtime: link.runtime || null },
      normalized: {
        ids: link.ids || {}, title: link.title || '', year: link.year || null,
        mediaFormat: link.lampa_collection === 'shows' ? 'tv' : 'movie',
        catalog: link.catalog || (link.collection === 'anime' ? 'anime' : link.collection)
      },
      card: changeCard
    };
    const card = findLaterCard(target);
    if (!card) {
      const collision = favorites.get('wath').some((item) => item && String(item.id) === String(link.lampa_id));
      if (collision) return { state: 'collision' };
      delete state.links[linkKeyValue];
      saveState(state);
      emitStatusChange(changeCard, null, target);
      return { state: 'already-absent', card: changeCard };
    }
    markLocalMutation('remove', card);
    mutationDepth += 1;
    try { favorites.remove(card, 'wath'); }
    catch (error) { consumeLocalMutation('remove', card); throw error; }
    finally { mutationDepth -= 1; }
    await waitForLaterCard(target, false);
    const updated = getState();
    delete updated.links[linkKeyValue];
    saveState(updated);
    emitStatusChange(card || changeCard, null, { ...target, card: card || changeCard });
    return { state: 'removed', card };
  }

  async function getStatus(card) {
    const target = await resolveCard(card);
    if (target.state === 'ambiguous' || target.state === 'unresolved') return target;
    if (target.state === 'resolved' && target.card) saveLink(target);
    return target;
  }

  async function setStatus(card, status) {
    const target = await resolveCard(card);
    if (target.state === 'ambiguous') {
      const error = new Error('The Lampa card matches multiple Simkl records; status change was not applied');
      error.code = 'AMBIGUOUS_IDENTITY';
      throw error;
    }
    if (target.state === 'unresolved') {
      const error = new Error('The Lampa catalog is unknown; select Anime, Movies, or TV context first');
      error.code = 'UNKNOWN_COLLECTION';
      throw error;
    }

    statusService.assertAllowed({ provider: { collection: target.collection } }, status);

    // A repeated selection of the current Simkl status is still an explicit
    // user action. Reconcile Lampa's local Later state without sending a
    // duplicate provider write.
    if (target.state === 'resolved' && target.status === status) {
      let local;
      try {
        local = await updateLater(target, status);
      } catch (error) {
        local = { changed: false, error: String(error?.message || 'unknown').slice(0, 180) };
        log('warn', 'status_local_reconciliation_failed', {
          collection: target.collection,
          status,
          simklId: canonicalSimklId(target.item?.ids) || null,
          code: error?.code || '',
          message: local.error
        });
      }
      emitStatusChange(card, status, target);
      log('info', 'status_unchanged_reconciled', {
        collection: target.collection,
        status,
        simklId: canonicalSimklId(target.item?.ids) || null,
        laterChanged: local.changed,
        laterSyncFailed: Boolean(local.error)
      });
      return { ...target, local, unchanged: true };
    }

    const response = await provider.request('POST', '/sync/add-to-list', {
      [target.collection]: [{ ...target.item, to: status }]
    }, { deduplicate: false });
    library.invalidate(target.collection);
    await library.getCollections([target.collection], { forceFull: true });
    const refreshed = await resolveCard(card);
    if (refreshed.state !== 'resolved' || refreshed.status !== status) {
      const error = new Error('Simkl did not confirm the requested status after the write');
      error.code = 'PROVIDER_STATUS_NOT_CONFIRMED';
      throw error;
    }
    // Simkl is authoritative. Publish the confirmed provider status before
    // attempting the secondary Lampa Watch Later reconciliation so a local
    // Favorites failure cannot leave the status button in its error state.
    emitStatusChange(card, status, refreshed);

    let local;
    try {
      local = await updateLater(refreshed, status);
    } catch (error) {
      local = { changed: false, error: String(error?.message || 'unknown').slice(0, 180) };
      log('warn', 'status_local_reconciliation_failed', {
        collection: target.collection,
        status,
        simklId: canonicalSimklId(refreshed.item.ids) || null,
        code: error?.code || '',
        message: local.error
      });
    }

    log('info', 'status_changed', {
      collection: target.collection,
      status,
      simklId: canonicalSimklId(refreshed.item.ids) || null,
      laterChanged: local.changed,
      laterSyncFailed: Boolean(local.error)
    });
    return { ...refreshed, response, local };
  }

  async function setStatuses(cards, status = 'plantowatch', { force = false } = {}) {
    if (!Array.isArray(cards)) throw new TypeError('cards must be an array');
    const report = { uploaded: 0, unchanged: 0, conflicts: [], unresolved: [], failed: [] };
    const groups = { movies: [], shows: [], anime: [] };

    for (const card of cards) {
      try {
        const target = await resolveCard(card);
        if (target.state === 'ambiguous' || target.state === 'unresolved') {
          report.unresolved.push({ card, state: target.state, reason: target.reason || 'identity-unresolved' });
          continue;
        }
        if (target.state === 'resolved') {
          if (target.status === status) {
            report.unchanged += 1;
            continue;
          }
          if (!force) {
            report.conflicts.push({ card, target });
            continue;
          }
        }
        if (!groups[target.collection]) {
          report.unresolved.push({ card, state: 'unresolved', reason: 'unsupported-collection' });
          continue;
        }
        statusService.assertAllowed({ provider: { collection: target.collection } }, status);
        if (!Object.keys(target.item?.ids || {}).some((key) => target.item.ids[key] !== null && typeof target.item.ids[key] !== 'undefined' && target.item.ids[key] !== '')) {
          report.unresolved.push({ card, state: 'unresolved', reason: 'provider-identifiers-missing' });
          continue;
        }
        groups[target.collection].push(target);
      } catch (error) {
        report.failed.push({ card, message: String(error?.message || 'unknown').slice(0, 180) });
      }
    }

    const submitted = [];
    for (const collection of COLLECTIONS) {
      const targets = groups[collection];
      if (!targets.length) continue;
      try {
        const payload = {
          [collection]: targets.map((target) => ({ ...target.item, to: status }))
        };
        const response = await provider.request('POST', '/sync/add-to-list', payload, { deduplicate: false });
        library.invalidate(collection);
        submitted.push({ collection, targets, response });
        log('info', 'status_batch_submitted', {
          collection,
          status,
          count: targets.length,
          added: response?.added?.[collection] ?? null,
          notFound: Array.isArray(response?.not_found?.[collection]) ? response.not_found[collection].length : 0
        });
      } catch (error) {
        for (const target of targets) {
          report.failed.push({ card: target.card, collection, message: String(error?.message || 'unknown').slice(0, 180) });
        }
      }
    }

    if (submitted.length) {
      try {
        await library.getCollections(submitted.map((group) => group.collection), { forceFull: true });
      } catch (error) {
        for (const group of submitted) {
          for (const target of group.targets) {
            report.failed.push({ card: target.card, collection: group.collection, message: String(error?.message || 'library verification failed').slice(0, 180) });
          }
        }
        return report;
      }

      for (const group of submitted) {
        for (const target of group.targets) {
          try {
            const refreshed = await resolveCard(target.card);
            if (refreshed.state !== 'resolved' || refreshed.status !== status) {
              report.unresolved.push({
                card: target.card,
                state: refreshed.state,
                reason: refreshed.state === 'resolved' ? 'provider-status-mismatch' : 'provider-did-not-confirm-write'
              });
              continue;
            }
            const local = await updateLater(refreshed, status);
            report.uploaded += 1;
            log('info', 'status_changed_batch', {
              collection: group.collection,
              status,
              simklId: canonicalSimklId(refreshed.item.ids) || null,
              laterChanged: local.changed
            });
            emitStatusChange(target.card, status, refreshed);
          } catch (error) {
            report.failed.push({ card: target.card, message: String(error?.message || 'unknown').slice(0, 180) });
          }
        }
      }
    }

    return report;
  }

  async function removeFromSimkl(card) {
    const target = await resolveCard(card);
    if (target.state !== 'resolved') {
      const error = new Error(target.state === 'ambiguous'
        ? 'The Lampa card matches multiple Simkl records'
        : 'No Simkl library entry was resolved');
      error.code = target.state === 'ambiguous' ? 'AMBIGUOUS_IDENTITY' : 'NOT_IN_LIBRARY';
      throw error;
    }
    const response = await provider.request('POST', '/sync/history/remove', {
      [target.collection]: [target.item]
    }, { deduplicate: false });
    library.invalidate(target.collection);
    await library.getCollections([target.collection], { forceFull: true });
    const refreshed = await resolveCard(card);
    if (refreshed.state === 'resolved') {
      const error = new Error('Simkl still returns the item after the remove request');
      error.code = 'PROVIDER_REMOVE_NOT_CONFIRMED';
      throw error;
    }
    // The Simkl deletion is confirmed. Publish it before the secondary
    // Lampa cleanup so a local Favorites failure cannot turn a successful
    // provider deletion into an error state in the UI.
    emitStatusChange(card, null, target);

    let local;
    try {
      local = await updateLater(target, null);
    } catch (error) {
      local = { changed: false, error: String(error?.message || 'unknown').slice(0, 180) };
      log('warn', 'remove_local_reconciliation_failed', {
        collection: target.collection,
        simklId: canonicalSimklId(target.item?.ids) || null,
        code: error?.code || '',
        message: local.error
      });
    }
    return { state: 'not-found', status: null, response, local };
  }

  async function onFavoriteAdded(event) {
    if (!event || event.where !== 'wath') return;
    const card = event.card || event.data || null;
    const ownMutation = consumeLocalMutation('add', card);
    if (ownMutation || mutationDepth) return;
    if (!card || !provider.getAccountId()) return;
    try {
      const result = await setStatus(card, 'plantowatch');
      if (result?.local?.error) {
        log('warn', 'favorite_added_local_reconciliation_failed', {
          code: result.local.code || '',
          message: String(result.local.error).slice(0, 180)
        });
      }
    } catch (error) {
      log('warn', 'favorite_added_to_simkl_failed', {
        code: error.code || '',
        message: String(error.message || 'unknown').slice(0, 180)
      });
    }
  }

  function onFavoriteRemoved(event) {
    if (!event || event.where !== 'wath') return;
    const card = event.card || event.data || null;
    const ownMutation = consumeLocalMutation('remove', card);
    if (ownMutation || mutationDepth || event.method !== 'id') return;
    if (!card || !provider.getAccountId()) return;
    try {
      const state = getState();
      const removedLinks = Object.keys(state.links).filter((key) =>
        String(state.links[key]?.lampa_id) === String(card.id)
      );
      removedLinks.forEach((key) => { delete state.links[key]; });
      if (removedLinks.length) saveState(state);
    } catch (error) {
      log('warn', 'favorite_remove_link_cleanup_failed', {
        message: String(error.message || 'unknown').slice(0, 160)
      });
    }
  }

  function start() {
    unsubscribeAdd = favorites.on('add', onFavoriteAdded);
    unsubscribeRemove = favorites.on('remove', onFavoriteRemoved);
  }

  function stop() {
    unsubscribeAdd?.();
    unsubscribeRemove?.();
    unsubscribeAdd = null;
    unsubscribeRemove = null;
  }

  return Object.freeze({
    id: 'watchlist-service',
    start,
    stop,
    resolveCard,
    getStatus,
    setStatus,
    setStatuses,
    onStatusChange,
    removeFromSimkl,
    isMutating: () => mutationDepth > 0,
    getLocalState: getState,
    saveLocalState: saveState,
    findLinkForProviderEntry,
    findLaterCard,
    importFromProvider,
    removeFromProvider,
    removeMissingLink,
    removeFromLater
  });
}
