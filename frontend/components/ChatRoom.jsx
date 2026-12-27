"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { WS_BASE } from "@/lib/config";
import { apiFetch, getToken } from "@/lib/api";
import { clockTime } from "@/lib/time";

const RETRY_DELAY = 3000;

export default function ChatRoom({ conversationId, userEmail }) {
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState("loading"); // loading, ready, missing
  const [connected, setConnected] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [error, setError] = useState("");
  const endRef = useRef(null);
  const socketRef = useRef(null);

  useEffect(() => {
    let active = true;
    let retryTimer;

    const loadMessages = async () => {
      try {
        const res = await apiFetch(`/chat/conversation/${conversationId}/messages`);
        if (!active) return;
        if (!res.ok) {
          setStatus("missing");
          return;
        }
        const data = await res.json();
        if (!active) return;
        setMessages(data.messages);
        setStatus("ready");
      } catch {
        if (active) setError("Could not load messages. Trying again...");
      }
    };

    const connect = () => {
      const socket = new WebSocket(`${WS_BASE}/chat/ws/${conversationId}`);
      let refused = false;
      socketRef.current = socket;

      // Prove who we are before anything else is sent
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "auth", token: getToken() }));
      };

      socket.onmessage = (event) => {
        if (!active) return;
        const data = JSON.parse(event.data);
        if (data.type === "ready") {
          setConnected(true);
          setError("");
          loadMessages(); // includes anything sent while we were offline
        } else if (data.error) {
          setError(data.error);
        } else {
          setMessages((prev) =>
            prev.some((message) => message._id === data._id) ? prev : [...prev, data]
          );
        }
      };

      socket.onclose = (event) => {
        if (!active) return;
        refused = event.code === 1008; // not allowed, so trying again will not help
        setConnected(false);
        if (!refused) retryTimer = setTimeout(connect, RETRY_DELAY);
      };
    };

    loadMessages();
    connect();

    return () => {
      active = false;
      clearTimeout(retryTimer);
      socketRef.current?.close();
    };
  }, [conversationId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  const handleSend = (e) => {
    e.preventDefault();
    const content = messageText.trim();
    if (!content || !connected) return;
    setError("");
    socketRef.current.send(JSON.stringify({ content }));
    setMessageText("");
  };

  if (status === "missing") {
    return <p role="alert" className="text-slate-600">This conversation is not available.</p>;
  }

  return (
    <>
      <div className="h-[50vh] min-h-[280px] overflow-y-auto space-y-4 mb-4" aria-live="polite">
        {status === "loading" && <p className="text-slate-500">Loading messages...</p>}
        {status === "ready" && messages.length === 0 && (
          <p className="text-slate-500 text-center pt-16">No messages yet. Send the first one.</p>
        )}
        {messages.map((message) => {
          const isMine = message.sender_email === userEmail;
          return (
            <div key={message._id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[75%] px-4 py-3 rounded-2xl ${
                  isMine ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-800"
                }`}
              >
                <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>
                <p className={`text-xs mt-2 ${isMine ? "text-blue-100" : "text-slate-500"}`}>
                  {clockTime(message.timestamp)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}

      <p className="text-xs text-slate-500 mb-3">
        Never share an OTP or UPI PIN, and do not pay in advance.{" "}
        <Link href="/safety" className="text-blue-600 hover:underline">
          Safety tips
        </Link>
      </p>

      <form onSubmit={handleSend} className="border-t border-slate-200 pt-4 flex gap-3">
        <input
          type="text"
          aria-label="Message"
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder={connected ? "Type your message..." : "Connecting..."}
          maxLength={2000}
          className="flex-1 min-w-0 px-4 py-3 rounded-2xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-black"
        />
        <button
          type="submit"
          disabled={!connected || !messageText.trim()}
          className="px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-medium flex items-center gap-2 transition"
        >
          <Send className="w-5 h-5" />
          Send
        </button>
      </form>
    </>
  );
}
