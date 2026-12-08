"use client";

import { useEffect, useState } from "react";
import { churchApi, fmtDateTime, statusColor } from "@/app/church/lib/churchClient";

export default function BroadcastsPage() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ title: "", body: "", segmentStatus: "active", submit: false });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState("");

  const load = async () => {
    setLoading(true);
    try { const res = await churchApi("/broadcasts"); setData(res); } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      // Build segment filter — omit status key entirely for "all non-archived"
      const segment = form.segmentStatus ? { status: form.segmentStatus } : {};
      await churchApi("/broadcasts", {
        method: "POST",
        body: {
          title: form.title,
          body: form.body,
          segment,
          submit: form.submit,
        },
      });
      setShowNew(false);
      setForm({ title: "", body: "", segmentStatus: "active", submit: false });
      setFlash(form.submit ? "Broadcast created and submitted" : "Draft saved");
      setTimeout(() => setFlash(""), 4000);
      load();
    } catch (err2) { setErr(err2.message); }
    setBusy(false);
  };

  const approve = async (id) => {
    if (!confirm("Approve and send this broadcast now?")) return;
    try {
      const res = await churchApi(`/broadcasts/${id}/approve`, { method: "POST" });
      setFlash(`Sent: ${res.sent ?? 0}, failed: ${res.failed ?? 0}`);
      setTimeout(() => setFlash(""), 5000);
      load();
    } catch (e) { alert(e.message); }
  };

  const inp = "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm outline-none";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Broadcasts</h1>
        <button onClick={() => setShowNew(true)} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">
          + New broadcast
        </button>
      </div>

      {flash && <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg">{flash}</div>}

      <p className="text-xs text-gray-500">
        Messages are sent only to members with WhatsApp consent. Each message consumes your church WhatsApp quota.
      </p>

      {loading ? <div className="text-gray-400 text-sm">Loading…</div> : data.length === 0 ? (
        <div className="bg-white rounded-xl p-8 text-center text-gray-400 shadow-sm">No broadcasts yet.</div>
      ) : (
        <div className="space-y-3">
          {data.map((b) => (
            <div key={b._id} className="bg-white rounded-xl p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-gray-900">{b.title}</div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {b.channel.toUpperCase()} · {b.segment?.recipientCount ?? 0} recipients · created {fmtDateTime(b.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor(b.status === "done" ? "done" : b.status === "pending_approval" ? "pending" : "new")}`}>
                    {b.status.replace("_", " ")}
                  </span>
                  {b.status === "pending_approval" && (
                    <button onClick={() => approve(b._id)} className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-medium">
                      Approve & send
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3 text-sm text-gray-700 bg-gray-50 rounded-lg p-3 line-clamp-3">{b.body}</div>
              {b.status === "done" && (
                <div className="mt-2 text-xs text-gray-500">Sent {b.stats?.sent ?? 0} · Failed {b.stats?.failed ?? 0}</div>
              )}
            </div>
          ))}
        </div>
      )}

      {showNew && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">New broadcast</h2>
              <button onClick={() => setShowNew(false)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            {err && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{err}</div>}
            <form onSubmit={create} className="space-y-3">
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inp} /></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Message *</label>
                <textarea required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className={inp} rows={5} placeholder="Announcement text…" />
              </div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Send to</label>
                <select value={form.segmentStatus} onChange={(e) => setForm({ ...form, segmentStatus: e.target.value })} className={inp}>
                  <option value="active">Active members</option>
                  <option value="new">New members</option>
                  <option value="visitor">Visitors</option>
                  <option value="">All non-archived members</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={form.submit} onChange={(e) => setForm({ ...form, submit: e.target.checked })} />
                Submit for approval (leave unchecked to save as draft)
              </label>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowNew(false)} className="flex-1 py-2 rounded-lg border border-gray-300 text-sm">Cancel</button>
                <button type="submit" disabled={busy} className="flex-1 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-60">{busy ? "Saving…" : form.submit ? "Submit" : "Save draft"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
