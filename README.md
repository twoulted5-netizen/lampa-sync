# Lampa Sync

An experimental Lampa plugin integrating Simkl AUTH V2, playback scrobbling and synchronization between Simkl and Lampa.

**Release status:** the stable/production channel is retired. Only the test channel is currently published. The former `Lampa-Sync.js` install URL is intentionally unavailable.

## Scope

- One active provider: Simkl.
- One published test bundle.
- Simkl AUTH V2 Device Authorization and optional remembered refresh-token persistence.
- Account subscription and daily AUTH V2 quota display, read from existing response headers without a separate quota request.
- Playback scrobbling with a configurable completion threshold of 50–100% (default 80%).
- Optional automatic addition of newly played shows to Simkl Watching.
- Simkl status actions on Lampa detail cards.
- Simkl Plan to Watch ↔ Lampa Watch Later synchronization.
- Manual Later removal with explicit Simkl status/deletion choices.
- One-time migration of the current user's authorization, settings, cache, links and checkpoints into `lampa_sync_*` keys.

There is no client-side multi-provider mode. Trakt and server-side broker functionality are not in the current scope. History and rating synchronization are not implemented.

## Installation

**Current test channel (persistent URL):**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync-test.js

The channel is built from `refactor/settings-provider-boundaries`. Successful builds from that branch are published to this fixed URL. Eligible `feature/*` pull requests also produce test artifacts for verification.

The former stable URL is retired and must not be used:

`https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js`

Only one Lampa Sync copy should be enabled at a time. Existing settings and account data remain in Lampa Storage; switching code versions does not require a storage migration.

## Development

Work tracking: [GitHub Issues](https://github.com/twoulted5-netizen/lampa-sync/issues) is the single project backlog. See [WORKFLOW.md](./WORKFLOW.md) for issue lifecycle, session handoff and acceptance rules. Notion stores durable decisions, not a duplicate task list.

Requirements: Node.js 22+ and npm.

    npm ci
    npm run check

`npm run check` runs unit/contract/regression tests, import-boundary checks, builds `dist/Lampa-Sync.js`, checks bundle syntax and verifies `package.json` as the single version source for Runtime, Simkl app-version and plugin metadata.

`npm run release:alpha` prepares the next test version: from a stable base it increments the patch and starts at `-alpha.1`; from an alpha version it increments the alpha number. Commit both `package.json` and `package-lock.json`.

History extraction is retained only as a developer utility under `tools/history-extractor.dev.js`. It is not included in the installable bundle or Pages publication.

## Breaking-change policy

This is a single-user project. There are no compatibility shims, aliases, legacy plugin IDs or old install URL aliases. Existing user state is preserved through the storage migration; old plugin code and install URLs are not preserved.

See [ARCHITECTURE.md](./ARCHITECTURE.md) and [docs/legacy-identifier-map.md](./docs/legacy-identifier-map.md) for implementation and migration details.

## Versioning and releases

`package.json` is the single source of truth for the plugin version. The published test channel uses SemVer prereleases such as `0.1.6-alpha.16`. The stable/production publication channel is retired; the Pages workflow publishes only `Lampa-Sync-test.js`. The former `Lampa-Sync.js` path is verified to return HTTP 404 after each deployment.
