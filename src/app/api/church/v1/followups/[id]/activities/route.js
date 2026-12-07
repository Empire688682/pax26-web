/**
 * POST /api/church/v1/followups/:id/activities — log a contact attempt/outcome
 * Body: { channel, note?, outcome?, taskIndex? }
 */
import { z } from "zod";
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { logFollowUpActivity } from "@/server/church/visitors/visitorService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

const ActivitySchema = z.object({
  channel: z.enum(["call", "whatsapp", "visit", "note", "system"]),
  note: z.string().max(2000).optional(),
  outcome: z.enum(["reached", "no_answer", "callback_later", "declined", ""]).optional(),
  taskIndex: z.number().int().min(0).max(20).optional(),
});

export const POST = withChurchRoute(async (ctx, req, { params }) => {
  const parsed = ActivitySchema.safeParse(await req.json());
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
  }
  try {
    const fu = await logFollowUpActivity(ctx, params.id, parsed.data);
    return ok({ followUp: fu });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[followup activity] error:", err.message);
    return fail("SERVER_ERROR", "Could not log the activity.", null, 500);
  }
}, { permission: "followup.manage" });
