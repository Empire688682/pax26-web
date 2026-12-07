/**
 * GET    /api/church/v1/departments/:id/members — list members
 * POST   /api/church/v1/departments/:id/members — add member
 * DELETE /api/church/v1/departments/:id/members — remove member (body: { memberId })
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listDeptMembers, addDeptMember, removeDeptMember } from "@/server/church/departments/departmentService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req, { params }) => {
  return ok(await listDeptMembers(ctx.churchId, params.id));
}, { permission: "departments.manage", entitlement: "departments" });

export const POST = withChurchRoute(async (ctx, req, { params }) => {
  const { memberId, role } = await req.json();
  if (!memberId) return fail("VALIDATION_ERROR", "memberId is required.");
  try {
    return created({ membership: await addDeptMember(ctx, { departmentId: params.id, memberId, role }) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not add member.", null, 500);
  }
}, { permission: "departments.manage", entitlement: "departments" });

export const DELETE = withChurchRoute(async (ctx, req, { params }) => {
  const { memberId } = await req.json();
  if (!memberId) return fail("VALIDATION_ERROR", "memberId is required.");
  try {
    await removeDeptMember(ctx, { departmentId: params.id, memberId });
    return ok({ removed: true });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not remove member.", null, 500);
  }
}, { permission: "departments.manage", entitlement: "departments" });
