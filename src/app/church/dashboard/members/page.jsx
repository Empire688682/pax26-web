"use client";

import { useEffect, useState, useCallback } from "react";
import { churchApi, fmtDate, statusColor } from "@/app/church/lib/churchClient";

const STATUSES = ["", "visitor", "new", "active", "inactive", "transferred", "archived"];

export default function MembersPage() {
  const [data,     setData]     = useState([]);
  const [total,    setTotal]    = useState(0);
  const [q,        setQ]        = useState("");
  const [status,   setStatus]   = useState("");
  const [page,     setPage]     = useState(1);
  const [loading,  setLoading]  = useState(false);
  const [loadErr,  setLoadErr]  = useState("");
  const [showAdd,  setShowAdd]  = useState(false);
  const [form,     setForm]     = useState({ fullName:"", phone:"", email:"", status:"new", consentWhatsapp:true });
  const [addErr,   setAddErr]   = useState("");
  const [addBusy,  setAddBusy]  = useState(false);
  const [flash,    setFlash]    = useState("");

  const load = useCallback(async () => {
    setLoading(true); setLoadErr("");
    const params = new URLSearchParams({ page });
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    try {
      const items = await churchApi(`/members?${params}`);
      setData(Array.isArray(items) ? items : []);
    } catch (err) {
      setLoadErr(err.message || "Failed to load members.");
      setData([]);
    }
    setLoading(false);
  }, [q, status, page]);

  useEffect(() => { load(); }, [load]);

  const addMember = async (e) => {
    e.preventDefault(); setAddBusy(true); setAddErr("");
    try {
      const res = await churchApi("/members", { method: "POST", body: form });
      setShowAdd(false);
      setForm({ fullName:"", phone:"", email:"", status:"new", consentWhatsapp:true });
      const name = res?.member?.fullName || form.fullName;
      setFlash(`✓ ${name} added`);
      setTimeout(() => setFlash(""), 5000);
      await load();
    } catch (err) {
      setAddErr(err.message || "Could not add member.");
    }
    setAddBusy(false);
  };

  const inp = "w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">
          Members
          {total > 0 && <span className="ml-2 text-lg font-normal text-gray-400">({total})</span>}
        </h1>
        <button onClick={() => setShowAdd(true)} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium">
          + Add member
        </button>
      </div>

      {flash && (
        <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg flex items-center gap-2">
          <span>✅</span> {flash}
        </div>
      )}

      <div className="flex gap-3 flex-wrap">
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder="Search name, phone, email…"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none"
        />
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none"
        >
          {STATUSES.map((s) => <option key={s} value={s}>{s || "All statuses"}</option>)}
        </select>
      </div>

      {loadErr && (
        <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-sm rounded-lg">
          {loadErr} <button onClick={load} className="ml-2 underline">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-gray-400 text-sm py-6">
          <span className="w-4 h-4 border-2 border-gray-200 border-t-indigo-500 rounded-full animate-spin"/>
          Loading members…
        </div>
      ) : data.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm p-10 text-center text-gray-400 text-sm">
          {loadErr ? "Could not load members." : "No members found."}
          {!loadErr && !q && !status && (
            <div className="text-xs mt-1">Add your first member using the button above.</div>
          )}
        </div>
      ) : (
        <>
          {/* ── Desktop table (md+) ── */}
          <div className="hidden md:block bg-white rounded-xl shadow-sm overflow-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-gray-50">
                <tr>
                  {["Name", "Phone", "Email", "Status", "Joined", "WhatsApp"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-gray-600 font-medium text-xs uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.map((m) => (
                  <tr key={m._id} className="hover:bg-gray-50 transition">
                    <td className="px-4 py-3 font-medium text-gray-900">{m.fullName}</td>
                    <td className="px-4 py-3 text-gray-600">{m.phone || "—"}</td>
                    <td className="px-4 py-3 text-gray-600 max-w-[180px] truncate">{m.email || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor(m.status)}`}>{m.status}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{fmtDate(m.joinedAt)}</td>
                    <td className="px-4 py-3 text-gray-500">{m.consent?.whatsapp ? "✓" : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ── Mobile cards (< md) ── */}
          <div className="md:hidden space-y-3">
            {data.map((m) => (
              <div key={m._id} className="bg-white rounded-xl shadow-sm p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-gray-900 text-sm leading-tight">{m.fullName}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${statusColor(m.status)}`}>{m.status}</span>
                </div>
                {m.phone && (
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <span className="text-gray-400">📞</span> {m.phone}
                    {m.consent?.whatsapp && <span className="text-green-500 font-medium">· WhatsApp ✓</span>}
                  </div>
                )}
                {m.email && (
                  <div className="flex items-center gap-2 text-xs text-gray-500 truncate">
                    <span className="text-gray-400">✉</span> {m.email}
                  </div>
                )}
                <div className="text-xs text-gray-400">Joined {fmtDate(m.joinedAt)}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Add member modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">Add member</h2>
              <button onClick={() => setShowAdd(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">✕</button>
            </div>
            {addErr && <div className="mb-3 p-2.5 bg-red-50 text-red-700 text-sm rounded-lg">{addErr}</div>}
            <form onSubmit={addMember} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Full name *</label>
                <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inp} placeholder="Chukwuemeka Obi" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inp} placeholder="08012345678" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inp} placeholder="optional" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inp}>
                  {STATUSES.filter(Boolean).map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.consentWhatsapp}
                  onChange={(e) => setForm({ ...form, consentWhatsapp: e.target.checked })}
                  className="accent-indigo-600 w-4 h-4"
                />
                Member consents to WhatsApp messages
              </label>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="flex-1 py-2.5 rounded-lg border border-gray-300 text-sm text-gray-600">
                  Cancel
                </button>
                <button type="submit" disabled={addBusy} className="flex-1 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-60">
                  {addBusy ? (
                    <span className="flex items-center justify-center gap-1.5">
                      <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin"/>
                      Adding…
                    </span>
                  ) : "Add member"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
