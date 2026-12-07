/**
 * POST /api/church/v1/auth/login
 * Church staff login (separate identity from Pax26 User / seller Staff).
 * Body: { email, password, churchSlug? (required when the email serves multiple churches) }
 */
import { z } from "zod";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail, ok } from "@/server/church/shared/responses";
import { loginStaff } from "@/server/church/tenancy/identityService";
import { effectiveLimits } from "@/server/church/tenancy/service";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
  churchSlug: z.string().max(60).optional(),
  isMobile: z.boolean().optional(),
});

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
}

export async function POST(req) {
  try {
    await connectDb();

    const parsed = LoginSchema.safeParse(await req.json());
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Email and password are required.", parsed.error.flatten().fieldErrors);
    }

    const { staff, church, token } = await loginStaff(parsed.data);

    return Response.json(
      {
        success: true,
        data: {
          token,
          staff: { _id: staff._id, name: staff.name, email: staff.email, role: staff.role, title: staff.title },
          church: {
            _id: church._id,
            name: church.name,
            slug: church.slug,
            timezone: church.timezone,
            logoUrl: church.logoUrl,
            modules: church.modules,
            limits: effectiveLimits(church),
          },
        },
      },
      {
        status: 200,
        headers: {
          "Set-Cookie": `ChurchToken=${token}; HttpOnly; Path=/; Max-Age=${parsed.data.isMobile ? 2592000 : 86400}; SameSite=Lax`,
        },
      },
    );
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[church login] error:", err.message, err.stack);
    return fail("SERVER_ERROR", "Login failed. Please try again.", null, 500);
  }
}
