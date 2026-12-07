/**
 * Pax26 Church — membership service.
 * All queries are churchId-scoped. Plan limit (100 + overrides) enforced on create.
 */
import MemberModel from "./memberModel";
import ChurchModel from "../tenancy/churchModel";
import { effectiveLimits } from "../tenancy/service";
import { audit } from "../tenancy/auditService";

function normalizePhone(raw) {
  if (!raw) return "";
  return String(raw).replace(/[^\d]/g, "");
}

/**
 * List members with filtering/search/pagination.
 * Extra guard: churchId always from ctx — a caller can never request another church.
 */
export async function listMembers(ctx, { status, q, page = 1, limit = 25, sort = "-createdAt" }) {
  const filter = { churchId: ctx.churchId };
  if (status) filter.status = status;
  if (q) filter.$or = [
    { fullName: { $regex: q, $options: "i" } },
    { phone: { $regex: q } },
    { email: { $regex: q, $options: "i" } },
  ];
  limit = Math.min(Math.max(1, Number(limit) || 25), 100);
  page = Math.max(1, Number(page) || 1);

  const [items, total] = await Promise.all([
    MemberModel.find(filter).sort(sort).skip((page - 1) * limit).limit(limit)
      .select("-notes -history").lean(),
    MemberModel.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

/** Get one member (tenant compound filter = isolation by construction). */
export async function getMember(ctx, memberId) {
  return MemberModel.findOne({ _id: memberId, churchId: ctx.churchId })
    .lean();
}

/**
 * Create a member. Enforces plan member limit + dedupe (phone/name).
 */
export async function createMember(ctx, data) {
  const church = await ChurchModel.findById(ctx.churchId).lean();
  const limits = effectiveLimits(church);
  const count = await MemberModel.countDocuments({ churchId: ctx.churchId, status: { $ne: "archived" } });
  if (limits.members !== 0 && count >= limits.members) {
    throw Object.assign(
      new Error(`Member limit reached (${limits.members}). Upgrade your plan or contact Pax26 support.`),
      { code: "QUOTA_EXCEEDED" },
    );
  }

  const phone = normalizePhone(data.phone);
  if (phone) {
    const dup = await MemberModel.findOne({ churchId: ctx.churchId, phone }).lean();
    if (dup) {
      throw Object.assign(
        new Error(`A member with phone ${phone} already exists: ${dup.fullName}.`),
        { code: "CONFLICT" },
      );
    }
  }
  // Fuzzy name duplicate warning (not a hard block)
  const nameDup = await MemberModel.findOne({
    churchId: ctx.churchId,
    fullName: { $regex: `^${data.fullName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
  }).lean();

  const member = await MemberModel.create({
    churchId: ctx.churchId,
    fullName: data.fullName.trim(),
    phone,
    email: (data.email || "").toLowerCase().trim(),
    gender: data.gender || "",
    dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
    photoUrl: data.photoUrl || "",
    address: data.address || "",
    status: data.status || "new",
    source: data.source || "manual",
    campusId: data.campusId || null,
    emergencyContact: data.emergencyContact || { name: "", phone: "", relationship: "" },
    consent: { whatsapp: data.consentWhatsapp !== false, email: !!data.consentEmail },
  });

  await audit({
    churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId,
    action: "members.created", entity: "Member", entityId: String(member._id),
    after: { fullName: member.fullName, status: member.status },
  });

  return { member, nameDuplicateWarning: nameDup ? `A member with a similar name exists: ${nameDup.fullName}` : null };
}

/** Update a member (whitelisted fields + status history trail). */
export async function updateMember(ctx, memberId, patch) {
  const member = await MemberModel.findOne({ _id: memberId, churchId: ctx.churchId });
  if (!member) throw Object.assign(new Error("Member not found."), { code: "NOT_FOUND" });

  const allowed = ["fullName", "email", "gender", "photoUrl", "address", "campusId", "householdId", "emergencyContact", "dateOfBirth"];
  const changes = [];

  if (patch.status && patch.status !== member.status) {
    changes.push({ field: "status", from: member.status, to: patch.status, byStaffId: ctx.staffId });
    member.history.push(...changes);
    member.status = patch.status;
  }
  if (patch.phone !== undefined && patch.phone !== member.phone) {
    const phone = normalizePhone(patch.phone);
    if (phone) {
      const dup = await MemberModel.findOne({ churchId: ctx.churchId, phone, _id: { $ne: member._id } }).lean();
      if (dup) throw Object.assign(new Error(`Phone ${phone} already used by ${dup.fullName}.`), { code: "CONFLICT" });
    }
    member.phone = phone;
  }
  if (patch.consentWhatsapp !== undefined) member.consent.whatsapp = !!patch.consentWhatsapp;
  if (patch.consentEmail !== undefined) member.consent.email = !!patch.consentEmail;
  if (patch.notes?.body) {
    member.notes.push({ body: patch.notes.body, byStaffId: ctx.staffId });
  }
  for (const k of allowed) {
    if (patch[k] !== undefined) member[k] = patch[k];
  }

  await member.save();
  await audit({
    churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId,
    action: "members.updated", entity: "Member", entityId: memberId,
    after: { fullName: member.fullName, status: member.status },
  });
  return member;
}

/** Soft archive (never hard-delete member records — data governance). */
export async function archiveMember(ctx, memberId) {
  const member = await MemberModel.findOne({ _id: memberId, churchId: ctx.churchId });
  if (!member) throw Object.assign(new Error("Member not found."), { code: "NOT_FOUND" });
  member.history.push({ field: "status", from: member.status, to: "archived", byStaffId: ctx.staffId });
  member.status = "archived";
  await member.save();
  await audit({
    churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId,
    action: "members.archived", entity: "Member", entityId: memberId,
  });
  return member;
}

/** Members with WhatsApp consent (broadcast segment source). */
export async function whatsappConsentingMembers(churchId, { status = "active" } = {}) {
  return MemberModel.find({
    churchId,
    "consent.whatsapp": true,
    phone: { $ne: "" },
    status: { $in: ["active", "new"] },
  }).select("fullName phone").lean();
}

/** Count helpers for dashboard. */
export async function memberCounts(churchId) {
  const [total, active, newM, visitors, inactive] = await Promise.all([
    MemberModel.countDocuments({ churchId, status: { $ne: "archived" } }),
    MemberModel.countDocuments({ churchId, status: "active" }),
    MemberModel.countDocuments({ churchId, status: "new" }),
    MemberModel.countDocuments({ churchId, status: "visitor" }),
    MemberModel.countDocuments({ churchId, status: "inactive" }),
  ]);
  return { total, active, new: newM, visitors, inactive };
}
