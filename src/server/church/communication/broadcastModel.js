/**
 * Pax26 Church — Broadcast + BroadcastRecipient + MessageTemplate models.
 */
import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

/* ─── MessageTemplate ─── */
const MessageTemplateSchema = new mongoose.Schema(
  {
    churchId: { type: ObjectId, ref: "Church", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    channel: { type: String, enum: ["whatsapp", "sms", "email"], default: "whatsapp" },
    category: { type: String, enum: ["UTILITY", "MARKETING", "AUTHENTICATION"], default: "UTILITY" },
    language: { type: String, default: "en" },
    // For free-text in-session messages OR simple text bodies
    body: { type: String, maxlength: 4096 },
    // Official Meta template fields (Phase 2+ approval flow)
    metaTemplateName: { type: String, default: "" },
    metaTemplateId: { type: String, default: "" },
    metaStatus: {
      type: String,
      enum: ["draft", "submitted", "approved", "rejected", "paused"],
      default: "draft",
    },
  },
  { timestamps: true },
);
MessageTemplateSchema.index({ churchId: 1, channel: 1 });

/* ─── Broadcast ─── */
const BroadcastSchema = new mongoose.Schema(
  {
    churchId: { type: ObjectId, ref: "Church", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    channel: { type: String, enum: ["whatsapp", "sms", "email"], default: "whatsapp" },
    templateId: { type: ObjectId, ref: "ChurchMessageTemplate", default: null },
    // Free text body used for session messages (24h window) or draft review
    body: { type: String, maxlength: 4096 },
    // Meta-approved template name to use instead of free text (required for cold outreach)
    metaTemplateName: { type: String, default: "" },
    // Segment: snapshot of members at scheduling time
    segment: {
      filter: { type: mongoose.Schema.Types.Mixed, default: {} },
      recipientCount: { type: Number, default: 0 },
    },
    status: {
      type: String,
      enum: ["draft", "pending_approval", "approved", "sending", "done", "failed", "cancelled"],
      default: "draft",
      index: true,
    },
    scheduledAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    approvedBy: { type: ObjectId, ref: "ChurchStaff", default: null },
    submittedBy: { type: ObjectId, ref: "ChurchStaff", required: true },
    stats: {
      queued: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
  },
  { timestamps: true },
);
BroadcastSchema.index({ churchId: 1, status: 1, scheduledAt: -1 });

/* ─── BroadcastRecipient ─── */
const BroadcastRecipientSchema = new mongoose.Schema(
  {
    churchId: { type: ObjectId, ref: "Church", required: true, index: true },
    broadcastId: { type: ObjectId, ref: "ChurchBroadcast", required: true, index: true },
    memberId: { type: ObjectId, ref: "ChurchMember", default: null },
    phone: { type: String, required: true },
    waMessageId: { type: String, default: "" },
    status: {
      type: String,
      enum: ["queued", "sent", "delivered", "read", "failed", "opted_out"],
      default: "queued",
    },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: "" },
    sentAt: { type: Date, default: null },
  },
  { timestamps: true },
);
// Idempotency: one record per member per broadcast
BroadcastRecipientSchema.index({ broadcastId: 1, memberId: 1 }, { unique: true, sparse: true });
BroadcastRecipientSchema.index({ broadcastId: 1, status: 1 });

export const MessageTemplateModel =
  mongoose.models.ChurchMessageTemplate || mongoose.model("ChurchMessageTemplate", MessageTemplateSchema);

export const BroadcastModel =
  mongoose.models.ChurchBroadcast || mongoose.model("ChurchBroadcast", BroadcastSchema);

export const BroadcastRecipientModel =
  mongoose.models.ChurchBroadcastRecipient || mongoose.model("ChurchBroadcastRecipient", BroadcastRecipientSchema);
