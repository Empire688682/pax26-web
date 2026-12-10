import jwt from "jsonwebtoken";
import UserModel from "@/app/ults/models/UserModel";
import { connectDb } from "@/app/ults/db/ConnectDb";

export const verifyToken = async (req) => {
    try {
      // Check cookie first (web sessions)
      const cookieToken = req.cookies.get("UserToken")?.value || "";

      // Check Authorization: Bearer <token> (mobile sessions)
      const authHeader = req.headers.get("authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";

      const token = cookieToken || bearerToken;

      if (!token) {
        return null;
      }

      const decoded = jwt.verify(token, process.env.SECRET_KEY);
      const userId = decoded.userId;

      // ── Single-device enforcement ──────────────────────────────
      // If the token carries an authTimestamp, verify it matches the DB.
      // A newer login on another device will have rotated the DB timestamp,
      // making this token invalid.
      if (decoded.authTimestamp) {
        await connectDb();
        const user = await UserModel.findById(userId).select("authTimestamp").lean();
        if (!user) return null;
        // Allow a 1-second tolerance for clock skew
        const dbTs = new Date(user.authTimestamp).getTime();
        const tokenTs = Number(decoded.authTimestamp);
        if (Math.abs(dbTs - tokenTs) > 1000) {
          // Another device has logged in — this session is invalidated
          return null;
        }
      }

      return userId;

    } catch (error) {
        if (error instanceof jwt.TokenExpiredError) {
            console.log("Token expired");
        } else {
            console.log("VerifyToken ERROR:", error.message);
        }
        return null;
    }
};

/**
 * verifyAnyToken
 * Accepts both owner JWT (userId) and staff JWT (staffId + ownerId + isStaff).
 * Returns { userId, isStaff, staffId, ownerId } or null.
 *
 * Use this in routes that staff members can also access (inbox, orders, contacts).
 */
export const verifyAnyToken = async (req) => {
    try {
      const cookieToken = req.cookies.get("UserToken")?.value || "";
      const authHeader  = req.headers.get("authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const token = cookieToken || bearerToken;

      if (!token) return null;

      const decoded = jwt.verify(token, process.env.SECRET_KEY);

      if (decoded.isStaff && decoded.staffId) {
        // Staff tokens don't go through single-device enforcement
        return {
          userId:  decoded.ownerId,
          isStaff: true,
          staffId: decoded.staffId,
          ownerId: decoded.ownerId,
          role:    decoded.role || "agent",
        };
      }

      // ── Single-device enforcement for owner tokens ─────────────
      if (decoded.authTimestamp) {
        await connectDb();
        const user = await UserModel.findById(decoded.userId).select("authTimestamp").lean();
        if (!user) return null;
        const dbTs    = new Date(user.authTimestamp).getTime();
        const tokenTs = Number(decoded.authTimestamp);
        if (Math.abs(dbTs - tokenTs) > 1000) return null;
      }

      return { userId: decoded.userId, isStaff: false, staffId: null, ownerId: null };

    } catch (error) {
        if (error instanceof jwt.TokenExpiredError) {
            console.log("Token expired");
        } else {
            console.log("verifyAnyToken ERROR:", error.message);
        }
        return null;
    }
};