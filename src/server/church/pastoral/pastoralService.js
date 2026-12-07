import { PrayerRequestModel, PastoralCaseModel } from "./pastoralModel";
import { audit } from "../tenancy/auditService";

/* ─────── Prayer Requests ─────── */

export async function listPrayerRequests(ctx, { status, page = 1, limit = 25 } = {}) {
  const filter = { churchId: ctx.churchId };
  if (status) filter.status = status;
  limit = Math.min(50, Number(limit) || 25);
  page  = Math.max(1,  Number(page)  || 1);
  const [items, total] = await Promise.all([
    PrayerRequestModel.find(filter).sort({ createdAt: -1 })
      .skip((page - 1) * limit).limit(limit)
      .select("-notes") // notes load only on detail view
      .lean(),
    PrayerRequestModel.countDocuments(filter),
  ]);
  // Audit: sensitive list access
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "pastoral.prayerRequests.listed" });
  return { items, total, page, limit };
}

export async function createPrayerRequest(ctx, data) {
  const req = await PrayerRequestModel.create({
    churchId:    ctx.churchId,
    submittedBy: data.memberId || null,
    isAnonymous: !!data.isAnonymous,
    category:    data.category || "other",
    content:     data.content,
    isPublicToPrayerTeam: !!data.isPublicToPrayerTeam,
    assignedTo:  data.assignedTo || null,
  });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "pastoral.prayerRequest.created", entity: "ChurchPrayerRequest", entityId: String(req._id) });
  return req;
}

export async function addPrayerNote(ctx, requestId, body) {
  const req = await PrayerRequestModel.findOne({ _id: requestId, churchId: ctx.churchId });
  if (!req) throw Object.assign(new Error("Prayer request not found."), { code: "NOT_FOUND" });
  req.notes.push({ body, byStaffId: ctx.staffId });
  await req.save();
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "pastoral.prayerRequest.noteAdded", entity: "ChurchPrayerRequest", entityId: requestId });
  return req;
}

export async function updatePrayerStatus(ctx, requestId, status) {
  const req = await PrayerRequestModel.findOneAndUpdate(
    { _id: requestId, churchId: ctx.churchId },
    { $set: { status } },
    { new: true },
  );
  if (!req) throw Object.assign(new Error("Prayer request not found."), { code: "NOT_FOUND" });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "pastoral.prayerRequest.statusUpdated", entity: "ChurchPrayerRequest", entityId: requestId, after: { status } });
  return req;
}

/* ─────── Pastoral Cases ─────── */

export async function listCases(ctx, { status, page = 1, limit = 25 } = {}) {
  const filter = { churchId: ctx.churchId };
  if (status) filter.status = status;
  limit = Math.min(50, Number(limit) || 25);
  page  = Math.max(1,  Number(page)  || 1);
  const [items, total] = await Promise.all([
    PastoralCaseModel.find(filter).sort({ updatedAt: -1 })
      .skip((page - 1) * limit).limit(limit)
      .select("-notes -appointments") // detail-only fields
      .populate("subjectId", "fullName")
      .lean(),
    PastoralCaseModel.countDocuments(filter),
  ]);
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "pastoral.cases.listed" });
  return { items, total, page, limit };
}

export async function getCase(ctx, caseId) {
  const c = await PastoralCaseModel.findOne({ _id: caseId, churchId: ctx.churchId })
    .populate("subjectId", "fullName phone")
    .lean();
  if (!c) throw Object.assign(new Error("Case not found."), { code: "NOT_FOUND" });
  // Every individual case view is logged
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "pastoral.case.viewed", entity: "ChurchPastoralCase", entityId: caseId });
  return c;
}

export async function createCase(ctx, data) {
  const c = await PastoralCaseModel.create({
    churchId:   ctx.churchId,
    subjectId:  data.memberId || null,
    type:       data.type || "other",
    title:      data.title,
    assigneeId: data.assigneeId || null,
  });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "pastoral.case.created", entity: "ChurchPastoralCase", entityId: String(c._id) });
  return c;
}

export async function addCaseNote(ctx, caseId, body) {
  const c = await PastoralCaseModel.findOne({ _id: caseId, churchId: ctx.churchId });
  if (!c) throw Object.assign(new Error("Case not found."), { code: "NOT_FOUND" });
  c.notes.push({ body, byStaffId: ctx.staffId });
  await c.save();
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "pastoral.case.noteAdded", entity: "ChurchPastoralCase", entityId: caseId });
  return c;
}
