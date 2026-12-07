/**
 * POST /api/church/v1/auth/accept
 * Accept a staff invite: { inviteToken, password } → account activated + session.
 */
import { z } from "zod";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail, ok } from "@/server/church/shared/responses";
import { acceptInvite, issueChurchToken } from "@/server/church/tenancy/identityService";
import ChurchModel from "@/server/church/tenancy/churchModel";
import { effectiveLimits } from "@/server/church/tenancy/service";

const AcceptSchema = z.object({
  inviteToken: z.string().min(20).max(200),
  password: z.string().min(8).max(128),
});

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
}

export async function POST(req) {
  try {
    await connectDb();

    const parsed = AcceptSchema.safeParse(await req.json());
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "A password of at least 8 characters is required.", parsed.error.flatten().fieldErrors);
    }

    const staff = await acceptInvite(parsed.data);
    const church = await ChurchModel.findById(staff.churchId).lean();
    const token = issueChurchToken(staff);

    return Response.json(
      {
        success: true,
        data: {
          token,
          staff: { _id: staff._id, name: staff.name, email: staff.email, role: staff.role },
          church: { _id: church._id, name: church.name, slug: church.slug, modules: church.modules, limits: effectiveLimits(church) },
        },
      },
      {
        status: 200,
        headers: {
          "Set-Cookie": `ChurchToken=${token}; HttpOnly; Path=/; Max-Age=86400; SameSite=Lax`,
        },
      },
    );
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[church accept] error:", err.message, err.stack);
    return fail("SERVER_ERROR", "Could not complete your invite.", null, 500);
  }
}
