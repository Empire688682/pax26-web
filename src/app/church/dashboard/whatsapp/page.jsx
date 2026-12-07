"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { churchApi } from "@/app/church/lib/churchClient";

const META_APP_ID = process.env.NEXT_PUBLIC_META_APP_ID || "";

function loadFBSDK(appId, cb) {
  if (typeof window === "undefined") return;
  if (window.FB) { cb(); return; }
  window.fbAsyncInit = () => {
    window.FB.init({ appId, cookie: true, xfbml: false, version: "v22.0" });
    cb();
  };
  if (!document.getElementById("facebook-jssdk")) {
    const s = document.createElement("script");
    s.id  = "facebook-jssdk";
    s.src = "https://connect.facebook.net/en_US/sdk.js";
    s.async = true;
    document.head.appendChild(s);
  }
}

export default function ChurchWhatsAppPage() {
  const [church,      setChurch]      = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [busy,        setBusy]        = useState(false);
  const [phones,      setPhones]      = useState([]);
  const [session,     setSession]     = useState("");
  const [flash,       setFlash]       = useState("");
  const [err,         setErr]         = useState("");
  const [manualToken, setManualToken] = useState("");
  const [showManual,  setShowManual]  = useState(false);
  const [step,        setStep]        = useState(""); // "validating"|"discovering"|"saving"
  const fbReady = useRef(false);

  const refreshChurch = useCallback(async () => {
    try {
      const d = await churchApi("/church");
      setChurch(d.church);
      return d.church;
    } catch { return null; }
  }, []);

  useEffect(() => {
    refreshChurch().finally(() => setLoading(false));
    if (META_APP_ID) loadFBSDK(META_APP_ID, () => { fbReady.current = true; });
  }, [refreshChurch]);

  const done = async (result) => {
    setStep(""); setBusy(false); setPhones([]); setSession("");
    setManualToken(""); setShowManual(false);

    // Use the whatsapp data returned directly by the API (no race condition)
    if (result?.whatsapp?.connected) {
      setChurch(prev => ({
        ...prev,
        whatsapp: result.whatsapp,
      }));
      setFlash(`✓ ${result.whatsapp.displayPhone} connected to ${church?.name || "your church"}`);
    } else {
      // Fallback: re-fetch from server
      const updated = await refreshChurch();
      if (updated?.whatsapp?.connected) {
        setFlash(`✓ ${updated.whatsapp.displayPhone} connected`);
      } else {
        setFlash("✓ Connected. Please refresh the page to see the connection status.");
      }
    }
  };

  const fail = (msg) => {
    setStep(""); setBusy(false);
    setErr(msg);
  };

  const handleResult = async (result) => {
    if (result.autoConnected) {
      await done(result);
    } else if (result.sessionId) {
      setStep(""); setBusy(false);
      setSession(result.sessionId);
      setPhones(result.phones || []);
    } else {
      fail("Connection returned an unexpected response. Please try again.");
    }
  };

  // ── Method 1: Facebook Login ─────────────────────────────────
  const connectFacebook = () => {
    setErr(""); setFlash("");
    if (!window.FB) {
      setErr("Facebook SDK failed to load. Please use manual token entry below.");
      return;
    }
    setBusy(true);
    setStep("validating");

    // Safety timeout: if FB.login callback never fires (popup blocked, etc.)
    const timeout = setTimeout(() => {
      setBusy(false); setStep("");
      setErr("Facebook login timed out. The popup may have been blocked — please allow popups for pax26.com, then try again.");
    }, 60000);

    window.FB.login(async (response) => {
      clearTimeout(timeout);
      if (response.status !== "connected" || !response.authResponse?.accessToken) {
        setBusy(false); setStep("");
        setErr("Facebook login was cancelled or did not grant the required permissions. Try again.");
        return;
      }
      setStep("discovering");
      try {
        const result = await churchApi("/whatsapp/connect", {
          method: "POST",
          body: { mode: "token", accessToken: response.authResponse.accessToken },
        });
        await handleResult(result);
      } catch (e) {
        fail(e.message || "Connection failed. Please try manual entry.");
      }
    }, { scope: "whatsapp_business_management,whatsapp_business_messaging,business_management" });
  };

  // ── Method 2: Manual token ───────────────────────────────────
  const connectManual = async (e) => {
    e.preventDefault();
    const token = manualToken.trim();
    if (!token) return;
    setErr(""); setFlash(""); setBusy(true); setStep("validating");
    try {
      setStep("discovering");
      const result = await churchApi("/whatsapp/connect", {
        method: "POST",
        body: { mode: "token", accessToken: token },
      });
      await handleResult(result);
    } catch (e) {
      fail(e.message || "Connection failed.");
    }
  };

  // ── Select one of multiple phones ───────────────────────────
  const selectPhone = async (phoneId) => {
    const phone = phones.find(p => p.id === phoneId);
    setBusy(true); setStep("saving"); setErr("");
    try {
      const result = await churchApi("/whatsapp/select", { method: "POST", body: { sessionId: session, phoneId } });
      await done(result);
    } catch (e) {
      fail(e.message);
    }
  };

  // ── Disconnect ───────────────────────────────────────────────
  const disconnect = async () => {
    if (!confirm("Disconnect WhatsApp from this church?")) return;
    setBusy(true); setErr(""); setFlash("");
    try {
      await churchApi("/whatsapp/disconnect", { method: "POST" });
      await refreshChurch();
      setFlash("WhatsApp disconnected.");
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const stepLabel = { validating: "Validating token…", discovering: "Discovering phone numbers…", saving: "Saving connection…" };

  if (loading) return (
    <div className="flex items-center gap-2 text-gray-400 text-sm py-8">
      <span className="w-4 h-4 border-2 border-gray-200 border-t-gray-400 rounded-full animate-spin"/>
      Loading…
    </div>
  );

  const wa        = church?.whatsapp;
  const connected = !!(wa?.connected && wa?.phoneNumberId);

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">WhatsApp</h1>
        <p className="text-sm text-gray-500 mt-1">Connect your church's WhatsApp Business number to send broadcasts, follow-up messages and auto-welcome visitors.</p>
      </div>

      {flash && (
        <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl flex items-center gap-2">
          <span className="text-lg flex-shrink-0">✅</span>
          <span>{flash}</span>
        </div>
      )}
      {err && (
        <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-sm rounded-xl">
          <span className="font-medium">Error: </span>{err}
        </div>
      )}

      {/* Progress indicator */}
      {busy && step && (
        <div className="p-3 bg-blue-50 border border-blue-100 text-blue-700 text-sm rounded-xl flex items-center gap-2">
          <span className="w-4 h-4 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin flex-shrink-0"/>
          {stepLabel[step] || "Processing…"}
        </div>
      )}

      {/* ── CONNECTED ───────────────────────────────────────── */}
      {connected && (
        <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-green-100 flex items-center justify-center text-3xl flex-shrink-0">📱</div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-gray-900 text-xl">{wa.displayPhone}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-bold">● Connected</span>
              </div>
              <div className="text-sm text-gray-500 mt-0.5">Connected to {church.name}</div>
            </div>
          </div>

          <div className="bg-gray-50 rounded-xl p-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
            <div className="text-gray-400">Phone Number ID</div>
            <div className="font-mono text-gray-700 truncate">{wa.phoneNumberId}</div>
            <div className="text-gray-400">WABA ID</div>
            <div className="font-mono text-gray-700 truncate">{wa.wabaId}</div>
            {wa.connectedAt && <>
              <div className="text-gray-400">Connected on</div>
              <div className="text-gray-700">{new Date(wa.connectedAt).toLocaleDateString("en-NG", { day:"numeric", month:"short", year:"numeric" })}</div>
            </>}
          </div>

          <div className="text-sm text-gray-600 space-y-1.5">
            <div className="font-medium text-gray-700 text-xs uppercase tracking-wide">Enabled by this connection</div>
            {["Broadcast messages to consented members", "Auto-welcome when visitors register", "Follow-up reminders via WhatsApp", "Inbound messages from your congregation"].map((t,i)=>(
              <div key={i} className="flex items-center gap-2"><span className="text-green-500">✓</span>{t}</div>
            ))}
          </div>

          <button onClick={disconnect} disabled={busy} className="px-4 py-2 rounded-xl border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 transition disabled:opacity-50">
            {busy ? "Processing…" : "Disconnect"}
          </button>
        </div>
      )}

      {/* ── PHONE PICKER ─────────────────────────────────────── */}
      {!connected && phones.length > 0 && (
        <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
          <div>
            <div className="font-semibold text-gray-900 text-lg">Select your WhatsApp number</div>
            <p className="text-sm text-gray-500 mt-1">Multiple numbers found. Pick the one for {church?.name}:</p>
          </div>
          <div className="space-y-2">
            {phones.map(p=>(
              <button key={p.id} onClick={()=>selectPhone(p.id)} disabled={busy}
                className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-blue-500 hover:bg-blue-50 transition text-left disabled:opacity-50">
                <span className="text-2xl flex-shrink-0">📞</span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-gray-900">{p.display}</div>
                  <div className="text-xs text-gray-400 truncate">{p.name} · WABA {p.wabaId}</div>
                </div>
                <span className={`flex-shrink-0 text-xs px-2 py-0.5 rounded-full font-medium ${p.quality==="GREEN"?"bg-green-100 text-green-700":"bg-yellow-100 text-yellow-700"}`}>{p.quality}</span>
              </button>
            ))}
          </div>
          <button onClick={()=>{setPhones([]);setSession(""); }} className="text-sm text-gray-400 hover:text-gray-600 transition">← Start over</button>
        </div>
      )}

      {/* ── CONNECT FORM ─────────────────────────────────────── */}
      {!connected && phones.length === 0 && (
        <div className="bg-white rounded-2xl p-6 shadow-sm space-y-5">
          <div className="font-semibold text-gray-900 text-lg">Connect a WhatsApp Business number</div>

          <div className="bg-blue-50 rounded-xl p-4 space-y-2 text-sm text-blue-900">
            <div className="font-semibold text-xs uppercase tracking-wide text-blue-700">Before you connect</div>
            {["You need a WhatsApp Business Account (WABA) on Meta", "The number must not be active on personal WhatsApp or another BSP", "You must be an admin on the Meta Business Manager that owns the WABA"].map((t,i)=>(
              <div key={i} className="flex gap-2 items-start"><span className="text-blue-500 flex-shrink-0 mt-0.5">✓</span>{t}</div>
            ))}
          </div>

          {/* Facebook button — only if SDK is configured */}
          {META_APP_ID ? (
            <button onClick={connectFacebook} disabled={busy}
              className="w-full py-3.5 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition">
              {busy ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"/>
                  {stepLabel[step] || "Connecting…"}
                </span>
              ) : (
                <>
                  <svg className="w-5 h-5 fill-white flex-shrink-0" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                  Continue with Facebook (Recommended)
                </>
              )}
            </button>
          ) : (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
              ⚠️ Facebook Login is not configured for this environment. Use manual token entry below.
            </div>
          )}

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-gray-100"/>
            <span className="text-xs text-gray-400 flex-shrink-0">or enter token manually</span>
            <div className="flex-1 h-px bg-gray-100"/>
          </div>

          {/* Manual token form — always visible (not hidden behind a toggle) */}
          <form onSubmit={connectManual} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                WhatsApp access token
              </label>
              <input
                value={manualToken}
                onChange={e=>setManualToken(e.target.value)}
                disabled={busy}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-mono outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                placeholder="EAABsbCS4oBAABO..."
              />
              <p className="text-xs text-gray-400 mt-1">
                Get this from <a href="https://business.facebook.com/" target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">Meta Business Manager</a> → WhatsApp → System Users → Generate Token. Must have <code className="bg-gray-100 px-1 rounded">whatsapp_business_messaging</code> and <code className="bg-gray-100 px-1 rounded">whatsapp_business_management</code> permissions.
              </p>
            </div>
            <button
              disabled={busy || !manualToken.trim()}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm disabled:opacity-50 transition flex items-center justify-center gap-2"
            >
              {busy ? (
                <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"/>{stepLabel[step] || "Connecting…"}</>
              ) : "Connect number"}
            </button>
          </form>

          <p className="text-xs text-gray-400 leading-relaxed">
            Your token is encrypted (AES-256-GCM) before storage. It is never logged or shared with other churches.
            Incoming messages on your church number are handled separately from your Pax26 seller account.
          </p>
        </div>
      )}
    </div>
  );
}
