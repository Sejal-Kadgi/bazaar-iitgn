"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, LayoutDashboard, MessageCircle, Plus, Shield, User } from "lucide-react";
import { useSession } from "@/lib/session";
import { useUnread } from "@/lib/unread";

export function Brand({ className = "" }) {
  return (
    <span className={`flex items-center gap-2 text-xl font-bold [font-stretch:112%] ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" width="32" height="32" />
      Bazaar@IITGN
    </span>
  );
}

export function CountBadge({ count, label, className = "" }) {
  if (!count) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-chili px-1.5 text-xs font-bold leading-none text-white ${className}`}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

function NavLink({ href, icon: Icon, count, countLabel, children }) {
  const active = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 items-center gap-2 rounded-lg px-3 font-semibold transition-colors ${
        active ? "bg-leaf-soft text-leaf" : "text-ink hover:bg-leaf-soft"
      }`}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      <span className="hidden lg:inline">{children}</span>
      <span className="sr-only lg:hidden">{children}</span>
      <CountBadge count={count} label={countLabel} />
    </Link>
  );
}

// `back` is shown on phones, where the full menu is at the bottom of the screen.
// `children` is the search box on the home page.
export default function SiteHeader({ back, title, children }) {
  const { email, isAdmin } = useSession();
  const unread = useUnread();

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 md:flex-nowrap">
        {back && (
          <Link
            href={back}
            aria-label="Back"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg hover:bg-leaf-soft md:hidden"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
        )}
        {back && title && <p className="min-w-0 flex-1 truncate font-bold md:hidden">{title}</p>}
        <Link
          href="/home"
          className={`shrink-0 rounded-lg py-1 ${back && title ? "hidden md:block" : ""}`}
        >
          <Brand />
        </Link>

        {children ? (
          <div className="order-last w-full md:order-none md:w-auto md:flex-1">{children}</div>
        ) : (
          <div className="hidden flex-1 md:block" />
        )}

        {email ? (
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <NavLink href="/chat" icon={MessageCircle} count={unread.messages} countLabel="new messages">
              Messages
            </NavLink>
            <NavLink href="/dashboard" icon={LayoutDashboard} count={unread.alerts} countLabel="new alerts">
              Dashboard
            </NavLink>
            <NavLink href="/profile" icon={User}>
              Profile
            </NavLink>
            {isAdmin && (
              <NavLink href="/admin" icon={Shield}>
                Admin
              </NavLink>
            )}
            <Link href="/sell" className="btn btn-primary ml-2">
              <Plus className="h-5 w-5" aria-hidden="true" />
              Sell
            </Link>
          </nav>
        ) : (
          <Link href="/login" className="btn btn-primary ml-auto">
            Log in
          </Link>
        )}
        {email && isAdmin && !back && (
          <Link
            href="/admin"
            aria-label="Admin"
            className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-leaf hover:bg-leaf-soft md:hidden"
          >
            <Shield className="h-5 w-5" />
          </Link>
        )}
      </div>
    </header>
  );
}
