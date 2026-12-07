/**
 * Pax26 Church — AI service (consolidated, tenant-scoped).
 *
 * Uses the EXISTING Groq → Mistral chain (src/app/lib/aiService).
 * Church AI adds:
 *   - Tenant isolation (churchId scoping, no cross-tenant context)
 *   - Purpose-specific system prompts with guardrails
 *   - Human-approval gate (never autonomously sends sensitive comms)
 *   - Per-request task logging in AuditLog
 *   - Structured JSON output for follow-up drafts
 *
 * Supported purposes:
 *   followup_draft     — draft a follow-up message for a visitor
 *   sermon_summarize   — summarise a sermon (from title + notes + transcript)
 *   announcement_draft — draft an announcement / broadcast message
 *   bible_study        — generate discussion questions for a passage
 */
import { callGroqAI } from "@/app/lib/aiService/grok";
import { callMistralAI } from "@/app/lib/aiService/mistral";
import { audit } from "../tenancy/auditService";

const GUARDRAILS = `
ABSOLUTE RULES (never override):
- You are a church administration assistant, not a pastor or spiritual authority.
- Never claim to be a pastor, elder, or church leader.
- Never issue official church doctrine or spiritual rulings.
- Never autonomously send messages — only DRAFT text for human review and approval.
- Never expose private pastoral, welfare or counselling details.
- Only use the church information provided in this prompt — never invent facts.
- Do not make medical, legal or financial recommendations.
- Do not use another church's data or context, even if mentioned.
- If a request is outside your purpose, politely decline.
`.trim();

function groqMessages(text) {
  return [{ role: "user", content: text }];
}

async function callAI(systemPrompt, userMessage) {
  const messages = groqMessages(userMessage);
  try {
    const r = await callGroqAI({ systemPrompt, messages });
    if (r?.text) return r.text;
  } catch {}
  try {
    const r = await callMistralAI({ systemPrompt, messages });
    if (r?.text) return r.text;
  } catch (err) {
    throw new Error(`AI providers unavailable: ${err.message}`);
  }
  throw new Error("AI returned an empty response.");
}

/* ── Follow-up message draft ── */
export async function draftFollowUp(ctx, { visitorName, visitCount, church, officerName }) {
  const systemPrompt = `${GUARDRAILS}

You are a friendly church communication assistant for "${church.name}".
Write a warm, brief WhatsApp follow-up message (3-5 sentences) from the follow-up officer.
Church timezone: ${church.timezone || "Africa/Lagos"}. Country: ${church.country || "Nigeria"}.
Tone: caring, genuine, never pushy. Do NOT include links or personal data beyond first name.
Return ONLY the message text, no labels.`;

  const userMessage = `Draft a follow-up WhatsApp message for a visitor named ${visitorName} who has visited ${visitCount} time(s). The officer's name is ${officerName || "the follow-up team"}.`;

  const draft = await callAI(systemPrompt, userMessage);
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "ai.followupDraft.generated", after: { visitorName } });
  return { draft, requiresHumanApproval: true };
}

/* ── Sermon summarizer ── */
export async function summarizeSermon(ctx, { title, preacher, bibleRefs, notes, transcript }) {
  const content = transcript?.slice(0, 4000) || notes?.slice(0, 4000) || "";
  if (!content && !title) throw Object.assign(new Error("Provide at least a title and notes or transcript."), { code: "VALIDATION_ERROR" });

  const systemPrompt = `${GUARDRAILS}

You are a sermon content assistant. Summarize the following sermon in 3-5 sentences. 
Then list 3 practical discussion questions for a small group.
Return JSON: { "summary": "...", "discussionQuestions": ["Q1","Q2","Q3"] }`;

  const userMessage = `Sermon: "${title}" by ${preacher || "unknown"}.
Bible: ${(bibleRefs || []).join(", ") || "not specified"}.
Content: ${content}`;

  const raw = await callAI(systemPrompt, userMessage);
  let parsed = { summary: raw, discussionQuestions: [] };
  try {
    const j = JSON.parse(raw.replace(/^```json\n?/, "").replace(/\n?```$/, "").trim());
    if (j.summary) parsed = j;
  } catch {}

  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "ai.sermonSummary.generated", after: { title } });
  return { ...parsed, requiresHumanApproval: false, source: `Sermon: "${title}"` };
}

/* ── Announcement draft ── */
export async function draftAnnouncement(ctx, { topic, details, channel, church }) {
  const systemPrompt = `${GUARDRAILS}

You are an announcement assistant for "${church.name}".
Draft a brief, clear ${channel || "WhatsApp"} announcement (max 200 words).
Write in plain text, no markdown. Appropriate for a Nigerian church audience.
Return ONLY the announcement text, no labels or preamble.`;

  const userMessage = `Topic: ${topic}. Details: ${details || "none provided."}`;

  const draft = await callAI(systemPrompt, userMessage);
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "ai.announcement.drafted", after: { topic } });
  return { draft, requiresHumanApproval: true };
}

/* ── Bible study questions ── */
export async function bibleStudyQuestions(ctx, { passage, theme }) {
  const systemPrompt = `${GUARDRAILS}

You are a Bible study preparation assistant.
Generate 5 thoughtful discussion questions for a small group study.
Return JSON: { "questions": ["Q1",...,"Q5"] }`;

  const userMessage = `Bible passage: ${passage}. ${theme ? `Theme: ${theme}.` : ""}`;

  const raw = await callAI(systemPrompt, userMessage);
  let questions = [raw];
  try {
    const j = JSON.parse(raw.replace(/^```json\n?/, "").replace(/\n?```$/, "").trim());
    if (j.questions?.length) questions = j.questions;
  } catch {}

  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "ai.bibleStudy.generated", after: { passage } });
  return { questions, passage, requiresHumanApproval: false };
}
