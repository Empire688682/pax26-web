/**
 * Pax26 Church — audit service.
 * Single choke point for audit writes across modules.
 */
import AuditLogModel from "./auditModel";

/**
 * Write an audit entry.
 * @param {object} e — { churchId, actorType, actorId, actorEmail, action, entity, entityId, before, after, ip }
 */
export async function audit(e) {
  try {
    await AuditLogModel.create({
      churchId: e.churchId,
      actorType: e.actorType ?? "staff",
      actorId: e.actorId ?? "",
      actorEmail: e.actorEmail ?? "",
      action: e.action,
      entity: e.entity ?? "",
      entityId: e.entityId ?? "",
      before: e.before ?? null,
      after: e.after ?? null,
      ip: e.ip ?? "",
    });
  } catch (err) {
    // Audit failure must never break the main flow; log loudly instead.
    console.error("[audit] WRITE FAILED:", e.action, err.message);
  }
}

/** Recent audit entries for a church (paginated, staff with analytics perm). */
export async function listAudit(churchId, { page = 1, limit = 50 } = {}) {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AuditLogModel.find({ churchId }).sort({ at: -1 }).skip(skip).limit(limit).lean(),
    AuditLogModel.countDocuments({ churchId }),
  ]);
  return { items, total, page, limit };
}
