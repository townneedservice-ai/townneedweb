"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { connectSupportSocket, getSupportApiBase, resolveSupportAssetUrl, supportFetch } from "@/lib/supportClient";

const QUICK_EMOJIS = ["👍", "🙏", "😊", "✅", "🔧", "⏰"];

function formatTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

function formatDay(iso) {
  const date = new Date(iso);
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();
  if (isToday) return "Today";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function AttachmentPreview({ attachment }) {
  const isImage = attachment.mimeType?.startsWith("image/");
  const assetUrl = resolveSupportAssetUrl(attachment.filePath);
  return (
    <a
      href={assetUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 block overflow-hidden rounded-[12px] border border-white/20"
    >
      {isImage ? (
        <img src={assetUrl} alt={attachment.fileName} className="max-h-[220px] w-full object-cover" />
      ) : (
        <div className="flex items-center gap-2 bg-white/10 px-3 py-2 text-[12.5px] font-semibold">📎 {attachment.fileName}</div>
      )}
    </a>
  );
}

export function TicketChat({ ticketId, token, viewerRole, ticketStatus, quickReplies }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [typingFrom, setTypingFrom] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const socketRef = useRef(null);
  const scrollRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const fileInputRef = useRef(null);

  const canReply = !["Closed"].includes(ticketStatus);

  useEffect(() => {
    if (!ticketId || !token) return undefined;

    let active = true;

    supportFetch(`/api/support/tickets/${encodeURIComponent(ticketId)}/messages`, {}, token)
      .then((result) => {
        if (active) setMessages(result.data || []);
      })
      .catch((fetchError) => {
        if (active) setError(fetchError.message || "Unable to load messages.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const socket = connectSupportSocket(token);
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join:ticket", { ticketId });
    });

    socket.on("message:new", (message) => {
      if (message.ticketId !== ticketId) return;
      setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message]));
      setTypingFrom(null);
    });

    socket.on("typing", (payload) => {
      if (payload.ticketId !== ticketId) return;
      if (payload.senderType === viewerRole || (viewerRole === "guest" && payload.senderType === "customer")) return;
      setTypingFrom(payload.isTyping ? payload.senderType : null);
    });

    socket.on("message:seen", (payload) => {
      if (payload.ticketId !== ticketId) return;
      setMessages((current) => current.map((message) => (message.seenAt ? message : { ...message, seenAt: payload.seenAt })));
    });

    socket.on("message:read", (payload) => {
      if (payload.ticketId !== ticketId) return;
      setMessages((current) => current.map((message) => (message.readAt ? message : { ...message, readAt: payload.readAt })));
    });

    return () => {
      active = false;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [ticketId, token, viewerRole]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typingFrom]);

  const groupedByDay = useMemo(() => {
    const groups = [];
    let lastDay = "";
    messages.forEach((message) => {
      const day = formatDay(message.createdAt);
      if (day !== lastDay) {
        groups.push({ type: "day", day });
        lastDay = day;
      }
      groups.push({ type: "message", message });
    });
    return groups;
  }, [messages]);

  const handleTyping = (value) => {
    setDraft(value);
    if (!socketRef.current) return;

    socketRef.current.emit("typing", { ticketId, isTyping: true });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit("typing", { ticketId, isTyping: false });
    }, 1500);
  };

  const handleSend = (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !socketRef.current) return;

    socketRef.current.emit("message:send", { ticketId, body: text });
    setDraft("");
    socketRef.current.emit("typing", { ticketId, isTyping: false });
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${getSupportApiBase()}/api/support/tickets/${encodeURIComponent(ticketId)}/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || "Upload failed.");
      }
    } catch (uploadError) {
      setError(uploadError.message || "Unable to upload file.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="grid h-full place-items-center text-[13px] text-tn-muted">Loading conversation...</div>
        ) : groupedByDay.length === 0 ? (
          <div className="grid h-full place-items-center text-center text-[13px] text-tn-muted">
            No messages yet. Say hello to start the conversation.
          </div>
        ) : (
          groupedByDay.map((item, index) => {
            if (item.type === "day") {
              return (
                <div key={`day-${item.day}-${index}`} className="flex justify-center">
                  <span className="rounded-full bg-tn-bg px-3 py-1 text-[11px] font-semibold text-tn-faint">{item.day}</span>
                </div>
              );
            }

            const message = item.message;
            const isMine = viewerRole === "admin" ? message.senderType === "admin" : message.senderType === "customer";

            return (
              <div key={message.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[78%] rounded-[16px] px-4 py-2.5 text-[13.5px] leading-relaxed shadow-sm ${
                    isMine ? "rounded-br-[4px] bg-[#2563EB] text-white" : "rounded-bl-[4px] bg-white text-tn-ink"
                  }`}
                >
                  {!isMine ? <div className="mb-0.5 text-[11px] font-bold text-tn-green-deep">{message.senderName}</div> : null}
                  {message.body ? <div className="whitespace-pre-wrap break-words">{message.body}</div> : null}
                  {message.attachments?.map((attachment) => (
                    <AttachmentPreview key={attachment.id} attachment={attachment} />
                  ))}
                  <div className={`mt-1 flex items-center gap-1.5 text-[10.5px] ${isMine ? "text-white/70" : "text-tn-faint"}`}>
                    <span>{formatTime(message.createdAt)}</span>
                    {isMine ? <span>{message.seenAt ? "Seen" : message.readAt ? "Delivered" : "Sent"}</span> : null}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {typingFrom ? (
          <div className="flex justify-start">
            <div className="flex items-center gap-1 rounded-[16px] rounded-bl-[4px] bg-white px-4 py-3 shadow-sm">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-tn-faint [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-tn-faint [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-tn-faint" />
            </div>
          </div>
        ) : null}
      </div>

      {error ? <div className="mx-4 mb-2 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</div> : null}

      {canReply ? (
        <form onSubmit={handleSend} className="border-t border-tn-border bg-white p-3">
          {quickReplies?.length ? (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {quickReplies.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  onClick={() => setDraft(reply)}
                  className="rounded-full border border-tn-border px-3 py-1 text-[11.5px] font-semibold text-tn-muted transition-colors hover:border-tn-blue hover:text-tn-blue-deep"
                >
                  {reply}
                </button>
              ))}
            </div>
          ) : null}
          <div className="mb-2 flex gap-1.5">
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setDraft((current) => `${current}${emoji}`)}
                className="rounded-full px-2 py-1 text-[16px] hover:bg-tn-bg"
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-tn-border text-tn-muted transition-colors hover:border-tn-blue hover:text-tn-blue-deep disabled:opacity-50"
              aria-label="Attach file"
            >
              {uploading ? "..." : "📎"}
            </button>
            <input ref={fileInputRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={handleFileChange} />
            <textarea
              value={draft}
              onChange={(event) => handleTyping(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  handleSend(event);
                }
              }}
              rows={1}
              placeholder="Type a message..."
              className="max-h-[120px] flex-1 resize-none rounded-[18px] border border-tn-border bg-tn-bg/50 px-4 py-2.5 text-[13.5px] text-tn-ink outline-none focus:border-tn-blue"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#2563EB] text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Send message"
            >
              ➤
            </button>
          </div>
        </form>
      ) : (
        <div className="border-t border-tn-border bg-tn-bg/50 px-4 py-3 text-center text-[12.5px] text-tn-muted">
          This ticket is closed. Reopen it to continue the conversation.
        </div>
      )}
    </div>
  );
}
