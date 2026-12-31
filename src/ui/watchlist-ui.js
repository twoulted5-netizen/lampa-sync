
import { SIMKL_STATUS_ICONS as ICONS, simklStatusSvg } from './status-icons.js';

const TEXT = {
  en: {
    button: 'Simkl', loading: 'Loading…', disconnected: 'Connect Simkl first',
    ambiguous: 'More than one Simkl match. Status was not guessed.',
    unknown: 'The Lampa catalog is unknown for this card.',
    menu: 'Simkl status', current: 'Current status', watching: 'Watching',
    planned: 'Plan to Watch', completed: 'Completed', hold: 'On Hold',
    dropped: 'Dropped', remove: 'Remove from Simkl', removeTitle: 'Remove from Simkl?',
    removeLaterTitle: 'Remove from Lampa Watch Later?',
    removeDescription: 'This permanently removes the title from your Simkl library, including watch history, ratings, memos, and lists. The linked Lampa Later card will also be removed.',
    cancel: 'Cancel', confirm: 'Remove', changed: 'Simkl status updated: ',
    laterAdded: 'Added to Lampa Watch Later.', laterRemoved: 'Removed from Lampa Watch Later.', laterRemovedOnly: 'Removed from Lampa Watch Later only; Simkl was not changed.', laterRemoveFailed: 'Could not remove item from Lampa Watch Later: ',
    laterSyncFailed: 'Simkl was updated, but Lampa Watch Later sync failed: ',
    removeLocalSyncFailed: 'Simkl was removed, but Lampa Watch Later cleanup failed: ',
    updateFailed: 'Could not update Simkl status: ', readFailed: 'Could not read Simkl status: ',
    removeFailed: 'Could not remove item from Simkl: '
  },
  ru: {
    button: 'Simkl', loading: 'Загрузка…', disconnected: 'Сначала подключите Simkl',
    ambiguous: 'Найдено несколько записей Simkl. Статус не выбран автоматически.',
    unknown: 'Не удалось определить каталог Lampa для этой карточки.',
    menu: 'Статус Simkl', current: 'Текущий статус', watching: 'Смотрю',
    planned: 'Запланировано', completed: 'Просмотрено', hold: 'Отложено',
    dropped: 'Брошено', remove: 'Удалить из Simkl', removeTitle: 'Удалить из Simkl?',
    removeLaterTitle: 'Убрать из Lampa Later?',
    removeDescription: 'Запись будет полностью удалена из библиотеки Simkl, включая историю просмотров, оценки, заметки и списки. Связанная карточка также будет удалена из Lampa Later.',
    cancel: 'Отмена', confirm: 'Удалить', changed: 'Статус Simkl изменён: ',
    laterAdded: 'Добавлено в Lampa Watch Later.', laterRemoved: 'Удалено из Lampa Watch Later.', laterRemovedOnly: 'Удалено только из Lampa Later; статус Simkl не менялся.', laterRemoveFailed: 'Не удалось удалить запись из Lampa Later: ',
    laterSyncFailed: 'Статус Simkl изменён, но синхронизация Lampa Watch Later не удалась: ',
    removeLocalSyncFailed: 'Запись удалена из Simkl, но очистка Lampa Watch Later не удалась: ',
    updateFailed: 'Не удалось изменить статус Simkl: ', readFailed: 'Не удалось прочитать статус Simkl: ',
    removeFailed: 'Не удалось удалить запись из Simkl: '
  }
};

const STATUS_ORDER = ['watching', 'plantowatch', 'completed', 'hold', 'dropped'];


export function createWatchlistUI({ Lampa, root = typeof window !== 'undefined' ? window : null, watchlist, provider, favorites, createRemovalInterceptor, cardContext, logger = null } = {}) {
  if (!watchlist || !provider || !favorites || typeof createRemovalInterceptor !== 'function' || !cardContext) {
    throw new TypeError('Watchlist service, provider, Favorites, and card context are required');
  }
  if (!Lampa?.Listener?.follow) {
    return Object.freeze({
      id: 'watchlist-ui',
      start() {},
      stop() {},
      rememberCatalogResults() { return 0; },
      available: false
    });
  }

  const $ = root?.jQuery || root?.$;
  const language = () => {
    try {
      const value = String(Lampa.Storage?.get?.('language', 'ru') || 'ru').toLowerCase().split(/[-_]/)[0];
      return value === 'ru' ? 'ru' : 'en';
    } catch { return 'ru'; }
  };
  const tr = (key) => TEXT[language()][key] || TEXT.en[key] || key;
  const notify = (message) => {
    try {
      if (typeof Lampa.Notice?.show === 'function') Lampa.Notice.show(message);
      else if (typeof Lampa.Notice?.add === 'function') Lampa.Notice.add(message);
      else root.console?.info?.('[Lampa Sync]', message);
    } catch {}
  };
  const log = (level, event, details = {}) => logger?.[level]?.('watchlist.ui.' + event, details);
  const removalQueue = [];
  const queuedRemovalKeys = new Set();
  let removalQueueRunning = false;
  let activeCardButton = null;
  let activeCardRevision = 0;
  let unsubscribeStatusChange = null;
  const pendingStatusEvents = [];
  const MAX_PENDING_STATUS_EVENTS = 32;

  function cardQueueKey(card) {
    const ids = Object.keys(card?.ids || {}).sort()
      .map((key) => key + '=' + String(card.ids[key])).join('|');
    return [
      card?.id ?? '',
      card?.media_type || card?.type || '',
      card?.source || '',
      card?.year || card?.release_date || card?.first_air_date || '',
      ids,
      card?.title || card?.name || ''
    ].join(':');
  }

  function cardsMatch(left, right) {
    if (left === right) return true;
    if (!left || !right) return false;

    const leftCatalog = cardContext.resolve(left)?.catalog || '';
    const rightCatalog = cardContext.resolve(right)?.catalog || '';
    if (leftCatalog && rightCatalog && leftCatalog !== rightCatalog) return false;

    const leftFormat = String(left.media_type || left.type || '').toLowerCase();
    const rightFormat = String(right.media_type || right.type || '').toLowerCase();
    if (leftFormat && rightFormat && leftFormat !== rightFormat) return false;

    const leftIds = left.ids || {};
    const rightIds = right.ids || {};
    const sharedIds = Object.keys(leftIds).filter((key) =>
      leftIds[key] !== null && typeof leftIds[key] !== 'undefined' && leftIds[key] !== '' &&
      rightIds[key] !== null && typeof rightIds[key] !== 'undefined' && rightIds[key] !== ''
    );
    if (sharedIds.length) {
      return sharedIds.every((key) => String(leftIds[key]) === String(rightIds[key]));
    }

    if (left.id === null || typeof left.id === 'undefined' ||
        right.id === null || typeof right.id === 'undefined' ||
        String(left.id) !== String(right.id)) return false;

    const leftSource = String(left.source || '').toLowerCase();
    const rightSource = String(right.source || '').toLowerCase();
    return !leftSource || !rightSource || leftSource === rightSource;
  }

  function getCurrentActiveButton() {
    if (!activeCardButton) return null;
    try {
      // Lampa can replace the entire action strip while leaving the detail
      // card open. Resolve the currently attached button from the live
      // document first; event.body can then be used as a scoped fallback.
      const liveButton = $('.full-start-new__buttons .lampa-sync-watchlist-button');
      if (liveButton?.length) {
        activeCardButton.button = liveButton;
        return liveButton;
      }

      const body = activeCardButton.body;
      const actions = body?.find?.('.full-start-new__buttons');
      const bodyButton = actions?.find?.('.lampa-sync-watchlist-button');
      if (bodyButton?.length) {
        activeCardButton.button = bodyButton;
        return bodyButton;
      }
    } catch (error) {
      log('debug', 'active_card_button_lookup_failed', {
        message: String(error?.message || error).slice(0, 120)
      });
    }
    return activeCardButton.button;
  }

  function rememberPendingStatus(change) {
    if (!change?.card) return;
    const existing = pendingStatusEvents.findIndex((entry) => cardsMatch(entry.card, change.card));
    const pending = {
      card: change.card,
      status: change.status || null,
      collection: change.collection || null,
      target: change.target || null
    };
    if (existing >= 0) pendingStatusEvents.splice(existing, 1, pending);
    else pendingStatusEvents.push(pending);
    while (pendingStatusEvents.length > MAX_PENDING_STATUS_EVENTS) pendingStatusEvents.shift();
  }

  function consumePendingStatus(card) {
    const index = pendingStatusEvents.findIndex((entry) => cardsMatch(entry.card, card));
    if (index < 0) return null;
    return pendingStatusEvents.splice(index, 1)[0];
  }

  function applyPendingStatus(card, button) {
    const change = consumePendingStatus(card);
    if (!change) return false;
    activeCardRevision += 1;
    render(button, change.status, 'ready');
    log('info', 'pending_card_status_applied', {
      collection: change.collection || '',
      status: change.status || null
    });
    return true;
  }

  function onStatusChanged(change) {
    if (!activeCardButton || !cardsMatch(activeCardButton.card, change?.card)) {
      rememberPendingStatus(change);
      return;
    }
    const button = getCurrentActiveButton();
    if (!button?.length) {
      rememberPendingStatus(change);
      return;
    }
    activeCardRevision += 1;
    render(button, change.status || null, 'ready');
    log('info', 'active_card_status_refreshed', {
      collection: change.collection || '',
      status: change.status || null
    });
  }

  function queueRemoval(card) {
    if (!card || !provider.getAccountId()) return;
    const key = cardQueueKey(card);
    if (queuedRemovalKeys.has(key)) return;
    queuedRemovalKeys.add(key);
    removalQueue.push({ card, key });
    void drainRemovalQueue();
  }

  async function drainRemovalQueue() {
    if (removalQueueRunning) return;
    removalQueueRunning = true;
    try {
      while (removalQueue.length) {
        const entry = removalQueue.shift();
        try {
          await handleManualRemoval(entry.card);
        } catch (error) {
          notify(tr('updateFailed') + String(error?.message || error).slice(0, 180));
          log('warn', 'manual_removal_failed', {
            code: error?.code || '',
            message: String(error?.message || error).slice(0, 180)
          });
        } finally {
          queuedRemovalKeys.delete(entry.key);
        }
      }
    } finally {
      removalQueueRunning = false;
      if (removalQueue.length) void drainRemovalQueue();
    }
  }

  async function removeFromLaterOnly(card, reason) {
    try {
      const result = await watchlist.removeFromLater(card);
      notify(tr('laterRemovedOnly'));
      log('info', 'manual_later_removed_without_simkl_change', { reason, state: result?.state || '' });
      return result;
    } catch (error) {
      notify(tr('laterRemoveFailed') + String(error?.message || error).slice(0, 180));
      log('warn', 'manual_later_only_remove_failed', {
        reason,
        code: error?.code || '',
        message: String(error?.message || error).slice(0, 180)
      });
      return null;
    }
  }

  async function handleManualRemoval(card) {
    if (!provider.getAccountId()) {
      notify(tr('disconnected'));
      return;
    }

    let target;
    try {
      target = await watchlist.getStatus(card);
    } catch (error) {
      log('warn', 'manual_status_read_failed', {
        code: error?.code || '',
        message: String(error?.message || error).slice(0, 180)
      });
      await removeFromLaterOnly(card, 'simkl-status-read-failed');
      return;
    }

    if (target.state === 'ambiguous') {
      await removeFromLaterOnly(card, 'ambiguous-simkl-identity');
      return;
    }
    if (target.state === 'unresolved') {
      await removeFromLaterOnly(card, 'unresolved-lampa-identity');
      return;
    }

    if (target.state === 'resolved' && target.status === 'plantowatch') {
      await chooseRemovalAction(card, target);
      return;
    }

    // No Simkl library entry, or Simkl is already in another status:
    // removing the local Later card simply brings Lampa back in line.
    try {
      await watchlist.removeFromLater(card);
      notify(tr('laterRemoved'));
    } catch (error) {
      notify(tr('laterRemoveFailed') + String(error?.message || error).slice(0, 180));
      log('warn', 'manual_later_remove_failed', {
        code: error?.code || '',
        message: String(error?.message || error).slice(0, 180)
      });
    }
  }

  function chooseRemovalAction(card, target) {
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      const allowed = provider.capabilities.statuses?.[target.collection] || [];
      const statuses = STATUS_ORDER.filter((status) =>
        status !== 'plantowatch' && status !== target.status && allowed.includes(status)
      );
      const items = statuses.map((status) => ({
        template: 'selectbox_icon',
        icon: simklStatusSvg(status),
        title: label(status),
        onSelect: async () => {
          try {
            await watchlist.setStatus(card, status);
            notify(tr('changed') + label(status) + '. ' + tr('laterRemoved'));
          } catch (error) {
            notify(tr('updateFailed') + String(error?.message || error).slice(0, 180));
            log('warn', 'manual_status_change_failed', {
              code: error?.code || '',
              message: String(error?.message || error).slice(0, 180)
            });
          } finally {
            finish();
          }
        }
      }));

      items.push({
        template: 'selectbox_icon',
        icon: simklStatusSvg('back'),
        title: tr('cancel'),
        onSelect: () => {
          finish();
        }
      });
      items.push({ title: '', separator: true });
      items.push({
        template: 'selectbox_icon',
        icon: simklStatusSvg('remove'),
        title: tr('remove'),
        onSelect: async () => {
          await confirmRemove(card);
          finish();
        }
      });

      if (typeof Lampa.Select?.show !== 'function') {
        notify(tr('unknown'));
        finish();
        return;
      }
      Lampa.Select.show({
        title: tr('removeLaterTitle'),
        items,
        onBack: finish
      });
    });
  }

  function collectionForTarget(target, card) {
    if (target?.collection && provider.capabilities.statuses?.[target.collection]) {
      return target.collection;
    }

    const context = cardContext.resolve(card);
    const catalogs = [
      target?.normalized?.catalog,
      target?.context?.catalog,
      context?.catalog,
      card?.lampa_sync_catalog,
      card?.catalog,
      card?.category
    ].map((value) => String(value || '').toLowerCase());

    for (const catalog of catalogs) {
      if (catalog === 'anime' || catalog.includes('anime')) return 'anime';
      if (catalog === 'movie' || catalog === 'movies' || catalog === 'film' || catalog === 'films') return 'movies';
      if (catalog === 'tv' || catalog === 'show' || catalog === 'shows' || catalog === 'series') return 'shows';
    }

    const format = String(target?.normalized?.mediaFormat || card?.media_type || card?.type || '').toLowerCase();
    if (['movie', 'movies', 'film', 'films'].includes(format)) return 'movies';
    if (['tv', 'show', 'shows', 'series', 'tvshow', 'tvshows'].includes(format)) return 'shows';
    if (format === 'anime') return 'anime';
    return null;
  }

  function label(status) {
    return ({
      watching: tr('watching'),
      plantowatch: tr('planned'),
      completed: tr('completed'),
      hold: tr('hold'),
      dropped: tr('dropped')
    })[status] || tr('button');
  }

  function render(button, status, mode = 'ready') {
    if (!button?.length) return;
    let icon = ICONS.none;
    let text = tr('button');
    let title = tr('menu');

    if (mode === 'loading') {
      icon = ICONS.loading; text = tr('loading'); title = text;
    } else if (mode === 'disconnected') {
      icon = ICONS.disconnected; title = tr('disconnected');
    } else if (mode === 'ambiguous') {
      icon = ICONS.error; title = tr('ambiguous');
    } else if (mode === 'unknown') {
      icon = ICONS.error; title = tr('unknown');
    } else if (mode === 'error') {
      icon = ICONS.error;
    } else if (status) {
      icon = ICONS[status] || ICONS.none;
      text = label(status);
      title = tr('current') + ': ' + text;
    }

    button.attr('data-lampa-sync-status', status || mode || 'none');
    button.attr('title', title);
    button.find('svg').html(icon);
    button.find('span').text(text);
  }

  function canonicalMediaFormat(value) {
    const format = String(value || '').toLowerCase().replace(/[\s_-]+/g, '');
    if (['movie', 'movies', 'film', 'films'].includes(format)) return 'movie';
    if (['tv', 'show', 'shows', 'series', 'tvshow', 'tvshows'].includes(format)) return 'tv';
    if (format === 'anime') return 'anime';
    return '';
  }

  function parentCategoryContext(event) {
    try {
      const stack = Lampa?.Activity?.all?.();
      if (!Array.isArray(stack) || stack.length < 2) return {};
      const currentIndex = event?.object ? stack.lastIndexOf(event.object) : -1;
      const parentIndex = currentIndex > 0 ? currentIndex - 1 : stack.length - 2;
      const parent = stack[parentIndex];
      const component = String(parent?.component || '').toLowerCase();
      if (!parent || !['category', 'category_full'].includes(component)) return {};

      const url = String(parent.url || '').toLowerCase();
      const [path, query = ''] = url.split('?', 2);
      const params = new URLSearchParams(query);
      const excludedGenres = (params.get('without_genres') || '').split(',').filter(Boolean);
      // Lampa's TMDB Filter → Type of → Anime selection is passed to the
      // Select callback as { cat: 'anime' }, but the resulting category_full
      // Activity drops that value and uses discover/tv?with_original_language=ja.
      // A regular Series selection instead uses without_genres=16. Keep that
      // distinction so Japanese live-action series are not treated as Anime.
      const isTmdbAnimeFilter = component === 'category_full' &&
        parent.card_type === true &&
        path === 'discover/tv' &&
        params.get('with_original_language') === 'ja' &&
        !excludedGenres.includes('16');
      const isAnime = url === 'anime' ||
        /^search\/anime(?:[/?#]|$)/.test(url) ||
        /(?:^|[?&])cat=anime(?:&|$)/.test(url) ||
        isTmdbAnimeFilter;
      return isAnime ? { catalog: 'anime', source: parent.source || 'cub' } : {};
    } catch {
      return {};
    }
  }

  function explicitCatalog(card, event) {
    // The `full` event labels Anime series as `tv`; its parent category is the
    // authoritative discriminator for Lampa's Anime catalog.
    const parentContext = parentCategoryContext(event);
    if (parentContext.catalog) return parentContext.catalog;
    // Lampa's `full` event exposes the Activity object directly as
    // event.object. Some wrappers add an extra `.activity` property, so
    // support both shapes instead of assuming the nested form.
    const activity = event?.object?.activity || {};
    const activityObject = event?.object || {};
    const media = event?.data?.movie || {};
    const hints = [
      card?.lampa_sync_catalog, card?.catalog, card?.category,
      event?.data?.catalog, event?.data?.media_type, event?.data?.type,
      media.catalog, media.category, media.media_type, media.type,
      activity.catalog, activity.params?.catalog, activity.params?.category,
      activity.method, activity.media_type, activity.type, activity.component,
      activityObject.method, activityObject.media_type, activityObject.type, activityObject.component
    ].map((value) => String(value || '').toLowerCase());

    if (hints.some((value) => value === 'anime' || value.includes('anime'))) return 'anime';
    if (String(card?.type || '').toLowerCase() === 'anime') return 'anime';
    const ids = card?.ids || {};
    if (ids.mal || ids.anidb || ids.anilist || ids.kitsu || ids.animeplanet || ids.anisearch) return 'anime';
    if (hints.some((value) => ['movies', 'movie', 'film', 'films'].includes(value))) return 'movies';
    if (hints.some((value) => ['shows', 'show', 'tv', 'series', 'tvshow', 'tvshows'].includes(value))) return 'shows';
    if (media.first_air_date && !media.release_date) return 'shows';
    if (media.release_date && !media.first_air_date) return 'movies';
    return '';
  }

  function rememberContext(card, event) {
    if (!card || typeof card !== 'object') return;
    const parentContext = parentCategoryContext(event);
    const catalog = explicitCatalog(card, event);
    const activity = event?.object?.activity || {};
    const activityObject = event?.object || {};
    const media = event?.data?.movie || {};
    const source = card.source || card._source || event?.data?.source || media.source || activity.source || activityObject.source || parentContext.source || 'lampa';
    const mediaFormat = canonicalMediaFormat(card.media_type) ||
      canonicalMediaFormat(activity.method) ||
      canonicalMediaFormat(activityObject.method) ||
      canonicalMediaFormat(media.media_type) ||
      (media.first_air_date && !media.release_date ? 'tv' : media.release_date && !media.first_air_date ? 'movie' : '') ||
      canonicalMediaFormat(card.type) ||
      canonicalMediaFormat(media.type) ||
      'unknown';
    // Keep source/format metadata even when the catalog itself is unknown.
    // normalizeLampaCard uses a TMDB/IMDb/TVDB source plus the Lampa ID to
    // reconstruct external IDs; without this, the card becomes unresolved
    // before the service can search all Simkl collections.
    if (!catalog && source === 'lampa' && mediaFormat === 'unknown') return;
    cardContext.remember(card, { catalog: catalog || 'unknown', source, mediaFormat });
  }

  async function refreshButton(card, button) {
    const activeRevision = activeCardButton?.button === button ? activeCardRevision : null;
    if (!provider.getAccountId()) {
      render(button, null, 'disconnected');
      return;
    }
    render(button, null, 'loading');
    try {
      const target = await watchlist.getStatus(card);
      if (activeRevision !== null &&
          (activeCardButton?.button !== button || activeCardRevision !== activeRevision)) return;
      if (target.state === 'resolved' || target.state === 'not-found') render(button, target.status || null, 'ready');
      else render(button, null, target.state === 'ambiguous' ? 'ambiguous' : 'unknown');
    } catch (error) {
      if (activeRevision !== null &&
          (activeCardButton?.button !== button || activeCardRevision !== activeRevision)) return;
      render(button, null, 'error');
      log('warn', 'status_read_failed', { code: error.code || '', message: String(error.message || 'unknown').slice(0, 180) });
    }
  }

  async function openMenu(card, button) {
    if (!provider.getAccountId()) {
      notify(tr('disconnected'));
      render(button, null, 'disconnected');
      return;
    }
    render(button, null, 'loading');
    try {
      const target = await watchlist.getStatus(card);
      if (target.state === 'ambiguous') {
        render(button, null, 'ambiguous');
        notify(tr('ambiguous'));
        return;
      }
      if (target.state === 'unresolved') {
        render(button, null, 'unknown');
        notify(tr('unknown'));
        return;
      }

      const current = target.status || null;
      render(button, current, 'ready');
      const collection = collectionForTarget(target, card);
      const allowed = provider.capabilities.statuses?.[collection] || [];
      if (!allowed.length) {
        render(button, null, 'unknown');
        notify(tr('unknown'));
        log('warn', 'status_menu_collection_unresolved', {
          collection: target.collection || null,
          mediaFormat: target.normalized?.mediaFormat || card?.media_type || card?.type || null
        });
        return;
      }
      const items = STATUS_ORDER.filter((status) => allowed.includes(status)).map((status) => ({
        template: 'selectbox_icon',
        icon: simklStatusSvg(status),
        title: label(status),
        subtitle: current === status ? tr('current') : '',
        selected: current === status,
        onSelect: async () => {
          render(button, null, 'loading');
          try {
            const result = await watchlist.setStatus(card, status);
            render(button, result.status || status, 'ready');
            let message = result.unchanged
              ? tr('current') + ': ' + label(status) + '.'
              : tr('changed') + label(status) + '.';
            if (result.local?.changed) message += ' ' + (status === 'plantowatch' ? tr('laterAdded') : tr('laterRemoved'));
            else if (result.local?.error) message += ' ' + tr('laterSyncFailed') + result.local.error;
            notify(message);
          } catch (error) {
            render(button, current, 'error');
            notify(tr('updateFailed') + String(error.message || error).slice(0, 180));
            log('warn', 'status_update_failed', { code: error.code || '', message: String(error.message || error).slice(0, 180) });
          }
        }
      }));

      if (current) {
        items.push({
          template: 'selectbox_icon',
          icon: simklStatusSvg('remove'),
          title: tr('remove'),
          onSelect: () => confirmRemove(card, button, current)
        });
      }
      Lampa.Select.show({ title: tr('menu'), items });
    } catch (error) {
      render(button, null, 'error');
      notify(tr('readFailed') + String(error.message || error).slice(0, 180));
      log('warn', 'status_menu_failed', { message: String(error.message || error).slice(0, 180) });
    }
  }

  function confirmRemove(card, button = null, previousStatus = null) {
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      if (!Lampa.Modal?.open || !$) {
        notify(tr('removeTitle'));
        finish();
        return;
      }
      const content = $('<div style="line-height:1.5;padding:.5em 0"></div>').text(tr('removeDescription'));
      Lampa.Modal.open({
        title: tr('removeTitle'),
        html: content,
        size: 'medium',
        mask: true,
        onBack: () => { Lampa.Modal.close?.(); finish(); },
        buttons: [
          { name: tr('cancel'), onSelect: () => { Lampa.Modal.close?.(); finish(); } },
          {
            name: tr('confirm'),
            onSelect: async () => {
              Lampa.Modal.close?.();
              if (button) render(button, null, 'loading');
              try {
                const result = await watchlist.removeFromSimkl(card);
                if (button) render(button, null, 'ready');
                if (result.local?.error) {
                  notify(tr('remove') + '. ' + tr('removeLocalSyncFailed') + result.local.error);
                } else {
                  notify(tr('remove') + '. ' + tr('laterRemoved'));
                }
              } catch (error) {
                if (button) render(button, previousStatus, 'error');
                notify(tr('removeFailed') + String(error.message || error).slice(0, 180));
                log('warn', 'library_remove_failed', {
                  code: error?.code || '',
                  message: String(error?.message || error).slice(0, 180)
                });
              } finally {
                finish();
              }
            }
          }
        ]
      });
    });
  }

  function onFull(event) {
    if (!event) return;
    const card = event.data?.movie;
    if (event.type === 'start') {
      activeCardButton = null;
      activeCardRevision += 1;
      rememberContext(card, event);
      return;
    }
    if (event.type !== 'complite' || !card || !$) return;

    try {
      const body = event.body;
      if (!body?.find) return;
      const actions = body.find('.full-start-new__buttons');
      if (!actions.length) return;
      const existingButton = actions.find('.lampa-sync-watchlist-button');
      if (existingButton.length) {
        activeCardButton = { card, button: existingButton, body };
        activeCardRevision += 1;
        refreshButton(card, existingButton);
        applyPendingStatus(card, existingButton);
        return;
      }

      const button = $(
        '<div class="full-start__button selector lampa-sync-watchlist-button">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"></svg><span></span></div>'
      );
      activeCardButton = { card, button, body };
      activeCardRevision += 1;
      render(button, null, provider.getAccountId() ? 'loading' : 'disconnected');
      button.on('hover:enter', () => openMenu(card, button));
      const favoriteButton = actions.find('.button--book').last();
      if (favoriteButton.length) favoriteButton.after(button);
      else actions.append(button);
      refreshButton(card, button);
      applyPendingStatus(card, button);
    } catch (error) {
      log('warn', 'button_install_failed', { message: String(error.message || error).slice(0, 180) });
    }
  }

  let listenerRegistered = false;
  let removalInterceptor = null;

  function start() {
    if (!Lampa?.Listener?.follow || listenerRegistered) return;
    removalInterceptor = createRemovalInterceptor(queueRemoval);
    unsubscribeStatusChange = watchlist.onStatusChange?.(onStatusChanged) || null;
    const removalInterception = removalInterceptor?.start?.() === true;
    if (!removalInterception) {
      log('error', 'removal_interception_unavailable', { reason: 'Lampa Favorite API is incomplete' });
    }
    Lampa.Listener.follow('full', onFull);
    listenerRegistered = true;
    log('info', 'initialized', { provider: 'simkl', removalInterception });
  }

  function stop() {
    if (listenerRegistered) {
      try { Lampa.Listener.remove?.('full', onFull); } catch {}
      listenerRegistered = false;
    }
    removalInterceptor?.stop();
    removalInterceptor = null;
    unsubscribeStatusChange?.();
    unsubscribeStatusChange = null;
    activeCardButton = null;
    activeCardRevision += 1;
    pendingStatusEvents.length = 0;
    removalQueue.length = 0;
    queuedRemovalKeys.clear();
  }

  function rememberCatalogResults(cards, catalog, source = 'unknown') {
    if (!Array.isArray(cards) || !catalog) return 0;
    let count = 0;
    for (const card of cards) {
      if (!card || typeof card !== 'object') continue;
      cardContext.remember(card, {
        catalog,
        source,
        mediaFormat: card.media_type || card.type || 'unknown'
      });
      count += 1;
    }
    return count;
  }

  return Object.freeze({ id: 'watchlist-ui', start, stop, rememberCatalogResults });
}
