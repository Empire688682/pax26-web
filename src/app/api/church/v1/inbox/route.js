/**
 * GET /api/church/v1/inbox
 * Returns a list of conversations — one entry per unique contactPhone,
 * showing the latest message and unread count.
 */
import mongoose from "mongoose";
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { ChurchMessageModel } from "@/server/church/communication/churchMessageModel";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx) => {
  try {
    const churchId = new mongoose.Types.ObjectId(ctx.churchId);

    // Aggregate: one row per contactPhone, latest message + unread count
    const conversations = await ChurchMessageModel.aggregate([
      { $match: { churchId } },
      { $sort: { sentAt: -1 } },
      { $group: {
        _id:          "$contactPhone",
        contactPhone: { $first: "$contactPhone" },
        contactName:  { $first: "$contactName" },
        memberId:     { $first: "$memberId" },
        visitorId:    { $first: "$visitorId" },
        lastMessage:  { $first: "$text" },
        lastMessageAt:{ $first: "$sentAt" },
        lastDirection:{ $first: "$direction" },
        unread:       { $sum: { $cond: [{ $and: [{ $eq: ["$direction","inbound"] }, { $eq: ["$isRead", false] }] }, 1, 0] } },
      }},
      { $sort: { lastMessageAt: -1 } },
      { $limit: 100 },
    ]);

    return ok(conversations);
  } catch (err) {
    console.error("[church inbox] GET error:", err.message);
    return fail("SERVER_ERROR", "Could not load inbox.", null, 500);
  }
}, { permission: "members.view" });
