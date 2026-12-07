"use client";
import { useEffect, useState } from "react";
import { churchApi } from "@/app/church/lib/churchClient";

export default function DepartmentsPage() {
  const [depts, setDepts]       = useState([]);
  const [loading, setLoading]   = useState(false);
  const [showNew, setShowNew]   = useState(false);
  const [form, setForm]         = useState({ name:"", description:"" });
  const [busy, setBusy]         = useState(false);
  const [err, setErr]           = useState("");
  const [selected, setSelected] = useState(null);
  const [members, setMembers]   = useState([]);
  const [addId, setAddId]       = useState("");

  const load = async () => {
    setLoading(true);
    try { setDepts(await churchApi("/departments")); } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const selectDept = async (d) => {
    setSelected(d);
    setMembers(await churchApi(`/departments/${d._id}/members`).catch(()=>[]));
  };

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await churchApi("/departments", { method:"POST", body:form });
      setShowNew(false); setForm({ name:"", description:"" }); load();
    } catch(err2){ setErr(err2.message); }
    setBusy(false);
  };

  const addMember = async () => {
    if (!addId || !selected) return;
    try {
      await churchApi(`/departments/${selected._id}/members`, { method:"POST", body:{ memberId:addId } });
      setAddId("");
      setMembers(await churchApi(`/departments/${selected._id}/members`));
    } catch(err2){ alert(err2.message); }
  };

  const removeMember = async (memberId) => {
    if (!confirm("Remove this member from the department?")) return;
    await churchApi(`/departments/${selected._id}/members`, { method:"DELETE", body:{ memberId } }).catch(()=>{});
    setMembers(await churchApi(`/departments/${selected._id}/members`));
  };

  const inp = "w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Departments</h1>
        <button onClick={()=>setShowNew(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">+ New</button>
      </div>

      {loading ? <div className="text-gray-400 text-sm">Loading…</div> : (
        <div className="grid md:grid-cols-2 gap-4">
          {/* List */}
          <div className="space-y-2">
            {depts.map(d=>(
              <button key={d._id} onClick={()=>selectDept(d)} className={`w-full text-left p-4 rounded-xl border transition ${selected?._id===d._id?"border-blue-500 bg-blue-50":"border-gray-200 bg-white hover:border-blue-300"}`}>
                <div className="font-medium text-gray-900">{d.name}</div>
                <div className="text-xs text-gray-500 mt-0.5">{d.memberCount ?? 0} members{d.description ? " · "+d.description.slice(0,40) : ""}</div>
              </button>
            ))}
            {!depts.length && <div className="text-gray-400 text-sm bg-white rounded-xl p-6 text-center">No departments yet.</div>}
          </div>

          {/* Detail */}
          {selected && (
            <div className="bg-white rounded-xl p-5 shadow-sm space-y-3">
              <div className="font-semibold text-gray-800">{selected.name} — Members</div>
              <div className="flex gap-2">
                <input value={addId} onChange={e=>setAddId(e.target.value)} placeholder="Member _id" className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-sm outline-none"/>
                <button onClick={addMember} className="px-3 py-2 rounded-lg bg-blue-600 text-white text-sm">Add</button>
              </div>
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {members.map((m,i)=>(
                  <div key={i} className="flex justify-between items-center py-1.5 border-b text-sm">
                    <span>{m.memberId?.fullName||"—"}</span>
                    <button onClick={()=>removeMember(String(m.memberId?._id||m.memberId))} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                  </div>
                ))}
                {!members.length && <div className="text-gray-400 text-xs py-2">No members yet.</div>}
              </div>
            </div>
          )}
        </div>
      )}

      {showNew && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">New department</h2>
              <button onClick={()=>setShowNew(false)}>✕</button>
            </div>
            {err && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{err}</div>}
            <form onSubmit={create} className="space-y-3">
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Name *</label><input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} className={inp}/></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Description</label><input value={form.description} onChange={e=>setForm({...form,description:e.target.value})} className={inp}/></div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setShowNew(false)} className="flex-1 py-2 rounded-xl border text-sm">Cancel</button>
                <button disabled={busy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm disabled:opacity-60">{busy?"Saving…":"Create"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
