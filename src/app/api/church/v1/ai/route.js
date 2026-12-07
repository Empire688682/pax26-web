/**
 * POST /api/church/v1/ai
 * Body: { purpose, ...purposeParams }
 *
 * purposes:
 *   followup_draft     — { visitorName, visitCount, officerName }
 *   sermon_summarize   — { sermonId? } or { title, preacher, bibleRefs, notes, transcript }
 *   announcement_draft — { topic, details, channel? }
 *   bible_study        — { passage, theme? }
 *
 * All outputs include requiresHumanApproval flag.
 * No AI output is ever sent autonomously — human must review and use it manually.
 */
import { z } from "zod";
import { ok, fail } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import {
  draftFollowUp,
  summarizeSermon,
  draftAnnouncement,
  bibleStudyQuestions,
} from "@/server/church/ai/churchAiService";
import { getSermon } from "@/server/church/sermons/sermonService";

export const OPTIONS = () => new Response(null, { status: 204 });

const Schema = z.object({
  purpose: z.enum(["followup_draft", "sermon_summarize", "announcement_draft", "bible_study"]),
  // followup
  visitorName:  z.string().max(150).optional(),
  visitCount:   z.number().int().min(1).optional(),
  officerName:  z.string().max(150).optional(),
  // sermon
  sermonId:     z.string().optional(),
  title:        z.string().max(300).optional(),
  preacher:     z.string().max(150).optional(),
  bibleRefs:    z.array(z.string()).optional(),
  notes:        z.string().max(50000).optional(),
  transcript:   z.string().max(50000).optional(),
  // announcement
  topic:        z.string().max(300).optional(),
  details:      z.string().max(2000).optional(),
  channel:      z.string().max(30).optional(),
  // bible study
  passage:      z.string().max(200).optional(),
  theme:        z.string().max(300).optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = Schema.safeParse(await req.json());
  if (!parsed.success) return fail("VALIDATION_ERROR", "Check the AI request fields.", parsed.error.flatten().fieldErrors);

  const body = parsed.data;
  const church = ctx.church;

  try {
    switch (body.purpose) {
      case "followup_draft": {
        if (!body.visitorName) return fail("VALIDATION_ERROR", "visitorName is required for follow-up drafts.");
        const result = await draftFollowUp(ctx, { visitorName: body.visitorName, visitCount: body.visitCount ?? 1, church, officerName: body.officerName });
        return ok(result);
      }

      case "sermon_summarize": {
        // Sermon summarize requires the sermons module
        if (!ctx.church.modules?.sermons) {
          return fail("ENTITLEMENT_REQUIRED", "Sermon summaries require the Sermons module. Upgrade at /church/dashboard/billing.");
        }
        let sermonData = body;
        if (body.sermonId) {
          const s = await getSermon(ctx, body.sermonId);
          sermonData = { title: s.title, preacher: s.preacher, bibleRefs: s.bibleRefs, notes: s.notes, transcript: s.transcript };
        }
        if (!sermonData.title) return fail("VALIDATION_ERROR", "Provide a sermonId or title + notes/transcript.");
        const result = await summarizeSermon(ctx, sermonData);
        return ok(result);
      }

      case "announcement_draft": {
        if (!body.topic) return fail("VALIDATION_ERROR", "topic is required for announcement drafts.");
        const result = await draftAnnouncement(ctx, { topic: body.topic, details: body.details, channel: body.channel, church });
        return ok(result);
      }

      case "bible_study": {
        if (!body.passage) return fail("VALIDATION_ERROR", "passage is required for Bible study questions.");
        const result = await bibleStudyQuestions(ctx, { passage: body.passage, theme: body.theme });
        return ok(result);
      }

      default:
        return fail("VALIDATION_ERROR", "Unknown AI purpose.");
    }
  } catch (err) {
    console.error("[church-ai] error:", err.message, err.stack);
    if (err?.code) return fail(err.code, err.message);
    return fail("UPSTREAM_FAILED", "AI assistant is temporarily unavailable. Please try again.", null, 502);
  }
}, { permission: "members.view" }); // any authenticated staff can use AI drafting
