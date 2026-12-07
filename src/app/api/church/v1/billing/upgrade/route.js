/**
 * POST /api/church/v1/billing/upgrade
 * Body: { planKey, cycle? }
 * Returns: { immediate, church? } or { paymentLink, reference }
 */
import { z } from "zod";
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { initiateUpgrade } from "@/server/church/billing/billingService";
import { seedChurchPlans } from "@/server/church/billing/churchPlanModel";
import { ChurchPlanModel } from "@/server/church/billing/churchPlanModel";

export const OPTIONS = () => new Response(null, { status: 204 });

const Schema = z.object({
  planKey: z.enum(["starter", "growth", "pro", "enterprise"]),
  cycle:   z.enum(["monthly", "annual"]).optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  // Seed plans if needed
  const count = await ChurchPlanModel.countDocuments();
  if (count === 0) await seedChurchPlans();

  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid plan.", parsed.error.flatten().fieldErrors);

  try {
    const result = await initiateUpgrade(ctx, parsed.data);
    return ok(result);
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[billing/upgrade] error:", err.message, err.stack);
    return fail("SERVER_ERROR", "Could not initiate upgrade.", null, 500);
  }
}, { permission: "church.settings.manage" });
