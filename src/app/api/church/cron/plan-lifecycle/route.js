/**
 * GET/POST /api/church/cron/plan-lifecycle
 * Daily cron: send expiry reminders, downgrade expired plans, reset monthly quotas.
 * Schedule: 0 2 * * * (02:00 daily — Hobby-plan compatible)
 * Authorized by CRON_SECRET or PLATFORM_ADMIN_KEY.
 */
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail } from "@/server/church/shared/responses";
import { runChurchPlanLifecycle } from "@/server/church/billing/billingService";

function authorized(req) {
  const secret = process.env.CRON_SECRET;
  const auth   = req.headers.get("authorization") || "";
  const pKey   = req.headers.get("x-platform-key") || "";
  if (secret && (auth === `Bearer ${secret}` || pKey === process.env.PLATFORM_ADMIN_KEY)) return true;
  return !secret;
}

async function run() {
  await connectDb();
  const result = await runChurchPlanLifecycle();
  console.log("[church plan-lifecycle] complete:", result);
  return Response.json({ success: true, data: result });
}

export async function GET(req) {
  if (!authorized(req)) return fail("AUTH_REQUIRED", "Unauthorized", null, 401);
  return run();
}
export async function POST(req) {
  if (!authorized(req)) return fail("AUTH_REQUIRED", "Unauthorized", null, 401);
  return run();
}
