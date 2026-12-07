"use client";

import { useState } from "react";

export default function ChurchLoginPage() {
  const [form, setForm] = useState({ email: "", password: "", churchSlug: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showSlug, setShowSlug] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/church/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        throw new Error(json.message || "Login failed.");
      }
      window.location.href = "/church/dashboard";
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const inp =
    "w-full px-4 py-3 rounded-xl border border-gray-200 bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-gray-900 text-sm transition";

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
          href="/church/onboard"
          className="text-sm text-blue-600 font-medium hover:underline"
        >
          New church? Register →
        </a>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl shadow-blue-100/50 p-8">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-gray-900">Sign in to your church</h1>
            <p className="text-sm text-gray-500 mt-1">Church workspace · Staff portal</p>
          </div>

          {error && (
            <div className="mb-5 flex gap-2 items-start p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inp}
                placeholder="you@church.org"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
              <input
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className={inp}
                placeholder="••••••••"
              />
            </div>

            {/* Church slug — only shown when needed */}
            {showSlug ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Church URL name
                  <span className="ml-1 font-normal text-gray-400 text-xs">(e.g. graceassembly)</span>
                </label>
                <input
                  value={form.churchSlug}
                  onChange={(e) => setForm({ ...form, churchSlug: e.target.value })}
                  className={inp}
                  placeholder="graceassembly"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowSlug(true)}
                className="text-xs text-gray-400 hover:text-blue-600 transition"
              >
                Staff at multiple churches? Add church name
              </button>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm disabled:opacity-50 transition mt-2"
            >
              {busy ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  Signing in…
                </span>
              ) : (
                "Sign in"
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
