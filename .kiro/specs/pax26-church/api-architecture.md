# API Architecture

## Versioning & layout
- Church endpoints namespaced: `/api/church/v1/<module>/<resource>`.
- Route handlers are thin: parse → `withChurchRoute` guard → service call → response envelope.
- Business logic lives in `src/server/church/<module>/service.js`.

## Middleware chain (`withChurchRoute`)
```js
withChurchRoute(handler, { permission: 'members.view', entitlement: 'attendance' })
```
1. `connectDb()` (existing helper)
2. verify staff JWT (existing `verifyToken` extended to ChurchStaff tokens; both cookie `ChurchToken` and bearer for future mobile)
3. resolve `ctx = { churchId, staffId, role, perms }`
4. rbac check (custom role matrix from Church)
5. entitlement check (module active for this church + plan)
6. zod validation of body/query/params (schemas per module)
7. rate limit (simple per-staff counter via Mongo or Upstash, 60 req/min default)

## Response envelope (shared)
- Success: `{ success: true, data, meta? }`
- Error: `{ success: false, code, message, details? }`
- Codes: AUTH_REQUIRED, FORBIDDEN, TENANT_MISMATCH, VALIDATION_ERROR, NOT_FOUND,
  CONFLICT (duplicate), QUOTA_EXCEEDED, ENTITLEMENT_REQUIRED, RATE_LIMITED, UPSTREAM_FAILED.
- Status codes: 401, 403, 400, 404, 409, 402, 429, 502.

## Conventions
- Pagination: `?page=1&limit=25` (max 100) → meta `{page, limit, total, pages}`.
- Filtering: whitelisted fields per resource, e.g. `?status=active&department=<id>&q=<search>`.
- Sorting: `?sort=-createdAt`.
- Search: `q` full-text on defined fields.
- CORS: reuse `corsHeaders()` helper.

## Endpoint inventory (MVP)
```
POST   /api/church/v1/onboard            (public; creates church + owner staff)
POST   /api/church/v1/auth/login|refresh|logout
POST   /api/church/v1/staff/invite|accept
GET    /api/church/v1/church             (settings)
PATCH  /api/church/v1/church
GET/POST /api/church/v1/members          (?status&department&q&page)
GET/PATCH/DELETE /api/church/v1/members/:id
POST   /api/church/v1/members/import     (CSV, dedupe report)
GET    /api/church/v1/members/export
GET/POST /api/church/v1/visitors
POST   /api/church/v1/visitors/:id/convert
GET/POST /api/church/v1/followups        (+ /followups/:id/activities)
GET/POST /api/church/v1/templates
POST   /api/church/v1/broadcasts         (draft → submit → approve → send)
GET/PUT /api/church/v1/consents/:subject
GET    /api/church/v1/analytics/overview
```
All list endpoints tenant-scoped by ctx; `:id` lookups compound-filtered by churchId.

## Public portal API (unauthenticated, safe fields only)
```
GET /api/church/v1/public/[slug]/profile|events|sermons
POST /api/church/v1/public/[slug]/visitor-register   (rate-limited, captcha-ready)
```

## Webhooks
- Reuse `/api/webhooks/automation` (WhatsApp): extend tenant resolution to Church by
  phoneNumberId (Church lookup first, legacy User fallback). Verify signature, ack fast,
  process in `after()`.
- New `/api/webhooks/flutterwave-church`: same verif-hash + idempotency + amount-tamper
  pattern, credited to ChurchSubscription.

## Provider adapters (integration boundaries)
- `shared/whatsapp/adapter.js`: `sendText`, `sendTemplate`, `getTemplateStatus` — wraps
  Cloud API; takes explicit `{token, phoneNumberId}` (removes the current User-DB lookup coupling).
- `shared/payments/flutterwave.js`: `initiate`, `verify`, `webhookVerify`.
- `shared/ai/provider.js`: consolidated Groq→Mistral (and optional Gemini) chain with
  usage metering; interfaces: `complete({tenant, purpose, messages, schema?})`.

## Future integrations (design-ready, not built)
Email (nodemailer, present), SMS, YouTube/Facebook/Instagram, React Native/Expo via bearer tokens.
