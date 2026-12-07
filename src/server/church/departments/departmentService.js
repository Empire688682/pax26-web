import mongoose from "mongoose";
import { DepartmentModel, DepartmentMembershipModel } from "./departmentModel";
import ChurchModel from "../tenancy/churchModel";
import { effectiveLimits } from "../tenancy/service";
import { audit } from "../tenancy/auditService";

const toObjId = (id) => new mongoose.Types.ObjectId(id);

function toSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60);
}

export async function listDepartments(churchId) {
  const depts = await DepartmentModel.find({ churchId, isActive: true }).sort({ name: 1 }).lean();
  const counts = await DepartmentMembershipModel.aggregate([
    { $match: { churchId: toObjId(churchId) } },
    { $group: { _id: "$departmentId", count: { $sum: 1 } } },
  ]);
  const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
  return depts.map((d) => ({ ...d, memberCount: countMap[String(d._id)] ?? 0 }));
}

export async function createDepartment(ctx, { name, description }) {
  const church = await ChurchModel.findById(ctx.churchId).lean();
  const limits = effectiveLimits(church);
  const existing = await DepartmentModel.countDocuments({ churchId: ctx.churchId, isActive: true });
  if (limits.departments !== 0 && existing >= limits.departments) {
    throw Object.assign(new Error(`Department limit reached (${limits.departments}).`), { code: "QUOTA_EXCEEDED" });
  }
  const slug = toSlug(name);
  const dept = await DepartmentModel.create({ churchId: ctx.churchId, name: name.trim(), slug, description: description || "" });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "department.created", entity: "ChurchDepartment", entityId: String(dept._id) });
  return dept;
}

export async function listDeptMembers(churchId, departmentId) {
  const memberships = await DepartmentMembershipModel.find({ churchId, departmentId })
    .populate("memberId", "fullName phone status")
    .lean();
  return memberships;
}

export async function addDeptMember(ctx, { departmentId, memberId, role = "member" }) {
  try {
    const m = await DepartmentMembershipModel.create({ churchId: ctx.churchId, departmentId, memberId, role });
    await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "dept.member.added", entity: "ChurchDeptMembership", entityId: String(m._id) });
    return m;
  } catch (err) {
    if (err.code === 11000) throw Object.assign(new Error("Member is already in this department."), { code: "CONFLICT" });
    throw err;
  }
}

export async function removeDeptMember(ctx, { departmentId, memberId }) {
  const r = await DepartmentMembershipModel.deleteOne({ churchId: ctx.churchId, departmentId, memberId });
  if (r.deletedCount === 0) throw Object.assign(new Error("Membership not found."), { code: "NOT_FOUND" });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "dept.member.removed", entity: "ChurchDeptMembership", after: { departmentId, memberId } });
}
