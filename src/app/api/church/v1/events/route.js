/**
 * GET  /api/church/v1/events   — list (?upcoming=1)
 * POST /api/church/v1/events   — create
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listEvents, createEvent } from "@/server/church/events/eventService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  return ok(await listEvents(ctx.churchId, { upcoming: url.searchParams.get("upcoming") === "1" }));
}, { permission: "events.manage", entitlement: "events" });

const Schema = z.object({
  title:       z.string().min(3).max(200),
  description: z.string().max(5000).optional(),
  category:    z.enum(["service","conference","retreat","crusade","youth","other"]).optional(),
  startAt:     z.string(),
  endAt:       z.string().optional(),
  location:    z.string().max(300).optional(),
  isPublic:    z.boolean().optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the event fields.", parsed.error.flatten().fieldErrors);
  try {
    return created({ event: await createEvent(ctx, parsed.data) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not create event.", null, 500);
  }
}, { permission: "events.manage", entitlement: "events" });
