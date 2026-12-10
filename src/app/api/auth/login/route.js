import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import UserModel from "@/app/ults/models/UserModel";
import StaffModel from "@/app/ults/models/StaffModel";
import dotenv from "dotenv";
import { NextResponse } from "next/server";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { corsHeaders } from "@/app/ults/corsHeaders/corsHeaders";
import { buildFullUserProfile } from "../../helper/buildFullUserProfile";

dotenv.config();


// Handle preflight OPTIONS request
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders(),
  });
}

export async function POST(req) {
  try {
    await connectDb();

    const { email, password} = await req.json();

    const isMobile = req.headers.get("x-client-type") === "mobile";

    // ── Check staff login first ─────────────────────────────────────
    const staffMember = await StaffModel.findOne({ email: email.toLowerCase().trim(), status: "active" });
    if (staffMember && staffMember.passwordHash) {
      const passwordMatch = await bcrypt.compare(password, staffMember.passwordHash);
      if (!passwordMatch) {
        return NextResponse.json({ success: false, message: "Incorrect password" }, { status: 400, headers: corsHeaders() });
      }

      const staffToken = jwt.sign(
        { staffId: staffMember._id, ownerId: staffMember.ownerId, isStaff: true },
        process.env.SECRET_KEY,
        { expiresIn: isMobile ? "365d" : "1d" }
      );

      const owner = await UserModel.findById(staffMember.ownerId).select("name").lean();

      const staffProfile = {
        _id:       staffMember._id,
        name:      staffMember.name,
        email:     staffMember.email,
        role:      staffMember.role,
        status:    staffMember.status,
        ownerId:   staffMember.ownerId,
        ownerName: owner?.name || "",
        isStaff:   true,
        authTimestamp: Date.now(),
      };

      const staffResponse = NextResponse.json({
        success: true,
        message: "Logged in successfully",
        finalUserData: staffProfile,
        token: staffToken,
      }, { status: 200, headers: corsHeaders() });

      staffResponse.cookies.set("UserToken", staffToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        maxAge: 24 * 60 * 60,
        sameSite: "lax",
        path: "/",
      });

      return staffResponse;
    }

    // ── Regular Pax26 user login ────────────────────────────────────
    const existUser = await UserModel.findOne({ email });
    if (!existUser) {
      return NextResponse.json(
        { success: false, message: "User not exist" },
        { status: 400, headers: corsHeaders() }
      );
    }

    if (existUser.isBlocked || existUser.isSuspended) {
      return NextResponse.json(
        {
          success: false,
          message: existUser.suspensionReason
            ? `Account suspended: ${existUser.suspensionReason}. Please contact support at info@pax26.com.`
            : "Your account has been suspended by an administrator. Please contact support at info@pax26.com.",
        },
        { status: 403, headers: corsHeaders() }
      );
    }

    // ── Google / social account — no password set ──────────────────────────
    // If the user signed up via Google and has never set a password,
    // give them a clear, actionable message instead of a generic error.
    if (!existUser.isPasswordSet || !existUser.password) {
      return NextResponse.json(
        {
          success: false,
          googleAccount: true,
          provider: existUser.provider || "google",
          message: "This account was created with Google Sign-In. Please use \"Continue with Google\" to sign in, or set a password first from your account settings.",
        },
        { status: 400, headers: corsHeaders() }
      );
    }

   const passwordMatch = await bcrypt.compare(password, existUser.password);
        if (!passwordMatch) {
          return NextResponse.json(
            { success: false, message: "Incorrect password" },
            { status: 400, headers: corsHeaders() }
          );
        } 

// Prepare safe user object and timestamp for user maxage
    const userObj = (await buildFullUserProfile(existUser._id)) || existUser.toObject();

    // Rotate authTimestamp — this invalidates all previously issued tokens
    // so any other device already logged in gets kicked out on their next request
    const authTimestamp = Date.now();
    await UserModel.findByIdAndUpdate(existUser._id, { authTimestamp });

    // JWT — mobile app sessions last 1 year (365d), web cookie sessions last 1 day
    const token = jwt.sign(
      { userId: existUser._id, authTimestamp },
      process.env.SECRET_KEY,
      { expiresIn: isMobile ? "365d" : "1d" }
    );

    const response = NextResponse.json(
      {
        success: true,
        message: "User logged in successfully",
        finalUserData: userObj,
        token
      },
      { status: 200, headers: corsHeaders() }
    );

    response.cookies.set("UserToken", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 24 * 60 * 60,
      sameSite: "lax",
      path: "/"
    });

    return response;
  } catch (error) {
    console.log("Login-error:", error);
    return NextResponse.json(
      { success: false, message: "An error occurred" },
      { status: 500, headers: corsHeaders() }
    );
  }
}
