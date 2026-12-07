/**
 * ChurchTempSession — 10-minute TTL store for Meta OAuth sessions.
 * Mirrors TempSessionModel but scoped to Church (not User).
 */
import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const ChurchTempSessionSchema = new mongoose.Schema({
  sessionId:   { type: String, required: true, unique: true, index: true },
  churchId:    { type: ObjectId, ref: "Church", required: true },
  accessToken: { type: String, required: true },
  phones:      [{ type: mongoose.Schema.Types.Mixed }],
  expiresAt:   { type: Date, required: true },
}, { timestamps: false });

// TTL index — MongoDB auto-deletes after expiry
ChurchTempSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.ChurchTempSession ||
  mongoose.model("ChurchTempSession", ChurchTempSessionSchema);
