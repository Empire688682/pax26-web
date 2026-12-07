/**
 * Pax26 Church — billing service.
 *
 * Flow:
 *   1. Owner initiates plan upgrade → billingService.initiateUpgrade
 *      → creates pending ChurchPayment, returns Flutterwave payment link
 *   2. User completes payment on Flutterwave
 *   3. Flutterwave webhook → /api/webhooks/flutterwave-church
 *      → billingService.handleSuccessfulPayment
 *      → upgrades Church subscription, sets entitlements
 *   4. Plan lifecycle cron runs daily → checks expiry, sends reminders, downgrades
 */
import { nanoid } from "nanoid";
import ChurchModel from "../tenancy/churchModel";
import { ChurchPlanModel } from "./churchPlanModel";
import { ChurchPaymentModel } from "./churchPaymentModel";
import { audit } from "../tenancy/auditService";

const FLW_SECRET = () => process.env.FLW_SECRET_KEY || "";
const APP_URL    = () => process.env.NEXT_PUBLIC_APP_URL || "https://www.pax26.com";

/** Apply a plan to a church — sets modules, limits, subscription. */
export async function applyPlan(churchId, planKey, { paymentRef, startedAt } = {}) {
  const plan = await ChurchPlanModel.findOne({ key: planKey }).lean();
  if (!plan) throw Object.assign(new Error(`Plan "${planKey}" not found.`), { code: "NOT_FOUND" });

  const now       = startedAt ?? new Date();
  const expiresAt = plan.priceNGN > 0
    ? new Date(now.getTime() + 30 * 86_400_000) // 30-day billing cycle
    : null;                                       // free = never expires

  const update = {
    "subscription.plan":      planKey,
    "subscription.status":    plan.priceNGN === 0 ? "free" : "active",
    "subscription.startedAt": now,
    "subscription.expiresAt": expiresAt,
    "subscription.autoRenew": plan.priceNGN > 0,
    "subscription.limits":    plan.limits,
    // Reset monthly usage on plan change
    "subscription.usage.whatsappMessagesThisMonth": 0,
    "subscription.usage.usageMonth": `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`,
    // Apply module entitlements from plan
    modules: plan.modules,
  };

  const church = await ChurchModel.findByIdAndUpdate(churchId, { $set: update }, { new: true }).lean();

  await audit({
    churchId,
    actorType: "system",
    actorId:   "billing",
    action:    "church.plan.applied",
    entity:    "Church",
    entityId:  String(churchId),
    after:     { plan: planKey, expiresAt, paymentRef },
  });

  return church;
}

/** Initiate a Flutterwave payment for a plan upgrade. */
export async function initiateUpgrade(ctx, { planKey, cycle = "monthly" }) {
  const plan = await ChurchPlanModel.findOne({ key: planKey, isActive: true }).lean();
  if (!plan) throw Object.assign(new Error("This plan is not available."), { code: "NOT_FOUND" });
  if (plan.priceNGN === 0) {
    // Free plan — apply immediately
    const church = await applyPlan(ctx.churchId, planKey);
    return { immediate: true, church };
  }

  const reference = `CHURCH-SUB-${planKey.toUpperCase()}-${nanoid(10).toUpperCase()}`;
  const church    = await ChurchModel.findById(ctx.churchId).lean();

  // Record pending payment
  await ChurchPaymentModel.create({
    churchId:  ctx.churchId,
    planKey,
    provider:  "flutterwave",
    reference,
    amountNGN: plan.priceNGN,
    currency:  "NGN",
    status:    "pending",
    cycle,
  });

  // Build Flutterwave hosted payment link
  const payload = {
    tx_ref:            reference,
    amount:            plan.priceNGN,
    currency:          "NGN",
    redirect_url:      `${APP_URL()}/church/dashboard/billing?ref=${reference}`,
    payment_options:   "card,banktransfer,ussd",
    customer: {
      email:      ctx.staff?.email || "church@pax26.com",
      name:       church?.name || "Church",
      phone_number: church?.phone || "",
    },
    customizations: {
      title:       `Pax26 Church — ${plan.label} Plan`,
      description: `Church workspace subscription (${cycle})`,
      logo:        `${APP_URL()}/Pax26_single_logo.webp`,
    },
    meta: { churchId: String(ctx.churchId), planKey, cycle },
  };

  const res = await fetch("https://api.flutterwave.com/v3/payments", {
    method: "POST",
    headers: { Authorization: `Bearer ${FLW_SECRET()}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json();

  if (!res.ok || json.status !== "success") {
    throw Object.assign(new Error(json.message || "Could not initiate payment."), { code: "UPSTREAM_FAILED" });
  }

  return { immediate: false, paymentLink: json.data.link, reference };
}

/** Handle confirmed Flutterwave payment (called from webhook). */
export async function handleSuccessfulPayment(reference, flwTransactionId, amountPaid) {
  const payment = await ChurchPaymentModel.findOne({ reference });
  if (!payment) return { skipped: true, reason: "payment record not found" };
  if (payment.status === "success") return { skipped: true, reason: "already processed" };

  const plan = await ChurchPlanModel.findOne({ key: payment.planKey }).lean();
  if (!plan) return { skipped: true, reason: "plan not found" };

  // Amount tamper check
  if (Number(payment.amountNGN) !== Number(amountPaid)) {
    payment.status = "failed";
    await payment.save();
    return { skipped: true, reason: "amount mismatch" };
  }

  payment.status      = "success";
  payment.providerRef = String(flwTransactionId);
  await payment.save();

  await applyPlan(payment.churchId, payment.planKey, { paymentRef: reference });
  return { applied: true, planKey: payment.planKey, churchId: payment.churchId };
}

/** Check a pending payment by reference (polling from billing UI). */
export async function checkPaymentStatus(churchId, reference) {
  const payment = await ChurchPaymentModel.findOne({ churchId, reference }).lean();
  if (!payment) throw Object.assign(new Error("Payment not found."), { code: "NOT_FOUND" });
  return { status: payment.status, planKey: payment.planKey };
}

/** List all plans for the upgrade UI. */
export async function listPlans() {
  return ChurchPlanModel.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
}

/** List payment history for a church. */
export async function paymentHistory(churchId, { limit = 20 } = {}) {
  return ChurchPaymentModel.find({ churchId }).sort({ createdAt: -1 }).limit(limit).lean();
}

/** Daily lifecycle: send expiry reminders and downgrade expired paid plans. */
export async function runChurchPlanLifecycle() {
  const now          = new Date();
  const threeDaysOut = new Date(now.getTime() + 3 * 86_400_000);
  let reminders = 0, downgrades = 0;

  // Expiring soon — send reminder (simple flag; email via transactional service)
  const expiringSoon = await ChurchModel.find({
    "subscription.status": "active",
    "subscription.plan":   { $ne: "starter" },
    "subscription.expiresAt": { $gt: now, $lte: threeDaysOut },
    "subscription.reminderSent": { $ne: true },
  }).lean();

  for (const c of expiringSoon) {
    await ChurchModel.updateOne({ _id: c._id }, { $set: { "subscription.reminderSent": true } });
    reminders++;
  }

  // Expired — downgrade to starter
  const expired = await ChurchModel.find({
    "subscription.status": "active",
    "subscription.plan":   { $ne: "starter" },
    "subscription.expiresAt": { $lte: now },
  }).lean();

  for (const c of expired) {
    await applyPlan(c._id, "starter");
    await audit({ churchId: c._id, actorType: "system", actorId: "billing-cron", action: "church.plan.expired.downgraded", after: { from: c.subscription?.plan } });
    downgrades++;
  }

  // Reset monthly WhatsApp usage for all churches whose usage month has changed
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
  await ChurchModel.updateMany(
    { "subscription.usage.usageMonth": { $ne: thisMonth } },
    { $set: { "subscription.usage.whatsappMessagesThisMonth": 0, "subscription.usage.usageMonth": thisMonth } },
  );

  return { reminders, downgrades };
}
