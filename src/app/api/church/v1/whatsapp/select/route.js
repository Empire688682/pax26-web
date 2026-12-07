/**
 * POST /api/church/v1/whatsapp/select
 * Body: { sessionId, phoneId }
 * Called when multiple phone numbers were found and the owner picks one.
 */
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import ChurchModel from "@/server/church/tenancy/churchModel";
import ChurchTempSessionModel from "@/server/church/communication/churchTempSessionModel";
import { _selectPhone } from "../connect/route";

export const OPTIONS = () => new Response(null, { status: 204 });

export const POST = withChurchRoute(async (ctx, req) => {
  const { sessionId, phoneId } = await req.json();
  if (!sessionId || !phoneId) return fail("VALIDATION_ERROR", "sessionId and phoneId are required.");

  const session = await ChurchTempSessionModel.findOne({ sessionId, churchId: ctx.churchId });
  if (!session) return fail("AUTH_REQUIRED", "Session expired. Please start the WhatsApp connection again.");

  const phone = session.phones.find(p => p.id === phoneId);
  if (!phone) return fail("VALIDATION_ERROR", "Phone not found in session.");

  // Block: no other church should have grabbed this number since the session was created
  const conflict = await ChurchModel.findOne({
    "whatsapp.phoneNumberId": phone.id,
    "whatsapp.connected":     true,
    _id: { $ne: ctx.churchId },
  }).select("name").lean();
  if (conflict) return fail("CONFLICT", `${phone.display} is already connected to another church.`);

  await _selectPhone(ctx.churchId, phone, session.accessToken);
  await ChurchTempSessionModel.deleteOne({ sessionId });

  // Re-fetch to confirm the save and return the full whatsapp state to the client
  const updated = await ChurchModel.findById(ctx.churchId).select("whatsapp name").lean();

  return ok({
    connected: true,
    phone: { display: phone.display, wabaId: phone.wabaId, id: phone.id },
    whatsapp: {
      connected:     updated.whatsapp?.connected    || false,
      displayPhone:  updated.whatsapp?.displayPhone || phone.display,
      phoneNumberId: updated.whatsapp?.phoneNumberId|| phone.id,
      wabaId:        updated.whatsapp?.wabaId       || phone.wabaId,
      connectedAt:   updated.whatsapp?.connectedAt  || new Date(),
    },
  });
}, { permission: "church.settings.manage" });
