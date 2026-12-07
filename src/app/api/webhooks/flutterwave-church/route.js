/**
 * POST /api/webhooks/flutterwave-church
 *
 * Receives Flutterwave payment webhooks for church subscriptions.
 * Mirrors the proven pattern from /api/webhooks/flutterwave (wallet top-up):
 *   - verif-hash header verification
 *   - Idempotency guard
 *   - Amount tamper check
 *   - Always returns 200 to prevent retries after a double-credit risk point
 *
 * Register this URL in your Flutterwave webhook settings for the church business.
 * (Can be the same account as the main app, differentiated by tx_ref prefix CHURCH-SUB-)
 */
import { NextResponse } from "next/server";
import { connectDb } from "@/app/ults/db/ConnectDb";
import { handleSuccessfulPayment } from "@/server/church/billing/billingService";

export async function POST(req) {
  try {
    const secretHash = process.env.FLW_SECRET_HASH;
    const signature  = req.headers.get("verif-hash");

    if (!signature || signature !== secretHash) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const payload = await req.json();
    const isNewFormat = !!payload.data && !!payload.event;
    const data        = isNewFormat ? payload.data : payload;

    const event         = payload.event || payload["event.type"] || "UNKNOWN";
    const tx_ref        = data.tx_ref || payload.txRef || payload.tx_ref;
    const amount        = data.amount || payload.amount;
    const flwId         = data.id || payload.id;
    const chargeStatus  = data.status || payload.status;

    // Only process successful charges for church subscriptions
    const isCharge = ["charge.completed","BANK_TRANSFER_TRANSACTION","CARD_TRANSACTION","USSD_TRANSACTION","MOBILEMONEY_TRANSACTION"].includes(event) || String(event).includes("TRANSACTION");
    if (!isCharge) return NextResponse.json({ message: "event not handled" }, { status: 200 });

    if (!["successful","success"].includes(chargeStatus)) {
      return NextResponse.json({ message: "charge not successful" }, { status: 200 });
    }

    // Only handle church subscription references
    if (!tx_ref || !String(tx_ref).startsWith("CHURCH-SUB-")) {
      return NextResponse.json({ message: "not a church subscription" }, { status: 200 });
    }

    await connectDb();
    const result = await handleSuccessfulPayment(tx_ref, flwId, amount);
    console.log(`[flw-church] ${tx_ref}: applied=${result.applied}, skipped=${result.skipped}, reason=${result.reason||""}`);

    return NextResponse.json({ message: "ok" }, { status: 200 });
  } catch (err) {
    console.error("[flw-church] unhandled error:", err.message, err.stack);
    return NextResponse.json({ message: "logged" }, { status: 200 });
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204 });
}
