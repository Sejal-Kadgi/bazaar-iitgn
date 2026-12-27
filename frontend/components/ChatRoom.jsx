"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { WS_BASE } from "@/lib/config";
import { apiFetch, getToken } from "@/lib/api";
import { dayName, timeOfDay } from "@/lib/time";

const RETRY_DELAY = 3000;
const BUYER_STARTERS = ["Is this still available?", "Can I see it today?", "Where can we meet?"];
const SELLER_STARTERS = ["Yes, it is available.", "When can you come to see it?"];

export default function ChatRoom({ conversationId, userEmail, chat }) {
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState("loading"); // loading, ready, missing
  const [connected, setConnected] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [error, setError] = useState("");
  const endRef = useRef(null);
  const socketRef = useRef(null);
  const inputRef = useRef(null);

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
    endRef.current?.scrollIntoView({ block: "nearest" });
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
    return <EmptyState title="This chat is not available" action="All messages" href="/chat" />;
  }

  const suggestions = chat?.my_role === "seller" ? SELLER_STARTERS : BUYER_STARTERS;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
        aria-live="polite"
      >
        {status === "loading" && <p className="text-muted">Loading messages...</p>}
        {status === "ready" && messages.length === 0 && (
          <div className="pt-8 text-center">
            <p className="font-bold">Say hello</p>
            <p className="text-muted">Tap a question to start, or write your own.</p>
            <div className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
              {suggestions.map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => {
                    setMessageText(text);
                    inputRef.current?.focus();
                  }}
                  className="btn btn-quiet"
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((message, index) => {
          const isMine = message.sender_email === userEmail;
          const day = dayName(message.timestamp);
          const isNewDay = index === 0 || day !== dayName(messages[index - 1].timestamp);
          return (
            <div key={message._id}>
              {isNewDay && <p className="my-4 text-center text-sm font-semibold text-muted">{day}</p>}
              <div className={`mb-2 flex ${isMine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${
                    isMine
                      ? "rounded-br-sm bg-leaf text-white"
                      : "rounded-bl-sm border border-line bg-white"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  <p className={`text-right text-xs ${isMine ? "text-white/80" : "text-muted"}`}>
                    {timeOfDay(message.timestamp)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className="border-t border-line bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {error && (
          <p role="alert" className="mb-2 font-semibold text-chili">
            {error}
          </p>
        )}
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            aria-label="Message"
            autoComplete="off"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={connected ? "Type your message..." : "Connecting..."}
            maxLength={2000}
            className="field min-w-0 flex-1"
          />
          <button
            type="submit"
            disabled={!connected || !messageText.trim()}
            className="btn btn-primary min-h-12"
          >
            <Send className="h-5 w-5" aria-hidden="true" />
            <span className="max-sm:sr-only">Send</span>
          </button>
        </form>
        <p className="mt-2 text-sm text-muted">
          Never share an OTP or UPI PIN, and do not pay in advance.{" "}
          <Link href="/safety" className="link">
            Safety tips
          </Link>
        </p>
      </div>
    </div>
  );
}
