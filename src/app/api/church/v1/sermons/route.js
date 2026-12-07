/**
 * GET  /api/church/v1/sermons  (?q=&page=&limit=&publishedOnly=1)
 * POST /api/church/v1/sermons
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listSermons, createSermon } from "@/server/church/sermons/sermonService";

export const OPTIONS = () => new Response(null, { status: 204 });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  const result = await listSermons(ctx, {
    q:            url.searchParams.get("q")            || undefined,
    publishedOnly: url.searchParams.get("publishedOnly") === "1",
    page:  url.searchParams.get("page"),
    limit: url.searchParams.get("limit"),
  });
  return ok(result.items, { page: result.page, limit: result.limit, total: result.total });
}, { permission: "members.view", entitlement: "sermons" });

const CreateSchema = z.object({
  title:               z.string().min(3).max(300),
  preacher:            z.string().max(150).optional(),
  serviceDate:         z.string(),
  bibleRefs:           z.array(z.string().max(100)).optional(),
  series:              z.string().max(150).optional(),
  tags:                z.array(z.string().max(60)).optional(),
  audioUrl:            z.string().url().optional(),
  videoUrl:            z.string().url().optional(),
  notes:               z.string().max(50000).optional(),
  summary:             z.string().max(2000).optional(),
  discussionQuestions: z.array(z.string().max(500)).optional(),
  transcript:          z.string().max(200000).optional(),
  published:           z.boolean().optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = CreateSchema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the sermon fields.", parsed.error.flatten().fieldErrors);
  try {
    return created({ sermon: await createSermon(ctx, parsed.data) });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not create sermon.", null, 500);
  }
}, { permission: "members.view", entitlement: "sermons" });
