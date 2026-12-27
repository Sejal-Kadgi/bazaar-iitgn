"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import Modal from "@/components/Modal";
import { apiFetch, errorMessage } from "@/lib/api";
import { showToast } from "@/lib/toast";

const MEANINGS = ["", "Bad", "Poor", "Okay", "Good", "Excellent"];

export default function ReviewModal({ transactionId, onClose, onSaved }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      const res = await apiFetch(`/reviews/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transaction_id: transactionId, rating, comment }),
      });
      if (!res.ok) {
        setError(errorMessage(await res.json(), "The review could not be sent"));
        return;
      }
      showToast("Review sent. Thank you.");
      onSaved();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal title="Review this seller" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <fieldset>
          <legend className="field-label">How did the deal go?</legend>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((number) => (
              <button
                key={number}
                type="button"
                onClick={() => setRating(number)}
                aria-label={`${number} out of 5, ${MEANINGS[number]}`}
                aria-pressed={rating === number}
                className="rounded-lg p-2 hover:bg-marigold-soft"
              >
                <Star
                  className={`h-8 w-8 ${
                    number <= rating ? "fill-marigold text-[#c98d00]" : "text-[#a9b9b0]"
                  }`}
                />
              </button>
            ))}
            <span className="ml-2 font-semibold">{MEANINGS[rating]}</span>
          </div>
        </fieldset>
        <label className="mt-4 block">
          <span className="field-label">Comment (optional)</span>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Was the item as described? Did they turn up on time?"
            className="field"
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 font-semibold text-chili">
            {error}
          </p>
        )}
        <button type="submit" disabled={sending} className="btn btn-primary mt-5 w-full">
          {sending ? "Sending..." : "Send review"}
        </button>
      </form>
    </Modal>
  );
}
