/**
 * Pax26 Church — generalized WhatsApp adapter.
 *
 * Unlike the existing Pax26 helper (which looks up `User` by phoneNumberId),
 * this takes EXPLICIT credentials. That decouples it from the User model and
 * lets both church and legacy flows share the same transport.
 *
 * Usage:
 *   sendChurchWhatsApp({ token, phoneNumberId, to: "234...", text: "..." })
 *   sendChurchWhatsApp({ token, phoneNumberId, to, templateName, templateParams })
 */
import axios from "axios";

const GRAPH_VERSION = "v19.0";

/**
 * Send a WhatsApp message. Always returns { success, messageId?, error? } — never throws.
 */
export async function sendChurchWhatsApp({ token, phoneNumberId, to, text, imageUrl, caption, templateName, templateParams }) {
  if (!token || !phoneNumberId || !to) {
    return { success: false, error: "Missing credentials (token, phoneNumberId, or recipient)." };
  }

  // ── Build payload based on message type ──────────────────
  let payload;
  if (templateName) {
    // APPROVED Meta template (required for out-of-session/marketing)
    payload = {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: templateName,
        language: { code: "en" },
        components: templateParams?.length
          ? [{ type: "body", parameters: templateParams.map((p) => ({ type: "text", text: String(p) })) }]
          : undefined,
      },
    };
  } else if (imageUrl) {
    payload = { messaging_product: "whatsapp", to, type: "image", image: { link: imageUrl, ...(caption ? { caption } : {}) } };
  } else {
    // Plain text — ONLY valid within the 24h customer-service window
    payload = { messaging_product: "whatsapp", to, type: "text", text: { body: text } };
  }

  try {
    const response = await axios.post(
      `https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`,
      payload,
      { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, timeout: 10000 },
    );
    const messageId = response.data?.messages?.[0]?.id;
    return { success: true, messageId };
  } catch (err) {
    console.error("[church-wa] send failed:", err.response?.data || err.message);
    return { success: false, error: err.response?.data?.error?.message || err.message };
  }
}

/**
 * Create a message template via Meta (church branding, etc.)
 * Used by the template management UI in Phase 2.
 */
export async function createMetaTemplate({ token, wabaId, name, category, language = "en", bodyText }) {
  try {
    const response = await axios.post(
      `https://graph.facebook.com/${GRAPH_VERSION}/${wabaId}/message_templates`,
      {
        name,
        category, // "UTILITY" | "MARKETING"
        language,
        components: [{ type: "BODY", text: bodyText }],
      },
      { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, timeout: 10000 },
    );
    return { success: true, id: response.data?.id, status: response.data?.status };
  } catch (err) {
    console.error("[church-wa] template create failed:", err.response?.data || err.message);
    return { success: false, error: err.response?.data?.error?.message || err.message };
  }
}
