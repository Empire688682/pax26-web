/**
 * Pax26 Church — AuditLog model.
 * Write-only trail: sensitive reads, config changes, grants, broadcasts.
 * Retention: 24 months (purge via cron, Phase 2).
 */
import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const AuditLogSchema = new mongoose.Schema(
  {
    churchId: { type: ObjectId, ref: "Church", required: true, index: true },
    actorType: { type: String, enum: ["staff", "system", "platform"], required: true },
    actorId: { type: String, default: "" },        // staffId or "platform:<adminId>"
    actorEmail: { type: String, default: "" },
    action: { type: String, required: true },       // e.g. "church.overrides.granted"
    entity: { type: String, default: "" },          // "Member", "Broadcast", "Church"
    entityId: { type: String, default: "" },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    ip: { type: String, default: "" },
    at: { type: Date, default: Date.now, index: true },
  },
  { capped: false, versionKey: false },
);

// Query patterns: recent activity per church; per-entity history
AuditLogSchema.index({ churchId: 1, at: -1 });
AuditLogSchema.index({ churchId: 1, entity: 1, entityId: 1, at: -1 });

const AuditLogModel =
  mongoose.models.ChurchAuditLog || mongoose.model("ChurchAuditLog", AuditLogSchema);

export default AuditLogModel;
