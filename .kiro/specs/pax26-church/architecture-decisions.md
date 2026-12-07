# Architecture Decision Records

## D1 — Modular monolith inside the existing Next.js app
- Decision: church product lives in `src/server/church/` + `src/app/(church)`, same repo, same Vercel deployment.
- Alternatives: new repo/app (rejected — loses shared infra, doubles deployment cost);
  microservices (rejected — no scale or ops requirement justifies it).
- Consequences: one deploy unit; church code must be disciplined (no imports from
  legacy `ults/models` or seller modules; shared code only flows one way).

## D2 — Separate ChurchStaff identity, not Pax26 User accounts
- Decision: church staff authenticate against `ChurchStaff` with a distinct secret and cookie.
- Why: existing `User` is a consumer wallet/automation account with wallet balance, plans,
  embedded WhatsApp contacts — wrong shape for church workers and a security hazard to
  couple. The seller/staff rule "active Pax26 user cannot be staff" shows the codebase already
  treats identities as separated.
- Revisit: single sign-on across products could unify later via a platform identity service.

## D3 — Shared DB with tenant discriminator `churchId`
- Standard SaaS tradeoff; isolation enforced in repository layer + tests. DB-per-tenant only
  for enterprise tier later.

## D4 — Reuse WhatsApp Cloud API, but move to template-based church messaging
- The existing helper does free-text session replies with per-user tokens. Church broadcasts
  (out-of-session) require Meta-approved templates, so a MessageTemplate lifecycle and a
  decoupled adapter (explicit token, no User lookup) are mandatory, not optional.

## D5 — Reuse QStash; do not introduce BullMQ/Redis
- Audit found BullMQ/Redis absent (ioredis unused). Adding a Redis dependency for jobs
  contradicts "do not introduce unnecessary technologies". QStash already handles retry/schedule.

## D6 — Consolidate the duplicated AI provider chains
- Two Groq→Mistral fallback implementations exist. Church AI uses a single provider module
  with metering; legacy code can migrate to it opportunistically (no forced refactor).

## D7 — Flutterwave as sole payment provider behind an adapter
- Paystack does not exist in the repo. The PaymentProvider interface keeps a future swap/add cheap.

## D8 — zod for all new validation
- Dependency already present and unused. New modules adopt it; no rewrite of legacy routes.

## D9 — Plans & entitlements data-driven
- Extend `PlanModel` with `product:'church'`; limits enforced centrally. No hardcoded gates.

## D10 — Refuted-technology ledger (things the original prompt claimed that are NOT in the repo)
- BullMQ — not used. Upstash Redis — not used (only QStash). Paystack — absent.
- Grok/xAI — absent ("grok.js" is Groq). Gemini — present, not in primary chain.
- Firebase auth — not used. NextAuth — dead dependency. MongoDB confirmed. Mongoose confirmed.
- The admin backend is a separate Express server with duplicated models — flagged as tech debt,
  church must not depend on it.
