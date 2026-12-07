/**
 * GET /api/church/v1/visitors/:id — visitor + follow-up detail
 */
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { getVisitor } from "@/server/church/visitors/visitorService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx, req, { params }) => {
  try {
    const result = await getVisitor(ctx, params.id);
    return ok(result);
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[visitor GET] error:", err.message);
    return fail("SERVER_ERROR", "Could not load the visitor.", null, 500);
  }
}, { permission: "visitors.view" });
