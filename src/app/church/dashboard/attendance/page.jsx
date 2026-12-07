"use client";
import { useEffect, useState } from "react";
import { churchApi, fmtDate } from "@/app/church/lib/churchClient";

const WEEKDAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

export default function AttendancePage() {
  const [sessions, setSessions]   = useState([]);
  const [selected, setSelected]   = useState("");
  const [date, setDate]           = useState(new Date().toISOString().split("T")[0]);
  const [records, setRecords]     = useState([]);
  const [total, setTotal]         = useState(0);
  const [trend, setTrend]         = useState([]);
  const [busy, setBusy]           = useState(false);
  const [flash, setFlash]         = useState("");
  const [checkForm, setCheckForm] = useState({ memberId:"", guestName:"", method:"manual" });

  useEffect(() => {
    churchApi("/attendance/sessions").then(setSessions).catch(()=>{});
    churchApi("/attendance/summary?trend=1&days=30").then(setTrend).catch(()=>{});
  }, []);

  const loadSummary = async () => {
    if (!selected) return;
    const data = await churchApi(`/attendance/summary?sessionId=${selected}&date=${date}`);
    setRecords(data.records || []);
    setTotal(data.total || 0);
  };

  useEffect(() => { loadSummary(); }, [selected, date]);

  const checkIn = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await churchApi("/attendance/checkin", { method:"POST", body:{ sessionId:selected, date, ...checkForm } });
      if (r.isDuplicate) { setFlash("⚠️ Already checked in"); }
      else { setFlash("✓ Checked in"); loadSummary(); }
      setCheckForm({ memberId:"", guestName:"", method:"manual" });
    } catch(err){ setFlash("⚠️ "+err.message); }
    setTimeout(()=>setFlash(""), 4000);
    setBusy(false);
  };

  const inp = "px-3 py-2 rounded-lg border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Attendance</h1>

      {/* Trend */}
      {trend.length > 0 && (
        <div className="bg-white rounded-xl p-5 shadow-sm">
          <div className="font-semibold text-gray-700 mb-3 text-sm">Last 30 days</div>
          <div className="flex items-end gap-1 h-16">
            {trend.map((t,i)=>{
              const max = Math.max(...trend.map(x=>x.count),1);
              return <div key={i} title={`${t.date}: ${t.count}`} style={{height:`${(t.count/max)*100}%`}} className="flex-1 bg-blue-400 rounded-sm min-h-[2px]"/>;
            })}
          </div>
          <div className="flex justify-between text-xs text-gray-400 mt-1">
            <span>{trend[0]?.date}</span><span>{trend[trend.length-1]?.date}</span>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="bg-white rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-3">
          <select value={selected} onChange={e=>setSelected(e.target.value)} className={inp}>
            <option value="">— Select service —</option>
            {sessions.map(s=><option key={s._id} value={s._id}>{s.name} ({WEEKDAYS[s.weekday??0]})</option>)}
          </select>
          <input type="date" value={date} onChange={e=>setDate(e.target.value)} className={inp}/>
          {total > 0 && <div className="flex items-center px-3 py-2 rounded-lg bg-blue-50 text-blue-700 text-sm font-semibold">{total} checked in</div>}
        </div>

        {flash && <div className="p-2 rounded-lg bg-green-50 text-green-800 text-sm">{flash}</div>}

        {/* Quick check-in form */}
        {selected && (
          <form onSubmit={checkIn} className="flex flex-wrap gap-2 items-end border-t pt-4">
            <div>
              <div className="text-xs text-gray-500 mb-1">Member ID (optional)</div>
              <input value={checkForm.memberId} onChange={e=>setCheckForm({...checkForm,memberId:e.target.value})} placeholder="Paste member _id" className={`${inp} w-52`}/>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">Guest name (if no member)</div>
              <input value={checkForm.guestName} onChange={e=>setCheckForm({...checkForm,guestName:e.target.value})} placeholder="Walk-in name" className={`${inp} w-40`}/>
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">Method</div>
              <select value={checkForm.method} onChange={e=>setCheckForm({...checkForm,method:e.target.value})} className={inp}>
                <option value="manual">Manual</option>
                <option value="qr">QR</option>
                <option value="list">List</option>
              </select>
            </div>
            <button disabled={busy} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-60">Check in</button>
          </form>
        )}

        {/* Records table */}
        {records.length > 0 && (
          <div className="overflow-auto border rounded-xl">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b"><tr>
                {["Name","Method","Time"].map(h=><th key={h} className="px-4 py-2 text-left text-gray-600 font-medium">{h}</th>)}
              </tr></thead>
              <tbody className="divide-y">
                {records.map((r,i)=>(
                  <tr key={i}>
                    <td className="px-4 py-2">{r.memberId?.fullName||r.guestName||"—"}</td>
                    <td className="px-4 py-2 text-gray-500 capitalize">{r.checkinMethod}</td>
                    <td className="px-4 py-2 text-gray-500">{r.checkedInAt ? new Date(r.checkedInAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
