/**
 * GET  /api/church/v1/visitors — list (?status&assignedToMe&page&limit)
 * POST /api/church/v1/visitors — register (auto follow-up assignment)
 */
import { z } from "zod";
import { fail, ok, created } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { listVisitors, registerVisitor } from "@/server/church/visitors/visitorService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx, req) => {
  const url = new URL(req.url);
  const result = await listVisitors(ctx, {
    status: url.searchParams.get("status") || undefined,
    assignedToMe: url.searchParams.get("assignedToMe") === "true",
    page: url.searchParams.get("page"),
    limit: url.searchParams.get("limit"),
  });
  return ok(result.items, { page: result.page, limit: result.limit, total: result.total, pages: Math.max(1, Math.ceil(result.total / result.limit)) });
}, { permission: "visitors.view" });

const RegisterSchema = z.object({
  fullName: z.string().min(2).max(150),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  gender: z.enum(["male", "female", ""]).optional(),
  source: z.enum(["qr", "form", "manual"]).optional(),
  consentContact: z.boolean().optional(),
  consentWhatsapp: z.boolean().optional(),
});

export const POST = withChurchRoute(async (ctx, req) => {
  const parsed = RegisterSchema.safeParse(await req.json());
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
  }
  try {
    const result = await registerVisitor(ctx, parsed.data);
    return created(result);
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[visitors POST] error:", err.message);
    return fail("SERVER_ERROR", "Could not register the visitor.", null, 500);
  }
}, { permission: "visitors.manage" });
