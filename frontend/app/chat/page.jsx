"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MessageCircle, ShoppingBag } from "lucide-react";
import ChatInbox from "@/components/ChatInbox";
import ChatRoom from "@/components/ChatRoom";

function ChatContent() {
  const searchParams = useSearchParams();
  const conversationId = searchParams.get("conversationId");
  const otherEmail = searchParams.get("with");
  // AuthGate shows this page only in the browser, after login
  const [userEmail] = useState(() => localStorage.getItem("userEmail") || "");

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/home" className="flex items-center gap-3 text-2xl font-bold text-slate-900">
            <ShoppingBag className="w-8 h-8 text-blue-600" />
            <span>Bazaar@IITGN</span>
          </Link>

          <Link
            href={conversationId ? "/chat" : "/home"}
            className="flex items-center gap-2 text-slate-600 hover:text-blue-600 font-medium"
          >
            <ArrowLeft className="w-5 h-5" />
            {conversationId ? "All Messages" : "Back to Home"}
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-blue-100 flex items-center justify-center">
              <MessageCircle className="w-6 h-6 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-slate-900">
                {conversationId ? "Chat" : "Messages"}
              </h1>
              {conversationId && otherEmail && (
                <p className="text-slate-500 text-sm truncate">{otherEmail}</p>
              )}
            </div>
          </div>

          {conversationId ? (
            <ChatRoom
              key={conversationId}
              conversationId={conversationId}
              userEmail={userEmail}
            />
          ) : (
            <ChatInbox userEmail={userEmail} />
          )}
        </div>
      </main>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <ChatContent />
    </Suspense>
  );
}
