/**
 * ChurchMessage — stores inbound and outbound WhatsApp messages for a church.
 * One document per message. Grouped by contact phone for the inbox thread view.
 */
import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const ChurchMessageSchema = new mongoose.Schema({
  churchId:    { type: ObjectId, ref: "Church", required: true, index: true },
  direction:   { type: String, enum: ["inbound", "outbound"], required: true },
  fromPhone:   { type: String, required: true },   // E.164 sender
  toPhone:     { type: String, required: true },   // E.164 recipient
  // The contact's phone (whichever side is not the church number)
  contactPhone:{ type: String, required: true, index: true },
  contactName: { type: String, default: "" },      // resolved from Member/Visitor if known
  memberId:    { type: ObjectId, ref: "ChurchMember",  default: null },
  visitorId:   { type: ObjectId, ref: "ChurchVisitor", default: null },
  type:        { type: String, enum: ["text","image","audio","document","template","system"], default: "text" },
  text:        { type: String, default: "" },
  mediaUrl:    { type: String, default: "" },
  caption:     { type: String, default: "" },
  waMessageId: { type: String, default: "", index: true },
  status:      { type: String, enum: ["sent","delivered","read","failed","received"], default: "received" },
  isRead:      { type: Boolean, default: false },  // staff has seen this message
  sentAt:      { type: Date, default: Date.now },
}, { timestamps: false });

ChurchMessageSchema.index({ churchId: 1, contactPhone: 1, sentAt: -1 });
ChurchMessageSchema.index({ churchId: 1, sentAt: -1 });
ChurchMessageSchema.index({ waMessageId: 1 });

export const ChurchMessageModel =
  mongoose.models.ChurchMessage || mongoose.model("ChurchMessage", ChurchMessageSchema);
