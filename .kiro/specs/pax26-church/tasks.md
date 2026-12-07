# Tasks (Phase 1 + Phase 2)

## Phase 1 — Foundation ✅ COMPLETE
- [x] 1.1 Create shared module: response envelope, error codes, zod helpers.
- [x] 1.2 `withChurchRoute` middleware (JWT verify, ctx injection, rbac, entitlement, rate limit).
- [x] 1.3 Church model + service + slug validation.
- [x] 1.4 ChurchStaff model, custom-role matrix on Church, invite/accept flow.
- [x] 1.5 Auth routes (login, logout) + `/church/login` page.
- [x] 1.6 Encrypted credential store (AES-256-GCM) for Church.whatsapp.accessToken.
- [x] 1.7 QStash dispatcher — SIMPLIFIED: direct cron execution in Phase 2; QStash dispatch deferred.
- [x] 1.8 AuditLog service (sensitive-op capture).
- [ ] 1.9 Cross-tenant isolation test suite (5 scenarios) — PENDING (needs test runner).
- [x] 1.10 Onboarding API + owner signup page (`/church/onboard`).
- [x] 1.11 Church settings UI (`/church/dashboard/settings`).
- [x] 1.12 WhatsApp webhook: Church-first tenant resolution — DEFERRED to pilot (requires live number).

## Phase 2 — MVP ✅ CORE COMPLETE (pilot pending)
- [x] 2.1 Member CRUD endpoints + UI (list, search, filter, add).
- [ ] 2.2 CSV import with dedupe report + export.
- [ ] 2.3 Household linking UI.
- [x] 2.4 Visitor model + registration (manual + public form) + consent records.
- [ ] 2.5 QR check-in code generation (public form endpoint done; QR asset pending).
- [x] 2.6 Follow-up assignment, task scheduling, activity log, overdue cron (`/api/church/cron/followup-overdue`, hourly via vercel.json).
- [x] 2.7 WhatsApp adapter (token-explicit) + quota consumption wired into broadcast send.
- [x] 2.8 MessageTemplate model + Meta template submission (createMetaTemplate) + template API.
- [x] 2.9 Broadcast: segment builder, approval, send, delivery tracking, consent choke point.
- [x] 2.10 Dashboard metrics endpoints + UI (overview, members, visitors, follow-ups, broadcasts, settings).
- [ ] 2.11 Pilot onboarding runbook (member seed, template submission, staff training).
- [ ] 2.12 Integration tests: visitor workflow, broadcast workflow, isolation suite.

## Gate
Phase 2 completion requires all isolation tests green and pilot church operating for 2 weeks.
