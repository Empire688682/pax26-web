"use client";

import { useEffect, useState } from "react";
import { churchApi, fmtDateTime, statusColor } from "@/app/church/lib/churchClient";

const STATUS_STYLE = {
  sent:      "bg-blue-50 text-blue-700",
  delivered: "bg-green-50 text-green-700",
  read:      "bg-green-100 text-green-800",
  failed:    "bg-red-50 text-red-700",
  queued:    "bg-gray-100 text-gray-600",
  opted_out: "bg-yellow-50 text-yellow-700",
};

const STATUS_ICON = {
  sent:      "✓",
  delivered: "✓✓",
  read:      "✓✓",
  failed:    "✗",
  queued:    "…",
  opted_out: "⊘",
};

export default function BroadcastsPage() {
  const [data, setData]           = useState([]);
  const [loading, setLoading]     = useState(false);
  const [showNew, setShowNew]     = useState(false);
  const [form, setForm] = useState({ title: "", body: "", templateHeader: "", metaTemplateName: "", metaTemplateComponents: "body", segmentStatus: "active", submit: false });
  const [err, setErr]             = useState("");
  const [busy, setBusy]           = useState(false);
  const [flash, setFlash]         = useState("");
  const [expanded, setExpanded]   = useState(null);       // broadcastId being viewed
  const [recipients, setRecipients] = useState({});       // { [broadcastId]: [] }
  const [loadingRec, setLoadingRec] = useState(false);

  const load = async () => {
    setLoading(true);
    try { const res = await churchApi("/broadcasts"); setData(res); } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const toggleRecipients = async (id) => {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    if (recipients[id]) return; // already loaded
    setLoadingRec(true);
    try {
      const rows = await churchApi(`/broadcasts/${id}/recipients`);
      setRecipients((prev) => ({ ...prev, [id]: rows }));
    } catch (e) {
      setRecipients((prev) => ({ ...prev, [id]: [] }));
    }
    setLoadingRec(false);
  };

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const segment = form.segmentStatus ? { status: form.segmentStatus } : {};
      await churchApi("/broadcasts", {
        method: "POST",
        body: {
          title: form.title,
          body: form.body,
          metaTemplateName: form.metaTemplateName || undefined,
          metaTemplateComponents: form.metaTemplateComponents,
          templateHeader: form.templateHeader || undefined,
          segment,
          submit: form.submit,
        },
      });
      setShowNew(false);
      setForm({ title: "", body: "", templateHeader: "", metaTemplateName: "", metaTemplateComponents: "body", segmentStatus: "active", submit: false });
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
      // Invalidate cached recipients so they reload fresh
      setRecipients((prev) => { const n = { ...prev }; delete n[id]; return n; });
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

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : data.length === 0 ? (
        <div className="bg-white rounded-xl p-8 text-center text-gray-400 shadow-sm">No broadcasts yet.</div>
      ) : (
        <div className="space-y-3">
          {data.map((b) => (
            <div key={b._id} className="bg-white rounded-xl shadow-sm overflow-hidden">
              {/* ── Broadcast header ── */}
              <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-gray-900">{b.title}</div>
                    <div className="text-xs text-gray-400 mt-0.5">
                      {b.channel.toUpperCase()} · {b.segment?.recipientCount ?? 0} recipients · created {fmtDateTime(b.createdAt)}
                      {b.metaTemplateName && <span className="ml-2 px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded font-medium">template: {b.metaTemplateName}</span>}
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

                {/* ── Stats + toggle ── */}
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex gap-4 text-xs text-gray-500">
                    {b.status === "done" || b.status === "sending" ? (
                      <>
                        <span className="text-green-600 font-medium">✓ Sent {b.stats?.sent ?? 0}</span>
                        {(b.stats?.failed ?? 0) > 0 && (
                          <span className="text-red-600 font-medium">✗ Failed {b.stats?.failed ?? 0}</span>
                        )}
                        <span className="text-gray-400">Queued {b.stats?.queued ?? 0}</span>
                      </>
                    ) : null}
                  </div>
                  {(b.status === "done" || b.status === "sending" || b.status === "approved") && (
                    <button
                      onClick={() => toggleRecipients(b._id)}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                    >
                      {expanded === b._id ? "Hide delivery log ▲" : "View delivery log ▼"}
                    </button>
                  )}
                </div>
              </div>

              {/* ── Recipient delivery log ── */}
              {expanded === b._id && (
                <div className="border-t border-gray-100 bg-gray-50 px-5 py-4">
                  <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Delivery log</div>
                  {loadingRec && !recipients[b._id] ? (
                    <div className="text-xs text-gray-400">Loading…</div>
                  ) : !recipients[b._id]?.length ? (
                    <div className="text-xs text-gray-400">No recipient records yet.</div>
                  ) : (
                    <div className="space-y-2">
                      {recipients[b._id].map((r) => (
                        <div key={r._id} className="flex flex-wrap items-start gap-3 text-xs bg-white rounded-lg px-3 py-2 border border-gray-100">
                          {/* Status badge */}
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium text-xs ${STATUS_STYLE[r.status] ?? "bg-gray-100 text-gray-500"}`}>
                            <span>{STATUS_ICON[r.status] ?? "?"}</span>
                            {r.status}
                          </span>
                          {/* Contact */}
                          <div className="flex-1 min-w-0">
                            <span className="font-medium text-gray-800">{r.name}</span>
                            <span className="text-gray-400 ml-2">{r.phone}</span>
                          </div>
                          {/* Error reason */}
                          {r.lastError && (
                            <div className="w-full mt-1 text-red-600 bg-red-50 rounded px-2 py-1">
                              ⚠ {r.lastError}
                            </div>
                          )}
                          {/* Timestamps */}
                          <div className="text-gray-400 whitespace-nowrap">
                            {r.sentAt ? fmtDateTime(r.sentAt) : fmtDateTime(r.updatedAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── New broadcast modal ── */}
      {showNew && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">New broadcast</h2>
              <button onClick={() => setShowNew(false)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            {err && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{err}</div>}
            <form onSubmit={create} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Title *</label>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inp} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Message *</label>
                <textarea required={!form.metaTemplateName} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className={inp} rows={5} placeholder="Announcement text… (sent as {{1}} inside your template)" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Meta template name
                  <span className="ml-1 font-normal text-gray-400">(required for contacts outside 24h window)</span>
                </label>
                <input
                  value={form.metaTemplateName}
                  onChange={(e) => setForm({ ...form, metaTemplateName: e.target.value.toLowerCase().replace(/\s+/g, "_") })}
                  className={inp}
                  placeholder="e.g. church_broadcast  or  hello_world"
                />
                {form.metaTemplateName && (
                  <>
                    <div className="mt-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Template variables</label>
                      <select value={form.metaTemplateComponents} onChange={(e) => setForm({ ...form, metaTemplateComponents: e.target.value })} className={inp}>
                        <option value="body">Body only has &#123;&#123;1&#125;&#125;</option>
                        <option value="header_and_body">Header and body both have &#123;&#123;1&#125;&#125;</option>
                        <option value="none">No variables (fixed template like hello_world)</option>
                      </select>
                    </div>
                    {form.metaTemplateComponents === "header_and_body" && (
                      <div className="mt-2">
                        <label className="block text-xs font-medium text-gray-600 mb-1">
                          Header text <span className="font-normal text-gray-400">(max 60 chars — fills header &#123;&#123;1&#125;&#125;)</span>
                        </label>
                        <input
                          value={form.templateHeader}
                          onChange={(e) => setForm({ ...form, templateHeader: e.target.value })}
                          className={inp}
                          maxLength={60}
                          placeholder="e.g. Church Announcement"
                        />
                      </div>
                    )}
                    <p className="mt-1 text-xs text-indigo-600">
                      {form.metaTemplateComponents === "none"
                        ? "Fixed template — no message body needed."
                        : form.metaTemplateComponents === "header_and_body"
                        ? <>Header &#123;&#123;1&#125;&#125; = header text above · Body &#123;&#123;1&#125;&#125; = message field above.</>
                        : <>Message above fills the body &#123;&#123;1&#125;&#125; variable.</>}
                    </p>
                  </>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Send to</label>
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
                <button type="submit" disabled={busy} className="flex-1 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-60">
                  {busy ? "Saving…" : form.submit ? "Submit" : "Save draft"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
