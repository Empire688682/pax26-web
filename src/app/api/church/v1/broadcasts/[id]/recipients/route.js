/**
 * GET /api/church/v1/broadcasts/:id/recipients
 * Returns all recipient records for a broadcast so staff can see per-contact delivery status and error reasons.
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { BroadcastModel, BroadcastRecipientModel } from "@/server/church/communication/broadcastModel";
import MemberModel from "@/server/church/membership/memberModel";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx, req, { params }) => {
  const bc = await BroadcastModel.findOne({ _id: params.id, churchId: ctx.churchId }).lean();
  if (!bc) return fail("NOT_FOUND", "Broadcast not found.", null, 404);

  const recipients = await BroadcastRecipientModel.find({ broadcastId: params.id, churchId: ctx.churchId })
    .sort({ createdAt: 1 })
    .lean();

  // Attach member names where available
  const memberIds = recipients.map((r) => r.memberId).filter(Boolean);
  const members = await MemberModel.find({ _id: { $in: memberIds } }).select("_id fullName").lean();
  const memberMap = Object.fromEntries(members.map((m) => [String(m._id), m.fullName]));

  const rows = recipients.map((r) => ({
    _id: String(r._id),
    phone: r.phone,
    name: memberMap[String(r.memberId)] || "Unknown",
    status: r.status,
    lastError: r.lastError || "",
    waMessageId: r.waMessageId || "",
    sentAt: r.sentAt,
    updatedAt: r.updatedAt,
  }));

  return ok(rows);
}, { permission: "broadcasts.draft" });
