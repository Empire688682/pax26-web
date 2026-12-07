/**
 * Pax26 Church — Visitor model + FollowUp model.
 */
import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const VisitorSchema = new mongoose.Schema(
  {
    churchId: { type: ObjectId, ref: "Church", required: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 150 },
    phone: { type: String, default: "" },
    email: { type: String, lowercase: true, trim: true, default: "" },
    gender: { type: String, enum: ["male", "female", ""], default: "" },
    photoUrl: { type: String, default: "" },

    firstVisitDate: { type: Date, default: Date.now },
    lastVisitDate: { type: Date, default: Date.now },
    visitCount: { type: Number, default: 1 },
    source: { type: String, enum: ["qr", "form", "manual"], default: "manual" },

    // Consent — REQUIRED before any outbound message
    consent: {
      contact: { type: Boolean, default: false },
      whatsapp: { type: Boolean, default: false },
      recordedAt: { type: Date, default: Date.now },
    },

    status: {
      type: String,
      enum: ["new", "contacting", "returning", "converted", "lost"],
      default: "new",
      index: true,
    },

    assignedToStaffId: { type: ObjectId, ref: "ChurchStaff", default: null, index: true },
    convertedMemberId: { type: ObjectId, ref: "ChurchMember", default: null },
    notes: [
      { body: { type: String, maxlength: 2000 }, byStaffId: { type: ObjectId, ref: "ChurchStaff" }, at: { type: Date, default: Date.now }, _id: false },
    ],
  },
  { timestamps: true },
);

VisitorSchema.index({ churchId: 1, phone: 1 }, { unique: true, sparse: true });
VisitorSchema.index({ churchId: 1, status: 1, createdAt: -1 });

const VisitorModel = mongoose.models.ChurchVisitor || mongoose.model("ChurchVisitor", VisitorSchema);

/* ─────────────────────────────────────────────────────────── */

const FollowUpSchema = new mongoose.Schema(
  {
    churchId: { type: ObjectId, ref: "Church", required: true, index: true },
    visitorId: { type: ObjectId, ref: "ChurchVisitor", required: true, index: true },

    officerStaffId: { type: ObjectId, ref: "ChurchStaff", required: true, index: true },

    // Default schedule: T+2d, T+7d, T+30d (church-configurable later via templates)
    tasks: [
      {
        label: { type: String, default: "" }, // "First call", "Week-1 check-in"
        dueAt: { type: Date, required: true },
        type: { type: String, enum: ["call", "whatsapp", "visit", "none"], default: "call" },
        status: { type: String, enum: ["pending", "done", "skipped", "overdue"], default: "pending" },
        completedAt: { type: Date, default: null },
        outcome: { type: String, default: "" },
      },
    ],
    nextActionAt: { type: Date, default: null, index: true },
    isOverdue: { type: Boolean, default: false },
    escalationCount: { type: Number, default: 0 },

    activityLog: [
      {
        at: { type: Date, default: Date.now },
        channel: { type: String, enum: ["call", "whatsapp", "visit", "note", "system"] },
        note: { type: String, maxlength: 2000 },
        outcome: { type: String, enum: ["reached", "no_answer", "callback_later", "declined", ""] , default: "" },
        byStaffId: { type: ObjectId, ref: "ChurchStaff" },
      },
    ],
  },
  { timestamps: true },
);

FollowUpSchema.index({ churchId: 1, officerStaffId: 1, isOverdue: 1 });

const FollowUpModel = mongoose.models.ChurchFollowUp || mongoose.model("ChurchFollowUp", FollowUpSchema);

export { VisitorModel, FollowUpModel };
