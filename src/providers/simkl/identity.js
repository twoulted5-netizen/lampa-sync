export function simklCollectionFromLampa(card) {
  switch (card?.catalog) {
    case 'anime': return { state: 'resolved', collection: 'anime' };
    case 'movies': return { state: 'resolved', collection: 'movies' };
    case 'shows': return { state: 'resolved', collection: 'shows' };
    default: return { state: 'unresolved', collection: null, reason: 'Lampa catalog context is missing' };
  }
}

export function simklEntryIdentity(entry, collection) {
  const media = collection === 'movies'
    ? entry?.movie
    : entry?.show || entry?.anime || entry?.movie;
  const ids = media?.ids || entry?.ids || {};
  const simklId = ids.simkl ?? ids.simkl_id ?? null;

  return {
    provider: { id: simklId === null ? null : String(simklId), collection },
    externalIds: Object.fromEntries(
      Object.entries(ids)
        .filter(([key, value]) => key !== 'simkl' && key !== 'simkl_id' && value !== null && typeof value !== 'undefined')
        .map(([key, value]) => [key.toLowerCase(), String(value)])
    ),
    title: media?.title || media?.name || '',
    year: Number.parseInt(media?.year, 10) || null,
    runtime: Number.parseFloat(media?.runtime || media?.duration || '') || null,
    mediaFormat: collection === 'movies' || (collection === 'anime' && String(entry?.anime_type || '').toLowerCase() === 'movie') ? 'movie' : 'tv',
    animeType: collection === 'anime' ? entry?.anime_type || media?.anime_type || null : null,
    status: entry?.status || null
  };
}

export function simklIdentityFromLampa(card, resolvedCollection) {
  const collection = resolvedCollection || simklCollectionFromLampa(card).collection;
  if (!collection) return { state: 'unresolved', reason: 'Collection is not known' };

  return {
    state: 'candidate',
    provider: { id: null, collection },
    externalIds: card.ids || {},
    title: card.title || '',
    year: card.year || null,
    mediaFormat: card.mediaFormat || 'unknown',
    catalog: card.catalog || 'unknown'
  };
}