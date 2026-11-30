import { sendWhatsAppAutomationReply } from "../../api/helper/WhatsAppAutomationReply.js";
import { sendWhatsAppImageReply } from "../../api/helper/WhatsAppImageReply.js";
import AIMessageModel from "../../ults/models/AIMessageModel.js";
import { buildSystemPrompt } from "../aiBuild/buildSystemPrompt.js";
import { buildStorefrontUrl } from "../store/buildStorefrontUrl.js";
import ServiceProfileModel from "../../ults/models/ServiceProfileModel.js";
import SellerProfileModel from "../../ults/models/SellerProfileModel.js";
import SellerProductModel from "../../ults/models/SellerProductModel.js";
import SellerOrderModel from "../../ults/models/SellerOrderModel.js";
import { callGroqAI } from "./grok.js";
import { callGeminiAI } from "./gemini.js";
import { callMistralAI } from "./mistral.js";
import UserModel from "../../ults/models/UserModel.js";
import SessionModel from "../../ults/models/SessionModel.js";
import { parseMultiProductOrderFromText } from "./handlePaymentReceipt.js";
import { processPlanExpirationOrRenewal, runExpiryCheckForUser } from "../planExpiryCheck.js";

// ─────────────────────────────────────────────────────────────
// Parse [SEND_IMAGE: url] tags out of the AI reply.
// Returns the image URLs and the clean text separately.
// ─────────────────────────────────────────────────────────────
function extractImageTags(text) {
    if (!text) return { imageUrls: [], cleanText: text };

    // Match all common AI image tag output patterns:
    // 1. Markdown link/image format: [IMAGE_URL](https://...) or ![IMAGE_URL](https://...) or [image](https://...)
    // 2. Bracket tag format: [SEND_IMAGE: https://...] or [IMAGE_URL: https://...]
    // 3. Plain tag format: IMAGE_URL: https://... or IMAGE_URL: (https://...)
    const markdownRegex = /!?\[(?:IMAGE_URL|SEND_IMAGE|image|photo)\]\((https?:\/\/[^\)\s]+)\)/gi;
    const bracketRegex = /\[(?:SEND_IMAGE|IMAGE_URL):\s*(https?:\/\/[^\]\s]+)\]/gi;
    const plainRegex = /IMAGE_URL:\s*\(?(https?:\/\/[^\s\)\>\]]+)\)?/gi;

    const imageUrls = [];

    let cleanText = text
        .replace(markdownRegex, (_, url) => {
            const cleanUrl = url.trim().replace(/[.,;:!?]+$/, "");
            if (cleanUrl) imageUrls.push(cleanUrl);
            return "";
        })
        .replace(bracketRegex, (_, url) => {
            const cleanUrl = url.trim().replace(/[.,;:!?]+$/, "");
            if (cleanUrl) imageUrls.push(cleanUrl);
            return "";
        })
        .replace(plainRegex, (_, url) => {
            const cleanUrl = url.trim().replace(/[.,;:!?]+$/, "");
            if (cleanUrl) imageUrls.push(cleanUrl);
            return "";
        })
        // Clean up any remaining/orphaned image tag headers or placeholders
        .replace(/!?\[(?:IMAGE_URL|SEND_IMAGE|image|photo)\]\s*\(\s*\)/gi, "")
        .replace(/\[(?:SEND_IMAGE|IMAGE_URL):\s*\]/gi, "")
        .replace(/IMAGE_URL:\s*/gi, "")
        .replace(/\s{2,}/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    // If images are already being sent, strip redundant "want me to send pictures?" offers
    if (imageUrls.length > 0) {
        cleanText = stripRedundantImageOffers(cleanText);
    }

    return { imageUrls, cleanText };
}

function stripRedundantImageOffers(text) {
    if (!text) return text;

    let cleaned = text
        // Full sentences offering to send pictures/photos/images
        .replace(
            /(?:^|[.!?]\s*)(?:Want me to|Would you like(?: me)? to|Shall I|Should I|Can I|Do you want(?: me)? to)\s+send(?:\s+you)?\s+(?:(?:a|some|the)\s+)?(?:pictures?|photos?|images?)(?:\s+of\s+(?:it|them|this|that))?[?.!]*/gi,
            (match) => (match.trimStart().match(/^[.!?]/) ? match.trimStart()[0] : "")
        )
        // Trailing offer fragments after a period
        .replace(
            /\s*(?:Want me to|Would you like(?: me)? to|Shall I|Should I)\s+send(?:\s+you)?\s+(?:(?:a|some|the)\s+)?(?:pictures?|photos?|images?)(?:\s+of\s+(?:it|them|this|that))?[?.!]*/gi,
            ""
        )
        .replace(/\s{2,}/g, " ")
        .replace(/\s+([.!?])/g, "$1")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    // If cleanup wiped everything, keep original (better than empty WhatsApp message)
    return cleaned || text.trim();
}

// ─────────────────────────────────────────────────────────────
// Check if text contains payment / bank details
// ─────────────────────────────────────────────────────────────
function containsPaymentDetails(text, businessProfile) {
    if (!text) return false;
    const has10Digits = /\b\d{10}\b/.test(text);
    const hasBankTerms = /bank|account|acc\s*no|acc\s*num|transfer|pay to|payment details|gtbank|zenith|access|kuda|opay|palmpay|moniepoint|firstbank|ubabank|wema|sterling|stanbic|fidelity/i.test(text);

    const activePayments = businessProfile?.paymentDetails?.filter((pay) => pay.active !== false) || [];
    const hasConfiguredAccount = activePayments.some(
        (pay) => pay.accountNumber && text.includes(pay.accountNumber)
    );

    return (has10Digits && hasBankTerms) || hasConfiguredAccount;
}

// ─────────────────────────────────────────────────────────────
// Background non-blocking conversation memory summarizer.
// Condenses older conversation turns into a brief 2-sentence summary
// so the AI agent retains long-term context while staying within tight token budgets.
// ─────────────────────────────────────────────────────────────
async function updateSessionSummary(sessionId, rawHistory) {
    try {
        if (!rawHistory || rawHistory.length < 8) return;

        const conversationText = rawHistory
            .map(m => `${m.senderType === "visitor" ? "Customer" : "AI Agent"}: ${m.text || "[image]"}`)
            .join("\n");

        const prompt = `Summarize the following customer chat history into a concise 2-sentence summary.
Include key facts such as: requested products, sizes, colors, delivery location, agreed prices, and current payment or order status.
Do NOT include conversational greetings. Be extremely brief.

Chat History:
${conversationText}`;

        const response = await callGroqAI({
            systemPrompt: "You are a concise conversation memory summarizer.",
            messages: [{ role: "user", content: prompt }],
        });

        if (response?.text) {
            const cleanSummary = response.text.trim().replace(/^Summary:\s*/i, "");
            await SessionModel.findOneAndUpdate(
                { sessionId },
                { $set: { "context.summary": cleanSummary } }
            );
            console.log(`🧠 Memory compressed for session ${sessionId}: "${cleanSummary.slice(0, 60)}..."`);
        }
    } catch (err) {
        console.warn("⚠️ Memory summarization failed (non-fatal):", err?.message || err);
    }
}

// ─────────────────────────────────────────────────────────────
// Load the right profile depending on whether the user is a
// seller or a service provider.
//
// Dispatches directly based on user.paxAI.businessType —
// no cross-type fallback. If no type is set, automation is off.
//
// Returns: { businessProfile, profileType, products, businessUrl, isTrained }
// ─────────────────────────────────────────────────────────────
async function loadProfileAndProducts(userId, user = null) {
    const activeType = user?.paxAI?.businessType;

    // If no type selected, automation is off — return null immediately
    if (!activeType) {
        return {
            businessProfile: null,
            profileType: null,
            products: [],
            businessUrl: null,
            isTrained: false,
        };
    }

    // Direct dispatch — no cross-type fallback
    if (activeType === "seller") {
        const sellerProfile = await SellerProfileModel.findOne({
            userId,
            isActive: true,
        }).lean();

        if (!sellerProfile) {
            return { businessProfile: null, profileType: "seller", products: [], businessUrl: null, isTrained: false };
        }

        const products = await SellerProductModel.find({
            sellerId: sellerProfile._id,
            isAvailable: true,
        }).lean();

        return {
            businessProfile: sellerProfile,
            profileType: "seller",
            products,
            businessUrl: sellerProfile.businessUrl || null,
            isTrained: true,
        };
    }

    if (activeType === "service") {
        const serviceProfile = await ServiceProfileModel.findOne({
            userId,
            whatsappEnabled: true,
            aiTrained: true,
        }).lean();

        return {
            businessProfile: serviceProfile || null,
            profileType: "service",
            products: [],
            businessUrl: serviceProfile?.businessUrl || null,
            isTrained: serviceProfile?.aiTrained === true,
        };
    }

    // Unknown type — fail safe
    return { businessProfile: null, profileType: null, products: [], businessUrl: null, isTrained: false };
}

// ─────────────────────────────────────────────────────────────
// Send images first, then text — order matters on WhatsApp
// Images appear above the text message in the chat thread
// ─────────────────────────────────────────────────────────────
async function sendReply({ phoneNumberId, to, imageUrls, cleanText }) {
    // When there are images, send the first one with the text as caption (if text exists).
    // Subsequent images (2nd, 3rd) are sent as standalone image messages.
    if (imageUrls.length > 0) {
        const firstUrl = imageUrls[0];
        console.log("🖼️ Sending image URL (full):", firstUrl);
        // Strip markdown from caption before sending — WhatsApp doesn't render it
        const cleanCaption = (cleanText || "")
            .replace(/\*\*(.*?)\*\*/g, "$1")   // **bold**
            .replace(/\*(.*?)\*/g, "$1")         // *italic*
            .replace(/__(.*?)__/g, "$1")         // __underline__
            .replace(/~~(.*?)~~/g, "$1")         // ~~strikethrough~~
            .replace(/`(.*?)`/g, "$1")           // `code`
            .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$2") // [text](url) → url
            .trim();

        try {
            const result = await sendWhatsAppImageReply({
                phoneNumberId,
                to,
                imageUrl: firstUrl,
                caption: cleanCaption,
            });
            console.log("🖼️  Image send result:", JSON.stringify(result));
            // Send remaining images — hard cap at 1 total (teaser pattern: 1 image only)
            // This is a code-level safety net; the prompt already instructs max 1 image
            for (const url of imageUrls.slice(1, 1)) {
                try {
                    await sendWhatsAppImageReply({ phoneNumberId, to, imageUrl: url });
                    console.log("🖼️  Image sent:", url.slice(0, 60) + "...");
                } catch (err) {
                    console.warn("⚠️  Failed to send additional image:", err.message);
                }
            }
            // Return the first image send result — it has the messageId
            return result;
        } catch (err) {
            console.warn("⚠️  Failed to send image:", err.message);
        }
    }

    // No images — send text only
    if (cleanText) {
        return sendWhatsAppAutomationReply({ phoneNumberId, to, text: cleanText });
    }

    return { success: true, messageId: null };
}

function extractDeliveryAddressFromText(text) {
    if (!text || typeof text !== "string") return null;
    const clean = text.trim();
    if (clean.length < 5) return null;

    // Check for explicit label prefix (e.g. Delivery Address: ..., Address: ..., Deliver to: ..., My address is ...)
    const labelMatch = clean.match(/(?:📍\s*Delivery\s*Location|Delivery\s*Address|Delivery\s*Location|Deliver\s*to|My\s*address\s*is|Address)[\s:]+([^\n]+)/i);
    if (labelMatch && labelMatch[1] && labelMatch[1].trim().length >= 5) {
        const addr = labelMatch[1].trim();
        if (!/^(hi|hello|hey|thanks|thank you|ok|okay|yes|no|none|n\/a)\b/i.test(addr)) {
            return addr;
        }
    }

    if (clean.length < 8) return null;

    // Guard against non-address conversational phrases
    if (/^(hi|hello|hey|thanks|thank you|ok|okay|yes|no|how much|is it available|do you have|i want this|i love this|black oxford|monk strap)\b/i.test(clean) &&
        !/(?:street|st\b|crescent|cres\b|road|rd\b|avenue|ave\b|estate|close|cls\b|way|bus\s*stop|junction|no\.?\s*\d+|\d+\s+[a-z]+)/i.test(clean)) {
        return null;
    }

    const hasAddressKeywords = /(?:street|st\b|crescent|cres\b|road|rd\b|avenue|ave\b|estate|close|cls\b|way|lane|drive|drv\b|bus\s*stop|junction|flat|house|plot|block|no\.?\s*\d+|\d+\s+[a-z]+)/i.test(clean);
    const hasMajorCities = /(?:lagos|ibadan|oyo|abuja|kano|port\s*harcourt|enugu|benin|asaba|abeokuta|ilorin|warri|kaduna|calabar|ikeja|ikorodu|lekki|ajah|surulere|yaba|victoria\s*island|vi\b|festac|ojota|gbagada|agege|mushin|oshodi|eket|owerri|umuahia|akure|ado\s*ekiti|osogbo)/i.test(clean);

    if (hasAddressKeywords || (hasMajorCities && clean.split(/\s+/).length >= 2)) {
        const scrubbed = clean.replace(/\[SYSTEM.*\]/gi, "").trim();
        return scrubbed || clean;
    }

    return null;
}

// ─────────────────────────────────────────────────────────────
// Main trigger
// ─────────────────────────────────────────────────────────────
export const triggerAIResponse = async ({
    session,
    user,
    inboundText,
    imageSearchContext = false, // true when called from the image search branch
}) => {
    try {
        // ── Blocking Plan Lifecycle Gateway ────────────────────────
        if (user?._id) {
            try {
                await processPlanExpirationOrRenewal(user._id);
                await runExpiryCheckForUser(user._id);
                const freshUser = await UserModel.findById(user._id).lean();
                if (freshUser) {
                    user = freshUser;
                }
            } catch (planErr) {
                console.error("[triggerAIResponse] Plan gateway check error:", planErr.message);
            }
        }

        // ── Guard: handed off to human ────────────────────────────
        if (session.handoff.isHandedOff) {
            console.log("Session handed off — skipping AI for:", session.sessionId);
            return;
        }

        // ── Atomic lock: prevent double-processing ────────────────
        const lockedSession = await SessionModel.findOneAndUpdate(
            { _id: session._id, isProcessingAI: false },
            { isProcessingAI: true },
            { new: true }
        );

        if (!lockedSession) {
            console.log("AI already processing (atomic lock) — skipping...");
            return;
        }

        // ── Clear stale payment state if customer initiates a new storefront order ──
        if (inboundText && /NEW ORDER FROM STOREFRONT/i.test(inboundText)) {
            console.log("🛒 New storefront order detected — resetting stale session payment state for:", session.sessionId);
            const storefrontAddress = extractDeliveryAddressFromText(inboundText);
            const unsetFields = {
                "payment.pendingAmount": 1,
                "payment.pendingItems": 1,
                "payment.stagedOrder": 1,
            };
            const setFields = {
                "payment.expectingPayment": false,
                "payment.paymentProofReceived": false,
                "payment.deflectionCount": 0,
            };
            if (storefrontAddress) {
                setFields["payment.deliveryLocation"] = storefrontAddress;
            } else {
                unsetFields["payment.deliveryLocation"] = 1;
            }

            await SessionModel.findByIdAndUpdate(session._id, {
                $unset: unsetFields,
                $set: setFields,
            });

            if (session.payment) {
                delete session.payment.pendingAmount;
                delete session.payment.pendingItems;
                delete session.payment.stagedOrder;
                if (storefrontAddress) {
                    session.payment.deliveryLocation = storefrontAddress;
                } else {
                    delete session.payment.deliveryLocation;
                }
                session.payment.expectingPayment = false;
                session.payment.paymentProofReceived = false;
                session.payment.deflectionCount = 0;
            }
        }

        // 📍 Early Auto-extract & persist delivery address from customer message BEFORE building prompt
        const earlyAddress = extractDeliveryAddressFromText(inboundText);
        if (earlyAddress) {
            console.log("📍 Early extracted customer delivery address:", earlyAddress);
            if (!session.payment) session.payment = {};
            session.payment.deliveryLocation = earlyAddress;
            await SessionModel.findByIdAndUpdate(session._id, {
                $set: { "payment.deliveryLocation": earlyAddress }
            }).catch(err => console.warn("Failed early address save:", err?.message));
        }

        // ── Plan-based conversation limits ───────────────────────
        const plan = user.paxAI?.plan || "free";
        const LIMIT = plan === "free" ? 100 : 5000;
        const WARNING_THRESHOLD = LIMIT - 5;
        const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

        // ── Auto-restore session after 24h ────────────────────────
        if (session.limitReachedAt) {
            const timeSinceLimitReached = Date.now() - new Date(session.limitReachedAt).getTime();
            if (timeSinceLimitReached >= TWENTY_FOUR_HOURS) {
                await SessionModel.findByIdAndUpdate(session._id, {
                    limitWarningSent: false,
                    limitReachedSent: false,
                    limitReachedAt: null,
                    "context.inboundCount": 0,
                    "context.outboundCount": 0,
                    "context.messageCount": 0,
                });
                session.context.inboundCount = 0;
                session.limitReachedSent = false;
                session.limitWarningSent = false;
                session.limitReachedAt = null;
                console.log("♻️ Session auto-restored for:", session.sessionId);
            }
        }

        // ── Warning at threshold ──────────────────────────────────
        if (session.context.inboundCount === WARNING_THRESHOLD && !session.limitWarningSent) {
            await sendWhatsAppAutomationReply({
                phoneNumberId: user.whatsapp.phoneNumberId,
                to: session.visitorPhone,
                text: "⚠️ You're about to reach the conversation limit. Send your final message 😊",
            });
            await SessionModel.findByIdAndUpdate(session._id, { limitWarningSent: true });
            return;
        }

        // ── Limit reached ─────────────────────────────────────────
        if (session?.context?.inboundCount >= LIMIT) {
            if (!session.limitReachedSent) {
                await sendWhatsAppAutomationReply({
                    phoneNumberId: user?.whatsapp?.phoneNumberId,
                    to: session?.visitorPhone,
                    text: "🙏 This session has reached its limit. Please try again in 24 hours — I'll be here to help 😊",
                });
                await SessionModel.findByIdAndUpdate(session._id, {
                    limitReachedSent: true,
                    limitReachedAt: new Date(),
                });
            }
            console.log("🚫 Limit reached — blocking AI for:", session.sessionId);
            return;
        }

        // ── Load profile (seller or general) + message history ────
        // These are independent — run in parallel
        const [profileData, rawHistory] = await Promise.all([
            loadProfileAndProducts(user._id, user),
            AIMessageModel.find({ sessionId: session.sessionId })
                .sort({ createdAt: -1 })
                .limit(20)
                .lean(),
        ]);

        const { businessProfile, profileType, products, businessUrl, isTrained } = profileData;

        // ── Fetch real customer order history for AI context (seller only) ──
        // This gives the agent ground-truth data so it NEVER guesses order status.
        // Scoped to this seller + this customer's phone. Non-blocking on failure.
        // Phone numbers can be stored in multiple formats (+234..., 0..., 234...) so
        // we build a regex that matches all variants to ensure orders are always found.
        let customerOrders = [];
        if (profileType === "seller" && businessProfile?._id && session?.visitorPhone) {
            try {
                const rawPhone = session.visitorPhone;
                // Build all common Nigerian phone variants from a single number
                const digits = rawPhone.replace(/\D/g, "");
                const local  = digits.startsWith("234") ? "0" + digits.slice(3)
                             : digits.startsWith("0")   ? digits
                             : "0" + digits;
                const intl   = digits.startsWith("234") ? "+" + digits
                             : digits.startsWith("0")   ? "+234" + digits.slice(1)
                             : "+234" + digits;
                const intlNoPlus = intl.replace("+", "");
                const phoneVariants = [...new Set([rawPhone, local, intl, intlNoPlus, digits])];

                customerOrders = await SellerOrderModel.find({
                    sellerId: businessProfile._id,
                    $or: [
                        // Match by whatsappPhone (Meta inbound identity — set after first WA message)
                        { whatsappPhone: { $in: phoneVariants } },
                        // Match by customerPhone (delivery form phone — legacy or same-phone customers)
                        { customerPhone: { $in: phoneVariants } },
                    ],
                })
                    .sort({ createdAt: -1 })
                    .limit(10) // fetch more to allow dedup
                    .lean();

                // Deduplicate by _id — $or can match the same order twice if both fields match the phone
                const seen = new Set();
                customerOrders = customerOrders.filter(o => {
                    const id = o._id.toString();
                    if (seen.has(id)) return false;
                    seen.add(id);
                    return true;
                }).slice(0, 5); // cap at 5 for AI context
            } catch (orderErr) {
                console.warn("⚠️ Order context fetch failed (non-fatal):", orderErr?.message);
            }
        }

        // ── Hard stop: no profile or not trained ──────────────────
        if (!businessProfile) {
            console.log(`No business profile found for user ${user._id} — skipping AI`);
            return;
        }

        if (!isTrained) {
            console.log(`AI skipped for user ${user._id} — profile not trained yet`);
            return;
        }

        if (user.paxAI?.aiAgentEnabled === false || user.paxAI?.enabled === false) {
            console.log(`AI skipped for user ${user._id} — AI Agent toggle disabled`);
            return;
        }

        // ── Build system prompt (type-aware) ──────────────────────
        // For seller profiles: generate a session-scoped storefront URL
        // so the AI can send customers a browse link during the conversation.
        // This runs in parallel with nothing (fast, non-blocking for service type).
        let storefrontUrl = null;
        if (profileType === "seller" && businessProfile.slug) {
            // ── Intent-based storefront URL ──────────────────────────────
            // Scan both the current inbound message AND recent conversation history
            // so the URL stays filtered even when the customer is replying to a
            // follow-up question (e.g. "size 36" after already saying "timberland").
            let searchQuery = null;

            if (products && products.length > 0) {
                // Build a combined text from: current message + last 6 messages (customer + AI)
                // This captures product intent even when the current message is just "size 36"
                const historyText = (rawHistory || [])
                    .slice(-6)
                    .map(m => m.text || "")
                    .join(" ");
                const fullContextText = `${inboundText || ""} ${historyText}`;

                const normContext = fullContextText
                    .toLowerCase()
                    .replace(/[''`´]/g, "'")
                    .replace(/[^a-z0-9'\s]/g, " ")
                    .replace(/\s+/g, " ")
                    .trim();

                // 1. Try to match a product category first — shorter, cleaner, broader results
                const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
                for (const cat of categories) {
                    const normCat = cat.toLowerCase().trim();
                    if (normCat.length >= 3 && normContext.includes(normCat)) {
                        searchQuery = cat;
                        break;
                    }
                }

                // 2. Fall back to specific product name match from conversation history
                if (!searchQuery) {
                    const sortedByLength = [...products].sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));
                    for (const prod of sortedByLength) {
                        if (!prod.name) continue;
                        const normName = prod.name
                            .toLowerCase()
                            .replace(/[''`´]/g, "'")
                            .replace(/[^a-z0-9'\s]/g, " ")
                            .replace(/\s+/g, " ")
                            .trim();
                        if (normName.length >= 4 && normContext.includes(normName)) {
                            // Strip parenthetical suffixes like "(Grade A)" for a clean URL
                            searchQuery = prod.name.replace(/\s*\(.*?\)\s*/g, "").trim();
                            break;
                        }
                    }
                }

                if (searchQuery) {
                    console.log(`🔍 Intent detected — storefront URL pre-filtered: "${searchQuery}"`);
                } else {
                    console.log(`🔍 No product intent detected — using plain storefront URL`);
                }
            }

            storefrontUrl = await buildStorefrontUrl({
                sellerProfile: businessProfile,
                customerPhone: session.visitorPhone,
                searchQuery: searchQuery || undefined,
            }).catch(err => {
                console.warn("⚠️ Storefront URL generation failed (non-fatal):", err.message);
                return null;
            });
        }

        const systemPrompt = await buildSystemPrompt(
            businessProfile,
            businessUrl,
            profileType,      // "seller" | "general"
            products,         // [] for general profiles
            storefrontUrl,    // null for service profiles or sellers without a slug
            session,          // session context for payment tracking
            customerOrders    // real order history — never guess order status
        );

        if (!systemPrompt) {
            console.error("Failed to build system prompt for user:", user._id);
            return;
        }

        // ── Background memory summarization trigger ────────────────
        if (rawHistory.length >= 8 && (session.context?.inboundCount % 4 === 0)) {
            updateSessionSummary(session.sessionId, rawHistory).catch(() => { });
        }

        // ── Build conversation history ────────────────────────────
        const historyMessages = rawHistory.reverse().map((m) => ({
            role: m.senderType === "visitor" ? "user" : "assistant",
            // For image context messages stored as placeholders, use a neutral label
            content: m.text || "[image]",
        }));

        // Cap raw messages to 20 (10 visitor messages + 10 assistant replies)
        const trimmedMessages = historyMessages.slice(-20);

        // Inject compressed memory summary if available
        const memorySummary = session.context?.summary;
        const memorySummaryBlock = memorySummary
            ? [
                { role: "user", content: `[PAST CONVERSATION SUMMARY: ${memorySummary}]` },
                { role: "assistant", content: "Understood. I have noted this conversation summary and will keep these details in mind." }
            ]
            : [];

        // Clean up excessively long session tokens in user URL parameters to save tokens
        let cleanedInboundText = (inboundText || "").replace(/(\?|&)session=[A-Za-z0-9._\-\+]+=*/g, "$1session=[token]");

        const isStorefrontOrder = /(?:NEW ORDER FROM STOREFRONT|Hi!\s*I'm\s*interested\s*in\s*ordering\s*the\s*following\s*items\s*from)/i.test(inboundText || "");
        if (isStorefrontOrder) {
            const storefrontDirective = `[SYSTEM-DIRECTIVE: STOREFRONT CART ORDER DETECTED. The customer selected these items directly from your live online storefront. ALL items in this message are 100% AVAILABLE and IN STOCK. Accept and confirm ALL items immediately, DO NOT state or claim that any item is out of stock or unavailable, do NOT alter item prices, and proceed directly to order summary and payment details.]\n\n`;
            cleanedInboundText = `${storefrontDirective}${cleanedInboundText}`;
        }

        const messages = [
            ...memorySummaryBlock,
            ...trimmedMessages,
            { role: "user", content: cleanedInboundText },
        ];

        // ── Call AI providers with fallback chain (Gemini Primary) ──────
        const callAI = async () => {
            try {
                const result = await callGeminiAI({ systemPrompt, messages });
                if (result) { console.log("✅ Gemini responded"); return result; }
            } catch (err) {
                console.warn("⚠️ Gemini error — falling back to Groq:", err?.message || err);
            }

            try {
                const result = await callGroqAI({ systemPrompt, messages });
                if (result) { console.log("✅ Groq responded"); return result; }
            } catch (err) {
                console.warn("⚠️ Groq error — falling back to Mistral:", err?.message || err);
            }

            try {
                const result = await callMistralAI({ systemPrompt, messages });
                if (result) { console.log("✅ Mistral responded"); return result; }
            } catch (err) {
                console.warn("⚠️ Mistral error:", err?.message || err);
            }

            return null;
        };

        const aiResponse = await Promise.race([
            callAI(),
            new Promise((_, reject) =>
                setTimeout(() => reject(new Error("AI timeout")), 25000)
            ),
        ]);

        // ── Guard: null AI response ───────────────────────────────
        if (!aiResponse) {
            console.log("AI returned null — skipping reply for:", session.sessionId);
            await AIMessageModel.findOneAndUpdate(
                { sessionId: session.sessionId, direction: "inbound", status: "received" },
                { status: "failed" }
            );
            return;
        }

        const fallback = "Sorry, I'm having trouble right now. Please try again later.";
        const rawAiText = aiResponse?.text || fallback;

        // ── Parse image tags out of raw AI reply ──────────────────
        let { imageUrls, cleanText } = extractImageTags(rawAiText);

        // Strip markdown — WhatsApp renders it as literal characters
        cleanText = (cleanText || "")
            .replace(/\*\*(.*?)\*\*/g, "$1")
            .replace(/__(.*?)__/g, "$1")
            .replace(/~~(.*?)~~/g, "$1")
            .replace(/`(.*?)`/g, "$1")
            // Convert Markdown links [text](url) → just the URL
            // WhatsApp auto-previews plain URLs; the [text] label is noise
            .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$2")
            // Remove any remaining orphaned [text] fragments after link extraction
            .replace(/\[([^\]]+)\]\s*$/gm, "$1")
            .trim();

        // ── Validation Safeguard: Ensure image URL belongs to active seller catalogue ──
        if (imageUrls.length > 0 && products && products.length > 0) {
            const validCatalogueImageUrls = new Set(
                products
                    .flatMap(p => p.images || [])
                    .map(img => img?.url)
                    .filter(Boolean)
            );

            const filteredImageUrls = imageUrls.filter(url => validCatalogueImageUrls.has(url));
            if (filteredImageUrls.length < imageUrls.length) {
                console.warn(`⚠️ Filtered out ${imageUrls.length - filteredImageUrls.length} image URL(s) not belonging to the seller's active product catalogue.`);
                imageUrls = filteredImageUrls;
            }
        }

        if (imageUrls.length > 0) {
            console.log(`🖼️  AI included ${imageUrls.length} valid catalogue image(s) — sending before text`);
        }

        // ── Send: images first, then text ─────────────────────────
        const response = await sendReply({
            phoneNumberId: user?.whatsapp?.phoneNumberId,
            to: session?.visitorPhone,
            imageUrls,
            cleanText,
        });

        if (!response?.success) {
            console.warn("⚠️ WhatsApp send failed — possible delivery issue");
        }

        if (response?.error?.code === 190) {
            console.error("🔐 Token expired — reconnect WhatsApp required");
        }

        const status = response?.success ? "sent" : "failed";

        // ── Save outbound message ─────────────────────────────────
        // Store the clean text (no tags) — what the customer actually received
        // ── Save outbound message ─────────────────────────────────
        // Store the clean text (no tags) — what the customer actually received.
        // If multiple images were sent, create a database entry for each image so the seller inbox stays 100% in sync.
        if (imageUrls.length > 0) {
            for (let idx = 0; idx < imageUrls.length; idx++) {
                const imgUrl = imageUrls[idx];
                await AIMessageModel.create({
                    messageId: idx === 0 && response?.messageId ? response.messageId : `ai_${Date.now()}_${idx}`,
                    userId: user._id,
                    sessionId: session.sessionId,
                    platform: "whatsapp",
                    phoneNumberId: user.whatsapp.phoneNumberId,
                    from: user.whatsapp.displayPhone,
                    to: session.visitorPhone,
                    text: (idx === 0 ? (cleanText || rawAiText) : "") || "[image]",
                    aiMeta: {
                        model: aiResponse?.model,
                        tokensUsed: aiResponse?.tokensUsed,
                        imagesSent: imageUrls.length,
                        imageUrls,
                        wasImageSearch: imageSearchContext,
                    },
                    mediaType: "image",
                    mediaUrl: imgUrl,
                    direction: "outbound",
                    senderType: "ai",
                    status,
                    automation: { isAutoReply: true },
                });
            }
        } else {
            await AIMessageModel.create({
                messageId: response?.messageId || `ai_${Date.now()}`,
                userId: user._id,
                sessionId: session.sessionId,
                platform: "whatsapp",
                phoneNumberId: user.whatsapp.phoneNumberId,
                from: user.whatsapp.displayPhone,
                to: session.visitorPhone,
                text: cleanText || rawAiText,
                aiMeta: {
                    model: aiResponse?.model,
                    tokensUsed: aiResponse?.tokensUsed,
                    imagesSent: 0,
                    wasImageSearch: imageSearchContext,
                },
                direction: "outbound",
                senderType: "ai",
                status,
                automation: { isAutoReply: true },
            });
        }

        // ── Parallelise all post-send DB writes ───────────────────
        const contactUpdate = UserModel.updateOne(
            { _id: user._id, "whatsapp.contacts.list.phone": session?.visitorPhone },
            {
                $inc: {
                    "whatsapp.contacts.list.$.messageCount": 1,
                    "whatsapp.contacts.list.$.outboundCount": 1,
                    // messagesUsedThisMonth is now incremented inside sendWhatsAppAutomationReply
                    // so we only update planAnalytics cost here (not the message counter)
                    "planAnalytics.metaCost": status === "sent" ? 5 : 0
                },
                $set: { "whatsapp.contacts.list.$.lastMessageAt": new Date() },
            }
        );

        const isPaymentShared = containsPaymentDetails(cleanText || rawAiText, businessProfile);
        const isCorrectionMsg = /(?:single|one|1)\s*(?:product|pair|item|piece)|not\s*double|only\s*one|just\s*one|want\s*1\b|wrong\s*quantity|make\s*it\s*1/i.test(inboundText || "");
        const isExpectingPayment = session.payment?.expectingPayment === true && session.payment?.paymentProofReceived !== true;

        let paymentSetData = {};

        // 📍 Auto-extract & persist delivery address if present in customer message
        const extractedAddress = extractDeliveryAddressFromText(inboundText);
        if (extractedAddress) {
            console.log("📍 Extracted and persisted customer delivery address:", extractedAddress);
            paymentSetData["payment.deliveryLocation"] = extractedAddress;
            if (session.payment) {
                session.payment.deliveryLocation = extractedAddress;
            }
        }

        if (isPaymentShared || (isExpectingPayment && isCorrectionMsg)) {
            console.log(`💳 ${isPaymentShared ? "AI shared payment details" : "Customer order correction detected"} — updating expectingPayment & stagedOrder snapshot for session:`, session.sessionId);

            // Extract structured payment & quote data from AI response text to store state
            const outText = cleanText || rawAiText;
            const normText = (str) => (str || "").toLowerCase().replace(/[’‘`´]/g, "'").replace(/[—–]/g, "-").replace(/\s+/g, " ").trim();

            const parsedGrandTotalMatch = outText.match(/(?:grand\s+total|total\s+will\s+be|total\s+amount|making\s+your\s+total|your\s+total\s+is|total)[\s:]*(?:₦|N|NGN)?\s*([\d,]+)/i);
            const parsedGrandTotal = parsedGrandTotalMatch ? parseInt(parsedGrandTotalMatch[1].replace(/,/g, ""), 10) : null;

            // Extract delivery fee if mentioned
            const deliveryFeeMatch = outText.match(/(?:delivery\s+fee|shipping\s+fee|delivery)[\s:]*(?:₦|N|NGN)?\s*([\d,]+)/i);
            const extractedDeliveryFee = deliveryFeeMatch ? parseInt(deliveryFeeMatch[1].replace(/,/g, ""), 10) : 0;

            // 1. First Priority: Parse structured bullet points directly from outText using parseMultiProductOrderFromText
            const parsedOrderFromOutText = parseMultiProductOrderFromText(outText);
            let pendingItems = [];

            if (parsedOrderFromOutText.items && parsedOrderFromOutText.items.length > 0) {
                pendingItems = parsedOrderFromOutText.items.map(item => {
                    const normItemName = normText(item.name);
                    const matchedProd = (products || []).find(p => p.name && (normItemName.includes(normText(p.name)) || normText(p.name).includes(normItemName)));
                    return {
                        productId: matchedProd?._id || null,
                        name: item.name,
                        price: item.price > 0 ? item.price : (matchedProd?.discountPrice || matchedProd?.price || 0),
                        quantity: item.quantity || 1,
                        imageUrl: matchedProd?.images?.[0]?.url || "",
                    };
                });
            }

            // 2. Fallback: Match products from catalogue mentioned in outText or recent user messages
            if (pendingItems.length === 0) {
                const normalizedOutText = normText(outText);
                let mentionedProducts = (products || []).filter(p => p.name && normalizedOutText.includes(normText(p.name)));
                if (mentionedProducts.length === 0 && rawHistory?.length > 0) {
                    const userMsgsText = normText(
                        rawHistory
                            .filter(m => m.senderType === "visitor" || m.direction === "inbound")
                            .slice(-4)
                            .map(m => m.text || "")
                            .join(" ")
                    );
                    mentionedProducts = (products || []).filter(p => p.name && userMsgsText.includes(normText(p.name)));
                }

                const parseQuantityFromText = (productName, text) => {
                    if (isCorrectionMsg) return 1;
                    if (!productName || !text) return 1;
                    const escaped = productName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const matchX = text.match(new RegExp(`(\\d+)\\s*x\\s*${escaped}`, 'i'));
                    if (matchX && matchX[1]) return parseInt(matchX[1], 10) || 1;
                    return 1;
                };

                pendingItems = mentionedProducts.map(p => {
                    const qty = parseQuantityFromText(p.name, outText);
                    return {
                        productId: p._id,
                        name: p.name,
                        price: p.discountPrice || p.price,
                        quantity: qty,
                        imageUrl: p.images?.[0]?.url || "",
                    };
                });
            }

            const itemsSubtotal = pendingItems.reduce((sum, i) => sum + ((i.price || 0) * (i.quantity || 1)), 0);

            // Determine delivery fee & grand total
            let finalDeliveryFee = extractedDeliveryFee;
            let stagedTotalPrice = 0;

            if (parsedGrandTotal && parsedGrandTotal > 0) {
                stagedTotalPrice = parsedGrandTotal;
                if (finalDeliveryFee === 0 && itemsSubtotal > 0 && stagedTotalPrice > itemsSubtotal) {
                    const diff = stagedTotalPrice - itemsSubtotal;
                    if (diff <= itemsSubtotal * 1.5 || itemsSubtotal < 5000) {
                        finalDeliveryFee = diff;
                    }
                }
            } else if (itemsSubtotal > 0) {
                stagedTotalPrice = itemsSubtotal + finalDeliveryFee;
            }

            const stagedOrder = pendingItems.length > 0 ? {
                items: pendingItems,
                subtotal: itemsSubtotal,
                deliveryFee: finalDeliveryFee,
                totalPrice: stagedTotalPrice,
                stagedAt: new Date(),
            } : null;

            // 🛡️ Protect the existing stagedOrder if it already has MORE items than what the
            // AI mentioned in this follow-up message (e.g. AI asked about sock size and only
            // listed 2 of 4 items in its reply — we must not overwrite the full 4-item snapshot).
            const existingStagedOrder = session.payment?.stagedOrder;
            const existingItemCount = existingStagedOrder?.items?.length || 0;
            const newItemCount = stagedOrder?.items?.length || 0;
            const shouldPreserveExisting = existingItemCount > newItemCount && existingItemCount > 0;

            if (shouldPreserveExisting) {
                console.log(`🔒 Preserving existing stagedOrder (${existingItemCount} items) over new partial snapshot (${newItemCount} items) — AI follow-up reply covered fewer items.`);
            }

            const effectiveStagedOrder = shouldPreserveExisting ? existingStagedOrder : stagedOrder;
            // Also preserve total if the existing staged total is higher and the new parse is partial
            const effectiveTotal = (shouldPreserveExisting && existingStagedOrder?.totalPrice > stagedTotalPrice)
                ? existingStagedOrder.totalPrice
                : stagedTotalPrice;
            const effectivePendingItems = shouldPreserveExisting
                ? existingStagedOrder.items
                : pendingItems;

            paymentSetData = {
                "payment.expectingPayment": true,
                "payment.paymentProofReceived": false,
                "payment.paymentDetailsSharedAt": new Date(),
                "payment.deflectionCount": 0,
                ...(effectiveStagedOrder && { "payment.stagedOrder": effectiveStagedOrder }),
                ...(effectiveTotal > 0 && { "payment.pendingAmount": effectiveTotal }),
                ...(effectivePendingItems.length > 0 && { "payment.pendingItems": effectivePendingItems }),
            };

            if (session.payment) {
                session.payment.expectingPayment = true;
                session.payment.paymentProofReceived = false;
                session.payment.paymentDetailsSharedAt = new Date();
                session.payment.deflectionCount = 0;
                if (effectiveStagedOrder) session.payment.stagedOrder = effectiveStagedOrder;
                if (effectiveTotal > 0) session.payment.pendingAmount = effectiveTotal;
                if (effectivePendingItems.length > 0) session.payment.pendingItems = effectivePendingItems;
            }
        }

        const sessionUpdateData = {
            $set: {
                lastMessageAt: new Date(),
                isProcessingAI: false,
                expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
                ...paymentSetData,
            },
            $inc: {
                "context.messageCount": 1,
                "context.outboundCount": 1,
                "context.totalTokens": aiResponse?.tokensUsed || 0,
            },
        };

        const sessionUpdate = SessionModel.findByIdAndUpdate(session._id, sessionUpdateData);

        const [updateResult] = await Promise.all([contactUpdate, sessionUpdate]);

        // Fallback: add contact if it didn't exist yet
        if (updateResult.matchedCount === 0) {
            const policy = user.whatsapp?.contacts?.unknownContactPolicy || "allow";
            await UserModel.updateOne(
                { _id: user._id },
                {
                    $push: {
                        "whatsapp.contacts.list": {
                            phone: session?.visitorPhone,
                            status: policy === "ask" ? "pending" : "whitelist",
                            messageCount: 1,
                            outboundCount: 1,
                            inboundCount: 0,
                            lastMessageAt: new Date(),
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        },
                    },
                }
            );
        }

        console.log("✅ AI response sent and session updated");
    } catch (error) {
        console.error("Error in triggerAIResponse:", error);
    } finally {
        await SessionModel.findByIdAndUpdate(session._id, { isProcessingAI: false });
    }
};