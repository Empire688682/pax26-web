import mongoose from "mongoose";

const StaffSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      default: "",
    },
    role: {
      type: String,
      enum: ["agent", "manager"],
      default: "agent",
    },
    status: {
      type: String,
      enum: ["active", "invited", "disabled"],
      default: "invited",
    },
    avatar: {
      type: String,
      default: "",
    },
    // ── Authentication ──────────────────────────────────────
    passwordHash: {
      type: String,
      default: null,
    },
    // ── Invite flow ─────────────────────────────────────────
    inviteToken: {
      type: String,
      default: null,
      index: true,
    },
    inviteTokenExpiry: {
      type: Date,
      default: null,
    },
    inviteAcceptedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

const StaffModel = mongoose.models.Staff || mongoose.model("Staff", StaffSchema);

export default StaffModel;
