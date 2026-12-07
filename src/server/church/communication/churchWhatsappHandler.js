/**
 * Pax26 Church — inbound WhatsApp handler.
 * Called when a message arrives on a church's WhatsApp number.
 * Saves both the inbound message and the auto-reply to ChurchMessage.
 */
import { sendChurchWhatsApp } from "./whatsappAdapter";
import { getWhatsappToken } from "../tenancy/service";
import { ChurchMessageModel } from "./churchMessageModel";
import MemberModel from "../membership/memberModel";
import { VisitorModel } from "../visitors/visitorModel";
import { normalizePhone } from "../shared/i18n";

/** Try to resolve a contact name + IDs from Member/Visitor records */
async function resolveContact(churchId, contactPhone) {
  const result = { name: "", memberId: null, visitorId: null };
  if (!contactPhone) return result;

  const member = await MemberModel.findOne({ churchId, phone: contactPhone })
    .select("fullName").lean();
  if (member) { result.name = member.fullName; result.memberId = member._id; return result; }

  const visitor = await VisitorModel.findOne({ churchId, phone: contactPhone })
    .select("fullName").lean();
  if (visitor) { result.name = visitor.fullName; result.visitorId = visitor._id; return result; }

  return result;
}

export async function handleChurchIncomingWhatsApp(payload, church) {
  try {
    const value   = payload?.entry?.[0]?.changes?.[0]?.value;
    const message = value?.messages?.[0];
    if (!message?.from) return;

    const churchId      = String(church._id);
    const rawFrom       = message.from;
    const contactPhone  = normalizePhone(rawFrom);
    const churchPhone   = normalizePhone(church.whatsapp?.displayPhone || "");

    const inboundText =
      message?.text?.body ||
      message?.image?.caption ||
      (message.type === "image" ? "[Image]" : "");

    // 1. Resolve contact identity
    const contact = await resolveContact(churchId, contactPhone);

    // 2. Save inbound message
    await ChurchMessageModel.create({
      churchId,
      direction:    "inbound",
      fromPhone:    contactPhone,
      toPhone:      churchPhone,
      contactPhone,
      contactName:  contact.name,
      memberId:     contact.memberId,
      visitorId:    contact.visitorId,
      type:         message.type === "image" ? "image" : "text",
      text:         inboundText,
      waMessageId:  message.id || "",
      status:       "received",
      isRead:       false,
      sentAt:       new Date(),
    }).catch(err => console.warn("[church-wa] save inbound failed:", err.message));

    console.log(`[church-wa] Inbound from ${contactPhone} (${contact.name || "unknown"}) to ${church.name}`);

    // 3. Send auto-reply
    const token         = getWhatsappToken(church);
    const phoneNumberId = church.whatsapp?.phoneNumberId;
    if (!token || !phoneNumberId) {
      console.warn(`[church-wa] Church ${church._id} has no WhatsApp credentials.`);
      return;
    }

    const replyText =
      `Hi${contact.name ? ` ${contact.name.split(" ")[0]}` : ""}! 👋 You've reached *${church.name}*.\n\n` +
      `A team member will get back to you shortly.\n\n` +
      `You can also visit our church page: https://pax26.com/church/${church.slug}`;

    const result = await sendChurchWhatsApp({ token, phoneNumberId, to: rawFrom, text: replyText });

    // 4. Save outbound auto-reply
    await ChurchMessageModel.create({
      churchId,
      direction:    "outbound",
      fromPhone:    churchPhone,
      toPhone:      contactPhone,
      contactPhone,
      contactName:  contact.name,
      memberId:     contact.memberId,
      visitorId:    contact.visitorId,
      type:         "text",
      text:         replyText,
      waMessageId:  result.messageId || "",
      status:       result.success ? "sent" : "failed",
      isRead:       true,  // outbound = already "seen" by staff
      sentAt:       new Date(),
    }).catch(err => console.warn("[church-wa] save outbound failed:", err.message));

    console.log(`[church-wa] Auto-reply sent: ${result.success}`);
  } catch (err) {
    console.error("[church-wa] handleChurchIncomingWhatsApp error:", err.message);
  }
}
