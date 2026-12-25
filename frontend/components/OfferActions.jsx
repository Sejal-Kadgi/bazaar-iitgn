"use client";

import { useState } from "react";
import { apiFetch, errorMessage } from "@/lib/api";

const styles = {
  green: "bg-emerald-100 hover:bg-emerald-200 text-emerald-700",
  red: "bg-red-100 hover:bg-red-200 text-red-700",
  blue: "bg-blue-100 hover:bg-blue-200 text-blue-700",
  purple: "bg-purple-100 hover:bg-purple-200 text-purple-700",
};

function ActionButton({ color, ...props }) {
  return (
    <button
      type="button"
      className={`px-4 py-2 rounded-2xl font-medium transition disabled:opacity-50 ${styles[color]}`}
      {...props}
    />
  );
}

export const OFFER_STATUS = {
  pending: { label: "Pending", className: "bg-amber-100 text-amber-700" },
  countered: { label: "Countered", className: "bg-blue-100 text-blue-700" },
  accepted: { label: "Accepted", className: "bg-emerald-100 text-emerald-700" },
  completed: { label: "Completed", className: "bg-purple-100 text-purple-700" },
  rejected: { label: "Rejected", className: "bg-red-100 text-red-700" },
  withdrawn: { label: "Withdrawn", className: "bg-slate-200 text-slate-700" },
  cancelled: { label: "Cancelled", className: "bg-slate-200 text-slate-700" },
};

export function OfferStatus({ status }) {
  const { label, className } = OFFER_STATUS[status] || OFFER_STATUS.pending;
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium w-fit ${className}`}>
      {label}
    </span>
  );
}

// Shows only what this person can do with the offer right now.
export default function OfferActions({ offer, userEmail, onChanged }) {
  const [counterPrice, setCounterPrice] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isSeller = offer.seller_email === userEmail;
  const other = isSeller ? "buyer" : "seller";
  const isOpen = ["pending", "countered"].includes(offer.status);
  const isMyTurn = isOpen && offer.last_by !== userEmail;

  const send = async (action, details = {}) => {
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch(`/offers/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offer_id: offer.id, ...details }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(errorMessage(data, "That did not work. Please try again."));
        // Someone else changed it first, so show the current state
        if (res.status === 409) onChanged();
        return;
      }
      setCounterPrice("");
      setCancelling(false);
      onChanged();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const sendCounter = (e) => {
    e.preventDefault();
    send("counter", { counter_price: Number(counterPrice) });
  };

  return (
    <div className="space-y-3">
      {isMyTurn && (
        <div className="flex flex-wrap gap-3 items-center">
          <ActionButton color="green" disabled={busy} onClick={() => send("accept")}>
            Accept ₹{offer.current_price}
          </ActionButton>
          <ActionButton color="red" disabled={busy} onClick={() => send("reject")}>
            Reject
          </ActionButton>
          <form onSubmit={sendCounter} className="flex gap-2">
            <input
              type="number"
              min="1"
              max="1000000"
              required
              aria-label="Counter price"
              placeholder="Counter price"
              value={counterPrice}
              onChange={(e) => setCounterPrice(e.target.value)}
              className="w-36 px-3 py-2 rounded-2xl border border-slate-300 bg-white text-slate-900 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className={`px-4 py-2 rounded-2xl font-medium transition disabled:opacity-50 ${styles.blue}`}
            >
              Counter
            </button>
          </form>
        </div>
      )}

      {isOpen && !isMyTurn && (
        <div className="flex flex-wrap gap-3 items-center">
          <p className="text-sm text-amber-700 font-medium">Waiting for the {other} to reply.</p>
          <ActionButton color="red" disabled={busy} onClick={() => send("reject")}>
            Withdraw
          </ActionButton>
        </div>
      )}

      {offer.status === "accepted" && !cancelling && (
        <>
          <p className="text-sm text-emerald-700 font-medium">
            Deal agreed at ₹{offer.current_price}. Use the chat to arrange pickup.
          </p>
          {offer.seller_contact && (
            <p className="text-sm text-slate-700">Seller contact: {offer.seller_contact}</p>
          )}
          <div className="flex flex-wrap gap-3">
            {isSeller && (
              <ActionButton color="purple" disabled={busy} onClick={() => send("complete")}>
                Mark Complete
              </ActionButton>
            )}
            <ActionButton color="red" disabled={busy} onClick={() => setCancelling(true)}>
              Cancel Deal
            </ActionButton>
          </div>
        </>
      )}

      {offer.status === "accepted" && cancelling && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 space-y-3">
          <label className="block text-sm text-slate-700">
            Why are you cancelling? The {other} will see this. (optional)
            <input
              type="text"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-2 w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <ActionButton color="red" disabled={busy} onClick={() => send("cancel", { reason })}>
              Yes, cancel the deal
            </ActionButton>
            <ActionButton color="blue" disabled={busy} onClick={() => setCancelling(false)}>
              Keep the deal
            </ActionButton>
          </div>
        </div>
      )}

      {offer.status === "cancelled" && offer.cancel_reason && (
        <p className="text-sm text-slate-600">Reason: {offer.cancel_reason}</p>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
