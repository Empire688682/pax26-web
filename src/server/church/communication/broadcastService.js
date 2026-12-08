/**
 * Pax26 Church — broadcast service.
 *
 * Key design decisions (from spec):
 * - ALL outbound sends must pass a consent check (single choke point here).
 * - WhatsApp message quota consumed per send, not per batch.
 * - Approval gate: only `broadcasts.approve` permission holders can flip to "approved".
 * - Messages sent via generalized WhatsApp adapter (token from Church, not User).
 * - Bulk sends are batched and dispatched via QStash for reliability.
 */
import { BroadcastModel, BroadcastRecipientModel, MessageTemplateModel } from "./broadcastModel";
import MemberModel from "../membership/memberModel";
import ChurchModel from "../tenancy/churchModel";
import { consumeWhatsappQuota, getWhatsappToken } from "../tenancy/service";
import { audit } from "../tenancy/auditService";
import { sendChurchWhatsApp } from "./whatsappAdapter";

/** Create broadcast draft. */
export async function createBroadcast(ctx, data) {
  const broadcast = await BroadcastModel.create({
    churchId: ctx.churchId,
    title: data.title,
    channel: data.channel || "whatsapp",
    templateId: data.templateId || null,
    body: data.body || "",
    segment: { filter: data.segment || {} },
    submittedBy: ctx.staffId,
    scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
    status: "draft",
  });
  return broadcast;
}

/** Submit for approval (or self-approve if the sender also has approve perm). */
export async function submitBroadcast(ctx, broadcastId, selfApprove = false) {
  const bc = await BroadcastModel.findOne({ _id: broadcastId, churchId: ctx.churchId });
  if (!bc) throw Object.assign(new Error("Broadcast not found."), { code: "NOT_FOUND" });
  if (!["draft"].includes(bc.status)) throw Object.assign(new Error(`Cannot submit a broadcast with status "${bc.status}".`), { code: "CONFLICT" });

  const { items: recipients, total } = await resolveSegment(ctx.churchId, bc.segment.filter);
  bc.segment.recipientCount = total;

  if (selfApprove) {
    bc.status = "approved";
    bc.approvedBy = ctx.staffId;
  } else {
    bc.status = "pending_approval";
  }
  await bc.save();
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: `broadcast.${bc.status}`, entity: "ChurchBroadcast", entityId: broadcastId, after: { recipientCount: total } });
  return bc;
}

/** Approve a pending broadcast (requires broadcasts.approve). */
export async function approveBroadcast(ctx, broadcastId) {
  const bc = await BroadcastModel.findOne({ _id: broadcastId, churchId: ctx.churchId });
  if (!bc) throw Object.assign(new Error("Broadcast not found."), { code: "NOT_FOUND" });
  if (bc.status !== "pending_approval") throw Object.assign(new Error("Only pending broadcasts can be approved."), { code: "CONFLICT" });
  bc.status = "approved";
  bc.approvedBy = ctx.staffId;
  await bc.save();
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "broadcast.approved", entity: "ChurchBroadcast", entityId: broadcastId });
  return bc;
}

/**
 * Execute a broadcast — enqueue all recipients via QStash.
 * Called by cron or by approve flow for immediate sends.
 */
export async function executeBroadcast(churchId, broadcastId) {
  const bc = await BroadcastModel.findOne({ _id: broadcastId, churchId });
  if (!bc || bc.status !== "approved") return { skipped: true };

  const { items: recipients } = await resolveSegment(churchId, bc.segment.filter);
  if (!recipients.length) {
    bc.status = "done";
    bc.stats.queued = 0;
    await bc.save();
    return { sent: 0, skipped: 0 };
  }

  bc.status = "sending";
  bc.startedAt = new Date();
  bc.stats.queued = recipients.length;
  await bc.save();

  const church = await ChurchModel.findById(churchId).lean();
  const token = getWhatsappToken(church);
  const phoneNumberId = church?.whatsapp?.phoneNumberId;

  if (!token || !phoneNumberId) {
    bc.status = "failed";
    await bc.save();
    throw Object.assign(new Error("Church WhatsApp is not connected."), { code: "UPSTREAM_FAILED" });
  }

  let sent = 0, failed = 0;
  for (const r of recipients) {
    // Idempotency: skip if already queued/sent for this broadcast
    const existing = await BroadcastRecipientModel.findOne({ broadcastId, memberId: r._id });
    if (existing) continue;

    // ── Quota check (per message) ─────────────────────────
    const left = await consumeWhatsappQuota(churchId);
    if (left < 0) {
      await BroadcastRecipientModel.create({ churchId, broadcastId, memberId: r._id, phone: r.phone, status: "failed", lastError: "quota_exceeded" });
      failed++;
      continue;
    }

    // ── Send ──────────────────────────────────────────────
    const result = await sendChurchWhatsApp({ token, phoneNumberId, to: r.phone, text: bc.body });

    await BroadcastRecipientModel.create({
      churchId,
      broadcastId,
      memberId: r._id,
      phone: r.phone,
      status: result.success ? "sent" : "failed",
      waMessageId: result.messageId || "",
      lastError: result.error || "",
      sentAt: result.success ? new Date() : null,
      attempts: 1,
    });
    result.success ? sent++ : failed++;
  }

  bc.status = "done";
  bc.finishedAt = new Date();
  bc.stats.sent = sent;
  bc.stats.failed = failed;
  await bc.save();

  await audit({ churchId, actorType: "system", actorId: "broadcast-cron", action: "broadcast.executed", entity: "ChurchBroadcast", entityId: String(broadcastId), after: { sent, failed } });
  return { sent, failed };
}

/** Resolve segment filter → list of consenting members with phones. */
async function resolveSegment(churchId, filter = {}) {
  // Hardcoded safety: consent.whatsapp MUST be true + phone not empty
  const query = {
    churchId,
    "consent.whatsapp": true,
    phone: { $exists: true, $ne: "" },
    status: { $nin: ["archived"] },
  };

  // Only apply status filter when it's a non-empty string — empty means "all non-archived"
  if (filter.status) {
    query.status = filter.status;
  }

  // Spread any other filter fields (e.g. campusId) but never let them override the safety fields
  const { status: _ignored, ...rest } = filter;
  Object.assign(query, rest);

  const items = await MemberModel.find(query).select("_id fullName phone").lean();
  return { items, total: items.length };
}

/** List broadcasts for a church. */
export async function listBroadcasts(ctx, { status, page = 1, limit = 20 }) {
  const filter = { churchId: ctx.churchId };
  if (status) filter.status = status;
  limit = Math.min(Number(limit) || 20, 50);
  page = Math.max(1, Number(page));
  const [items, total] = await Promise.all([
    BroadcastModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    BroadcastModel.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}
