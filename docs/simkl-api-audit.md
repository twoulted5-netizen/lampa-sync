[Reading 132 lines from start (total: 132 lines, 0 remaining)]

# Simkl API request audit

**Scope:** Lampa Sync `main` at `724d9292fadd44be29ff469182a9020ae78ae5bae72e8a0dbb299417fc3a3b3c`  
**Audit branch:** `codex/issue-34-simkl-api-audit`  
**Method:** static call-path review plus an isolated request-count harness around the real `createSimklLibraryRepository` and a deterministic fake provider. No live Simkl requests were sent and no user data was touched.

## Executive summary

The project already has a per-account request governor (serialized queue, GET/POST pacing, 429/user-quota cooldown, bounded read retry), in-flight deduplication, a short-lived activities cache, persisted collection snapshots, and a 30-day media-detail cache.

The largest avoidable request cost is after an individual status change or library removal: the code sends the write, invalidates local/provider caches, then forces a full collection read. That verification path costs **two additional GETs** (`/sync/activities` and `/sync/all-items/{collection}`) for a single-item mutation. Batch writes also force a full snapshot after posting.

A second proven issue is that every non-GET provider request clears the entire governor cache, including 30-day `media-detail:*` entries. This makes the long-lived detail cache ineffective across ordinary scrobble and watchlist writes.

No optimizations were applied in this audit. These candidates need contract/regression tests before changing the verification semantics.

## Endpoint inventory

| Endpoint | Initiator | Trigger / expected frequency | Cache / dedup / retry |
|---|---|---|---|
| `POST /oauth2/device` | AUTH V2 adapter | Explicit user starts authorization | OAuth transport; not in API governor |
| `POST /oauth2/token` | AUTH V2 adapter | Device-code polling; refresh on token expiry or one 401 retry | Refresh calls are single-flight; OAuth transport |
| `GET /users/settings` | Account service | Once at startup after successful auth restore; after new authorization; on explicit account refresh | No cache; one bounded retry for transient failures |
| `GET /sync/activities` | Library repository | Startup/foreground/Later open/scrobble-stop poll; forced refresh on Later open and scrobble stop | Per-account in-memory TTL 20s, in-flight dedup; governor cache TTL 20s except forced refresh; one read retry |
| `GET /sync/all-items` | Library repository | Cold/missing bulk snapshot; initial sync; explicit full sync | Persisted collection snapshots; no normal provider cache; one read retry |
| `GET /sync/all-items/{collection}` | Library repository | Cold/missing single-collection snapshot; individual status-write verification | Same; one read retry |
| `GET /sync/all-items[?date_from=…]` | Library repository | Activity status-bucket timestamp changed | Delta merge; one read retry |
| `GET /sync/all-items[?extended=simkl_ids_only]` | Library repository | `removed_from_list` timestamp changed | IDs-only reconciliation; one read retry |
| `GET /movies/{id}`, `/tv/{id}`, `/anime/{id}` | Identity enrichment | Only when a movie match is ambiguous and candidate runtime is missing | Governor cache 30 days; one read retry |
| `POST /sync/add-to-list` | Watchlist service | Explicit card status change; batch upload; optional auto-add show to Watching | No automatic retry; dedup disabled for writes |
| `POST /sync/history/remove` | Watchlist service | User explicitly confirms full library removal | No automatic retry; dedup disabled |
| `POST /scrobble/{start,pause,stop}` | Scrobbling | Playback lifecycle events; local queue coalesces pending events | No automatic retry for ordinary failures; dedicated 400 rate-limit retry once |

## Request-count baseline

Counts below are **measured against the actual library repository implementation with a fake provider**, not against the live Simkl service. They count provider HTTP requests; token refresh may add an OAuth request if the access token has expired.

| Scenario | Measured / derived provider requests | Breakdown |
|---|---:|---|
| First bulk library load (all collections, empty cache) | 2 GET | `/sync/activities` + `/sync/all-items` |
| Repeat poll with unchanged activity timestamps and warm snapshots | 0 GET in the 20s activities-cache window | No changed timestamps; no collection read |
| Forced activities refresh, no changed timestamps | 1 GET | `/sync/activities` |
| Status-bucket timestamp changed | 2 GET | `/sync/activities` + one `/sync/all-items?date_from=…` |
| Removed-from-list timestamp changed | 2 GET | `/sync/activities` + one `/sync/all-items?extended=simkl_ids_only` |
| One single-item status write (current implementation) | 1 POST + 2 GET | `/sync/add-to-list`, then forced `/sync/activities` + `/sync/all-items/{collection}` |
| One full-library removal (current implementation) | 1 POST + 2 GET | `/sync/history/remove`, then same forced refresh pattern |
| Batch status write spanning N collections (current implementation) | N POST + 2 GET | One POST per collection, then one forced activities + bulk all-items read |
| Account refresh | 1 GET | `/users/settings` |
| Auto-add show check | 0–2 GET + conditional 1 POST | Depends on warm snapshots; cold bulk shows/anime read costs activities + all-items |

Harness output:
- `COLD_BULK`: `GET /sync/activities`, `GET /sync/all-items`
- `UNCHANGED_REFRESH`: `GET /sync/activities`
- `STATUS_DELTA`: `GET /sync/activities`, `GET /sync/all-items?date_from=…`
- `REMOVAL_DELTA`: `GET /sync/activities`, `GET /sync/all-items?extended=simkl_ids_only`

## Findings

### A1 — Forced full read after every item write (high impact)

Locations:
- `src/features/watchlist/watchlist-service.js`: `setStatus()`, `setStatuses()`, `removeFromSimkl()`
- `src/providers/simkl/library-repository.js`: `getCollections(..., { forceFull: true })`

Each individual status mutation currently does:
1. POST the mutation.
2. Clear the local collection snapshot and activity state.
3. Force a fresh activities GET.
4. Force a full collection GET.
5. Resolve the card again against the refreshed library.

This is a predictable two-GET surcharge per operation. Batch operations pay the two-GET surcharge once after all per-collection POSTs.

**Candidate:** validate the per-item `added` / `not_found` response contract and update the local snapshot from confirmed response data, or defer a delta read until a later synchronization trigger. Do not simply remove verification: a 201 response can represent a partial result, and each submitted item must still be reconciled accurately. No POST retry should be introduced.

### A2 — All POSTs evict all governor cache entries (high impact)

Location: `src/providers/simkl/adapter.js`, `request()`.

Every successful non-GET request calls `governor.invalidate({ providerId, accountId })`, which clears **every** cache entry for the account. That includes `media-detail:{collection}:{simklId}` entries intentionally cached for 30 days. Routine scrobble start/pause/stop and watchlist status writes therefore discard unrelated identity-enrichment cache entries.

**Candidate:** invalidate only cache keys whose data is actually affected (activities / collection snapshots), retaining media-detail entries. The repository already has targeted invalidation calls; the broad adapter invalidation duplicates and overrides that intent.

### A3 — Redundant invalidation on watchlist writes (medium impact)

Locations: provider adapter and `watchlist-service.js`.

After a successful POST, the provider adapter clears all governor cache entries. The service then calls `library.invalidate(collection)`, which separately clears in-memory activities, provider activity/all-items keys, and the persisted collection snapshot. This is not itself an extra HTTP request, but it duplicates cache invalidation and guarantees the following forced read cannot reuse the prior snapshot.

**Candidate:** make invalidation ownership explicit and targeted after A1/A2 contract tests.

### A4 — Scrobble dispatch callback is passed but not consumed (correctness / pacing)

Location: `src/features/scrobbling/scrobbling.js` passes `onDispatch` to `provider.request()`; `src/providers/simkl/adapter.js` does not forward or invoke it.

The scrobble queue intends to update `lastRequestAt` when a request is actually dispatched, but the provider adapter ignores the option. Consequently the local `SCROBBLE_MIN_INTERVAL_MS` scheduling does not receive the dispatch timestamp it expects. The shared governor still applies its own POST interval, so this is not an absence of all pacing; it is a mismatch between the feature's local pacing state and the actual dispatch.

**Candidate:** either expose a safe dispatch callback through the governor/adapter or remove the dead option and rely explicitly on the shared governor. Add a test for successive scrobble actions before changing this.

### A5 — No extra quota polling

The quota display is populated from rate-limit headers on already-required API responses. The audit found no standalone quota endpoint or periodic quota polling. This is the correct low-cost behavior and should remain.

## Trigger map

- **Startup:** auth restore may refresh the token; `/users/settings` once; Watchlist startup poll after 5 seconds (unless another trigger already polled). A cold library snapshot costs two GETs; a warm snapshot may cost only `/sync/activities` or zero during its 20s TTL.
- **Open Later:** forces a fresh `/sync/activities`; collection reads occur only when activity timestamps changed or a snapshot is missing. While Later stays open, the low-frequency refresh reuses this path.
- **Foreground/resume:** poll only when the last poll is older than the configured focus interval; no forced full read.
- **Scrobble stop:** one scrobble POST, then a forced activity refresh and conditional delta reads. This intentionally reconciles watchlist state after playback.
- **Card status read:** resolves against the library repository; after the 20s activities TTL, it can issue an activities GET and conditional delta reads.
- **Card status write / removal:** one POST plus the forced full-read surcharge described in A1.
- **Manual Watch Later sync:** force-full bulk library read (activities + all-items), then reconciliation. It is intentionally more expensive than a normal poll.
- **Initial sync:** force-full bulk read; per-card status resolution; writes batched per collection; a post-write force-full read; final reconciliation read. This is a one-time user-invoked operation and can be relatively expensive.

## Rate-limit and retry behavior

- All provider API requests share one account-scoped queue, max concurrency 1.
- GET pacing is 100 ms; POST pacing is 1,000 ms.
- HTTP 429, `user_limit_exceeded`, and the Simkl scrobble 400 rate-limit condition activate an account-wide cooldown. Daily quota reset / Retry-After headers are preferred where present.
- Only GET requests opt into one retry for transient network/5xx errors. Non-idempotent POSTs are not automatically retried.
- Scrobbling has its own one-time retry for the explicit 400 rate-limit response; other failures are logged.
- Watchlist polling has bounded retry/backoff for transient poll/resolver failures. It does not retry POST writes automatically.
- AUTH V2 refresh is single-flight; a request receiving 401 attempts refresh and then retries once with the refreshed access token.

## Recommended order

1. **A1:** contract-test actual Simkl `added/not_found` response shapes (including partial success), then remove the unconditional full read after writes only where the response can safely update the local state.
2. **A2/A3:** preserve the 30-day identity-detail cache across unrelated writes and consolidate targeted invalidation.
3. **A4:** fix or remove the unused scrobble dispatch callback; verify local and shared pacing remain consistent.
4. Capture a real-account before/after request baseline from response headers / diagnostic request counters during one ordinary startup, one Later open, one card status change, one playback session and one manual sync. The current harness is deterministic but cannot establish the user's live request volume.

No code-path optimization was applied as part of this audit; this report is the measured/static baseline and candidate list for review.