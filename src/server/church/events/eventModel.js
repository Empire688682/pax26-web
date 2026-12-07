import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const EventSchema = new mongoose.Schema({
  churchId:    { type: ObjectId, ref: "Church", required: true, index: true },
  title:       { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: "", maxlength: 5000 },
  category:    { type: String, enum: ["service", "conference", "retreat", "crusade", "youth", "other"], default: "other" },
  startAt:     { type: Date, required: true },
  endAt:       { type: Date, default: null },
  location:    { type: String, default: "" },
  isPublic:    { type: Boolean, default: true },
  bannerUrl:   { type: String, default: "" },
  status:      { type: String, enum: ["upcoming", "ongoing", "completed", "cancelled"], default: "upcoming" },
}, { timestamps: true });

EventSchema.index({ churchId: 1, startAt: -1 });
EventSchema.index({ churchId: 1, isPublic: 1, status: 1 });

const EventRegistrationSchema = new mongoose.Schema({
  churchId:   { type: ObjectId, ref: "Church", required: true, index: true },
  eventId:    { type: ObjectId, ref: "ChurchEvent", required: true, index: true },
  memberId:   { type: ObjectId, ref: "ChurchMember", default: null },
  guestName:  { type: String, default: "" },
  guestPhone: { type: String, default: "" },
  guestEmail: { type: String, default: "" },
  ticketCode: { type: String, unique: true, sparse: true },
  status:     { type: String, enum: ["registered", "checked_in", "cancelled"], default: "registered" },
  registeredAt: { type: Date, default: Date.now },
}, { timestamps: false });

EventRegistrationSchema.index({ eventId: 1, memberId: 1 }, { unique: true, sparse: true });

export const EventModel =
  mongoose.models.ChurchEvent || mongoose.model("ChurchEvent", EventSchema);

export const EventRegistrationModel =
  mongoose.models.ChurchEventRegistration || mongoose.model("ChurchEventRegistration", EventRegistrationSchema);
