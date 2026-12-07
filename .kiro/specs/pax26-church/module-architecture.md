# Module Architecture

Common shape per module at `src/server/church/<module>/`:
`model.js` · `repo.js` · `service.js` · `index.js` (public interface) · `events.js` · `permissions.js`.

## 1. tenancy (platform core)
- Purpose: Church (tenant) CRUD, onboarding, settings, module flags, branding, campuses.
- Data: Church, Campus. Owns tenant identity.
- Permissions: platform-admin vs church roles.
- Deps: none. Used by: everything.

## 2. identity (platform core)
- ChurchStaff accounts, custom roles, permission sets, invite/accept (clone of Staff invite
  flow with 72h crypto token), sessions via existing JWT helper (claims: staffId, churchId, role).
- Deps: tenancy. Note: church staff are a SEPARATE identity from Pax26 `User` (decision D2).

## 3. rbac (platform core)
- Role→permission matrix, module/action granularity, sensitive-context restrictions
  (pastoral, welfare, finance), custom roles per church (permission subset, never superset of owner).

## 4. billing (platform core)
- Church plans, subscription lifecycle, entitlements, payment records.
- Adapters: Flutterwave (webhook verified, idempotent — copy the wallet webhook pattern).

## 5. membership
- Member profiles, households, lifecycle, notes (restricted), history, import/export, dedupe.
- Emits: MEMBER_STATUS_CHANGED. Deps: tenancy, rbac.

## 6. visitors
- Visitor records, registration (manual/form/QR), consent, visit history, conversion → membership.
- Emits: NEW_VISITOR, VISITOR_CONVERTED. Deps: membership, communication.

## 7. followup
- Assignments, task schedules, activity logs, templates, overdue escalation.
- Driven by NEW_VISITOR + cron sweep. Deps: visitors, membership, jobs.

## 8. communication
- Channels: whatsapp (adapter over existing Cloud API helper, generalized to accept
  explicit token/phoneId), future email (nodemailer exists) / SMS adapters.
- Templates, segmentation, broadcast approval, delivery tracking, opt-out, consent enforcement.
- Emits: BROADCAST_APPROVED. Deps: tenancy, membership, billing (message quota).

## 9. attendance
- Service sessions, check-in (QR + manual), dedupe, reports. Deps: membership, events(optional).

## 10. departments
- Departments, leadership, memberships (member ↔ dept many-to-many), volunteer rosters,
  duty tasks. Deps: membership, rbac.

## 11. events
- Event CRUD, registration, QR tickets, reminders, feedback. Deps: membership, communication, jobs.

## 12. pastoral (Phase 4)
- Prayer requests (confidential), appointments, welfare requests, cases, restricted notes.
- Hard rule: excluded from general dashboards, broadcasts, AI retrieval, and exports without
  `pastoral.view` permission. Audit-logged access.

## 13. sermons (Phase 4)
- Sermon records, transcripts, summaries, categorization; RAG ingestion pipeline for AI
  search (tenant-scoped vector store, e.g. MongoDB Atlas Search or simple text index first).

## 14. media (Phase 5)
- Content calendar, tasks, approvals, asset library (Cloudinary — dep already present).

## 15. finance (Phase 5, optional module)
- Income/expense/giving records, budgets, reports. Restricted role. No payment processing
  in MVP; records only.

## 16. analytics (shared)
- Cross-module metrics aggregation, role/tenant-scoped. Reads module interfaces only.

## 17. ai (shared)
- Provider abstraction (consolidates existing duplicated Groq/Mistral chains),
  tenant config, usage metering, prompt templates, human-approval gating.
  Capabilities: follow-up message drafting, sermon summarization, announcement drafting,
  NL search over authorized church documents. Guardrails per requirements NFR-7.

## 18. jobs/automation (shared)
- QStash dispatcher, workflow definitions, idempotent handlers, execution logs, manual replay.

## Dependency map
```mermaid
flowchart TD
  tenancy --> identity --> rbac
  tenancy --> billing
  rbac --> membership
  membership --> visitors --> followup
  membership --> communication
  membership --> attendance
  membership --> departments
  events --> communication
  pastoral[Module 12] --> membership
  sermons[Module 13] --> ai
  analytics --> membership & visitors & attendance & communication
  jobs --> all[all modules via events]
```
