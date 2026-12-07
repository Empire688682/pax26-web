/**
 * GET /api/church/v1/followups — list follow-up assignments (?mine&overdue)
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { FollowUpModel } from "@/server/church/visitors/visitorModel";
import { VisitorModel } from "@/server/church/visitors/visitorModel";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx, req) => {
  try {
    const url = new URL(req.url);
    const mine = url.searchParams.get("mine") === "true";
    const overdueOnly = url.searchParams.get("overdue") === "true";
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const limit = Math.min(50, Number(url.searchParams.get("limit")) || 20);

    const filter = { churchId: ctx.churchId };
    if (mine) filter.officerStaffId = ctx.staffId;
    if (overdueOnly) filter.isOverdue = true;

    const [items, total] = await Promise.all([
      FollowUpModel.find(filter)
        .sort({ isOverdue: -1, nextActionAt: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("visitorId", "fullName phone status visitCount")
        .lean(),
      FollowUpModel.countDocuments(filter),
    ]);

    return ok(items, { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err) {
    console.error("[followups GET] error:", err.message);
    return fail("SERVER_ERROR", "Could not load follow-ups.", null, 500);
  }
}, { permission: "followup.view" });
