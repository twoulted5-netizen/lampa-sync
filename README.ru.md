# Lampa Sync

Экспериментальный плагин Lampa: интеграция с Simkl AUTH V2, scrobbling воспроизведения и синхронизация Simkl с Lampa.

**Каналы релизов:** production использует стабильные версии `X.Y.Z` и собственный GitHub Pages deployment. Test и Debug используют `X.Y.Z-alpha.N` и публикуются в отдельный Pages-репозиторий. Сборка и публикация каналов независимы.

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

**Test и Debug (alpha):**

Адреса берутся из Settings → Pages отдельного репозитория `twoulted5-netizen/lampa-sync-test` (`TEST_PAGES_URL` в Actions variables исходного репозитория), с путями `/Lampa-Sync-test.js` и `/Lampa-Sync-debug.js`. Репозиторий уже инициализирован; URL заработают после включения Pages и настройки variables/secret в исходном репозитории.

Production собирается и публикуется только из `main`. Test и Debug собираются и публикуются только из отдельной ветки `test`. Feature-ветки ничего не публикуют: изменения попадают в `test` через PR, а продвижение из `test` в `main` выполняется отдельным PR. PR CI проверяет обе целевые ветки, но никогда не запускает публикацию. Каждый канал собирается и публикуется независимо из точного commit, который запустил сборку; исторического выбора артефактов и общего Pages deployment больше нет.

### Одноразовая настройка test-публикации

1. Использовать уже созданный и инициализированный репозиторий `twoulted5-netizen/lampa-sync-test`.
2. В нём открыть **Settings → Pages** и включить публикацию из корня ветки `main`.
3. В исходном репозитории (`twoulted5-netizen/lampa-sync`) установить Actions variable `TEST_PAGES_REPOSITORY=twoulted5-netizen/lampa-sync-test`.
4. Установить Actions variable `TEST_PAGES_URL` с точным HTTPS URL из **Settings → Pages** тестового репозитория.
5. Добавить Actions secret `TEST_PAGES_DEPLOY_TOKEN` с правами Contents read/write только для тестового репозитория.

Workflow обновляет в нём только `Lampa-Sync-test.js`, `Lampa-Sync-debug.js` и `.nojekyll`. Создание репозитория и настройку Pages workflow не выполняет.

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

`package.json` — единственный источник версии плагина. Production из `main` требует стабильную SemVer `X.Y.Z`; Test и Debug из `test` используют prerelease `X.Y.Z-alpha.N`. Каждый workflow собирает и публикует только свой канал. Сбой или очередь публикации одного канала не может заменить или заблокировать другой. Для продвижения в production PR из `test` в `main` должен установить следующую стабильную версию.
