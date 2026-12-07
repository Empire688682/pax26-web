import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const MediaTaskSchema = new mongoose.Schema({
  churchId:   { type: ObjectId, ref: "Church", required: true, index: true },
  title:      { type: String, required: true, trim: true, maxlength: 200 },
  type:       { type: String, enum: ["photo","video","design","social","flyer","other"], default: "other" },
  description:{ type: String, default: "", maxlength: 2000 },
  assigneeId: { type: ObjectId, ref: "ChurchStaff", default: null },
  dueAt:      { type: Date, default: null },
  status:     { type: String, enum: ["todo","in_progress","review","done","cancelled"], default: "todo" },
  linkedEventId: { type: ObjectId, ref: "ChurchEvent", default: null },
  assetUrls:  [{ type: String }],
  notes:      { type: String, default: "" },
}, { timestamps: true });

MediaTaskSchema.index({ churchId: 1, status: 1, dueAt: 1 });

export const MediaTaskModel =
  mongoose.models.ChurchMediaTask || mongoose.model("ChurchMediaTask", MediaTaskSchema);
