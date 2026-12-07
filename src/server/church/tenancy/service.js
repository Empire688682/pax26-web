/**
 * Pax26 Church — tenancy service.
 * Church CRUD, slug rules, effective limits (plan + overrides), module flags.
 */
import ChurchModel, { RESERVED_SLUGS } from "./churchModel";
import AuditLogModel from "./auditModel";
import { encryptSecret, decryptSecret } from "../shared/crypto";

/** Base plan catalogue (also seeded into PlanModel with product:"church" in Phase 6). */
export const CHURCH_PLANS = {
  starter:   { members: 100,  staff: 1,  whatsappMessages: 100,   departments: 3,  campuses: 1 },
  growth:    { members: 1000, staff: 10, whatsappMessages: 3000,  departments: 15, campuses: 2 },
  pro:       { members: 5000, staff: 25, whatsappMessages: 15000, departments: 0, campuses: 5 }, // 0 = unlimited
  enterprise:{ members: 0,   staff: 0,  whatsappMessages: 0,     departments: 0,  campuses: 0 },
};

/** Validate a proposed slug. Returns { ok, reason } */
export function validateSlug(slug) {
  if (!slug || slug.length < 3) return { ok: false, reason: "Slug must be at least 3 characters." };
  if (!/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/.test(slug)) {
    return { ok: false, reason: "Slug may only contain a-z, 0-9 and hyphens, and cannot start or end with a hyphen." };
  }
  if (RESERVED_SLUGS.has(slug)) return { ok: false, reason: "That slug is reserved. Choose another." };
  return { ok: true };
}

/** Check slug availability. */
export async function isSlugAvailable(slug) {
  const existing = await ChurchModel.findOne({ slug }).select("_id").lean();
  return !existing;
}

/** Create a church (onboarding step). Returns the created doc. */
export async function createChurch({ name, slug, timezone, country }) {
  const slugCheck = validateSlug(slug);
  if (!slugCheck.ok) throw Object.assign(new Error(slugCheck.reason), { code: "VALIDATION_ERROR" });
  if (!(await isSlugAvailable(slug))) {
    throw Object.assign(new Error("That church URL is already taken."), { code: "CONFLICT" });
  }
  return ChurchModel.create({
    name: name.trim(),
    slug,
    timezone: timezone || "Africa/Lagos",
    country: country || "NG",
    subscription: {
      plan: "starter",
      status: "free",
      limits: { ...CHURCH_PLANS.starter },
    },
  });
}

/** Effective limits = plan limits + platform-admin overrides. 0 = unlimited. */
export function effectiveLimits(church) {
  const plan = church.subscription?.plan ?? "starter";
  const base = church.subscription?.limits ?? CHURCH_PLANS[plan] ?? CHURCH_PLANS.starter;
  const ov = church.subscription?.overrides ?? {};
  const eff = {
    members: base.members === 0 ? 0 : base.members + (ov.extraMembers || 0),
    staff: base.staff === 0 ? 0 : base.staff + (ov.extraStaff || 0),
    whatsappMessages:
      base.whatsappMessages === 0
        ? 0
        : base.whatsappMessages + (ov.extraWhatsappMessages || 0),
    departments: base.departments,
    campuses: base.campuses,
  };
  return eff;
}

/** WhatsApp message quota left this cycle (0 limit = unlimited → Infinity). */
export function whatsappQuotaLeft(church) {
  const eff = effectiveLimits(church);
  if (eff.whatsappMessages === 0) return Infinity;
  const used = church.subscription?.usage?.whatsappMessagesThisMonth ?? 0;
  return Math.max(0, eff.whatsappMessages - used);
}

/** Atomically consume one WhatsApp message slot. Returns remaining or -1 when over quota. */
export async function consumeWhatsappQuota(churchId) {
  const church = await ChurchModel.findById(churchId).select("subscription");
  if (!church) return -1;
  const left = whatsappQuotaLeft(church);
  if (left <= 0) return -1;
  await ChurchModel.updateOne(
    { _id: churchId },
    { $inc: { "subscription.usage.whatsappMessagesThisMonth": 1 } },
  );
  return left - 1;
}

/**
 * Store WhatsApp credentials (encrypted token).
 * Platform-side; called from onboarding / settings flows.
 */
export async function setWhatsappCredentials(churchId, { accessToken, wabaId, phoneNumberId, displayPhone }) {
  const update = { "whatsapp.connected": true, "whatsapp.connectedAt": new Date() };
  if (accessToken) update["whatsapp.accessTokenEnc"] = encryptSecret(accessToken);
  if (wabaId) update["whatsapp.wabaId"] = wabaId;
  if (phoneNumberId) update["whatsapp.phoneNumberId"] = phoneNumberId;
  if (displayPhone) update["whatsapp.displayPhone"] = displayPhone;
  const doc = await ChurchModel.findByIdAndUpdate(churchId, update, { new: true }).lean();
  return doc;
}

/** Read decrypted token (server-side only — never returned over API). */
export function getWhatsappToken(churchDoc) {
  if (!churchDoc?.whatsapp?.accessTokenEnc) return null;
  return decryptSecret(churchDoc.whatsapp.accessTokenEnc);
}

/** Find a church by WhatsApp phoneNumberId (webhook tenant resolution). */
export async function findChurchByPhoneNumberId(phoneNumberId) {
  return ChurchModel.findOne({ "whatsapp.phoneNumberId": phoneNumberId }).lean();
}

/** Update church profile fields (whitelisted). */
export async function updateChurchProfile(churchId, patch, actor) {
  const allowed = [
    "name", "tagline", "about", "logoUrl", "bannerUrl", "branding", "address",
    "city", "state", "country", "phone", "email", "website", "denomination",
    "churchType", "timezone", "languages", "serviceSchedules",
  ];
  const update = {};
  for (const k of allowed) if (patch[k] !== undefined) update[k] = patch[k];

  const before = await ChurchModel.findById(churchId).lean();
  const after = await ChurchModel.findByIdAndUpdate(churchId, update, { new: true }).lean();

  await AuditLogModel.create({
    churchId,
    actorType: "staff",
    actorId: actor?.staffId ?? "",
    actorEmail: actor?.email ?? "",
    action: "church.settings.updated",
    entity: "Church",
    entityId: String(churchId),
    before: { name: before?.name, timezone: before?.timezone },
    after: { name: after?.name, timezone: after?.timezone },
  });
  return after;
}

/**
 * PLATFORM-ADMIN ONLY: grant/revoke quota overrides (owner requirement —
 * e.g. founder's church gets +500 messages on top of the 100 free).
 * Must be called from a platform-admin-authenticated context.
 */
export async function setQuotaOverrides(churchId, overrides, platformAdmin) {
  const before = await ChurchModel.findById(churchId).select("subscription.overrides").lean();
  const after = await ChurchModel.findByIdAndUpdate(
    churchId,
    {
      $set: {
        "subscription.overrides": {
          extraWhatsappMessages: overrides.extraWhatsappMessages ?? before?.subscription?.overrides?.extraWhatsappMessages ?? 0,
          extraMembers: overrides.extraMembers ?? before?.subscription?.overrides?.extraMembers ?? 0,
          extraStaff: overrides.extraStaff ?? before?.subscription?.overrides?.extraStaff ?? 0,
          notes: overrides.notes ?? "",
          grantedBy: platformAdmin?.id ?? "platform",
          grantedAt: new Date(),
        },
      },
    },
    { new: true },
  ).lean();

  await AuditLogModel.create({
    churchId,
    actorType: "platform",
    actorId: platformAdmin?.id ?? "platform",
    actorEmail: platformAdmin?.email ?? "",
    action: "church.overrides.set",
    entity: "Church",
    entityId: String(churchId),
    before: before?.subscription?.overrides ?? null,
    after: after?.subscription?.overrides ?? null,
  });
  return after;
}
