"use client";

import { useEffect, useState } from "react";
import { churchApi } from "@/app/church/lib/churchClient";

function Stat({ label, value, sub, color = "bg-indigo-50 text-indigo-700" }) {
  return (
    <div className={`rounded-xl p-5 ${color}`}>
      <div className="text-3xl font-bold">{value}</div>
      <div className="text-sm font-medium opacity-80 mt-1">{label}</div>
      {sub && <div className="text-xs opacity-60 mt-0.5">{sub}</div>}
    </div>
  );
}

export default function OverviewPage() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    churchApi("/analytics/overview").then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="p-4 bg-red-50 text-red-700 rounded-lg">{err}</div>;
  if (!data) return <div className="text-gray-400">Loading overview…</div>;

  const q = data.quota?.whatsapp;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Overview</h1>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Total members" value={data.members?.total ?? 0} sub={`${data.members?.active ?? 0} active`} color="bg-blue-50 text-blue-800" />
        <Stat label="Visitors (30 days)" value={data.visitors?.thisMonth ?? 0} sub={`${data.visitors?.total ?? 0} all time`} color="bg-purple-50 text-purple-800" />
        <Stat label="Attendance (30 days)" value={data.attendance?.last30Days ?? 0} sub="check-ins recorded" color="bg-teal-50 text-teal-800" />
        <Stat label="Overdue follow-ups" value={data.visitors?.overdueFollowUps ?? 0} sub={data.visitors?.overdueFollowUps > 0 ? "needs attention" : "all clear"} color="bg-amber-50 text-amber-800" />
        <Stat
          label="WhatsApp quota left"
          value={q?.left == null ? "∞" : q?.left ?? 0}
          sub={q?.limit ? `of ${q.limit}/month` : "unlimited"}
          color="bg-emerald-50 text-emerald-800"
        />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl p-5 shadow-sm">
          <div className="font-semibold text-gray-800 mb-3">Members by status</div>
          <div className="space-y-2 text-sm">
            {Object.entries(data.members || {}).map(([k, v]) => (
              <div key={k} className="flex justify-between text-gray-600">
                <span className="capitalize">{k}</span><span className="font-medium">{v}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white rounded-xl p-5 shadow-sm">
          <div className="font-semibold text-gray-800 mb-3">Communication</div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-gray-600"><span>Broadcasts (30 days)</span><span className="font-medium">{data.communication?.broadcastsThisMonth ?? 0}</span></div>
            <div className="flex justify-between text-gray-600"><span>Messages delivered</span><span className="font-medium">{data.communication?.delivered ?? 0}</span></div>
            <div className="flex justify-between text-gray-600"><span>Total WhatsApp sent</span><span className="font-medium">{data.communication?.whatsappSentTotal ?? 0}</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
