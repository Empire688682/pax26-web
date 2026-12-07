import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const ChurchPaymentSchema = new mongoose.Schema({
  churchId:  { type: ObjectId, ref: "Church",     required: true, index: true },
  planKey:   { type: String,   required: true },
  provider:  { type: String,   enum: ["flutterwave","manual","platform"], default: "flutterwave" },
  reference: { type: String,   required: true, unique: true },
  amountNGN: { type: Number,   required: true },
  currency:  { type: String,   default: "NGN" },
  status:    { type: String,   enum: ["pending","success","failed"], default: "pending" },
  cycle:     { type: String,   enum: ["monthly","annual"], default: "monthly" },
  providerRef: { type: String, default: "" }, // Flutterwave transaction id
  meta:      { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

ChurchPaymentSchema.index({ churchId: 1, createdAt: -1 });

export const ChurchPaymentModel =
  mongoose.models.ChurchPayment || mongoose.model("ChurchPayment", ChurchPaymentSchema);
