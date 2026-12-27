import Link from "next/link";
import ListingImage from "@/components/ListingImage";
import { CountBadge } from "@/components/SiteHeader";
import { EmptyState, SkeletonRows } from "@/components/ui";
import { timeAgo } from "@/lib/time";

export default function ChatInbox({ conversations, failed, currentId, onRetry }) {
  if (failed && !conversations) {
    return (
      <p role="alert" className="p-4 text-chili">
        Messages could not be loaded.{" "}
        <button type="button" onClick={onRetry} className="font-bold underline">
          Try again
        </button>
      </p>
    );
  }
  if (!conversations) return <SkeletonRows />;
  if (conversations.length === 0) {
    return (
      <EmptyState
        title="No messages yet"
        text="Open an item and tap Chat to ask the seller something."
        action="Look around"
        href="/home"
      />
    );
  }

  return (
    <ul className="divide-y divide-line">
      {conversations.map((chat) => {
        const unread = chat._id === currentId ? 0 : chat.unread;
        return (
          <li key={chat._id}>
            <Link
              href={`/chat?conversationId=${chat._id}&with=${encodeURIComponent(chat.other_email)}`}
              aria-current={chat._id === currentId ? "true" : undefined}
              className={`flex items-center gap-3 p-4 ${
                chat._id === currentId ? "bg-leaf-soft" : "hover:bg-leaf-soft/60"
              }`}
            >
              <ListingImage
                src={chat.listing_image}
                width={200}
                alt=""
                className="h-14 w-14 shrink-0 rounded-lg bg-line object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-bold">{chat.other_name}</span>
                  <span className="shrink-0 text-sm text-muted">
                    {timeAgo(chat.last_message_at || chat.created_at)}
                  </span>
                </p>
                <p className="truncate text-sm">
                  {chat.my_role === "buyer" ? "Selling" : "Asking about"} {chat.listing_title}
                </p>
                <p className="flex items-center justify-between gap-2">
                  <span className={`truncate text-sm ${unread ? "font-bold" : "text-muted"}`}>
                    {chat.last_message || "No messages yet"}
                  </span>
                  <CountBadge count={unread} label="new" />
                </p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
