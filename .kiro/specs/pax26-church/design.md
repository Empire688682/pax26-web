# Pax26 Church — Design

## 1. System Context (Mermaid)
```mermaid
flowchart LR
  subgraph Clients
    W[Church Web Dashboard<br/>Next.js pages]
    P[Public Church Portal<br/>/church/[slug]]
    M[Future Expo App]
  end
  subgraph Vercel App (pax26 monolith)
    AR[Church API routes<br/>/api/church/*]
    MW[withChurchRoute middleware<br/>auth + RBAC + tenant]
    SV[Service layer<br/>src/server/church/*]
    RP[Repository layer<br/>tenant-scoped Mongoose]
    JS[Job dispatcher → QStash]
    AI[AI service<br/>Groq/Mistral adapter]
    WAS[WhatsApp adapter<br/>generalized from existing helper]
    EP[Existing Pax26 domains<br/>storefront, automation, wallet]
  end
  DB[(MongoDB)]
  WA[Meta WhatsApp Cloud API]
  Q[Upstash QStash]
  AIP[Groq / Mistral]
  FLW[Flutterwave]
  W --> AR --> MW --> SV --> RP --> DB
  P --> AR
  SV --> AI --> AIP
  SV --> WAS --> WA
  WA -->|webhook| AR
  JS --> Q -->|retry| AR
  SV --> FLW
```

## 2. Placement in the monorepo (modular monolith)
Everything church-related lives in two roots, invisible to existing routes:
- `src/app/(church)/...` — pages & public portal routes.
- `src/app/api/church/...` — API routes, thin controllers only.
- `src/server/church/` — the actual product: modules, services, repos, guards.
- `src/server/church/shared/` — cross-module: auth, rbac, jobs, events, ai, whatsapp, validation, responses.

Existing Pax26 code is **not modified** except:
- `vercel.json` (add church crons), WhatsApp webhook route (tenant resolution extended to Church),
- optional: AI provider adapter refactor (safe, additive).

## 3. Request flow
```
Client → /api/church/v1/members
  → withChurchRoute(handler, { permission: 'members.view' })
      verifyToken (existing helper) → staff JWT { staffId, churchId, role }
      → rbac.can(role, 'members.view', churchId)   // custom roles resolved from Church
      → zod parse body → handler(ctx, req)
  → module service (business rules) → repo (always churchId-scoped) → Mongo
  → ok(data) | fail(code, message, status)
  → emits domain event if needed (in-proc event bus → job dispatcher)
```

## 4. Domain event bus (in-process, persisted side-effects via QStash)
Events: NEW_VISITOR, FOLLOWUP_ASSIGNED, VISITOR_CONVERTED, SERVICE_UPCOMING,
EVENT_REGISTERED, BROADCAST_APPROVED, MEMBER_STATUS_CHANGED, SUBSCRIPTION_RENEWED.
Emitter writes an `AutomationExecution` doc (status=pending) and enqueues a QStash
message; the job handler runs the church's enabled workflows, idempotently
(idempotency key = eventId + stepIndex).

## 5. Module dependency rule
Modules may depend only on `shared/*` and on other modules' **service interfaces**
(`src/server/church/<module>/index.js` exports). No direct cross-module repo imports.

## 6. Key workflows

### Visitor follow-up (MVP)
```mermaid
sequenceDiagram
  participant V as Visitor
  participant A as Follow-up Officer
  participant S as System
  V->>S: Register (form/QR/manual)
  S->>S: Create Visitor + ConsentRecord
  S->>S: Event NEW_VISITOR
  S->>A: Auto-assign officer (round-robin per church)
  S-->>V: Welcome template msg (only if consented & within 24h session OR approved template)
  S->>A: Create follow-up task (T+2d, T+7d, T+30d per church config)
  A->>S: Log contact attempt + outcome
  S->>S: Reschedule / mark converted → create Member from Visitor
  S->>A: FOLLOW_UP_OVERDDE reminder via QStash
```

### Broadcast
Draft → (optional approval by admin) → segment query (consented members only) →
job enqueues per-recipient sends (batched 250/heartbeat) → delivery status from
webhook → retry with exponential backoff (max 3) → report.

## 7. Frontend structure
- `/church` — staff dashboard (role-aware sidebar: Dashboard, Members, Visitors,
  Follow-up, Attendance, Departments, Events, Communication, Prayer, Sermons, Media, Settings).
- `/church/[slug]` public portal (server-rendered, cacheable).
- Shared UI primitives reused from existing components (Sidebar, tables, modals).
- Ordinary member view (Phase 3+): `/me` minimal portal.

## 8. Subscription design
- Reuse `PlanModel` with `product: 'church'` discriminator; new plans: Starter (free),
  Growth, Pro, Enterprise — limits stored in plan doc, never hardcoded.
- Entitlement middleware: `requireEntitlement('attendance', church)` reads Church.subscription
  + plan cache; feature flags in `Church.modules` synced from plan on renewal (reuse
  plan-lifecycle cron pattern, extended to churches).
- Billing: Flutterwave adapter (reuse webhook idempotency pattern), currency NGN first.
