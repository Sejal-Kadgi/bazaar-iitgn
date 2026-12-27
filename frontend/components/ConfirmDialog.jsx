"use client";

import { useState } from "react";
import { useEscape } from "@/lib/useEscape";

// Asks before an important action. Set `askReason` to also collect a reason.
export default function ConfirmDialog({ title, text, confirmLabel, askReason, onConfirm, onClose }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEscape(onClose);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const problem = await onConfirm(reason.trim());
    if (problem) {
      setError(problem);
      setBusy(false);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 p-6"
      >
        <h2 id="confirm-title" className="text-xl font-bold text-slate-900">
          {title}
        </h2>
        <p className="text-slate-600 mt-2">{text}</p>

        {askReason && (
          <label className="block mt-4 text-sm font-medium text-slate-700">
            {askReason}
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              maxLength={300}
              className="mt-2 w-full px-4 py-3 rounded-2xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 font-normal"
            />
          </label>
        )}

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-3 mt-6">
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="flex-1 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold transition"
          >
            Go back
          </button>
          <button
            type="submit"
            disabled={busy}
            className="flex-1 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-semibold transition disabled:opacity-60"
          >
            {busy ? "Please wait..." : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
