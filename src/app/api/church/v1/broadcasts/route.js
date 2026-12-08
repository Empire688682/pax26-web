/**
 * GET  /api/church/v1/broadcasts — list (?status)
 * POST /api/church/v1/broadcasts — create + submit
 *   Body: { title, body, channel, segment?, submit? }
 *   submit=false → draft; submit=true → pending_approval (or auto-approved
 *   if the caller also holds broadcasts.approve).
 */
import { z } from "zod";
import { fail, ok, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { can } from "@/server/church/shared/rbac";
import { createBroadcast, submitBroadcast, listBroadcasts, executeBroadcast } from "@/server/church/communication/broadcastService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  const result = await listBroadcasts(ctx, {
    status: url.searchParams.get("status") || undefined,
    page: url.searchParams.get("page"),
    limit: url.searchParams.get("limit"),
  });
  return ok(result.items, { page: result.page, limit: result.limit, total: result.total, pages: Math.max(1, Math.ceil(result.total / result.limit)) });
}, { permission: "broadcasts.draft" });

const CreateSchema = z.object({
  title: z.string().min(3).max(200),
  body: z.string().max(4096).optional().default(""),
  channel: z.enum(["whatsapp", "sms", "email"]).default("whatsapp"),
  templateId: z.string().optional(),
  metaTemplateName: z.string().max(60).optional(),
  metaTemplateComponents: z.enum(["none", "body", "header_and_body"]).optional().default("body"),
  templateHeader: z.string().max(60).optional(),
  segment: z.record(z.any()).optional(),
  scheduledAt: z.string().datetime().optional(),
  submit: z.boolean().optional(),
}).refine((d) => d.metaTemplateName || (d.body && d.body.length > 0), {
  message: "Either a Meta template name or a message body is required.",
  path: ["body"],
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = CreateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
  }
  try {
    const broadcast = await createBroadcast(ctx, parsed.data);
    if (parsed.data.submit) {
      // If the drafter also holds approve permission, they may self-approve
      const selfApprove = can(ctx, "broadcasts.approve");
      const submitted = await submitBroadcast(ctx, broadcast._id, selfApprove);

      // Self-approved → send immediately (same as clicking "Approve & send")
      if (selfApprove) {
        console.log("[broadcasts POST] self-approved, executing immediately — id:", String(submitted._id));
        const result = await executeBroadcast(ctx.churchId, submitted._id);
        console.log("[broadcasts POST] execute result:", JSON.stringify(result));
        const { BroadcastModel } = await import("@/server/church/communication/broadcastModel");
        const final = await BroadcastModel.findById(submitted._id).lean();
        return created({ broadcast: final, ...result });
      }

      return created({ broadcast: submitted });
    }
    return created({ broadcast });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[broadcasts POST] error:", err.message);
    return fail("SERVER_ERROR", "Could not create the broadcast.", null, 500);
  }
}, { permission: "broadcasts.draft" });
