"use client";
import { useEffect, useState } from "react";
import { churchApi, fmtDate } from "@/app/church/lib/churchClient";

const TABS = ["Prayer Requests", "Pastoral Cases"];

export default function PastoralPage() {
  const [tab, setTab]           = useState(0);
  const [requests, setRequests] = useState([]);
  const [cases, setCases]       = useState([]);
  const [showNew, setShowNew]   = useState(false);
  const [form, setForm]         = useState({ content:"", category:"other", isAnonymous:false, isPublicToPrayerTeam:false });
  const [caseForm, setCaseForm] = useState({ title:"", type:"other" });
  const [busy, setBusy]         = useState(false);
  const [err, setErr]           = useState("");

  useEffect(()=>{
    churchApi("/pastoral/prayer-requests").then(setRequests).catch(()=>{});
    churchApi("/pastoral/cases").then(setCases).catch(()=>{});
  },[]);

  const createRequest = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await churchApi("/pastoral/prayer-requests", { method:"POST", body:form });
      setShowNew(false); setForm({ content:"", category:"other", isAnonymous:false, isPublicToPrayerTeam:false });
      churchApi("/pastoral/prayer-requests").then(setRequests);
    } catch(err2){ setErr(err2.message); }
    setBusy(false);
  };

  const createCase = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await churchApi("/pastoral/cases", { method:"POST", body:caseForm });
      setShowNew(false); setCaseForm({ title:"", type:"other" });
      churchApi("/pastoral/cases").then(setCases);
    } catch(err2){ setErr(err2.message); }
    setBusy(false);
  };

  const inp = "w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500";

  const statusBadge = (s) => ({
    open:"bg-yellow-100 text-yellow-800", praying:"bg-blue-100 text-blue-800",
    answered:"bg-green-100 text-green-800", active:"bg-orange-100 text-orange-800",
    resolved:"bg-green-100 text-green-800", closed:"bg-gray-100 text-gray-600",
  }[s]||"bg-gray-100 text-gray-600");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Pastoral Care</h1>
        <button onClick={()=>setShowNew(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">+ New</button>
      </div>

      <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700">
        🔒 This section is confidential. All access is audit-logged. Never share pastoral records outside the pastoral team.
      </div>

      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
        {TABS.map((t,i)=><button key={t} onClick={()=>setTab(i)} className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${tab===i?"bg-white shadow text-gray-900":"text-gray-500"}`}>{t}</button>)}
      </div>

      {tab===0 && (
        <div className="space-y-3">
          {requests.map(r=>(
            <div key={r._id} className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium mr-2 capitalize ${statusBadge(r.status)}`}>{r.status}</span>
                  <span className="text-xs text-gray-400 capitalize">{r.category}</span>
                  {r.isAnonymous && <span className="ml-2 text-xs text-gray-400">Anonymous</span>}
                </div>
                <span className="text-xs text-gray-400 whitespace-nowrap">{fmtDate(r.createdAt)}</span>
              </div>
              <p className="text-sm text-gray-700 mt-2 leading-relaxed">{r.content}</p>
            </div>
          ))}
          {!requests.length && <div className="bg-white rounded-xl p-8 text-center text-gray-400">No prayer requests.</div>}
        </div>
      )}

      {tab===1 && (
        <div className="space-y-3">
          {cases.map(c=>(
            <div key={c._id} className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <div className="font-medium text-gray-900">{c.title}</div>
                  <div className="text-xs text-gray-500 mt-0.5 capitalize">{c.type}{c.subjectId ? " · "+c.subjectId.fullName : ""}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(c.status)}`}>{c.status}</span>
              </div>
            </div>
          ))}
          {!cases.length && <div className="bg-white rounded-xl p-8 text-center text-gray-400">No pastoral cases.</div>}
        </div>
      )}

      {/* Modal */}
      {showNew && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">{tab===0?"New prayer request":"New pastoral case"}</h2>
              <button onClick={()=>setShowNew(false)}>✕</button>
            </div>
            {err && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{err}</div>}

            {tab===0 ? (
              <form onSubmit={createRequest} className="space-y-3">
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Category</label>
                  <select value={form.category} onChange={e=>setForm({...form,category:e.target.value})} className={inp}>
                    {["healing","family","finances","guidance","thanksgiving","other"].map(c=><option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Prayer request *</label><textarea required rows={4} value={form.content} onChange={e=>setForm({...form,content:e.target.value})} className={inp}/></div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" className="accent-blue-600" checked={form.isAnonymous} onChange={e=>setForm({...form,isAnonymous:e.target.checked})}/>Record as anonymous</label>
                  <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" className="accent-blue-600" checked={form.isPublicToPrayerTeam} onChange={e=>setForm({...form,isPublicToPrayerTeam:e.target.checked})}/>Share with prayer team</label>
                </div>
                <div className="flex gap-3"><button type="button" onClick={()=>setShowNew(false)} className="flex-1 py-2 rounded-xl border text-sm">Cancel</button><button disabled={busy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm disabled:opacity-60">{busy?"Saving…":"Submit"}</button></div>
              </form>
            ):(
              <form onSubmit={createCase} className="space-y-3">
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Title *</label><input required value={caseForm.title} onChange={e=>setCaseForm({...caseForm,title:e.target.value})} className={inp}/></div>
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Type</label>
                  <select value={caseForm.type} onChange={e=>setCaseForm({...caseForm,type:e.target.value})} className={inp}>
                    {["prayer","welfare","counselling","bereavement","other"].map(t=><option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="flex gap-3"><button type="button" onClick={()=>setShowNew(false)} className="flex-1 py-2 rounded-xl border text-sm">Cancel</button><button disabled={busy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm disabled:opacity-60">{busy?"Saving…":"Create case"}</button></div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
