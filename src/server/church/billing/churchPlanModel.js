/**
 * Pax26 Church — ChurchPlan catalog.
 * Plans are stored in DB (not hardcoded) so pricing/limits can change
 * without a code deploy. Each plan maps to entitlements.
 */
import mongoose from "mongoose";

const ChurchPlanSchema = new mongoose.Schema({
  key:     { type: String, required: true, unique: true }, // "starter"|"growth"|"pro"|"enterprise"
  label:   { type: String, required: true },
  isActive:{ type: Boolean, default: true },
  priceNGN:{ type: Number, default: 0 },        // 0 = free
  cycle:   { type: String, enum: ["monthly","annual"], default: "monthly" },

  // Hard limits (0 = unlimited)
  limits: {
    members:          { type: Number, default: 100 },
    staff:            { type: Number, default: 1   },
    whatsappMessages: { type: Number, default: 100 },
    departments:      { type: Number, default: 3   },
    campuses:         { type: Number, default: 1   },
  },

  // Module entitlements (true = included)
  modules: {
    membership:    { type: Boolean, default: true  },
    visitors:      { type: Boolean, default: true  },
    followup:      { type: Boolean, default: true  },
    communication: { type: Boolean, default: true  },
    attendance:    { type: Boolean, default: false },
    departments:   { type: Boolean, default: false },
    events:        { type: Boolean, default: false },
    pastoral:      { type: Boolean, default: false },
    sermons:       { type: Boolean, default: false },
    media:         { type: Boolean, default: false },
    finance:       { type: Boolean, default: false },
    analytics:     { type: Boolean, default: true  },
    ai:            { type: Boolean, default: false },
  },

  // Feature flags
  features: {
    csvImport:          { type: Boolean, default: false },
    csvExport:          { type: Boolean, default: false },
    customRoles:        { type: Boolean, default: false },
    publicPortal:       { type: Boolean, default: true  },
    whatsappConnect:    { type: Boolean, default: false },
    prioritySupport:    { type: Boolean, default: false },
  },

  sortOrder: { type: Number, default: 0 },
}, { timestamps: true });

export const ChurchPlanModel =
  mongoose.models.ChurchPlan || mongoose.model("ChurchPlan", ChurchPlanSchema);

/** Seed the default plans — idempotent, safe to run on every startup. */
export async function seedChurchPlans() {
  const plans = [
    {
      key: "starter", label: "Starter", isActive: true, priceNGN: 0, sortOrder: 1,
      limits: { members: 100, staff: 1, whatsappMessages: 100, departments: 3, campuses: 1 },
      modules: { membership:true, visitors:true, followup:true, communication:true, attendance:false, departments:false, events:false, pastoral:false, sermons:false, media:false, finance:false, analytics:true, ai:false },
      features: { csvImport:false, csvExport:false, customRoles:false, publicPortal:true, whatsappConnect:false, prioritySupport:false },
    },
    {
      key: "growth", label: "Growth", isActive: true, priceNGN: 7500, sortOrder: 2,
      limits: { members: 1000, staff: 10, whatsappMessages: 3000, departments: 15, campuses: 2 },
      modules: { membership:true, visitors:true, followup:true, communication:true, attendance:true, departments:true, events:true, pastoral:false, sermons:true, media:false, finance:false, analytics:true, ai:true },
      features: { csvImport:true, csvExport:true, customRoles:false, publicPortal:true, whatsappConnect:true, prioritySupport:false },
    },
    {
      key: "pro", label: "Pro", isActive: true, priceNGN: 25000, sortOrder: 3,
      limits: { members: 5000, staff: 25, whatsappMessages: 15000, departments: 0, campuses: 5 },
      modules: { membership:true, visitors:true, followup:true, communication:true, attendance:true, departments:true, events:true, pastoral:true, sermons:true, media:true, finance:true, analytics:true, ai:true },
      features: { csvImport:true, csvExport:true, customRoles:true, publicPortal:true, whatsappConnect:true, prioritySupport:false },
    },
    {
      key: "enterprise", label: "Enterprise", isActive: true, priceNGN: 0, sortOrder: 4,
      // priceNGN: 0 on Enterprise = custom quote (not free — contact sales)
      limits: { members: 0, staff: 0, whatsappMessages: 0, departments: 0, campuses: 0 },
      modules: { membership:true, visitors:true, followup:true, communication:true, attendance:true, departments:true, events:true, pastoral:true, sermons:true, media:true, finance:true, analytics:true, ai:true },
      features: { csvImport:true, csvExport:true, customRoles:true, publicPortal:true, whatsappConnect:true, prioritySupport:true },
    },
  ];

  for (const plan of plans) {
    await ChurchPlanModel.updateOne({ key: plan.key }, { $setOnInsert: plan }, { upsert: true });
  }
}
