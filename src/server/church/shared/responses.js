/**
 * Pax26 Church — shared response envelope.
 *
 * Success: { success: true, data, meta? }
 * Error:   { success: false, code, message, details? }
 *
 * CODES is the single source of truth for machine-readable error codes.
 * Frontend must branch on `code`, never on message text.
 */

export const CODES = {
  AUTH_REQUIRED: 401,
  FORBIDDEN: 403,
  TENANT_MISMATCH: 403,
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  QUOTA_EXCEEDED: 402,
  ENTITLEMENT_REQUIRED: 403,
  RATE_LIMITED: 429,
  UPSTREAM_FAILED: 502,
  SERVER_ERROR: 500,
};

/** Success envelope */
export function ok(data = null, meta = null, extraHeaders = {}) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return Response.json(body, { status: 200, headers: extraHeaders });
}

/** Created (201) success envelope */
export function created(data = null, extraHeaders = {}) {
  return Response.json({ success: true, data }, { status: 201, headers: extraHeaders });
}

/** Error envelope. Accepts a code from CODES or a raw status. */
export function fail(code, message, details = null, statusOverride = null) {
  const status = statusOverride ?? CODES[code] ?? 400;
  const body = { success: false, code, message };
  if (details) body.details = details;
  return Response.json(body, { status });
}

/** Pagination meta helper */
export function pageMeta({ page, limit, total }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return { page, limit, total, pages };
}
