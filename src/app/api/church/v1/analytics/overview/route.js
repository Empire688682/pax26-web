/**
 * GET /api/church/v1/analytics/overview — dashboard metrics
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { overview } from "@/server/church/analytics/analyticsService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx) => {
  try {
    const data = await overview(ctx.churchId);
    return ok(data);
  } catch (err) {
    console.error("[analytics overview] error:", err.message, err.stack);
    return fail("SERVER_ERROR", "Could not load analytics.", null, 500);
  }
}, { permission: "analytics.view" });
