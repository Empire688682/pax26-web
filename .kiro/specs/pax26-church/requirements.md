# Pax26 Church — Requirements

## 1. Product Summary
Pax26 Church is a multi-tenant church management and engagement SaaS, built as a separate
product domain inside the existing Pax26 Next.js monolith (modular monolith). First deployment
target: one church, <100 members. Architecture target: thousands of churches.

## 2. Verified Codebase Facts (Phase 0 audit)
- Runtime: Next.js 15.5.7 (App Router, JS), React 18, Mongoose 8. Deployment: Vercel (crons in `vercel.json`).
- Auth: custom JWT (`verifyToken` helper, httpOnly cookie / bearer). NextAuth & Firebase deps unused for auth.
- WhatsApp: Meta Cloud API v19.0, per-tenant token on `User.whatsapp.accessToken`, webhook at `/api/webhooks/automation`, session (free-text) messaging only — **no template messaging implemented**.
- AI: Groq (llama-3.1-8b/70b, gpt-oss-120b, mixtral) → Mistral fallback. Gemini code exists but unused. No xAI/Grok.
- Jobs: QStash (`@upstash/qstash`) + 2 Vercel crons + a QStash schedule script. **No BullMQ/Redis usage.**
- Payments: Flutterwave only (verif-hash webhook, idempotent, amount tamper check). Plan subscriptions via wallet debit. No Paystack.
- Tenancy today: tenant = User; `StaffModel.ownerId`, `SellerProfile.slug`, `PlanModel` catalog are the reuse patterns.
- Validation: zod present but never imported; hand-rolled checks. No shared response/error factory.

## 3. Functional Requirements (by priority)

### MVP (Phase 2 pilot)
- FR-1 Church registration & onboarding (self-service, unique church slug).
- FR-2 Church staff accounts with roles (owner, admin, follow-up officer, department head, member-portal user) and invitation flow (reuse Staff invite pattern).
- FR-3 Member directory: profiles, lifecycle status (visitor → new → active → inactive → transferred → archived), household links, departments, campus, search, import/export, duplicate detection.
- FR-4 Visitor registration: manual entry, digital form, QR check-in link; consent tracking.
- FR-5 Visitor follow-up: assignment, task scheduling, activity log, status, overdue escalation, visitor→member conversion.
- FR-6 WhatsApp communication: individual sends, broadcasts to consented segments, delivery tracking, opt-out. Must use approved templates for out-of-session messages (new capability — see risks).
- FR-7 Church dashboard: attendance trend, visitors, follow-up completion, membership growth.

### Phase 3
- FR-8 Attendance (sessions, QR/manual check-in, per-campus/department reports, duplicate prevention).
- FR-9 Departments & volunteers (multi-department membership, rosters, duty assignments).
- FR-10 Events (registration, QR tickets, reminders, feedback).

### Phase 4
- FR-11 Prayer requests & pastoral care (confidential, restricted access, case management).
- FR-12 Sermon library (metadata, media links, transcripts, search).
- FR-13 AI sermon/communication assistant (human-reviewed outputs only).

### Phase 5–6
- FR-14 Media workflows, content calendar.
- FR-15 Finance module (optional, restricted).
- FR-16 Subscription tiers, billing via Flutterwave adapter, plan entitlements.
- FR-17 Public church portal (`/church/[slug]`), future custom domains.

## 4. Non-Functional Requirements
- NFR-1 Tenant isolation: every church-scoped query filtered by `churchId`; verified by automated cross-tenant tests.
- NFR-2 RBAC enforced server-side on every church API route.
- NFR-3 All new routes use zod validation and a shared response envelope.
- NFR-4 Jobs idempotent, tenant-aware, retried via QStash.
- NFR-5 Mobile-first UI, low-bandwidth friendly, NG phone/timezone handling, church timezone stored per tenant.
- NFR-6 NDPA-aligned privacy: consent records, data export/deletion, restricted pastoral/financial data.
- NFR-7 AI guardrails: no autonomous sensitive sends, no doctrine, no cross-tenant data leakage, human approval for sensitive drafts.

## 5. Out of Scope (MVP)
Microservices, database-per-tenant, iOS/Android apps, custom domains, white-label,
Paystack, finance/payment processing, WhatsApp group messaging (not supported by Meta API).

## 6. Resolved Decisions (owner-approved)
- Q1 **Resolved:** Church staff are a brand-new `ChurchStaff` identity — completely separate
  collection, separate secret, separate cookie. Pax26 admin listing `User`s will never see
  church staff (no `userType` tagging needed; they simply are not Users).
- Q2 **Resolved:** Pilot church will use its own WhatsApp Business number.
- Q3 **Resolved:** Free tier = 100 members, 1 staff, 100 WhatsApp messages/month, PLUS a
  platform-admin quota-override mechanism: per-church bonus grants
  (e.g. +500 messages, extra staff seats) grantable by the platform super admin —
  e.g. for the founder's own church. Overrides live on the Church doc, are audit-logged,
  and apply on top of plan limits.
