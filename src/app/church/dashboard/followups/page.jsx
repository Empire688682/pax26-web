"use client";

import { useEffect, useState } from "react";
import { churchApi, fmtDateTime, statusColor } from "@/app/church/lib/churchClient";

const CHANNELS = ["call", "whatsapp", "visit", "note"];
const OUTCOMES = ["reached", "no_answer", "callback_later", "declined"];

export default function FollowupsPage() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [mine, setMine] = useState(true);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [logFor, setLogFor] = useState(null); // follow-up being logged
  const [form, setForm] = useState({ channel: "call", outcome: "reached", note: "", taskIndex: null });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    const p = new URLSearchParams();
    if (mine) p.set("mine", "true");
    if (overdueOnly) p.set("overdue", "true");
    try { const res = await churchApi(`/followups?${p}`); setData(res); } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, [mine, overdueOnly]);

  const logActivity = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      await churchApi(`/followups/${logFor._id}/activities`, { method: "POST", body: form });
      setLogFor(null);
      setForm({ channel: "call", outcome: "reached", note: "", taskIndex: null });
      load();
    } catch (err) { alert(err.message); }
    setBusy(false);
  };

  const inp = "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">Follow-up</h1>

      <div className="flex gap-5 text-sm text-gray-600">
        <label className="flex items-center gap-2"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My assignments</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} /> Overdue only</label>
      </div>

      {loading ? <div className="text-gray-400 text-sm">Loading…</div> : data.length === 0 ? (
        <div className="bg-white rounded-xl p-8 text-center text-gray-400 shadow-sm">No follow-up assignments. They are created automatically when a visitor is registered.</div>
      ) : (
        <div className="space-y-3">
          {data.map((fu) => {
            const v = fu.visitorId;
            return (
              <div key={fu._id} className={`bg-white rounded-xl p-5 shadow-sm ${fu.isOverdue ? "border-l-4 border-amber-500" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-gray-900">{v?.fullName || "Visitor"}</div>
                    <div className="text-sm text-gray-500">{v?.phone || "no phone"} · {v?.visitCount ?? 1} visit(s)</div>
                  </div>
                  <div className="text-right text-xs">
                    {fu.isOverdue && <span className="inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium mb-1">OVERDUE</span>}
                    <div className="text-gray-400">Next: {fmtDateTime(fu.nextActionAt)}</div>
                  </div>
                  <button onClick={() => setLogFor(fu)} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium">
                    Log contact
                  </button>
                </div>

                {/* Task checklist */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {fu.tasks?.map((t, i) => (
                    <span key={i} className={`px-2.5 py-1 rounded-full text-xs ${t.status === "done" ? "bg-green-100 text-green-800" : t.status === "overdue" ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-600"}`}>
                      {t.label} · {fmtDateTime(t.dueAt)}
                    </span>
                  ))}
                </div>

                {/* Recent activity */}
                {fu.activityLog?.length > 0 && (
                  <div className="mt-4 border-t pt-3 space-y-1.5">
                    {fu.activityLog.slice(-3).reverse().map((a, i) => (
                      <div key={i} className="text-xs text-gray-500 flex gap-2">
                        <span className="font-medium capitalize text-gray-700">{a.channel}</span>
                        <span className="flex-1">{a.note || a.outcome}</span>
                        <span>{fmtDateTime(a.at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Log activity modal */}
      {logFor && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">Log contact — {logFor.visitorId?.fullName}</h2>
              <button onClick={() => setLogFor(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <form onSubmit={logActivity} className="space-y-3">
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Channel</label>
                <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className={inp}>
                  {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Outcome</label>
                <select value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })} className={inp}>
                  {OUTCOMES.map((o) => <option key={o} value={o}>{o.replace("_", " ")}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Complete which task?</label>
                <select value={form.taskIndex ?? ""} onChange={(e) => setForm({ ...form, taskIndex: e.target.value === "" ? null : Number(e.target.value) })} className={inp}>
                  <option value="">None (just a note)</option>
                  {logFor.tasks?.map((t, i) => (
                    <option key={i} value={i} disabled={t.status === "done"}>{t.label} ({t.status})</option>
                  ))}
                </select>
              </div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Note</label>
                <textarea value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inp} rows={3} placeholder="Spoke with…, said…" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setLogFor(null)} className="flex-1 py-2 rounded-lg border border-gray-300 text-sm">Cancel</button>
                <button type="submit" disabled={busy} className="flex-1 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-60">{busy ? "Saving…" : "Save log"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
