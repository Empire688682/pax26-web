/**
 * GET /api/church/v1/billing/check?ref=CHURCH-SUB-...
 * Poll payment status (called by billing UI after returning from Flutterwave).
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { checkPaymentStatus } from "@/server/church/billing/billingService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const ref = new URL(req.url).searchParams.get("ref");
  if (!ref) return fail("VALIDATION_ERROR", "ref is required.");
  try {
    return ok(await checkPaymentStatus(ctx.churchId, ref));
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not check payment.", null, 500);
  }
}, { permission: "church.settings.view" });
