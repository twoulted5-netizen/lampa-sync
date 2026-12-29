import { createPlaybackAdapter } from '../../lampa/playback-adapter.js';

const SCROBBLE_MIN_INTERVAL_MS = 21_000;
const START_SETTLE_MS = 3_000;
const STARTUP_PAUSE_IGNORE_MS = 3_000;
const VIDEO_EVENT_MIN_READY_STATE = 2;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function debugSnapshot(value, depth = 0, key = '') {
  if (/(?:access|refresh)?_?token|authorization|client.?id|account.?id|password|cookie|secret/i.test(key)) return '[redacted]';
  if (/(?:url|uri|src|stream|playlist)/i.test(key)) return '[redacted]';
  if (typeof value === 'string') return value.replace(/https?:\/\/[^\s"'<>]+/gi, '[redacted-url]').slice(0, 320);
  if (value === null || typeof value === 'undefined' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 5) return Array.isArray(value)
    ? { type: 'array', length: value.length }
    : { type: 'object', keys: Object.keys(value).slice(0, 60) };
  if (Array.isArray(value)) return value.slice(0, 30).map((item) => debugSnapshot(item, depth + 1));
  if (!isObject(value)) return String(value).slice(0, 160);
  return Object.fromEntries(Object.entries(value).slice(0, 60)
    .map(([childKey, childValue]) => [childKey, debugSnapshot(childValue, depth + 1, childKey)]));
}

function parseInteger(value) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? number : null;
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

function cardIds(card) {
  const result = {};
  if (!isObject(card)) return result;
  const allowed = [
    'simkl', 'imdb', 'tmdb', 'tvdb', 'anidb', 'mal', 'anilist',
    'kitsu', 'animeplanet', 'anisearch'
  ];
  const ids = isObject(card.ids) ? card.ids : {};
  for (const key of allowed) {
    if (ids[key] !== null && typeof ids[key] !== 'undefined' && ids[key] !== '') {
      result[key] = ids[key];
    }
  }

  const direct = isObject(card.direct_ids) ? card.direct_ids : {};
  if (direct.tmdb_id && !result.tmdb) result.tmdb = direct.tmdb_id;
  if (direct.imdb_id && !result.imdb) result.imdb = direct.imdb_id;
  if (direct.tvdb_id && !result.tvdb) result.tvdb = direct.tvdb_id;

  const source = String(card.source || '').toLowerCase();
  if (card.id !== null && typeof card.id !== 'undefined') {
    if (source === 'tmdb' && !result.tmdb) result.tmdb = card.id;
    else if (source === 'imdb' && !result.imdb) result.imdb = String(card.id);
    else if (source === 'tvdb' && !result.tvdb) result.tvdb = card.id;
  }
  return result;
}

function cardYear(card) {
  const year = parseInteger(card?.year);
  if (year) return year;
  const date = String(card?.first_air_date || card?.release_date || '');
  const match = date.match(/^(\d{4})/);
  return match ? Number.parseInt(match[1], 10) : undefined;
}

function buildPlaybackMetadata(session, cardContext) {
  const activity = isObject(session?.activity) ? session.activity : {};
  const playdata = isObject(session?.playdata) ? session.playdata : {};
  const candidates = [
    activity.movie,
    activity.card,
    playdata.card,
    playdata.movie,
    playdata.object,
    playdata.show,
    playdata.series,
    playdata
  ];
  const card = candidates.find((value) =>
    isObject(value) && Boolean(value.title || value.name)
  );
  if (!card) return null;

  const title = String(card.title || card.name || '').trim();
  if (!title) return null;

  const context = cardContext.resolve(card);
  if (context.state === 'ambiguous') return null;
  const catalog = context.state === 'resolved' ? context.catalog : (
    card.lampa_sync_catalog || card.catalog || 'unknown'
  );
  const ids = cardIds(card);
  const year = cardYear(card);

  // Older Lampa builds put episode coordinates on Player.listener's start
  // object; newer ones may wrap them in fields or timeline.
  const fields = Object.assign(
    {},
    isObject(activity.fields) ? activity.fields : {},
    isObject(activity.timeline) ? activity.timeline : {},
    playdata,
    isObject(playdata.timeline) ? playdata.timeline : {},
    isObject(playdata.fields) ? playdata.fields : {}
  );
  const episodeField = fields.episode;
  const nestedEpisode = isObject(episodeField) ? episodeField : null;
  let season = parseInteger(fields.season);
  let episode = parseInteger(nestedEpisode ? nestedEpisode.number : episodeField);
  if (season === null && nestedEpisode) season = parseInteger(nestedEpisode.season);
  if (season === null) season = parseInteger(card.season);
  if (episode === null) episode = parseInteger(card.episode);

  // Online Mod labels encode the regular-season index as zero-based S<n>.
  // Only this explicitly identified provider format is translated; specials
  // and unrelated labels remain unresolved rather than being guessed.
  if ((season === null || episode === null) &&
      String(activity.fields?.component || '').toLowerCase() === 'online_mod') {
    const coordinates = parseOnlineModEpisodeCoordinates(playdata.title);
    if (coordinates) {
      if (season === null) season = coordinates.season;
      if (episode === null) episode = coordinates.episode;
    }
  }

  const mediaType = String(
    card.media_type || fields.media_type || card.type || fields.type ||
    activity.fields?.type || ''
  ).toLowerCase();
  const isAnime = catalog === 'anime' ||
    mediaType.includes('anime') ||
    mediaType.includes('аниме');
  const hasAnimeNativeIds = [
    'mal', 'anidb', 'anilist', 'kitsu', 'animeplanet', 'anisearch', 'livechart'
  ].some((key) => ids[key] !== null && typeof ids[key] !== 'undefined' && ids[key] !== '');
  const isSeries = /(^|[^a-z])(tv|show|series|scripted)([^a-z]|$)/.test(mediaType) ||
    Boolean(card.first_air_date || card.number_of_seasons || card.number_of_episodes) ||
    (season !== null && season >= 0) ||
    (episode !== null && episode > 0);

  let show = null;
  if (isSeries) {
    show = { title, ids };
    if (year) show.year = year;
  }

  return {
    card,
    title,
    ids,
    year,
    fields,
    season,
    episode,
    mediaType,
    isAnime,
    hasAnimeNativeIds,
    isSeries,
    show
  };
}

function buildSimklItem(session, cardContext, metadata = buildPlaybackMetadata(session, cardContext)) {
  if (!metadata) return null;

  const {
    title, ids, year, fields, season, episode,
    mediaType, isAnime, hasAnimeNativeIds, isSeries
  } = metadata;
  // Online Mod's playdata.title is a coordinate label, not an episode title.
  const isOnlineMod = String(session?.activity?.fields?.component || '').toLowerCase() === 'online_mod';

  if (episode !== null && episode > 0) {
    const series = metadata.show || { title, ids };
    if (year) series.year = year;

    // Simkl accepts native anime IDs with absolute episode numbering.
    // TMDB/TVDB episodes (including Anime) use show coordinates.
    if (isAnime && season === null && hasAnimeNativeIds) {
      const result = { anime: series, episode: { number: episode } };
      if (!isOnlineMod && fields.title && fields.title !== title) result.episode.title = fields.title;
      return result;
    }

    if (season !== null && season >= 0) {
      const result = { show: series, episode: { season, number: episode } };
      if (!isOnlineMod && fields.title && fields.title !== title) result.episode.title = fields.title;
      return result;
    }
    return null;
  }

  if (isAnime && (mediaType === 'movie' || mediaType === 'film')) {
    const movie = { title, ids };
    if (year) movie.year = year;
    return { movie };
  }

  if (isSeries || mediaType.includes('scripted') ||
      mediaType.includes('series') || mediaType === 'tv' ||
      mediaType === 'show' || isAnime) return null;

  const movie = { title, ids };
  if (year) movie.year = year;
  return { movie };
}

function progressFromState(state) {
  if (!isObject(state) || typeof state.videoDuration !== 'number' ||
      !Number.isFinite(state.videoDuration) || state.videoDuration <= 0 ||
      typeof state.currentTime !== 'number' || !Number.isFinite(state.currentTime) ||
      state.currentTime < 0) return 0;
  if (state.ended === true) return 100;
  const progress = state.currentTime / state.videoDuration * 100;
  return Math.max(0, Math.min(100, Math.round(progress * 100) / 100));
}

function hasExternalIds(ids) {
  return isObject(ids) && Object.values(ids).some((value) =>
    value !== null && typeof value !== 'undefined' && value !== ''
  );
}

function showIdsMatch(left, right) {
  if (!isObject(left) || !isObject(right)) return false;
  const keys = ['simkl', 'imdb', 'tmdb', 'tvdb', 'mal', 'anidb', 'anilist', 'kitsu'];
  return keys.some((key) => left[key] !== null && typeof left[key] !== 'undefined' && left[key] !== '' &&
    right[key] !== null && typeof right[key] !== 'undefined' && right[key] !== '' &&
    String(left[key]).toLowerCase() === String(right[key]).toLowerCase());
}

export function createScrobblingFeature({
  Lampa,
  provider,
  library = null,
  storage,
  cardContext,
  playback = null,
  logger = null,
  onScrobbleStop = null,
  now = () => Date.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout
} = {}) {
  if (!provider || typeof provider.request !== 'function') throw new TypeError('Provider adapter is required');
  if (!storage || typeof storage.get !== 'function') throw new TypeError('Storage adapter is required');
  if (!cardContext || typeof cardContext.resolve !== 'function') throw new TypeError('Card context adapter is required');

  const events = playback || createPlaybackAdapter({ Lampa });
  let currentSession = null;
  let pending = [];
  let inFlight = null;
  let drainTimer = null;
  let lastRequestAt = 0;
  let unsubscribe = null;
  let started = false;

  function setting(key, fallback) {
    return storage.get(key, fallback);
  }

  function enabled() {
    const value = setting('lampa_sync_scrobble_enabled', false);
    return value === true || value === 'true';
  }

  function completionPercent() {
    const value = parseInteger(setting('lampa_sync_scrobble_completion_percent', 80));
    return value !== null && value >= 50 && value <= 100 ? value : 80;
  }

  function autoAddEnabled() {
    const value = setting('lampa_sync_auto_add_show_watching', true);
    return value !== false && value !== 'false';
  }

  function log(level, event, details = {}) {
    const method = level === 'debug' ? 'debug' : level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info';
    logger?.[method]?.('scrobbling.' + event, details);
  }

  function readSessionCardContext(session) {
    const card = session?.activity?.movie || session?.activity?.card || session?.playdata?.card || session?.playdata;
    return card ? cardContext.resolve(card) : { state: 'unknown', catalog: 'unknown' };
  }

  function createSession(event) {
    currentSession = {
      id: 'p' + now().toString(36) + Math.random().toString(36).slice(2, 7),
      startedAt: now(),
      playdata: event.playdata || event.data || null,
      activity: event.activity || null,
      latestVideoState: null,
      simklItem: null,
      scrobbleStarted: false,
      scrobbleActive: false,
      scrobbleFinalized: false,
      metadataWarned: false,
      lastPlayEventAt: 0,
      lastAction: null,
      showWatchingCheckStarted: false,
      playbackStarted: false
    };
    const context = readSessionCardContext(currentSession);
    log('info', 'session_started', {
      sessionId: currentSession.id,
      catalog: context.catalog || 'unknown',
      mediaFormat: String(
        (currentSession.activity?.movie || currentSession.activity?.card ||
          currentSession.playdata?.card || currentSession.playdata)?.media_type ||
        (currentSession.activity?.movie || currentSession.activity?.card ||
          currentSession.playdata?.card || currentSession.playdata)?.type || 'unknown'
      )
    });
    log('debug', 'session_input', {
      sessionId: currentSession.id,
      playdata: debugSnapshot(currentSession.playdata),
      activity: debugSnapshot(currentSession.activity)
    });
  }

  function rememberVideoState(eventName, details) {
    if (!currentSession || !isObject(details)) return;
    const currentTime = details.currentTime;
    const duration = details.videoDuration;
    const readyState = details.readyState;
    if (typeof currentTime !== 'number' || !Number.isFinite(currentTime) || currentTime < 0 ||
        typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0 ||
        typeof readyState !== 'number' || readyState < VIDEO_EVENT_MIN_READY_STATE) return;

    const state = {
      event: eventName,
      observedAt: now(),
      currentTime,
      videoDuration: duration,
      percent: Math.round(currentTime / duration * 10000) / 100
    };
    for (const key of ['paused', 'ended', 'seeking', 'readyState', 'networkState']) {
      if (typeof details[key] === 'boolean' || typeof details[key] === 'number') state[key] = details[key];
    }
    currentSession.latestVideoState = state;
  }

  function findPending(sessionId) {
    return pending.find((item) => item.session.id === sessionId) || null;
  }

  function hasQueued(sessionId) {
    return Boolean(findPending(sessionId) || (inFlight && inFlight.session.id === sessionId));
  }

  function scheduleDrain() {
    if (inFlight || !pending.length) return;
    if (drainTimer !== null) clearTimer(drainTimer);
    drainTimer = null;

    let nextAllowedAt = lastRequestAt ? lastRequestAt + SCROBBLE_MIN_INTERVAL_MS : now();
    const item = pending[0];
    if (item.action === 'start') {
      nextAllowedAt = Math.max(nextAllowedAt, item.queuedAt + START_SETTLE_MS);
    }

    drainTimer = setTimer(() => {
      drainTimer = null;
      drain();
    }, Math.max(0, nextAllowedAt - now()));
  }

  function upsertPending(item, front = false) {
    const existing = findPending(item.session.id);
    if (existing) {
      existing.action = item.action;
      existing.progress = item.progress;
      existing.queuedAt = now();
      existing.retryCount = item.retryCount;
      return existing;
    }
    if (front) pending.unshift(item);
    else pending.push(item);
    return item;
  }

  async function drain() {
    if (inFlight || !pending.length) return;
    const item = pending.shift();
    inFlight = item;

    const body = JSON.parse(JSON.stringify(item.session.simklItem));
    body.progress = Math.max(0, Math.min(100, Math.round(item.progress * 100) / 100));
    const minProgress = item.action === 'pause' ? '' : '?min_progress=' + completionPercent();
    const path = '/scrobble/' + item.action + minProgress;
    log('debug', 'simkl_request', {
      sessionId: item.session.id,
      method: 'POST',
      path,
      body: debugSnapshot(body)
    });
    let stopConfirmed = false;
    let stopResponse = null;

    try {
      const response = await provider.request('POST', path, body, {
        deduplicate: false,
        onDispatch: () => { lastRequestAt = now(); }
      });
      item.session.lastAction = item.action;
      if (item.action === 'stop') {
        stopConfirmed = true;
        stopResponse = response;
      }
      log('info', item.action, {
        sessionId: item.session.id,
        progress: body.progress,
        responseAction: response?.action || item.action,
        responseId: response?.id
      });
      log('debug', 'simkl_response', {
        sessionId: item.session.id,
        action: item.action,
        response: debugSnapshot(response)
      });
    } catch (error) {
      if (item.action === 'stop' && Number(error.status) === 409) {
        item.session.lastAction = 'stop';
        stopConfirmed = true;
        log('info', 'already_finalized', { sessionId: item.session.id, progress: body.progress });
      } else {
        const rateLimited = Number(error.status) === 400 &&
          /rate.?limit/i.test(String(error.apiCode || error.message || ''));
        if (rateLimited && item.retryCount < 1) {
          const latest = item.followUp || item;
          latest.followUp = null;
          latest.retryCount = item.retryCount + 1;
          upsertPending(latest, true);
          log('warn', 'rate_limited_retry_queued', { sessionId: latest.session.id, action: latest.action });
        } else {
          log('warn', 'failed', {
            sessionId: item.session.id,
            action: item.action,
            progress: item.progress,
            status: Number(error.status) || 0,
            code: String(error.apiCode || error.code || ''),
            message: String(error.message || 'unknown').slice(0, 180)
          });
        }
      }
    } finally {
      if (item.followUp) upsertPending(item.followUp, false);
      inFlight = null;
      scheduleDrain();
    }

    if (stopConfirmed && typeof onScrobbleStop === 'function') {
      try {
        await onScrobbleStop({ progress: body.progress, response: stopResponse });
      } catch (error) {
        log('warn', 'watchlist_refresh_after_stop_failed', {
          status: Number(error?.status) || 0,
          code: String(error?.apiCode || error?.code || ''),
          message: String(error?.message || 'unknown').slice(0, 180)
        });
      }
    }
  }

  function enqueue(session, action, progress) {
    if (!session?.simklItem) return;
    const item = {
      session,
      action,
      progress: Math.max(0, Math.min(100, Math.round(progress * 100) / 100)),
      queuedAt: now(),
      retryCount: 0
    };

    const queued = findPending(session.id);
    if (queued) {
      queued.action = item.action;
      queued.progress = item.progress;
      queued.queuedAt = item.queuedAt;
    } else if (inFlight && inFlight.session.id === session.id) {
      if (!inFlight.followUp) inFlight.followUp = item;
      else {
        inFlight.followUp.action = item.action;
        inFlight.followUp.progress = item.progress;
        inFlight.followUp.queuedAt = item.queuedAt;
      }
    } else {
      pending.push(item);
    }

    log('debug', 'queued', {
      sessionId: session.id,
      action,
      progress: item.progress,
      pendingCount: pending.length
    });
    scheduleDrain();
  }

  async function ensureShowWatching(session, showOverride = null) {
    const show = showOverride || session?.showIdentity || session?.simklItem?.show;
    if (!show || !hasExternalIds(show.ids)) return false;
    try {
      let items;
      if (library && typeof library.getCollections === 'function') {
        const collections = await library.getCollections(['shows', 'anime']);
        items = [...(collections.shows || []), ...(collections.anime || [])];
      } else {
        const data = await provider.getAllItems('shows', { cacheTtlMs: 20_000 });
        items = data === null ? [] : data?.shows;
      }
      if (!Array.isArray(items)) throw new Error('Simkl returned an invalid shows/anime library response');
      const exists = items.some((entry) => {
        const media = entry?.show || entry?.anime || entry?.movie;
        return isObject(media) && showIdsMatch(show.ids, media.ids || entry.ids);
      });
      if (exists) {
        log('info', 'auto_add_show_already_in_library', { sessionId: session.id });
        return false;
      }
      const result = await provider.request('POST', '/sync/add-to-list', {
        shows: [{ ids: show.ids, to: 'watching' }]
      }, { deduplicate: false });
      library?.invalidate?.();
      log('info', 'auto_add_show_added', { sessionId: session.id, added: Boolean(result?.added?.shows) });
      return true;
    } catch (error) {
      log('warn', 'auto_add_show_failed', {
        sessionId: session.id,
        status: Number(error.status) || 0,
        code: String(error.apiCode || error.code || ''),
        message: String(error.message || 'unknown').slice(0, 180)
      });
      return false;
    }
  }

  function maybeAddShowToWatching(session) {
    if (!session || !autoAddEnabled() || session.showWatchingCheckStarted) return;
    const metadata = buildPlaybackMetadata(session, cardContext);
    const show = metadata?.show;
    if (!show || !hasExternalIds(show.ids)) return;

    session.showIdentity = show;
    session.showWatchingCheckStarted = true;
    void ensureShowWatching(session, show);
  }

  function finalize(session, state, reason) {
    if (!session || session.scrobbleFinalized) return;
    session.scrobbleFinalized = true;
    session.scrobbleActive = false;
    if (!session.scrobbleStarted || !session.simklItem) return;

    let progress = progressFromState(state || session.latestVideoState);
    if (state?.ended === true) progress = 100;
    if (session.lastAction === 'pause' && progress < completionPercent() && !hasQueued(session.id)) {
      log('info', 'finalize_already_paused', {
        sessionId: session.id,
        progress,
        reason: reason || 'player.destroy'
      });
      return;
    }
    enqueue(session, 'stop', progress);
    log('info', 'finalize_queued', { sessionId: session.id, progress, reason });
  }

  function handleVideoEvent(eventName, details) {
    const session = currentSession;
    if (!session || session.scrobbleFinalized) {
      log('debug', 'video_event_ignored', { eventName, reason: !session ? 'no_current_session' : 'session_finalized' });
      return;
    }
    const connected = typeof provider.isConnected !== 'function' || provider.isConnected();
    if (!connected) {
      log('debug', 'video_event_ignored', { eventName, reason: 'provider_disconnected' });
      return;
    }

    if (eventName === 'play') {
      session.playbackStarted = true;

      // Watchlist membership is independent from playback-progress scrobbling.
      // Its own setting must work even when progress scrobbling is disabled,
      // and it does not require episode coordinates.
      maybeAddShowToWatching(session);
    }

    const scrobblingEnabled = enabled();
    if (!scrobblingEnabled) {
      if (eventName === 'play') log('debug', 'scrobbling_disabled', {
        sessionId: session.id,
        setting: setting('lampa_sync_scrobble_enabled', false)
      });
      return;
    }
    const progress = progressFromState(session.latestVideoState);

    if (eventName === 'play') {
      if (session.scrobbleActive) return;
      if (!session.simklItem) {
        const metadata = buildPlaybackMetadata(session, cardContext);
        const context = readSessionCardContext(session);
        log('debug', 'metadata_resolved', {
          sessionId: session.id,
          context: debugSnapshot(context),
          metadata: metadata ? {
            title: metadata.title,
            ids: debugSnapshot(metadata.ids),
            year: metadata.year,
            catalog: context.catalog || metadata.card?.lampa_sync_catalog || metadata.card?.catalog || 'unknown',
            mediaType: metadata.mediaType,
            season: metadata.season,
            episode: metadata.episode,
            isSeries: metadata.isSeries,
            isAnime: metadata.isAnime,
            fields: debugSnapshot(metadata.fields),
            card: debugSnapshot(metadata.card)
          } : null
        });
        session.simklItem = buildSimklItem(session, cardContext, metadata);
        log('debug', 'simkl_item_prepared', { sessionId: session.id, item: debugSnapshot(session.simklItem) });
      }
      if (!session.simklItem) {
        if (!session.metadataWarned) {
          session.metadataWarned = true;
          const context = readSessionCardContext(session);
          log('warn', 'skipped_missing_metadata', {
            sessionId: session.id,
            catalog: context.catalog || 'unknown',
            reason: context.state === 'ambiguous'
              ? 'ambiguous_lampa_catalog_context'
              : 'insufficient_media_metadata_or_episode_coordinates'
          });
        }
        return;
      }
      session.scrobbleStarted = true;
      session.scrobbleActive = true;
      session.lastPlayEventAt = now();
      enqueue(session, 'start', progress);
      return;
    }

    if (eventName === 'pause') {
      if (!session.scrobbleStarted || !session.scrobbleActive) return;
      if (now() - session.lastPlayEventAt < STARTUP_PAUSE_IGNORE_MS && progress < 1) {
        session.scrobbleActive = false;
        log('debug', 'startup_pause_ignored', { sessionId: session.id, progress });
        return;
      }
      session.scrobbleActive = false;
      enqueue(session, 'pause', progress);
      return;
    }

    if (eventName === 'ended') {
      const validEnd = isObject(details) &&
        typeof details.readyState === 'number' && details.readyState >= VIDEO_EVENT_MIN_READY_STATE &&
        typeof details.videoDuration === 'number' && details.videoDuration > 0 &&
        (details.ended === true || progress >= 99.9);
      if (validEnd) finalize(session, { ended: true }, 'video.ended');
    }
  }

  function onPlaybackEvent(event) {
    if ([
      'player:start', 'player:ready', 'player:destroy', 'player:close',
      'player:external', 'video:play', 'video:pause', 'video:ended', 'video:error'
    ].includes(event?.type)) {
      log('debug', 'lampa_event', { type: event.type, payload: debugSnapshot(event) });
    }
    switch (event.type) {
      case 'player:start':
        if (currentSession) finalize(currentSession, currentSession.latestVideoState, 'player.replaced');
        createSession(event);
        break;
      case 'player:ready':
        if (currentSession) {
          currentSession.playdata = event.playdata || currentSession.playdata;
          currentSession.activity = event.activity || currentSession.activity;
          // Some sources expose card/episode metadata on ready, after the
          // initial HTML video play event. Retry only for an active session.
          if (currentSession.playbackStarted) {
            handleVideoEvent('play', currentSession.latestVideoState);
          }
        }
        break;
      case 'video:play':
      case 'video:pause':
      case 'video:timeupdate':
      case 'video:seeking':
      case 'video:seeked':
      case 'video:ended':
      case 'video:error':
      case 'video:loadeddata':
      case 'video:canplay': {
        const name = event.type.slice('video:'.length);
        rememberVideoState(name, event.details);
        handleVideoEvent(name, event.details);
        break;
      }
      case 'player:destroy':
        if (currentSession) finalize(currentSession, currentSession.latestVideoState, 'player.destroy');
        currentSession = null;
        break;
      case 'player:close':
        if (currentSession) finalize(currentSession, currentSession.latestVideoState, 'player.close');
        currentSession = null;
        break;
      case 'player:external':
        if (currentSession) finalize(currentSession, currentSession.latestVideoState, 'player.external');
        currentSession = null;
        break;
    }
  }

  function start() {
    if (started) return;
    started = true;
    unsubscribe = events.onEvent(onPlaybackEvent);
    events.start();
    log('info', 'feature_started', {
      completionPercent: completionPercent(),
      autoAddShowToWatching: autoAddEnabled(),
      scrobblingEnabled: enabled()
    });
  }

  function stop() {
    if (!started) return;
    if (currentSession) finalize(currentSession, currentSession.latestVideoState, 'runtime.stop');
    currentSession = null;
    events.stop();
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
    started = false;
    if (drainTimer !== null) clearTimer(drainTimer);
    drainTimer = null;
  }

  function cancelPending() {
    if (drainTimer !== null) clearTimer(drainTimer);
    drainTimer = null;
    pending = [];
  }

  return Object.freeze({
    id: 'scrobbling',
    start,
    stop,
    cancelPending,
    getState: () => ({
      started,
      hasCurrentSession: Boolean(currentSession),
      pendingCount: pending.length,
      requestInFlight: Boolean(inFlight),
      lastRequestAt
    })
  });
}
