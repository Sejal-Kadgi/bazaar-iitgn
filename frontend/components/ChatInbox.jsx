"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { timeAgo } from "@/lib/time";

export default function ChatInbox({ userEmail }) {
  const [conversations, setConversations] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch(`/chat/user/${encodeURIComponent(userEmail)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
      .then((data) => active && setConversations(data.conversations))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [userEmail]);

  if (failed) {
    return <p role="alert" className="text-red-600">Messages could not be loaded. Please refresh.</p>;
  }
  if (!conversations) return <p className="text-slate-500">Loading messages...</p>;
  if (conversations.length === 0) {
    return (
      <p className="text-slate-500">
        No conversations yet. Open an item and choose “Chat With Seller” to start one.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-200">
      {conversations.map((chat) => (
        <li key={chat._id}>
          <Link
            href={`/chat?conversationId=${chat._id}&with=${encodeURIComponent(chat.other_email)}`}
            className="flex items-center justify-between gap-4 py-4 px-2 rounded-xl hover:bg-slate-50"
          >
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">
                {chat.other_name}
                <span className="ml-2 text-xs font-medium text-slate-500">
                  {chat.my_role === "buyer" ? "Seller" : "Buyer"}
                </span>
              </p>
              <p className="text-sm text-blue-700 truncate">{chat.listing_title}</p>
              <p className="text-sm text-slate-500 truncate">
                {chat.last_message || "No messages yet"}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-slate-500">
                {timeAgo(chat.last_message_at || chat.created_at)}
              </p>
              {chat.unread > 0 && (
                <span className="inline-block mt-2 bg-blue-600 text-white text-xs font-semibold px-2 py-1 rounded-full">
                  {chat.unread} new
                </span>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
