function canonicalId(item) {
  const value = item?.provider?.id;
  return value === null || typeof value === 'undefined' || value === '' ? null : String(value);
}

function collectionOf(item) {
  return String(item?.provider?.collection || item?.collection || '');
}

function normalizedTitle(value) {
  return String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function titleSet(item) {
  return [item?.title, item?.name, item?.originalTitle, item?.original_title,
    item?.originalName, item?.original_name]
    .map(normalizedTitle).filter(Boolean);
}

function yearOf(item) {
  const value = item?.year ?? item?.releaseYear ?? item?.release_date?.slice?.(0, 4) ??
    item?.first_air_date?.slice?.(0, 4);
  const year = Number.parseInt(value, 10);
  return Number.isInteger(year) && year > 1800 ? year : null;
}

function animeTypeOf(item) {
  const value = item?.animeType ?? item?.anime_type ?? null;
  return value === null || typeof value === 'undefined' ? '' : String(value).toLowerCase();
}

function runtimeOf(item) {
  const format = String(item?.mediaFormat || item?.media_format || (collectionOf(item) === 'movies' ? 'movie' : '')).toLowerCase();
  if (format !== 'movie' && format !== 'film') return null;
  const value = item?.runtime ?? item?.duration ?? item?.runtime_minutes ?? null;
  const runtime = Number.parseFloat(value);
  return Number.isFinite(runtime) && runtime > 0 ? runtime : null;
}

function externalIdMatches(left, right) {
  const leftIds = left?.externalIds || left?.ids || {};
  const rightIds = right?.externalIds || right?.ids || {};
  return Object.entries(leftIds).some(([namespace, value]) => {
    if (namespace === 'simkl' || namespace === 'simkl_id' || value === null || typeof value === 'undefined' || value === '') return false;
    const candidate = rightIds[String(namespace).toLowerCase()];
    return candidate !== null && typeof candidate !== 'undefined' && candidate !== '' &&
      String(value).toLowerCase() === String(candidate).toLowerCase();
  });
}

function metadataCompatibility(target, candidate) {
  if (collectionOf(target) === 'anime' && animeTypeOf(target)) {
    if (animeTypeOf(candidate) !== animeTypeOf(target)) {
      return { compatible: false, reason: 'anime-type-mismatch' };
    }
  }

  const targetTitles = titleSet(target);
  const candidateTitles = titleSet(candidate);
  if (targetTitles.length && candidateTitles.length && !targetTitles.some((title) => candidateTitles.includes(title))) {
    return { compatible: false, reason: 'title-mismatch' };
  }

  const targetYear = yearOf(target);
  const candidateYear = yearOf(candidate);
  // Release years can differ by one between TMDB, Simkl and regional releases.
  // Keep a narrow tolerance; runtime and title still disambiguate alternate cuts.
  if (targetYear && candidateYear && Math.abs(targetYear - candidateYear) > 1) {
    return { compatible: false, reason: 'year-mismatch' };
  }

  const targetRuntime = runtimeOf(target);
  const candidateRuntime = runtimeOf(candidate);
  if (targetRuntime && candidateRuntime) {
    const tolerance = Math.max(3, Math.min(5, targetRuntime * 0.05));
    if (Math.abs(targetRuntime - candidateRuntime) > tolerance) {
      return { compatible: false, reason: 'runtime-mismatch', runtimeKnown: true };
    }
  }
  return { compatible: true, runtimeKnown: Boolean(targetRuntime && candidateRuntime) };
}

function resolveCompatibleCandidates(target, candidates, method) {
  const compatible = candidates.map((candidate) => ({
    candidate,
    evidence: metadataCompatibility(target, candidate)
  })).filter((item) => item.evidence.compatible);

  // Anime catalog records can carry a different localized/romanized title while
  // still referring to the same TMDB TV entry. Permit that only when the exact
  // external ID, release year, and concrete Simkl anime type all agree. Keep all
  // such records in the candidate set so shared TMDB IDs remain ambiguous.
  const targetAnimeType = animeTypeOf(target) ||
    (String(target?.mediaFormat || target?.media_format || '').toLowerCase() === 'tv' ? 'tv' :
      String(target?.mediaFormat || target?.media_format || '').toLowerCase() === 'movie' ? 'movie' : '');
  if (collectionOf(target) === 'anime' && targetAnimeType && yearOf(target)) {
    const exactAnimeMatches = candidates.filter((candidate) =>
      animeTypeOf(candidate) === targetAnimeType &&
      yearOf(candidate) === yearOf(target)
    );
    if (exactAnimeMatches.length) {
      return uniqueResult(
        [...new Set([...compatible.map((item) => item.candidate), ...exactAnimeMatches])],
        method + '-anime-type-year'
      );
    }
  }
  if (runtimeOf(target) && candidates.length > 1 && compatible.some((item) => !item.evidence.runtimeKnown)) {
    return {
      state: 'ambiguous',
      candidates: compatible.map((item) => item.candidate),
      method: method + '-runtime-incomplete'
    };
  }
  return uniqueResult(compatible.map((item) => item.candidate), method);
}

function uniqueResult(candidates, method) {
  if (candidates.length === 1) return { state: 'resolved', candidate: candidates[0], method };
  if (candidates.length > 1) return { state: 'ambiguous', candidates, method };
  return { state: 'not-found', method };
}

/**
 * Resolve one media identity against candidates, regardless of synchronization direction.
 * Canonical provider IDs are authoritative within a collection. Cross-provider matches
 * require a shared external ID or a matching title with years within one year; contradictory metadata rejects
 * a candidate. Runtime is corroborating evidence, never a substitute for identity.
 */
export function resolveMediaIdentity(target, candidates) {
  if (!target || !Array.isArray(candidates)) throw new TypeError('target and candidates are required');
  const collection = collectionOf(target);
  const scoped = candidates.filter((candidate) =>
    !collection || !collectionOf(candidate) || collectionOf(candidate) === collection);

  const targetId = canonicalId(target);
  if (targetId) {
    const exact = scoped.filter((candidate) => canonicalId(candidate) === targetId);
    if (exact.length) return uniqueResult(exact, 'canonical-provider-id');
    // A canonical ID mismatch is final when candidates carry their own canonical IDs.
    // Legacy links without one may still be recovered through external identity.
    if (scoped.some((candidate) => canonicalId(candidate))) {
      return { state: 'not-found', method: 'canonical-provider-id-mismatch' };
    }
  }

  const externalMatches = scoped.filter((candidate) => externalIdMatches(target, candidate));
  if (externalMatches.length) {
    return resolveCompatibleCandidates(target, externalMatches, 'external-id-metadata');
  }

  if (!yearOf(target) || !titleSet(target).length) return { state: 'not-found', method: 'insufficient-metadata' };
  const titleYearMatches = scoped.filter((candidate) => yearOf(candidate) &&
    titleSet(target).some((title) => titleSet(candidate).includes(title)));
  return resolveCompatibleCandidates(target, titleYearMatches, 'title-year-metadata');
}