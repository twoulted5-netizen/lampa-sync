function canonicalId(item) {
  return item?.provider?.id === null || typeof item?.provider?.id === 'undefined'
    ? null
    : String(item.provider.id);
}

function sameCollection(left, right) {
  return Boolean(left?.provider?.collection && right?.provider?.collection) &&
    left.provider.collection === right.provider.collection;
}

function externalIdMatch(left, right) {
  const leftIds = left?.externalIds || {};
  const rightIds = right?.externalIds || {};
  return Object.entries(leftIds).some(([namespace, value]) =>
    value && rightIds[namespace] && String(value) === String(rightIds[namespace]));
}

function normalizedTitle(value) {
  return String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function yearCompatible(candidate, target) {
  return !(Number.isInteger(target.year) && Number.isInteger(candidate.year) &&
    candidate.year !== target.year);
}

function titleMatches(candidate, target) {
  const targetTitle = normalizedTitle(target.title);
  const candidateTitle = normalizedTitle(candidate.title);
  return Boolean(targetTitle && candidateTitle && targetTitle === candidateTitle);
}

function resolveUnique(candidates, method) {
  if (candidates.length === 1) return { state: 'resolved', candidate: candidates[0], method };
  return candidates.length > 1
    ? { state: 'ambiguous', candidates, method }
    : { state: 'not-found', method };
}

export function resolveProviderIdentity(target, candidates) {
  if (!target || !Array.isArray(candidates)) throw new TypeError('target and candidates are required');

  const targetId = canonicalId(target);
  if (targetId) {
    const exact = candidates.filter((candidate) =>
      canonicalId(candidate) === targetId && sameCollection(candidate, target));
    return resolveUnique(exact, 'canonical-provider-id');
  }

  const exactExternal = candidates.filter((candidate) =>
    sameCollection(candidate, target) && externalIdMatch(target, candidate));

  if (exactExternal.length === 1) {
    const candidate = exactExternal[0];
    if (!yearCompatible(candidate, target)) {
      return { state: 'not-found', method: 'external-id-year-mismatch' };
    }
    if (target.title && candidate.title && !titleMatches(candidate, target)) {
      return { state: 'ambiguous', candidates: [candidate], method: 'external-id-title-mismatch' };
    }
    return { state: 'resolved', candidate, method: 'namespaced-external-id' };
  }

  if (exactExternal.length > 1) {
    // External IDs can be shared by distinct provider records; narrow by metadata.
    let refined = exactExternal.filter((candidate) => yearCompatible(candidate, target));
    if (target.title) {
      const byTitle = refined.filter((candidate) => titleMatches(candidate, target));
      if (byTitle.length) refined = byTitle;
    }
    return resolveUnique(refined, 'external-id-title-year');
  }

  const byTitle = candidates.filter((candidate) =>
    sameCollection(candidate, target) &&
    yearCompatible(candidate, target) &&
    titleMatches(candidate, target) &&
    Number.isInteger(target.year));
  return resolveUnique(byTitle, 'unique-title-year');
}