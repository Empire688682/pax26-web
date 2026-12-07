"use client";
import { useEffect, useState, useCallback } from "react";
import { churchApi } from "@/app/church/lib/churchClient";

export default function DepartmentsPage() {
  const [depts,    setDepts]    = useState([]);
  const [loading,  setLoading]  = useState(false);
  const [showNew,  setShowNew]  = useState(false);
  const [form,     setForm]     = useState({ name:"", description:"" });
  const [busy,     setBusy]     = useState(false);
  const [err,      setErr]      = useState("");
  const [flash,    setFlash]    = useState("");
  const [selected, setSelected] = useState(null);
  const [members,  setMembers]  = useState([]);
  // Member search
  const [search,   setSearch]   = useState("");
  const [results,  setResults]  = useState([]);
  const [searching,setSearching]= useState(false);

  const load = async () => {
    setLoading(true);
    try { setDepts(await churchApi("/departments")); } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const selectDept = async (d) => {
    setSelected(d); setSearch(""); setResults([]);
    try { setMembers(await churchApi(`/departments/${d._id}/members`)); }
    catch { setMembers([]); }
  };

  const searchMembers = useCallback(async (q) => {
    setSearch(q);
    if (!q.trim()) { setResults([]); return; }
    setSearching(true);
    try {
      const r = await churchApi(`/members?q=${encodeURIComponent(q)}&limit=10`);
      setResults(Array.isArray(r) ? r : []);
    } catch { setResults([]); }
    setSearching(false);
  }, []);

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await churchApi("/departments", { method:"POST", body:form });
      setShowNew(false); setForm({ name:"", description:"" });
      setFlash("Department created ✓"); setTimeout(()=>setFlash(""),3000);
      load();
    } catch(err2){ setErr(err2.message); }
    setBusy(false);
  };

  const addMember = async (member) => {
    if (!selected) return;
    try {
      await churchApi(`/departments/${selected._id}/members`, { method:"POST", body:{ memberId: member._id } });
      setSearch(""); setResults([]);
      setMembers(await churchApi(`/departments/${selected._id}/members`));
    } catch(err2){ alert(err2.message); }
  };

  const removeMember = async (memberId) => {
    if (!confirm("Remove this member from the department?")) return;
    try {
      await churchApi(`/departments/${selected._id}/members`, { method:"DELETE", body:{ memberId } });
      setMembers(await churchApi(`/departments/${selected._id}/members`));
    } catch(err2){ alert(err2.message); }
  };

  const inp = "w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Departments</h1>
        <button onClick={()=>setShowNew(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium">+ New</button>
      </div>

      {flash && <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl">{flash}</div>}

      {loading ? <div className="text-gray-400 text-sm">Loading…</div> : (
        <div className="grid md:grid-cols-2 gap-4">
          {/* Department list */}
          <div className="space-y-2">
            {depts.map(d=>(
              <button key={d._id} onClick={()=>selectDept(d)}
                className={`w-full text-left p-4 rounded-xl border-2 transition ${selected?._id===d._id?"border-blue-500 bg-blue-50":"border-gray-200 bg-white hover:border-blue-300"}`}>
                <div className="font-medium text-gray-900">{d.name}</div>
                <div className="text-xs text-gray-500 mt-0.5">{d.memberCount ?? 0} members{d.description ? " · "+d.description.slice(0,40) : ""}</div>
              </button>
            ))}
            {!depts.length && <div className="text-gray-400 text-sm bg-white rounded-xl p-6 text-center">No departments yet. Create one to get started.</div>}
          </div>

          {/* Department member management */}
          {selected && (
            <div className="bg-white rounded-xl p-5 shadow-sm space-y-4">
              <div className="font-semibold text-gray-800">{selected.name}</div>

              {/* Member search */}
              <div className="relative">
                <input
                  value={search}
                  onChange={e=>searchMembers(e.target.value)}
                  placeholder="Search members to add…"
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
                {searching && <div className="absolute right-3 top-2.5 w-4 h-4 border-2 border-gray-200 border-t-blue-500 rounded-full animate-spin"/>}
                {results.length > 0 && (
                  <div className="absolute top-full mt-1 w-full bg-white rounded-xl border border-gray-200 shadow-lg z-10 overflow-hidden">
                    {results.map(m=>(
                      <button key={m._id} onClick={()=>addMember(m)}
                        className="w-full text-left px-3 py-2.5 hover:bg-blue-50 text-sm border-b last:border-0 flex items-center justify-between">
                        <span className="font-medium text-gray-900">{m.fullName}</span>
                        <span className="text-xs text-gray-400">{m.phone||m.email||""}</span>
                      </button>
                    ))}
                  </div>
                )}
                {search && !searching && results.length === 0 && (
                  <div className="absolute top-full mt-1 w-full bg-white rounded-xl border border-gray-200 shadow-lg z-10 px-3 py-2.5 text-sm text-gray-400">No members found.</div>
                )}
              </div>

              {/* Current members */}
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {members.length > 0 ? members.map((m,i)=>(
                  <div key={i} className="flex justify-between items-center py-2 border-b text-sm last:border-0">
                    <div>
                      <span className="font-medium text-gray-800">{m.memberId?.fullName||"—"}</span>
                      <span className="ml-2 text-xs text-gray-400 capitalize">{m.role||"member"}</span>
                    </div>
                    <button onClick={()=>removeMember(String(m.memberId?._id||m.memberId))} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                  </div>
                )) : (
                  <div className="text-gray-400 text-xs py-2">No members yet. Search above to add.</div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* New department modal */}
      {showNew && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-lg">New department</h2>
              <button onClick={()=>setShowNew(false)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            {err && <div className="mb-3 p-2 bg-red-50 text-red-700 text-sm rounded-lg">{err}</div>}
            <form onSubmit={create} className="space-y-3">
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Name *</label>
                <input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} className={inp} placeholder="Choir, Ushering, Media…"/>
              </div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
                <input value={form.description} onChange={e=>setForm({...form,description:e.target.value})} className={inp}/>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setShowNew(false)} className="flex-1 py-2 rounded-xl border text-sm">Cancel</button>
                <button disabled={busy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium disabled:opacity-60">{busy?"Saving…":"Create"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
