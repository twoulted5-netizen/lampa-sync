# Lampa Sync

**Implementation status:** private single-user alpha. Runtime, Simkl AUTH V2, Scrobbling and Watchlist modules are implemented. Automated contract/regression tests pass. The alpha is published to GitHub Pages. Real-device validation in the user's Lampa client is still in progress.

## Product decisions

- One plugin: Lampa-Sync.js.
- One active provider. Simkl is the only implemented provider.
- Simkl is the provider/source of truth for provider library state; Lampa owns its local card data and Favorites.
- One shared Runtime and one request governor for every Simkl operation.
- No permanent backward compatibility, old install URL, old plugin name, legacy globals, or dual-publish window.
- Preserve the current user's useful data with one one-time migration. This is data preservation, not old-code compatibility.
- Multi-provider and multi-user support are out of scope. A future version requiring both needs a separate server-side broker architecture; do not add client-side provider fan-out now.

## Runtime boundaries

src/runtime owns lifecycle, dependency composition, storage migration and logging. It must not contain feature rules.

src/lampa contains adapters for:
- Favorites (wath / Watch Later), including the native Lampa argument/event shapes.
- Playback events, normalized once for all consumers.
- Card context, keeping catalog/category separate from movie/TV format and surviving card clones.
- TMDB lookup when a Simkl Plan-to-Watch item must become a Lampa card.

src/providers/simkl owns Simkl AUTH V2, endpoint/response semantics, capability declarations, library snapshots and account binding. No V1 OAuth path exists.

src/infrastructure owns HTTP transport, the shared request governor, and the Simkl AUTH V2 quota-header parser.

src/features contains Scrobbling and Watchlist domain services. src/ui is a separate RU/EN presentation layer. src/sync owns module lifecycle and provider identity resolution.

Import-layer boundaries are checked by `scripts/check-import-boundaries.mjs` and are part of `npm run check`. The allowed direction is:

```text
runtime -> sync, features, providers, lampa, ui, infrastructure, shared
features -> sync, providers, lampa, shared
sync -> providers, shared
providers -> providers, infrastructure, shared
lampa -> lampa, shared
ui -> ui, shared
infrastructure -> infrastructure, shared
shared -> shared
```

Same-layer imports are allowed. `src/version.js` is the only shared module. There are no cross-layer exceptions; dependency injection is used where a lower layer needs runtime-owned services. The checker parses local static ES imports, reports forbidden edges and unresolved imports, and rejects every cycle in the actual source graph.

## Identity rules

The following are different dimensions and must never be collapsed:
- Lampa catalog: Anime, Movies, Shows.
- Technical format: movie, TV/show, episode.
- Namespaced external IDs: TMDB, IMDb, TVDB, MAL, AniDB, AniList, Kitsu, etc.
- Simkl collection: movies, shows, anime.
- Canonical Simkl ID.

A Lampa Movie card may belong to the Anime catalog. Determine the provider collection from preserved catalog context or an unambiguous persisted link, never from media_type alone.

Identity precedence:
1. Account-scoped persisted link.
2. Exact canonical Simkl ID within the same Simkl collection.
3. External IDs in the same namespace, with title/year consistency checks.
4. Exact normalized title/year only if unique.

Different canonical Simkl IDs are different records even when TMDB/IMDb IDs overlap. An unresolved or ambiguous match must not mutate Simkl or Lampa.

## AUTH V2 and storage

AUTH V2 Device Authorization requires media:read media:write. The access token stays in memory. When Remember Authorization is enabled, the current user's refresh-token material is persisted in the new storage namespace and restored on restart. Account status is scoped to the Client ID/account.

All new persistent keys use the lampa_sync_ namespace. All new runtime globals and UI identifiers use Lampa Sync names.

Lampa manual URL installation stores only the URL and status; it does not extract `@name` from the JavaScript header. The Runtime bootstrap must update the installed entry through `Lampa.Plugins` to keep the Extensions list named `Lampa Sync`. This behavior is covered by a regression test and a bundle check; do not remove it when changing the entry file or build pipeline.

Legacy bylampa_* keys exist only as migration inputs in src/runtime/legacy-migrations.js; new features do not write them. Migration validates shape and account, writes and verifies the new value, records per-key completion, and removes the old key only after verification. Invalid critical state blocks features from starting against an empty account. Conflicting new state is not overwritten. The former intermediate Watchlist cache contributes missing fields only when its account matches the canonical cache.

The migration map is in docs/legacy-identifier-map.md.

## Request governance

Every Simkl HTTP request goes through the provider adapter and the same provider/account queue.

- One active request at a time per Simkl account.
- Up to 10 GET requests/second (100 ms minimum).
- Up to 1 POST request/second (1000 ms minimum).
- Provider-wide cooldown for HTTP 429 and user_limit_exceeded, honoring Retry-After/reset metadata.
- Simkl's scrobble 400RATE_LIMIT lock pauses all modules for 20 seconds.
- Queued work is retained and resumes after cooldown; requests are not independently retried by each module.
- Read retries are bounded to one retry for transient transport/5xx failures. Non-idempotent writes are not blindly retried.
- Read caching/de-duplication is account-scoped and mutations invalidate affected cached state.
- Read `X-RateLimit-Limit` and `X-RateLimit-Remaining` from existing counted AUTH V2 responses. Never maintain a local request counter or poll Simkl for quota data.
- The daily quota is shared across connected apps for the user. The settings row displays the latest server-reported snapshot and a countdown to midnight America/New_York; cached/first-token responses may have no headers.

Watchlist sync does not use an always-running interval. It is triggered on startup, app foreground/resume after the configured threshold, after player close if work was deferred, or manually. Requests are deferred while playback is active.

## Scrobbling

Scrobbling consumes the shared playback event stream. It preserves the 80% default completion threshold, configurable from 50–100%, and the existing start/pause/stop semantics, including session coalescing, a 3-second start-settle delay and a 21-second write interval.

Simkl's scrobble payload differs by media identity:
- Movie payload for films.
- TMDB/TVDB series episode uses show plus season/episode coordinates, including anime series represented through TMDB/TVDB.
- Anime-native identifiers may use Simkl's anime payload with absolute episode numbering.
- Missing episode coordinates for a series are not guessed.

New shows can optionally be added to Watching independently of playback-progress scrobbling. Prefer the Lampa player start payload over a potentially stale Player.playdata() snapshot. If episode coordinates are unavailable, add an identified show to Watching without fabricating a scrobble episode.

## Watchlist and local ownership

The Watchlist UI exposes all five statuses when the resolved Simkl collection supports them. Status updates are sent to Simkl and reflected into Lampa Watch Later only after the local mutation is confirmed.

Simkl Plan to Watch imports into Lampa Watch Later after a TMDB card is resolved and validated. Persisted links track Simkl identity, Lampa identity, catalog and whether the item was imported by the plugin. A collision is reported; it never replaces an existing Lampa card automatically.

Moving an item from Lampa Watch Later to another local state is local-only and creates a suppression marker. Simkl does not expose a safe operation that removes only the Plan-to-Watch status while retaining the same movie/show's other library/history data. Do not call /sync/history/remove for a local Later removal: that removes the title from the broader Simkl library.

Initial Watch Later sync batches Lampa-only records by Simkl collection (at most one add-to-list POST per collection), verifies the resulting provider status, then records completion. Conflicts require an explicit Lampa-vs-Simkl choice. Unresolved items do not mark the initial sync complete.

## UI and logging

The settings folder name includes the Runtime's current product version and uses an original sync/list icon. The account subscription row shows the plan and the last checked time, retaining the previous value when refresh fails. The API quota row shows consumed requests as limit minus Simkl’s remaining header, the observation time and daily-reset countdown; it adds no API requests and does not maintain a local request counter. Watchlist status icons use Simkl's familiar eye, bookmark, check, pause and thumbs-down metaphors; removal has a separate trash icon. Every visible setting, menu, message and error is localized RU+EN from Lampa's configured language. Settings include Client ID, AUTH V2 connection, remembered authorization, account tier, scrobbling, Watching auto-add, completion threshold, manual Watchlist sync and initial sync/conflict resolution.

Logs must never include access/refresh token values, device codes or secrets. Error output is redacted and bounded.

## Build and checks

Run npm ci and npm run check.

The check runs the test suite, builds dist/Lampa-Sync.js, checks JavaScript syntax and verifies that package.json is the shared version source for Runtime, Simkl app-version and the generated plugin header. Pull-request CI also requires a monotonic version increase for deployable changes.

History extraction stays in tools/history-extractor.dev.js; it is a development diagnostic and is not part of the public installable bundle.

## Published channels

Source repository: `twoulted5-netizen/lampa-sync`.

- Production (stable `X.Y.Z`): https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js
- Test and Debug (alpha `X.Y.Z-alpha.N`): published to a separate repository selected by the source repository variable `TEST_PAGES_REPOSITORY`. Its exact install URLs are the `TEST_PAGES_URL` value from that repository's Settings → Pages, with `/Lampa-Sync-test.js` and `/Lampa-Sync-debug.js` appended. Do not infer or hardcode the URL before Pages is enabled.

The old `bylampa-simkl` URL and old plugin install URLs remain retired. No redirect, alias or compatibility bundle is planned. Production, Test and Debug are build variants of the same plugin; enable only one copy in Lampa at a time.

Build and publication are independent:

- Production workflow runs only from `main`, enforces stable `X.Y.Z`, builds only `Lampa-Sync.js`, and deploys that file to this repository's GitHub Pages site in the same workflow.
- Test workflow runs only from the dedicated `test` branch, enforces `X.Y.Z-alpha.N`, builds Test and Debug, and pushes only those two bundles plus `.nojekyll` to the separately configured publication repository. It does not write to the source repository's Pages site.
- Feature branches are not deployment sources. Feature work enters `test` through PRs; promotion from `test` to `main` is another PR. Source-check CI validates PRs targeting `test` and `main` and never deploys.
- Each workflow uses the exact commit SHA that triggered its build. There is no historical artifact search, SemVer-based artifact selection, shared Pages coordinator, or cross-channel artifact dependency.
- Separate concurrency groups serialize production Pages deployments and test repository pushes. A failure in either channel cannot publish or block the other channel.

The test publication repository `twoulted5-netizen/lampa-sync-test` has been created and initialized with a `main` branch, landing page, README and `.nojekyll`. Remaining one-time setup: enable GitHub Pages from `main`'s root; set source-repository Actions variable `TEST_PAGES_REPOSITORY=twoulted5-netizen/lampa-sync-test`; set `TEST_PAGES_URL` to the exact HTTPS URL displayed by Settings → Pages; add secret `TEST_PAGES_DEPLOY_TOKEN` with Contents read/write access to the publication repository. The workflow does not configure GitHub settings or secrets.

Publication success does not replace real-device validation. Settings registration, AUTH V2 restoration and playback/scrobbling still require confirmation in the user's regular Lampa client before claiming the product is fully stable.

## Current limitations

- Simkl is the only provider adapter.
- History and rating sync are not yet implemented as operational feature modules.
- The Lampa integration is covered by mocked API contract tests; real-device verification of settings registration, AUTH V2 restoration, playback/scrobbling and Watch Later synchronization is still required before calling the product stable.
