/**
 * Pax26 Church — identity service.
 * ChurchStaff: create owner (onboarding), invite, accept, login, token issuance.
 * Separate from Pax26 User auth (own secret + cookie).
 */
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import ChurchStaffModel from "./staffModel";
import ChurchModel from "./churchModel";
import { audit } from "./auditService";
import { randomToken } from "../shared/crypto";
import { effectiveLimits } from "./service";

const CHURCH_SECRET = () => {
  const s = process.env.CHURCH_SECRET_KEY;
  if (!s) throw new Error("CHURCH_SECRET_KEY not set");
  return s;
};

const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

/** Issue a church staff JWT. Web: 1d. Mobile flag: 30d. */
export function issueChurchToken(staff, { isMobile = false } = {}) {
  return jwt.sign(
    {
      staffId: String(staff._id),
      churchId: String(staff.churchId),
      role: staff.role,
      tokenVersion: staff.tokenVersion ?? 1,
    },
    CHURCH_SECRET(),
    { expiresIn: isMobile ? "30d" : "1d" },
  );
}

/** Create the founding owner staff during onboarding. */
export async function createOwnerStaff({ churchId, name, email, password }) {
  const normalized = email.toLowerCase().trim();
  const existing = await ChurchStaffModel.findOne({ churchId, email: normalized }).lean();
  if (existing) {
    throw Object.assign(new Error("This email is already registered to this church."), { code: "CONFLICT" });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  return ChurchStaffModel.create({
    churchId,
    staffType: "church",
    name: name.trim(),
    email: normalized,
    role: "owner",
    status: "active",
    passwordHash,
    inviteAcceptedAt: new Date(),
  });
}

/**
 * Invite a staff member. Owner/admin permission required upstream.
 * Enforces plan staff limit (staff + overrides) BEFORE creating the invite.
 */
export async function inviteStaff(ctx, { name, email, phone, role }) {
  const { churchId, staff: inviter } = ctx;
  const normalized = email.toLowerCase().trim();

  const church = await ChurchModel.findById(churchId).lean();
  if (!church) throw Object.assign(new Error("Church not found"), { code: "NOT_FOUND" });

  const limits = effectiveLimits(church);
  const currentStaff = await ChurchStaffModel.countDocuments({ churchId, status: { $ne: "disabled" } });
  if (limits.staff !== 0 && currentStaff >= limits.staff) {
    throw Object.assign(
      new Error(
        `Staff limit reached (${limits.staff}). ${church.subscription?.overrides?.extraStaff ? "" : "Upgrade your plan or contact Pax26 support to add more staff."}`,
      ),
      { code: "QUOTA_EXCEEDED" },
    );
  }

  // Role validation: system roles (except owner) or existing custom roles
  const systemRoles = ["admin", "secretary", "followup_officer", "department_head"];
  const customKeys = (church.customRoles ?? []).map((r) => r.key);
  if (role === "owner" || ![...systemRoles, ...customKeys].includes(role)) {
    throw Object.assign(new Error("Invalid role."), { code: "VALIDATION_ERROR" });
  }

  const dup = await ChurchStaffModel.findOne({ churchId, email: normalized }).lean();
  if (dup) throw Object.assign(new Error("This email has already been invited to this church."), { code: "CONFLICT" });

  const inviteToken = randomToken(32);
  const { createHash } = await import("node:crypto");
  const inviteTokenHash = createHash("sha256").update(inviteToken).digest("hex");
  const record = await ChurchStaffModel.create({
    churchId,
    staffType: "church",
    name: name.trim(),
    email: normalized,
    phone: phone || "",
    role,
    status: "invited",
    inviteTokenHash,
    inviteTokenExpiry: new Date(Date.now() + INVITE_TTL_MS),
    invitedByStaffId: inviter?._id ?? null,
  });

  await audit({
    churchId,
    actorType: "staff",
    actorId: ctx.staffId,
    actorEmail: inviter?.email ?? "",
    action: "church.staff.invited",
    entity: "ChurchStaff",
    entityId: String(record._id),
    after: { email: normalized, role },
  });

  const inviteUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://www.pax26.com"}/church/invite?token=${inviteToken}`;
  return { staff: record, inviteUrl, inviteToken };
}

/**
 * Accept an invite: look up by SHA-256 hash of the token, set password.
 */
export async function acceptInvite({ inviteToken, password }) {
  if (!inviteToken || !password || password.length < 8) {
    throw Object.assign(new Error("A valid invite token and a password of at least 8 characters are required."), { code: "VALIDATION_ERROR" });
  }

  const { createHash } = await import("node:crypto");
  const hash = createHash("sha256").update(inviteToken).digest("hex");

  const match = await ChurchStaffModel.findOne({
    status: "invited",
    inviteTokenHash: hash,
    inviteTokenExpiry: { $gt: new Date() },
  });

  if (!match) {
    throw Object.assign(new Error("This invite link is invalid or has expired. Please ask your church admin to resend it."), { code: "NOT_FOUND" });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  match.passwordHash = passwordHash;
  match.status = "active";
  match.inviteAcceptedAt = new Date();
  match.inviteTokenHash = null;
  match.tokenVersion = (match.tokenVersion ?? 1) + 1;
  await match.save();

  await audit({
    churchId: match.churchId,
    actorType: "staff",
    actorId: String(match._id),
    actorEmail: match.email,
    action: "church.staff.inviteAccepted",
    entity: "ChurchStaff",
    entityId: String(match._id),
  });

  return match;
}

/**
 * Login. Email is unique per church, so when an email serves multiple
 * churches the caller must pass churchSlug to disambiguate.
 * Returns { staff, church, token }.
 */
export async function loginStaff({ email, password, churchSlug, isMobile = false }) {
  const normalized = email?.toLowerCase().trim();
  if (!normalized || !password) {
    throw Object.assign(new Error("Email and password are required."), { code: "VALIDATION_ERROR" });
  }

  const query = { email: normalized, staffType: "church", status: "active" };
  let candidates = await ChurchStaffModel.find(query).lean();
  if (candidates.length > 1 && churchSlug) {
    const church = await ChurchModel.findOne({ slug: churchSlug.toLowerCase() }).select("_id").lean();
    candidates = candidates.filter((c) => String(c.churchId) === String(church?._id));
  }
  if (candidates.length > 1) {
    throw Object.assign(
      new Error("This email belongs to more than one church. Please include your church's URL name (e.g. graceassembly)."),
      { code: "VALIDATION_ERROR" },
    );
  }
  const staff = candidates[0];
  if (!staff || !staff.passwordHash) {
    throw Object.assign(new Error("Invalid email or password."), { code: "AUTH_REQUIRED" });
  }

  const match = await bcrypt.compare(password, staff.passwordHash);
  if (!match) {
    throw Object.assign(new Error("Invalid email or password."), { code: "AUTH_REQUIRED" });
  }

  const church = await ChurchModel.findById(staff.churchId).lean();
  if (!church || church.status !== "active") {
    throw Object.assign(new Error("This church account is not active."), { code: "FORBIDDEN" });
  }

  await ChurchStaffModel.updateOne({ _id: staff._id }, { $set: { lastLoginAt: new Date() } });

  const token = issueChurchToken(staff, { isMobile });
  return { staff: { ...staff, passwordHash: undefined }, church, token };
}

/** Disable/enable staff (admin). */
export async function setStaffStatus(ctx, staffId, status) {
  const staff = await ChurchStaffModel.findOne({ _id: staffId, churchId: ctx.churchId });
  if (!staff) throw Object.assign(new Error("Staff not found."), { code: "NOT_FOUND" });
  if (staff.role === "owner") {
    throw Object.assign(new Error("The church owner cannot be disabled."), { code: "FORBIDDEN" });
  }
  staff.status = status;
  staff.tokenVersion = (staff.tokenVersion ?? 1) + 1; // kill sessions
  await staff.save();
  await audit({
    churchId: ctx.churchId,
    actorType: "staff",
    actorId: ctx.staffId,
    action: `church.staff.${status}`,
    entity: "ChurchStaff",
    entityId: staffId,
  });
  return staff;
}

/** List staff for a church. */
export async function listStaff(churchId) {
  return ChurchStaffModel.find({ churchId }).select("-passwordHash -inviteTokenHash").lean();
}
