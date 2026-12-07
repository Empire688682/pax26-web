# Pax26 Church — server modules

Multi-tenant church management product, isolated inside the Pax26 monolith.
See `.kiro/specs/pax26-church/` for the full architecture.

## Layout
```
src/server/church/
  shared/          responses, crypto (AES-256-GCM), rbac, withChurchRoute middleware
  tenancy/         Church (tenant), ChurchStaff, AuditLog models + services
  (Phase 2+)      membership/, visitors/, followup/, communication/, jobs/ ...
```

## Rules
1. Church code never imports from `@/app/ults/models` or seller/service modules.
2. Every church-scoped query goes through a repo/service that filters by `churchId`.
3. Church staff are a **separate identity** (own collection, secret, cookie) —
   they never appear in Pax26 `User` listings.
4. All new endpoints: zod validation + `ok()/fail()` envelope + `withChurchRoute`.

## Env vars (added to .env)
- `CHURCH_SECRET_KEY` — JWT signing secret for church staff tokens
- `CHURCH_ENC_KEY` — 32-byte hex key for encrypting WhatsApp tokens at rest
- `PLATFORM_ADMIN_KEY` — header key for platform-admin quota override API

## API (v1)
- POST `/api/church/v1/onboard` — self-service church + owner creation
- POST `/api/church/v1/auth/login|logout|invite|accept`
- GET/PATCH `/api/church/v1/church` — settings (whitelisted fields)
- GET/PATCH `/api/church/v1/staff`
- POST `/api/church/v1/platform/overrides` — platform super admin only
  (e.g. +500 WhatsApp messages for a specific church like the founder's)

## Free tier (Starter)
100 members · 1 staff · 100 WhatsApp messages/month · 3 departments · 1 campus.
Platform-admin overrides stack on top (`Church.subscription.overrides`), all grants audit-logged.
