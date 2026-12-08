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
export async function sendChurchWhatsApp({ token, phoneNumberId, to, text, imageUrl, caption, templateName, templateParams, templateComponents, templateHeader }) {
  console.log("[church-wa] sendChurchWhatsApp called — to:", to, "phoneNumberId:", phoneNumberId, "tokenPresent:", !!token, "type:", templateName ? "template" : imageUrl ? "image" : "text");

  if (!token || !phoneNumberId || !to) {
    console.error("[church-wa] ABORTED — missing credentials. token:", !!token, "phoneNumberId:", !!phoneNumberId, "to:", !!to);
    return { success: false, error: "Missing credentials (token, phoneNumberId, or recipient)." };
  }

  // ── Build payload based on message type ──────────────────
  let payload;
  if (templateName) {
    // APPROVED Meta template (required for out-of-session/marketing).
    // hello_world is registered under en_US; custom templates use en.
    const langCode = templateName === "hello_world" ? "en_US" : "en";

    // Build components array based on which parts of the template have {{1}}.
    // templateComponents: "none" | "body" | "header_and_body"
    let components;
    if (templateParams?.length && templateComponents !== "none") {
      const bodyParam  = { type: "text", text: String(templateParams[0]) };
      const headerParam = { type: "text", text: String(templateHeader || templateParams[0]) };
      if (templateComponents === "header_and_body") {
        components = [
          { type: "header", parameters: [headerParam] },
          { type: "body",   parameters: [bodyParam] },
        ];
      } else {
        // body only
        components = [{ type: "body", parameters: [bodyParam] }];
      }
    }

    console.log("[church-wa] template components mode:", templateComponents, "params:", templateParams);
    payload = {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: templateName,
        language: { code: langCode },
        ...(components && { components }),
      },
    };
  } else if (imageUrl) {
    payload = { messaging_product: "whatsapp", to, type: "image", image: { link: imageUrl, ...(caption ? { caption } : {}) } };
  } else {
    // Plain text — ONLY valid within the 24h customer-service window
    payload = { messaging_product: "whatsapp", to, type: "text", text: { body: text } };
  }

  try {
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`;
    console.log("[church-wa] POST", url, "payload:", JSON.stringify(payload));
    const response = await axios.post(
      url,
      payload,
      { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, timeout: 10000 },
    );
    const messageId = response.data?.messages?.[0]?.id;
    console.log("[church-wa] send SUCCESS — to:", to, "messageId:", messageId, "responseData:", JSON.stringify(response.data));
    return { success: true, messageId };
  } catch (err) {
    const errData = err.response?.data || err.message;
    console.error("[church-wa] send FAILED — to:", to, "status:", err.response?.status, "error:", JSON.stringify(errData));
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
