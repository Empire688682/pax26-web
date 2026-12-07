/**
 * Pax26 Church — ChurchStaff model.
 *
 * COMPLETELY SEPARATE from Pax26 `User` and from seller `Staff`:
 *   - own collection, own secret (CHURCH_SECRET_KEY), own cookie (ChurchToken)
 *   - `staffType: "church"` tag for absolute disambiguation anywhere
 *   - never appears in Pax26 admin "users" listings
 */
import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const ChurchStaffSchema = new mongoose.Schema(
  {
    churchId: { type: ObjectId, ref: "Church", required: true, index: true },
    staffType: { type: String, default: "church", enum: ["church"] },

    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: { type: String, default: "" },

    role: {
      type: String,
      required: true,
      // system roles + per-church custom role keys (validated in service layer)
      default: "followup_officer",
    },

    status: {
      type: String,
      enum: ["invited", "active", "disabled"],
      default: "invited",
    },

    passwordHash: { type: String, default: null },

    avatarUrl: { type: String, default: "" },
    title: { type: String, default: "" }, // e.g. "Lead Follow-up Officer"

    // ── Invite flow (72-hour crypto token, mirrors Pax26 staff pattern) ─
    // Token stored as SHA-256 hash (indexed, lookup by hash); plaintext only
    // ever lives in the invite email link.
    inviteTokenHash: { type: String, default: null, index: true },
    inviteTokenExpiry: { type: Date, default: null },
    inviteAcceptedAt: { type: Date, default: null },
    invitedByStaffId: { type: ObjectId, ref: "ChurchStaff", default: null },

    // ── Session control ──────────────────────────────────
    // Bump to invalidate all tokens for this staff (password/role change)
    tokenVersion: { type: Number, default: 1 },
    lastLoginAt: { type: Date, default: null },

    // ── Notification preferences ─────────────────────────
    notifyPrefs: {
      newVisitor: { type: Boolean, default: true },
      followupOverdue: { type: Boolean, default: true },
      broadcasts: { type: Boolean, default: false },
    },
  },
  { timestamps: true },
);

// One email per church (same person can serve multiple churches separately)
ChurchStaffSchema.index({ churchId: 1, email: 1 }, { unique: true });

const ChurchStaffModel =
  mongoose.models.ChurchStaff || mongoose.model("ChurchStaff", ChurchStaffSchema);

export default ChurchStaffModel;
