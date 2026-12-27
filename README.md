# Lampa Sync

A single Lampa plugin integrating Simkl AUTH V2, playback scrobbling and bidirectional synchronization between Simkl Plan to Watch and Lampa Watch Later.

## Scope

- One active provider: Simkl.
- Production and persistent test install channels.
- Simkl AUTH V2 Device Authorization and optional local refresh-token persistence.
- Account subscription and daily API quota display. Quota is read from headers on existing API responses; the plugin does not poll a separate quota endpoint.
- Playback scrobbling with a configurable completion threshold of 50–100% (default 80%).
- Optional automatic addition of newly played shows to Simkl Watching, independent of progress scrobbling.
- Simkl status actions on Lampa detail cards, with statuses restricted to the resolved Simkl collection.
- Bidirectional synchronization: Simkl Plan to Watch ↔ Lampa Watch Later.
- Manual removal from Lampa Later offers a supported replacement Simkl status or a separately confirmed full library deletion.
- One-time migration of the current user's authorization, settings, cache, links and checkpoints into `lampa_sync_*` storage keys.

There is no client-side multi-provider mode. Trakt and server-side broker functionality are not part of the current scope. History and rating synchronization are not implemented.

## Installation

**Production**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js

**Test channel (persistent URL)**

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync-test.js

Production is built from `main`. The test URL is updated by the verified test-channel workflow: the dedicated test branch is `refactor/settings-provider-boundaries`; eligible `feature/*` pull requests also produce test artifacts for verification.

Both channels intentionally use the same local settings and storage keys. Do not enable both copies simultaneously: disable one before enabling the other. This lets you switch channels in Lampa without changing plugin URLs or migrating settings.

The version of the installed build is shown in the Lampa Sync settings page. The test channel uses SemVer prereleases in the form `<release>-alpha.<number>`.

## Development

Work tracking: [GitHub Issues](https://github.com/twoulted5-netizen/lampa-sync/issues) is the single project backlog. See [WORKFLOW.md](./WORKFLOW.md) for issue lifecycle, session handoff and acceptance rules. Notion stores durable decisions, not a duplicate task list.

Requirements: Node.js 22+ and npm.

    npm ci
    npm run check

`npm run check` runs the unit/contract/regression suite, import-boundary checks, builds `dist/Lampa-Sync.js`, checks bundle syntax and verifies `package.json` as the single source for Runtime, Simkl app-version and plugin metadata.

`npm run release:alpha` prepares the next test version. From a stable version it increments the patch and starts at `-alpha.1`; from an alpha version it increments the alpha number. Commit both `package.json` and `package-lock.json`.

History extraction is retained only as a developer utility under `tools/history-extractor.dev.js`. It is not included in either installable bundle or Pages publication.

## Breaking-change policy

This is currently a single-user project. There are no compatibility shims, aliases, legacy plugin IDs or dual-publish window. Existing user state is preserved through one-time storage migration; old plugin code and install URLs are not preserved.

See [ARCHITECTURE.md](./ARCHITECTURE.md) and [docs/legacy-identifier-map.md](./docs/legacy-identifier-map.md) for implementation and migration details.

## Versioning and releases

`package.json` is the single source of truth for the plugin version. Runtime display, Simkl app-version and the generated plugin header all read this value. PR CI rejects deployable changes unless the version is greater than the base branch. The Pages workflow builds and verifies both permanent URLs independently, then publishes them in the same deployment. Do not edit version strings in source files or workflows.
