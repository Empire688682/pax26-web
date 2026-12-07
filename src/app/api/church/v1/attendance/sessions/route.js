/**
 * GET  /api/church/v1/attendance/sessions — list service sessions
 * POST /api/church/v1/attendance/sessions — create/update a session
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listSessions, upsertSession } from "@/server/church/attendance/attendanceService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx) => {
  return ok(await listSessions(ctx.churchId));
}, { permission: "attendance.manage", entitlement: "attendance" });

const SessionSchema = z.object({
  _id: z.string().optional(),
  name: z.string().min(2).max(100),
  weekday: z.number().int().min(0).max(6).optional(),
  startTime: z.string().max(10).optional(),
  endTime:   z.string().max(10).optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = SessionSchema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the session fields.", parsed.error.flatten().fieldErrors);
  const doc = await upsertSession(ctx, parsed.data);
  return created({ session: doc });
}, { permission: "attendance.manage", entitlement: "attendance" });
