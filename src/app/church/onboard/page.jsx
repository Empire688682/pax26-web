"use client";

import { useState } from "react";

const TIMEZONES = [
  { value: "Africa/Lagos", label: "Africa/Lagos (WAT — Nigeria)" },
  { value: "Africa/Accra", label: "Africa/Accra (GMT — Ghana)" },
  { value: "Africa/Nairobi", label: "Africa/Nairobi (EAT — Kenya)" },
  { value: "Africa/Johannesburg", label: "Africa/Johannesburg (SAST — SA)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
];

function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
}

export default function ChurchOnboardPage() {
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    churchName: "",
    slug: "",
    timezone: "Africa/Lagos",
    ownerName: "",
    ownerEmail: "",
    password: "",
  });

  const set = (k) => (e) => {
    const val = e.target.value;
    if (k === "churchName") {
      // Auto-generate slug from church name on step 1
      setForm((f) => ({ ...f, churchName: val, slug: slugify(val) }));
    } else if (k === "slug") {
      setForm((f) => ({ ...f, slug: val.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 60) }));
    } else {
      setForm((f) => ({ ...f, [k]: val }));
    }
  };

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/church/v1/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Could not create your church. Please try again.");
      }
      // Hard navigation so the ChurchToken cookie is fully committed before loading dashboard
      window.location.href = "/church/dashboard";
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const inp =
    "w-full px-4 py-3 rounded-xl border border-gray-200 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-gray-900 text-sm transition";

  const stepDots = (
    <div className="flex justify-center gap-2 mb-8">
      {[1, 2].map((s) => (
        <div
          key={s}
          className={`h-2 rounded-full transition-all ${
            step === s ? "w-8 bg-blue-600" : "w-2 bg-gray-200"
          }`}
        />
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 flex flex-col">
      {/* Top bar */}
      <header className="px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
            <span className="text-white text-xs font-bold">P</span>
          </div>
          <span className="font-semibold text-gray-800">Pax26 Church</span>
        </div>
        <a
          href="/church/login"
          className="text-sm text-blue-600 font-medium hover:underline"
        >
          Already have a church? Sign in →
        </a>
      </header>

      {/* Card */}
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl shadow-blue-100/50 p-8">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold text-gray-900">
              {step === 1 ? "Create your church workspace" : "Set up your account"}
            </h1>
            <p className="text-sm text-gray-500 mt-2">
              {step === 1
                ? "Free · 100 members · 100 WhatsApp messages/month"
                : "You'll use this to sign in as church owner"}
            </p>
          </div>

          {stepDots}

          {error && (
            <div className="mb-5 flex gap-2 items-start p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm">
              <span className="mt-0.5">⚠️</span>
              <span>{error}</span>
            </div>
          )}

          {/* ── Step 1 ── */}
          {step === 1 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setError("");
                setStep(2);
              }}
              className="space-y-5"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Church name
                </label>
                <input
                  required
                  className={inp}
                  value={form.churchName}
                  onChange={set("churchName")}
                  placeholder="Grace Assembly"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Church URL
                </label>
                <div className="flex items-center rounded-xl border border-gray-200 bg-gray-50 overflow-hidden focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
                  <span className="px-3 py-3 text-xs text-gray-400 whitespace-nowrap select-none border-r border-gray-200">
                    pax26.com/church/
                  </span>
                  <input
                    required
                    className="flex-1 px-3 py-3 bg-transparent outline-none text-sm text-gray-900"
                    value={form.slug}
                    onChange={set("slug")}
                    placeholder="graceassembly"
                    pattern="[a-z0-9][a-z0-9\-]{1,58}[a-z0-9]"
                    title="3–60 chars: lowercase letters, numbers, hyphens"
                  />
                </div>
                <p className="mt-1 text-xs text-gray-400">
                  Auto-generated from your church name. You can edit it.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Timezone
                </label>
                <select className={inp} value={form.timezone} onChange={set("timezone")}>
                  {TIMEZONES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <button className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm transition">
                Continue →
              </button>
            </form>
          )}

          {/* ── Step 2 ── */}
          {step === 2 && (
            <form onSubmit={create} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Your name
                </label>
                <input
                  required
                  className={inp}
                  value={form.ownerName}
                  onChange={set("ownerName")}
                  placeholder="Pastor John"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Email address
                </label>
                <input
                  required
                  type="email"
                  className={inp}
                  value={form.ownerEmail}
                  onChange={set("ownerEmail")}
                  placeholder="you@church.org"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Password
                  <span className="ml-1 font-normal text-gray-400">(8+ characters)</span>
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  className={inp}
                  value={form.password}
                  onChange={set("password")}
                  placeholder="••••••••"
                />
              </div>

              {/* Summary pill */}
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-blue-50 text-blue-800 text-xs">
                <span>🏠</span>
                <span className="font-medium">{form.churchName || "Your church"}</span>
                <span className="text-blue-400">·</span>
                <span className="font-mono">{form.slug}</span>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="w-1/3 py-3 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition"
                >
                  ← Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm disabled:opacity-50 transition"
                >
                  {busy ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      Creating…
                    </span>
                  ) : (
                    "Create workspace"
                  )}
                </button>
              </div>

              <p className="text-xs text-center text-gray-400">
                This creates a church account separate from any Pax26 user account.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
