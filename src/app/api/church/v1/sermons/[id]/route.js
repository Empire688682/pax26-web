/**
 * GET   /api/church/v1/sermons/:id
 * PATCH /api/church/v1/sermons/:id
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { getSermon, updateSermon } from "@/server/church/sermons/sermonService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req, { params }) => {
  try { return ok({ sermon: await getSermon(ctx, params.id) }); }
  catch (err) { if (err?.code) return fail(err.code, err.message); return fail("SERVER_ERROR", "Could not load sermon.", null, 500); }
}, { permission: "members.view", entitlement: "sermons" });

export const PATCH = withChurchRoute(async (ctx, req, { params }) => {
  const patch = await req.json();
  try { return ok({ sermon: await updateSermon(ctx, params.id, patch) }); }
  catch (err) { if (err?.code) return fail(err.code, err.message); return fail("SERVER_ERROR", "Could not update sermon.", null, 500); }
}, { permission: "members.view", entitlement: "sermons" });
