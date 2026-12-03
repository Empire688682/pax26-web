import jwt from "jsonwebtoken";

export const verifyToken = (req) => {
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

      const decodedId = jwt.verify(token, process.env.SECRET_KEY);
      return decodedId.userId;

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
export const verifyAnyToken = (req) => {
    try {
      const cookieToken = req.cookies.get("UserToken")?.value || "";
      const authHeader  = req.headers.get("authorization") || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const token = cookieToken || bearerToken;

      if (!token) return null;

      const decoded = jwt.verify(token, process.env.SECRET_KEY);

      if (decoded.isStaff && decoded.staffId) {
        return {
          userId:  decoded.ownerId,   // owner's userId — used to query owner's data
          isStaff: true,
          staffId: decoded.staffId,
          ownerId: decoded.ownerId,
          role:    decoded.role || "agent",
        };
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