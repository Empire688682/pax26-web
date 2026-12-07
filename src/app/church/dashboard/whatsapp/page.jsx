"use client";
/**
 * Church WhatsApp Connect page.
 * Mirrors the seller's /dashboard/automations/whatsapp flow but uses
 * ChurchToken auth and stores credentials on Church.whatsapp.
 *
 * Two connect methods:
 *   1. Meta Embedded Signup (FB.login) — preferred
 *   2. Manual token entry              — fallback
 */
import { useEffect, useState, useRef } from "react";
import { churchApi } from "@/app/church/lib/churchClient";

const META_APP_ID = process.env.NEXT_PUBLIC_META_APP_ID || "";

function loadFBSDK(appId, cb) {
  if (window.FB) { cb(); return; }
  window.fbAsyncInit = () => {
    window.FB.init({ appId, cookie: true, xfbml: false, version: "v22.0" });
    cb();
  };
  if (!document.getElementById("facebook-jssdk")) {
    const s = document.createElement("script");
    s.id  = "facebook-jssdk";
    s.src = "https://connect.facebook.net/en_US/sdk.js";
    document.head.appendChild(s);
  }
}

export default function ChurchWhatsAppPage() {
  const [church,   setChurch]   = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [busy,     setBusy]     = useState(false);
  const [phones,   setPhones]   = useState([]);
  const [session,  setSession]  = useState("");
  const [flash,    setFlash]    = useState("");
  const [err,      setErr]      = useState("");
  const [manualToken, setManualToken] = useState("");
  const [showManual,  setShowManual]  = useState(false);
  const fbReady = useRef(false);

  useEffect(() => {
    churchApi("/church").then(d => { setChurch(d.church); setLoading(false); }).catch(() => setLoading(false));
    if (META_APP_ID) loadFBSDK(META_APP_ID, () => { fbReady.current = true; });
  }, []);

  const handleConnectResult = async (result) => {
    if (result.autoConnected) {
      setFlash(`✓ ${result.phone?.display} connected successfully!`);
      const d = await churchApi("/church");
      setChurch(d.church);
    } else if (result.sessionId) {
      setSession(result.sessionId);
      setPhones(result.phones || []);
    }
  };

  // ── Method 1: Meta Embedded Signup ──────────────────────────
  const connectEmbedded = () => {
    if (!fbReady.current) { setErr("Facebook SDK not loaded. Try the manual method."); return; }
    setErr(""); setFlash(""); setBusy(true);
    window.FB.login(async (response) => {
      setBusy(false);
      if (response.status !== "connected") { setErr("Facebook login cancelled or failed."); return; }
      setBusy(true);
      try {
        const result = await churchApi("/whatsapp/connect", {
          method: "POST",
          body: { mode: "token", accessToken: response.authResponse.accessToken },
        });
        await handleConnectResult(result);
      } catch(e) { setErr(e.message); }
      setBusy(false);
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
      setManualToken("");
      setShowManual(false);
    } catch(e) { setErr(e.message); }
    setBusy(false);
  };

  // ── Select phone (when multiple found) ──────────────────────
  const selectPhone = async (phoneId) => {
    setBusy(true); setErr("");
    try {
      const result = await churchApi("/whatsapp/select", {
        method: "POST",
        body: { sessionId: session, phoneId },
      });
      if (result.connected) {
        setPhones([]); setSession("");
        setFlash(`✓ ${result.phone?.display} connected!`);
        const d = await churchApi("/church");
        setChurch(d.church);
      }
    } catch(e) { setErr(e.message); }
    setBusy(false);
  };

  // ── Disconnect ───────────────────────────────────────────────
  const disconnect = async () => {
    if (!confirm("Disconnect WhatsApp from this church? Members will no longer receive WhatsApp messages.")) return;
    setBusy(true); setErr("");
    try {
      await churchApi("/whatsapp/disconnect", { method: "POST" });
      setFlash("WhatsApp disconnected.");
      const d = await churchApi("/church");
      setChurch(d.church);
    } catch(e) { setErr(e.message); }
    setBusy(false);
  };

  if (loading) return <div className="text-gray-400 text-sm">Loading…</div>;

  const wa = church?.whatsapp;
  const connected = wa?.connected && wa?.phoneNumberId;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">WhatsApp</h1>
        <p className="text-sm text-gray-500 mt-1">
          Connect your church's WhatsApp Business number to send broadcasts, follow-up messages and receive visitor registrations.
        </p>
      </div>

      {flash && <div className="p-3 bg-green-50 border border-green-100 text-green-800 text-sm rounded-xl">{flash}</div>}
      {err   && <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-sm rounded-xl">{err}</div>}

      {/* Connected state */}
      {connected ? (
        <div className="bg-white rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center text-2xl">📱</div>
            <div>
              <div className="font-semibold text-gray-900">Connected</div>
              <div className="text-sm text-gray-500">{wa.displayPhone}</div>
            </div>
            <span className="ml-auto px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs font-semibold">Active</span>
          </div>
          <div className="text-xs text-gray-400 space-y-0.5">
            <div>Phone Number ID: <span className="font-mono">{wa.phoneNumberId}</span></div>
            <div>WABA ID: <span className="font-mono">{wa.wabaId}</span></div>
          </div>
          <button onClick={disconnect} disabled={busy} className="px-4 py-2 rounded-xl border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 transition disabled:opacity-50">
            {busy ? "Processing…" : "Disconnect WhatsApp"}
          </button>
        </div>
      ) : (

        /* Not connected — phone picker OR connect flow */
        phones.length > 0 ? (
          <div className="bg-white rounded-2xl p-6 shadow-sm space-y-3">
            <div className="font-semibold text-gray-900">Select a WhatsApp number</div>
            <p className="text-sm text-gray-500">Multiple numbers were found. Pick the one for this church:</p>
            {phones.map(p => (
              <button key={p.id} onClick={() => selectPhone(p.id)} disabled={busy}
                className="w-full flex items-center gap-3 p-4 rounded-xl border border-gray-200 hover:border-blue-400 hover:bg-blue-50 transition text-left disabled:opacity-50">
                <span className="text-2xl">📞</span>
                <div>
                  <div className="font-medium text-gray-900">{p.display}</div>
                  <div className="text-xs text-gray-400">{p.name} · WABA {p.wabaId}</div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-6 shadow-sm space-y-5">
            <div className="font-semibold text-gray-900">Connect a WhatsApp Business number</div>

            {/* Requirements */}
            <div className="space-y-2 text-sm text-gray-600">
              <div className="font-medium text-gray-700 text-xs uppercase tracking-wide">Before you connect</div>
              {[
                "You need a WhatsApp Business Account (WABA) registered with Meta",
                "The number must not already be used in personal WhatsApp or another BSP",
                "You must be an admin on the connected Meta Business Manager",
              ].map((r, i) => (
                <div key={i} className="flex gap-2 items-start">
                  <span className="text-blue-500 mt-0.5">✓</span>
                  <span>{r}</span>
                </div>
              ))}
            </div>

            {/* Primary: Facebook Login button */}
            <button onClick={connectEmbedded} disabled={busy || !META_APP_ID}
              className="w-full py-3 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition">
              {busy ? (
                <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"/>Connecting…</span>
              ) : (
                <><span>f</span> Continue with Facebook</>
              )}
            </button>
            {!META_APP_ID && <p className="text-xs text-amber-600 text-center">NEXT_PUBLIC_META_APP_ID is not set. Use manual entry below.</p>}

            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-gray-100"/>
              <span className="text-xs text-gray-400">or</span>
              <div className="flex-1 h-px bg-gray-100"/>
            </div>

            {/* Manual: paste access token */}
            {!showManual ? (
              <button onClick={() => setShowManual(true)} className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-50 transition">
                Enter access token manually
              </button>
            ) : (
              <form onSubmit={connectManual} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    WhatsApp Business API access token
                    <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noopener noreferrer" className="ml-1 text-blue-500 hover:underline">Get from Graph Explorer →</a>
                  </label>
                  <input
                    value={manualToken}
                    onChange={e => setManualToken(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-mono outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="EAA..."
                  />
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setShowManual(false)} className="flex-1 py-2 rounded-xl border text-sm">Cancel</button>
                  <button disabled={busy} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium disabled:opacity-50">{busy ? "Connecting…" : "Connect"}</button>
                </div>
              </form>
            )}

            {/* How it works */}
            <div className="text-xs text-gray-400 leading-relaxed">
              <strong>How it works:</strong> We use Meta's official WhatsApp Business Cloud API.
              Your access token is stored encrypted (AES-256-GCM) and never exposed to other users.
              Incoming messages from your church number are routed to Pax26 Church — your existing
              Pax26 seller/automation account is not affected.
            </div>
          </div>
        )
      )}

      {/* What you can do after connecting */}
      {!connected && (
        <div className="bg-blue-50 rounded-xl p-4 text-sm text-blue-800 space-y-1">
          <div className="font-semibold mb-1">After connecting you can:</div>
          <div>✦ Send broadcast messages to consented members</div>
          <div>✦ Receive auto-welcome messages when visitors register</div>
          <div>✦ Send follow-up reminders from the follow-up module</div>
          <div>✦ Receive replies from your church's members</div>
        </div>
      )}
    </div>
  );
}
