import { NextResponse, after } from "next/server";
import { connectDb } from "@/app/ults/db/ConnectDb";
import AIMessageModel from "@/app/ults/models/AIMessageModel";
import { handleIncomingWhatsApp } from "@/app/lib/aiService/handleIncomingWhatsapp";
import { handleChurchIncomingWhatsApp } from "@/server/church/communication/churchWhatsappHandler";
import ChurchModel from "@/server/church/tenancy/churchModel";
import { BroadcastRecipientModel, BroadcastModel } from "@/server/church/communication/broadcastModel";

export const maxDuration = 60; // Allow up to 60s for background execution on Vercel Pro/serverless

// ✅ META WEBHOOK VERIFICATION
export async function GET(req) {
    const { searchParams } = new URL(req.url);

    const mode = searchParams.get("hub.mode");
    const token = searchParams.get("hub.verify_token");
    const challenge = searchParams.get("hub.challenge");

    if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
        console.log("✅ Webhook verified by Meta");
        return new Response(challenge, { status: 200 });
    }

    return new Response("Forbidden", { status: 403 });
}

export async function POST(req) {
    try {
        await connectDb();
        const entry = await req.json();

        const value = entry?.entry?.[0]?.changes?.[0]?.value;

        // ── Message delivery / read status updates from Meta ───────────
        // Meta sends these when our outbound message reaches the customer's
        // device ("delivered") or is opened ("read") or fails ("failed").
        // We only update the status field — the AI / inbound flow is untouched.
        if (value?.statuses?.length) {
            const statusEvent = value.statuses[0];
            const { id: wamid, status, errors } = statusEvent;
            const errorReason = errors?.[0]?.message || errors?.[0]?.title || "";

            // Only track statuses we care about for the inbox UI
            const trackable = ["sent", "delivered", "read", "failed"];
            if (wamid && trackable.includes(status)) {
                // Update seller/AI message model
                await AIMessageModel.updateOne(
                    { messageId: wamid },
                    { $set: { status } }
                );

                // Update church broadcast recipient if this wamid belongs to one
                const recipientUpdate = { $set: { status } };
                if (errorReason) recipientUpdate.$set.lastError = errorReason;

                const updated = await BroadcastRecipientModel.findOneAndUpdate(
                    { waMessageId: wamid },
                    recipientUpdate,
                    { new: true }
                );

                // If a broadcast recipient flipped to failed, fix the broadcast stats
                if (updated && status === "failed") {
                    console.log(`[broadcast-webhook] recipient failed — broadcastId: ${updated.broadcastId}, phone: ${updated.phone}, reason: ${errorReason || "unknown"}`);
                    await BroadcastModel.updateOne(
                        { _id: updated.broadcastId },
                        { $inc: { "stats.sent": -1, "stats.failed": 1 } }
                    );
                }

                console.log(`📬 Message ${wamid} → ${status}${errorReason ? ` (${errorReason})` : ""}`);
            }

            return NextResponse.json({ ok: true, event: "status_update" });
        }

        // ── Inbound customer message ────────────────────────────────────
        if (!value?.messages) {
            return NextResponse.json({ status: "ignored" });
        }

        const message = value.messages?.[0];

        // console.log("Incoming whatsapp message: ", message);

        if (!message) {
            return NextResponse.json({ status: "unsupported_message" });
        }

        if (message.type !== "text" && message.type !== "image") {
            console.log("Unsupported type:", message.type);
            return NextResponse.json({ status: "ignored_type" });
        }

        // ✅ Ack Meta immediately — process AI in background to avoid 5s timeout / retries
        console.log("handleIncomingWhatsApp (triggering background execution)");
        after(async () => {
            try {
                // ── Church-first tenant resolution ────────────────────────
                // If this phoneNumberId belongs to a Church, route to the
                // church handler. Fall back to the existing Pax26 seller/automation handler.
                const phoneNumberId = entry?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id || "";
                const church = phoneNumberId
                    ? await ChurchModel.findOne({ "whatsapp.phoneNumberId": phoneNumberId, status: "active" }).lean()
                    : null;

                if (church) {
                    await handleChurchIncomingWhatsApp(entry, church);
                } else {
                    await handleIncomingWhatsApp(entry);
                }
            } catch (err) {
                console.error("❌ Background handleIncomingWhatsApp error:", err);
            }
        });

        return NextResponse.json({ ok: true });

    } catch (error) {
        console.error("❌ Webhook error:", error);
        return NextResponse.json(
            { status: "error", message: error.message },
            { status: 500 }
        );
    }
}
