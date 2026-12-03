import { NextResponse } from "next/server";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { verifyToken } from "../../helper/VerifyToken";
import { corsHeaders } from "@/app/ults/corsHeaders/corsHeaders";
import UserModel from "@/app/ults/models/UserModel";
import PlanModel from "@/app/ults/models/PlanModel";
import StaffModel from "@/app/ults/models/StaffModel";
import crypto from "crypto";
import { sendStaffInviteEmail } from "@/app/lib/transactionalEmailService";

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders() });
}

// ── GET: list staff for the authenticated owner ──────────────────
export async function GET(req) {
  await connectDb();
  try {
    const userId = await verifyToken(req);
    if (!userId) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401, headers: corsHeaders() });
    }

    const user = await UserModel.findById(userId).select("paxAI").lean();
    if (!user) {
      return NextResponse.json({ success: false, message: "User not found" }, { status: 404, headers: corsHeaders() });
    }

    const paxAI = user.paxAI || {};
    const planKey = paxAI.plan || "free";
    const planMeta = await PlanModel.findOne({ key: planKey }).lean();
    const multiStaffLimit = planMeta?.multiStaff ?? paxAI.multiStaff ?? 0;

    const staffList = await StaffModel.find({ ownerId: userId })
      .select("-passwordHash -inviteToken")
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      success: true,
      data: staffList,
      limit: multiStaffLimit,
      used: staffList.length,
      canInviteMore: multiStaffLimit > 0 && staffList.length < multiStaffLimit,
    }, { status: 200, headers: corsHeaders() });

  } catch (error) {
    console.error("GET /api/seller/staff error:", error);
    return NextResponse.json({ success: false, message: "Server error" }, { status: 500, headers: corsHeaders() });
  }
}

// ── POST: invite a new staff member ─────────────────────────────
export async function POST(req) {
  await connectDb();
  try {
    const userId = await verifyToken(req);
    if (!userId) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401, headers: corsHeaders() });
    }

    const user = await UserModel.findById(userId).select("paxAI name email").lean();
    if (!user) {
      return NextResponse.json({ success: false, message: "User not found" }, { status: 404, headers: corsHeaders() });
    }

    const paxAI = user.paxAI || {};
    const planKey = paxAI.plan || "free";
    const planMeta = await PlanModel.findOne({ key: planKey }).lean();
    const multiStaffLimit = planMeta?.multiStaff ?? paxAI.multiStaff ?? 0;

    if (multiStaffLimit <= 0) {
      return NextResponse.json({
        success: false,
        message: "Multi-Staff Team Inboxes are only available on Business and Enterprise plans.",
        code: "UPGRADE_REQUIRED",
      }, { status: 403, headers: corsHeaders() });
    }

    const currentStaffCount = await StaffModel.countDocuments({ ownerId: userId });
    if (currentStaffCount >= multiStaffLimit) {
      return NextResponse.json({
        success: false,
        message: `You have reached your plan limit of ${multiStaffLimit} staff inboxes. Upgrade to add more.`,
        code: "LIMIT_REACHED",
      }, { status: 403, headers: corsHeaders() });
    }

    const { name, email, phone, role } = await req.json();

    if (!name || !email) {
      return NextResponse.json({ success: false, message: "Staff name and email are required." }, { status: 400, headers: corsHeaders() });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // ── Block: active Pax26 user cannot be added as staff ──────────
    const existingPax26User = await UserModel.findOne({ email: normalizedEmail }).lean();
    if (existingPax26User) {
      return NextResponse.json({
        success: false,
        message: "This email belongs to an active Pax26 account. Staff members must use a different email address.",
        code: "EXISTING_PAX26_USER",
      }, { status: 409, headers: corsHeaders() });
    }

    // ── Block: already invited to this workspace ────────────────────
    const existingStaff = await StaffModel.findOne({ ownerId: userId, email: normalizedEmail }).lean();
    if (existingStaff) {
      return NextResponse.json({
        success: false,
        message: "This email has already been invited to your workspace.",
        code: "ALREADY_INVITED",
      }, { status: 409, headers: corsHeaders() });
    }

    // ── Generate secure invite token (72-hour expiry) ───────────────
    const inviteToken = crypto.randomBytes(32).toString("hex");
    const inviteTokenExpiry = new Date(Date.now() + 72 * 60 * 60 * 1000);

    const newStaff = await StaffModel.create({
      ownerId: userId,
      name,
      email: normalizedEmail,
      phone: phone || "",
      role: role === "manager" ? "manager" : "agent",
      status: "invited",
      inviteToken,
      inviteTokenExpiry,
    });

    // ── Send invite email ───────────────────────────────────────────
    const ownerName = user.name || "Your workspace";
    const inviteUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://www.pax26.com"}/staff-invite?token=${inviteToken}`;

    await sendStaffInviteEmail({
      to: normalizedEmail,
      staffName: name,
      ownerName,
      role: role === "manager" ? "Manager" : "Agent",
      inviteUrl,
    }).catch(err => console.warn("[staff invite] Email send failed (non-fatal):", err.message));

    return NextResponse.json({
      success: true,
      message: `Invite sent to ${normalizedEmail}. They have 72 hours to accept.`,
      staff: {
        _id: newStaff._id,
        name: newStaff.name,
        email: newStaff.email,
        role: newStaff.role,
        status: newStaff.status,
        createdAt: newStaff.createdAt,
      },
    }, { status: 201, headers: corsHeaders() });

  } catch (error) {
    console.error("POST /api/seller/staff error:", error);
    return NextResponse.json({ success: false, message: "Server error" }, { status: 500, headers: corsHeaders() });
  }
}
