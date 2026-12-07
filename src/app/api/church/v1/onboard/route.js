/**
 * POST /api/church/v1/onboard
 *
 * Self-service church onboarding (public):
 *   1. Creates the Church (tenant) with the free Starter plan
 *   2. Creates the founding owner ChurchStaff (NEW identity — not a Pax26 User)
 *   3. Returns a session token + church data
 *
 * Validation: zod. Rate limiting: per-IP in-memory (Phase 1).
 */
import { z } from "zod";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail, ok } from "@/server/church/shared/responses";
import { createChurch, validateSlug, isSlugAvailable } from "@/server/church/tenancy/service";
import { createOwnerStaff, issueChurchToken } from "@/server/church/tenancy/identityService";
import { audit } from "@/server/church/tenancy/auditService";

const OnboardSchema = z.object({
  churchName: z.string().min(3).max(120),
  slug: z.string().min(3).max(60),
  timezone: z.string().max(60).optional(),
  country: z.string().length(2).optional(),
  ownerName: z.string().min(2).max(120),
  ownerEmail: z.string().email(),
  password: z.string().min(8).max(128),
});

// naive per-IP onboarding limiter: 3 per hour
const attempts = new Map(); // ip → { count, resetAt }
function onboardingAllowed(ip) {
  const now = Date.now();
  const a = attempts.get(ip) ?? { count: 0, resetAt: now + 3600_000 };
  if (now > a.resetAt) { a.count = 0; a.resetAt = now + 3600_000; }
  a.count += 1;
  attempts.set(ip, a);
  return a.count <= 3;
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
}

export async function POST(req) {
  try {
    await connectDb();

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!onboardingAllowed(ip)) {
      return fail("RATE_LIMITED", "Too many onboarding attempts. Please try again later.");
    }

    const parsed = OnboardSchema.safeParse(await req.json());
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
    }
    const body = parsed.data;

    const slugCheck = validateSlug(body.slug);
    if (!slugCheck.ok) return fail("VALIDATION_ERROR", slugCheck.reason);
    if (!(await isSlugAvailable(body.slug))) {
      return fail("CONFLICT", "That church URL is already taken. Please choose another.");
    }

    // 1. Create tenant
    const church = await createChurch({
      name: body.churchName,
      slug: body.slug,
      timezone: body.timezone,
      country: body.country,
    });

    // 2. Create owner staff
    const owner = await createOwnerStaff({
      churchId: church._id,
      name: body.ownerName,
      email: body.ownerEmail,
      password: body.password,
    });

    await Church_updateOwner(church._id, owner._id);

    // 3. Audit + token
    await audit({
      churchId: church._id,
      actorType: "staff",
      actorId: String(owner._id),
      actorEmail: owner.email,
      action: "church.onboarded",
      entity: "Church",
      entityId: String(church._id),
      after: { name: church.name, slug: church.slug, plan: "starter" },
      ip,
    });

    const token = issueChurchToken(owner);

    // Build response with cookie in one shot (Response.json() is immutable)
    return Response.json(
      {
        success: true,
        data: {
          church: { _id: church._id, name: church.name, slug: church.slug, plan: "starter" },
          staff: { _id: owner._id, name: owner.name, email: owner.email, role: "owner" },
          token,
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
    if (err?.code && ["VALIDATION_ERROR", "CONFLICT", "NOT_FOUND", "QUOTA_EXCEEDED", "AUTH_REQUIRED", "FORBIDDEN"].includes(err.code)) {
      return fail(err.code, err.message);
    }
    console.error("[church onboard] error:", err.message, err.stack);
    return fail("SERVER_ERROR", "Could not create your church. Please try again.", null, 500);
  }
}

// small helper to link owner onto church doc
async function Church_updateOwner(churchId, staffId) {
  const { default: ChurchModel } = await import("@/server/church/tenancy/churchModel");
  await ChurchModel.updateOne({ _id: churchId }, { $set: { ownerStaffId: staffId } });
}