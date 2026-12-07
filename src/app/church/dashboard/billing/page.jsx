"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { churchApi, fmtDate } from "@/app/church/lib/churchClient";

const PLAN_ICONS = { starter:"🌱", growth:"🌿", pro:"⚡", enterprise:"🏛️" };

function PlanCard({ plan, current, onUpgrade }) {
  const isCurrent  = current?.subscription?.plan === plan.key;
  const currentRank = ["starter","growth","pro","enterprise"].indexOf(current?.subscription?.plan);
  const thisRank    = ["starter","growth","pro","enterprise"].indexOf(plan.key);
  const isDowngrade = thisRank < currentRank;
  const isEnterprise = plan.key === "enterprise";

  const priceLabel = isEnterprise
    ? "Custom pricing"
    : plan.priceNGN === 0
    ? "Free"
    : `₦${plan.priceNGN.toLocaleString()}/month`;

  const buttonLabel = isCurrent
    ? "Current plan"
    : isEnterprise
    ? "Contact sales"
    : isDowngrade
    ? "Switch to Free"
    : "Upgrade";

  const buttonAction = isEnterprise
    ? () => window.location.href = "mailto:hello@pax26.com?subject=Pax26 Church Enterprise Plan"
    : () => onUpgrade(plan.key);

  return (
    <div className={`rounded-2xl p-5 border-2 transition ${isCurrent ? "border-blue-500 bg-blue-50" : "border-gray-200 bg-white hover:border-blue-300"}`}>
      <div className="flex items-center gap-2 mb-2">
        <span className="text-2xl">{PLAN_ICONS[plan.key]}</span>
        <div>
          <div className="font-bold text-gray-900">{plan.label}</div>
          <div className="text-sm text-gray-500">{priceLabel}</div>
        </div>
        {isCurrent && <span className="ml-auto px-2 py-0.5 rounded-full bg-blue-600 text-white text-xs font-medium">Current</span>}
      </div>

      <ul className="text-xs text-gray-600 space-y-1 my-3">
        <li>👥 {plan.limits.members === 0 ? "Unlimited" : plan.limits.members} members</li>
        <li>🧑‍💼 {plan.limits.staff === 0 ? "Unlimited" : plan.limits.staff} staff</li>
        <li>💬 {plan.limits.whatsappMessages === 0 ? "Unlimited" : plan.limits.whatsappMessages} WhatsApp msgs/mo</li>
        <li>🏢 {plan.limits.departments === 0 ? "Unlimited" : plan.limits.departments} departments</li>
        {plan.modules.pastoral && <li>🙏 Pastoral care</li>}
        {plan.modules.sermons  && <li>📖 Sermon library</li>}
        {plan.modules.ai       && <li>✨ AI assistant</li>}
        {plan.features.csvImport && <li>📥 CSV import/export</li>}
        {isEnterprise && <li>🎯 Dedicated support</li>}
        {isEnterprise && <li>🔧 Custom setup & onboarding</li>}
      </ul>

      <button
        disabled={isCurrent}
        onClick={buttonAction}
        className={`w-full py-2 rounded-xl text-sm font-semibold transition ${
          isCurrent
            ? "bg-gray-100 text-gray-400 cursor-default"
            : isEnterprise
            ? "bg-gray-900 hover:bg-gray-700 text-white"
            : isDowngrade
            ? "border border-gray-300 text-gray-600 hover:bg-gray-50"
            : "bg-blue-600 hover:bg-blue-700 text-white"
        }`}
      >
        {buttonLabel}
      </button>
    </div>
  );
}

export default function BillingPage() {
  const searchParams = useSearchParams();
  const ref = searchParams.get("ref"); // Flutterwave redirect

  const [church, setChurch]   = useState(null);
  const [plans,  setPlans]    = useState([]);
  const [history,setHistory]  = useState([]);
  const [busy,   setBusy]     = useState(false);
  const [flash,  setFlash]    = useState("");
  const [err,    setErr]      = useState("");

  const load = async () => {
    const [cRes, pRes, hRes] = await Promise.allSettled([
      churchApi("/church"),
      churchApi("/billing/plans"),
      churchApi("/billing/history"),
    ]);
    if (cRes.status === "fulfilled") setChurch(cRes.value?.church);
    if (pRes.status === "fulfilled") setPlans(pRes.value || []);
    if (hRes.status === "fulfilled") setHistory(hRes.value || []);
  };

  // Poll payment status when returning from Flutterwave
  useEffect(() => {
    if (ref) {
      churchApi(`/billing/check?ref=${ref}`)
        .then(r => {
          if (r.status === "success") {
            setFlash("Payment successful! Your plan has been upgraded. 🎉");
            load();
          } else if (r.status === "pending") {
            setFlash("Payment is processing — please wait a moment and refresh.");
          } else {
            setErr("Payment did not complete. Please try again or contact support.");
          }
        })
        .catch(() => setErr("Could not verify payment."));
    }
    load();
  }, [ref]);

  const upgrade = async (planKey) => {
    if (planKey === "enterprise") return; // handled by Contact Sales button directly
    if (!confirm(`Switch to the ${planKey} plan?`)) return;
    setBusy(true); setErr(""); setFlash("");
    try {
      const res = await churchApi("/billing/upgrade", { method:"POST", body:{ planKey } });
      if (res.immediate) {
        setFlash("Plan updated successfully!");
        load();
      } else if (res.paymentLink) {
        // Redirect to Flutterwave hosted checkout
        window.location.href = res.paymentLink;
      }
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const sub = church?.subscription;

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Billing & Plans</h1>

      {flash && <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl">{flash}</div>}
      {err   && <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-sm rounded-xl">{err}</div>}

      {/* Current plan summary */}
      {church && (
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <div className="font-semibold text-gray-800 mb-3">Current plan</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-xs text-gray-400 mb-0.5">Plan</div>
              <div className="font-semibold capitalize text-gray-900">{sub?.plan || "starter"}</div>
            </div>
            <div>
              <div className="text-xs text-gray-400 mb-0.5">Status</div>
              <div className={`font-semibold capitalize ${sub?.status==="active"?"text-green-600":"text-gray-500"}`}>{sub?.status || "free"}</div>
            </div>
            <div>
              <div className="text-xs text-gray-400 mb-0.5">Expires</div>
              <div className="font-medium text-gray-700">{sub?.expiresAt ? fmtDate(sub.expiresAt) : "Never (free)"}</div>
            </div>
            <div>
              <div className="text-xs text-gray-400 mb-0.5">WA messages used</div>
              <div className="font-medium text-gray-700">
                {sub?.usage?.whatsappMessagesThisMonth ?? 0}
                {" / "}
                {church.limits?.whatsappMessages === 0 ? "∞" : (church.limits?.whatsappMessages ?? 100)}
              </div>
            </div>
          </div>
          {sub?.overrides?.extraWhatsappMessages > 0 && (
            <div className="mt-2 text-xs text-indigo-600">
              + Platform bonus: {sub.overrides.extraWhatsappMessages} extra WA messages
              {sub.overrides.notes ? ` (${sub.overrides.notes})` : ""}
            </div>
          )}
        </div>
      )}

      {/* Plan grid */}
      <div>
        <div className="font-semibold text-gray-800 mb-3">Available plans</div>
        {plans.length === 0 ? (
          <div className="text-gray-400 text-sm">Loading plans…</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {plans.map(p => (
              <PlanCard key={p.key} plan={p} current={church} onUpgrade={upgrade} />
            ))}
          </div>
        )}
        {busy && <div className="mt-3 text-sm text-gray-500">Processing…</div>}
      </div>

      {/* Payment history */}
      {history.length > 0 && (
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <div className="font-semibold text-gray-800 mb-3">Payment history</div>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-gray-50">
                <tr>{["Date","Plan","Amount","Status","Reference"].map(h=>(
                  <th key={h} className="px-3 py-2 text-left text-gray-600 font-medium">{h}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y">
                {history.map(p=>(
                  <tr key={p._id}>
                    <td className="px-3 py-2 text-gray-600">{fmtDate(p.createdAt)}</td>
                    <td className="px-3 py-2 capitalize text-gray-700">{p.planKey}</td>
                    <td className="px-3 py-2 text-gray-700">₦{p.amountNGN?.toLocaleString() || 0}</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${p.status==="success"?"bg-green-100 text-green-700":p.status==="pending"?"bg-yellow-100 text-yellow-700":"bg-red-100 text-red-700"}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-400">{p.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
