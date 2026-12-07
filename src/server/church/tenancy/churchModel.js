/**
 * Pax26 Church — Church (tenant) model.
 * One document per church. Everything else hangs off churchId.
 */
import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const ChurchSchema = new mongoose.Schema(
  {
    // ── Identity ──────────────────────────────────────────
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 60,
      match: [/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/, "Slug must be 3-60 chars: a-z, 0-9, hyphens"],
    },

    // ── Profile ───────────────────────────────────────────
    tagline: { type: String, default: "", maxlength: 200 },
    about: { type: String, default: "", maxlength: 5000 },
    logoUrl: { type: String, default: "" },
    bannerUrl: { type: String, default: "" },
    branding: {
      primaryColor: { type: String, default: "#1a56db" },
      secondaryColor: { type: String, default: "#f5f5f5" },
    },
    address: { type: String, default: "" },
    city: { type: String, default: "" },
    state: { type: String, default: "" },
    country: { type: String, default: "NG" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    website: { type: String, default: "" },
    denomination: { type: String, default: "" },
    churchType: {
      type: String,
      enum: ["church", "ministry", "fellowship", "campus", "other"],
      default: "church",
    },

    timezone: { type: String, default: "Africa/Lagos" },
    languages: [{ type: String, default: ["en"] }],

    // Recurring service schedule
    serviceSchedules: [
      {
        name: { type: String, required: true }, // e.g. "Sunday Service"
        weekday: { type: Number, min: 0, max: 6 }, // 0=Sunday
        startTime: { type: String }, // "09:00"
        endTime: { type: String },
        campusId: { type: ObjectId, ref: "Campus", default: null },
        _id: false,
      },
    ],

    // ── WhatsApp (per-tenant Cloud API credentials) ────────
    whatsapp: {
      connected: { type: Boolean, default: false },
      // ENCRYPTED at rest (AES-256-GCM) — see shared/crypto
      accessTokenEnc: { type: String, default: "" },
      wabaId: { type: String, default: "" },
      phoneNumberId: { type: String, default: "", index: true },
      displayPhone: { type: String, default: "" },
      connectedAt: { type: Date, default: null },
    },

    // ── Module activation (feature flags, backend-enforced) ─
    modules: {
      membership:    { type: Boolean, default: true },
      visitors:      { type: Boolean, default: true },
      followup:      { type: Boolean, default: true },
      communication: { type: Boolean, default: true },
      attendance:    { type: Boolean, default: true },
      departments:   { type: Boolean, default: true },
      events:        { type: Boolean, default: true },
      pastoral:      { type: Boolean, default: true },
      sermons:       { type: Boolean, default: true },
      media:         { type: Boolean, default: false },
      finance:       { type: Boolean, default: false },
      analytics:     { type: Boolean, default: true },
    },

    // ── Custom roles (subset of owner permissions, validated in rbac) ─
    customRoles: [
      {
        key: { type: String, required: true },
        name: { type: String, required: true },
        permissions: [{ type: String }],
        _id: false,
      },
    ],

    // ── Subscription & quotas ─────────────────────────────
    subscription: {
      plan: { type: String, enum: ["starter", "growth", "pro", "enterprise"], default: "starter" },
      cycle: { type: String, enum: ["monthly", "annual"], default: "monthly" },
      startedAt: { type: Date, default: Date.now },
      expiresAt: { type: Date, default: null },
      autoRenew: { type: Boolean, default: true },
      status: { type: String, enum: ["trial", "active", "past_due", "cancelled", "free"], default: "free" },
      // Plan-limit snapshot for the current cycle
      limits: {
        members: { type: Number, default: 100 },
        staff: { type: Number, default: 1 },
        whatsappMessages: { type: Number, default: 100 },
        departments: { type: Number, default: 3 },
        campuses: { type: Number, default: 1 },
      },
      // ── PLATFORM-ADMIN QUOTA OVERRIDES (owner-approved) ──
      // Stacks ON TOP of plan limits. Grantable only by platform super admin,
      // every change audit-logged. E.g. founder's church: 100 + 500 = 600 msgs.
      overrides: {
        extraWhatsappMessages: { type: Number, default: 0 },
        extraMembers: { type: Number, default: 0 },
        extraStaff: { type: Number, default: 0 },
        notes: { type: String, default: "" },
        grantedBy: { type: String, default: "" }, // platform admin id/email
        grantedAt: { type: Date, default: null },
      },
      // Usage counters (reset by lifecycle cron)
      usage: {
        whatsappMessagesThisMonth: { type: Number, default: 0 },
        usageMonth: { type: String, default: "" }, // "2026-12"
      },
      // Lifecycle tracking
      reminderSent: { type: Boolean, default: false },
    },

    // ── Lifecycle ─────────────────────────────────────────
    status: { type: String, enum: ["active", "suspended", "deleted"], default: "active" },
    ownerStaffId: { type: ObjectId, ref: "ChurchStaff", default: null, index: true },
    resellerId: { type: String, default: null }, // future white-label partner

    // Future: dedicated DB for enterprise tier
    dbOverride: { type: String, default: null },
  },
  { timestamps: true },
);

const ChurchModel = mongoose.models.Church || mongoose.model("Church", ChurchSchema);
export default ChurchModel;

/** Reserved slugs that can never be used by a church */
export const RESERVED_SLUGS = new Set([
  "admin", "api", "app", "auth", "church", "churches", "dashboard", "login",
  "logout", "signup", "register", "settings", "support", "help", "www",
  "pax26", "pax", "onboard", "onboarding", "staff", "me", "public",
]);
