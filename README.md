# Lampa Sync

A single Lampa plugin integrating Simkl AUTH V2, playback scrobbling and bidirectional Watchlist synchronization with Lampa Watch Later.

**Release channels:** the production install address serves the current production build; the test install address always serves the latest build from `refactor/settings-provider-boundaries`.

## Scope

- One active provider: Simkl.
- One production bundle and one separately named test bundle.
- AUTH V2 Device Authorization, optional remembered refresh token, account-tier and daily API-quota display. The quota is read from existing AUTH V2 response headers; no polling request is made.
- Playback scrobbling with a configurable 50–100% completion threshold (default 80%).
- Optional automatic addition of newly played shows to Simkl Watching, independent of playback-progress scrobbling.
- Simkl status button on Lampa detail cards, all supported statuses for the resolved collection.
- Simkl Plan to Watch → Lampa Watch Later and Lampa Watch Later → Simkl Plan to Watch.
- Manual removal from Lampa Later offers a supported replacement Simkl status or a separately confirmed full library deletion; no local suppression exceptions.
- One-time migration of the current user's authorization, settings, cache, links and checkpoints into lampa_sync_* keys.

There is no client-side multi-provider mode. Trakt and server-side broker functionality are not part of this release. History/rating sync are not implemented.

## Installation

**Production:**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js

**Test channel (persistent URL):**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync-test.js

Both channels intentionally use the same local settings and storage keys. Do not enable both copies simultaneously: disable one before enabling the other. This lets the user switch channels in Lampa without changing plugin URLs or migrating settings.

The test channel is built from `refactor/settings-provider-boundaries`; pushing that branch automatically publishes the fixed test URL. It is versioned as `<next-release>-alpha.<number>` (for example, production `0.1.3` is tested as `0.1.4-alpha.1`). After real-Lampa verification, production uses `0.1.4`. The next test iteration increments only the alpha number (`0.1.4-alpha.2`).

## Development

Work tracking: [GitHub Issues](https://github.com/twoulted5-netizen/lampa-sync/issues) is the single project backlog. See [WORKFLOW.md](./WORKFLOW.md) for issue lifecycle, session handoff and acceptance rules. Notion stores durable decisions, not a duplicate task list.

Requirements: Node.js 22+ and npm.

    npm ci
    npm run check

`npm run check` runs the unit/contract/regression suite, import-boundary checks, builds `dist/Lampa-Sync.js`, checks bundle syntax and verifies package.json as the single source for Runtime, Simkl app-version and plugin metadata.

`npm run release:alpha` prepares the next test version: from a stable version it increments the patch and starts at `-alpha.1` (`0.1.3` -> `0.1.4-alpha.1`); from an alpha version it increments the alpha number. Commit both `package.json` and `package-lock.json`.

History extraction is retained only as a developer utility under tools/history-extractor.dev.js. It is not included in either installable bundle or Pages publication.

## Breaking-change policy

This is currently a single-user project. There are no compatibility shims, aliases, old plugin IDs or dual-publish window. Existing user state is preserved through one-time storage migration; old plugin code and install URLs are not preserved.

See ARCHITECTURE.md and docs/legacy-identifier-map.md for implementation and migration details.

## Versioning and releases

`package.json` is the single source of truth for the plugin version. Test builds use SemVer prereleases such as `0.1.4-alpha.1`; production builds use the corresponding release version such as `0.1.4`. Runtime display, Simkl app-version, and the generated plugin header all read this value. PR CI rejects deployable changes unless the version is greater than the base branch. The Pages workflow builds and verifies both channels independently, then publishes both fixed URLs in the same deployment. Do not edit version strings in source files or workflows.
