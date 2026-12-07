import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const SermonSchema = new mongoose.Schema({
  churchId:   { type: ObjectId, ref: "Church", required: true, index: true },
  title:      { type: String, required: true, trim: true, maxlength: 300 },
  preacher:   { type: String, default: "", trim: true, maxlength: 150 },
  serviceDate:{ type: Date, required: true },
  bibleRefs:  [{ type: String, maxlength: 100 }],  // e.g. "John 3:16"
  series:     { type: String, default: "", trim: true, maxlength: 150 },
  tags:       [{ type: String, maxlength: 60 }],
  audioUrl:   { type: String, default: "" },
  videoUrl:   { type: String, default: "" },
  notes:      { type: String, default: "", maxlength: 50000 }, // sermon notes / outline
  summary:    { type: String, default: "", maxlength: 2000 },  // AI-generated or manual
  discussionQuestions: [{ type: String, maxlength: 500 }],
  published:  { type: Boolean, default: false },
  // Full transcript from manual input or future transcription
  transcript: { type: String, default: "" },
  // Simple text search index on title + preacher + transcript
  searchText: { type: String, default: "" },
}, { timestamps: true });

SermonSchema.index({ churchId: 1, serviceDate: -1 });
SermonSchema.index({ churchId: 1, published: 1 });
SermonSchema.index({ churchId: 1, searchText: "text" });

export const SermonModel =
  mongoose.models.ChurchSermon || mongoose.model("ChurchSermon", SermonSchema);
