# Multi-Tenancy Strategy

## Model
Shared database, shared collections, tenant discriminator `churchId` on every church-scoped
document. No database-per-tenant at this stage. Rationale: single MongoDB deployment, single
Vercel app, cost efficiency; migration to dedicated clusters later only for enterprise
customers, because all access already flows through the tenant-aware repository layer.

## Tenant Entity
- `Church` collection: `_id`, `slug` (unique, reuse SellerProfile slug pattern), name, profile,
  branding, timezone, settings, `modules` (feature flags), `subscription` state.
- Church WhatsApp credentials: `Church.whatsapp` mirrors the existing `User.whatsapp` shape
  (accessToken, wabaId, phoneNumberId, displayPhone) so webhook routing logic generalizes.

## Isolation layers
1. **Repository layer** (mandatory): every church collection model includes `churchId`
   (indexed). All reads/writes go through `src/server/church/<module>/repo.js` which always
   scopes by `churchId` resolved from the request. No route may query a church model directly
   with a caller-supplied churchId without `assertChurchAccess`.
2. **API layer**: `withChurchRoute(handler, { permission })` middleware resolves
   `staff.churchId` + `staff.role` from JWT, verifies permission, injects `ctx = { churchId, staffId, role }`.
3. **Background jobs**: every job payload carries `churchId`; handlers re-verify it; job
   queues are namespaced `church:<churchId>:<job>`.
4. **Webhooks**: WhatsApp webhook resolves tenant by `phoneNumberId` → `Church.whatsapp.phoneNumberId`
   (same as current User resolution, new lookup order: Church first, then User for legacy product).
5. **AI**: prompts built per-tenant; context retrieval (RAG) filtered by `churchId`; a
   `tenantGuard` denies any cross-tenant document in retrieval results.

## Uniqueness / duplication
- Compound unique indexes scoped per tenant, e.g.
  `{ churchId: 1, phone: 1 }` unique on Member; `{ churchId: 1, slug: 1 }` on public pages.
- Duplicate detection on import: fuzzy match (normalized phone + name) within church only.

## Upgrade path (future, not built now)
- Enterprise: dedicated MongoDB database per church, same connection factory keyed by `Church.dbOverride`.
- White-label: `Church.branding` + custom domain middleware mapping Host → churchId.

## Isolation test suite (required before pilot)
1. Staff of Church A requesting Church B member id → 404 (not 403 — no existence leak).
2. Webhook for Church B number never resolves to Church A.
3. Broadcast segment query cannot include members of other churches.
4. AI retrieval cannot surface another church's sermons (injected test).
5. Job retry for a deleted church no-ops.
