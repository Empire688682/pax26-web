/**
 * GET   /api/church/v1/staff          — list staff
 * PATCH /api/church/v1/staff          — { staffId, status } enable/disable
 * No create: staff are created via /auth/invite.
 */
import { z } from "zod";
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listStaff, setStaffStatus } from "@/server/church/tenancy/identityService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx) => {
  const staff = await listStaff(ctx.churchId);
  return ok({ staff });
}, { permission: "church.staff.manage" });

const PatchSchema = z.object({
  staffId: z.string().min(5).max(40),
  status: z.enum(["active", "disabled"]),
});

export const PATCH = withChurchRoute(async (ctx, req) => {
  const parsed = PatchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "staffId and status are required.", parsed.error.flatten().fieldErrors);
  }
  try {
    const staff = await setStaffStatus(ctx, parsed.data.staffId, parsed.data.status);
    return ok({ staff: { _id: staff._id, status: staff.status } });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[church staff PATCH] error:", err.message);
    return fail("SERVER_ERROR", "Could not update the staff member.", null, 500);
  }
}, { permission: "church.staff.manage" });
