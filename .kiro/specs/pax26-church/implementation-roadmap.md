# Implementation Roadmap

## Phase 0 — Complete (this document set)
Repository audit done; architecture defined.

## Phase 1 — Platform Foundation (foundation for everything)
1. Scaffold `src/server/church/shared/`: responses, zod helpers, withChurchRoute, rbac, crypto.
2. Church, ChurchStaff, Campus, AuditLog models + repos + services.
3. Onboarding API + `/church` owner signup page; auth (login/invite/accept).
4. WhatsApp credential storage (encrypted) + webhook tenant resolution extension.
5. QStash dispatcher + AutomationExecution.
6. Cross-tenant isolation test harness + CI run.
7. Church settings UI (profile, branding, service schedule, staff, roles).

## Phase 2 — Church Engagement MVP (pilot with the <100-member church)
1. Membership module (CRUD, import/export, dedupe, households).
2. Visitors + consent + follow-up module (tasks, logs, overdue cron).
3. Message templates + Meta template submission flow.
4. Broadcast module (segment, approve, send, delivery tracking).
5. Dashboard (members, visitors, follow-up completion, growth).
6. Pilot onboarding: seed members, connect WhatsApp, submit templates, train staff.
7. Isolation + consent + webhook integration tests green.

## Phase 3 — Operations
Attendance (QR + manual), departments/volunteers, events, notifications, reports.

## Phase 4 — Member Care & Knowledge
Pastoral (with full access controls), sermons + transcripts, AI assistant
(follow-up drafting, sermon summarization, NL search) with usage metering.

## Phase 5 — Media & Advanced
Media workflows, content calendar, advanced analytics, finance records module.

## Phase 6 — Commercial Distribution
Self-serve onboarding polish, subscriptions + Flutterwave checkout, entitlement enforcement
on all modules, public portals, subdomains, mobile app, i18n.

## Definition of done per module
- zod-validated endpoints, tenant-scoped repos, rbac wired, audit on sensitive ops,
  cross-tenant tests, at least one integration test per workflow, docs in module folder.

## Risk register
| Risk | Mitigation |
|---|---|
| Meta template approval delay blocks broadcasts | Submit pilot templates in week 1 of Phase 2; use 24h-session replies meanwhile |
| Free-text messaging policy violations | All non-session sends go through approved templates only |
| Shared DB contention at scale | Compound indexes from day one; analytics on read-models; enterprise dedicated DB path defined |
| Staff identity confusion (Pax26 User vs ChurchStaff) | Separate tokens/cookies/secrets; clear login entry `/church/login` |
| Scope creep (11 modules) | Feature flags + phased roadmap; nothing outside phase scope merges |
| WhatsApp webhook regression for legacy product | Church lookup first with fallback; contract tests on legacy flows |
