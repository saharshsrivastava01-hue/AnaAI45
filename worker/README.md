# ULTRA Worker + D1 API

Cloudflare Worker backend for the static ULTRA frontend. The Worker stores public creator profile metadata, public signed identity records, posts awaiting moderation, and abuse reports. **Private creator signing keys remain in the browser and are never sent to the Worker.**

## Creator ownership and publishing

New creator registration is a proof-of-control flow, not a password or email login:

1. The browser creates an ECDSA P-256 key pair using Web Crypto.
2. The non-exportable private key is stored in that browser's IndexedDB. The public SPKI key and its SHA-256 fingerprint are sent to the Worker.
3. The browser signs a canonical enrollment payload containing the handle, profile fields, timestamp, public key and fingerprint.
4. The Worker verifies the fingerprint and signature before inserting the creator record. The handle and key fingerprint are unique.
5. An operator must approve the profile before it appears in the public directory or can publish.
6. A post includes a fresh timestamp, unique post ID, creator ID and fingerprint. The Worker verifies the signature against the public key bound to that creator ID, then queues the post for moderation. The submitted handle is not trusted as proof of authorship.

The Worker rejects expired signatures, mismatched fingerprints, forged signatures and replayed post IDs. Approved posts only appear in the public feed after operator approval.

### Browser-key limitations

- The private key is marked non-exportable and stays in the browser's IndexedDB; the server stores only the public key.
- This is origin-local storage, not a hardware-backed wallet. JavaScript executing on the same site origin may request signing operations.
- Clearing site data, losing the browser profile or losing the device can permanently lose access. There is currently no encrypted backup, recovery, password login or cross-device transfer.
- Do not register a valuable or business-critical handle until a separately reviewed recovery and key-rotation process exists.
- A valid signature proves control of a cryptographic key; it does not verify a real-world person's identity, company authority or trademark rights.

Existing creator rows created before this change have no owner key. The migration leaves those records intact, but they cannot be newly approved or publish posts until a separate, operator-reviewed ownership-claim process is built. Do not attach a new key to an old handle by trusting a typed handle alone.

## Creator signing-key rotation

- Rotation requires the current private key and the replacement private key. Both sign the same short-lived payload containing the creator ID, old and new fingerprints, replacement public key, timestamp and protocol version. The Worker verifies both signatures and the new key fingerprint before changing ownership.
- The key update and an append-only `creator_key_events` record are committed in one D1 batch. The event stores public keys and signatures only, never private key material. Duplicate/replayed requests cannot rotate again because the old fingerprint no longer matches. A replacement fingerprint already assigned to another creator or present anywhere in the rotation history is rejected. A database trigger in migration 0010 repeats the historical-fingerprint check at insert time, preventing concurrent rotations from racing past the Worker preflight query and reactivating a retired key.
- The static creator page stages the non-exportable replacement `CryptoKey` in IndexedDB before sending the request. If the network response is lost, it reconciles by looking up the new public fingerprint and can finish the local swap without generating another key. If no server change occurred and the staged proof has aged beyond four minutes, the page refreshes the timestamp and obtains both signatures again before retrying. Reconciliation also copies the status returned by the Worker into the local account record, so a creator rejected while a rotation response was interrupted is not left showing a stale `approved` status.
- Rotation is a key-change operation, not account recovery: if the current private key is already lost, this endpoint cannot help. No email/password recovery or cross-device key backup exists. Keep the current browser profile until the rotation is confirmed.

## Moderation and abuse reports

- `POST /api/v1/reports` — submit a report. The `label` and `reason` fields must be strings (trimmed, maximum 80 and 60 characters); optional `details` must be a string of at most 1,000 characters. Invalid types and oversized values are rejected rather than coerced or silently truncated. Rate limiting is checked before body validation, so malformed attempts also consume the per-IP report quota; clients should correct the payload and retry after the one-minute window if they receive HTTP 429.
- `GET /api/v1/moderation/queue` — operator-only pending creator, post and report queue.
- `POST /api/v1/moderation/reports/{id}` — set a pending report to `reviewed` or `dismissed`. Dismissal requires a non-empty moderator reason.
- `POST /api/v1/moderation/creators/{id}` and `POST /api/v1/moderation/posts/{id}` — approve or reject pending submissions. Rejection requires a non-empty moderator reason.
- Every decision accepts an optional `note` of at most 500 characters; it is trimmed, validated server-side and stored in the append-only `moderation_events.moderator_note` field. The private queue returns the 50 most recent events including these notes. Existing audit rows are preserved with an empty note after migration 0009.
- Moderation transitions are one-way from `pending` to a terminal decision (`approved`, `rejected`, `reviewed` or `dismissed`). Repeated or reversing actions return a conflict/not-found response and do not create another audit event. A future appeal or reinstatement feature must use a separate, explicitly audited workflow rather than rewriting the original decision.
- Database triggers reject `UPDATE`, `DELETE`, `INSERT OR REPLACE`, and duplicate-ID UPSERT attempts against existing audit rows. The extra insert guard matters because SQLite `REPLACE` can bypass delete triggers when recursive triggers are disabled. This protects against ordinary SQL replacement; a database administrator can still drop the triggers or alter the database, so this is not tamper-proof or independently immutable storage.
- The current audit actor label is `shared-admin-token`. It records that the shared operator credential was used; it does **not** identify an individual moderator. Individual operator accounts and MFA remain future work.
- `POST /api/v1/moderation/creators/{id}` — approve or reject a pending profile. Approval requires verified owner-key fields. Rejection preserves the submitted handle in `rejected_handle` and moves the unique internal handle to a non-user-claimable tombstone, freeing the original handle for a new claim; the rejected key remains attached to its rejected record.
- `POST /api/v1/moderation/posts/{id}` — approve or reject a pending post. Approval additionally requires the post's recorded author fingerprint to match the creator's current verified key and the creator to remain approved. A post queued before key rotation cannot be approved under a retired key; it remains pending for a separately designed resubmission/review path.

Every moderation endpoint requires `Authorization: Bearer <ADMIN_TOKEN>`. The Worker fails closed unless `ADMIN_TOKEN` is a 32–128 character URL-safe secret; generate a 64-character hexadecimal value locally with `openssl rand -hex 32`, then enter it with `wrangler secret put ADMIN_TOKEN`. Never put the secret in frontend source, repository files, URL query parameters or local storage. Authentication attempts are limited to 60 per source IP per minute. The operator console sends the token only in an Authorization header and keeps it only in the current page's password field. This remains one shared bearer credential, not individual operator accounts or MFA; use it only on a trusted device.

This is still a prototype moderation system: it does not yet have individual operator identity management, MFA, externally tamper-evident audit storage, appeals, automatic abuse detection or a hardened admin origin. Add those and obtain a security review before public production operation.

## Other API routes

- `GET /health` — health check.
- `GET /api/v1/registry?limit=50&offset=0` — public signed identity registry.
- `GET /api/v1/resolve/{label}` — fetch and verify one identity record.
- `POST /api/v1/identities` — claim a unique label with a signed ECDSA P-256 record.
- `GET /api/v1/creators` — approved creator directory.
- `POST /api/v1/creators` — enroll a key-backed creator profile.
- `GET /api/v1/creators/by-key/{sha256-fingerprint}` — resolve public creator ID, handle and status for a locally stored key; this does not grant write access.
- `POST /api/v1/creators/{id}/rotate-key` — rotate a pending or approved creator's signing key with signatures from both the currently enrolled key and the replacement key.
- `GET /api/v1/posts` — approved public posts.
- `POST /api/v1/posts` — submit a post signed by the enrolled creator key.
- `POST /api/v1/ai/chat` — optional server-side model proxy; requires separately configured OpenAI API credentials and can incur provider charges.

The identity registry's self-signed records prove key control, not real-world identity or trademark rights.

## Request and abuse safeguards

- JSON request bodies are read incrementally and capped at 8 KiB for identity, creator, report and moderation endpoints; post submissions and optional AI chat are capped at 20 KiB to accommodate UTF-8 content. AI prompts also have a separate 4,000-character limit.
- Invalid UTF-8, malformed JSON, non-object JSON and oversized bodies are rejected before route-specific database writes.
- Creator website links must be empty or absolute HTTPS URLs. Signed identity records must contain a string destination that is empty or an absolute HTTPS URL. Non-empty URLs require a hostname, reject embedded username/password and control characters, and are limited to 2,048 characters. The Worker validates but never fetches these user-supplied URLs.
- Per-IP rate-limit increments and 60-second window resets use one atomic D1 UPSERT with `RETURNING`, avoiding the read-then-write race in the earlier counter implementation.
- CORS returns `Access-Control-Allow-Origin` only for an exact match against `ALLOWED_ORIGIN` or an explicitly configured comma-separated `ALLOWED_DEV_ORIGINS`. Localhost is not implicitly trusted in production; keep development origins out of production configuration.
- Current limits remain prototype defaults: identity claims 10/minute, creator enrollment 5/minute, post submissions 8/minute, abuse reports 5/minute and AI chat 8/minute per IP and operator authentication 60/minute per IP.
- IP rate limiting is still a basic D1 counter, not a distributed abuse-control service. A scheduled Worker handler now deletes at most 500 buckets older than 24 hours per invocation; it is intentionally not activated until an operator adds a Cron Trigger. This bounds each cleanup run and lets later runs continue if more rows remain.

## D1 setup and migration

For a **new database**, create the database, set its ID in `wrangler.toml`, then apply the complete current schema:

```sh
wrangler d1 create ultra-registry
wrangler d1 execute ultra-registry --remote --file=./schema.sql
```

For an **existing database** created from an earlier version of this project, apply the migrations from the `worker` directory in order:

```sh
wrangler d1 execute ultra-registry --remote --file=./migrations/0002_creator_key_ownership.sql
wrangler d1 execute ultra-registry --remote --file=./migrations/0003_moderation_audit_log.sql
wrangler d1 execute ultra-registry --remote --file=./migrations/0004_moderation_audit_immutability.sql
wrangler d1 execute ultra-registry --remote --file=./migrations/0005_rate_limit_retention_index.sql
wrangler d1 execute ultra-registry --remote --file=./migrations/0006_moderation_audit_no_replace.sql
wrangler d1 execute ultra-registry --remote --file=./migrations/0007_rejected_creator_handle_release.sql
wrangler d1 execute ultra-registry --remote --file=./migrations/0008_creator_key_rotation_audit.sql
wrangler d1 execute ultra-registry --remote --file=./migrations/0009_moderation_decision_notes.sql
wrangler d1 execute ultra-registry --remote --file=./migrations/0010_creator_key_fingerprint_no_reuse.sql
```

Apply migrations 0002, 0007 and 0009 exactly once. Migration 0002 adds creator public-key/fingerprint fields and post signature audit fields without inventing ownership for existing creator rows. Migration 0007 adds `rejected_handle` and frees handles on previously rejected creator rows while preserving the original value. Migration 0009 adds the bounded `moderator_note` column while preserving prior audit events with an empty-string default. These migrations use SQLite `ALTER TABLE ... ADD COLUMN` and are **not safe to re-run**. Before applying or retrying any of them, inspect `PRAGMA table_info(creators)`, `PRAGMA table_info(posts)` or `PRAGMA table_info(moderation_events)` as appropriate, then apply only missing additions if a migration was interrupted; do not blindly rerun the complete file. Migrations 0003–0006, 0008 and 0010 use `IF NOT EXISTS` for their tables, indexes and triggers and are safe to re-run. Migration 0010 adds a database-level guard that rejects a replacement fingerprint if it has ever appeared as either an old or new fingerprint in creator key-rotation history; the Worker preflight check remains for a clearer error response, while the trigger closes the concurrent-request race.

## Worker configuration and deployment

1. Install Node.js 20 or newer and Wrangler.
2. From this directory, run `wrangler login` using the account owner.
3. Create a D1 database if one does not already exist. Set its actual ID in `wrangler.toml`; do not commit credentials.
4. Apply either the new-database schema or the one-time existing-database migration above.
5. Set `ALLOWED_ORIGIN` to the exact HTTPS frontend origin, without a trailing slash.
6. Generate a strong operator token locally with `openssl rand -hex 32`, then set it with `wrangler secret put ADMIN_TOKEN`. The Worker rejects tokens shorter than 32 characters or outside the URL-safe character set.
7. For the optional AI endpoint, set `OPENAI_API_KEY` as a Worker secret and set `OPENAI_MODEL` to a model available to the API account. API billing may be required.
8. To enable rate-limit cleanup, add a Cron Trigger after reviewing the retention policy, for example `[triggers]` with `crons = ["17 * * * *"]` in `wrangler.toml`. Do not enable it until migration 0005 has been applied to the target D1 database.
9. Only after explicit operator approval, deploy with `wrangler deploy` and test `/health`.

No production settings, D1 database or Worker were changed by this code update.

## Tests

From this directory:

```sh
npm test
```

The suite includes Worker route behavior tests with a D1 test double, dual-signature key rotation, wrong-key rejection, key-rotation replay and uniqueness rejection, rejected-handle release, legacy-account approval protection, report moderation authorization (reviewed and dismissed outcomes, required dismissal/rejection reasons, bounded audit notes, invalid-status rejection and one-time resolution), strong operator-token checks, per-IP operator-auth throttling and CORS allowlist behavior. The CI workflow also runs `tests/schema_migrations.test.py` using Python's standard SQLite library to exercise the fresh schema, the ordered existing-database migrations, moderation and creator-key audit immutability triggers, plus rollback of audit/status transactions when their state update fails. SQLite checks improve migration confidence but do not replace a live Cloudflare D1 integration test or external security review.


### Rate-limit bucket retention

The Worker scheduled handler prunes buckets whose `window_started` is more than 24 hours old. It removes no more than 500 rows per invocation; the helper clamps caller-supplied batch sizes to the 1–500 range and bounds retention to 60 seconds–30 days. It uses the index added by migration 0005 (also present in the fresh schema). No Cron Trigger is enabled in the checked-in configuration. After staging verification and explicit approval, an operator may add a Cron Trigger such as `17 * * * *`; each run then removes one bounded batch. The retention period is deliberately longer than the 60-second rate-limit window so expired counters are not removed while they can still affect request decisions.


## Static creator frontend security

The creator page loads its application logic from the same-origin `platform.js` file and declares a Content Security Policy that permits scripts only from the page's own origin. Dynamic creator profiles, posts, reports and moderation queue entries are built with DOM nodes and `textContent`; server-provided strings are not parsed as HTML. The moderation queue status message is kept separate from the action list so refreshing status does not remove the moderation buttons.

The Worker URL field accepts HTTPS URLs only and rejects embedded credentials, query strings and fragments. API requests omit browser credentials, refuse redirects and do not send a referrer. Before the moderation queue or any moderation action can send `ADMIN_TOKEN`, the operator must explicitly tick the endpoint-trust checkbox and confirm the exact normalized Worker URL in a browser prompt. The trust pin exists only in JavaScript memory for the current page session; changing the URL clears the pin and password field, and reloading the page requires confirmation again. Moderation requests fail closed if the current URL differs from the pinned URL. This is an operator safety check against accidental token disclosure, not cryptographic proof that a domain belongs to ULTRA: verify the Worker hostname independently before trusting it. The page still needs a valid HTTPS Worker endpoint and an exact matching Worker CORS origin. This CSP applies to `platform.html`; it does not claim that every other static page in the repository has the same policy. Inline CSS remains allowed on this page for the existing design.

CI checks the CSP declaration, external-script wiring, JavaScript syntax, absence of HTML parsing sinks in `platform.js`, and separation of moderation status from queue content. These static checks do not replace browser testing or a security review.


## Worker API response headers

All Worker API responses, including JSON errors, AI-proxy responses and CORS preflight responses, receive a shared baseline:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- A restrictive API-only Content Security Policy (`default-src 'none'; base-uri 'none'; frame-ancestors 'none'`)
- A Permissions Policy disabling camera, microphone and geolocation
- `Cache-Control: no-store`

These headers protect the JSON API surface; they do not replace the separate Content Security Policy on `platform.html` or secure headers on other static pages. The Worker header tests cover health, not-found, AI configuration-error and untrusted preflight responses. Re-run `npm test` after changing the shared CORS/header builder.


The `ULTRA security tests` workflow can also be run manually from the repository's Actions tab using the `Run workflow` control. This rechecks the current selected branch without deploying the Worker or changing Cloudflare resources.

## Moderator identity roadmap

The current `ADMIN_TOKEN` is a prototype shared credential, not individual moderator authentication or MFA. See [`MODERATOR-AUTH-DESIGN.md`](./MODERATOR-AUTH-DESIGN.md) for the proposed security requirements, deployment choices, migration plan, and explicit blockers. Do not put provider secrets or moderator tokens in the static frontend. The design is not implemented; select and provision the identity provider and protected moderation origin before enabling individual sessions.
