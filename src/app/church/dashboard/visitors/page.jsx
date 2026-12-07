"use client";

import { useEffect, useState } from "react";
import { churchApi, fmtDate, fmtDateTime, statusColor } from "@/app/church/lib/churchClient";

export default function VisitorsPage() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [mine, setMine] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ fullName: "", phone: "", email: "", source: "manual", consentContact: false, consentWhatsapp: false });
  const [addErr, setAddErr] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [flash, setFlash] = useState("");

  const load = async () => {
    setLoading(true);
    const p = new URLSearchParams();
    if (mine) p.set("assignedToMe", "true");
    try { const res = await churchApi(`/visitors?${p}`); setData(res); } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, [mine]);

  const register = async (e) => {
    e.preventDefault(); setAddBusy(true); setAddErr("");
    try {
      const res = await churchApi("/visitors", { method: "POST", body: form });
      setShowAdd(false);
      setForm({ fullName: "", phone: "", email: "", source: "manual", consentContact: false, consentWhatsapp: false });
      setFlash(res?.isReturning ? "Returning visitor recorded ✓" : "Visitor registered ✓ Follow-up assigned.");
      setTimeout(() => setFlash(""), 4000);
      load();
    } catch (err) { setAddErr(err.message); }
    setAddBusy(false);
  };

  const convert = async (id) => {
    if (!confirm("Convert this visitor to a member?")) return;
    try {
      await churchApi(`/visitors/${id}/convert`, { method: "POST" });
      setFlash("Converted to member ✓");
      setTimeout(() => setFlash(""), 4000);
      load();
    } catch (err) { alert(err.message); }
  };

  const inp = "w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Visitors</h1>
        <button onClick={() => setShowAdd(true)} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">
          + Register visitor
        </button>
      </div>

      {flash && <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg">{flash}</div>}

      <label className="flex items-center gap-2 text-sm text-gray-600">
        <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
        My assignments only
      </label>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-gray-50">
              <tr>{["Name", "Phone", "First visit", "Visits", "Status", "WA consent", "Actions"].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-gray-600 font-medium">{h}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y">
              {data.map((v) => (
                <tr key={v._id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{v.fullName}</td>
                  <td className="px-4 py-3 text-gray-600">{v.phone || "—"}</td>
                  <td className="px-4 py-3 text-gray-500">{fmtDate(v.firstVisitDate)}</td>
                  <td className="px-4 py-3 text-gray-500">{v.visitCount}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor(v.status)}`}>{v.status}</span>
                  </td>
                  <td className="px-4 py-3">{v.consent?.whatsapp ? "✓" : "—"}</td>
                  <td className="px-4 py-3">
                    {v.status !== "converted" && (
                      <button onClick={() => convert(v._id)} className="text-xs text-indigo-600 hover:underline">Convert →</button>
                    )}
                  </td>
                </tr>
              ))}
              {!data.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No visitors yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">Register visitor</h2>
              <button onClick={() => setShowAdd(false)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            {addErr && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{addErr}</div>}
            <form onSubmit={register} className="space-y-3">
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Full name *</label><input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inp} /></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inp} /></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inp} /></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">How registered</label>
                <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className={inp}>
                  <option value="manual">Manual (staff entry)</option>
                  <option value="form">Digital form</option>
                  <option value="qr">QR code</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={form.consentContact} onChange={(e) => setForm({ ...form, consentContact: e.target.checked })} />
                  Visitor consents to be contacted
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={form.consentWhatsapp} onChange={(e) => setForm({ ...form, consentWhatsapp: e.target.checked })} />
                  Visitor consents to WhatsApp messages
                </label>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="flex-1 py-2 rounded-lg border border-gray-300 text-sm">Cancel</button>
                <button type="submit" disabled={addBusy} className="flex-1 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-60">{addBusy ? "Saving…" : "Register"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
