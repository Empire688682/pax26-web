/**
 * Pax26 Church — analytics service.
 */
import mongoose from "mongoose";
import { memberCounts } from "../membership/memberService";
import { visitorCounts } from "../visitors/visitorService";
import { BroadcastModel, BroadcastRecipientModel } from "../communication/broadcastModel";
import { AttendanceModel } from "../attendance/attendanceModel";
import { effectiveLimits, whatsappQuotaLeft } from "../tenancy/service";
import ChurchModel from "../tenancy/churchModel";

export async function overview(churchId) {
  const church = await ChurchModel.findById(churchId).lean();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);

  const [members, visitors, broadcasts, delivered, whatsappSent, attendanceLast30] = await Promise.all([
    memberCounts(churchId),
    visitorCounts(churchId),
    BroadcastModel.countDocuments({ churchId, createdAt: { $gte: thirtyDaysAgo } }),
    BroadcastRecipientModel.countDocuments({ churchId, status: "delivered", updatedAt: { $gte: thirtyDaysAgo } }),
    BroadcastRecipientModel.countDocuments({ churchId, status: { $in: ["sent", "delivered", "read"] } }),
    AttendanceModel.countDocuments({ churchId, date: { $gte: thirtyDaysAgo } }).catch(() => 0),
  ]);

  const limits = effectiveLimits(church);
  const waLimit = limits.whatsappMessages === 0 ? null : limits.whatsappMessages;
  const waUsed  = church.subscription?.usage?.whatsappMessagesThisMonth ?? 0;
  const waLeft  = whatsappQuotaLeft(church);

  return {
    members,
    visitors,
    attendance: { last30Days: attendanceLast30 },
    communication: { broadcastsThisMonth: broadcasts, delivered, whatsappSentTotal: whatsappSent },
    quota: { whatsapp: { limit: waLimit, used: waUsed, left: waLeft === Infinity ? null : waLeft } },
    plan: church.subscription?.plan ?? "starter",
  };
}
