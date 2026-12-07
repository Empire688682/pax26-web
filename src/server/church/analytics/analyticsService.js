/**
 * Pax26 Church — analytics service (Phase 2 overview).
 * Aggregates from other modules via their services (no direct model imports
 * except where a service does not exist yet — see memberCounts/visitorCounts).
 */
import { memberCounts } from "../membership/memberService";
import { visitorCounts } from "../visitors/visitorService";
import { BroadcastModel, BroadcastRecipientModel } from "../communication/broadcastModel";
import { effectiveLimits, whatsappQuotaLeft } from "../tenancy/service";
import ChurchModel from "../tenancy/churchModel";

export async function overview(churchId) {
  const church = await ChurchModel.findById(churchId).lean();
  const [members, visitors] = await Promise.all([memberCounts(churchId), visitorCounts(churchId)]);

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);
  const [broadcasts, delivered, whatsappSent] = await Promise.all([
    BroadcastModel.countDocuments({ churchId, createdAt: { $gte: thirtyDaysAgo } }),
    BroadcastRecipientModel.countDocuments({ churchId, status: "delivered", updatedAt: { $gte: thirtyDaysAgo } }),
    BroadcastRecipientModel.countDocuments({ churchId, status: { $in: ["sent", "delivered", "read"] } }),
  ]);

  const limits = effectiveLimits(church);
  const waLimit = limits.whatsappMessages === 0 ? null : limits.whatsappMessages;
  const waUsed = church.subscription?.usage?.whatsappMessagesThisMonth ?? 0;

  return {
    members,
    visitors,
    communication: { broadcastsThisMonth: broadcasts, delivered, whatsappSentTotal: whatsappSent },
    quota: { whatsapp: { limit: waLimit, used: waUsed, left: whatsappQuotaLeft(church) === Infinity ? null : whatsappQuotaLeft(church) } },
    plan: church.subscription?.plan ?? "starter",
  };
}
