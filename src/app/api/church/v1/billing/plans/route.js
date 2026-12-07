/**
 * GET /api/church/v1/billing/plans — public plan catalog
 * Seeds plans on first request if DB is empty.
 */
import { connectDb } from "@/app/ults/db/ConnectDb";
import { ok, fail } from "@/server/church/shared/responses";
import { ChurchPlanModel, seedChurchPlans } from "@/server/church/billing/churchPlanModel";

export async function OPTIONS() { return new Response(null, { status: 204 }); }

export async function GET() {
  try {
    await connectDb();
    const count = await ChurchPlanModel.countDocuments();
    if (count === 0) await seedChurchPlans();
    const plans = await ChurchPlanModel.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
    return ok(plans);
  } catch (err) {
    console.error("[billing/plans] error:", err.message);
    return fail("SERVER_ERROR", "Could not load plans.", null, 500);
  }
}
