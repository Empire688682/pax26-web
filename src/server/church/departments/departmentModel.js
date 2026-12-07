import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const DepartmentSchema = new mongoose.Schema({
  churchId:      { type: ObjectId, ref: "Church", required: true, index: true },
  name:          { type: String, required: true, trim: true, maxlength: 100 },
  slug:          { type: String, trim: true, lowercase: true },
  description:   { type: String, default: "", maxlength: 1000 },
  leaderMemberId:{ type: ObjectId, ref: "ChurchMember", default: null },
  isActive:      { type: Boolean, default: true },
}, { timestamps: true });

DepartmentSchema.index({ churchId: 1, slug: 1 }, { unique: true, sparse: true });

const DepartmentMembershipSchema = new mongoose.Schema({
  churchId:     { type: ObjectId, ref: "Church",           required: true, index: true },
  departmentId: { type: ObjectId, ref: "ChurchDepartment", required: true },
  memberId:     { type: ObjectId, ref: "ChurchMember",     required: true },
  role:         { type: String, enum: ["member", "volunteer", "leader"], default: "member" },
  joinedAt:     { type: Date, default: Date.now },
}, { timestamps: false });

DepartmentMembershipSchema.index({ departmentId: 1, memberId: 1 }, { unique: true });
DepartmentMembershipSchema.index({ churchId: 1, memberId: 1 });

export const DepartmentModel =
  mongoose.models.ChurchDepartment || mongoose.model("ChurchDepartment", DepartmentSchema);

export const DepartmentMembershipModel =
  mongoose.models.ChurchDeptMembership || mongoose.model("ChurchDeptMembership", DepartmentMembershipSchema);
