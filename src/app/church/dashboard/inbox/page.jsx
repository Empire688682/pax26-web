"use client";
import { useEffect, useState, useRef } from "react";
import { churchApi, fmtDateTime } from "@/app/church/lib/churchClient";

export default function ChurchInboxPage() {
  const [convos,    setConvos]    = useState([]);
  const [active,    setActive]    = useState(null);  // selected contactPhone
  const [messages,  setMessages]  = useState([]);
  const [loadingC,  setLoadingC]  = useState(false);
  const [loadingM,  setLoadingM]  = useState(false);
  const [reply,     setReply]     = useState("");
  const [sending,   setSending]   = useState(false);
  const [sendErr,   setSendErr]   = useState("");
  const bottomRef = useRef(null);

  // Load conversation list
  const loadConvos = async () => {
    setLoadingC(true);
    try { setConvos(await churchApi("/inbox")); } catch {}
    setLoadingC(false);
  };

  useEffect(() => { loadConvos(); }, []);

  // Load thread when contact selected
  const openConvo = async (contactPhone) => {
    setActive(contactPhone); setSendErr("");
    setLoadingM(true);
    try {
      const d = await churchApi(`/inbox/${encodeURIComponent(contactPhone)}`);
      setMessages(d.messages || []);
      // Mark as read
      churchApi(`/inbox/${encodeURIComponent(contactPhone)}`, { method: "PATCH" }).catch(()=>{});
      // Update unread count in convo list
      setConvos(prev => prev.map(c => c.contactPhone === contactPhone ? { ...c, unread: 0 } : c));
    } catch { setMessages([]); }
    setLoadingM(false);
  };

  // Scroll to bottom when messages change
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const sendReply = async (e) => {
    e.preventDefault();
    if (!reply.trim() || !active) return;
    setSending(true); setSendErr("");
    try {
      await churchApi(`/inbox/${encodeURIComponent(active)}`, { method: "POST", body: { text: reply } });
      setReply("");
      // Add optimistic message
      setMessages(prev => [...prev, {
        _id: Date.now(),
        direction: "outbound",
        text: reply,
        sentAt: new Date().toISOString(),
        status: "sent",
      }]);
      await loadConvos();
    } catch (err) { setSendErr(err.message); }
    setSending(false);
  };

  const totalUnread = convos.reduce((s, c) => s + (c.unread || 0), 0);

  return (
    <div className="h-[calc(100vh-100px)] flex gap-0 bg-white rounded-2xl shadow-sm overflow-hidden">

      {/* ── Conversation list ──────────────────────────── */}
      <div className="w-72 flex-shrink-0 border-r flex flex-col">
        <div className="px-4 py-4 border-b">
          <h1 className="font-bold text-gray-900 text-lg">
            Inbox
            {totalUnread > 0 && (
              <span className="ml-2 px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-xs font-bold">{totalUnread}</span>
            )}
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">WhatsApp messages from your congregation</p>
        </div>

        {loadingC ? (
          <div className="flex items-center gap-2 text-gray-400 text-sm p-4">
            <span className="w-4 h-4 border-2 border-gray-200 border-t-blue-500 rounded-full animate-spin"/>
            Loading…
          </div>
        ) : convos.length === 0 ? (
          <div className="p-4 text-sm text-gray-400 text-center mt-8">
            <div className="text-3xl mb-2">💬</div>
            No messages yet.
            <div className="text-xs mt-1">Messages received on your WhatsApp number will appear here.</div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto divide-y">
            {convos.map(c => (
              <button
                key={c.contactPhone}
                onClick={() => openConvo(c.contactPhone)}
                className={`w-full text-left px-4 py-3.5 transition ${active === c.contactPhone ? "bg-blue-50" : "hover:bg-gray-50"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${active === c.contactPhone ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600"}`}>
                      {(c.contactName || c.contactPhone)?.[0]?.toUpperCase() || "?"}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-gray-900 text-sm truncate">
                        {c.contactName || c.contactPhone}
                      </div>
                      {c.contactName && (
                        <div className="text-xs text-gray-400 truncate">{c.contactPhone}</div>
                      )}
                    </div>
                  </div>
                  {c.unread > 0 && (
                    <span className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                      {c.unread}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 ml-11 text-xs text-gray-500 truncate">
                  {c.lastDirection === "outbound" ? "You: " : ""}{c.lastMessage || "—"}
                </div>
                <div className="mt-0.5 ml-11 text-xs text-gray-400">{fmtDateTime(c.lastMessageAt)}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Message thread ──────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0">
        {!active ? (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            <div className="text-center">
              <div className="text-4xl mb-3">💬</div>
              <div className="text-sm">Select a conversation</div>
            </div>
          </div>
        ) : (
          <>
            {/* Thread header */}
            <div className="px-5 py-4 border-b bg-white flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm flex-shrink-0">
                {(convos.find(c=>c.contactPhone===active)?.contactName || active)?.[0]?.toUpperCase() || "?"}
              </div>
              <div>
                <div className="font-semibold text-gray-900 text-sm">
                  {convos.find(c=>c.contactPhone===active)?.contactName || active}
                </div>
                <div className="text-xs text-gray-400">{active}</div>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-gray-50">
              {loadingM ? (
                <div className="flex items-center gap-2 text-gray-400 text-sm justify-center py-8">
                  <span className="w-4 h-4 border-2 border-gray-200 border-t-blue-500 rounded-full animate-spin"/>
                  Loading messages…
                </div>
              ) : messages.map((m, i) => (
                <div key={m._id || i} className={`flex ${m.direction === "outbound" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[75%] px-3.5 py-2.5 rounded-2xl text-sm ${
                    m.direction === "outbound"
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "bg-white text-gray-800 shadow-sm rounded-bl-sm"
                  }`}>
                    <div className="whitespace-pre-wrap leading-relaxed">{m.text || (m.type === "image" ? "📷 Image" : "—")}</div>
                    <div className={`text-xs mt-1 ${m.direction === "outbound" ? "text-blue-200" : "text-gray-400"} flex items-center gap-1 justify-end`}>
                      {fmtDateTime(m.sentAt)}
                      {m.direction === "outbound" && (
                        <span>{m.status === "read" ? "✓✓" : m.status === "delivered" ? "✓✓" : m.status === "sent" ? "✓" : m.status === "failed" ? "✗" : "✓"}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={bottomRef}/>
            </div>

            {/* Reply box */}
            <div className="px-4 py-3 border-t bg-white">
              {sendErr && <div className="mb-2 text-xs text-red-600">{sendErr}</div>}
              <form onSubmit={sendReply} className="flex gap-2">
                <textarea
                  value={reply}
                  onChange={e => setReply(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendReply(e); } }}
                  placeholder="Type a message… (Enter to send, Shift+Enter for new line)"
                  rows={2}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
                <button
                  type="submit"
                  disabled={sending || !reply.trim()}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-50 transition self-end"
                >
                  {sending ? (
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin inline-block"/>
                  ) : "Send"}
                </button>
              </form>
              <div className="text-xs text-gray-400 mt-1.5">
                Replies are sent via WhatsApp. Only valid within 24h of the last customer message.
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
