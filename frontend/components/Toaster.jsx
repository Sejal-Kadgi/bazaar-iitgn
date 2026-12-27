"use client";

import { useSyncExternalStore } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { dismissToast, getNoToasts, getToasts, subscribeToToasts } from "@/lib/toast";

export default function Toaster() {
  const toasts = useSyncExternalStore(subscribeToToasts, getToasts, getNoToasts);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[120] flex flex-col items-center gap-2 px-4 md:bottom-8"
    >
      {toasts.map(({ id, message, kind }) => (
        <div
          key={id}
          role={kind === "error" ? "alert" : "status"}
          className={`toast pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-lg py-2 pl-4 pr-2 text-white shadow-lg ${
            kind === "error" ? "bg-chili" : "bg-ink"
          }`}
        >
          {kind === "error" ? (
            <CircleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <CircleCheck className="h-5 w-5 shrink-0 text-marigold" aria-hidden="true" />
          )}
          <p className="flex-1 py-1">{message}</p>
          <button
            type="button"
            onClick={() => dismissToast(id)}
            aria-label="Dismiss"
            className="rounded-md p-2 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
