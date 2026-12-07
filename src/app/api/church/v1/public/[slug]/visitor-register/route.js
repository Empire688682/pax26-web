/**
 * POST /api/church/v1/public/:slug/visitor-register
 *
 * Unauthenticated public endpoint (QR code / digital form).
 * Rate-limited per IP. Source auto-set to "form".
 *
 * Returns: { visitor, followUp?, isReturning }
 */
import { z } from "zod";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail, created } from "@/server/church/shared/responses";
import ChurchModel from "@/server/church/tenancy/churchModel";
import { registerVisitor } from "@/server/church/visitors/visitorService";

const RegisterSchema = z.object({
  fullName: z.string().min(2).max(150),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  gender: z.enum(["male", "female", ""]).optional(),
  consentContact: z.boolean().optional(),
  consentWhatsapp: z.boolean().optional(),
});

// Naive per-IP rate limit: 10 registrations per hour per IP
const ipStore = new Map();
function allowed(ip) {
  const now = Date.now();
  const slot = ipStore.get(ip) ?? { n: 0, t: now + 3_600_000 };
  if (now > slot.t) { slot.n = 0; slot.t = now + 3_600_000; }
  slot.n++;
  ipStore.set(ip, slot);
  return slot.n <= 10;
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
}

export async function POST(req, { params }) {
  try {
    await connectDb();

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!allowed(ip)) {
      return fail("RATE_LIMITED", "Too many submissions from this device. Please wait and try again.");
    }

    const church = await ChurchModel.findOne({ slug: params.slug, status: "active" }).lean();
    if (!church) return fail("NOT_FOUND", "Church not found.");

    const parsed = RegisterSchema.safeParse(await req.json());
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
    }

    // Build a minimal ctx for visitorService (no JWT)
    const ctx = { churchId: String(church._id), staffId: "public-form", role: "public" };
    const result = await registerVisitor(ctx, { ...parsed.data, source: "form" });

    return created({
      message: result.isReturning
        ? `Welcome back, ${result.visitor.fullName}! Glad to see you again.`
        : `Welcome, ${result.visitor.fullName}! We've noted your visit.`,
      isReturning: result.isReturning,
      churchName: church.name,
    });
  } catch (err) {
    console.error("[public visitor-register] error:", err.message, err.stack);
    return fail("SERVER_ERROR", "Could not register your visit. Please try again.", null, 500);
  }
}
