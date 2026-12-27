"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import ChatInbox from "@/components/ChatInbox";
import ChatRoom from "@/components/ChatRoom";
import ListingImage from "@/components/ListingImage";
import SiteHeader from "@/components/SiteHeader";
import { ItemStatus, PriceTag } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { useSession } from "@/lib/session";
import { refreshUnread, useUnread } from "@/lib/unread";

function RoomHeader({ chat, otherEmail }) {
  const item = (
    <>
      <ListingImage
        src={chat?.listing_image}
        width={200}
        alt=""
        className="h-12 w-12 shrink-0 rounded-lg bg-line object-cover"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{chat?.other_name || otherEmail}</span>
        <span className="block truncate text-sm text-muted">{chat?.listing_title}</span>
      </span>
      {chat?.listing_price != null && (
        <span className="flex shrink-0 flex-col items-end gap-1">
          <PriceTag price={chat.listing_price} off={chat.listing_status !== "available"} />
          {chat.listing_status !== "available" && <ItemStatus status={chat.listing_status} />}
        </span>
      )}
    </>
  );

  return (
    <div className="flex items-center gap-2 border-b border-line bg-white p-3">
      <Link
        href="/chat"
        aria-label="All messages"
        className="-ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-leaf-soft md:hidden"
      >
        <ArrowLeft className="h-5 w-5" />
      </Link>
      {chat?.listing_price != null ? (
        <Link
          href={`/item-details?id=${chat.listing_id}`}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 hover:bg-leaf-soft"
        >
          {item}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 p-1">{item}</div>
      )}
    </div>
  );
}

function ChatContent() {
  const searchParams = useSearchParams();
  const conversationId = searchParams.get("conversationId");
  const { email } = useSession();
  const { messages: unreadCount } = useUnread();
  const [conversations, setConversations] = useState(null);
  const [failed, setFailed] = useState(false);

  const loadInbox = useCallback(async () => {
    try {
      const res = await apiFetch(`/chat/user/${encodeURIComponent(email)}`);
      if (!res.ok) throw new Error(res.status);
      setConversations((await res.json()).conversations);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [email]);

  // Load again when another chat is opened, or when a new message is counted
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (email) loadInbox();
  }, [email, conversationId, unreadCount, loadInbox]);

  // Opening a chat marks its messages as read, so update the count in the menu
  useEffect(() => {
    if (!conversationId) return undefined;
    const timer = setTimeout(refreshUnread, 2500);
    return () => {
      clearTimeout(timer);
      refreshUnread(); // also when leaving quickly
    };
  }, [conversationId]);

  const chat = conversations?.find((item) => item._id === conversationId);

  return (
    <div
      className={
        conversationId
          ? "fixed inset-0 z-[60] flex flex-col bg-ground md:static md:z-auto md:h-dvh"
          : "flex flex-col md:h-dvh"
      }
    >
      <div className={conversationId ? "hidden md:block" : ""}>
        <SiteHeader />
      </div>

      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col md:flex-row md:gap-5 md:p-4">
        <section
          className={`flex-col md:flex md:w-88 md:shrink-0 ${conversationId ? "hidden" : "flex"}`}
        >
          <h1 className="px-4 pb-3 pt-6 text-2xl font-bold md:px-0 md:pt-1">Messages</h1>
          <div className="border-y border-line bg-white md:min-h-0 md:overflow-y-auto md:rounded-xl md:border">
            <ChatInbox
              conversations={conversations}
              failed={failed}
              currentId={conversationId}
              onRetry={loadInbox}
            />
          </div>
        </section>

        <section
          className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:flex md:rounded-xl md:border md:border-line ${
            conversationId ? "flex" : "hidden"
          }`}
        >
          {conversationId ? (
            <>
              <RoomHeader chat={chat} otherEmail={searchParams.get("with")} />
              <ChatRoom
                key={conversationId}
                conversationId={conversationId}
                userEmail={email}
                chat={chat}
              />
            </>
          ) : (
            <p className="m-auto p-8 text-muted">Choose a chat to read it here.</p>
          )}
        </section>
      </main>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <ChatContent />
    </Suspense>
  );
}
