const ACCOUNT_TEXT = {
  en: {
    notConnected: 'Connect Simkl to check the account plan.',
    unknown: 'The Simkl account plan has not been checked yet.',
    checking: 'Checking the Simkl account plan…',
    checkingLast: 'Checking… Last known plan: {plan} · checked: {date}',
    value: 'Plan: {plan} · checked: {date}',
    stale: 'Could not refresh. Last known plan: {plan} · checked: {date}',
    unavailable: 'Could not retrieve the Simkl account status.'
  },
  ru: {
    notConnected: 'Подключите Simkl, чтобы проверить тариф аккаунта.',
    unknown: 'Тариф аккаунта Simkl ещё не проверен.',
    checking: 'Проверяю тариф аккаунта Simkl…',
    checkingLast: 'Проверяю… Последнее значение: {plan} · проверено: {date}',
    value: 'Тариф: {plan} · проверено: {date}',
    stale: 'Не удалось обновить. Последнее значение: {plan} · проверено: {date}',
    unavailable: 'Не удалось получить статус аккаунта Simkl.'
  }
};

export const SETTINGS_COMPONENT_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' +
    '<path d="M7.2 7.1A7 7 0 0 1 19 8.5l1.1 1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M20.1 5.8v3.9h-3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M16.8 16.9A7 7 0 0 1 5 15.5l-1.1-1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M3.9 18.2v-3.9h3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M8.7 11h6.6M8.7 13.5h4.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
  '</svg>';

export function settingsComponentName(version, baseName = 'Lampa Sync') {
  const current = String(version || '').trim();
  return current ? `${baseName} · ${current}` : baseName;
}

export function accountStatusDescription({
  accountStatus = null,
  connected = false,
  loading = false,
  error = false,
  language = 'en',
  formatDate = (value) => String(value || '')
} = {}) {
  const text = ACCOUNT_TEXT[language === 'ru' ? 'ru' : 'en'];
  if (!connected) return text.notConnected;

  const plan = String(accountStatus?.plan || '').toUpperCase();
  const dateValue = String(accountStatus?.checked_at || '');
  const date = dateValue ? String(formatDate(dateValue) || dateValue) : '';
  const validPlan = ['FREE', 'PRO', 'VIP'].includes(plan);
  const lastKnown = validPlan && date ? { plan, date } : null;

  if (loading) {
    return lastKnown
      ? text.checkingLast.replace('{plan}', lastKnown.plan).replace('{date}', lastKnown.date)
      : text.checking;
  }
  if (error) {
    return lastKnown
      ? text.stale.replace('{plan}', lastKnown.plan).replace('{date}', lastKnown.date)
      : text.unavailable;
  }
  if (!lastKnown) return text.unknown;
  return text.value.replace('{plan}', lastKnown.plan).replace('{date}', lastKnown.date);
}

const RATE_LIMIT_TEXT = {
  en: {
    notConnected: 'Connect Simkl to read the API quota.',
    waiting: 'Waiting for Simkl rate-limit headers. They may be absent on the first request after authorization or on cached responses.',
    value: 'Daily AUTH V2 quota (429 user_limit_exceeded): {used} / {limit} used · {remaining} left · updated {time} · API usage totals are separate · resets in {reset} (New York)'
  },
  ru: {
    notConnected: 'Подключите Simkl, чтобы получить данные о квоте API.',
    waiting: 'Ожидаю заголовки лимита Simkl. Их может не быть в первом запросе после авторизации и в ответах из кэша.',
    value: 'Дневная квота AUTH V2 (429 user_limit_exceeded): {used} / {limit} использовано · осталось {remaining} · обновлено {time} · общая статистика API usage — отдельный счётчик · сброс через {reset} (Нью-Йорк)'
  }
};

export function rateLimitDescription({
  rateLimitStatus = null,
  connected = false,
  now = Date.now(),
  language = 'en',
  formatTime = (value) => new Date(value).toLocaleTimeString()
} = {}) {
  const text = RATE_LIMIT_TEXT[language === 'ru' ? 'ru' : 'en'];
  if (!connected) return text.notConnected;

  const limit = Number(rateLimitStatus?.limit);
  const remaining = Number(rateLimitStatus?.remaining);
  const observedAt = Number(rateLimitStatus?.observedAt);
  const resetAt = Number(rateLimitStatus?.resetAt);
  if (!Number.isSafeInteger(limit) || limit <= 0 ||
      !Number.isSafeInteger(remaining) || remaining < 0 || remaining > limit ||
      !Number.isFinite(observedAt) || !Number.isFinite(resetAt) || resetAt <= now) {
    return text.waiting;
  }

  const totalMinutes = Math.max(1, Math.ceil((resetAt - now) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  let reset;
  if (language === 'ru') {
    reset = hours > 0 ? `${hours} ч ${minutes} мин` : `${minutes} мин`;
  } else {
    reset = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  }

  const locale = language === 'ru' ? 'ru-RU' : 'en-US';
  const used = limit - remaining;
  const formattedLimit = new Intl.NumberFormat(locale).format(limit);
  const formattedUsed = new Intl.NumberFormat(locale).format(used);
  const formattedRemaining = new Intl.NumberFormat(locale).format(remaining);
  const updatedAt = String(formatTime(observedAt) || '');
  return text.value
    .replace('{used}', formattedUsed)
    .replace('{limit}', formattedLimit)
    .replace('{remaining}', formattedRemaining)
    .replace('{time}', updatedAt)
    .replace('{reset}', reset);
}
