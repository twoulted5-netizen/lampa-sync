# Lampa Sync

An experimental Lampa plugin integrating Simkl AUTH V2, playback scrobbling and synchronization between Simkl and Lampa.

**Release channels:** production uses stable `X.Y.Z` versions and its own GitHub Pages deployment. Test and Debug use `X.Y.Z-alpha.N` versions and publish to a separate Pages repository. The channels have independent builds and publication.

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

**Test and Debug (alpha):**

Their install URLs are taken from the separate test publication repository's Settings → Pages URL (`TEST_PAGES_URL` in the source repository Actions variables), followed by `/Lampa-Sync-test.js` or `/Lampa-Sync-debug.js`. These URLs are not active until that repository is created and Pages is enabled.

Production is built and deployed only from `main`. Test and Debug are built and published only from the dedicated `test` branch. Feature branches do not publish; feature work enters `test` through a PR, and promotion from `test` to `main` is a separate PR. PR CI checks both target branches but never deploys. Each channel builds and publishes independently from the exact triggering commit; no historical artifact selection or shared Pages deployment is involved.

### One-time test publication setup

1. Create a separate GitHub repository for test bundles and initialize its default branch (for example, with a README).
2. In that repository, open **Settings → Pages** and enable deployment from the default branch's root directory.
3. In the source repository (`twoulted5-netizen/lampa-sync`), add Actions variable `TEST_PAGES_REPOSITORY` with the publication repository's `owner/repo` name.
4. Add Actions variable `TEST_PAGES_URL` with the exact HTTPS URL shown in the publication repository's **Settings → Pages**.
5. Add Actions secret `TEST_PAGES_DEPLOY_TOKEN` containing a token with Contents read/write access to the publication repository.

The test workflow updates only `Lampa-Sync-test.js`, `Lampa-Sync-debug.js` and `.nojekyll` in that repository. It does not create the repository or configure its Pages settings.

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

`package.json` is the single source of truth for the plugin version. Production builds from `main` require stable SemVer `X.Y.Z`; Test and Debug builds from `test` require prereleases `X.Y.Z-alpha.N`. Each workflow builds and publishes only its own channel. A failed or queued deployment in one channel cannot replace or block the other channel. For promotion to production, the PR from `test` to `main` must set the next stable version.

[executed on device: dc-agent (ff6ac423-51c1-499b-a894-ed3975a784c4)]