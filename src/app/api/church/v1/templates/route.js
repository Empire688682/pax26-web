/**
 * GET  /api/church/v1/templates — list message templates
 * POST /api/church/v1/templates — create a template (draft); if the church
 *       WhatsApp is connected, also submit it to Meta for approval.
 */
import { z } from "zod";
import { fail, ok, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { MessageTemplateModel } from "@/server/church/communication/broadcastModel";
import { createMetaTemplate } from "@/server/church/communication/whatsappAdapter";
import { getWhatsappToken } from "@/server/church/tenancy/service";
import { audit } from "@/server/church/tenancy/auditService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx) => {
  const templates = await MessageTemplateModel.find({ churchId: ctx.churchId }).sort({ createdAt: -1 }).lean();
  return ok(templates);
}, { permission: "templates.manage" });

const CreateSchema = z.object({
  name: z.string().min(3).max(120),
  channel: z.enum(["whatsapp", "sms", "email"]).default("whatsapp"),
  category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).default("UTILITY"),
  language: z.string().max(10).default("en"),
  body: z.string().min(1).max(4096),
  submitToMeta: z.boolean().optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = CreateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
  }

  const { name, channel, category, language, body, submitToMeta } = parsed.data;

  // Meta template names: lowercase, underscores
  const metaName = `${ctx.church.slug}_${name}`.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 60);

  const template = await MessageTemplateModel.create({
    churchId: ctx.churchId,
    name,
    channel,
    category,
    language,
    body,
    metaTemplateName: metaName,
    metaStatus: "draft",
  });

  // Optionally submit to Meta for official approval
  if (submitToMeta && channel === "whatsapp") {
    const token = getWhatsappToken(ctx.church);
    const wabaId = ctx.church?.whatsapp?.wabaId;
    if (token && wabaId) {
      const result = await createMetaTemplate({ token, wabaId, name: metaName, category, language, bodyText: body });
      if (result.success) {
        template.metaStatus = "submitted";
        template.metaTemplateId = result.id || "";
        await template.save();
      } else {
        await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "template.metaSubmitFailed", entity: "ChurchMessageTemplate", entityId: String(template._id), after: { error: result.error } });
      }
    }
  }

  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "template.created", entity: "ChurchMessageTemplate", entityId: String(template._id), after: { name, metaStatus: template.metaStatus } });

  return created({ template });
}, { permission: "templates.manage" });
