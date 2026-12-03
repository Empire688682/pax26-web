/**
 * GET  /api/auth/staff-invite?token=xxx  — validate token, return staff info
 * POST /api/auth/staff-invite             — accept invite, set password
 */
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { corsHeaders } from "@/app/ults/corsHeaders/corsHeaders";
import StaffModel from "@/app/ults/models/StaffModel";
import UserModel from "@/app/ults/models/UserModel";

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders() });
}

// ── GET: validate invite token ───────────────────────────────────
export async function GET(req) {
  await connectDb();
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token");

    if (!token) {
      return NextResponse.json({ success: false, message: "Invalid invite link." }, { status: 400, headers: corsHeaders() });
    }

    const staff = await StaffModel.findOne({ inviteToken: token }).lean();

    if (!staff) {
      return NextResponse.json({ success: false, message: "This invite link is invalid or has already been used." }, { status: 404, headers: corsHeaders() });
    }

    if (new Date() > new Date(staff.inviteTokenExpiry)) {
      return NextResponse.json({ success: false, message: "This invite link has expired. Ask your workspace owner to resend the invite.", code: "EXPIRED" }, { status: 410, headers: corsHeaders() });
    }

    if (staff.status === "active") {
      return NextResponse.json({ success: false, message: "This invite has already been accepted. Please log in.", code: "ALREADY_ACCEPTED" }, { status: 409, headers: corsHeaders() });
    }

    const owner = await UserModel.findById(staff.ownerId).select("name").lean();

    return NextResponse.json({
      success: true,
      staff: {
        name: staff.name,
        email: staff.email,
        role: staff.role,
        ownerName: owner?.name || "your workspace",
      },
    }, { status: 200, headers: corsHeaders() });

  } catch (error) {
    console.error("GET /api/auth/staff-invite error:", error);
    return NextResponse.json({ success: false, message: "Server error" }, { status: 500, headers: corsHeaders() });
  }
}

// ── POST: accept invite & set password ──────────────────────────
export async function POST(req) {
  await connectDb();
  try {
    const { token, password } = await req.json();

    if (!token || !password) {
      return NextResponse.json({ success: false, message: "Token and password are required." }, { status: 400, headers: corsHeaders() });
    }

    if (password.length < 8) {
      return NextResponse.json({ success: false, message: "Password must be at least 8 characters." }, { status: 400, headers: corsHeaders() });
    }

    const staff = await StaffModel.findOne({ inviteToken: token });

    if (!staff) {
      return NextResponse.json({ success: false, message: "Invalid invite link." }, { status: 404, headers: corsHeaders() });
    }

    if (new Date() > new Date(staff.inviteTokenExpiry)) {
      return NextResponse.json({ success: false, message: "This invite link has expired.", code: "EXPIRED" }, { status: 410, headers: corsHeaders() });
    }

    if (staff.status === "active") {
      return NextResponse.json({ success: false, message: "This invite has already been accepted.", code: "ALREADY_ACCEPTED" }, { status: 409, headers: corsHeaders() });
    }

    // Hash password and activate staff account
    const passwordHash = await bcrypt.hash(password, 12);

    staff.passwordHash    = passwordHash;
    staff.status          = "active";
    staff.inviteToken     = null;
    staff.inviteTokenExpiry = null;
    staff.inviteAcceptedAt = new Date();
    await staff.save();

    // Issue JWT for immediate login after accepting
    const isMobile = req.headers.get("x-client-type") === "mobile";
    const token365 = jwt.sign(
      { staffId: staff._id, ownerId: staff.ownerId, isStaff: true },
      process.env.SECRET_KEY,
      { expiresIn: isMobile ? "365d" : "1d" }
    );

    const owner = await UserModel.findById(staff.ownerId).select("name paxAI.plan").lean();

    const staffProfile = {
      _id:      staff._id,
      name:     staff.name,
      email:    staff.email,
      role:     staff.role,
      status:   staff.status,
      ownerId:  staff.ownerId,
      ownerName: owner?.name || "",
      isStaff:  true,
      authTimestamp: Date.now(),
    };

    const response = NextResponse.json({
      success: true,
      message: "Account activated! You are now logged in.",
      finalUserData: staffProfile,
      token: token365,
    }, { status: 200, headers: corsHeaders() });

    response.cookies.set("UserToken", token365, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 24 * 60 * 60,
      sameSite: "lax",
      path: "/",
    });

    return response;

  } catch (error) {
    console.error("POST /api/auth/staff-invite error:", error);
    return NextResponse.json({ success: false, message: "Server error" }, { status: 500, headers: corsHeaders() });
  }
}
