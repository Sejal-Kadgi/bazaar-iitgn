"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getToken, subscribeToSession } from "@/lib/api";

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
    if (isProtected && !getToken()) router.replace("/login");
  }, [isProtected, signedIn, router]);

  if (isProtected && !signedIn) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-500">
        Checking your login...
      </div>
    );
  }
  return children;
}
