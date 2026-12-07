"use client";

import { useEffect, useState } from "react";
import { churchApi } from "@/app/church/lib/churchClient";

export default function ChurchSettingsPage() {
  const [church, setChurch] = useState(null);
  const [err, setErr] = useState("");
  const [flash, setFlash] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({});

  useEffect(() => {
    churchApi("/church").then((d) => {
      setChurch(d.church);
      setForm({
        name: d.church.name || "",
        tagline: d.church.tagline || "",
        about: d.church.about || "",
        phone: d.church.phone || "",
        email: d.church.email || "",
        address: d.church.address || "",
        city: d.church.city || "",
        timezone: d.church.timezone || "Africa/Lagos",
      });
    }).catch((e) => setErr(e.message));
  }, []);

  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await churchApi("/church", { method: "PATCH", body: form });
      setFlash("Settings saved ✓");
      setTimeout(() => setFlash(""), 4000);
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };

  if (err && !church) return <div className="p-4 bg-red-50 text-red-700 rounded-lg">{err}</div>;
  if (!church) return <div className="text-gray-400">Loading settings…</div>;

  const inp = "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500";

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Church Settings</h1>

      {flash && <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg">{flash}</div>}
      {err && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{err}</div>}

      {/* WhatsApp status */}
      <div className="bg-white rounded-xl p-5 shadow-sm space-y-2 text-sm">
        <div className="font-semibold text-gray-800 mb-1">WhatsApp</div>
        {church?.whatsapp?.connected && church?.whatsapp?.phoneNumberId ? (
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-green-500 flex-shrink-0"/>
            <span className="text-gray-700 font-medium">{church.whatsapp.displayPhone}</span>
            <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-semibold">Connected</span>
            <a href="/church/dashboard/whatsapp" className="ml-auto text-xs text-blue-600 hover:underline">Manage →</a>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-gray-300 flex-shrink-0"/>
            <span className="text-gray-500">Not connected</span>
            <a href="/church/dashboard/whatsapp" className="ml-auto text-xs text-blue-600 font-medium hover:underline">Connect now →</a>
          </div>
        )}
      </div>

      {/* Read-only info */}
      <div className="bg-white rounded-xl p-5 shadow-sm space-y-2 text-sm">
        <div className="font-semibold text-gray-800 mb-1">Plan & quota</div>
        <div className="flex justify-between text-gray-600"><span>Plan</span><span className="capitalize font-medium">{church.subscription?.plan} ({church.subscription?.status})</span></div>
        <div className="flex justify-between text-gray-600"><span>URL</span><span className="font-mono">pax26.com/church/{church.slug}</span></div>
        <div className="flex justify-between text-gray-600"><span>Member limit</span><span className="font-medium">{church.limits?.members ?? "—"}</span></div>
        <div className="flex justify-between text-gray-600"><span>Staff limit</span><span className="font-medium">{church.limits?.staff ?? "—"}</span></div>
        <div className="flex justify-between text-gray-600"><span>WhatsApp messages/month</span><span className="font-medium">{church.limits?.whatsappMessages ?? "unlimited"}</span></div>
        <div className="flex justify-between text-gray-600"><span>Platform bonus quota</span><span className="font-medium">
          {church.subscription?.overrides?.extraWhatsappMessages ? `+${church.subscription.overrides.extraWhatsappMessages} WA msgs` : "—"}
          {church.subscription?.overrides?.extraMembers ? `, +${church.subscription.overrides.extraMembers} members` : ""}
        </span></div>
      </div>

      {/* Editable profile */}
      <form onSubmit={save} className="bg-white rounded-xl p-5 shadow-sm space-y-4">
        <div className="font-semibold text-gray-800">Profile</div>
        <div className="grid md:grid-cols-2 gap-4">
          <div><label className="block text-xs font-medium text-gray-600 mb-1">Church name</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inp} /></div>
          <div><label className="block text-xs font-medium text-gray-600 mb-1">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inp} /></div>
          <div><label className="block text-xs font-medium text-gray-600 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inp} /></div>
          <div><label className="block text-xs font-medium text-gray-600 mb-1">City</label><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className={inp} /></div>
          <div className="md:col-span-2"><label className="block text-xs font-medium text-gray-600 mb-1">Address</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inp} /></div>
          <div className="md:col-span-2"><label className="block text-xs font-medium text-gray-600 mb-1">Tagline</label><input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className={inp} placeholder="A family where lives are transformed" /></div>
          <div className="md:col-span-2"><label className="block text-xs font-medium text-gray-600 mb-1">About</label><textarea value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} className={inp} rows={4} /></div>
          <div><label className="block text-xs font-medium text-gray-600 mb-1">Timezone</label>
            <select value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} className={inp}>
              <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
              <option value="Africa/Accra">Africa/Accra</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New_York</option>
            </select>
          </div>
        </div>
        <button disabled={busy} className="px-6 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-60">
          {busy ? "Saving…" : "Save settings"}
        </button>
      </form>
    </div>
  );
}
