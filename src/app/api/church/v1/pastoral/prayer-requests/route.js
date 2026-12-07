/**
 * GET  /api/church/v1/pastoral/prayer-requests  (pastoral.view)
 * POST /api/church/v1/pastoral/prayer-requests  (pastoral.manage)
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listPrayerRequests, createPrayerRequest } from "@/server/church/pastoral/pastoralService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  const result = await listPrayerRequests(ctx, {
    status: url.searchParams.get("status") || undefined,
    page:  url.searchParams.get("page"),
    limit: url.searchParams.get("limit"),
  });
  return ok(result.items, { page: result.page, limit: result.limit, total: result.total });
}, { permission: "pastoral.view", entitlement: "pastoral" });

const CreateSchema = z.object({
  content:              z.string().min(5).max(3000),
  category:             z.enum(["healing","family","finances","guidance","thanksgiving","other"]).optional(),
  memberId:             z.string().optional(),
  isAnonymous:          z.boolean().optional(),
  isPublicToPrayerTeam: z.boolean().optional(),
  assignedTo:           z.string().optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = CreateSchema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the request fields.", parsed.error.flatten().fieldErrors);
  try {
    return created({ request: await createPrayerRequest(ctx, parsed.data) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not create prayer request.", null, 500);
  }
}, { permission: "pastoral.manage", entitlement: "pastoral" });
