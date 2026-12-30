# Lampa Sync

An experimental Lampa plugin integrating Simkl AUTH V2, playback scrobbling and synchronization between Simkl and Lampa.

**Release channels:** production uses stable `X.Y.Z` versions; test and debug use `X.Y.Z-alpha.N` versions. Each channel is built independently, and one Pages deployment assembles the highest successful SemVer version from each build workflow.

## Scope

- One active provider: Simkl.
- Separate stable production, test and debug bundles.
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

**Production (stable):**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js

**Test (alpha):**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync-test.js

**Debug (alpha with diagnostics):**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync-debug.js

Production is built only from `main`. Test and Debug are built from pushes to `refactor/settings-provider-boundaries` and `feature/*` branches. Pull requests run source checks only and never publish. Separate build workflows create immutable artifacts; the Pages deployment selects the highest successful SemVer version for each channel, verifies provenance, metadata and syntax, then assembles all three URLs.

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

`package.json` is the single source of truth for the plugin version. Production builds require stable SemVer `X.Y.Z`; Test and Debug builds require prereleases such as `0.1.6-alpha.19`. Production and test builds run independently. A single Pages deployment workflow publishes the highest successful SemVer version from each channel together; a queued deployment therefore cannot discard an update to the other channel.
