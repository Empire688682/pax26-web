/**
 * POST /api/church/v1/billing/seed — platform admin only
 * Seeds or refreshes the ChurchPlan catalog in the DB.
 */
import { connectDb } from "@/app/ults/db/ConnectDb";
import { ok, fail } from "@/server/church/shared/responses";
import { seedChurchPlans, ChurchPlanModel } from "@/server/church/billing/churchPlanModel";

export async function OPTIONS() { return new Response(null, { status: 204 }); }

export async function POST(req) {
  const key = req.headers.get("x-platform-key");
  if (!process.env.PLATFORM_ADMIN_KEY || key !== process.env.PLATFORM_ADMIN_KEY) {
    return fail("AUTH_REQUIRED", "Platform authorization required.");
  }
  try {
    await connectDb();
    await seedChurchPlans();
    const plans = await ChurchPlanModel.find().sort({ sortOrder: 1 }).lean();
    return ok({ seeded: plans.length, plans: plans.map(p => ({ key: p.key, label: p.label, priceNGN: p.priceNGN })) });
  } catch (err) {
    console.error("[billing/seed] error:", err.message);
    return fail("SERVER_ERROR", "Seed failed.", null, 500);
  }
}
