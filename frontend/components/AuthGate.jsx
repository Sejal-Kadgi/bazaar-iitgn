"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getToken, subscribeToSession } from "@/lib/api";
import { loginLink } from "@/lib/session";

const PROTECTED_PAGES = ["/sell", "/dashboard", "/chat", "/profile", "/admin"];

// Sends signed-out visitors to the login page. The backend still checks every request.
export default function AuthGate({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const isProtected = PROTECTED_PAGES.some(
    (page) => pathname === page || pathname?.startsWith(`${page}/`)
  );

  const signedIn = useSyncExternalStore(
    subscribeToSession,
    () => Boolean(getToken()),
    () => false
  );

  useEffect(() => {
    if (isProtected && !getToken()) router.replace(loginLink());
  }, [isProtected, signedIn, router]);

  if (isProtected && !signedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted">
        Checking your login...
      </div>
    );
  }
  return children;
}
