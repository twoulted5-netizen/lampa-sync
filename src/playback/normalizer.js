function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function toInteger(value) {
  if (value === null || typeof value === 'undefined' || value === '') return null;
  const number = Number.parseInt(value, 10);
  return Number.isSafeInteger(number) ? number : null;
}

function readPlaybackFields(session) {
  const activity = isObject(session?.activity) ? session.activity : {};
  const playdata = isObject(session?.playdata) ? session.playdata : {};
  return Object.assign(
    {},
    isObject(activity.fields) ? activity.fields : {},
    isObject(activity.timeline) ? activity.timeline : {},
    playdata,
    isObject(playdata.timeline) ? playdata.timeline : {},
    isObject(playdata.fields) ? playdata.fields : {}
  );
}

export function parseOnlineModEpisodeCoordinates(label) {
  if (typeof label !== 'string') return null;
  const match = label.trim().match(/^S(\d+)\s*\/\s*Series\s+(\d+)$/i);
  if (!match) return null;
  const seasonIndex = Number.parseInt(match[1], 10);
  const episode = Number.parseInt(match[2], 10);
  if (!Number.isSafeInteger(seasonIndex) || !Number.isSafeInteger(episode) || episode < 1) return null;
  return { season: seasonIndex + 1, episode };
}

/**
 * Plugin adapters interpret metadata conventions owned by a playback plugin.
 * They are registered independently from balancer adapters.
 */
export function createOnlineModPluginAdapter() {
  return Object.freeze({
    id: 'online-mod',
    resolve(session) {
      const component = String(session?.activity?.fields?.component || '').toLowerCase();
      if (component !== 'online_mod') return null;
      const coordinates = parseOnlineModEpisodeCoordinates(session?.playdata?.title);
      return {
        source: 'plugin:online-mod',
        priority: 100,
        ...(coordinates || {}),
        suppressPlayerTitle: true
      };
    }
  });
}

/**
 * Generic adapter for balancers/plugins that render selectable Lampa template
 * items containing { season, episode }. It associates those coordinates with
 * the item's timeline token and restores them at the Player.play boundary.
 *
 * It does not identify or depend on a playback plugin. The same adapter can
 * therefore serve multiple plugins that use this Lampa selection contract.
 */
export function createTemplateSelectionCoordinatesAdapter({ Lampa } = {}) {
  const itemData = new WeakMap();
  const timelineData = new Map();
  let started = false;
  const restorers = [];

  function rememberTimeline(data) {
    const timeline = data?.timeline;
    const season = toInteger(data?.season);
    const episode = toInteger(data?.episode);
    if (timeline === null || typeof timeline === 'undefined' ||
        season === null || season < 0 || episode === null || episode < 1) return;
    timelineData.set(timeline, {
      season,
      episode,
      episodeTitle: typeof data.title === 'string' ? data.title : null
    });
    while (timelineData.size > 1000) timelineData.delete(timelineData.keys().next().value);
  }

  function decorate(entry) {
    if (!isObject(entry)) return entry;
    const coordinates = timelineData.get(entry.timeline);
    if (!coordinates) return entry;
    return {
      ...entry,
      season: coordinates.season,
      episode: coordinates.episode,
      lampa_sync_playback: {
        adapter: 'template-selection-coordinates',
        season: coordinates.season,
        episode: coordinates.episode,
        episodeTitle: coordinates.episodeTitle
      }
    };
  }

  function patch(owner, key, makeWrapper) {
    if (!owner || typeof owner[key] !== 'function') return;
    const original = owner[key];
    const wrapped = makeWrapper(original);
    owner[key] = wrapped;
    restorers.push(() => {
      if (owner[key] === wrapped) owner[key] = original;
    });
  }

  return Object.freeze({
    id: 'template-selection-coordinates',
    start() {
      if (started) return;
      started = true;

      const template = Lampa?.Template;
      if (template && typeof template.get === 'function') {
        patch(template, 'get', (original) => function (name, data, ...args) {
          const item = original.call(this, name, data, ...args);
          if (!isObject(data) || !isObject(item) || typeof item.on !== 'function') return item;
          if (toInteger(data.season) === null || toInteger(data.episode) === null) return item;
          itemData.set(item, data);
          const originalOn = item.on;
          let wrappedOn;
          wrappedOn = function (eventName, ...onArgs) {
            if (eventName === 'hover:enter') rememberTimeline(itemData.get(item));
            return originalOn.call(this, eventName, ...onArgs);
          };
          item.on = wrappedOn;
          return item;
        });
      }

      const player = Lampa?.Player;
      patch(player, 'play', (original) => function (data, ...args) {
        const enriched = decorate(data);
        if (isObject(enriched) && Array.isArray(enriched.playlist)) {
          enriched.playlist = enriched.playlist.map(decorate);
        }
        return original.call(this, enriched, ...args);
      });
      patch(player, 'playlist', (original) => function (items, ...args) {
        return original.call(this, Array.isArray(items) ? items.map(decorate) : items, ...args);
      });
    },
    stop() {
      if (!started) return;
      for (const restore of restorers.splice(0).reverse()) {
        try { restore(); } catch {}
      }
      timelineData.clear();
      started = false;
    },
    resolve(session) {
      const marker = session?.playdata?.lampa_sync_playback;
      if (!isObject(marker) || marker.adapter !== 'template-selection-coordinates') return null;
      return {
        source: 'balancer:template-selection-coordinates',
        priority: 200,
        season: toInteger(marker.season),
        episode: toInteger(marker.episode),
        episodeTitle: typeof marker.episodeTitle === 'string' ? marker.episodeTitle : null
      };
    }
  });
}

/**
 * Combines independent plugin and balancer adapters into canonical playback
 * metadata. Conflicting non-null coordinates are reported, never overwritten.
 */
export function createPlaybackNormalizer({
  Lampa = null,
  pluginAdapters = [createOnlineModPluginAdapter()],
  balancerAdapters = [createTemplateSelectionCoordinatesAdapter({ Lampa })]
} = {}) {
  const plugins = new Map();
  const balancers = new Map();
  const activeStops = new Map();
  let started = false;

  function register(target, adapter, kind) {
    if (!adapter || typeof adapter.id !== 'string' || !adapter.id ||
        typeof adapter.resolve !== 'function') {
      throw new TypeError('A playback ' + kind + ' adapter requires id and resolve()');
    }
    if (target.has(adapter.id)) throw new Error('Duplicate playback ' + kind + ' adapter: ' + adapter.id);
    target.set(adapter.id, adapter);
    if (kind === 'balancer' && started && typeof adapter.start === 'function') {
      const stop = adapter.start();
      if (typeof stop === 'function') activeStops.set(adapter.id, stop);
      else if (typeof adapter.stop === 'function') activeStops.set(adapter.id, () => adapter.stop());
    }
    let registered = true;
    return () => {
      if (!registered) return;
      registered = false;
      if (kind === 'balancer') {
        activeStops.get(adapter.id)?.();
        activeStops.delete(adapter.id);
      }
      if (target.get(adapter.id) === adapter) target.delete(adapter.id);
    };
  }

  function start() {
    if (started) return;
    started = true;
    for (const adapter of balancers.values()) {
      if (typeof adapter.start !== 'function') continue;
      const stop = adapter.start();
      if (typeof stop === 'function') activeStops.set(adapter.id, stop);
      else if (typeof adapter.stop === 'function') activeStops.set(adapter.id, () => adapter.stop());
    }
  }

  function stop() {
    if (!started) return;
    for (const stop of [...activeStops.values()].reverse()) {
      try { stop(); } catch {}
    }
    activeStops.clear();
    started = false;
  }

  function resolve(session, { card = null, fields = null } = {}) {
    const mergedFields = fields || readPlaybackFields(session);
    const episodeField = mergedFields.episode;
    const nestedEpisode = isObject(episodeField) ? episodeField : null;
    const candidates = [];
    const direct = {
      source: 'lampa-event',
      priority: 300,
      season: toInteger(mergedFields.season),
      episode: toInteger(nestedEpisode ? nestedEpisode.number : episodeField)
    };
    if (direct.season === null && nestedEpisode) direct.season = toInteger(nestedEpisode.season);
    if (direct.season === null) direct.season = toInteger(card?.season);
    if (direct.episode === null) direct.episode = toInteger(card?.episode);
    if (direct.season !== null || direct.episode !== null) candidates.push(direct);

    for (const adapter of balancers.values()) {
      try {
        const value = adapter.resolve(session, { card, fields: mergedFields });
        if (value) candidates.push(value);
      } catch {}
    }
    for (const adapter of plugins.values()) {
      try {
        const value = adapter.resolve(session, { card, fields: mergedFields });
        if (value) candidates.push(value);
      } catch {}
    }

    const valuesFor = (key) => [...new Set(candidates
      .map((candidate) => toInteger(candidate[key]))
      .filter((value) => value !== null))];
    const seasons = valuesFor('season');
    const episodes = valuesFor('episode');
    const conflict = seasons.length > 1 || episodes.length > 1;
    const best = (key) => candidates
      .filter((candidate) => candidate[key] !== null && typeof candidate[key] !== 'undefined')
      .sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];

    const suppressPlayerTitle = candidates.some((candidate) => candidate.suppressPlayerTitle === true);
    const titleCandidate = candidates
      .filter((candidate) => typeof candidate.episodeTitle === 'string' && candidate.episodeTitle.trim())
      .sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];
    const rawTitle = typeof mergedFields.title === 'string' && mergedFields.title !== card?.title
      ? mergedFields.title : null;
    const episodeTitle = titleCandidate?.episodeTitle ||
      (!suppressPlayerTitle ? rawTitle : null);

    const season = best('season');
    const episode = best('episode');
    return {
      state: conflict ? 'conflict' :
        season && episode && toInteger(season.season) >= 0 && toInteger(episode.episode) > 0
          ? 'resolved' : 'incomplete',
      reason: conflict ? 'conflicting_episode_coordinates' : null,
      season: season ? toInteger(season.season) : null,
      episode: episode ? toInteger(episode.episode) : null,
      episodeTitle: episodeTitle || null,
      provenance: {
        season: season?.source || null,
        episode: episode?.source || null,
        candidates: candidates.map((candidate) => ({
          source: candidate.source || 'unknown',
          season: toInteger(candidate.season),
          episode: toInteger(candidate.episode)
        }))
      }
    };
  }

  for (const adapter of pluginAdapters) register(plugins, adapter, 'plugin');
  for (const adapter of balancerAdapters) register(balancers, adapter, 'balancer');

  return Object.freeze({
    start,
    stop,
    resolve,
    registerPluginAdapter: (adapter) => register(plugins, adapter, 'plugin'),
    registerBalancerAdapter: (adapter) => register(balancers, adapter, 'balancer')
  });
}
