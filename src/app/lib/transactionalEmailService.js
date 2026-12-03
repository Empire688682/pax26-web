/**
 * transactionalEmailService.js
 *
 * Shared transactional email functions for Pax26 platform events:
 *  - sendWalletTopUpReceipt      → after wallet is funded
 *  - sendPlanActivationReceipt   → after a plan is subscribed
 *  - sendPlanExpiryReminder      → 2 days and 1 day before plan expires
 *
 * Email provider: SendPulse SMTP (same as salesAlertService.js)
 */

import UserModel from "@/app/ults/models/UserModel";
import sendpulse from "@/app/lib/sendpulse";

const FROM_EMAIL  = { name: "Pax26", email: "info@pax26.com" };
const BILLING_URL = "https://www.pax26.com/dashboard/billing";
const FUND_URL    = "https://www.pax26.com/fund-wallet";
const DASHBOARD   = "https://www.pax26.com/dashboard";
const YEAR        = () => new Date().getFullYear();
const NG_TIME     = () => new Date().toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });

/* ── Shared HTML shell ───────────────────────────────────────── */
function shell({ headerGradient, headerIcon, headerTitle, headerSub, body, footerNote }) {
  return `
<!DOCTYPE html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#f5f5f3;font-family:system-ui,-apple-system,Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f3;padding:32px 16px;">
  <tr><td align="center">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
      <!-- Header -->
      <tr><td style="background:${headerGradient};padding:28px 32px;text-align:center;">
        <div style="display:inline-flex;align-items:center;gap:10px;background:rgba(255,255,255,0.15);border-radius:12px;padding:8px 16px;">
          <span style="font-size:20px;">${headerIcon}</span>
          <span style="color:#fff;font-weight:800;font-size:18px;letter-spacing:-0.02em;">Pax26</span>
        </div>
        <h1 style="color:#fff;margin:16px 0 4px;font-size:22px;font-weight:900;letter-spacing:-0.03em;">${headerTitle}</h1>
        <p style="color:rgba(255,255,255,0.85);margin:0;font-size:14px;">${headerSub}</p>
      </td></tr>
      <!-- Body -->
      <tr><td style="padding:28px 32px;">${body}</td></tr>
      <!-- Footer -->
      <tr><td style="background:#f8f8f6;padding:16px 32px;text-align:center;border-top:1px solid #e8e8e6;">
        <p style="color:#bbb;font-size:11px;margin:0;">${footerNote}</p>
        <p style="color:#bbb;font-size:11px;margin:4px 0 0;">© ${YEAR()} Pax26 Technologies · AI-powered WhatsApp Commerce</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`.trim();
}

function infoRow(label, value) {
  return `<tr>
    <td style="padding:6px 0;font-size:12px;color:#888;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;width:38%;">${label}</td>
    <td style="padding:6px 0;font-size:14px;color:#111;font-weight:600;">${value}</td>
  </tr>`;
}

function ctaButton(href, text, bg = "#6366f1") {
  return `<a href="${href}" style="display:block;text-align:center;background:${bg};color:#fff;padding:13px 20px;border-radius:12px;font-size:13px;font-weight:700;text-decoration:none;margin-bottom:12px;">${text}</a>`;
}

/* ═══════════════════════════════════════════════════════════════
   1. WALLET TOP-UP RECEIPT
   ═══════════════════════════════════════════════════════════════ */
function buildWalletReceiptHtml({ userName, amount, balanceAfter, reference }) {
  const body = `
    <p style="color:#555;font-size:14px;margin:0 0 20px;line-height:1.6;">
      Hi <strong>${userName || "there"}</strong>, your Pax26 wallet has been successfully funded.
    </p>
    <div style="background:#f8f8f6;border-radius:14px;padding:18px 20px;margin-bottom:24px;border:1px solid #e8e8e6;">
      <table width="100%" cellpadding="0" cellspacing="0">
        ${infoRow("Amount Funded", `₦${Number(amount).toLocaleString()}`)}
        ${balanceAfter !== undefined ? infoRow("New Balance", `₦${Number(balanceAfter).toLocaleString()}`) : ""}
        ${reference ? infoRow("Reference", reference) : ""}
        ${infoRow("Time", NG_TIME())}
        ${infoRow("Status", `<span style="background:#dcfce7;color:#166534;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:700;">Success ✓</span>`)}
      </table>
    </div>
    ${ctaButton(BILLING_URL, "Activate / Renew Your Plan →", "#059669")}
    ${ctaButton(DASHBOARD, "Go to Dashboard", "#111")}
    <p style="color:#aaa;font-size:12px;margin:16px 0 0;text-align:center;line-height:1.6;">
      You can use your wallet balance to subscribe or renew any Pax26 plan.<br/>
      Questions? <a href="mailto:info@pax26.com" style="color:#6366f1;">info@pax26.com</a>
    </p>`;

  return shell({
    headerGradient: "linear-gradient(135deg, #059669, #10b981)",
    headerIcon: "💰",
    headerTitle: "Wallet Funded Successfully!",
    headerSub: "Your Pax26 wallet balance has been updated",
    body,
    footerNote: "This receipt was generated automatically after your wallet top-up.",
  });
}

/**
 * sendWalletTopUpReceipt
 * @param {string|ObjectId} userId
 * @param {{ amount: number, balanceAfter?: number, reference?: string }} opts
 */
export async function sendWalletTopUpReceipt(userId, { amount, balanceAfter, reference } = {}) {
  try {
    const user = await UserModel.findById(userId).select("email name").lean();
    if (!user?.email) return;

    const html    = buildWalletReceiptHtml({ userName: user.name, amount, balanceAfter, reference });
    const subject = `💰 Wallet Funded — ₦${Number(amount).toLocaleString()} credited to your Pax26 account`;

    await new Promise((resolve) => {
      sendpulse.smtpSendMail((result) => {
        console.log(`[walletReceipt] 📧 Sent to ${user.email} | result:`, result?.result);
        resolve();
      }, { subject, from: FROM_EMAIL, to: [{ email: user.email }], html });
    });
  } catch (err) {
    console.warn("[walletReceipt] Non-fatal email error:", err.message);
  }
}

/* ═══════════════════════════════════════════════════════════════
   2. PLAN ACTIVATION & AUTO-RENEWAL RECEIPT
   ═══════════════════════════════════════════════════════════════ */
function buildPlanReceiptHtml({ userName, plan, price, expiresAt, isAutoRenew = false }) {
  const planLabel = plan.charAt(0).toUpperCase() + plan.slice(1);
  const expiry    = expiresAt ? new Date(expiresAt).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "long" }) : "30 days from now";

  const greetingMessage = isAutoRenew
    ? `Hi <strong>${userName || "there"}</strong>, your <strong>${planLabel} Plan</strong> has been automatically renewed for another 30 days using your wallet balance. ₦${Number(price || 0).toLocaleString()} was charged from your wallet. 🎉`
    : `Hi <strong>${userName || "there"}</strong>, your <strong>${planLabel} Plan</strong> has been activated successfully. 🎉 Your AI sales agent and all plan features are now live.`;

  const body = `
    <p style="color:#555;font-size:14px;margin:0 0 20px;line-height:1.6;">
      ${greetingMessage}
    </p>
    <div style="background:#f8f8f6;border-radius:14px;padding:18px 20px;margin-bottom:24px;border:1px solid #e8e8e6;">
      <table width="100%" cellpadding="0" cellspacing="0">
        ${infoRow("Plan", `<strong>${planLabel} Plan</strong>`)}
        ${price ? infoRow("Amount Paid", `₦${Number(price).toLocaleString()}`) : ""}
        ${infoRow("Type", isAutoRenew ? `<span style="color:#059669;font-weight:700;">Automatic Renewal</span>` : "New Activation")}
        ${infoRow("Billing Cycle", "Monthly (30 days)")}
        ${infoRow("Expires On", expiry)}
        ${infoRow("Processed At", NG_TIME())}
        ${infoRow("Status", `<span style="background:#dcfce7;color:#166534;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:700;">Active ✓</span>`)}
      </table>
    </div>
    ${ctaButton(DASHBOARD, "Go to Dashboard →", isAutoRenew ? "#10b981" : "#6366f1")}
    <p style="color:#aaa;font-size:12px;margin:16px 0 0;text-align:center;line-height:1.6;">
      Your plan renews every 30 days. Maintain sufficient wallet balance for automatic renewal.<br/>
      Questions? <a href="mailto:info@pax26.com" style="color:#6366f1;">info@pax26.com</a>
    </p>`;

  return shell({
    headerGradient: isAutoRenew
      ? "linear-gradient(135deg, #10b981, #059669)"
      : "linear-gradient(135deg, #6366f1, #8b5cf6)",
    headerIcon: isAutoRenew ? "🔄" : "🚀",
    headerTitle: isAutoRenew ? `${planLabel} Plan Auto-Renewed!` : `${planLabel} Plan Activated!`,
    headerSub: isAutoRenew
      ? "Your plan was renewed automatically using your wallet balance"
      : "Your Pax26 AI Commerce plan is now live",
    body,
    footerNote: isAutoRenew
      ? "This receipt was generated automatically following an automatic plan renewal."
      : "This receipt was generated automatically after your plan purchase.",
  });
}

/**
 * sendPlanActivationReceipt
 * @param {string|ObjectId} userId
 * @param {{ plan: string, price: number, expiresAt?: Date, isAutoRenew?: boolean }} opts
 */
export async function sendPlanActivationReceipt(userId, { plan, price, expiresAt, isAutoRenew = false } = {}) {
  try {
    const user = await UserModel.findById(userId).select("email name").lean();
    if (!user?.email) return;

    const html    = buildPlanReceiptHtml({ userName: user.name, plan, price, expiresAt, isAutoRenew });
    const planLabel = plan.charAt(0).toUpperCase() + plan.slice(1);
    const subject = isAutoRenew
      ? `🔄 ${planLabel} Plan Auto-Renewed — Pax26`
      : `🚀 ${planLabel} Plan Activated — Welcome to Pax26!`;

    await new Promise((resolve) => {
      sendpulse.smtpSendMail((result) => {
        console.log(`[planReceipt] 📧 Sent (${isAutoRenew ? "AutoRenew" : "Manual"}) to ${user.email} | result:`, result?.result);
        resolve();
      }, { subject, from: FROM_EMAIL, to: [{ email: user.email }], html });
    });
  } catch (err) {
    console.warn("[planReceipt] Non-fatal email error:", err.message);
  }
}

/* ═══════════════════════════════════════════════════════════════
   3. PLAN EXPIRY REMINDER EMAIL
   ═══════════════════════════════════════════════════════════════ */
function buildExpiryReminderHtml({ userName, plan, daysLeft, expiresAt, walletBalance, planPrice }) {
  const planLabel   = plan.charAt(0).toUpperCase() + plan.slice(1);
  const expiry      = expiresAt
    ? new Date(expiresAt).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "long" })
    : "soon";

  // Color tiers: 1-day = red, 2-day = orange-red, 3-day = amber
  const urgentColor  = daysLeft <= 1 ? "#ef4444" : daysLeft <= 2 ? "#f97316" : "#f59e0b";
  const urgentBg     = daysLeft <= 1 ? "rgba(239,68,68,0.08)"  : daysLeft <= 2 ? "rgba(249,115,22,0.08)"  : "rgba(245,158,11,0.08)";
  const urgentBorder = daysLeft <= 1 ? "rgba(239,68,68,0.25)"  : daysLeft <= 2 ? "rgba(249,115,22,0.25)"  : "rgba(245,158,11,0.25)";

  // Wallet balance context row
  const hasEnough   = planPrice !== null && walletBalance >= planPrice;
  const fundingGap  = planPrice !== null ? Math.max(0, planPrice - walletBalance) : null;

  let walletRow = "";
  if (planPrice !== null) {
    const walletStatus = hasEnough
      ? `<span style="background:#dcfce7;color:#166534;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:700;">Sufficient ✓</span>`
      : `<span style="background:#fee2e2;color:#991b1b;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:700;">Top up ₦${fundingGap.toLocaleString()} needed</span>`;
    walletRow = `
      ${infoRow("Renewal Cost", `₦${planPrice.toLocaleString()}`)}
      ${infoRow("Your Wallet Balance", `₦${walletBalance.toLocaleString()} &nbsp; ${walletStatus}`)}`;
  }

  const body = `
    <p style="color:#555;font-size:14px;margin:0 0 20px;line-height:1.6;">
      Hi <strong>${userName || "there"}</strong>, your <strong>${planLabel} Plan</strong> expires in
      <strong style="color:${urgentColor};">${daysLeft} day${daysLeft !== 1 ? "s" : ""}</strong> on <strong>${expiry}</strong>.
    </p>
    <div style="background:${urgentBg};border:1px solid ${urgentBorder};border-radius:14px;padding:18px 20px;margin-bottom:20px;">
      <p style="color:${urgentColor};font-size:13px;font-weight:700;margin:0 0 10px;">${hasEnough ? "🔄 Your Plan Will Auto-Renew" : "⚠️ Action Required — Renew Before It Expires"}</p>
      <p style="color:#555;font-size:13px;margin:0;line-height:1.6;">
        ${hasEnough
          ? `Your wallet has sufficient funds (₦${walletBalance.toLocaleString()}). Your <strong>${planLabel} Plan</strong> will <strong>automatically renew</strong> on <strong>${expiry}</strong> — no action needed. ₦${planPrice !== null ? planPrice.toLocaleString() : ""} will be deducted from your wallet automatically.`
          : `Fund your wallet and renew before the expiry date to keep your AI agent and storefront running without interruption.`
        }
      </p>
    </div>
    <div style="background:#f8f8f6;border-radius:14px;padding:14px 18px;margin-bottom:24px;border:1px solid #e8e8e6;">
      <table width="100%" cellpadding="0" cellspacing="0">
        ${infoRow("Current Plan", `${planLabel} Plan`)}
        ${infoRow("Expires On", expiry)}
        ${infoRow("Days Remaining", `<strong style="color:${urgentColor};">${daysLeft} day${daysLeft !== 1 ? "s" : ""}</strong>`)}
        ${walletRow}
      </table>
    </div>
    ${hasEnough
      ? ctaButton(BILLING_URL, "View Billing →", "#10b981")
      : ctaButton(FUND_URL, "Fund My Wallet →", urgentColor)
    }
    ${ctaButton(BILLING_URL, "Go to Billing", "#111")}
    <p style="color:#aaa;font-size:12px;margin:16px 0 0;text-align:center;line-height:1.6;">
      ${hasEnough
        ? `Auto-renewal is on. If you'd like to cancel, go to Dashboard → Billing before the expiry date.`
        : `How to renew: Fund wallet → Dashboard → Billing → Select plan → Subscribe.`
      }<br/>
      Questions? <a href="mailto:info@pax26.com" style="color:#6366f1;">info@pax26.com</a>
    </p>
    <div style="margin-top:20px;padding:12px 16px;border-radius:10px;background:#f0f0ff;border:1px solid #d0d0ff;">
      <p style="color:#555;font-size:11px;margin:0;line-height:1.6;">
        📌 <strong>Heads up:</strong> Pax26 is moving toward a fully paid model as we continue scaling our infrastructure.
        The free plan is available as a one-time grace period for new accounts. Renewing your plan ensures
        your business never loses access to AI automation, your storefront, or your customer history.
      </p>
    </div>`;

  return shell({
    headerGradient: daysLeft <= 1
      ? "linear-gradient(135deg, #ef4444, #dc2626)"
      : daysLeft <= 2
        ? "linear-gradient(135deg, #f97316, #ea580c)"
        : "linear-gradient(135deg, #f59e0b, #d97706)",
    headerIcon:  daysLeft <= 1 ? "🚨" : daysLeft <= 2 ? "⚠️" : "📅",
    headerTitle: daysLeft <= 1
      ? "Plan Expires Tomorrow!"
      : daysLeft <= 2
        ? "Plan Expires in 2 Days"
        : "Plan Expires in 3 Days",
    headerSub: `Your ${planLabel} Plan expires in ${daysLeft} day${daysLeft !== 1 ? "s" : ""}`,
    body,
    footerNote: "You are receiving this because you have an active paid plan on Pax26.",
  });
}

/**
 * sendPlanExpiryReminder
 * @param {{ _id, email, name }} user
 * @param {{ plan: string, planKey?: string, daysLeft: number, expiresAt: Date, walletBalance?: number, planPrice?: number|null }} opts
 */
export async function sendPlanExpiryReminder(user, { plan, daysLeft, expiresAt, walletBalance = 0, planPrice = null } = {}) {
  try {
    if (!user?.email) return;

    const html = buildExpiryReminderHtml({
      userName: user.name,
      plan,
      daysLeft,
      expiresAt,
      walletBalance,
      planPrice,
    });

    const hasEnough = planPrice !== null && walletBalance >= planPrice;

    const subject = hasEnough
      ? daysLeft <= 1
        ? `🔄 Your Pax26 ${plan} Plan expires tomorrow — auto-renewal scheduled`
        : daysLeft <= 2
          ? `🔄 Your Pax26 ${plan} Plan expires in 2 days — auto-renewal scheduled`
          : `🔄 Your Pax26 ${plan} Plan expires in 3 days — auto-renewal scheduled`
      : daysLeft <= 1
        ? `🚨 URGENT: Your Pax26 ${plan} Plan expires TOMORROW — Renew now`
        : daysLeft <= 2
          ? `⚠️ Your Pax26 ${plan} Plan expires in 2 days — Action needed`
          : `📅 Your Pax26 ${plan} Plan expires in 3 days — Don't forget to renew`;

    await new Promise((resolve) => {
      sendpulse.smtpSendMail((result) => {
        console.log(`[expiryReminder] 📧 Sent to ${user.email} | daysLeft=${daysLeft} | result:`, result?.result);
        resolve();
      }, { subject, from: FROM_EMAIL, to: [{ email: user.email }], html });
    });
  } catch (err) {
    console.warn("[expiryReminder] Non-fatal email error:", err.message);
  }
}

/* ═══════════════════════════════════════════════════════════════
   4. WHATSAPP CONNECTED NOTIFICATION
   ═══════════════════════════════════════════════════════════════ */
function buildWhatsAppConnectedHtml({ userName, displayPhone, phoneNumberId }) {
  const body = `
    <p style="color:#555;font-size:14px;margin:0 0 20px;line-height:1.6;">
      Hi <strong>${userName || "there"}</strong>, your WhatsApp Business number <strong>${displayPhone || "WhatsApp number"}</strong> has been connected to your Pax26 account.
    </p>
    <div style="background:#f8f8f6;border-radius:14px;padding:18px 20px;margin-bottom:24px;border:1px solid #e8e8e6;">
      <table width="100%" cellpadding="0" cellspacing="0">
        ${infoRow("Connected Number", `<strong>${displayPhone || "WhatsApp Number"}</strong>`)}
        ${phoneNumberId ? infoRow("Phone ID", phoneNumberId) : ""}
        ${infoRow("Connected At", NG_TIME())}
        ${infoRow("Status", `<span style="background:#dcfce7;color:#166534;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:700;">Connected & Active ✓</span>`)}
      </table>
    </div>
    ${ctaButton(DASHBOARD, "Go to Dashboard →", "#10b981")}
    <p style="color:#aaa;font-size:12px;margin:16px 0 0;text-align:center;line-height:1.6;">
      Your AI Smart Agent will now respond to customer inquiries sent to this number.<br/>
      If you did not perform this action, please log in and disconnect this number immediately or contact <a href="mailto:info@pax26.com" style="color:#6366f1;">info@pax26.com</a>.
    </p>`;

  return shell({
    headerGradient: "linear-gradient(135deg, #10b981, #059669)",
    headerIcon: "📱",
    headerTitle: "WhatsApp Number Connected!",
    headerSub: "Your WhatsApp Business number is live on Pax26",
    body,
    footerNote: "This email was sent automatically following a WhatsApp connection event on your account.",
  });
}

/**
 * sendWhatsAppConnectedNotification
 * @param {string|Object} userOrId
 * @param {{ displayPhone?: string, phoneNumberId?: string }} opts
 */
export async function sendWhatsAppConnectedNotification(userOrId, { displayPhone, phoneNumberId } = {}) {
  try {
    let user = userOrId;
    if (typeof userOrId === "string" || (userOrId && typeof userOrId === "object" && !userOrId.email)) {
      user = await UserModel.findById(userOrId).select("email name").lean();
    }
    if (!user?.email) return;

    const html    = buildWhatsAppConnectedHtml({ userName: user.name, displayPhone, phoneNumberId });
    const subject = `📱 WhatsApp Connected — ${displayPhone || "Number"} is now live on Pax26`;

    await new Promise((resolve) => {
      sendpulse.smtpSendMail((result) => {
        console.log(`[whatsappConnected] 📧 Sent to ${user.email} | result:`, result?.result);
        resolve();
      }, { subject, from: FROM_EMAIL, to: [{ email: user.email }], html });
    });
  } catch (err) {
    console.warn("[whatsappConnected] Non-fatal email error:", err.message);
  }
}

/* ═══════════════════════════════════════════════════════════════
   5. WHATSAPP DISCONNECTED NOTIFICATION
   ═══════════════════════════════════════════════════════════════ */
function buildWhatsAppDisconnectedHtml({ userName, displayPhone, phoneNumberId }) {
  const body = `
    <p style="color:#555;font-size:14px;margin:0 0 20px;line-height:1.6;">
      Hi <strong>${userName || "there"}</strong>, your WhatsApp Business number <strong>${displayPhone || "WhatsApp number"}</strong> has been disconnected from your Pax26 account.
    </p>
    <div style="background:#fff1f2;border-radius:14px;padding:18px 20px;margin-bottom:24px;border:1px solid #fecdd3;">
      <table width="100%" cellpadding="0" cellspacing="0">
        ${infoRow("Disconnected Number", `<strong>${displayPhone || "N/A"}</strong>`)}
        ${phoneNumberId ? infoRow("Phone ID", phoneNumberId) : ""}
        ${infoRow("Disconnected At", NG_TIME())}
        ${infoRow("AI Agent Status", `<span style="background:#ffe4e6;color:#9f1239;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:700;">Paused (No Number)</span>`)}
      </table>
    </div>
    ${ctaButton("https://www.pax26.com/dashboard/automations", "Connect New Number →", "#ef4444")}
    <p style="color:#aaa;font-size:12px;margin:16px 0 0;text-align:center;line-height:1.6;">
      Your AI Smart Agent will not respond to customer messages until a number is reconnected.<br/>
      If you did not initiate this disconnection, please log in immediately to secure your account or contact <a href="mailto:info@pax26.com" style="color:#6366f1;">info@pax26.com</a>.
    </p>`;

  return shell({
    headerGradient: "linear-gradient(135deg, #ef4444, #be123c)",
    headerIcon: "🔌",
    headerTitle: "WhatsApp Number Disconnected",
    headerSub: "WhatsApp has been unlinked from your Pax26 account",
    body,
    footerNote: "This email was sent automatically following a WhatsApp disconnection event on your account.",
  });
}

/**
 * sendWhatsAppDisconnectedNotification
 * @param {string|Object} userOrId
 * @param {{ displayPhone?: string, phoneNumberId?: string }} opts
 */
export async function sendWhatsAppDisconnectedNotification(userOrId, { displayPhone, phoneNumberId } = {}) {
  try {
    let user = userOrId;
    if (typeof userOrId === "string" || (userOrId && typeof userOrId === "object" && !userOrId.email)) {
      user = await UserModel.findById(userOrId).select("email name").lean();
    }
    if (!user?.email) return;

    const html    = buildWhatsAppDisconnectedHtml({ userName: user.name, displayPhone, phoneNumberId });
    const subject = `⚠️ WhatsApp Disconnected — ${displayPhone || "Your number"} has been unlinked`;

    await new Promise((resolve) => {
      sendpulse.smtpSendMail((result) => {
        console.log(`[whatsappDisconnected] 📧 Sent to ${user.email} | result:`, result?.result);
        resolve();
      }, { subject, from: FROM_EMAIL, to: [{ email: user.email }], html });
    });
  } catch (err) {
    console.warn("[whatsappDisconnected] Non-fatal email error:", err.message);
  }
}

/* ═══════════════════════════════════════════════════════════════
   6. QUOTA WARNING EMAIL (< 20 messages remaining)
   ═══════════════════════════════════════════════════════════════ */
function buildQuotaWarningHtml({ userName, plan, messagesUsed, messagesLimit, remaining, isFree }) {
  const pct         = messagesLimit > 0 ? Math.min(100, Math.round((messagesUsed / messagesLimit) * 100)) : 100;
  const urgentColor = remaining <= 5 ? "#ef4444" : "#f97316";
  const urgentBg    = remaining <= 5 ? "rgba(239,68,68,0.08)" : "rgba(249,115,22,0.08)";
  const urgentBdr   = remaining <= 5 ? "rgba(239,68,68,0.25)" : "rgba(249,115,22,0.25)";

  const barFilled = Math.max(4, pct);

  const progressBar = `
    <div style="margin:16px 0;">
      <div style="background:#e8e8e6;border-radius:999px;height:10px;overflow:hidden;">
        <div style="height:100%;width:${barFilled}%;background:${urgentColor};border-radius:999px;"></div>
      </div>
      <p style="font-size:11px;color:#888;margin:5px 0 0;text-align:right;">${messagesUsed.toLocaleString()} / ${messagesLimit.toLocaleString()} used (${pct}%)</p>
    </div>`;

  const upgradeSection = isFree
    ? `
    <div style="background:#f0f0ff;border:1px solid #d0d0ff;border-radius:14px;padding:18px 20px;margin:20px 0;">
      <p style="color:#4f46e5;font-size:13px;font-weight:700;margin:0 0 8px;">🚀 Upgrade to a Paid Plan</p>
      <p style="color:#555;font-size:13px;margin:0;line-height:1.6;">
        You're on the <strong>Free Plan</strong> with a limit of ${messagesLimit.toLocaleString()} AI replies/month.
        Upgrade to a paid plan to keep your AI agent running without interruption and unlock more features.
      </p>
      <ul style="color:#555;font-size:13px;margin:12px 0 0;padding-left:18px;line-height:1.8;">
        <li><strong>Starter</strong> — ₦15,000/mo · Up to 1,000 AI replies</li>
        <li><strong>Business</strong> — ₦45,000/mo · Up to 5,000 AI replies</li>
        <li><strong>Enterprise</strong> — ₦120,000/mo · Unlimited replies</li>
      </ul>
    </div>
    ${ctaButton(BILLING_URL, "Upgrade My Plan Now →", "#6366f1")}
    ${ctaButton(DASHBOARD, "Go to Dashboard", "#111")}`
    : `
    <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:14px;padding:18px 20px;margin:20px 0;">
      <p style="color:#c2410c;font-size:13px;font-weight:700;margin:0 0 8px;">⚡ Buy Extra Messages or Upgrade</p>
      <p style="color:#555;font-size:13px;margin:0;line-height:1.6;">
        You have only <strong style="color:${urgentColor};">${remaining} replies left</strong> on your <strong>${plan.charAt(0).toUpperCase() + plan.slice(1)} Plan</strong> this month.
        You can buy a message top-up pack to keep your AI agent running, or upgrade to a higher plan for a bigger monthly allowance.
      </p>
    </div>
    ${ctaButton(BILLING_URL, "Buy Extra Messages →", urgentColor)}
    ${ctaButton(BILLING_URL, "Upgrade My Plan →", "#6366f1")}
    ${ctaButton(DASHBOARD, "Go to Dashboard", "#111")}`;

  const body = `
    <p style="color:#555;font-size:14px;margin:0 0 16px;line-height:1.6;">
      Hi <strong>${userName || "there"}</strong>, your AI agent's monthly message quota is almost exhausted.
      Once the limit is reached, your AI agent will <strong>stop replying</strong> to customer messages until
      you upgrade or the quota resets next month.
    </p>
    <div style="background:${urgentBg};border:1px solid ${urgentBdr};border-radius:14px;padding:16px 20px;margin-bottom:4px;">
      <p style="color:${urgentColor};font-size:14px;font-weight:800;margin:0;">
        ⚠️ Only <strong>${remaining}</strong> AI repl${remaining === 1 ? "y" : "ies"} remaining this month
      </p>
    </div>
    ${progressBar}
    ${upgradeSection}
    <p style="color:#aaa;font-size:12px;margin:16px 0 0;text-align:center;line-height:1.6;">
      Questions? <a href="mailto:info@pax26.com" style="color:#6366f1;">info@pax26.com</a>
    </p>`;

  return shell({
    headerGradient: remaining <= 5
      ? "linear-gradient(135deg, #ef4444, #dc2626)"
      : "linear-gradient(135deg, #f97316, #ea580c)",
    headerIcon:  remaining <= 5 ? "🚨" : "⚠️",
    headerTitle: "Your AI Agent Is Running Low!",
    headerSub:   `Only ${remaining} message${remaining === 1 ? "" : "s"} left this month`,
    body,
    footerNote: "You are receiving this because your Pax26 AI agent is approaching its monthly message limit.",
  });
}

/**
 * sendQuotaWarningEmail
 *
 * Sends a "running low on AI messages" alert email to the seller.
 *
 * @param {{ _id, email, name }} user      - User object (must have email)
 * @param {{
 *   plan: string,
 *   messagesUsed: number,
 *   messagesLimit: number,
 *   remaining: number,
 * }} opts
 */
export async function sendQuotaWarningEmail(user, { plan, messagesUsed, messagesLimit, remaining } = {}) {
  try {
    if (!user?.email) return;

    const isFree = !plan || plan === "free";
    const html   = buildQuotaWarningHtml({
      userName: user.name,
      plan,
      messagesUsed,
      messagesLimit,
      remaining,
      isFree,
    });

    const subject = remaining <= 5
      ? `🚨 URGENT: Only ${remaining} AI repl${remaining === 1 ? "y" : "ies"} left — Your Pax26 agent may go silent`
      : `⚠️ Your Pax26 AI agent is running low — ${remaining} messages remaining`;

    await new Promise((resolve) => {
      sendpulse.smtpSendMail((result) => {
        console.log(`[quotaWarning] 📧 Sent to ${user.email} | remaining=${remaining} | result:`, result?.result);
        resolve();
      }, { subject, from: FROM_EMAIL, to: [{ email: user.email }], html });
    });
  } catch (err) {
    console.warn("[quotaWarning] Non-fatal email error:", err.message);
  }
}

/* ═══════════════════════════════════════════════════════════════
   7. STAFF INVITE EMAIL
   ═══════════════════════════════════════════════════════════════ */
function buildStaffInviteHtml({ staffName, ownerName, role, inviteUrl }) {
  const roleLabel = role === "Manager" ? "Manager" : "Agent";
  const body = `
    <p style="color:#555;font-size:14px;margin:0 0 20px;line-height:1.6;">
      Hi <strong>${staffName || "there"}</strong>, you've been invited by <strong>${ownerName}</strong> to join their
      Pax26 workspace as a <strong>${roleLabel}</strong>.
    </p>
    <div style="background:#f0f4ff;border:1px solid #c7d7ff;border-radius:14px;padding:18px 20px;margin-bottom:24px;">
      <p style="color:#3b4cca;font-size:13px;font-weight:700;margin:0 0 8px;">📋 What you'll have access to:</p>
      <ul style="color:#555;font-size:13px;margin:0;padding-left:18px;line-height:1.9;">
        <li>WhatsApp Inbox — view and reply to customer conversations</li>
        <li>Orders — confirm, deliver and update order status</li>
        <li>Customer contacts and lead stages</li>
        <li>Products (read-only) — browse the product catalogue</li>
        ${roleLabel === "Manager" ? "<li>Sales analytics (read-only)</li>" : ""}
      </ul>
    </div>
    <div style="background:#f8f8f6;border-radius:14px;padding:14px 18px;margin-bottom:24px;border:1px solid #e8e8e6;">
      <table width="100%" cellpadding="0" cellspacing="0">
        ${infoRow("Workspace", ownerName)}
        ${infoRow("Your Role", roleLabel)}
        ${infoRow("Invite Expires", "72 hours from now")}
      </table>
    </div>
    ${ctaButton(inviteUrl, "Accept Invite & Set Password →", "#6366f1")}
    <p style="color:#aaa;font-size:12px;margin:16px 0 0;text-align:center;line-height:1.6;">
      If you weren't expecting this invite, you can safely ignore this email.<br/>
      Questions? <a href="mailto:info@pax26.com" style="color:#6366f1;">info@pax26.com</a>
    </p>`;

  return shell({
    headerGradient: "linear-gradient(135deg, #6366f1, #8b5cf6)",
    headerIcon: "👥",
    headerTitle: "You've Been Invited!",
    headerSub: `${ownerName} has invited you to their Pax26 workspace`,
    body,
    footerNote: "You are receiving this because someone invited you to join their Pax26 team inbox.",
  });
}

/**
 * sendStaffInviteEmail
 * @param {{ to: string, staffName: string, ownerName: string, role: string, inviteUrl: string }} opts
 */
export async function sendStaffInviteEmail({ to, staffName, ownerName, role, inviteUrl }) {
  try {
    if (!to) return;
    const html    = buildStaffInviteHtml({ staffName, ownerName, role, inviteUrl });
    const subject = `👥 You've been invited to join ${ownerName}'s Pax26 workspace`;

    await new Promise((resolve) => {
      sendpulse.smtpSendMail((result) => {
        console.log(`[staffInvite] 📧 Sent to ${to} | result:`, result?.result);
        resolve();
      }, { subject, from: FROM_EMAIL, to: [{ email: to }], html });
    });
  } catch (err) {
    console.warn("[staffInvite] Non-fatal email error:", err.message);
  }
}

/* ═══════════════════════════════════════════════════════════════
   8. STAFF REMOVED EMAIL
   ═══════════════════════════════════════════════════════════════ */
function buildStaffRemovedHtml({ staffName, ownerName, role }) {
  const roleLabel = role === "Manager" ? "Manager" : "Agent";
  const body = `
    <p style="color:#555;font-size:14px;margin:0 0 20px;line-height:1.6;">
      Hi <strong>${staffName || "there"}</strong>, you have been removed from
      <strong>${ownerName}</strong>'s Pax26 workspace as a <strong>${roleLabel}</strong>.
    </p>
    <div style="background:#fff1f2;border:1px solid #fecdd3;border-radius:14px;padding:16px 20px;margin-bottom:24px;">
      <p style="color:#be123c;font-size:13px;font-weight:700;margin:0 0 6px;">Access Revoked</p>
      <p style="color:#555;font-size:13px;margin:0;line-height:1.6;">
        Your login credentials for <strong>${ownerName}</strong>'s workspace are no longer active.
        You will not be able to log in or access the inbox, orders, or any workspace data.
      </p>
    </div>
    <div style="background:#f8f8f6;border-radius:14px;padding:14px 18px;margin-bottom:24px;border:1px solid #e8e8e6;">
      <table width="100%" cellpadding="0" cellspacing="0">
        ${infoRow("Workspace", ownerName)}
        ${infoRow("Your Role", roleLabel)}
        ${infoRow("Removed At", NG_TIME())}
        ${infoRow("Status", `<span style="background:#fee2e2;color:#991b1b;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:700;">Access Revoked</span>`)}
      </table>
    </div>
    <p style="color:#aaa;font-size:12px;margin:16px 0 0;text-align:center;line-height:1.6;">
      If you believe this was done in error, please contact the workspace owner directly.<br/>
      Questions? <a href="mailto:info@pax26.com" style="color:#6366f1;">info@pax26.com</a>
    </p>`;

  return shell({
    headerGradient: "linear-gradient(135deg, #ef4444, #be123c)",
    headerIcon: "🔒",
    headerTitle: "Workspace Access Removed",
    headerSub: `You've been removed from ${ownerName}'s Pax26 workspace`,
    body,
    footerNote: "You are receiving this because your staff access to a Pax26 workspace has been revoked.",
  });
}

/**
 * sendStaffRemovedEmail
 * @param {{ to: string, staffName: string, ownerName: string, role: string }} opts
 */
export async function sendStaffRemovedEmail({ to, staffName, ownerName, role }) {
  try {
    if (!to) return;
    const html    = buildStaffRemovedHtml({ staffName, ownerName, role });
    const subject = `🔒 Your access to ${ownerName}'s Pax26 workspace has been removed`;

    await new Promise((resolve) => {
      sendpulse.smtpSendMail((result) => {
        console.log(`[staffRemoved] 📧 Sent to ${to} | result:`, result?.result);
        resolve();
      }, { subject, from: FROM_EMAIL, to: [{ email: to }], html });
    });
  } catch (err) {
    console.warn("[staffRemoved] Non-fatal email error:", err.message);
  }
}
