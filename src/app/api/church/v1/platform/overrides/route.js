/**
 * POST /api/church/v1/platform/overrides
 *
 * PLATFORM SUPER ADMIN ONLY (pax26 platform team — e.g. granting the
 * founder's church +500 WhatsApp messages on top of its 100 free).
 *
 * Auth: x-platform-key header must match PLATFORM_ADMIN_KEY env.
 * (The pax26-admin Express backend can call this server-to-server with the
 *  same key; a richer platform-admin JWT can replace this later.)
 *
 * Body: { churchId, extraWhatsappMessages?, extraMembers?, extraStaff?, notes? }
 */
import { z } from "zod";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail, ok } from "@/server/church/shared/responses";
import { setQuotaOverrides, effectiveLimits } from "@/server/church/tenancy/service";
import ChurchModel from "@/server/church/tenancy/churchModel";

const OverrideSchema = z.object({
  churchId: z.string().min(5).max(40),
  extraWhatsappMessages: z.number().int().min(0).max(1_000_000).optional(),
  extraMembers: z.number().int().min(0).max(1_000_000).optional(),
  extraStaff: z.number().int().min(0).max(1000).optional(),
  notes: z.string().max(300).optional(),
});

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
}

export async function POST(req) {
  try {
    await connectDb();

    // ── Platform key check ─────────────────────────────────
    const key = req.headers.get("x-platform-key");
    if (!process.env.PLATFORM_ADMIN_KEY || key !== process.env.PLATFORM_ADMIN_KEY) {
      return fail("AUTH_REQUIRED", "Platform authorization required.");
    }

    const parsed = OverrideSchema.safeParse(await req.json());
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Please check the request fields.", parsed.error.flatten().fieldErrors);
    }

    const church = await ChurchModel.findById(parsed.data.churchId).lean();
    if (!church) return fail("NOT_FOUND", "Church not found.");

    const admin = { id: "platform", email: "platform@pax26.com" };
    const updated = await setQuotaOverrides(parsed.data.churchId, parsed.data, admin);

    return ok({
      churchId: parsed.data.churchId,
      overrides: updated.subscription?.overrides,
      effectiveLimits: effectiveLimits(updated),
    });
  } catch (err) {
    console.error("[platform overrides] error:", err.message, err.stack);
    return fail("SERVER_ERROR", "Could not update overrides.", null, 500);
  }
}
