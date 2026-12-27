import { SIMKL_STATUS_ICONS as ICONS, simklStatusSvg } from './status-icons.js';

const TEXT = {
  en: {
    button: 'Simkl', loading: 'Loading…', disconnected: 'Connect Simkl first',
    ambiguous: 'More than one Simkl match. Status was not guessed.',
    unknown: 'The Lampa catalog is unknown for this card.',
    menu: 'Simkl status', current: 'Current status', watching: 'Watching',
    planned: 'Plan to Watch', completed: 'Completed', hold: 'On Hold',
    dropped: 'Dropped', remove: 'Remove from Simkl', removeTitle: 'Remove from Simkl?',
    removeDescription: 'This removes the title from your entire Simkl library, including watch history and all lists. Lampa data stays untouched.',
    cancel: 'Cancel', confirm: 'Remove', changed: 'Simkl status updated: ',
    laterAdded: 'Added to Lampa Watch Later.', laterRemoved: 'Removed from Lampa Watch Later.',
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
    removeDescription: 'Запись будет удалена из всей библиотеки Simkl, включая историю просмотров и все списки. Данные Lampa останутся нетронутыми.',
    cancel: 'Отмена', confirm: 'Удалить', changed: 'Статус Simkl изменён: ',
    laterAdded: 'Добавлено в Lampa Watch Later.', laterRemoved: 'Удалено из Lampa Watch Later.',
    updateFailed: 'Не удалось изменить статус Simkl: ', readFailed: 'Не удалось прочитать статус Simkl: ',
    removeFailed: 'Не удалось удалить запись из Simkl: '
  }
};

const STATUS_ORDER = ['watching', 'plantowatch', 'completed', 'hold', 'dropped'];


export function createWatchlistUI({ Lampa, root = typeof window !== 'undefined' ? window : null, watchlist, provider, cardContext, logger = null } = {}) {
  if (!watchlist || !provider || !cardContext) {
    throw new TypeError('Watchlist service, provider, and card context are required');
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

  function explicitCatalog(card, event) {
    const activity = event?.object?.activity || {};
    const hints = [
      card?.lampa_sync_catalog, card?.catalog, card?.category,
      event?.data?.catalog, activity.catalog, activity.params?.catalog,
      activity.params?.category, activity.method, activity.component
    ].map((value) => String(value || '').toLowerCase());

    if (hints.some((value) => value === 'anime' || value.includes('anime'))) return 'anime';
    if (String(card?.type || '').toLowerCase() === 'anime') return 'anime';
    const ids = card?.ids || {};
    if (ids.mal || ids.anidb || ids.anilist || ids.kitsu || ids.animeplanet || ids.anisearch) return 'anime';
    if (hints.some((value) => value === 'movies' || value === 'movie')) return 'movies';
    if (hints.some((value) => value === 'shows' || value === 'tv' || value === 'series')) return 'shows';
    return '';
  }

  function rememberContext(card, event) {
    if (!card || typeof card !== 'object') return;
    const catalog = explicitCatalog(card, event);
    if (!catalog) return;
    cardContext.remember(card, {
      catalog,
      source: card.source || event?.data?.source || 'lampa',
      mediaFormat: card.media_type || card.type || 'unknown'
    });
  }

  async function refreshButton(card, button) {
    if (!provider.getAccountId()) {
      render(button, null, 'disconnected');
      return;
    }
    render(button, null, 'loading');
    try {
      const target = await watchlist.getStatus(card);
      if (target.state === 'resolved' || target.state === 'not-found') render(button, target.status || null, 'ready');
      else render(button, null, target.state === 'ambiguous' ? 'ambiguous' : 'unknown');
    } catch (error) {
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
      const allowed = provider.capabilities.statuses?.[target.collection] || [];
      const items = STATUS_ORDER.filter((status) => allowed.includes(status)).map((status) => ({
        template: 'selectbox_icon',
        icon: simklStatusSvg(status),
        title: label(status),
        subtitle: current === status ? tr('current') : '',
        selected: current === status,
        onSelect: async () => {
          if (current === status) return;
          render(button, null, 'loading');
          try {
            const result = await watchlist.setStatus(card, status);
            render(button, result.status || status, 'ready');
            let message = tr('changed') + label(status) + '.';
            if (result.local?.changed) message += ' ' + (status === 'plantowatch' ? tr('laterAdded') : tr('laterRemoved'));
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

  function confirmRemove(card, button, previousStatus) {
    if (!Lampa.Modal?.open) {
      notify(tr('removeTitle'));
      return;
    }
    const content = $('<div style="line-height:1.5;padding:.5em 0"></div>').text(tr('removeDescription'));
    Lampa.Modal.open({
      title: tr('removeTitle'),
      html: content,
      size: 'medium',
      mask: true,
      buttons: [
        { name: tr('cancel'), onSelect: () => Lampa.Modal.close?.() },
        {
          name: tr('confirm'),
          onSelect: async () => {
            Lampa.Modal.close?.();
            render(button, null, 'loading');
            try {
              await watchlist.removeFromSimkl(card);
              render(button, null, 'ready');
              notify(tr('remove') + '.');
            } catch (error) {
              render(button, previousStatus, 'error');
              notify(tr('removeFailed') + String(error.message || error).slice(0, 180));
            }
          }
        }
      ]
    });
  }

  function onFull(event) {
    if (!event) return;
    const card = event.data?.movie;
    if (event.type === 'start') {
      rememberContext(card, event);
      return;
    }
    if (event.type !== 'complite' || !card || !$) return;

    try {
      const activity = event.object?.activity;
      const view = typeof activity?.render === 'function' ? activity.render() : null;
      if (!view?.find) return;
      const actions = view.find('.full-start-new__buttons');
      if (!actions.length || actions.find('.lampa-sync-watchlist-button').length) return;

      const button = $(
        '<div class="full-start__button selector lampa-sync-watchlist-button">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"></svg><span></span></div>'
      );
      render(button, null, provider.getAccountId() ? 'loading' : 'disconnected');
      button.on('hover:enter', () => openMenu(card, button));
      const favoriteButton = actions.find('.button--book').last();
      if (favoriteButton.length) favoriteButton.after(button);
      else actions.append(button);
      refreshButton(card, button);
    } catch (error) {
      log('warn', 'button_install_failed', { message: String(error.message || error).slice(0, 180) });
    }
  }

  let listenerRegistered = false;

  function start() {
    if (!Lampa?.Listener?.follow || listenerRegistered) return;
    Lampa.Listener.follow('full', onFull);
    listenerRegistered = true;
    log('info', 'initialized', { provider: 'simkl' });
  }

  function stop() {
    if (!listenerRegistered) return;
    try { Lampa.Listener.remove?.('full', onFull); } catch {}
    listenerRegistered = false;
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