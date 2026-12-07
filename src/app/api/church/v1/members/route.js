/**
 * GET  /api/church/v1/members — list with ?status&q&page&limit
 * POST /api/church/v1/members — create (plan limit + dedupe enforced)
 */
import { z } from "zod";
import { ok, fail, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listMembers, createMember } from "@/server/church/membership/memberService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  const result = await listMembers(ctx, {
    status: url.searchParams.get("status") || undefined,
    q: url.searchParams.get("q") || undefined,
    page: url.searchParams.get("page"),
    limit: url.searchParams.get("limit"),
  });
  return ok(result.items, { page: result.page, limit: result.limit, total: result.total, pages: Math.max(1, Math.ceil(result.total / result.limit)) });
}, { permission: "members.view" });

const CreateSchema = z.object({
  fullName: z.string().min(2).max(150),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  gender: z.enum(["male", "female", ""]).optional(),
  dateOfBirth: z.string().datetime().optional(),
  photoUrl: z.string().url().optional(),
  address: z.string().max(300).optional(),
  status: z.enum(["visitor", "new", "active", "inactive", "transferred"]).optional(),
  campusId: z.string().optional(),
  consentWhatsapp: z.boolean().optional(),
  consentEmail: z.boolean().optional(),
  emergencyContact: z.object({
    name: z.string().max(100).optional(),
    phone: z.string().max(30).optional(),
    relationship: z.string().max(50).optional(),
  }).optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = CreateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
  }
  try {
    const { member, nameDuplicateWarning } = await createMember(ctx, parsed.data);
    return created({ member, nameDuplicateWarning });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[members POST] error:", err.message);
    return fail("SERVER_ERROR", "Could not create the member.", null, 500);
  }
}, { permission: "members.create" });
