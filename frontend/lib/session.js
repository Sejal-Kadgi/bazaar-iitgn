import { useSyncExternalStore } from "react";
import { getToken, subscribeToSession } from "@/lib/api";

const read = (name) => (getToken() ? localStorage.getItem(name) || "" : "");

export function useSession() {
  const email = useSyncExternalStore(subscribeToSession, () => read("userEmail"), () => "");
  const role = useSyncExternalStore(subscribeToSession, () => read("userRole"), () => "");
  return { email, isAdmin: role === "admin" };
}

// The login page, which brings the person back to where they were
export function loginLink() {
  const here = window.location.pathname + window.location.search;
  return `/login?next=${encodeURIComponent(here)}`;
}

// Only addresses on this site are allowed, so a login link cannot lead somewhere else.
export function safeNext(next) {
  if (!next) return "/home";
  try {
    const url = new URL(next, window.location.origin);
    const isPage = url.origin === window.location.origin && !url.pathname.startsWith("/login");
    return next.startsWith("/") && isPage ? url.pathname + url.search : "/home";
  } catch {
    return "/home";
  }
}
