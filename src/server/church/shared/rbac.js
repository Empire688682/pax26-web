/**
 * Pax26 Church — Role-Based Access Control.
 *
 * Fixed system roles + per-church custom roles (a custom role can only ever
 * be a SUBSET of owner permissions). Sensitive scopes are never part of any
 * default preset and must be granted explicitly on a custom role.
 */

/** Every permission known to the platform (module.action) */
export const PERMISSIONS = {
  // church
  "church.settings.view": "View church settings",
  "church.settings.manage": "Edit church settings, branding, schedules",
  "church.staff.invite": "Invite staff",
  "church.staff.manage": "Edit/disable staff and roles",
  // members
  "members.view": "View member directory",
  "members.create": "Create members",
  "members.edit": "Edit member records",
  "members.export": "Export membership data",
  "members.notes.view": "View restricted member notes (sensitive)",
  // visitors / follow-up
  "visitors.view": "View visitors",
  "visitors.manage": "Register/edit visitors",
  "followup.view": "View follow-up assignments",
  "followup.manage": "Assign/complete follow-up tasks",
  // communication
  "templates.manage": "Manage message templates",
  "broadcasts.draft": "Draft broadcasts",
  "broadcasts.approve": "Approve and send broadcasts",
  // pastoral (sensitive — never in presets)
  "pastoral.view": "View prayer/pastoral care records (sensitive)",
  "pastoral.manage": "Manage pastoral cases (sensitive)",
  // departments / events / attendance
  "departments.manage": "Manage departments",
  "events.manage": "Manage events",
  "attendance.manage": "Record attendance",
  // analytics
  "analytics.view": "View analytics and reports",
};

/** Default role presets. `owner` always has everything. */
export const ROLE_PRESETS = {
  owner: Object.keys(PERMISSIONS).filter((p) => !p.startsWith("pastoral.")),
  admin: [
    "church.settings.view",
    "members.view", "members.create", "members.edit",
    "visitors.view", "visitors.manage",
    "followup.view", "followup.manage",
    "templates.manage", "broadcasts.draft",
    "departments.manage", "events.manage", "attendance.manage",
    "analytics.view",
  ],
  followup_officer: [
    "visitors.view", "visitors.manage",
    "followup.view", "followup.manage",
    "members.view",
  ],
  secretary: [
    "church.settings.view",
    "members.view", "members.create", "members.edit",
    "visitors.view", "attendance.manage", "analytics.view",
  ],
  department_head: ["members.view", "departments.manage", "attendance.manage"],
};

export const SYSTEM_ROLES = Object.keys(ROLE_PRESETS);

/**
 * Resolve the permission set for a staff member.
 * @param {string} role - system role key, or custom role key
 * @param {Array} customRoles - Church.customRoles [{key, permissions[]}]
 * @returns {Set<string>}
 */
export function resolvePermissions(role, customRoles = []) {
  if (role === "owner") {
    return new Set(Object.keys(PERMISSIONS).filter((p) => !p.startsWith("pastoral.")));
  }
  if (ROLE_PRESETS[role]) return new Set(ROLE_PRESETS[role]);
  const custom = customRoles.find((r) => r.key === role);
  return new Set(custom?.permissions ?? []);
}

/** Guard: staff member holds permission? */
export function can(ctx, permission) {
  if (!ctx?.perms) return false;
  return ctx.perms.has(permission);
}

/**
 * Validate a proposed custom role: permissions must exist and must be a
 * subset of the owner preset (no privilege escalation, no pastoral leak).
 */
export function validateCustomRole({ key, name, permissions = [] }) {
  if (!/^[a-z0-9_]{3,30}$/.test(key || "")) {
    return { valid: false, reason: "Role key must be 3-30 chars: a-z, 0-9, _" };
  }
  if (!name || name.length > 60) {
    return { valid: false, reason: "Role name required (max 60 chars)" };
  }
  const allowed = new Set(ROLE_PRESETS.owner);
  for (const p of permissions) {
    if (!PERMISSIONS[p]) return { valid: false, reason: `Unknown permission: ${p}` };
    if (!allowed.has(p)) return { valid: false, reason: `Permission not grantable to custom roles: ${p}` };
  }
  return { valid: true };
}
