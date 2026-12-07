"use client";
import { useState } from "react";
import { churchApi } from "@/app/church/lib/churchClient";

const PURPOSES = [
  { key:"followup_draft",     label:"Follow-up message",    desc:"Draft a WhatsApp message for a visitor",           icon:"📞" },
  { key:"announcement_draft", label:"Announcement",          desc:"Draft a church announcement or broadcast",          icon:"📣" },
  { key:"sermon_summarize",   label:"Sermon summary",        desc:"Summarize a sermon and get discussion questions",   icon:"📖" },
  { key:"bible_study",        label:"Bible study questions", desc:"Generate discussion questions for a Bible passage", icon:"✝️" },
];

export default function ChurchAIPage() {
  const [purpose, setPurpose] = useState(null);
  const [fields, setFields]   = useState({});
  const [result, setResult]   = useState(null);
  const [busy, setBusy]       = useState(false);
  const [err, setErr]         = useState("");

  const run = async (e) => {
    e.preventDefault(); setBusy(true); setErr(""); setResult(null);
    try {
      const r = await churchApi("/ai", { method:"POST", body:{ purpose: purpose.key, ...fields } });
      setResult(r);
    } catch(err2){ setErr(err2.message); }
    setBusy(false);
  };

  const inp = "w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-indigo-500";

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">AI Assistant</h1>
        <p className="text-sm text-gray-500 mt-1">AI drafts only — always review before using. No message is sent automatically.</p>
      </div>

      {/* Purpose picker */}
      {!purpose ? (
        <div className="grid sm:grid-cols-2 gap-3">
          {PURPOSES.map(p=>(
            <button key={p.key} onClick={()=>{ setPurpose(p); setFields({}); setResult(null); }} className="text-left p-5 bg-white rounded-2xl shadow-sm hover:shadow-md border border-transparent hover:border-indigo-200 transition space-y-1.5">
              <div className="text-2xl">{p.icon}</div>
              <div className="font-semibold text-gray-900 text-sm">{p.label}</div>
              <div className="text-xs text-gray-500 leading-relaxed">{p.desc}</div>
            </button>
          ))}
        </div>
      ):(
        <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{purpose.icon}</span>
            <div>
              <div className="font-semibold text-gray-900">{purpose.label}</div>
              <button onClick={()=>{ setPurpose(null); setResult(null); }} className="text-xs text-indigo-500 hover:underline">← Change</button>
            </div>
          </div>

          {err && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-xl">{err}</div>}

          <form onSubmit={run} className="space-y-3">
            {purpose.key==="followup_draft" && <>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Visitor name *</label><input required value={fields.visitorName||""} onChange={e=>setFields({...fields,visitorName:e.target.value})} placeholder="Brother Emeka" className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Number of visits</label><input type="number" min={1} value={fields.visitCount||1} onChange={e=>setFields({...fields,visitCount:+e.target.value})} className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Officer name</label><input value={fields.officerName||""} onChange={e=>setFields({...fields,officerName:e.target.value})} placeholder="Sister Grace" className={inp}/></div>
            </>}

            {purpose.key==="announcement_draft" && <>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Topic *</label><input required value={fields.topic||""} onChange={e=>setFields({...fields,topic:e.target.value})} placeholder="Sunday service change of venue" className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Details</label><textarea value={fields.details||""} onChange={e=>setFields({...fields,details:e.target.value})} rows={3} placeholder="This Sunday service will be held at…" className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Channel</label><select value={fields.channel||"WhatsApp"} onChange={e=>setFields({...fields,channel:e.target.value})} className={inp}><option>WhatsApp</option><option>Email</option><option>SMS</option></select></div>
            </>}

            {purpose.key==="sermon_summarize" && <>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Sermon title *</label><input required value={fields.title||""} onChange={e=>setFields({...fields,title:e.target.value})} className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Preacher</label><input value={fields.preacher||""} onChange={e=>setFields({...fields,preacher:e.target.value})} className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Bible refs (comma-separated)</label><input value={fields.bibleRefs||""} onChange={e=>setFields({...fields,bibleRefs:e.target.value.split(",").map(s=>s.trim()).filter(Boolean)})} placeholder="John 3:16, Psalm 23" className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Sermon notes or transcript</label><textarea required value={fields.notes||""} onChange={e=>setFields({...fields,notes:e.target.value})} rows={6} placeholder="Paste sermon notes here…" className={inp}/></div>
            </>}

            {purpose.key==="bible_study" && <>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Bible passage *</label><input required value={fields.passage||""} onChange={e=>setFields({...fields,passage:e.target.value})} placeholder="John 15:1-17" className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Theme (optional)</label><input value={fields.theme||""} onChange={e=>setFields({...fields,theme:e.target.value})} placeholder="Abiding in Christ" className={inp}/></div>
            </>}

            <button disabled={busy} className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm disabled:opacity-50 transition">
              {busy ? <span className="flex items-center justify-center gap-2"><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin inline-block"/>Generating…</span> : "Generate ✨"}
            </button>
          </form>

          {/* Result */}
          {result && (
            <div className="border-t pt-4 space-y-3">
              {result.requiresHumanApproval && (
                <div className="flex gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                  <span>⚠️</span> Review this draft before using. AI output is not sent automatically.
                </div>
              )}
              {result.draft && <div className="p-4 bg-gray-50 rounded-xl text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">{result.draft}</div>}
              {result.summary && <div className="p-4 bg-blue-50 rounded-xl text-sm text-gray-800 leading-relaxed">{result.summary}</div>}
              {result.discussionQuestions?.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-gray-600 mb-2">Discussion questions</div>
                  <ul className="space-y-1.5">{result.discussionQuestions.map((q,i)=><li key={i} className="text-sm text-gray-700 flex gap-2"><span className="text-indigo-500 font-bold">{i+1}.</span>{q}</li>)}</ul>
                </div>
              )}
              {result.questions?.length > 0 && (
                <ul className="space-y-1.5">{result.questions.map((q,i)=><li key={i} className="text-sm text-gray-700 flex gap-2"><span className="text-indigo-500 font-bold">{i+1}.</span>{q}</li>)}</ul>
              )}
              <button onClick={()=>{ if(result.draft){navigator.clipboard.writeText(result.draft).catch(()=>{}); } if(result.summary){navigator.clipboard.writeText(result.summary).catch(()=>{}); }}} className="text-xs text-indigo-600 hover:underline">Copy to clipboard</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
