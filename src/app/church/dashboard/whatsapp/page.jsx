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
    const s   = document.createElement("script");
    s.id      = "facebook-jssdk";
    s.src     = "https://connect.facebook.net/en_US/sdk.js";
    s.async   = true;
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
  const fbReady = useRef(false);

  // Always fetch the latest church state from the server
  const refreshChurch = useCallback(async () => {
    try {
      const d = await churchApi("/church");
      setChurch(d.church);
    } catch {}
  }, []);

  useEffect(() => {
    refreshChurch().finally(() => setLoading(false));
    if (META_APP_ID) loadFBSDK(META_APP_ID, () => { fbReady.current = true; });
  }, [refreshChurch]);

  const onSuccess = async (phone) => {
    setPhones([]); setSession(""); setBusy(false);
    setFlash(`✓ ${phone?.display || "Number"} connected successfully!`);
    // Re-fetch church from server so the UI reflects the saved state
    await refreshChurch();
  };

  const handleConnectResult = async (result) => {
    if (result.autoConnected) {
      await onSuccess(result.phone);
    } else if (result.sessionId) {
      setBusy(false);
      setSession(result.sessionId);
      setPhones(result.phones || []);
    } else {
      setBusy(false);
    }
  };

  // ── Method 1: Facebook Login ─────────────────────────────────
  const connectEmbedded = () => {
    if (!fbReady.current) {
      setErr("Facebook SDK not ready. Use manual token entry below.");
      return;
    }
    setErr(""); setFlash(""); setBusy(true);
    window.FB.login(async (response) => {
      if (response.status !== "connected") {
        setBusy(false);
        setErr("Facebook login was cancelled or failed. Try again or use manual token entry.");
        return;
      }
      try {
        const result = await churchApi("/whatsapp/connect", {
          method: "POST",
          body: { mode: "token", accessToken: response.authResponse.accessToken },
        });
        await handleConnectResult(result);
      } catch (e) {
        setBusy(false);
        setErr(e.message);
      }
    }, { scope: "whatsapp_business_management,whatsapp_business_messaging,business_management" });
  };

  // ── Method 2: Manual token ───────────────────────────────────
  const connectManual = async (e) => {
    e.preventDefault();
    if (!manualToken.trim()) return;
    setErr(""); setFlash(""); setBusy(true);
    try {
      const result = await churchApi("/whatsapp/connect", {
        method: "POST",
        body: { mode: "token", accessToken: manualToken.trim() },
      });
      await handleConnectResult(result);
      setManualToken(""); setShowManual(false);
    } catch (e) {
      setBusy(false);
      setErr(e.message);
    }
  };

  // ── Select phone ─────────────────────────────────────────────
  const selectPhone = async (phoneId) => {
    setBusy(true); setErr("");
    const phone = phones.find(p => p.id === phoneId);
    try {
      await churchApi("/whatsapp/select", { method: "POST", body: { sessionId: session, phoneId } });
      await onSuccess(phone);
    } catch (e) {
      setBusy(false);
      setErr(e.message);
    }
  };

  // ── Disconnect ───────────────────────────────────────────────
  const disconnect = async () => {
    if (!confirm("Disconnect WhatsApp from this church? Members will no longer receive WhatsApp messages.")) return;
    setBusy(true); setErr("");
    try {
      await churchApi("/whatsapp/disconnect", { method: "POST" });
      setFlash("WhatsApp disconnected.");
      await refreshChurch();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 text-sm">
        <span className="w-4 h-4 border-2 border-gray-200 border-t-gray-500 rounded-full animate-spin inline-block"/>
        Loading…
      </div>
    );
  }

  const wa = church?.whatsapp;
  const connected = !!(wa?.connected && wa?.phoneNumberId);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">WhatsApp</h1>
        <p className="text-sm text-gray-500 mt-1">
          Connect your church's WhatsApp Business number to send broadcasts, follow-up messages and auto-welcome visitors.
        </p>
      </div>

      {flash && (
        <div className="p-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-xl flex items-center gap-2">
          <span>✅</span> {flash}
        </div>
      )}
      {err && (
        <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-sm rounded-xl">
          {err}
        </div>
      )}

      {/* ── CONNECTED STATE ────────────────────────────────── */}
      {connected && (
        <div className="bg-white rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-green-100 flex items-center justify-center text-3xl flex-shrink-0">📱</div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-gray-900 text-lg">{wa.displayPhone}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-semibold">Connected</span>
              </div>
              <div className="text-sm text-gray-500 mt-0.5">{church.name}</div>
            </div>
          </div>

          <div className="bg-gray-50 rounded-xl p-4 space-y-2">
            <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Connection details</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <div className="text-gray-400">Phone Number ID</div>
              <div className="font-mono text-gray-700 truncate">{wa.phoneNumberId}</div>
              <div className="text-gray-400">WABA ID</div>
              <div className="font-mono text-gray-700 truncate">{wa.wabaId}</div>
              {wa.connectedAt && <>
                <div className="text-gray-400">Connected on</div>
                <div className="text-gray-700">{new Date(wa.connectedAt).toLocaleDateString("en-NG", { day:"numeric", month:"short", year:"numeric" })}</div>
              </>}
            </div>
          </div>

          <div className="text-sm text-gray-600 space-y-1">
            <div className="font-medium text-gray-700 mb-1">What this enables:</div>
            <div className="flex items-center gap-2">✦ <span>Broadcast messages to consented members</span></div>
            <div className="flex items-center gap-2">✦ <span>Auto-welcome when visitors register</span></div>
            <div className="flex items-center gap-2">✦ <span>Follow-up reminders via WhatsApp</span></div>
            <div className="flex items-center gap-2">✦ <span>Inbound messages from your congregation</span></div>
          </div>

          <button
            onClick={disconnect}
            disabled={busy}
            className="px-4 py-2 rounded-xl border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 transition disabled:opacity-50"
          >
            {busy ? "Processing…" : "Disconnect WhatsApp"}
          </button>
        </div>
      )}

      {/* ── PHONE PICKER ───────────────────────────────────── */}
      {!connected && phones.length > 0 && (
        <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
          <div className="font-semibold text-gray-900 text-lg">Select your WhatsApp number</div>
          <p className="text-sm text-gray-500">Multiple numbers were found on your Meta account. Pick the one for this church:</p>
          <div className="space-y-2">
            {phones.map(p => (
              <button
                key={p.id}
                onClick={() => selectPhone(p.id)}
                disabled={busy}
                className="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-gray-200 hover:border-blue-500 hover:bg-blue-50 transition text-left disabled:opacity-50"
              >
                <span className="text-2xl">📞</span>
                <div>
                  <div className="font-semibold text-gray-900">{p.display}</div>
                  <div className="text-xs text-gray-400">{p.name} · WABA {p.wabaId}</div>
                </div>
                <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${p.quality === "GREEN" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>
                  {p.quality}
                </span>
              </button>
            ))}
          </div>
          <button onClick={() => { setPhones([]); setSession(""); }} className="text-sm text-gray-400 hover:text-gray-600">
            ← Start over
          </button>
        </div>
      )}

      {/* ── CONNECT FORM ───────────────────────────────────── */}
      {!connected && phones.length === 0 && (
        <div className="bg-white rounded-2xl p-6 shadow-sm space-y-5">
          <div className="font-semibold text-gray-900 text-lg">Connect a WhatsApp Business number</div>

          <div className="bg-blue-50 rounded-xl p-4 space-y-2 text-sm text-gray-700">
            <div className="font-medium text-blue-800 text-xs uppercase tracking-wide">Before you connect</div>
            {[
              "You need a WhatsApp Business Account (WABA) registered on Meta",
              "The number must not be used in personal WhatsApp or another BSP",
              "You must be an admin on the Meta Business Manager that owns the WABA",
            ].map((r, i) => (
              <div key={i} className="flex gap-2 items-start"><span className="text-blue-500 mt-0.5 flex-shrink-0">✓</span><span>{r}</span></div>
            ))}
          </div>

          {/* Primary button */}
          <button
            onClick={connectEmbedded}
            disabled={busy}
            className="w-full py-3.5 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
          >
            {busy ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"/>
                Connecting…
              </span>
            ) : (
              <>
                <svg className="w-5 h-5 fill-white" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                Continue with Facebook
              </>
            )}
          </button>

          {!META_APP_ID && (
            <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg p-2">
              ⚠️ NEXT_PUBLIC_META_APP_ID is not configured. Use manual token entry below.
            </p>
          )}

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-gray-100"/>
            <span className="text-xs text-gray-400 flex-shrink-0">or enter token manually</span>
            <div className="flex-1 h-px bg-gray-100"/>
          </div>

          {!showManual ? (
            <button
              onClick={() => setShowManual(true)}
              className="w-full py-3 rounded-xl border-2 border-dashed border-gray-200 text-gray-500 text-sm font-medium hover:border-blue-300 hover:text-blue-600 transition"
            >
              Enter WhatsApp access token manually
            </button>
          ) : (
            <form onSubmit={connectManual} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  Access token
                  <a href="https://business.facebook.com/" target="_blank" rel="noopener noreferrer" className="ml-1 text-blue-500 hover:underline">(from Meta Business Manager)</a>
                </label>
                <input
                  value={manualToken}
                  onChange={e => setManualToken(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-mono outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="EAABsbCS..."
                />
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => setShowManual(false)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600">Cancel</button>
                <button disabled={busy} className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50">
                  {busy ? "Connecting…" : "Connect"}
                </button>
              </div>
            </form>
          )}

          <p className="text-xs text-gray-400 leading-relaxed">
            Your token is encrypted (AES-256-GCM) before storage and never shared with other churches.
            Incoming messages on your church number are handled separately from your Pax26 seller account.
          </p>
        </div>
      )}
    </div>
  );
}
