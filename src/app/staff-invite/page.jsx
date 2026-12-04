"use client";
import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import axios from "axios";

// Inner component contains useSearchParams — must be wrapped in Suspense
function StaffInviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");

  const [status, setStatus]       = useState("loading"); // loading | valid | expired | invalid | success | error
  const [staffInfo, setStaffInfo] = useState(null);
  const [password, setPassword]   = useState("");
  const [confirm, setConfirm]     = useState("");
  const [showPwd, setShowPwd]     = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg]   = useState("");

  useEffect(() => {
    if (!token) { setStatus("invalid"); return; }

    axios.get(`/api/auth/staff-invite?token=${token}`)
      .then(res => {
        if (res.data?.success) {
          setStaffInfo(res.data.staff);
          setStatus("valid");
        } else {
          setStatus(res.data?.code === "EXPIRED" ? "expired" : "invalid");
        }
      })
      .catch(err => {
        const code = err?.response?.data?.code;
        if (code === "EXPIRED") setStatus("expired");
        else if (code === "ALREADY_ACCEPTED") setStatus("already_accepted");
        else setStatus("invalid");
      });
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await axios.post("/api/auth/staff-invite", { token, password });
      if (res.data?.success) {
        // Store staff session same as regular login
        const { finalUserData, token: authToken } = res.data;
        localStorage.setItem("userData", JSON.stringify({ ...finalUserData, authTimestamp: Date.now() }));
        setStatus("success");
        setTimeout(() => router.replace("/dashboard/automations/whatsapp-inbox"), 1500);
      } else {
        setErrorMsg(res.data?.message || "Something went wrong.");
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const styles = {
    page:  { minHeight: "100vh", background: "#f0f4f9", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px 16px", fontFamily: "'Outfit', sans-serif" },
    card:  { background: "#fff", borderRadius: "20px", padding: "40px 36px", maxWidth: "420px", width: "100%", boxShadow: "0 8px 32px rgba(0,0,0,0.08)" },
    logo:  { fontSize: "22px", fontWeight: 900, color: "#6366f1", marginBottom: "24px", textAlign: "center" },
    title: { fontSize: "22px", fontWeight: 900, color: "#0f172a", margin: "0 0 6px", textAlign: "center" },
    sub:   { fontSize: "14px", color: "#64748b", textAlign: "center", margin: "0 0 28px", lineHeight: 1.6 },
    label: { fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "#64748b", display: "block", marginBottom: "6px" },
    input: { width: "100%", padding: "12px 14px", borderRadius: "12px", border: "1px solid #e2e8f0", fontSize: "14px", outline: "none", boxSizing: "border-box", display: "block" },
    btn:   { width: "100%", padding: "13px", borderRadius: "12px", background: "#6366f1", color: "#fff", fontWeight: 700, fontSize: "14px", border: "none", cursor: "pointer" },
    err:   { background: "#fee2e2", color: "#dc2626", padding: "10px 14px", borderRadius: "10px", fontSize: "13px", marginBottom: "16px" },
  };

  if (status === "loading") {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <p style={{ ...styles.sub, marginBottom: 0 }}>Validating invite link…</p>
        </div>
      </div>
    );
  }

  if (status === "expired") {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <p style={styles.logo}>Pax26</p>
          <h1 style={{ ...styles.title, color: "#ef4444" }}>Invite Expired</h1>
          <p style={styles.sub}>This invite link has expired (72-hour limit). Ask your workspace owner to send a new invite.</p>
        </div>
      </div>
    );
  }

  if (status === "invalid") {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <p style={styles.logo}>Pax26</p>
          <h1 style={{ ...styles.title, color: "#ef4444" }}>Invalid Link</h1>
          <p style={styles.sub}>This invite link is invalid or has already been used. Contact your workspace owner.</p>
        </div>
      </div>
    );
  }

  if (status === "already_accepted") {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <p style={styles.logo}>Pax26</p>
          <h1 style={styles.title}>Already Accepted</h1>
          <p style={styles.sub}>You've already set up your account. <a href="/login" style={{ color: "#6366f1", fontWeight: 700 }}>Log in here →</a></p>
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <p style={styles.logo}>Pax26</p>
          <h1 style={styles.title}>✅ You're In!</h1>
          <p style={styles.sub}>Account activated. Redirecting to your inbox…</p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <p style={styles.logo}>Pax26</p>
        <h1 style={styles.title}>Join {staffInfo?.ownerName || "your workspace"}</h1>
        <p style={styles.sub}>
          You've been invited as a <strong>{staffInfo?.role === "manager" ? "Manager" : "Agent"}</strong>.
          Set a password to activate your account.
        </p>

        <div style={{ background: "#f8faff", border: "1px solid #e0e7ff", borderRadius: "12px", padding: "12px 16px", marginBottom: "24px" }}>
          <p style={{ margin: 0, fontSize: "13px", color: "#4f46e5", fontWeight: 600 }}>
            {staffInfo?.name} · {staffInfo?.email}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {errorMsg && <div style={styles.err}>{errorMsg}</div>}

          <label style={styles.label}>Password</label>
          <div style={{ position: "relative", marginBottom: "16px" }}>
            <input
              type={showPwd ? "text" : "password"}
              placeholder="At least 8 characters"
              value={password}
              onChange={e => setPassword(e.target.value)}
              style={{ ...styles.input, marginBottom: 0, paddingRight: "44px", boxSizing: "border-box" }}
              required
            />
            <button
              type="button"
              onClick={() => setShowPwd(v => !v)}
              style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#94a3b8", padding: "4px", display: "flex", alignItems: "center" }}
            >
              {showPwd
                ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              }
            </button>
          </div>

          <label style={styles.label}>Confirm Password</label>
          <div style={{ position: "relative", marginBottom: "16px" }}>
            <input
              type={showConfirm ? "text" : "password"}
              placeholder="Repeat password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              style={{ ...styles.input, marginBottom: 0, paddingRight: "44px", boxSizing: "border-box" }}
              required
            />
            <button
              type="button"
              onClick={() => setShowConfirm(v => !v)}
              style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#94a3b8", padding: "4px", display: "flex", alignItems: "center" }}
            >
              {showConfirm
                ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              }
            </button>
          </div>

          <button type="submit" style={{ ...styles.btn, opacity: submitting ? 0.7 : 1 }} disabled={submitting}>
            {submitting ? "Activating…" : "Activate Account →"}
          </button>
        </form>

        <p style={{ fontSize: "12px", color: "#94a3b8", textAlign: "center", marginTop: "16px" }}>
          Already have an account? <a href="/login" style={{ color: "#6366f1" }}>Log in</a>
        </p>
      </div>
    </div>
  );
}

// Default export wraps the content in Suspense — required by Next.js 15 for useSearchParams
export default function StaffInvitePage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", background: "#f0f4f9", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Outfit', sans-serif" }}>
        <p style={{ color: "#64748b", fontSize: "14px" }}>Loading…</p>
      </div>
    }>
      <StaffInviteContent />
    </Suspense>
  );
}
