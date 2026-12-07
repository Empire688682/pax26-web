/**
 * POST /api/church/v1/events/:id/register
 * Body: { memberId?, guestName?, guestPhone?, guestEmail? }
 */
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { registerForEvent } from "@/server/church/events/eventService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const POST = withChurchRoute(async (ctx, req, { params }) => {
  const body = await req.json();
  try {
    return ok({ registration: await registerForEvent(ctx, params.id, body) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not register.", null, 500);
  }
}, { permission: "events.manage", entitlement: "events" });
