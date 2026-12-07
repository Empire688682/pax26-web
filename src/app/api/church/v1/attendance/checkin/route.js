/**
 * POST /api/church/v1/attendance/checkin
 * Body: { sessionId, date, memberId?, guestName?, method? }
 */
import { z } from "zod";
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { checkIn } from "@/server/church/attendance/attendanceService";

export const OPTIONS = () => new Response(null, { status: 204 });

const Schema = z.object({
  sessionId: z.string().min(5),
  date:      z.string(),
  memberId:  z.string().optional(),
  guestName: z.string().max(150).optional(),
  method:    z.enum(["qr", "manual", "list"]).optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the check-in fields.", parsed.error.flatten().fieldErrors);
  try {
    const result = await checkIn(ctx, parsed.data);
    return ok(result);
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Check-in failed.", null, 500);
  }
}, { permission: "attendance.manage", entitlement: "attendance" });
