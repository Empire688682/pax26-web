"use client";

/* ================================
   IMPORTS
================================ */
import React, { useContext, useEffect, useRef, useState, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import axios from "axios";
import { toast } from "react-toastify";
import { buildPax26Theme } from "@/app/ults/theme/pax26Theme";

/* ================================
   CONTEXT CREATION
================================ */
const AppContext = React.createContext();

/* ============================
   PROVIDER COMPONENT
================================ */
export const AppProvider = ({ children }) => {

  /* ================================
     NAVIGATION & THEME
  =================================*/
  const router = useRouter();
  const pathname = usePathname();
  const { theme } = useTheme();


  /* ================================
     UI STATES
  =================================*/
  const [isOpen, setIsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pinModal, setPinModal] = useState(false);


  /* ================================
     AUTH STATES
  =================================*/
  const [authType, setAuthType] = useState("register");

  const [data, setData] = useState({
    name: "",
    email: "",
    number: "",
    password: "",
    country: "",
  });



  /* ================================
     USER STATES
  =================================*/
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [transactionHistory, setTransactionHistory] = useState([]);

  const [userWallet, setUserWallet] = useState(0);
  const [userCommission, setUserCommission] = useState(0);
  const [userCashBack, setUserCashBack] = useState(0);

  const [paymentId, setPaymentId] = useState("");

  const [refHostCode, setRefHostCode] = useState(null);

  const [isWhatsappNumberConnected, setIsWhatsappNumberConnected] = useState(false);
  const [aiPlans, setAiPlans] = useState([]);
  const [unreadInboxCount, setUnreadInboxCount] = useState(0);

  /* ================================
     DATA STATES
  =================================*/
  const [dataPlan, setDataPlan] = useState([]);

  const [profitConfig, setProfitConfig] = useState({
    type: "percentage",
    value: 3.5,
  });





  /* ================================
     AUTH FUNCTIONS
  =================================*/

  const openModal = useCallback((type) => {
    if (userData) {
      router.push("/dashboard");
    } else {
      setAuthType(type);
      setAuthModalOpen(true);
      setData({
        name: "",
        email: "",
        number: "",
        password: "",
        country: "",
        provider: "credentials",
      });

    }
  }, [userData, router]);

  const logoutUser = async () => {
    try {
      await axios.get("/api/auth/logout");
      localStorage.clear()
      setIsOpen(false);
      setUserData(null);
      setTransactionHistory([]);
      setUserWallet(0);
      setUserCommission(0);
      window.location.reload();
    } catch (error) {
      console.log("Logout Error:", error);
      toast.error("Something went wrong logging out");
    }
  };


  /* ================================
     USER AUTHENTICATION CHECK
  =================================*/

  const isUserAuthenticated = () => {
    if (typeof window !== "undefined") {
      const storedData = localStorage.getItem("userData");
      if (storedData) {
        const parsedData = JSON.parse(storedData);
        const twentyFourHours = 24 * 60 * 60 * 1000;
        const now = new Date().getTime();
        // Support both 'authTimestamp' and legacy 'timestamp' key
        const loginTime = parsedData.authTimestamp || parsedData.timestamp;
        if (!loginTime || now - loginTime > twentyFourHours) {
          localStorage.clear();
          logoutUser();
        } else {
          setUserData(parsedData);
        }
      } else {
        // No localStorage — user may have arrived via mobile handoff which sets
        // an httpOnly cookie but has no localStorage. Try fetching the profile
        // from the server; if the cookie is valid it will succeed and populate
        // userData correctly with the real plan limits.
        fetchUser();
      }
    }
  };


  /* ================================
     USER DATA FETCHING
  =================================*/

  const getUserRealTimeData = async () => {
    setLoading(true);
    try {
      const res = await axios.get("/api/real-time-data");
      if (res.data.success) {
        setTransactionHistory(res.data.data.transactions);
        setUserWallet(res.data.data.walletBalance);
        setUserCommission(res.data.data.commissionBalance);
        setUserCashBack(res.data.data.cashBackBalance);
      }
    } catch (error) {
      console.log("ERROR:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchUser = async () => {
    try {
      // Check if the current localStorage session is a staff account
      // Staff sessions must not hit /api/user/profile (they have no UserModel record)
      const existingData = localStorage.getItem("userData");
      if (existingData) {
        const parsed = JSON.parse(existingData);
        if (parsed?.isStaff) {
          // Staff profile is already complete — just refresh the timestamp and return
          const refreshed = { ...parsed, authTimestamp: new Date().getTime() };
          setUserData(refreshed);
          localStorage.setItem("userData", JSON.stringify(refreshed));
          return;
        }
      }

      const res = await axios.get("/api/user/profile");
      const profile = res.data?.profile;
      if (profile) {
        // Preserve the existing auth timestamp when refreshing profile data
        let existingTimestamp = null;
        if (existingData) {
          const parsed = JSON.parse(existingData);
          existingTimestamp = parsed.authTimestamp || parsed.timestamp;
        }
        const updatedProfile = {
          ...profile,
          authTimestamp: existingTimestamp || new Date().getTime(),
        };
        setUserData(updatedProfile);
        setIsWhatsappNumberConnected(!!profile?.whatsapp?.connected);
        localStorage.setItem("userData", JSON.stringify(updatedProfile));
      }
    } catch (error) {
      console.log("fetchUser: ", error);
    }
  };

  const fetchUnreadInboxCount = useCallback(async () => {
    if (!userData) return;
    try {
      const res = await axios.get("/api/automations/inbox/conversations");
      if (res.data?.success) {
        const convs = res.data.data || [];
        const totalUnread = convs.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
        setUnreadInboxCount(totalUnread);
      }
    } catch (error) {
      // Ignore
    }
  }, [userData]);

  useEffect(() => {
    if (userData) {
      fetchUnreadInboxCount();
      const interval = setInterval(fetchUnreadInboxCount, 8000);
      window.addEventListener("focus", fetchUnreadInboxCount);
      return () => {
        clearInterval(interval);
        window.removeEventListener("focus", fetchUnreadInboxCount);
      };
    }
  }, [userData, fetchUnreadInboxCount]);

  /* ================================
     MENU HANDLER
  =================================*/

  const toggleMenu = () => setIsOpen(!isOpen);


  /* ================================
     EFFECTS
  =================================*/

  useEffect(() => {
    setData({ name: "", email: "", number: "", password: "", country: "" });

  }, [authType]);

  useEffect(() => {
    isUserAuthenticated();

    // ── Immediate session check on tab focus ───────────────────
    // Catches the case where someone logs in on another device while
    // this tab is in the background. As soon as the user switches back,
    // we ping the server and log them out if the session is invalid.
    const handleVisibilityChange = async () => {
      if (document.visibilityState !== 'visible') return;
      const storedData = localStorage.getItem("userData");
      if (!storedData) return;
      const parsedData = JSON.parse(storedData);
      if (parsedData.isStaff) return;
      try {
        await axios.get("/api/user/profile");
      } catch (err) {
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          localStorage.clear();
          logoutUser();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Re-check session expiry every 60 seconds so users with
    // long-open tabs get forcefully logged out after 24 hours,
    // AND get kicked out immediately if they log in on another device.
    const intervalId = setInterval(async () => {
      if (typeof window !== "undefined") {
        const storedData = localStorage.getItem("userData");
        if (storedData) {
          const parsedData = JSON.parse(storedData);
          const twentyFourHours = 24 * 60 * 60 * 1000;
          const now = new Date().getTime();
          const loginTime = parsedData.authTimestamp || parsedData.timestamp;
          if (!loginTime || now - loginTime > twentyFourHours) {
            clearInterval(intervalId);
            localStorage.clear();
            logoutUser();
            return;
          }

          // ── Single-device check ──────────────────────────────
          // If the server rejects our cookie with 401, another device
          // has logged in and rotated the authTimestamp. Log out.
          if (!parsedData.isStaff) {
            try {
              await axios.get("/api/user/profile");
            } catch (err) {
              if (err?.response?.status === 401 || err?.response?.status === 403) {
                clearInterval(intervalId);
                localStorage.clear();
                logoutUser();
              }
            }
          }
        }
      }
    }, 60 * 1000);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const verifyUserRedirect = async () => {
    if (!userData) return;
    // Never gate public storefront pages — they must remain accessible to everyone
    if (pathname.startsWith("/store")) return;

    // Staff members: skip all verification gates, ClientWrapper handles their routing
    if (userData.isStaff) return;

    // Staff members go directly to inbox — no verification gate
    if (userData.isStaff) {
      if (!pathname.startsWith("/dashboard/automations/whatsapp-inbox") &&
          !pathname.startsWith("/dashboard/automations/whatsapp") &&
          !pathname.startsWith("/dashboard/my-store") &&
          !pathname.startsWith("/orders") &&
          pathname !== "/dashboard") {
        // Allow inbox, orders, contacts — block everything else
        const allowed = [
          "/dashboard/automations/whatsapp-inbox",
          "/dashboard/automations/whatsapp",
          "/dashboard",
        ];
        if (!allowed.some(p => pathname.startsWith(p))) {
          router.push("/dashboard/automations/whatsapp-inbox");
        }
      }
      return;
    }

    if (userData && !userData.userVerify && pathname !== "/verify-user") {
      router.push("/verify-user");
    }
  }

  useEffect(() => {
    verifyUserRedirect();
  }, [userData, pathname, router]);

  useEffect(() => {
    const fetchDataPlan = async () => {
      try {
        const res = await axios.get("/api/data-plan");
        if (res.data.success) {
          setDataPlan(res.data.data);
        }
      } catch (error) {
        console.log("Error:", error);
      }
    };
    fetchDataPlan();
  }, []);

  useEffect(() => {
    const fetchAiPlans = async () => {
      try {
        const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL;
        if (!adminUrl) return;
        const res = await axios.get(`${adminUrl}/plans`);
        const data = res.data;
        const plansList = Array.isArray(data) ? data : (data.data || data.plans || []);
        setAiPlans(plansList);
      } catch (err) {
        console.error("Error fetching AI plans:", err);
      }
    };
    fetchAiPlans();
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedId = localStorage.getItem("ReferralCode");
      const now = new Date().getTime();
      if (storedId) {
        const parsedId = JSON.parse(storedId);
        const expiresAt = Number(parsedId.expireIn);
        if (expiresAt > now) {
          setRefHostCode(parsedId.refCode);
        } else {
          localStorage.removeItem("ReferralCode");
        }
      }
    }
  });


  /* ================================
     THEME / CSS VARIABLES
  =================================*/

  // Initialize with 'light' so SSR matches the new defaultTheme and avoids a dark flash on hydration
  const [pax26, setPax26] = useState(() => buildPax26Theme("light"));

  useEffect(() => {
    if (!theme) return; // wait for next-themes to resolve
    setPax26(buildPax26Theme(theme));
  }, [theme]);


  /* ================================
     PROVIDER VALUE
  =================================*/

  return (
    <AppContext.Provider
      value={{
        isOpen,
        pax26,

        toggleMenu,
        setIsOpen,

        isUserAuthenticated,

        authModalOpen,
        setAuthModalOpen,

        authType,
        setAuthType,

        openModal,

        userData,
        setUserData,

        data,
        setData,

        router,

        logoutUser,

        pinModal,
        setPinModal,

        getUserRealTimeData,

        transactionHistory,
        loading,

        dataPlan,

        userWallet,
        userCommission,
        userCashBack,

        paymentId,
        setPaymentId,

        refHostCode,
        setRefHostCode,

        profitConfig,
        setProfitConfig,

        isWhatsappNumberConnected,
        setIsWhatsappNumberConnected,

        fetchUser,
        aiPlans,
        unreadInboxCount,
        fetchUnreadInboxCount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};


/* ================================
   CUSTOM HOOK
================================ */

export const useGlobalContext = () => {
  return useContext(AppContext);
};

export { AppContext };