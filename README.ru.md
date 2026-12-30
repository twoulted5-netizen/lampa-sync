# Lampa Sync

Экспериментальный плагин Lampa: интеграция с Simkl AUTH V2, scrobbling воспроизведения и синхронизация Simkl с Lampa.

**Каналы релизов:** production использует стабильные версии `X.Y.Z`; test и debug — версии `X.Y.Z-alpha.N`. Каждый канал собирается независимо, а единый Pages-деплой публикует наибольшую успешную SemVer-версию каждого канала.

## Состав

- Один активный провайдер — Simkl.
- Отдельные стабильная production-, тестовая и debug-сборки.
- Simkl AUTH V2 Device Authorization и необязательное сохранение refresh token.
- Отображение подписки и дневной AUTH V2 квоты по заголовкам уже выполняемых запросов; отдельного запроса квоты нет.
- Scrobbling с настраиваемым порогом завершения 50–100% (по умолчанию 80%).
- Необязательное автоматическое добавление новых сериалов в Simkl Watching.
- Действия управления статусом Simkl на детальных карточках Lampa.
- Синхронизация Simkl Plan to Watch ↔ Lampa Watch Later.
- При ручном удалении из Later — явный выбор статуса Simkl или подтверждение удаления из библиотеки.
- Одноразовый перенос авторизации, настроек, кэша, связей и checkpoint в ключи хранилища `lampa_sync_*`.

Несколько активных провайдеров не поддерживаются. Trakt и серверный broker не входят в текущий scope. Синхронизация истории и рейтингов не реализована.

## Установка

**Production (стабильный канал):**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js

**Test (alpha):**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync-test.js

**Debug (alpha с диагностикой):**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync-debug.js

Production собирается только из `main`. Test и Debug собираются после push в `refactor/settings-provider-boundaries` и ветки `feature/*`. Pull request запускает только проверки исходников и ничего не публикует. Независимые workflow создают неизменяемые артефакты; единый Pages-деплой выбирает наибольшую успешную SemVer-версию каждого канала, проверяет provenance, метаданные и синтаксис, затем публикует все три URL.

Одновременно должна быть включена только одна копия Lampa Sync. Существующие настройки и данные аккаунта остаются в Lampa Storage; переключение версии кода не требует миграции хранилища.

## Разработка

[GitHub Issues](https://github.com/twoulted5-netizen/lampa-sync/issues) — единый backlog проекта. Процесс работы и handoff между сессиями описаны в [WORKFLOW.md](./WORKFLOW.md). Notion используется для долговременных решений, а не для дублирования списка задач.

Требования: Node.js 22+ и npm.

    npm ci
    npm run check

`npm run check` запускает unit/contract/regression тесты, проверку границ модулей, собирает `dist/Lampa-Sync.js`, проверяет синтаксис bundle и сверяет, что `package.json` — единый источник версии Runtime, Simkl app-version и метаданных плагина.

`npm run release:alpha` подготавливает следующую тестовую версию: от стабильной базовой версии увеличивает patch и начинает с `-alpha.1`; от alpha-версии увеличивает номер alpha. Закоммить оба файла: `package.json` и `package-lock.json`.

Экспорт истории сохранён только как инструмент разработчика: `tools/history-extractor.dev.js`. Он не входит в устанавливаемую сборку и не публикуется через Pages.

## Breaking changes

Проект рассчитан на одного пользователя. Совместимость со старыми плагинами, их ID, aliases и старыми install URL не сохраняется. Данные текущего пользователя переносятся предусмотренной миграцией хранилища; старый код и старые адреса не поддерживаются.

Подробности: [ARCHITECTURE.md](./ARCHITECTURE.md) и [docs/legacy-identifier-map.md](./docs/legacy-identifier-map.md).

## Версионирование и релизы

`package.json` — единственный источник версии плагина. Production требует стабильную SemVer `X.Y.Z`; Test и Debug используют prerelease, например `0.1.6-alpha.19`. Production и test собираются независимо. Единый Pages workflow публикует наибольшую успешную SemVer-версию каждого канала вместе, поэтому ожидающий деплой не может потерять обновление другого канала.
