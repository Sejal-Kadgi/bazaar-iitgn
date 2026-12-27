"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/api";
import { LISTING_REPORT_REASONS, USER_REPORT_REASONS } from "@/lib/constants";
import { useEscape } from "@/lib/useEscape";

// `target` is { target_type: "listing", target_id } or { target_type: "user", target_user_email }
export default function ReportModal({ target, onClose }) {
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEscape(onClose);

  const isListing = target.target_type === "listing";
  const reasons = isListing ? LISTING_REPORT_REASONS : USER_REPORT_REASONS;
  const needsDetails = reason === "Something else";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSending(true);
    try {
      const res = await apiFetch(`/reports/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...target, reason, description }),
      });
      if (res.ok) {
        setSent(true);
      } else {
        setError(errorMessage(await res.json(), "The report could not be sent"));
      }
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200 p-6"
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <h2 id="report-title" className="text-xl font-bold text-slate-900">
            {isListing ? "Report this listing" : "Report this seller"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            autoFocus
            className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition"
          >
            <X className="w-5 h-5 text-slate-700" />
          </button>
        </div>

        {sent ? (
          <p role="status" className="text-slate-700">
            Thank you. An admin will check your report. The seller is not told who sent it.
          </p>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-slate-700 mb-2">What is wrong?</legend>
              {reasons.map((option) => (
                <label
                  key={option}
                  className="flex items-center gap-3 p-3 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-800 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="reason"
                    value={option}
                    required
                    checked={reason === option}
                    onChange={() => setReason(option)}
                  />
                  {option}
                </label>
              ))}
            </fieldset>

            <label className="block mt-4 text-sm font-medium text-slate-700">
              Details {needsDetails ? "" : "(optional)"}
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required={needsDetails}
                maxLength={2000}
                rows={3}
                className="mt-2 w-full px-4 py-3 rounded-2xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 font-normal"
              />
            </label>

            {error && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={sending}
              className="mt-4 w-full py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-semibold transition disabled:opacity-60"
            >
              {sending ? "Sending..." : "Send Report"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
