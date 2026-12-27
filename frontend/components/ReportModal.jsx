"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import { apiFetch, errorMessage } from "@/lib/api";
import { LISTING_REPORT_REASONS, USER_REPORT_REASONS } from "@/lib/constants";

// `target` is { target_type: "listing", target_id } or { target_type: "user", target_user_email }
export default function ReportModal({ target, onClose }) {
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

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
    <Modal title={isListing ? "Report this listing" : "Report this seller"} onClose={onClose}>
      {sent ? (
        <>
          <p role="status">
            Thank you. An admin will check your report. The seller is not told who sent it.
          </p>
          <button type="button" onClick={onClose} className="btn btn-primary mt-5 w-full">
            Done
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <fieldset>
            <legend className="field-label">What is wrong?</legend>
            <div className="divide-y divide-line rounded-lg border border-line">
              {reasons.map((option) => (
                <label
                  key={option}
                  className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-leaf-soft"
                >
                  <input
                    type="radio"
                    name="reason"
                    value={option}
                    required
                    checked={reason === option}
                    onChange={() => setReason(option)}
                    className="h-5 w-5 accent-leaf"
                  />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="mt-4 block">
            <span className="field-label">Details {needsDetails ? "" : "(optional)"}</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required={needsDetails}
              maxLength={2000}
              rows={3}
              className="field"
            />
          </label>

          {error && (
            <p role="alert" className="mt-3 font-semibold text-chili">
              {error}
            </p>
          )}

          <button type="submit" disabled={sending} className="btn btn-danger-solid mt-5 w-full">
            {sending ? "Sending..." : "Send report"}
          </button>
        </form>
      )}
    </Modal>
  );
}
