"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";

const NAV = [
  { href: "/church/dashboard",             label: "Overview",    icon: "📊" },
  { href: "/church/dashboard/members",     label: "Members",     icon: "👥" },
  { href: "/church/dashboard/visitors",    label: "Visitors",    icon: "🤝" },
  { href: "/church/dashboard/followups",   label: "Follow-up",   icon: "📞" },
  { href: "/church/dashboard/inbox",       label: "Inbox",       icon: "💬" },
  { href: "/church/dashboard/attendance",  label: "Attendance",  icon: "✅" },
  { href: "/church/dashboard/departments", label: "Departments", icon: "🏢" },
  { href: "/church/dashboard/events",      label: "Events",      icon: "📅" },
  { href: "/church/dashboard/broadcasts",  label: "Broadcasts",  icon: "📣" },
  { href: "/church/dashboard/whatsapp",    label: "WhatsApp",    icon: "📱" },
  { href: "/church/dashboard/sermons",     label: "Sermons",     icon: "📖" },
  { href: "/church/dashboard/pastoral",    label: "Pastoral",    icon: "🙏" },
  { href: "/church/dashboard/ai",          label: "AI Assistant",icon: "✨" },
  { href: "/church/dashboard/billing",     label: "Billing",     icon: "💳" },
  { href: "/church/dashboard/settings",    label: "Settings",    icon: "⚙️"  },
];

export default function ChurchDashboardLayout({ children }) {
  const router   = useRouter();
  const pathname = usePathname();
  const [church, setChurch]   = useState(null);
  const [ready,  setReady]    = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    fetch("/api/church/v1/church", { credentials: "include" })
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setChurch(json.data?.church);
        } else {
          router.replace("/church/login");
        }
      })
      .catch(() => router.replace("/church/login"))
      .finally(() => setReady(true));
  }, [router]);

  // Close mobile menu on route change
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  const logout = async () => {
    await fetch("/api/church/v1/auth/logout", { method: "POST", credentials: "include" });
    window.location.href = "/church/login";
  };

  if (!ready) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="inline-block w-8 h-8 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-sm text-gray-500">Loading church workspace…</p>
        </div>
      </div>
    );
  }

  const planLabel =
    church?.subscription?.plan === "starter"
      ? "Starter (Free)"
      : church?.subscription?.plan ?? "Starter";

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Church identity */}
      <div className="px-5 pt-6 pb-5 border-b border-blue-900/50">
        <div className="w-10 h-10 rounded-xl bg-blue-500 flex items-center justify-center mb-3">
          <span className="text-white font-bold text-lg">
            {(church?.name || "C")[0].toUpperCase()}
          </span>
        </div>
        <div className="font-semibold text-white text-sm leading-tight">
          {church?.name || "Church"}
        </div>
        <div className="text-xs text-blue-300 mt-0.5">{planLabel}</div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {NAV.map(({ href, label, icon }) => {
          const active = pathname === href;
          return (
            <a
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                active
                  ? "bg-blue-600 text-white"
                  : "text-blue-200 hover:bg-blue-800/60 hover:text-white"
              }`}
            >
              <span className="text-base w-5 text-center">{icon}</span>
              {label}
            </a>
          );
        })}
      </nav>

      {/* Sign out */}
      <div className="px-3 pb-5 pt-2 border-t border-blue-900/50">
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-blue-300 hover:bg-blue-800/60 hover:text-white transition-colors"
        >
          <span className="text-base w-5 text-center">🚪</span>
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* ── Desktop sidebar (always visible ≥ md) ── */}
      <aside className="hidden md:flex w-56 flex-shrink-0 flex-col bg-blue-950 min-h-screen">
        <SidebarContent />
      </aside>

      {/* ── Mobile overlay sidebar ── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-56 bg-blue-950 flex flex-col md:hidden transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <SidebarContent />
      </aside>

      {/* ── Main content area ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile top bar */}
        <header className="md:hidden sticky top-0 z-30 bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-3">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 transition"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="font-semibold text-gray-800 text-sm truncate">
            {church?.name || "Church"}
          </span>
          <span className="ml-auto text-xs text-gray-400">{planLabel}</span>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 md:p-8 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
