/**
 * Pax26 Church — inbound WhatsApp handler.
 *
 * Called from the existing webhook only when the phoneNumberId resolves
 * to a Church (not a Pax26 seller/automation User).
 *
 * Phase 1 scope (pilot):
 *   - Saves the inbound message to a simple log.
 *   - Auto-replies with a configurable welcome/holding message.
 *   - Does NOT run an AI agent autonomously (guardrail).
 *
 * Future scope:
 *   - AI-assisted replies with human-in-the-loop.
 *   - Visitor self-registration via WhatsApp.
 *   - Keyword-based prayer request capture.
 */
import { sendChurchWhatsApp } from "./whatsappAdapter";
import { getWhatsappToken } from "../tenancy/service";

export async function handleChurchIncomingWhatsApp(payload, church) {
  try {
    const value   = payload?.entry?.[0]?.changes?.[0]?.value;
    const message = value?.messages?.[0];
    if (!message?.from) return;

    const to           = message.from;
    const token        = getWhatsappToken(church);
    const phoneNumberId = church.whatsapp?.phoneNumberId;

    if (!token || !phoneNumberId) {
      console.warn(`[church-wa] Church ${church._id} has no WhatsApp credentials.`);
      return;
    }

    const inbound = message?.text?.body || "";
    console.log(`[church-wa] Inbound from ${to} to church ${church.name}: "${inbound.slice(0, 100)}"`);

    // Send a holding reply (session-window, plain text — no template needed within 24h)
    const replyText =
      `Hi! 👋 You've reached *${church.name}*.\n\n` +
      `A team member will get back to you shortly.\n\n` +
      `You can also visit our church page: https://pax26.com/church/${church.slug}`;

    const result = await sendChurchWhatsApp({ token, phoneNumberId, to, text: replyText });
    console.log(`[church-wa] Auto-reply sent: success=${result.success}`);
  } catch (err) {
    console.error("[church-wa] handleChurchIncomingWhatsApp error:", err.message);
  }
}
