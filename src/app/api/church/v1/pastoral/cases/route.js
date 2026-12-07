/**
 * GET  /api/church/v1/pastoral/cases
 * POST /api/church/v1/pastoral/cases
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listCases, createCase } from "@/server/church/pastoral/pastoralService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  const result = await listCases(ctx, {
    status: url.searchParams.get("status") || undefined,
    page:  url.searchParams.get("page"),
    limit: url.searchParams.get("limit"),
  });
  return ok(result.items, { page: result.page, limit: result.limit, total: result.total });
}, { permission: "pastoral.view", entitlement: "pastoral" });

const CreateSchema = z.object({
  title:      z.string().min(3).max(200),
  type:       z.enum(["prayer","welfare","counselling","bereavement","other"]).optional(),
  memberId:   z.string().optional(),
  assigneeId: z.string().optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = CreateSchema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the case fields.", parsed.error.flatten().fieldErrors);
  try {
    return created({ case: await createCase(ctx, parsed.data) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not create case.", null, 500);
  }
}, { permission: "pastoral.manage", entitlement: "pastoral" });
