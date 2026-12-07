"use client";

import { useEffect, useState } from "react";
import { churchApi, fmtDate, statusColor } from "@/app/church/lib/churchClient";

const STATUSES = ["", "visitor", "new", "active", "inactive", "transferred", "archived"];

export default function MembersPage() {
  const [data, setData] = useState([]);
  const [meta, setMeta] = useState({});
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ fullName: "", phone: "", email: "", status: "new", consentWhatsapp: true });
  const [addErr, setAddErr] = useState("");
  const [addBusy, setAddBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams({ page });
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    try {
      const res = await churchApi(`/members?${params}`);
      setData(res); setMeta({});
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, [q, status, page]);

  const addMember = async (e) => {
    e.preventDefault(); setAddBusy(true); setAddErr("");
    try {
      await churchApi("/members", { method: "POST", body: form });
      setShowAdd(false);
      setForm({ fullName: "", phone: "", email: "", status: "new", consentWhatsapp: true });
      load();
    } catch (err) { setAddErr(err.message); }
    setAddBusy(false);
  };

  const inp = "w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Members</h1>
        <button onClick={() => setShowAdd(true)} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium">
          + Add member
        </button>
      </div>

      <div className="flex gap-3 flex-wrap">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search name, phone, email…" className="px-3 py-2 rounded-lg border border-gray-300 text-sm w-64 outline-none" />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none">
          {STATUSES.map((s) => <option key={s} value={s}>{s || "All statuses"}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-gray-50">
              <tr>{["Name", "Phone", "Email", "Status", "Joined", "WhatsApp"].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-gray-600 font-medium">{h}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y">
              {data.map((m) => (
                <tr key={m._id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{m.fullName}</td>
                  <td className="px-4 py-3 text-gray-600">{m.phone || "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{m.email || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor(m.status)}`}>{m.status}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{fmtDate(m.joinedAt)}</td>
                  <td className="px-4 py-3 text-gray-500">{m.consent?.whatsapp ? "✓" : "—"}</td>
                </tr>
              ))}
              {!data.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No members found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Add member modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">Add member</h2>
              <button onClick={() => setShowAdd(false)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            {addErr && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{addErr}</div>}
            <form onSubmit={addMember} className="space-y-3">
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Full name *</label><input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inp} /></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inp} /></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inp} /></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inp}>
                  {STATUSES.filter(Boolean).map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={form.consentWhatsapp} onChange={(e) => setForm({ ...form, consentWhatsapp: e.target.checked })} />
                Member consents to WhatsApp messages
              </label>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="flex-1 py-2 rounded-lg border border-gray-300 text-sm">Cancel</button>
                <button type="submit" disabled={addBusy} className="flex-1 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-60">{addBusy ? "Saving…" : "Add member"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
