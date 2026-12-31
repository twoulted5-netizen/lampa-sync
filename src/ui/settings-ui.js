import { accountStatusDescription, rateLimitDescription, SETTINGS_COMPONENT_ICON, settingsComponentName } from './settings-presentation.js';
import { createDeviceAuthQrSvg } from './device-auth-qr.js';

const TEXT = {
  en: {
    component: 'Lampa Sync',
    accountPage: 'Simkl account',
    playbackPage: 'Playback',
    watchlistPage: 'Watchlist',
    openAccount: 'Simkl account',
    openPlayback: 'Playback',
    openWatchlist: 'Watchlist',
    clientId: 'Simkl Client ID',
    clientIdDesc: 'Public Client ID for Simkl AUTH V2.',
    unset: 'Not set',
    saveClient: 'Set / change Client ID',
    connect: 'Connect Simkl',
    reconnect: 'Reconnect Simkl',
    connectDesc: 'Device Authorization (AUTH V2).',
    remember: 'Remember authorization',
    rememberDesc: 'Store only the refresh token in Lampa Storage to restore the connection after a restart. WARNING: other Lampa plugins running in the same app may be able to read the refresh token from the shared Lampa Storage. Enable this setting only on a trusted device.',
    disconnect: 'Disconnect Simkl',
    account: 'Simkl subscription',
    accountMissing: 'Not connected',
    notConnected: 'Simkl is not connected.',
    accountRefreshSuccess: 'Simkl account status updated.',
    refreshAccount: 'Refresh account status',
    apiQuota: 'Simkl API quota',
    scrobble: 'Playback scrobbling',
    scrobbleDesc: 'Send playback start, pause and stop to Simkl.',
    autoWatching: 'Add new shows to Watching',
    autoWatchingDesc: 'When playback starts, add a show to Watching if it is not in the Simkl library.',
    threshold: 'Completion threshold',
    thresholdDesc: 'Simkl start/stop min_progress threshold.',
    syncNow: 'Sync Watch Later now',
    initialSync: 'Initial Watch Later synchronization',
    initialSyncDesc: 'Compare current Lampa Watch Later with Simkl Plan to Watch. Conflicts are resolved explicitly.',
    connecting: 'Requesting a device code…',
    authIntro: 'Scan the QR code or open the Simkl page and enter this code. Keep Lampa open until authorization completes.',
    qrLabel: 'Simkl authorization QR code',
    authWaiting: 'Waiting for authorization…',
    copyCode: 'Copy code',
    copyUrl: 'Copy link',
    open: 'Open Simkl',
    cancel: 'Cancel',
    connected: 'Simkl connected.',
    disconnected: 'Simkl disconnected.',
    connectFailed: 'Simkl authorization failed: ',
    copied: 'Copied.',
    copyFailed: 'Could not copy.',
    accountRefreshFailed: 'Could not refresh Simkl account: ',
    syncComplete: 'Watchlist synchronization completed.',
    syncFailed: 'Watchlist synchronization failed: ',
    syncConflict: 'This Lampa item has a different Simkl status.',
    useLampa: 'Use Lampa — set Simkl to Plan to Watch',
    useSimkl: 'Use Simkl — remove from Lampa Watch Later',
    unresolved: 'Some items could not be identified unambiguously.',
    conflicts: 'Unresolved conflicts: ',
    imported: 'Imported from Simkl: ',
    uploaded: 'Uploaded to Simkl: ',
    expired: 'The device code expired. Start again.',
    denied: 'Authorization was denied.',
    authCancelled: 'Authorization cancelled.',
  },
  ru: {
    component: 'Lampa Sync',
    accountPage: 'Аккаунт Simkl',
    playbackPage: 'Воспроизведение',
    watchlistPage: 'Список просмотра',
    openAccount: 'Аккаунт Simkl',
    openPlayback: 'Воспроизведение',
    openWatchlist: 'Список просмотра',
    clientId: 'Simkl Client ID',
    clientIdDesc: 'Публичный Client ID для Simkl AUTH V2.',
    unset: 'Не задан',
    saveClient: 'Указать / изменить Client ID',
    connect: 'Подключить Simkl',
    reconnect: 'Переподключить Simkl',
    connectDesc: 'Device Authorization (AUTH V2).',
    remember: 'Запоминать авторизацию',
    rememberDesc: 'Сохранять только refresh token в Lampa Storage, чтобы восстанавливать подключение после перезапуска. ВНИМАНИЕ: другие плагины Lampa, работающие в том же приложении, потенциально могут прочитать refresh token из общего Lampa Storage. Включайте эту настройку только на доверенном устройстве.',
    disconnect: 'Отключить Simkl',
    account: 'Подписка Simkl',
    accountMissing: 'Не подключён',
    notConnected: 'Simkl не подключён.',
    accountRefreshSuccess: 'Статус аккаунта Simkl обновлён.',
    refreshAccount: 'Обновить статус аккаунта',
    apiQuota: 'Квота Simkl API',
    scrobble: 'Отправлять просмотр в Simkl',
    scrobbleDesc: 'Передавать начало, паузу и завершение воспроизведения.',
    autoWatching: 'Добавлять новые сериалы в Watching',
    autoWatchingDesc: 'При начале просмотра добавлять сериал в Watching, если его ещё нет в библиотеке Simkl.',
    threshold: 'Порог завершения',
    thresholdDesc: 'Порог min_progress для start/stop запросов Simkl.',
    syncNow: 'Синхронизировать Watch Later',
    initialSync: 'Первичная синхронизация Watch Later',
    initialSyncDesc: 'Сравнить Lampa Watch Later с Simkl Plan to Watch. Конфликты разрешаются явно.',
    connecting: 'Запрашиваю код авторизации…',
    authIntro: 'Отсканируй QR-код или открой страницу Simkl и введи этот код. Не закрывай Lampa до завершения авторизации.',
    qrLabel: 'QR-код авторизации Simkl',
    authWaiting: 'Ожидание подтверждения…',
    copyCode: 'Скопировать код',
    copyUrl: 'Скопировать ссылку',
    open: 'Открыть Simkl',
    cancel: 'Отмена',
    connected: 'Simkl подключён.',
    disconnected: 'Simkl отключён.',
    connectFailed: 'Ошибка авторизации Simkl: ',
    copied: 'Скопировано.',
    copyFailed: 'Не удалось скопировать.',
    accountRefreshFailed: 'Не удалось обновить аккаунт Simkl: ',
    syncComplete: 'Синхронизация списков завершена.',
    syncFailed: 'Ошибка синхронизации Watchlist: ',
    syncConflict: 'У этой карточки в Simkl уже другой статус.',
    useLampa: 'Использовать Lampa — установить Plan to Watch в Simkl',
    useSimkl: 'Использовать Simkl — убрать из Lampa Watch Later',
    unresolved: 'Некоторые карточки не удалось однозначно сопоставить.',
    conflicts: 'Неразрешённые конфликты: ',
    imported: 'Импортировано из Simkl: ',
    uploaded: 'Отправлено в Simkl: ',
    expired: 'Срок действия кода истёк. Начни подключение заново.',
    denied: 'Авторизация отклонена.',
    authCancelled: 'Авторизация отменена.',
  }
};

const COMPONENT = 'lampa_sync_settings';
const ACCOUNT_COMPONENT = 'lampa_sync_settings_account';
const PLAYBACK_COMPONENT = 'lampa_sync_settings_playback';
const WATCHLIST_COMPONENT = 'lampa_sync_settings_watchlist';
const KEYS = {
  remember: 'lampa_sync_remember_auth',
  scrobble: 'lampa_sync_scrobble_enabled',
  autoWatching: 'lampa_sync_auto_add_show_watching',
  threshold: 'lampa_sync_scrobble_completion_percent'
};

export function createSettingsUI({ Lampa, root = typeof window !== 'undefined' ? window : null, storage, getRuntime, logger = null } = {}) {
  if (!storage || typeof getRuntime !== 'function') {
    return Object.freeze({ id: 'settings-ui', start() { return false; }, stop() {}, available: false });
  }

  const $ = root.jQuery || root.$;
  let started = false;
  let clientIdValue = null;
  let accountItem = null;
  let connectItem = null;
  let rateLimitItem = null;
  let rateLimitTimer = null;
  let accountStatusLoading = false;
  let accountStatusError = false;
  let authModalOpen = false;
  let activeModalContent = null;
  let authSession = null;
  let activeModalSession = null;
  let activeModalController = null;

  function t(key) {
    let language = 'en';
    try {
      language = String(Lampa.Storage?.get?.('language', 'en') || 'en').toLowerCase().split(/[-_]/)[0];
    } catch {}
    return (TEXT[language === 'ru' ? 'ru' : 'en'][key] || TEXT.en[key] || key);
  }

  function notify(message) {
    try {
      if (typeof Lampa.Noty?.show === 'function') Lampa.Noty.show(message);
      else if (typeof Lampa.Notice?.show === 'function') Lampa.Notice.show(message);
      else root.console?.info?.('[Lampa Sync]', message);
    } catch {}
  }

  function log(level, event, details = {}) {
    logger?.[level]?.('settings.' + event, details);
  }

  function formatCheckedAt(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return String(value || '');
    try {
      const parsed = Lampa.Utils?.parseTime?.(date.getTime());
      if (parsed?.briefly) return parsed.briefly;
    } catch {}
    return date.toLocaleString();
  }

  function accountDescription() {
    const state = getRuntime()?.getState();
    return accountStatusDescription({
      accountStatus: state?.accountStatus,
      connected: Boolean(state?.connected),
      loading: accountStatusLoading,
      error: accountStatusError,
      language: String(Lampa.Storage?.get?.('language', 'en') || 'en').toLowerCase().split(/[-_]/)[0],
      formatDate: formatCheckedAt
    });
  }

  function setClientIdDisplay(value) {
    const displayValue = String(value || t('unset'));
    clientIdValue?.text?.(displayValue);
    clientIdValue?.attr?.('title', value ? displayValue : '');
  }

  function renderClientId(item) {
    if (!$ || !item?.append) return;
    clientIdValue = $('<div class="settings-param__value"></div>');
    clientIdValue.css?.({
      'max-width': '48%',
      'min-width': '0',
      'overflow': 'hidden',
      'text-overflow': 'ellipsis',
      'white-space': 'nowrap'
    });
    setClientIdDisplay(getRuntime()?.getSettings()?.clientId);
    item.append(clientIdValue);
  }

  function updateClientId() {
    setClientIdDisplay(getRuntime()?.getSettings()?.clientId);
  }

  function renderAccount(item) {
    if (!$ || !item?.find) return;
    accountItem = item;
    item.removeClass?.('selector');
    item.find('.settings-param__descr').text(accountDescription());
  }

  function connectLabelKey() {
    return getRuntime()?.getState()?.connected ? 'reconnect' : 'connect';
  }

  function renderConnect(item) {
    if (!item?.find) return;
    connectItem = item;
    updateConnect();
  }

  function updateConnect() {
    connectItem?.find?.('.settings-param__name')?.text?.(t(connectLabelKey()));
  }

  function updateAccount() {
    if (accountItem?.length) accountItem.find('.settings-param__descr').text(accountDescription());
    updateConnect();
  }

  function formatRateLimitTime(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    try {
      const parsed = Lampa.Utils?.parseTime?.(date.getTime());
      if (parsed?.briefly) return parsed.briefly;
    } catch {}
    const language = String(Lampa.Storage?.get?.('language', 'en') || 'en').toLowerCase().split(/[-_]/)[0];
    return date.toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', {
      hour: '2-digit', minute: '2-digit'
    });
  }

  function rateLimitDescriptionText() {
    const state = getRuntime()?.getState();
    const language = String(Lampa.Storage?.get?.('language', 'en') || 'en').toLowerCase().split(/[-_]/)[0];
    return rateLimitDescription({
      rateLimitStatus: state?.rateLimitStatus,
      connected: Boolean(state?.connected),
      language,
      now: Date.now(),
      formatTime: formatRateLimitTime
    });
  }

  function renderRateLimit(item) {
    if (!$ || !item?.find) return;
    rateLimitItem = item;
    item.removeClass?.('selector');
    item.find('.settings-param__descr').text(rateLimitDescriptionText());
  }

  function updateRateLimit() {
    if (rateLimitItem?.length) {
      rateLimitItem.find('.settings-param__descr').text(rateLimitDescriptionText());
    }
  }

  function editClientId() {
    if (!Lampa.Input?.edit) {
      notify(t('copyFailed'));
      return;
    }
    Lampa.Input.edit({
      title: t('clientId'),
      value: getRuntime()?.getSettings()?.clientId || '',
      free: true,
      nosave: true,
      nomic: true,
      confirmOnly: true
    }, (value) => {
      try {
        getRuntime().setClientId(String(value || '').trim());
        updateClientId();
        updateAccount();
      } catch (error) {
        notify(String(error?.message || error));
      }
    });
  }

  async function copyValue(value) {
    try {
      if (Lampa.Utils?.copyTextToClipboard) {
        Lampa.Utils.copyTextToClipboard(value, () => notify(t('copied')), () => notify(t('copyFailed')));
        return;
      }
      await root.navigator.clipboard.writeText(value);
      notify(t('copied'));
    } catch {
      notify(t('copyFailed'));
    }
  }

  function captureActiveController() {
    try {
      const active = Lampa.Controller?.enabled?.();
      const name = typeof active === 'string' ? active : active?.name;
      return typeof name === 'string' && name ? name : null;
    } catch {
      return null;
    }
  }

  function closeAuthModal(session) {
    if (!session || session !== activeModalSession) return;
    authModalOpen = false;
    activeModalContent = null;
    try { Lampa.Modal?.close?.(); } catch {}

    const controller = activeModalController;
    activeModalSession = null;
    activeModalController = null;
    if (controller && typeof Lampa.Controller?.toggle === 'function') {
      try { Lampa.Controller.toggle(controller); } catch {}
    }
  }

  function cancelAuthorization(session = authSession) {
    if (!session || authSession !== session || session.cancelled || session.finished ||
        !authModalOpen || activeModalSession !== session) return;
    session.cancelled = true;
    authSession = null;
    getRuntime()?.cancelDeviceAuthorization?.();
    closeAuthModal(session);
    notify(t('authCancelled'));
  }

  function showDeviceCode(device, session) {
    if (!Lampa.Modal?.open || !$) throw new Error('Lampa Modal is unavailable');
    if (authSession !== session || session.cancelled) return false;
    const url = String(device.verification_uri_complete || device.verification_uri || 'https://simkl.com/pin');
    const content = $('<div style="text-align:center;padding:.2em .15em;max-height:68vh;overflow-y:auto"></div>');
    content.append($('<div style="line-height:1.3;margin-bottom:.35em"></div>').text(t('authIntro')));
    const qrSvg = createDeviceAuthQrSvg(url);
    if (qrSvg) {
      try {
        const qrFrame = $('<div style="display:flex;justify-content:center;margin:.25em auto .45em;padding:.35em;background:#fff;border-radius:.35em;width:fit-content;max-width:100%"></div>');
        const qrImage = $(qrSvg).attr('role', 'img').attr('aria-label', t('qrLabel'))
          .css({ display: 'block', width: 'min(144px, 22vh, 36vw)', height: 'auto', 'max-width': '100%' });
        qrFrame.append(qrImage);
        content.append(qrFrame);
      } catch (error) {
        log('warn', 'device_qr_render_failed', { message: String(error?.message || error).slice(0, 120) });
      }
    } else {
      log('warn', 'device_qr_generation_failed');
    }
    content.append($('<div style="font-size:.82em;line-height:1.25;overflow-wrap:anywhere;margin:.2em 0 .45em"></div>').text(url));
    content.append($('<div style="font-size:.8em;opacity:.75;margin-bottom:.15em"></div>').text('Code'));
    content.append($('<div style="font-size:1.5em;font-weight:bold;letter-spacing:.14em;line-height:1.25;padding:.2em .35em;background:rgba(128,128,128,.18);border-radius:.35em;user-select:text"></div>').text(device.user_code));
    content.append($('<div style="font-size:.82em;opacity:.7;line-height:1.3;margin-top:.45em"></div>').text(t('authWaiting')));
    activeModalSession = session;
    activeModalController = captureActiveController();
    activeModalContent = content;
    authModalOpen = true;
    Lampa.Modal.open({
      title: t(connectLabelKey()),
      html: content,
      size: 'medium',
      mask: true,
      buttons: [
        { name: t('copyCode'), onSelect: () => copyValue(String(device.user_code)) },
        { name: t('copyUrl'), onSelect: () => copyValue(url) },
        { name: t('open'), onSelect: () => {
          try { root.open(url, '_blank'); } catch { notify(t('copyFailed')); }
        } },
        { name: t('cancel'), onSelect: () => cancelAuthorization(session) }
      ],
      onBack: () => cancelAuthorization(session)
    });
    return true;
  }

  async function connect() {
    const runtime = getRuntime();
    if (!runtime || authSession) return;
    const session = { cancelled: false, finished: false };
    authSession = session;
    notify(t('connecting'));
    try {
      const device = await runtime.requestDeviceCode();
      if (!device?.device_code || !device?.user_code) throw new Error('Simkl did not return a valid device code');
      if (authSession !== session || session.cancelled) return;
      showDeviceCode(device, session);
      await runtime.pollDeviceAuthorization(device, {
        isCancelled: () => session.cancelled || authSession !== session,
        onPending: ({ slowDown }) => {
          if (slowDown && authSession === session && activeModalContent) {
            activeModalContent.find('div').last().text(t('authWaiting'));
          }
        }
      });
      if (session.cancelled || authSession !== session) return;
      session.finished = true;
      authSession = null;
      closeAuthModal(session);
      try { await runtime.refreshAccountStatus(); }
      catch (accountError) {
        notify(t('accountRefreshFailed') + String(accountError?.message || accountError).slice(0, 180));
      }
      updateAccount();
      notify(t('connected'));
      await runtime.retryWatchlistSync();
    } catch (error) {
      if (session.cancelled || authSession !== session) return;
      authSession = null;
      closeAuthModal(session);
      if (error?.code === 'AUTH_CANCELLED') return;
      if (error?.code === 'EXPIRED_TOKEN') notify(t('expired'));
      else if (error?.apiCode === 'access_denied') notify(t('denied'));
      else notify(t('connectFailed') + String(error?.message || error).slice(0, 180));
      log('warn', 'connect_failed', {
        status: Number(error?.status) || 0,
        code: String(error?.apiCode || error?.code || ''),
        message: String(error?.message || 'unknown').slice(0, 180)
      });
    }
  }

  async function refreshAccount() {
    try {
      const runtime = getRuntime();
      if (!runtime.getState()?.connected) {
        notify(t('notConnected'));
        return;
      }
      const status = await runtime.refreshAccountStatus();
      if (!status) {
        notify(t('notConnected'));
        return;
      }
      notify(t('accountRefreshSuccess'));
    } catch (error) {
      notify(t('accountRefreshFailed') + String(error?.message || error).slice(0, 180));
    } finally {
      updateAccount();
    }
  }

  function setAccountStatusState(state = {}) {
    accountStatusLoading = state.loading === true;
    accountStatusError = state.error === true;
    updateAccount();
  }

  async function manualSync() {
    try {
      const result = await getRuntime().retryWatchlistSync();
      if (result.state === 'complete') {
        notify(t('syncComplete') + ' ' + t('imported') + result.imported + '.');
      } else notify(t('syncFailed') + String(result.message || result.state));
    } catch (error) {
      notify(t('syncFailed') + String(error?.message || error).slice(0, 180));
    }
  }

  function resolveConflicts(result, decisions = {}) {
    if (!result || result.state !== 'incomplete') return Promise.resolve(result);
    if (result.conflicts?.length) {
      const conflict = result.conflicts[0];
      const title = conflict.title || conflict.card?.title || conflict.card?.name || t('syncConflict');
      return new Promise((resolve) => {
        Lampa.Select.show({
          title: t('syncConflict') + '\n' + title,
          items: [
            { title: t('useLampa'), onSelect: async () => {
              decisions[conflict.key] = 'lampa';
              const next = await getRuntime().runInitialWatchLaterSync({ decisions });
              resolve(resolveConflicts(next, decisions));
            } },
            { title: t('useSimkl'), onSelect: async () => {
              decisions[conflict.key] = 'simkl';
              const next = await getRuntime().runInitialWatchLaterSync({ decisions });
              resolve(resolveConflicts(next, decisions));
            } }
          ]
        });
      });
    }
    return Promise.resolve(result);
  }

  async function initialSync() {
    try {
      let result = await getRuntime().runInitialWatchLaterSync();
      result = await resolveConflicts(result);
      if (result?.state === 'complete') notify(t('syncComplete') + ' ' + t('uploaded') + result.uploaded + '.');
      else {
        const count = result?.conflicts?.length || result?.unresolved?.length || result?.failures?.length || 0;
        notify(t('unresolved') + ' ' + t('conflicts') + count);
      }
    } catch (error) {
      notify(t('syncFailed') + String(error?.message || error).slice(0, 180));
    }
  }

  function addParam(name, type, title, description, onChange = null, extra = {}) {
    const { component = COMPONENT, ...paramExtra } = extra;
    Lampa.SettingsApi.addParam({
      component,
      param: { name, type, ...paramExtra },
      field: { name: title, description: description || '' },
      ...(onChange ? { onChange } : {})
    });
  }

  function openSettings(component) {
    try {
      Lampa.Settings?.create?.(component, {
        onBack: () => Lampa.Settings?.create?.(COMPONENT)
      });
    } catch (error) {
      log('warn', 'navigation_failed', { component, message: String(error?.message || error).slice(0, 180) });
    }
  }

  function addNavigationParam(name, title, component) {
    addParam(name, 'button', title, '', () => openSettings(component));
  }

  function start() {
    if (started) return true;
    const settings = Lampa?.SettingsApi;
    if (!settings || typeof settings.addComponent !== 'function' || typeof settings.addParam !== 'function') {
      log('warn', 'unavailable', { reason: 'Lampa SettingsApi.addComponent/addParam unavailable' });
      try { Lampa?.Noty?.show?.('Lampa Sync: Settings API is unavailable in this Lampa build.'); } catch {}
      return false;
    }
    started = true;
    try {
      for (const component of [COMPONENT, ACCOUNT_COMPONENT, PLAYBACK_COMPONENT, WATCHLIST_COMPONENT]) {
        settings.removeComponent?.(component);
      }
      settings.addComponent({
        component: COMPONENT,
        name: settingsComponentName(getRuntime()?.version, t('component')),
        icon: SETTINGS_COMPONENT_ICON
      });

      // Lampa's native subpage pattern: templates are hidden from the main
      // settings list and opened from button parameters via Settings.create.
      for (const component of [ACCOUNT_COMPONENT, PLAYBACK_COMPONENT, WATCHLIST_COMPONENT]) {
        Lampa.Template?.add?.('settings_' + component, '<div></div>');
      }
      addNavigationParam('lampa_sync_open_account', t('openAccount'), ACCOUNT_COMPONENT);
      addNavigationParam('lampa_sync_open_playback', t('openPlayback'), PLAYBACK_COMPONENT);
      addNavigationParam('lampa_sync_open_watchlist', t('openWatchlist'), WATCHLIST_COMPONENT);

      settings.addParam({
        component: ACCOUNT_COMPONENT,
        param: { name: 'lampa_sync_client_id', type: 'button' },
        field: { name: t('clientId'), description: t('clientIdDesc') },
        onRender: renderClientId,
        onChange: editClientId
      });
      settings.addParam({
        component: ACCOUNT_COMPONENT,
        param: { name: 'lampa_sync_connect', type: 'button' },
        field: { name: t(connectLabelKey()), description: t('connectDesc') },
        onRender: renderConnect,
        onChange: connect
      });
      settings.addParam({
        component: ACCOUNT_COMPONENT,
        param: { name: 'lampa_sync_account_status', type: 'static', default: false },
        field: { name: t('account'), description: ' ' },
        onRender: renderAccount
      });
      settings.addParam({
        component: ACCOUNT_COMPONENT,
        param: { name: 'lampa_sync_api_quota', type: 'static', default: false },
        field: { name: t('apiQuota'), description: ' ' },
        onRender: renderRateLimit
      });
      addParam('lampa_sync_refresh_account', 'button', t('refreshAccount'), '', refreshAccount, { component: ACCOUNT_COMPONENT });
      addParam(KEYS.remember, 'trigger', t('remember'), t('rememberDesc'), (value) => {
        const enabled = value === true || value === 'true';
        getRuntime().setRememberAuthorization(enabled);
      }, { default: false, component: ACCOUNT_COMPONENT });
      addParam('lampa_sync_disconnect', 'button', t('disconnect'), '', () => {
        getRuntime().disconnect();
        setAccountStatusState({ loading: false, error: false });
        updateAccount();
        notify(t('disconnected'));
      }, { component: ACCOUNT_COMPONENT });
      addParam(KEYS.scrobble, 'trigger', t('scrobble'), t('scrobbleDesc'), (value) => {
        const enabled = value === true || value === 'true';
        if (enabled && !getRuntime().getState().connected) {
          storage.set(KEYS.scrobble, false);
          notify(t('connect'));
          return;
        }
        storage.set(KEYS.scrobble, enabled);
      }, { default: false, component: PLAYBACK_COMPONENT });
      addParam(KEYS.autoWatching, 'trigger', t('autoWatching'), t('autoWatchingDesc'), (value) => {
        storage.set(KEYS.autoWatching, value === true || value === 'true');
      }, { default: true, component: PLAYBACK_COMPONENT });
      addParam(KEYS.threshold, 'select', t('threshold'), t('thresholdDesc'), null, {
        values: { 50: '50%', 60: '60%', 70: '70%', 80: '80%', 85: '85%', 90: '90%', 95: '95%', 100: '100%' },
        default: 80,
        component: PLAYBACK_COMPONENT
      });
      addParam('lampa_sync_watchlist_now', 'button', t('syncNow'), '', manualSync, { component: WATCHLIST_COMPONENT });
      addParam('lampa_sync_initial_watchlater', 'button', t('initialSync'), t('initialSyncDesc'), initialSync, { component: WATCHLIST_COMPONENT });
      if (typeof root?.setInterval === 'function') {
        rateLimitTimer = root.setInterval(updateRateLimit, 60_000);
      }
    } catch (error) {
      started = false;
      log('error', 'registration_failed', { message: String(error?.message || error).slice(0, 180) });
      throw error;
    }
  }

  function stop() {
    if (!started) return;
    if (authModalOpen) cancelAuthorization();
    try { Lampa.SettingsApi.removeComponent?.(COMPONENT); } catch {}
    accountItem = null;
    connectItem = null;
    rateLimitItem = null;
    if (rateLimitTimer !== null && typeof root?.clearInterval === 'function') {
      root.clearInterval(rateLimitTimer);
    }
    rateLimitTimer = null;
    started = false;
  }

  return Object.freeze({ id: 'settings-ui', start, stop, updateAccount, updateRateLimit, setAccountStatusState, available: true });
}