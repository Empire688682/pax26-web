import { nanoid } from "nanoid";
import { EventModel, EventRegistrationModel } from "./eventModel";
import { audit } from "../tenancy/auditService";

export async function listEvents(churchId, { upcoming = false } = {}) {
  const filter = { churchId };
  if (upcoming) filter.startAt = { $gte: new Date() };
  return EventModel.find(filter).sort({ startAt: -1 }).lean();
}

export async function createEvent(ctx, data) {
  const event = await EventModel.create({
    churchId: ctx.churchId,
    title: data.title,
    description: data.description || "",
    category: data.category || "other",
    startAt: new Date(data.startAt),
    endAt: data.endAt ? new Date(data.endAt) : null,
    location: data.location || "",
    isPublic: data.isPublic !== false,
    bannerUrl: data.bannerUrl || "",
  });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "event.created", entity: "ChurchEvent", entityId: String(event._id) });
  return event;
}

export async function registerForEvent(ctx, eventId, { memberId, guestName, guestPhone, guestEmail }) {
  const event = await EventModel.findOne({ _id: eventId, churchId: ctx.churchId }).lean();
  if (!event) throw Object.assign(new Error("Event not found."), { code: "NOT_FOUND" });

  const ticketCode = `TKT-${nanoid(8).toUpperCase()}`;
  try {
    const reg = await EventRegistrationModel.create({
      churchId: ctx.churchId,
      eventId,
      memberId: memberId || null,
      guestName: guestName || "",
      guestPhone: guestPhone || "",
      guestEmail: guestEmail || "",
      ticketCode,
    });
    return reg;
  } catch (err) {
    if (err.code === 11000) throw Object.assign(new Error("Already registered for this event."), { code: "CONFLICT" });
    throw err;
  }
}

export async function listRegistrations(churchId, eventId) {
  return EventRegistrationModel.find({ churchId, eventId })
    .populate("memberId", "fullName phone")
    .lean();
}
