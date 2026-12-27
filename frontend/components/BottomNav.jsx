"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, LayoutDashboard, MessageCircle, Plus, User } from "lucide-react";
import { CountBadge } from "@/components/SiteHeader";
import { useSession } from "@/lib/session";
import { useUnread, useUnreadUpdates } from "@/lib/unread";

// These pages keep their own buttons at the bottom of the screen
const WITHOUT_MENU = ["/login", "/item-details", "/sell"];

const LINKS = [
  { href: "/home", label: "Home", icon: House },
  { href: "/chat", label: "Messages", icon: MessageCircle, count: "messages", noun: "new messages" },
  { href: "/sell", label: "Sell", icon: Plus },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, count: "alerts", noun: "new alerts" },
  { href: "/profile", label: "Profile", icon: User },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { email } = useSession();
  const unread = useUnread();
  useUnreadUpdates(`${pathname} ${email}`);

  if (!email || WITHOUT_MENU.includes(pathname)) return null;

  return (
    <>
      <div className="h-20 shrink-0 md:hidden" />
      <nav
        aria-label="Main"
        data-bottom-nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {LINKS.map(({ href, label, icon: Icon, count, noun }) => {
            const active = pathname === href;
            const isSell = href === "/sell";
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                    active ? "text-leaf" : "text-muted"
                  }`}
                >
                  <span
                    className={`flex h-8 items-center justify-center rounded-full ${
                      isSell ? "w-12 bg-marigold text-ink" : active ? "w-12 bg-leaf-soft" : "w-12"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {label}
                  {count && (
                    <CountBadge
                      count={unread[count]}
                      label={noun}
                      className="absolute left-1/2 top-1 ml-1.5"
                    />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
