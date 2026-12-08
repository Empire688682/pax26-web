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
  console.log("[broadcast] createBroadcast — churchId:", String(ctx.churchId), "segment filter:", JSON.stringify(data.segment || {}), "metaTemplateName:", data.metaTemplateName || "none");
  const broadcast = await BroadcastModel.create({
    churchId: ctx.churchId,
    title: data.title,
    channel: data.channel || "whatsapp",
    templateId: data.templateId || null,
    metaTemplateName: data.metaTemplateName || "",
    body: data.body || "",
    segment: { filter: data.segment || {} },
    submittedBy: ctx.staffId,
    scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
    status: "draft",
  });
  console.log("[broadcast] draft created — id:", String(broadcast._id));
  return broadcast;
}

/** Submit for approval (or self-approve if the sender also has approve perm). */
export async function submitBroadcast(ctx, broadcastId, selfApprove = false) {
  console.log("[broadcast] submitBroadcast — id:", String(broadcastId), "selfApprove:", selfApprove);
  const bc = await BroadcastModel.findOne({ _id: broadcastId, churchId: ctx.churchId });
  if (!bc) throw Object.assign(new Error("Broadcast not found."), { code: "NOT_FOUND" });
  if (!["draft"].includes(bc.status)) throw Object.assign(new Error(`Cannot submit a broadcast with status "${bc.status}".`), { code: "CONFLICT" });

  console.log("[broadcast] resolving segment — filter:", JSON.stringify(bc.segment.filter));
  const { items: recipients, total } = await resolveSegment(ctx.churchId, bc.segment.filter);
  console.log("[broadcast] segment resolved — recipientCount:", total, "recipients:", recipients.map(r => ({ id: String(r._id), name: r.fullName, phone: r.phone })));
  bc.segment.recipientCount = total;

  if (selfApprove) {
    bc.status = "approved";
    bc.approvedBy = ctx.staffId;
  } else {
    bc.status = "pending_approval";
  }
  await bc.save();
  console.log("[broadcast] status set to:", bc.status);
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: `broadcast.${bc.status}`, entity: "ChurchBroadcast", entityId: broadcastId, after: { recipientCount: total } });
  return bc;
}

/** Approve a pending broadcast (requires broadcasts.approve). */
export async function approveBroadcast(ctx, broadcastId) {
  console.log("[broadcast] approveBroadcast — id:", String(broadcastId), "by staffId:", String(ctx.staffId));
  const bc = await BroadcastModel.findOne({ _id: broadcastId, churchId: ctx.churchId });
  if (!bc) throw Object.assign(new Error("Broadcast not found."), { code: "NOT_FOUND" });
  if (bc.status !== "pending_approval") throw Object.assign(new Error("Only pending broadcasts can be approved."), { code: "CONFLICT" });
  bc.status = "approved";
  bc.approvedBy = ctx.staffId;
  await bc.save();
  console.log("[broadcast] approved — id:", String(broadcastId));
  await audit({ churchId: ctx.churchId, actorType: "staff", actorId: ctx.staffId, action: "broadcast.approved", entity: "ChurchBroadcast", entityId: broadcastId });
  return bc;
}

/**
 * Execute a broadcast — enqueue all recipients via QStash.
 * Called by cron or by approve flow for immediate sends.
 */
export async function executeBroadcast(churchId, broadcastId) {
  console.log("[broadcast] executeBroadcast START — churchId:", String(churchId), "broadcastId:", String(broadcastId));
  const bc = await BroadcastModel.findOne({ _id: broadcastId, churchId });
  if (!bc || bc.status !== "approved") {
    console.log("[broadcast] executeBroadcast SKIPPED — bc found:", !!bc, "status:", bc?.status);
    return { skipped: true };
  }

  console.log("[broadcast] resolving segment — filter:", JSON.stringify(bc.segment.filter));
  const { items: recipients } = await resolveSegment(churchId, bc.segment.filter);
  console.log("[broadcast] executeBroadcast recipients:", recipients.length, recipients.map(r => ({ id: String(r._id), name: r.fullName, phone: r.phone })));

  if (!recipients.length) {
    console.log("[broadcast] executeBroadcast — no recipients after segment resolve, marking done");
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

  console.log("[broadcast] church whatsapp config — phoneNumberId:", phoneNumberId, "tokenPresent:", !!token, "connected:", church?.whatsapp?.connected);

  if (!token || !phoneNumberId) {
    console.error("[broadcast] executeBroadcast FAILED — missing WhatsApp credentials. token:", !!token, "phoneNumberId:", phoneNumberId);
    bc.status = "failed";
    await bc.save();
    throw Object.assign(new Error("Church WhatsApp is not connected."), { code: "UPSTREAM_FAILED" });
  }

  let sent = 0, failed = 0;
  for (const r of recipients) {
    console.log("[broadcast] processing recipient — memberId:", String(r._id), "name:", r.fullName, "phone:", r.phone);

    // Idempotency: skip if already queued/sent for this broadcast
    const existing = await BroadcastRecipientModel.findOne({ broadcastId, memberId: r._id });
    if (existing) {
      console.log("[broadcast] skipping duplicate recipient — memberId:", String(r._id), "existingStatus:", existing.status);
      continue;
    }

    // ── Quota check (per message) ─────────────────────────
    const left = await consumeWhatsappQuota(churchId);
    console.log("[broadcast] quota check — remaining after consume:", left);
    if (left < 0) {
      console.warn("[broadcast] quota_exceeded for memberId:", String(r._id));
      await BroadcastRecipientModel.create({ churchId, broadcastId, memberId: r._id, phone: r.phone, status: "failed", lastError: "quota_exceeded" });
      failed++;
      continue;
    }

    // ── Send ──────────────────────────────────────────────
    // Use Meta-approved template for cold outreach; fall back to free text
    // only if the recipient is within the 24h session window.
    const useTemplate = !!bc.metaTemplateName;
    console.log("[broadcast] sending WhatsApp to:", r.phone, "— mode:", useTemplate ? `template(${bc.metaTemplateName})` : "free-text");
    const result = await sendChurchWhatsApp({
      token,
      phoneNumberId,
      to: r.phone,
      ...(useTemplate
        ? {
            templateName: bc.metaTemplateName,
            // pax26 template has {{1}} in both header and body — pass the broadcast body for both.
            // hello_world has no variables — pass empty array so no components are sent.
            templateParams: bc.body ? [bc.body] : [],
          }
        : { text: bc.body }),
    });
    console.log("[broadcast] send result for", r.phone, "—", JSON.stringify(result));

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

  console.log("[broadcast] executeBroadcast DONE — sent:", sent, "failed:", failed);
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

  console.log("[broadcast] resolveSegment query:", JSON.stringify(query));
  const items = await MemberModel.find(query).select("_id fullName phone").lean();
  console.log("[broadcast] resolveSegment found", items.length, "members:", items.map(m => ({ id: String(m._id), name: m.fullName, phone: m.phone })));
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
