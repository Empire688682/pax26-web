"use client";

import { useState } from "react";
import { useParams } from "next/navigation";

export default function VisitorRegisterPage() {
  const { slug } = useParams();
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    gender: "",
    consentContact: false,
    consentWhatsapp: false,
  });
  const [state, setState] = useState("idle"); // idle | busy | done | error
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setState("busy");
    try {
      const res = await fetch(`/api/church/v1/public/${slug}/visitor-register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, source: "form" }),
      });
      const json = await res.json();
      if (!res.ok || json.success === false) throw new Error(json.message || "Could not register. Please try again.");
      setResult(json.data);
      setState("done");
    } catch (err) {
      setErrorMsg(err.message);
      setState("error");
    }
  };

  const inp = "w-full px-4 py-3 rounded-xl border border-gray-200 bg-white focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 text-sm transition";

  if (state === "done") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-sm text-center space-y-4">
          <div className="text-5xl">🎉</div>
          <h1 className="text-xl font-bold text-gray-900">{result?.isReturning ? "Welcome back!" : "Welcome!"}</h1>
          <p className="text-gray-600 text-sm">{result?.message}</p>
          <p className="text-xs text-gray-400">{result?.churchName}</p>
          <a href={`/church/${slug}`} className="inline-block mt-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">
            Back to church page
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-sm space-y-5">
        <div className="text-center">
          <div className="text-3xl mb-2">🤝</div>
          <h1 className="text-xl font-bold text-gray-900">Visitor Registration</h1>
          <p className="text-sm text-gray-500 mt-1">We're glad you're here. Fill this in quickly.</p>
        </div>

        {state === "error" && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm">{errorMsg}</div>
        )}

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">Full name *</label>
            <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inp} placeholder="John Doe" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">Phone number</label>
            <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inp} placeholder="08012345678" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inp} placeholder="optional" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">Gender</label>
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className={inp}>
              <option value="">Prefer not to say</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.consentContact}
                onChange={(e) => setForm({ ...form, consentContact: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded accent-blue-600"
              />
              <span className="text-xs text-gray-600">I consent to being contacted by this church.</span>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.consentWhatsapp}
                onChange={(e) => setForm({ ...form, consentWhatsapp: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded accent-blue-600"
              />
              <span className="text-xs text-gray-600">I consent to receiving WhatsApp messages from this church.</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={state === "busy"}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm disabled:opacity-50 transition"
          >
            {state === "busy" ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin inline-block" />
                Registering…
              </span>
            ) : "Register my visit"}
          </button>
        </form>

        <p className="text-xs text-center text-gray-400">
          Powered by <a href="https://pax26.com" className="text-blue-500 hover:underline">Pax26 Church</a>
        </p>
      </div>
    </div>
  );
}
