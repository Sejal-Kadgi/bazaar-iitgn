"use client";

import { useState } from "react";
import { Pill } from "@/components/ui";
import { apiFetch, errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { showToast } from "@/lib/toast";

const OFFER_STATUS = {
  pending: ["Offer open", "yellow"],
  countered: ["New price suggested", "yellow"],
  accepted: ["Deal agreed", "green"],
  completed: ["Completed", "green"],
  rejected: ["Rejected", "red"],
  withdrawn: ["Withdrawn", "grey"],
  cancelled: ["Cancelled", "grey"],
};

const DONE = {
  accept: "Deal agreed. Use the chat to arrange pickup.",
  counter: "New price sent",
  complete: "Deal completed",
  cancel: "Deal cancelled",
};

export function OfferStatus({ status }) {
  const [label, color] = OFFER_STATUS[status] || OFFER_STATUS.pending;
  return <Pill color={color}>{label}</Pill>;
}

// Shows only what this person can do with the offer right now.
export default function OfferActions({ offer, userEmail, onChanged }) {
  const [counterPrice, setCounterPrice] = useState("");
  const [mode, setMode] = useState(""); // "counter" or "cancel" while that form is open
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
      showToast(DONE[action] || (isMyTurn ? "Offer rejected" : "Offer withdrawn"));
      setCounterPrice("");
      setMode("");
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
      {isMyTurn && mode !== "counter" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => send("accept")}
          >
            Accept {formatPrice(offer.current_price)}
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            disabled={busy}
            onClick={() => setMode("counter")}
          >
            Suggest a price
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => send("reject")}
          >
            Reject
          </button>
        </div>
      )}

      {isMyTurn && mode === "counter" && (
        <form onSubmit={sendCounter} className="flex flex-wrap items-end gap-2">
          <label>
            <span className="field-label">Your price (₹)</span>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="1000000"
              step="1"
              required
              autoFocus
              value={counterPrice}
              onChange={(e) => setCounterPrice(e.target.value)}
              className="field w-36"
            />
          </label>
          <button type="submit" disabled={busy} className="btn btn-primary min-h-12">
            Send price
          </button>
          <button type="button" onClick={() => setMode("")} className="btn btn-quiet min-h-12">
            Go back
          </button>
        </form>
      )}

      {isOpen && !isMyTurn && (
        <div className="flex flex-wrap items-center gap-3">
          <p>Waiting for the {other} to reply.</p>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => send("reject")}
          >
            Withdraw
          </button>
        </div>
      )}

      {offer.status === "accepted" && mode !== "cancel" && (
        <>
          <p>
            Agreed at <strong>{formatPrice(offer.current_price)}</strong>. Use the chat to arrange
            pickup.{isSeller && " Mark it complete after the exchange."}
          </p>
          {offer.seller_contact && (
            <p>
              Seller contact: <strong>{offer.seller_contact}</strong>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {isSeller && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => send("complete")}
              >
                Mark complete
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() => setMode("cancel")}
            >
              Cancel deal
            </button>
          </div>
        </>
      )}

      {offer.status === "accepted" && mode === "cancel" && (
        <div className="space-y-3 rounded-lg bg-chili-soft p-4">
          <label className="block">
            <span className="field-label">
              Why are you cancelling? The {other} will see this. (optional)
            </span>
            <input
              type="text"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="field"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-danger-solid"
              disabled={busy}
              onClick={() => send("cancel", { reason })}
            >
              Yes, cancel the deal
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={busy}
              onClick={() => setMode("")}
            >
              Keep the deal
            </button>
          </div>
        </div>
      )}

      {offer.status === "cancelled" && offer.cancel_reason && (
        <p className="text-muted">Reason: {offer.cancel_reason}</p>
      )}

      {error && (
        <p role="alert" className="font-semibold text-chili">
          {error}
        </p>
      )}
    </div>
  );
}
