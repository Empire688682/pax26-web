"use client";
import { useEffect, useState } from "react";
import { churchApi, fmtDate, fmtDateTime } from "@/app/church/lib/churchClient";

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ title:"", description:"", category:"other", startAt:"", endAt:"", location:"", isPublic:true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [flash, setFlash] = useState("");

  const load = () => churchApi("/events").then(setEvents).catch(()=>{});
  useEffect(()=>{ load(); },[]);

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await churchApi("/events", { method:"POST", body:form });
      setShowNew(false); setForm({ title:"", description:"", category:"other", startAt:"", endAt:"", location:"", isPublic:true });
      setFlash("Event created ✓"); setTimeout(()=>setFlash(""),3000); load();
    } catch(err2){ setErr(err2.message); }
    setBusy(false);
  };

  const inp = "w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Events</h1>
        <button onClick={()=>setShowNew(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">+ New event</button>
      </div>

      {flash && <div className="p-3 bg-green-50 text-green-800 text-sm rounded-lg">{flash}</div>}

      <div className="space-y-3">
        {events.map(ev=>(
          <div key={ev._id} className="bg-white rounded-xl p-5 shadow-sm flex flex-wrap justify-between gap-3">
            <div>
              <div className="font-semibold text-gray-900">{ev.title}</div>
              <div className="text-sm text-gray-500 mt-0.5">{fmtDateTime(ev.startAt)}{ev.location ? " · "+ev.location : ""}</div>
              {ev.description && <div className="text-xs text-gray-400 mt-1 max-w-md">{ev.description.slice(0,80)}</div>}
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ev.isPublic?"bg-green-100 text-green-700":"bg-gray-100 text-gray-600"}`}>{ev.isPublic?"Public":"Private"}</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700 capitalize">{ev.category}</span>
            </div>
          </div>
        ))}
        {!events.length && <div className="bg-white rounded-xl p-8 text-center text-gray-400">No events yet.</div>}
      </div>

      {showNew && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">New event</h2>
              <button onClick={()=>setShowNew(false)}>✕</button>
            </div>
            {err && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{err}</div>}
            <form onSubmit={create} className="space-y-3">
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Title *</label><input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} className={inp}/></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-medium text-gray-600 block mb-1">Start *</label><input required type="datetime-local" value={form.startAt} onChange={e=>setForm({...form,startAt:e.target.value})} className={inp}/></div>
                <div><label className="text-xs font-medium text-gray-600 block mb-1">End</label><input type="datetime-local" value={form.endAt} onChange={e=>setForm({...form,endAt:e.target.value})} className={inp}/></div>
              </div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Location</label><input value={form.location} onChange={e=>setForm({...form,location:e.target.value})} className={inp}/></div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Category</label>
                <select value={form.category} onChange={e=>setForm({...form,category:e.target.value})} className={inp}>
                  {["service","conference","retreat","crusade","youth","other"].map(c=><option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div><label className="text-xs font-medium text-gray-600 block mb-1">Description</label><textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} rows={3} className={inp}/></div>
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.isPublic} onChange={e=>setForm({...form,isPublic:e.target.checked})} className="accent-blue-600"/> Show on public church page</label>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={()=>setShowNew(false)} className="flex-1 py-2 rounded-xl border text-sm">Cancel</button>
                <button disabled={busy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm disabled:opacity-60">{busy?"Saving…":"Create event"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
