"use client";
import { useEffect, useState } from "react";
import { churchApi, fmtDate } from "@/app/church/lib/churchClient";

export default function SermonsPage() {
  const [sermons, setSermons] = useState([]);
  const [q, setQ]             = useState("");
  const [showNew, setShowNew] = useState(false);
  const [aiPanel, setAiPanel] = useState(null);
  const [aiResult, setAiResult] = useState(null);
  const [aiBusy, setAiBusy]   = useState(false);
  const [form, setForm]        = useState({ title:"", preacher:"", serviceDate:"", bibleRefs:"", audioUrl:"", videoUrl:"", notes:"", published:false });
  const [busy, setBusy]        = useState(false);
  const [err, setErr]          = useState("");

  const load = () => {
    const p = q ? `?q=${encodeURIComponent(q)}` : "";
    churchApi(`/sermons${p}`).then(setSermons).catch(()=>{});
  };

  useEffect(()=>{ load(); },[q]);

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await churchApi("/sermons", { method:"POST", body:{ ...form, bibleRefs: form.bibleRefs.split(",").map(s=>s.trim()).filter(Boolean) } });
      setShowNew(false); setForm({ title:"", preacher:"", serviceDate:"", bibleRefs:"", audioUrl:"", videoUrl:"", notes:"", published:false }); load();
    } catch(err2){ setErr(err2.message); }
    setBusy(false);
  };

  const aiSummarize = async (sermon) => {
    setAiPanel(sermon); setAiResult(null); setAiBusy(true);
    try {
      const r = await churchApi("/ai", { method:"POST", body:{ purpose:"sermon_summarize", sermonId: sermon._id } });
      setAiResult(r);
    } catch(err2){ setAiResult({ error: err2.message }); }
    setAiBusy(false);
  };

  const inp = "w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Sermon Library</h1>
        <button onClick={()=>setShowNew(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">+ Add sermon</button>
      </div>

      <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search sermons…" className="px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none w-64"/>

      <div className="space-y-3">
        {sermons.map(s=>(
          <div key={s._id} className="bg-white rounded-xl p-5 shadow-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <div className="font-semibold text-gray-900">{s.title}</div>
                <div className="text-sm text-gray-500">{s.preacher || "—"} · {fmtDate(s.serviceDate)}</div>
                {s.bibleRefs?.length > 0 && <div className="text-xs text-blue-600 mt-1">{s.bibleRefs.join(" · ")}</div>}
                {s.summary && <div className="text-xs text-gray-500 mt-1 max-w-xl">{s.summary.slice(0,120)}…</div>}
              </div>
              <div className="flex items-start gap-2">
                {s.published && <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full">Published</span>}
                <button onClick={()=>aiSummarize(s)} className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100">✨ AI summary</button>
              </div>
            </div>
          </div>
        ))}
        {!sermons.length && <div className="bg-white rounded-xl p-8 text-center text-gray-400">No sermons yet.</div>}
      </div>

      {/* Add sermon modal */}
      {showNew && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-screen overflow-y-auto">
            <div className="flex justify-between items-center mb-4"><h2 className="font-bold text-lg">Add sermon</h2><button onClick={()=>setShowNew(false)}>✕</button></div>
            {err && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{err}</div>}
            <form onSubmit={create} className="space-y-3">
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Title *</label><input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} className={inp}/></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Preacher</label><input value={form.preacher} onChange={e=>setForm({...form,preacher:e.target.value})} className={inp}/></div>
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Date *</label><input required type="date" value={form.serviceDate} onChange={e=>setForm({...form,serviceDate:e.target.value})} className={inp}/></div>
              </div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Bible refs (comma-separated)</label><input value={form.bibleRefs} onChange={e=>setForm({...form,bibleRefs:e.target.value})} placeholder="John 3:16, Romans 8:1" className={inp}/></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Audio URL</label><input value={form.audioUrl} onChange={e=>setForm({...form,audioUrl:e.target.value})} className={inp}/></div>
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Video URL</label><input value={form.videoUrl} onChange={e=>setForm({...form,videoUrl:e.target.value})} className={inp}/></div>
              </div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Sermon notes</label><textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} rows={4} className={inp}/></div>
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.published} onChange={e=>setForm({...form,published:e.target.checked})} className="accent-blue-600"/> Publish on church portal</label>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={()=>setShowNew(false)} className="flex-1 py-2 rounded-xl border text-sm">Cancel</button>
                <button disabled={busy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm disabled:opacity-60">{busy?"Saving…":"Add sermon"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI panel */}
      {aiPanel && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex justify-between items-center mb-4"><h2 className="font-bold text-lg">✨ AI Summary — {aiPanel.title}</h2><button onClick={()=>{setAiPanel(null);setAiResult(null);}}>✕</button></div>
            {aiBusy && <div className="flex items-center gap-2 text-sm text-gray-500"><span className="inline-block w-4 h-4 border-2 border-gray-200 border-t-blue-600 rounded-full animate-spin"/>Generating…</div>}
            {aiResult?.error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">{aiResult.error}</div>}
            {aiResult?.summary && (
              <div className="space-y-4">
                <div className="p-4 bg-blue-50 rounded-xl text-sm text-gray-800 leading-relaxed">{aiResult.summary}</div>
                {aiResult.discussionQuestions?.length > 0 && (
                  <div>
                    <div className="text-sm font-semibold text-gray-700 mb-2">Discussion questions</div>
                    <ul className="space-y-1.5">{aiResult.discussionQuestions.map((q,i)=><li key={i} className="text-sm text-gray-600 flex gap-2"><span className="text-blue-500 font-bold">{i+1}.</span>{q}</li>)}</ul>
                  </div>
                )}
                <p className="text-xs text-gray-400">AI-generated · review before sharing · source: {aiResult.source}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
