# Security & Privacy

## Authentication
- Reuse bcrypt + jsonwebtoken patterns; separate secret `CHURCH_SECRET_KEY` (isolate blast radius).
- Tokens: staff JWT (1d web / 30d mobile), claims {staffId, churchId, role, ver}. Token
  version bump on password change / role change (stored `ChurchStaff.tokenVersion`).
- Optional MFA (TOTP) Phase 4; recovery codes.

## Authorization
- All routes through `withChurchRoute` + rbac. Permission matrix per module/action.
- Sensitive scopes: `pastoral.view`, `welfare.view`, `finance.view`, `members.notes.view`,
  `members.export` — require explicit grant; never included in default role presets.
- AuditLog on every sensitive read (who viewed which record).

## Tenant isolation
- See multi-tenancy-strategy.md. Enforced in repository layer + automated cross-tenant test
  suite in CI before any church module ships.

## Input & transport
- zod validation on every endpoint (new code only).
- HTTPS everywhere (Vercel). No secrets in client bundles; NEXT_PUBLIC_ only for URLs.

## Secrets & encryption at rest
- Church WhatsApp accessToken + staff invite tokens: AES-256-GCM envelope with
  `CHURCH_ENC_KEY` (fixes the current plaintext token on User — church side does it right;
  optional migration for legacy User tokens later).
- Env via Vercel; never committed.

## Rate limiting & abuse
- Per-staff and per-IP rate limits (Upstash-based counter or Mongo TTL counter).
- Public visitor-registration endpoint: rate limit + honeypot + optional captcha.

## Webhooks
- Flutterwave: verif-hash + idempotency + amount match (clone of proven pattern).
- WhatsApp: verify token + signature header check + `after()` processing.
- QStash: `Receiver` signature verification (already used by plan-lifecycle).

## Files
- Cloudinary signed upload URLs; publicId allowlist per church; no direct server credentials to clients.

## Data governance (NDPA-aligned)
- Consent records immutable; per-channel opt-out honored on every send path (enforced in
  communication service, single choke point).
- Data export: staff with `members.export` can export; pastoral/finance excluded by default.
- Deletion: church suspension → 30-day grace → scheduled purge job (members, visitors,
  media; audit logs retained per policy).
- Retention: audit 24m; message delivery records 12m; consent indefinite.
- Children's info: minimal collection, no analytics profiling, restricted visibility.
- Backups: MongoDB Atlas automated snapshots (confirm current provider; if self-hosted,
  add daily dump job via QStash cron).
- No pastoral/welfare/confidential data ever used for AI training or retrieval by another tenant.

## AI safety
- Provider layer adds per-request guard: tenant context, no-doctrine prompt constraints,
  human-approval flag on sensitive templates, full AI task log (prompt version, tokens, cost).

## Known pre-existing risks (documented, out of church scope)
- Legacy `User.whatsapp.accessToken` stored plaintext.
- 365-day mobile JWTs; no refresh/rotation.
- Admin backend duplicates models (two sources of truth on one DB) — church must not
  add a third: church models live only under `src/server/church/`.
- zod unused; no central error middleware in legacy code — church code establishes both.
