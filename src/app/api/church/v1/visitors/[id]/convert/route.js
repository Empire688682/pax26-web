/**
 * POST /api/church/v1/visitors/:id/convert — visitor → member
 */
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { convertVisitorToMember } from "@/server/church/visitors/visitorService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const POST = withChurchRoute(async (ctx, req, { params }) => {
  try {
    const result = await convertVisitorToMember(ctx, params.id, {});
    return ok(result);
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[visitor convert] error:", err.message);
    return fail("SERVER_ERROR", "Could not convert the visitor.", null, 500);
  }
}, { permission: "visitors.manage" });
