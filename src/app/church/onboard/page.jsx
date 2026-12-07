"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { churchApi } from "@/app/church/lib/churchClient";

export default function ChurchOnboardPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    churchName: "", slug: "", timezone: "Africa/Lagos",
    ownerName: "", ownerEmail: "", password: "",
  });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const create = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await churchApi("/onboard", { method: "POST", body: form });
      router.push("/church/dashboard");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const input = "w-full px-4 py-2.5 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none";

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 px-4 py-10">
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-xl p-8">
        <div className="text-center mb-6">
          <div className="text-2xl font-bold text-blue-900">Create your church workspace</div>
          <p className="text-sm text-gray-500 mt-1">Free Starter plan · 100 members · 100 WhatsApp messages/month</p>
        </div>

        {/* Step 1: Church identity */}
        {step === 1 && (
          <form onSubmit={(e) => { e.preventDefault(); setStep(2); }} className="space-y-4">
            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Church name</label>
              <input required className={input} value={form.churchName} onChange={set("churchName")} placeholder="Grace Assembly" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Church URL name <span className="text-gray-400 font-normal">(pax26.com/church/…)</span>
              </label>
              <div className="flex items-center">
                <span className="text-gray-400 text-sm px-2">/church/</span>
                <input required className={input} value={form.slug} onChange={set("slug")} placeholder="graceassembly" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Timezone</label>
              <select className={input} value={form.timezone} onChange={set("timezone")}>
                <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
                <option value="Africa/Accra">Africa/Accra (GMT)</option>
                <option value="Europe/London">Europe/London</option>
                <option value="America/New_York">America/New_York</option>
              </select>
            </div>
            <button className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium">
              Continue
            </button>
          </form>
        )}

        {/* Step 2: Owner account */}
        {step === 2 && (
          <form onSubmit={create} className="space-y-4">
            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Your name (Church Owner)</label>
              <input required className={input} value={form.ownerName} onChange={set("ownerName")} placeholder="Pastor John" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Your email</label>
              <input required type="email" className={input} value={form.ownerEmail} onChange={set("ownerEmail")} placeholder="you@church.org" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password (8+ characters)</label>
              <input required type="password" minLength={8} className={input} value={form.password} onChange={set("password")} placeholder="••••••••" />
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep(1)} className="w-1/3 py-2.5 rounded-lg border border-gray-300 text-gray-700 font-medium">
                Back
              </button>
              <button disabled={busy} className="flex-1 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium disabled:opacity-60">
                {busy ? "Creating…" : "Create church workspace"}
              </button>
            </div>
            <p className="text-xs text-gray-400 text-center">This creates a church staff account, separate from any Pax26 user account.</p>
          </form>
        )}
      </div>
    </div>
  );
}
