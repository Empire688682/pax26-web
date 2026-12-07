/**
 * GET  /api/church/v1/media   — list tasks (?status=)
 * POST /api/church/v1/media   — create task
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { MediaTaskModel } from "@/server/church/media/mediaModel";
import { audit } from "@/server/church/tenancy/auditService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const url    = new URL(req.url);
  const filter = { churchId: ctx.churchId };
  const status = url.searchParams.get("status");
  if (status) filter.status = status;
  const tasks = await MediaTaskModel.find(filter).sort({ dueAt: 1, createdAt: -1 }).lean();
  return ok(tasks);
}, { permission: "members.view", entitlement: "media" });

const Schema = z.object({
  title:         z.string().min(3).max(200),
  type:          z.enum(["photo","video","design","social","flyer","other"]).optional(),
  description:   z.string().max(2000).optional(),
  assigneeId:    z.string().optional(),
  dueAt:         z.string().optional(),
  linkedEventId: z.string().optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the task fields.", parsed.error.flatten().fieldErrors);
  const task = await MediaTaskModel.create({ churchId: ctx.churchId, ...parsed.data });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "media.task.created", entity: "ChurchMediaTask", entityId: String(task._id) });
  return created({ task });
}, { permission: "members.view", entitlement: "media" });
