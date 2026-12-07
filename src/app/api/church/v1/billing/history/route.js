/**
 * GET /api/church/v1/billing/history — payment history for this church
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { paymentHistory } from "@/server/church/billing/billingService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx) => {
  try {
    return ok(await paymentHistory(ctx.churchId));
  } catch (err) {
    return fail("SERVER_ERROR", "Could not load payment history.", null, 500);
  }
}, { permission: "church.settings.view" });
