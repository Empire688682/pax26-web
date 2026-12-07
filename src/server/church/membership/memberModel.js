/**
 * Pax26 Church — Member model (tenant-scoped).
 */
import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const MemberSchema = new mongoose.Schema(
  {
    churchId: { type: ObjectId, ref: "Church", required: true, index: true },

    fullName: { type: String, required: true, trim: true, maxlength: 150 },
    phone: { type: String, default: "" }, // E.164 digits
    email: { type: String, lowercase: true, trim: true, default: "" },
    gender: { type: String, enum: ["male", "female", ""], default: "" },
    dateOfBirth: { type: Date, default: null }, // sensitive — restricted analytics use
    photoUrl: { type: String, default: "" },
    address: { type: String, default: "" },

    status: {
      type: String,
      enum: ["visitor", "new", "active", "inactive", "transferred", "archived"],
      default: "new",
      index: true,
    },
    // NOTE: never auto-set "inactive" from attendance alone — human review only.
    joinedAt: { type: Date, default: Date.now },
    source: { type: String, enum: ["manual", "import", "converted", "self"], default: "manual" },

    campusId: { type: ObjectId, ref: "Campus", default: null },
    householdId: { type: ObjectId, ref: "Household", default: null },
    emergencyContact: {
      name: { type: String, default: "" },
      phone: { type: String, default: "" },
      relationship: { type: String, default: "" },
    },

    // ── Consent / communication (enforced in broadcast choke point) ──
    consent: {
      whatsapp: { type: Boolean, default: true },
      email: { type: Boolean, default: false },
      recordedAt: { type: Date, default: Date.now },
    },

    // ── Restricted notes (members.notes.view permission required) ──
    notes: [
      {
        body: { type: String, maxlength: 2000 },
        byStaffId: { type: ObjectId, ref: "ChurchStaff" },
        at: { type: Date, default: Date.now },
        _id: false,
      },
    ],

    history: [
      {
        field: { type: String },
        from: { type: String, default: "" },
        to: { type: String, default: "" },
        byStaffId: { type: ObjectId, ref: "ChurchStaff" },
        at: { type: Date, default: Date.now },
        _id: false,
      },
    ],
  },
  { timestamps: true },
);

// Tenant-scoped uniqueness: one phone per church. Sparse so members without phone are fine.
MemberSchema.index({ churchId: 1, phone: 1 }, { unique: true, sparse: true });
MemberSchema.index({ churchId: 1, fullName: "text" });
MemberSchema.index({ churchId: 1, status: 1, createdAt: -1 });

const MemberModel = mongoose.models.ChurchMember || mongoose.model("ChurchMember", MemberSchema);
export default MemberModel;
