# Legacy identifier and storage migration map

This is a private single-user breaking cutover. It is not a compatibility layer.

- New product: **Lampa Sync**.
- New repository slug: `lampa-sync`.
- New installation artifact: `Lampa-Sync.js`.
- Current Pages base path: `https://twoulted5-netizen.github.io/lampa-sync/`.
- New persistent namespace: `lampa_sync_*`.
- New global API: `window.__lampaSync`.
- Old repository / Pages URL, old plugin IDs, old component IDs, and old globals are abandoned at cutover. No alias or dual-publication path is planned.
- Preserve the current user's actual settings and Simkl state by one-time read → write → read-back verification → old-key removal. This is data preservation, not old-code compatibility.

## 1. Persistent Lampa Storage keys

| Legacy key | New key | Migration policy |
|---|---|---|
| `bylampa_simkl_client_id` | `lampa_sync_simkl_client_id` | Copy exact public Simkl AUTH V2 Client ID. |
| `bylampa_simkl_auth_v2` | `lampa_sync_simkl_auth_v2` | Copy only after validating object shape; preserve live AUTH V2 state. |
| `bylampa_simkl_remember_auth` | `lampa_sync_remember_auth` | Copy boolean. |
| `bylampa_simkl_remembered_refresh_v1` | `lampa_sync_simkl_refresh_token_v1` | Preserve refresh token and metadata exactly; never log it. |
| `bylampa_simkl_scrobble_enabled` | `lampa_sync_scrobble_enabled` | Copy boolean. |
| `bylampa_simkl_auto_add_show_watching` | `lampa_sync_auto_add_show_watching` | Copy boolean. |
| `bylampa_simkl_min_progress` | `lampa_sync_scrobble_completion_percent` | Copy the numeric percentage unchanged (50–100); do not convert it to a fraction during migration. |
| `bylampa_simkl_account_status` | `lampa_sync_provider_account_status` | Shared provider-account metadata; copy once and preserve account association. |
| `bylampa_simkl_diag_logs` | `lampa_sync_diagnostics_logs` | Optional bounded, redacted log history. Invalid entries may be dropped; diagnostics must never block migration of auth/state. |
| `bylampa_simkl_debug_enabled` | `lampa_sync_debug_enabled` | Copy boolean; default remains the product's documented default when absent. |
| `bylampa_simkl_watchlist_cache_v1` | `lampa_sync_watchlist_cache_v1` | Canonical Watchlist snapshot; validate version and account ID. |
| `bylampa_simkl_favorites_sync_v1` | `lampa_sync_watchlater_sync_v1` | Preserve account-scoped initial-sync/checkpoint and ownership state. |
| `bylampa_simkl_watchlist_diagnostics_v1` | `lampa_sync_watchlist_diagnostics_v1` | Optional bounded, redacted diagnostics. |

The same old key can be referenced by both the main plugin and Watchlist; it must be migrated once by the Runtime storage service, not independently by modules.

### Obsolete intermediate cache

`bylampa_simkl_remote_watchlist_sync_v1` is not a second canonical cache in the current implementation. It is an old intermediate snapshot that v0.4.23 already treats as a migration donor into the canonical Watchlist cache.

- If canonical `bylampa_simkl_watchlist_cache_v1` exists and validates for the active Simkl account, keep it authoritative.
- Merge only missing compatible fields from the intermediate cache, and only when the embedded account ID matches.
- Never replace canonical arrays or newer activity timestamps with an older donor snapshot.
- After the merged new cache is written and verified, remove both legacy cache keys. Do not create a new parallel remote-cache key.

## 2. Non-storage identifiers to replace

These are runtime/UI/plugin identifiers, not user data. Drop them; do not build aliases.

| Current identifier | New identifier |
|---|---|
| `__bylampa_simkl_instance` | `__lampaSyncInstance` |
| `__bylampa_simkl_watchlist_plugin` | internal Watchlist module registration; no public global required |
| `__bylampaSimkl` | `__lampaSync` |
| `bylampa_simkl_v0213` | `lampa_sync_settings` |
| `bylampa_simkl_watchlist_settings_v1` | merged into `lampa_sync_settings` |
| `bylampa_simkl_watchlist` | internal module ID `lampa_sync_watchlist` |
| `bylampa_simkl_edit_client_id` | `lampa_sync_edit_provider_client_id` |
| `bylampa_simkl_connect` | `lampa_sync_connect_provider` |
| `bylampa_simkl_account_status_refresh` | `lampa_sync_refresh_account_status` |
| `bylampa_simkl_disconnect` | `lampa_sync_disconnect_provider` |
| `bylampa_simkl_log_export` | `lampa_sync_export_diagnostics` |
| `bylampa_simkl_log_clear` | `lampa_sync_clear_diagnostics` |
| `bylampa_simkl_last_error` | `lampa_sync_show_last_error` |
| `bylampa_simkl_watchlist_export_diagnostics` | `lampa_sync_export_watchlist_diagnostics` |
| `bylampa_simkl_watchlist_clear_diagnostics` | `lampa_sync_clear_watchlist_diagnostics` |
| `bylampa_simkl_watchlist_anime_response_diagnostic` | `lampa_sync_capture_anime_response` |
| `bylampa_simkl_watchlist_initial_sync` | `lampa_sync_initial_watchlater_sync` |
| `bylampa_simkl_watchlist_reset_initial_sync` | `lampa_sync_reset_initial_watchlater_sync` |
| `bylampa_simkl_watchlist_remote_retry` | `lampa_sync_retry_provider_to_watchlater` |
| `.bylampa-simkl-*` CSS classes | `.lampa-sync-*` |

Additional internal wrappers/properties (`__bylampaSimklWatchlistDiagnostics`, `__bylampaSimklWatchlistOriginal`, `__bylampaHistoryExtractor`) are removed or replaced with module-local state. The old History Extractor becomes a developer-only diagnostic utility and is not a separate public plugin in the Lampa Sync bundle.

## 3. Migration algorithm

1. Runtime migration runs before provider modules or feature modules initialize.
2. Every mapping has a data validator and, where applicable, an account-scope validator.
3. Read old and new values. If a verified new value already exists, it wins; do not overwrite it with legacy data.
4. If the new value is absent and the old value is valid, write the new value and read it back. Compare canonical serialized forms for JSON-compatible data.
5. Persist a versioned per-key marker only after the new value is verified.
6. Remove the old key only after verification. If `Lampa.Storage.remove` is unavailable or fails, leave the old key inert; do not clear the new value.
7. A failure for one diagnostics key must not block migration of auth or Watchlist state. A failure for auth/state must block startup of features that would create a new account state or overwrite the old value.
8. Never print token values or serialize them into logs/errors. Never perform a broad storage reset or force reauthorization as a migration shortcut.

## 4. Explicitly disposable old state

Old readiness flags, transient component IDs, old plugin parameter IDs, CSS names, filenames, old repo markers, and historical diagnostic components are not migrated. The new plugin is loaded after the old plugin is removed/replaced and Lampa is restarted.

Old Timeline diagnostic keys listed by the former History Extractor are discovery hints for obsolete developer tooling, not durable Lampa watch history. They are not copied into Lampa Sync's operational storage.

## 5. Source-audit status

- The mapping above was derived from the currently deployed v0.2.24 main plugin and v0.4.24 Watchlist source.
- Before implementation, validate every mapped key against the current source, including dynamic key construction and all read/write call sites.
- Validate AUTH V2 object shape and refresh-token storage format using tests with redacted fixtures, never a live credential dump.
- Validate Watchlist cache/checkpoint account scoping and migration of the obsolete intermediate cache.