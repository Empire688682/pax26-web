"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { churchApi } from "@/app/church/lib/churchClient";

const NAV = [
  { href: "/church/dashboard", label: "Overview", icon: "🏠" },
  { href: "/church/dashboard/members", label: "Members", icon: "👥" },
  { href: "/church/dashboard/visitors", label: "Visitors", icon: "🤝" },
  { href: "/church/dashboard/followups", label: "Follow-up", icon: "📞" },
  { href: "/church/dashboard/broadcasts", label: "Broadcasts", icon: "📣" },
  { href: "/church/dashboard/settings", label: "Settings", icon: "⚙️" },
];

export default function ChurchDashboardLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [church, setChurch] = useState(null);
  const [staff, setStaff] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Session check + church info
    churchApi("/church")
      .then((data) => {
        setChurch(data.church);
        setReady(true);
      })
      .catch((err) => {
        if (err.status === 401 || err.code === "AUTH_REQUIRED") {
          router.replace("/church/login");
        } else {
          setReady(true);
        }
      });
  }, [router]);

  const logout = async () => {
    await fetch("/api/church/v1/auth/logout", { method: "POST" });
    router.push("/church/login");
  };

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-400">Loading church workspace…</div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-60 bg-blue-950 text-white flex-col">
        <div className="px-5 py-6 border-b border-blue-900">
          <div className="font-bold text-lg">{church?.name || "Pax26 Church"}</div>
          <div className="text-xs text-blue-300 mt-0.5">
            {church?.subscription?.plan === "starter" ? "Starter (Free)" : `${church?.subscription?.plan} plan`}
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV.map(({ href, label, icon }) => (
            <a
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                pathname === href ? "bg-blue-800 text-white" : "text-blue-200 hover:bg-blue-900"
              }`}
            >
              <span>{icon}</span> {label}
            </a>
          ))}
        </nav>
        <button onClick={logout} className="m-3 px-3 py-2 rounded-lg text-sm text-blue-200 hover:bg-blue-900">
          Sign out
        </button>
      </aside>

      {/* Mobile nav */}
      <div className="md:hidden sticky top-0 z-10 bg-blue-950 text-white px-4 py-3 flex items-center justify-between overflow-x-auto">
        <span className="font-bold text-sm whitespace-nowrap">{church?.name || "Church"}</span>
        <div className="flex gap-3 text-xs">
          {NAV.map(({ href, label, icon }) => (
            <a key={href} href={href} className={`whitespace-nowrap ${pathname === href ? "text-white font-bold" : "text-blue-300"}`}>
              {icon}
            </a>
          ))}
        </div>
      </div>

      <main className="md:ml-60 p-4 md:p-8">{children}</main>
    </div>
  );
}
