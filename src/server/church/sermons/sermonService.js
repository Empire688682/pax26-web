import { SermonModel } from "./sermonModel";
import { audit } from "../tenancy/auditService";

function buildSearchText(s) {
  return [s.title, s.preacher, s.series, ...s.bibleRefs, ...s.tags, s.summary, s.transcript?.slice(0, 2000)]
    .filter(Boolean).join(" ");
}

export async function listSermons(ctx, { q, page = 1, limit = 20, publishedOnly = false } = {}) {
  const filter = { churchId: ctx.churchId };
  if (publishedOnly) filter.published = true;
  if (q) filter.$text = { $search: q };
  limit = Math.min(50, Number(limit) || 20);
  page  = Math.max(1,  Number(page)  || 1);
  const [items, total] = await Promise.all([
    SermonModel.find(filter).sort({ serviceDate: -1 }).skip((page - 1) * limit).limit(limit)
      .select("-transcript -notes").lean(),
    SermonModel.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

export async function getSermon(ctx, sermonId) {
  const s = await SermonModel.findOne({ _id: sermonId, churchId: ctx.churchId }).lean();
  if (!s) throw Object.assign(new Error("Sermon not found."), { code: "NOT_FOUND" });
  return s;
}

export async function createSermon(ctx, data) {
  const doc = await SermonModel.create({
    churchId:    ctx.churchId,
    title:       data.title,
    preacher:    data.preacher || "",
    serviceDate: new Date(data.serviceDate),
    bibleRefs:   data.bibleRefs || [],
    series:      data.series || "",
    tags:        data.tags || [],
    audioUrl:    data.audioUrl || "",
    videoUrl:    data.videoUrl || "",
    notes:       data.notes || "",
    summary:     data.summary || "",
    discussionQuestions: data.discussionQuestions || [],
    published:   !!data.published,
    transcript:  data.transcript || "",
    searchText:  buildSearchText({ ...data, bibleRefs: data.bibleRefs || [], tags: data.tags || [], transcript: data.transcript || "" }),
  });
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "sermon.created", entity: "ChurchSermon", entityId: String(doc._id) });
  return doc;
}

export async function updateSermon(ctx, sermonId, patch) {
  const doc = await SermonModel.findOne({ _id: sermonId, churchId: ctx.churchId });
  if (!doc) throw Object.assign(new Error("Sermon not found."), { code: "NOT_FOUND" });
  const allowed = ["title","preacher","serviceDate","bibleRefs","series","tags","audioUrl","videoUrl","notes","summary","discussionQuestions","published","transcript"];
  for (const k of allowed) if (patch[k] !== undefined) doc[k] = patch[k];
  doc.searchText = buildSearchText(doc);
  await doc.save();
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "sermon.updated", entity: "ChurchSermon", entityId: sermonId });
  return doc;
}
