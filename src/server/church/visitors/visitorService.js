/**
 * Pax26 Church — visitor + follow-up service.
 */
import { VisitorModel, FollowUpModel } from "./visitorModel";
import MemberModel from "../membership/memberModel";
import ChurchStaffModel from "../tenancy/staffModel";
import { audit } from "../tenancy/auditService";

function normalizePhone(raw) {
  return raw ? String(raw).replace(/[^\d]/g, "") : "";
}

/** Build default follow-up task schedule relative to firstVisitDate */
function defaultTasks(anchor = new Date()) {
  const d = (days) => new Date(anchor.getTime() + days * 86_400_000);
  return [
    { label: "First contact",    dueAt: d(2),  type: "call" },
    { label: "Week 1 check-in",  dueAt: d(7),  type: "call" },
    { label: "Month 1 check-in", dueAt: d(30), type: "whatsapp" },
  ];
}

/** Assign follow-up officer round-robin from active officers in this church. */
async function pickOfficer(churchId) {
  const officers = await ChurchStaffModel.find({
    churchId,
    status: "active",
    role: { $in: ["followup_officer", "admin", "owner"] },
  }).select("_id").lean();
  if (!officers.length) return null;
  // Deterministic round-robin: officer with fewest open follow-ups today.
  const counts = await Promise.all(
    officers.map((o) =>
      FollowUpModel.countDocuments({
        churchId,
        officerStaffId: o._id,
        "tasks.status": "pending",
      }).then((c) => ({ id: o._id, c })),
    ),
  );
  counts.sort((a, b) => a.c - b.c);
  return counts[0].id;
}

/** Register a visitor (manual / form / QR). */
export async function registerVisitor(ctx, data) {
  const phone = normalizePhone(data.phone);
  if (phone) {
    const dup = await VisitorModel.findOne({ churchId: ctx.churchId, phone }).lean();
    if (dup) {
      // Returning visitor — record another visit
      await VisitorModel.updateOne(
        { _id: dup._id },
        { $inc: { visitCount: 1 }, $set: { lastVisitDate: new Date(), status: "returning" } },
      );
      await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "visitor.returned", entity: "ChurchVisitor", entityId: String(dup._id) });
      return { visitor: { ...dup, visitCount: dup.visitCount + 1 }, isReturning: true };
    }
  }

  const visitor = await VisitorModel.create({
    churchId: ctx.churchId,
    fullName: data.fullName.trim(),
    phone,
    email: (data.email || "").toLowerCase().trim(),
    gender: data.gender || "",
    source: data.source || "manual",
    firstVisitDate: new Date(),
    consent: {
      contact: !!data.consentContact,
      whatsapp: !!data.consentWhatsapp,
      recordedAt: new Date(),
    },
    status: "new",
  });

  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "visitor.registered", entity: "ChurchVisitor", entityId: String(visitor._id), after: { fullName: visitor.fullName, source: visitor.source } });

  // Auto-assign follow-up and schedule tasks
  const officerId = await pickOfficer(ctx.churchId);
  let followUp = null;
  if (officerId) {
    const tasks = defaultTasks(visitor.firstVisitDate);
    followUp = await FollowUpModel.create({
      churchId: ctx.churchId,
      visitorId: visitor._id,
      officerStaffId: officerId,
      tasks,
      nextActionAt: tasks[0].dueAt,
    });
    await VisitorModel.updateOne({ _id: visitor._id }, { $set: { assignedToStaffId: officerId } });
  }

  return { visitor, followUp, isReturning: false };
}

/** List visitors with filters. */
export async function listVisitors(ctx, { status, assignedToMe, page = 1, limit = 25 }) {
  const filter = { churchId: ctx.churchId };
  if (status) filter.status = status;
  if (assignedToMe) filter.assignedToStaffId = ctx.staffId;
  limit = Math.min(Math.max(1, Number(limit)), 100);
  page = Math.max(1, Number(page));
  const [items, total] = await Promise.all([
    VisitorModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    VisitorModel.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

/** Get single visitor (tenant-safe). */
export async function getVisitor(ctx, visitorId) {
  const visitor = await VisitorModel.findOne({ _id: visitorId, churchId: ctx.churchId }).lean();
  if (!visitor) throw Object.assign(new Error("Visitor not found."), { code: "NOT_FOUND" });
  const followUp = await FollowUpModel.findOne({ visitorId: visitor._id, churchId: ctx.churchId }).lean();
  return { visitor, followUp };
}

/** Log a follow-up activity (officer calls, notes, WhatsApp). */
export async function logFollowUpActivity(ctx, followUpId, { channel, note, outcome, taskIndex }) {
  const fu = await FollowUpModel.findOne({ _id: followUpId, churchId: ctx.churchId });
  if (!fu) throw Object.assign(new Error("Follow-up not found."), { code: "NOT_FOUND" });

  fu.activityLog.push({ channel, note, outcome, byStaffId: ctx.staffId });

  if (taskIndex != null && fu.tasks[taskIndex]) {
    fu.tasks[taskIndex].status = "done";
    fu.tasks[taskIndex].completedAt = new Date();
    fu.tasks[taskIndex].outcome = outcome || "";
    // Find next pending task
    const next = fu.tasks.find((t, i) => i > taskIndex && t.status === "pending");
    fu.nextActionAt = next?.dueAt ?? null;
  }
  fu.isOverdue = false;
  await fu.save();

  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "followup.activity.logged", entity: "ChurchFollowUp", entityId: followUpId });
  return fu;
}

/** Convert a visitor to a full member record. */
export async function convertVisitorToMember(ctx, visitorId, memberPatch = {}) {
  const visitor = await VisitorModel.findOne({ _id: visitorId, churchId: ctx.churchId });
  if (!visitor) throw Object.assign(new Error("Visitor not found."), { code: "NOT_FOUND" });
  if (visitor.status === "converted") throw Object.assign(new Error("Visitor already converted."), { code: "CONFLICT" });

  // Dedupe: if a member with same phone exists, link
  let member = visitor.phone
    ? await MemberModel.findOne({ churchId: ctx.churchId, phone: visitor.phone }).lean()
    : null;

  if (!member) {
    member = await MemberModel.create({
      churchId: ctx.churchId,
      fullName: visitor.fullName,
      phone: visitor.phone,
      email: visitor.email,
      gender: visitor.gender,
      status: "new",
      source: "converted",
      consent: { whatsapp: visitor.consent.whatsapp, email: false },
      ...memberPatch,
    });
  }

  visitor.status = "converted";
  visitor.convertedMemberId = member._id;
  await visitor.save();

  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "visitor.converted", entity: "ChurchVisitor", entityId: visitorId, after: { memberId: String(member._id) } });
  return { visitor, member };
}

/** Overdue sweep — called by cron. Marks tasks overdue, counts escalations. */
export async function markOverdueFollowUps(churchId) {
  const now = new Date();
  const result = await FollowUpModel.updateMany(
    { churchId, nextActionAt: { $lt: now }, isOverdue: false, "tasks.status": "pending" },
    { $set: { isOverdue: true }, $inc: { escalationCount: 1 } },
  );
  return result.modifiedCount;
}

/** Visitor counts for dashboard. */
export async function visitorCounts(churchId) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);
  const [total, thisMonth, overdue] = await Promise.all([
    VisitorModel.countDocuments({ churchId, status: { $ne: "converted" } }),
    VisitorModel.countDocuments({ churchId, createdAt: { $gte: thirtyDaysAgo } }),
    FollowUpModel.countDocuments({ churchId, isOverdue: true }),
  ]);
  return { total, thisMonth, overdueFollowUps: overdue };
}
