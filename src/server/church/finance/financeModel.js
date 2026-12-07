/**
 * Pax26 Church — Finance records (optional module, Phase 5).
 * Records ONLY — no payment processing. Access restricted to finance.view permission.
 */
import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const FinanceRecordSchema = new mongoose.Schema({
  churchId:    { type: ObjectId, ref: "Church", required: true, index: true },
  type:        { type: String, enum: ["income","expense","donation"], required: true },
  category:    { type: String, default: "", maxlength: 100 },
  description: { type: String, default: "", maxlength: 500 },
  amount:      { type: Number, required: true },
  currency:    { type: String, default: "NGN" },
  date:        { type: Date,   required: true },
  reference:   { type: String, default: "" },
  memberId:    { type: ObjectId, ref: "ChurchMember", default: null }, // donor if donation
  recordedBy:  { type: ObjectId, ref: "ChurchStaff",  required: true },
  attachmentUrl: { type: String, default: "" },
}, { timestamps: true });

FinanceRecordSchema.index({ churchId: 1, date: -1 });
FinanceRecordSchema.index({ churchId: 1, type: 1, date: -1 });

export const FinanceRecordModel =
  mongoose.models.ChurchFinanceRecord || mongoose.model("ChurchFinanceRecord", FinanceRecordSchema);
