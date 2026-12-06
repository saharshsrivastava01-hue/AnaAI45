# ULTRA staging verification runbook

This runbook prepares a **separate staging Cloudflare D1 database** for verification of creator ownership, signed publishing, key rotation, abuse-report moderation and audit integrity.

It is deliberately a manual operator procedure. It does not deploy a Worker, change production settings, create a Cloudflare account, or apply a migration automatically.

## Hard safety gates

- Use a D1 database created specifically for staging. Do not point these commands at the production database.
- Confirm the database name and ID in the Cloudflare dashboard before running any `--remote` command.
- Keep the staging database ID in a local, untracked copy of configuration. Never replace the repository's placeholder with a real ID or commit it.
- Do not copy production creator data or secrets into staging. Use synthetic test accounts and a staging-only `ADMIN_TOKEN`.
- The checked-in `wrangler.toml` contains a placeholder database ID. It is not deployable configuration.
- Do not run `wrangler deploy`, `wrangler secret put`, or any Pages workflow as part of this database-only verification.

## 1. Local preflight

From `worker/`:

```sh
node --version
python3 --version
npx wrangler --version
npm test
python3 tests/schema_migrations.test.py
```

The Worker test suite uses a D1 test double; the Python suite uses SQLite. Both are useful preflight checks, but neither proves live D1 behavior.

## 2. Inspect the staging database before migration

After the operator has independently created and selected the staging database:

```sh
npx wrangler d1 execute ultra-registry-staging --remote --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
npx wrangler d1 execute ultra-registry-staging --remote --command "PRAGMA table_info(creators);"
npx wrangler d1 execute ultra-registry-staging --remote --command "PRAGMA table_info(posts);"
npx wrangler d1 execute ultra-registry-staging --remote --command "PRAGMA table_info(moderation_events);"
```

If this is a genuinely empty staging database, use `worker/schema.sql` once:

```sh
npx wrangler d1 execute ultra-registry-staging --remote --file=./schema.sql
```

If the staging database intentionally represents an older installation, inspect every relevant table and apply the existing-database migrations in order, exactly as documented in `README.md`. Migrations 0002, 0007 and 0009 use one-time `ALTER TABLE ... ADD COLUMN` operations; inspect the relevant `PRAGMA table_info(...)` output before retrying any interrupted migration. Migration 0010 adds an idempotent trigger that prevents a previously used creator key fingerprint from being reactivated, including under concurrent rotation requests. Do not blindly rerun those files.

## 3. Verify schema and append-only protections

After schema creation or migration, inspect:

```sh
npx wrangler d1 execute ultra-registry-staging --remote --command "PRAGMA foreign_key_check;"
npx wrangler d1 execute ultra-registry-staging --remote --command "SELECT name, type FROM sqlite_master WHERE type IN ('table','index','trigger') ORDER BY type,name;"
npx wrangler d1 execute ultra-registry-staging --remote --command "PRAGMA table_info(creator_key_events);"
npx wrangler d1 execute ultra-registry-staging --remote --command "PRAGMA table_info(moderation_events);"
```

Confirm the schema contains the creator owner-key fields, post author-signature fields, creator key-event history, moderation decision-note column, the historical-key non-reuse trigger from migration 0010, and expected append-only triggers. `foreign_key_check` should return no rows.

Do not test destructive trigger behavior against production. For staging, use disposable synthetic audit rows and verify that ordinary `UPDATE`, `DELETE`, duplicate-ID `INSERT OR REPLACE`, and duplicate-ID UPSERT attempts fail while the original row remains unchanged.

## 4. Worker integration test plan

Only after a staging Worker is separately configured and deployed with explicit operator approval, run the following against its staging URL and staging-only credentials:

1. **Creator enrollment:** enroll two synthetic creators with separate browser key pairs. Confirm both become pending and their public-key fingerprints differ.
2. **Handle ownership:** attempt to enroll the same handle with another key. Expect a conflict; do not infer real-world identity from key possession.
3. **Signed publishing:** approve one test creator, submit a correctly signed post, and confirm it remains pending until moderation approval.
4. **Impersonation rejection:** submit a post for creator B signed by creator A's key, and submit a modified payload with an old signature. Both must be rejected without inserting a post.
5. **Replay resistance:** resubmit an already-used post ID and an expired signed timestamp. Both must be rejected.
6. **Key rotation:** rotate a test creator using both old-key and replacement-key signatures. Confirm the audit event and owner-key update both commit. Verify that old-key posts and historical-key reactivation are rejected. Attempt two concurrent rotations that propose the same replacement fingerprint for separate synthetic creators; the database must allow at most one history insertion and reject the other.
7. **Interrupted rotation:** simulate a lost HTTP response only in a controlled test browser, then verify fingerprint reconciliation updates local status from the Worker response.
8. **Abuse reports:** submit a synthetic report; verify unauthorized resolution fails, review succeeds once, dismissal requires a reason, invalid status and empty/oversized notes fail, and repeated resolution creates no second event.
9. **Terminal moderation:** approve a creator and a post, then attempt ordinary rejection. Both attempts must fail and must not create additional audit events.
10. **Audit transaction integrity:** force a staging-only status-write failure and confirm the corresponding audit insert rolls back with it.

Record the Worker version, staging database name, migration state, test timestamp and pass/fail results. Do not record bearer tokens, private keys or personal data in the report.

## 5. Explicitly out of scope

- No production D1 migration or Worker deployment.
- No GitHub Pages configuration or deployment.
- No use of production creator accounts or credentials.
- No assertion that the shared moderator token identifies an individual. Individual moderator accounts and MFA remain outstanding.
- No claim of real-world handle, trademark or legal identity verification from an ECDSA signature.
- No claim of lost-key recovery; key rotation requires the currently enrolled private key.

## Exit criteria

Staging verification is complete only when all ten integration scenarios pass against the separately deployed staging Worker and D1 database, schema inspection is clean, and no production resources were touched. A code-level CI pass alone does not satisfy this exit criterion.
