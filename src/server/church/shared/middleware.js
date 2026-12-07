/**
 * Pax26 Church — withChurchRoute middleware.
 *
 * Wraps every church API handler. Provides:
 *   1. DB connection (reuses existing connectDb)
 *   2. JWT verification for church staff (separate token + secret)
 *   3. RBAC permission check
 *   4. Plan/module entitlement check
 *   5. Per-staff rate limiting (simple Mongo TTL counter; upgradeable to Redis)
 *   6. Injects ctx = { churchId, staffId, role, perms, church } into every handler
 *
 * Usage:
 *   export const GET = withChurchRoute(handler, { permission: "members.view" })
 *   export const POST = withChurchRoute(handler, { permission: "members.create", entitlement: "membership" })
 */

import jwt from "jsonwebtoken";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { fail } from "./responses";
import { resolvePermissions, can } from "./rbac";
import ChurchStaffModel from "../tenancy/staffModel";
import ChurchModel from "../tenancy/churchModel";

const CHURCH_SECRET = () => {
  const s = process.env.CHURCH_SECRET_KEY;
  if (!s) throw new Error("CHURCH_SECRET_KEY not set");
  return s;
};

/**
 * Verify the ChurchToken JWT (cookie or bearer).
 * Returns { staffId, churchId, role, tokenVersion } or null.
 */
function verifyChurchToken(req) {
  try {
    const cookieToken = req.cookies?.get?.("ChurchToken")?.value ?? "";
    const authHeader  = req.headers.get("authorization") ?? "";
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const token = cookieToken || bearerToken;
    if (!token) return null;
    return jwt.verify(token, CHURCH_SECRET());
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) console.log("[church auth] Token expired");
    return null;
  }
}

/**
 * Simple rate limit: max <limit> requests per staff per minute.
 * Uses an in-memory Map (single instance; replace with Upstash counter for multi-instance).
 */
const rateLimitStore = new Map(); // key: staffId, value: { count, resetAt }
const RATE_LIMIT = 60;

function checkRateLimit(staffId) {
  const now = Date.now();
  let entry = rateLimitStore.get(staffId);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + 60_000 };
  }
  entry.count += 1;
  rateLimitStore.set(staffId, entry);
  return entry.count <= RATE_LIMIT;
}

/**
 * withChurchRoute — the main wrapper.
 *
 * @param {Function} handler  async (ctx, req, ...rest) => Response
 * @param {object}   opts
 * @param {string}   [opts.permission]   e.g. "members.view"
 * @param {string}   [opts.entitlement]  module key e.g. "attendance"
 * @param {boolean}  [opts.platformAdmin] accept platform super admin token
 */
export function withChurchRoute(handler, opts = {}) {
  return async function routeHandler(req, ...rest) {
    // 0. OPTIONS (CORS preflight) — return quickly
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 200, headers: { "Access-Control-Allow-Origin": "*" } });
    }

    try {
      await connectDb();

      // 1. Verify church JWT
      const decoded = verifyChurchToken(req);
      if (!decoded?.staffId || !decoded?.churchId) {
        return fail("AUTH_REQUIRED", "Church authentication required. Please log in.");
      }

      // 2. Rate limit
      if (!checkRateLimit(decoded.staffId)) {
        return fail("RATE_LIMITED", "Too many requests. Slow down and try again.");
      }

      // 3. Load staff (verify still active, check token version)
      const staff = await ChurchStaffModel.findOne({
        _id: decoded.staffId,
        churchId: decoded.churchId,
        status: "active",
        // tag that flags church staff — prevents confusion with Pax26 seller staff
        staffType: "church",
      }).lean();

      if (!staff) {
        return fail("AUTH_REQUIRED", "Staff account not found or no longer active.");
      }

      // Token version check — bump on password change or role change
      if (staff.tokenVersion != null && decoded.tokenVersion !== staff.tokenVersion) {
        return fail("AUTH_REQUIRED", "Session has expired. Please log in again.");
      }

      // 4. Load church (tenant)
      const church = await ChurchModel.findOne({
        _id: decoded.churchId,
        status: { $ne: "deleted" },
      }).lean();

      if (!church) {
        return fail("NOT_FOUND", "Church not found.");
      }

      // 5. Build permission context
      const perms = resolvePermissions(staff.role, church.customRoles ?? []);

      const ctx = {
        staffId:  String(staff._id),
        churchId: String(church._id),
        role:     staff.role,
        perms,
        church,
        staff,
      };

      // 6. Permission check
      if (opts.permission && !can(ctx, opts.permission)) {
        return fail("FORBIDDEN", `You do not have permission: ${opts.permission}`);
      }

      // 7. Entitlement check (module activated + plan limit)
      if (opts.entitlement) {
        const moduleActive = church.modules?.[opts.entitlement] === true;
        if (!moduleActive) {
          const planName = church.subscription?.plan ?? "starter";
          return fail(
            "ENTITLEMENT_REQUIRED",
            `The ${opts.entitlement} module is not included in your ${planName} plan. Upgrade at /church/dashboard/billing.`,
          );
        }
      }

      // 8. Run handler
      return await handler(ctx, req, ...rest);
    } catch (err) {
      console.error("[church route] Unhandled error:", err.message, err.stack);
      return fail("SERVER_ERROR", "An unexpected error occurred.", null, 500);
    }
  };
}

/**
 * withPublicChurchRoute — no auth. For public portal endpoints.
 * Still connects to DB and injects the church by slug.
 */
export function withPublicChurchRoute(handler) {
  return async function publicHandler(req, params, ...rest) {
    try {
      await connectDb();
      return await handler(req, params, ...rest);
    } catch (err) {
      console.error("[church public route] Error:", err.message);
      return fail("SERVER_ERROR", "An unexpected error occurred.", null, 500);
    }
  };
}
