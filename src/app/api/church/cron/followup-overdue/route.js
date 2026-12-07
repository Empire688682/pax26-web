/**
 * GET/POST /api/church/cron/followup-overdue
 * Marks overdue follow-up tasks and increments escalation counters.
 * Secured by CRON_SECRET or x-platform-key (same as existing cron pattern).
 * Register this in vercel.json: { "path": "/api/church/cron/followup-overdue", "schedule": "0 * * * *" }
 */
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail } from "@/server/church/shared/responses";
import { markOverdueFollowUps } from "@/server/church/visitors/visitorService";
import ChurchModel from "@/server/church/tenancy/churchModel";

function authorized(req) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") || "";
  const pKey = req.headers.get("x-platform-key") || "";
  if (secret && (auth === `Bearer ${secret}` || pKey === process.env.PLATFORM_ADMIN_KEY)) return true;
  return !secret; // dev: allow if not set
}

async function run() {
  await connectDb();
  const churches = await ChurchModel.find({ status: "active" }).select("_id").lean();
  const results = [];
  for (const c of churches) {
    const count = await markOverdueFollowUps(c._id);
    if (count > 0) results.push({ churchId: c._id, overdue: count });
  }
  return Response.json({ success: true, data: { churches: churches.length, results } });
}

export async function GET(req) {
  if (!authorized(req)) return fail("AUTH_REQUIRED", "Unauthorized", null, 401);
  return run();
}
export async function POST(req) {
  if (!authorized(req)) return fail("AUTH_REQUIRED", "Unauthorized", null, 401);
  return run();
}
