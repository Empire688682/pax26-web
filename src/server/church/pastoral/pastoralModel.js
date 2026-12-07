/**
 * Pax26 Church — Pastoral care models.
 *
 * PRIVACY RULES (enforced at API layer, documented here):
 * - PrayerRequest and PastoralCase are NEVER included in general dashboards.
 * - Only staff with pastoral.view / pastoral.manage permissions can read these.
 * - Never returned in bulk analytics or exports without explicit permission.
 * - Never used as AI training data or surface to other tenants.
 * - All access is audit-logged (see pastoralService.js).
 */
import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

/* ─── PrayerRequest ─── */
const PrayerRequestSchema = new mongoose.Schema({
  churchId:   { type: ObjectId, ref: "Church", required: true, index: true },
  submittedBy:{ type: ObjectId, ref: "ChurchMember", default: null }, // null = anonymous
  isAnonymous:{ type: Boolean, default: false },
  category:   { type: String, enum: ["healing","family","finances","guidance","thanksgiving","other"], default: "other" },
  content:    { type: String, required: true, maxlength: 3000 },
  // Restrict to prayer team only vs all pastoral staff
  isPublicToPrayerTeam: { type: Boolean, default: false },
  status:     { type: String, enum: ["open","praying","answered","closed"], default: "open" },
  assignedTo: { type: ObjectId, ref: "ChurchStaff", default: null },
  notes:      [{ body: { type: String, maxlength: 2000 }, byStaffId: { type: ObjectId }, at: { type: Date, default: Date.now }, _id: false }],
}, { timestamps: true });

PrayerRequestSchema.index({ churchId: 1, status: 1, createdAt: -1 });

/* ─── PastoralCase ─── */
const PastoralCaseSchema = new mongoose.Schema({
  churchId:   { type: ObjectId, ref: "Church",        required: true, index: true },
  subjectId:  { type: ObjectId, ref: "ChurchMember",  default: null },
  type:       { type: String, enum: ["prayer","welfare","counselling","bereavement","other"], default: "other" },
  title:      { type: String, required: true, maxlength: 200 },
  status:     { type: String, enum: ["open","active","resolved","closed"], default: "open" },
  assigneeId: { type: ObjectId, ref: "ChurchStaff",   default: null },
  notes: [{
    body:      { type: String, required: true, maxlength: 4000 },
    byStaffId: { type: ObjectId, ref: "ChurchStaff" },
    at:        { type: Date, default: Date.now },
    _id: false,
  }],
  appointments: [{
    at:         { type: Date },
    location:   { type: String, default: "" },
    notes:      { type: String, default: "" },
    completed:  { type: Boolean, default: false },
    _id: false,
  }],
}, { timestamps: true });

PastoralCaseSchema.index({ churchId: 1, status: 1, createdAt: -1 });
PastoralCaseSchema.index({ churchId: 1, subjectId: 1 });

export const PrayerRequestModel =
  mongoose.models.ChurchPrayerRequest || mongoose.model("ChurchPrayerRequest", PrayerRequestSchema);

export const PastoralCaseModel =
  mongoose.models.ChurchPastoralCase || mongoose.model("ChurchPastoralCase", PastoralCaseSchema);
