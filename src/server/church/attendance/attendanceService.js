import mongoose from "mongoose";
import { ServiceSessionModel, AttendanceModel } from "./attendanceModel";
import MemberModel from "../membership/memberModel";
import { audit } from "../tenancy/auditService";

const toObjId = (id) => new mongoose.Types.ObjectId(id);

/** List sessions for a church */
export async function listSessions(churchId) {
  return ServiceSessionModel.find({ churchId, isActive: true }).sort({ weekday: 1, startTime: 1 }).lean();
}

/** Create or update a session */
export async function upsertSession(ctx, data) {
  const doc = data._id
    ? await ServiceSessionModel.findOneAndUpdate({ _id: data._id, churchId: ctx.churchId }, data, { new: true })
    : await ServiceSessionModel.create({ ...data, churchId: ctx.churchId });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "session.upserted", entity: "ChurchSession", entityId: String(doc._id) });
  return doc;
}

/**
 * Record a check-in. Deduplication enforced by unique index.
 * Returns { record, isDuplicate }.
 */
export async function checkIn(ctx, { sessionId, date, memberId, guestName, method = "manual" }) {
  const dateOnly = new Date(date);
  dateOnly.setHours(0, 0, 0, 0);

  // If memberId provided, verify it belongs to this church
  if (memberId) {
    const m = await MemberModel.findOne({ _id: memberId, churchId: ctx.churchId }).select("_id").lean();
    if (!m) throw Object.assign(new Error("Member not found."), { code: "NOT_FOUND" });
  }

  try {
    const record = await AttendanceModel.create({
      churchId:      ctx.churchId,
      sessionId,
      date:          dateOnly,
      memberId:      memberId || null,
      guestName:     guestName || "",
      checkinMethod: method,
      checkedInAt:   new Date(),
      checkedInBy:   ctx.staffId,
    });
    return { record, isDuplicate: false };
  } catch (err) {
    if (err.code === 11000) return { record: null, isDuplicate: true };
    throw err;
  }
}

/** Attendance summary for a session + date */
export async function sessionSummary(churchId, sessionId, date) {
  const dateOnly = new Date(date);
  dateOnly.setHours(0, 0, 0, 0);
  const nextDay = new Date(dateOnly);
  nextDay.setDate(nextDay.getDate() + 1);

  const [records, total] = await Promise.all([
    AttendanceModel.find({ churchId, sessionId, date: dateOnly })
      .populate("memberId", "fullName phone")
      .lean(),
    AttendanceModel.countDocuments({ churchId, sessionId, date: dateOnly }),
  ]);
  return { records, total };
}

/** Trend: total head-count per date for the last N sessions */
export async function attendanceTrend(churchId, { days = 30 } = {}) {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await AttendanceModel.aggregate([
    { $match: { churchId: toObjId(churchId), date: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  return rows.map((r) => ({ date: r._id, count: r.count }));
}
