/**
 * GET  /api/church/v1/church   — settings + effective limits (staff view)
 * PATCH /api/church/v1/church  — update whitelisted profile fields
 */
import { z } from "zod";
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { effectiveLimits, updateChurchProfile } from "@/server/church/tenancy/service";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const GET = withChurchRoute(async (ctx) => {
  // Re-fetch from DB to get the latest state (not the cached ctx.church)
  const { default: ChurchModel } = await import("@/server/church/tenancy/churchModel");
  const church = await ChurchModel.findById(ctx.churchId).lean();

  return ok({
    church: {
      _id: church._id,
      name: church.name,
      slug: church.slug,
      tagline: church.tagline,
      about: church.about,
      logoUrl: church.logoUrl,
      bannerUrl: church.bannerUrl,
      branding: church.branding,
      address: church.address,
      city: church.city,
      state: church.state,
      country: church.country,
      phone: church.phone,
      email: church.email,
      website: church.website,
      denomination: church.denomination,
      churchType: church.churchType,
      timezone: church.timezone,
      languages: church.languages,
      serviceSchedules: church.serviceSchedules,
      modules: church.modules,
      customRoles: church.customRoles,
      // WhatsApp connection status (safe fields only — token never exposed)
      whatsapp: {
        connected:    church.whatsapp?.connected    || false,
        phoneNumberId:church.whatsapp?.phoneNumberId|| "",
        displayPhone: church.whatsapp?.displayPhone || "",
        wabaId:       church.whatsapp?.wabaId       || "",
        connectedAt:  church.whatsapp?.connectedAt  || null,
      },
      subscription: {
        plan:      church.subscription?.plan,
        status: church.subscription?.status,
        expiresAt: church.subscription?.expiresAt,
        overrides: church.subscription?.overrides, // visible to owner for transparency
        usage: church.subscription?.usage,
      },
      limits: effectiveLimits(church),
      // never expose: whatsapp.accessTokenEnc, dbOverride, resellerId
    },
  });
}, { permission: "church.settings.view" });

const PatchSchema = z.object({
  name: z.string().min(3).max(120).optional(),
  tagline: z.string().max(200).optional(),
  about: z.string().max(5000).optional(),
  logoUrl: z.string().url().max(500).optional(),
  bannerUrl: z.string().url().max(500).optional(),
  branding: z.object({
    primaryColor: z.string().max(20).optional(),
    secondaryColor: z.string().max(20).optional(),
  }).optional(),
  address: z.string().max(300).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  country: z.string().length(2).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  website: z.string().url().max(300).optional(),
  denomination: z.string().max(120).optional(),
  churchType: z.enum(["church", "ministry", "fellowship", "campus", "other"]).optional(),
  timezone: z.string().max(60).optional(),
  languages: z.array(z.string().max(10)).max(10).optional(),
  serviceSchedules: z.array(z.object({
    name: z.string().max(80),
    weekday: z.number().int().min(0).max(6).optional(),
    startTime: z.string().max(10).optional(),
    endTime: z.string().max(10).optional(),
  })).max(10).optional(),
});

export const PATCH = withChurchRoute(async (ctx, req) => {
  const parsed = PatchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
  }
  const updated = await updateChurchProfile(ctx.churchId, parsed.data, ctx.staff);
  return ok({ church: { name: updated.name, timezone: updated.timezone } });
}, { permission: "church.settings.manage" });
