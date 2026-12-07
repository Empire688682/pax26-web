/**
 * GET    /api/church/v1/members/:id — profile
 * PATCH  /api/church/v1/members/:id — update
 * DELETE /api/church/v1/members/:id — soft archive
 */
import { z } from "zod";
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { getMember, updateMember, archiveMember } from "@/server/church/membership/memberService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx, req, { params }) => {
  const member = await getMember(ctx, params.id);
  if (!member) return fail("NOT_FOUND", "Member not found.");
  return ok({ member });
}, { permission: "members.view" });

const PatchSchema = z.object({
  fullName: z.string().min(2).max(150).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  gender: z.enum(["male", "female", ""]).optional(),
  address: z.string().max(300).optional(),
  status: z.enum(["visitor", "new", "active", "inactive", "transferred", "archived"]).optional(),
  consentWhatsapp: z.boolean().optional(),
  consentEmail: z.boolean().optional(),
  notes: z.object({ body: z.string().min(1).max(2000) }).optional(),
});

export const PATCH = withChurchRoute(async (ctx, req, { params }) => {
  const parsed = PatchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
  }
  try {
    const member = await updateMember(ctx, params.id, parsed.data);
    return ok({ member });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[members PATCH] error:", err.message);
    return fail("SERVER_ERROR", "Could not update the member.", null, 500);
  }
}, { permission: "members.edit" });

export const DELETE = withChurchRoute(async (ctx, req, { params }) => {
  try {
    const member = await archiveMember(ctx, params.id);
    return ok({ member: { _id: member._id, status: member.status } });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    return fail("SERVER_ERROR", "Could not archive the member.", null, 500);
  }
}, { permission: "members.edit" });
