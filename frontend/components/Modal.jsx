"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useEscape } from "@/lib/useEscape";

// A sheet from the bottom on phones, a centred dialog on larger screens.
export default function Modal({ title, onClose, children }) {
  const boxRef = useRef(null);
  useEscape(onClose);

  // Keep the keyboard inside the dialog, and give focus back when it closes
  useEffect(() => {
    const before = document.activeElement;
    const box = boxRef.current;
    if (!box.contains(document.activeElement)) box.focus();
    document.body.style.overflow = "hidden";

    const keepInside = (e) => {
      if (e.key !== "Tab") return;
      const items = [...box.querySelectorAll("a[href], button, input, select, textarea")].filter(
        (item) => !item.disabled
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    box.addEventListener("keydown", keepInside);
    return () => {
      box.removeEventListener("keydown", keepInside);
      document.body.style.overflow = "";
      before?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-ink/55 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none sm:rounded-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-leaf-soft"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
