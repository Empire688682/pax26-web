# Integration Architecture

## WhatsApp Cloud API (primary channel)
- Current state: per-tenant token lookup by phoneNumberId against `User`; free-text replies
  inside the 24h session window; no template messaging.
- Church changes:
  1. Extract adapter: `send({ token, phoneNumberId, to, text|image })` — no DB lookup inside.
  2. Church resolves credentials from `Church.whatsapp` and passes explicitly.
  3. **Templates required for out-of-session/most broadcasts.** Add MessageTemplate lifecycle:
     draft → submit to Meta (`POST /{wabaId}/message_templates`) → track status via
     template status webhook → approved → usable. First-use template approval takes time;
     MVP ships with 3–5 pre-drafted church templates (welcome, follow-up reminder, event
     reminder) submitted during pilot onboarding.
  4. Webhook `/api/webhooks/automation`: resolve tenant order = Church → User (legacy).
- Limits respected: marketing/Utility category rules, per-recipient consent, quality rating.

## AI providers
- Consolidate the two existing Groq→Mistral chains (`aiProvider.js`, `triggerAIResponse`)
  into `shared/ai/provider.js` with: model config table, fallback order, 6s timeout,
  token/cost metering per church, structured-output mode (JSON schema) for follow-up
  drafting and sermon summarization.
- Gemini stays available as third option. No xAI/Grok (does not exist in repo).
- RAG: Phase 4 — sermon transcripts indexed per church (Mongo text index first; Atlas
  Vector Search upgrade path). Retrieval filtered by churchId + published flag.

## Jobs & scheduling (QStash)
- Dispatcher wraps `Client.publishJSON({ url, body: {churchId, eventId, idempotencyKey} })`.
- Handlers: idempotency check on AutomationExecution.idempotencyKey before any write.
- Crons (vercel.json additions):
  - `/api/church/cron/followup-overdue` (hourly — can reuse the existing QStash hourly
    schedule pattern instead)
  - `/api/church/cron/broadcasts` (minute-level dispatch for scheduled broadcasts)
  - `/api/church/cron/subscription-lifecycle` (daily; mirror of plan-lifecycle for churches)
- Retry: QStash native retries + step-level backoff; dead executions visible in admin UI.

## Payments (Flutterwave)
- Adapter: initiate (plan purchase), webhook (`/api/webhooks/flutterwave-church`), verify.
- Wallet-funding flow reused conceptually but church plans are direct-charge
  (subscription payment reference `CHURCH-SUB-<plan>-<ts>`).

## Email (nodemailer — present)
- Staff invites, receipts, escalation notifications via existing transactional email service pattern.

## Media (Cloudinary — present)
- Signed uploads, per-church folder `churches/<churchId>/`.

## Future adapters (interfaces defined now, implemented later)
- Paystack: `PaymentProvider` interface (initiate/verify/webhook) — Flutterwave first implementation.
- SMS (Termii/Twilio), YouTube publish, Facebook/Instagram, external accounting export (CSV).
- Expo mobile app: consumes `/api/church/v1/*` with bearer JWT; no new backend needed.
