/**
 * GET  /api/church/v1/inbox/:phone — thread for one contact
 * POST /api/church/v1/inbox/:phone — send a reply to this contact
 * PATCH /api/church/v1/inbox/:phone — mark all inbound as read
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { ChurchMessageModel } from "@/server/church/communication/churchMessageModel";
import ChurchModel from "@/server/church/tenancy/churchModel";
import { sendChurchWhatsApp } from "@/server/church/communication/whatsappAdapter";
import { getWhatsappToken } from "@/server/church/tenancy/service";
import { normalizePhone } from "@/server/church/shared/i18n";
import { audit } from "@/server/church/tenancy/auditService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req, { params }) => {
  const contactPhone = decodeURIComponent(params.phone);
  const page  = Number(new URL(req.url).searchParams.get("page"))  || 1;
  const limit = 50;

  const [messages, total] = await Promise.all([
    ChurchMessageModel.find({ churchId: ctx.churchId, contactPhone })
      .sort({ sentAt: -1 }).skip((page-1)*limit).limit(limit).lean(),
    ChurchMessageModel.countDocuments({ churchId: ctx.churchId, contactPhone }),
  ]);

  return ok({
    messages: messages.reverse(), // chronological for display
    total,
    page,
    contactPhone,
    contactName: messages[0]?.contactName || "",
  });
}, { permission: "members.view" });

export const POST = withChurchRoute(async (ctx, req, { params }) => {
  const contactPhone = decodeURIComponent(params.phone);
  const { text } = await req.json();
  if (!text?.trim()) return fail("VALIDATION_ERROR", "Message text is required.");

  const church = await ChurchModel.findById(ctx.churchId).lean();
  const token        = getWhatsappToken(church);
  const phoneNumberId= church?.whatsapp?.phoneNumberId;
  const churchPhone  = normalizePhone(church?.whatsapp?.displayPhone || "");

  if (!token || !phoneNumberId) {
    return fail("ENTITLEMENT_REQUIRED", "WhatsApp is not connected. Go to WhatsApp settings to connect.");
  }

  const result = await sendChurchWhatsApp({ token, phoneNumberId, to: contactPhone, text: text.trim() });

  // Save to log
  await ChurchMessageModel.create({
    churchId:     ctx.churchId,
    direction:    "outbound",
    fromPhone:    churchPhone,
    toPhone:      contactPhone,
    contactPhone,
    contactName:  "",
    type:         "text",
    text:         text.trim(),
    waMessageId:  result.messageId || "",
    status:       result.success ? "sent" : "failed",
    isRead:       true,
    sentAt:       new Date(),
  });

  await audit({
    churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId,
    action: "church.inbox.replied",
    after: { contactPhone, length: text.length },
  });

  if (!result.success) return fail("UPSTREAM_FAILED", `Send failed: ${result.error}`, null, 502);
  return ok({ sent: true, waMessageId: result.messageId });
}, { permission: "members.view" });

export const PATCH = withChurchRoute(async (ctx, req, { params }) => {
  const contactPhone = decodeURIComponent(params.phone);
  await ChurchMessageModel.updateMany(
    { churchId: ctx.churchId, contactPhone, direction: "inbound", isRead: false },
    { $set: { isRead: true } },
  );
  return ok({ marked: true });
}, { permission: "members.view" });
