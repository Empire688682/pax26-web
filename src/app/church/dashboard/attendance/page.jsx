"use client";
import { useEffect, useState } from "react";
import { churchApi } from "@/app/church/lib/churchClient";

const WEEKDAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

export default function AttendancePage() {
  const [sessions,   setSessions]   = useState([]);
  const [selected,   setSelected]   = useState("");
  const [date,       setDate]       = useState(new Date().toISOString().split("T")[0]);
  const [records,    setRecords]    = useState([]);
  const [total,      setTotal]      = useState(0);
  const [trend,      setTrend]      = useState([]);
  const [busy,       setBusy]       = useState(false);
  const [flash,      setFlash]      = useState("");
  const [flashType,  setFlashType]  = useState("ok"); // ok | warn
  const [checkForm,  setCheckForm]  = useState({ memberId:"", guestName:"", method:"manual" });
  const [showNew,    setShowNew]    = useState(false);
  const [newSession, setNewSession] = useState({ name:"Sunday Service", weekday:0, startTime:"09:00", endTime:"11:00" });
  const [sessionBusy,setSessionBusy]= useState(false);
  const [sessionErr, setSessionErr] = useState("");

  useEffect(() => {
    churchApi("/attendance/sessions").then(setSessions).catch(()=>{});
    churchApi("/attendance/summary?trend=1&days=30").then(setTrend).catch(()=>{});
  }, []);

  useEffect(() => {
    if (!selected) return;
    churchApi(`/attendance/summary?sessionId=${selected}&date=${date}`)
      .then(d => { setRecords(d?.records || []); setTotal(d?.total || 0); })
      .catch(() => { setRecords([]); setTotal(0); });
  }, [selected, date]);

  const showFlash = (msg, type="ok") => {
    setFlash(msg); setFlashType(type);
    setTimeout(() => setFlash(""), 4000);
  };

  const checkIn = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await churchApi("/attendance/checkin", { method:"POST", body:{ sessionId:selected, date, ...checkForm } });
      if (r?.isDuplicate) showFlash("Already checked in for today", "warn");
      else { showFlash("✓ Checked in"); setCheckForm({ memberId:"", guestName:"", method:"manual" }); }
      churchApi(`/attendance/summary?sessionId=${selected}&date=${date}`)
        .then(d => { setRecords(d?.records || []); setTotal(d?.total || 0); }).catch(()=>{});
    } catch(err){ showFlash("⚠️ "+err.message, "warn"); }
    setBusy(false);
  };

  const createSession = async (e) => {
    e.preventDefault(); setSessionBusy(true); setSessionErr("");
    try {
      await churchApi("/attendance/sessions", { method:"POST", body:newSession });
      const updated = await churchApi("/attendance/sessions");
      setSessions(updated);
      setShowNew(false);
      showFlash(`"${newSession.name}" service created ✓`);
    } catch(err){ setSessionErr(err.message); }
    setSessionBusy(false);
  };

  const inp = "px-3 py-2 rounded-lg border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Attendance</h1>

      {flash && (
        <div className={`p-3 rounded-lg text-sm ${flashType==="warn"?"bg-amber-50 text-amber-800 border border-amber-200":"bg-green-50 text-green-800 border border-green-200"}`}>
          {flash}
        </div>
      )}

      {/* Trend bar chart */}
      {trend.length > 0 && (
        <div className="bg-white rounded-xl p-5 shadow-sm">
          <div className="font-medium text-gray-700 mb-3 text-sm">Attendance — last 30 days</div>
          <div className="flex items-end gap-0.5 h-14">
            {trend.map((t,i)=>{
              const max = Math.max(...trend.map(x=>x.count),1);
              return (
                <div key={i} title={`${t.date}: ${t.count}`}
                  style={{height:`${Math.max((t.count/max)*100,4)}%`}}
                  className="flex-1 bg-blue-500 rounded-sm hover:bg-blue-600 transition cursor-default"/>
              );
            })}
          </div>
          <div className="flex justify-between text-xs text-gray-400 mt-1">
            <span>{trend[0]?.date?.slice(5)}</span>
            <span>{trend[trend.length-1]?.date?.slice(5)}</span>
          </div>
        </div>
      )}

      {/* Service sessions */}
      <div className="bg-white rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="font-medium text-gray-800">Record attendance</div>
          <button onClick={()=>setShowNew(true)} className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50">+ Add service</button>
        </div>

        {sessions.length === 0 ? (
          <div className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4 text-center">
            No service sessions yet.{" "}
            <button onClick={()=>setShowNew(true)} className="text-blue-600 font-medium hover:underline">Create your first service →</button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              <select value={selected} onChange={e=>setSelected(e.target.value)} className={inp}>
                <option value="">— Select service —</option>
                {sessions.map(s=>(
                  <option key={s._id} value={s._id}>{s.name} ({WEEKDAYS[s.weekday??0]}) {s.startTime||""}</option>
                ))}
              </select>
              <input type="date" value={date} onChange={e=>setDate(e.target.value)} className={inp}/>
              {selected && total > 0 && (
                <div className="flex items-center px-3 py-2 rounded-lg bg-blue-50 text-blue-700 text-sm font-semibold">
                  {total} checked in today
                </div>
              )}
            </div>

            {/* Check-in form */}
            {selected && (
              <form onSubmit={checkIn} className="border-t pt-4 space-y-3">
                <div className="text-xs font-medium text-gray-600 uppercase tracking-wide">Quick check-in</div>
                <div className="flex flex-wrap gap-3">
                  <div className="flex-1 min-w-[180px]">
                    <div className="text-xs text-gray-500 mb-1">Member name / ID (optional)</div>
                    <input value={checkForm.memberId} onChange={e=>setCheckForm({...checkForm,memberId:e.target.value})}
                      placeholder="Paste member _id or leave blank" className={`${inp} w-full`}/>
                  </div>
                  <div className="flex-1 min-w-[140px]">
                    <div className="text-xs text-gray-500 mb-1">Walk-in name (if not a member)</div>
                    <input value={checkForm.guestName} onChange={e=>setCheckForm({...checkForm,guestName:e.target.value})}
                      placeholder="e.g. Brother Emeka" className={`${inp} w-full`}/>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Method</div>
                    <select value={checkForm.method} onChange={e=>setCheckForm({...checkForm,method:e.target.value})} className={inp}>
                      <option value="manual">Manual</option>
                      <option value="qr">QR</option>
                      <option value="list">List</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button disabled={busy} className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60">
                      {busy ? "…" : "Check in"}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </>
        )}

        {/* Records */}
        {records.length > 0 && (
          <div className="overflow-auto border rounded-xl">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>{["Name","Method","Time"].map(h=><th key={h} className="px-4 py-2 text-left text-xs text-gray-600 font-medium uppercase tracking-wide">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y">
                {records.map((r,i)=>(
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-4 py-2.5 font-medium text-gray-800">{r.memberId?.fullName||r.guestName||"—"}</td>
                    <td className="px-4 py-2.5 text-gray-500 capitalize">{r.checkinMethod}</td>
                    <td className="px-4 py-2.5 text-gray-500">
                      {r.checkedInAt ? new Date(r.checkedInAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New service modal */}
      {showNew && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">Add service</h2>
              <button onClick={()=>setShowNew(false)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            {sessionErr && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{sessionErr}</div>}
            <form onSubmit={createSession} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Service name *</label>
                <input required value={newSession.name} onChange={e=>setNewSession({...newSession,name:e.target.value})}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Sunday Service"/>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Day</label>
                  <select value={newSession.weekday} onChange={e=>setNewSession({...newSession,weekday:+e.target.value})}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none">
                    {WEEKDAYS.map((d,i)=><option key={i} value={i}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Start time</label>
                  <input type="time" value={newSession.startTime} onChange={e=>setNewSession({...newSession,startTime:e.target.value})}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none"/>
                </div>
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={()=>setShowNew(false)} className="flex-1 py-2 rounded-xl border text-sm">Cancel</button>
                <button disabled={sessionBusy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium disabled:opacity-60">
                  {sessionBusy?"Saving…":"Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
