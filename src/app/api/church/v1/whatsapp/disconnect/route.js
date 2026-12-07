/**
 * POST /api/church/v1/whatsapp/disconnect
 * Clears the church WhatsApp credentials. Owner/admin only.
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import ChurchModel from "@/server/church/tenancy/churchModel";
import { audit } from "@/server/church/tenancy/auditService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const POST = withChurchRoute(async (ctx) => {
  const before = await ChurchModel.findById(ctx.churchId).select("whatsapp").lean();
  await ChurchModel.findByIdAndUpdate(ctx.churchId, {
    $set: {
      "whatsapp.connected":       false,
      "whatsapp.accessTokenEnc":  "",
      "whatsapp.wabaId":          "",
      "whatsapp.phoneNumberId":   "",
      "whatsapp.displayPhone":    "",
    },
  });
  await audit({
    churchId: ctx.churchId,
    actorType: "staff",
    actorId:   ctx.staffId,
    action:    "church.whatsapp.disconnected",
    before:    { displayPhone: before?.whatsapp?.displayPhone },
  });
  return ok({ disconnected: true });
}, { permission: "church.settings.manage" });
