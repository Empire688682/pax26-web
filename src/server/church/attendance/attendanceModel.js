import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const ServiceSessionSchema = new mongoose.Schema({
  churchId: { type: ObjectId, ref: "Church", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 }, // "Sunday Service", "Midweek"
  weekday: { type: Number, min: 0, max: 6 },   // 0=Sun
  startTime: { type: String, default: "" },
  endTime:   { type: String, default: "" },
  campusId:  { type: ObjectId, default: null },
  isActive:  { type: Boolean, default: true },
}, { timestamps: true });

ServiceSessionSchema.index({ churchId: 1, isActive: 1 });

const AttendanceSchema = new mongoose.Schema({
  churchId:   { type: ObjectId, ref: "Church",        required: true, index: true },
  sessionId:  { type: ObjectId, ref: "ChurchSession", required: true },
  date:       { type: Date,     required: true },
  memberId:   { type: ObjectId, ref: "ChurchMember",  default: null },
  // For non-members / quick count
  guestName:  { type: String,   default: "" },
  checkinMethod: { type: String, enum: ["qr", "manual", "list"], default: "manual" },
  checkedInAt:   { type: Date,   default: Date.now },
  checkedInBy:   { type: ObjectId, ref: "ChurchStaff", default: null },
}, { timestamps: false });

// Deduplication: one record per member per session per date
AttendanceSchema.index(
  { churchId: 1, sessionId: 1, date: 1, memberId: 1 },
  { unique: true, sparse: true },
);
AttendanceSchema.index({ churchId: 1, date: -1 });

export const ServiceSessionModel =
  mongoose.models.ChurchSession || mongoose.model("ChurchSession", ServiceSessionSchema);

export const AttendanceModel =
  mongoose.models.ChurchAttendance || mongoose.model("ChurchAttendance", AttendanceSchema);
