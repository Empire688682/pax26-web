/**
 * GET /api/church/v1/attendance/summary?sessionId=&date=
 * GET /api/church/v1/attendance/summary?trend=1&days=30
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { sessionSummary, attendanceTrend } from "@/server/church/attendance/attendanceService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  if (url.searchParams.get("trend") === "1") {
    const days = Number(url.searchParams.get("days")) || 30;
    return ok(await attendanceTrend(ctx.churchId, { days }));
  }
  const sessionId = url.searchParams.get("sessionId");
  const date      = url.searchParams.get("date");
  if (!sessionId || !date) return fail("VALIDATION_ERROR", "sessionId and date are required.");
  return ok(await sessionSummary(ctx.churchId, sessionId, date));
}, { permission: "attendance.manage", entitlement: "attendance" });
