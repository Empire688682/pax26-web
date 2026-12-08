/**
 * POST /api/church/v1/broadcasts/:id/approve — approve + execute immediately
 * (or queue for the scheduled time)
 */
import { fail, ok } from "@/server/church/shared/responses";
import { withChurchRoute } from "@/server/church/shared/middleware";
import { approveBroadcast, executeBroadcast } from "@/server/church/communication/broadcastService";

export const OPTIONS = () =>
  new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

export const POST = withChurchRoute(async (ctx, req, { params }) => {
  console.log("[broadcast approve route] POST — broadcastId:", params.id, "churchId:", String(ctx.churchId), "staffId:", String(ctx.staffId));
  try {
    const bc = await approveBroadcast(ctx, params.id);
    console.log("[broadcast approve route] approved — broadcastId:", params.id, "scheduledAt:", bc.scheduledAt);

    // If scheduled in the future, the cron picks it up; otherwise send now
    if (bc.scheduledAt && bc.scheduledAt > new Date()) {
      console.log("[broadcast approve route] scheduled for future, deferring to cron");
      return ok({ broadcast: bc, scheduled: true });
    }

    console.log("[broadcast approve route] sending immediately");
    const result = await executeBroadcast(ctx.churchId, params.id);
    console.log("[broadcast approve route] executeBroadcast result:", JSON.stringify(result));
    return ok({ broadcast: await (await import("@/server/church/communication/broadcastModel")).BroadcastModel.findById(params.id).lean(), ...result });
  } catch (err) {
    if (err?.code) return fail(err.code, err.message);
    console.error("[broadcast approve] error:", err.message, err.stack);
    return fail("SERVER_ERROR", "Could not execute the broadcast.", null, 500);
  }
}, { permission: "broadcasts.approve" });
