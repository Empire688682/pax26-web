/**
 * POST /api/church/v1/auth/invite
 * Invite a church staff member. Owner/admin only.
 * Enforces plan staff limit (100/1/100 free tier) + platform-admin overrides.
 *
 * The invite email/URL is returned; actual email send reuses the existing
 * Pax26 transactional email service (sendStaffInviteEmail) when configured.
 */
import { z } from "zod";
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { inviteStaff } from "@/server/church/tenancy/identityService";

const InviteSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(30).optional(),
  role: z.string().min(2).max(40),
});

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const POST = withChurchRoute(
  async (ctx, req) => {
    const parsed = InviteSchema.safeParse(await req.json());
    if (!parsed.success) {
      return fail("VALIDATION_ERROR", "Please check the highlighted fields.", parsed.error.flatten().fieldErrors);
    }

    try {
      const { staff, inviteUrl, inviteToken } = await inviteStaff(ctx, parsed.data);

      // Best-effort email — never block the invite on email failure.
      try {
        const { sendStaffInviteEmail } = await import("@/app/lib/transactionalEmailService");
        await sendStaffInviteEmail({
          to: staff.email,
          staffName: staff.name,
          ownerName: ctx.church.name,
          role: staff.role,
          inviteUrl,
        });
      } catch (emailErr) {
        console.warn("[church invite] Email send failed (non-fatal):", emailErr.message);
      }

      return ok({
        staff: {
          _id: staff._id,
          name: staff.name,
          email: staff.email,
          role: staff.role,
          status: staff.status,
        },
        inviteUrl, // shown to the inviter as a manual-share fallback
      });
    } catch (err) {
      if (err?.code) return fail(err.code, err.message);
      console.error("[church invite] error:", err.message, err.stack);
      return fail("SERVER_ERROR", "Could not send the invite.", null, 500);
    }
  },
  { permission: "church.staff.invite" },
);
