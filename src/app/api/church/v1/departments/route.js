/**
 * GET  /api/church/v1/departments — list (with member count)
 * POST /api/church/v1/departments — create
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listDepartments, createDepartment } from "@/server/church/departments/departmentService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx) => {
  return ok(await listDepartments(ctx.churchId));
}, { permission: "departments.manage", entitlement: "departments" });

const Schema = z.object({
  name:        z.string().min(2).max(100),
  description: z.string().max(1000).optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the department fields.", parsed.error.flatten().fieldErrors);
  try {
    return created({ department: await createDepartment(ctx, parsed.data) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not create department.", null, 500);
  }
}, { permission: "departments.manage", entitlement: "departments" });
