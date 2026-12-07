"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { AppProvider, useGlobalContext } from "@/components/Context";
import Footer from "@/components/Footer/Footer";
import Header from "@/components/Header/Header";
import BackgroundFX from "@/components/BackgroundFX";
import LaunchGate from "@/components/LaunchGate/LaunchGate";

// Lazy-load drawer, modal, and mobile nav to keep initial JS bundle ultra-lean
const Sidebar = dynamic(() => import("@/components/Sidebar/Sidebar"), { ssr: false });
const MobileBottomNav = dynamic(() => import("@/components/MobileBottomNav/MobileBottomNav"), { ssr: false });
const SignupPage = dynamic(() => import("@/components/SignupPage/SignupPage"), {
  ssr: false,
  loading: () => null,
});

// Pages staff members are allowed to access
const STAFF_ALLOWED_PATHS = [
  "/dashboard/automations/whatsapp-inbox",
  "/dashboard/automations/whatsapp",
  "/dashboard/my-store",
];

// Inner component so it can access context for theme/pax26
const AppShell = ({ children }) => {
  const { pax26, userData } = useGlobalContext();
  const pathname = usePathname();
  const router = useRouter();

  const isStaff = !!userData?.isStaff;

  // Enforce staff access restrictions — redirect to inbox if on a blocked page
  useEffect(() => {
    if (!isStaff) return;
    if (!userData) return;
    const allowed = STAFF_ALLOWED_PATHS.some(p => pathname.startsWith(p));
    if (!allowed) {
      router.replace("/dashboard/automations/whatsapp-inbox");
    }
  }, [isStaff, pathname, userData, router]);

  const isDashboardRoute = pathname.startsWith("/dashboard") || pathname.startsWith("/fund-wallet") || pathname.startsWith("/transactions") || pathname.startsWith("/profile") || pathname.startsWith("/notifications");
  const isInbox = pathname === "/dashboard/automations/whatsapp-inbox";
  const isStore = pathname.startsWith("/store");
  const isChurch = pathname.startsWith("/church");
  const hideFooter = isDashboardRoute || isInbox || isStore || isChurch;
  const hideHeader = isInbox || isStore || isChurch;

  // Church pages manage their own layout entirely — render children only
  if (isChurch) {
    return <>{children}</>;
  }

  return (
    <LaunchGate>
      {!isStore && <BackgroundFX pax26={pax26} />}
      {!isStore && <SignupPage />}
      <div style={{ position: "relative", zIndex: 1 }}>
        <div className="flex items-start shadow-md justify-start w-full">
          {!isStore && <Sidebar />}
          <div className={`w-full overflow-hidden ${isDashboardRoute && !isInbox ? "pb-28 md:pb-0" : ""}`}>
            {!hideHeader && (
              <div className={isDashboardRoute ? "hidden md:block" : ""}>
                <Header />
              </div>
            )}
            {children}
          </div>
        </div>
        {!hideFooter && <Footer />}
        <MobileBottomNav />
      </div>
    </LaunchGate>
  );
};

export default function ClientWrapper({ children }) {
  return (
    <AppProvider>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}