# ULTRA moderator identity — security design decision

**Status:** Proposed; not implemented  
**Scope:** Replace the prototype shared `ADMIN_TOKEN` with attributable, individually authenticated moderator sessions.  
**Compatibility:** Keep the public creator frontend static on GitHub Pages and keep the API on Cloudflare Workers + D1.

## Why this is required

The current moderation API authenticates possession of one shared bearer secret. Audit rows identify the actor as `shared-admin-token`, so they cannot reliably distinguish moderators, support individual revocation, or establish per-person accountability. The browser's endpoint-trust confirmation only reduces accidental token disclosure; it is not moderator authentication.

Do not treat a creator signing key as a moderator credential. Creator keys authorize creator-owned publishing and must remain separate from staff identity.

## Security requirements

1. Every moderation request must resolve to a stable, verified moderator subject issued by an authentication authority; never accept a caller-supplied actor name or role.
2. Require MFA at the identity provider for every moderator account. Prefer phishing-resistant WebAuthn/passkeys where supported.
3. Enforce server-side roles and least privilege (at minimum: report reviewer, content moderator, security administrator). The browser may hide controls but must not grant authority.
4. Validate issuer, audience, signature, expiry, not-before, and authorized algorithm for every session assertion. Fail closed on missing or invalid claims.
5. Do not store identity-provider passwords, private keys, client secrets, or long-lived access tokens in GitHub Pages code, local storage, D1, logs, or audit rows.
6. Audit the immutable provider subject, action, target, decision, bounded reason, timestamp, and request correlation ID. Do not use email/display name as the durable actor key.
7. Support immediate per-user revocation and role changes. Bound session lifetime and prevent replay where the chosen protocol supports it.
8. Keep moderation state change and audit insertion atomic in D1. Failed authorization or failed state transitions must create no audit event.
9. Keep public creator enrollment and publishing routes independent of moderator authentication.
10. Do not silently fall back to the shared token when identity-provider validation fails.

## Architecture decision still required

GitHub Pages is a separate origin from a Cloudflare Worker API. A static page cannot safely hold a client secret, and the current frontend intentionally omits browser credentials and refuses redirects. Therefore, do not simply add a login form or put an identity-provider secret in `platform.js`.

Before implementation, choose and provision one of these deployment patterns:

- **Protected moderation origin:** serve the moderation console from an origin protected by the chosen identity provider, with the Worker validating signed assertions server-side.
- **OIDC authorization-code flow with PKCE:** use a public browser client, exact redirect URI allowlists, state/nonce validation, short-lived tokens held only in memory, and Worker-side JWT validation. No client secret in the static site. This requires a concrete provider and callback/origin design.
- **Same-origin backend-for-frontend:** place a small session boundary in front of moderation endpoints, use Secure/HttpOnly/SameSite cookies and CSRF protection, and keep provider secrets only in Worker secrets. This requires a concrete callback and origin arrangement.

Cloudflare Access is a candidate, not an assumed choice. Its browser flow, JWT audience, custom-domain setup, GitHub Pages cross-origin behavior, and MFA policy must be validated against the selected hosting arrangement before implementation.

## Safe migration plan

1. Select the identity provider and moderation-console origin; record issuer, audience, redirect/callback origins, role mapping, MFA policy, and recovery owner as deployment configuration (never as secrets in source).
2. Implement a small server-side assertion verifier with pinned issuer/audience, strict algorithm allowlist, JWKS signature verification, bounded JWKS caching, and negative tests for wrong issuer/audience, expired token, unknown key, malformed token, and key rotation.
3. Add a moderator-principal table keyed by immutable provider subject, with role, active/revoked state, and timestamps. Do not store bearer tokens.
4. Change moderation handlers to authorize the verified principal and write its immutable subject to audit events. Preserve the existing atomic status/audit batch.
5. Add tests proving unauthenticated, revoked, wrong-role, forged-claim, expired, and replayed requests cannot mutate moderation data or create audit rows.
6. Provision a separate staging identity application and staging D1 database. Verify MFA, role revocation, session expiry, browser CORS/cookie behavior, and audit attribution.
7. Only after staging acceptance, plan a controlled production cutover. Remove `ADMIN_TOKEN` fallback entirely; never run both mechanisms as an undocumented fallback.

## Blockers before implementation

- No identity provider or moderator accounts have been selected.
- No protected moderation origin or OAuth/OIDC callback origin has been approved.
- No staging identity application or staging D1 database is available.
- Moderator role definitions and the person responsible for emergency account recovery require operator approval.

Until those decisions exist, retain the current prototype boundary, keep moderation disabled on any untrusted/public deployment, and do not invent authentication or claim individual accountability.
