"use client";

import { useState } from "react";
import ListingImage from "@/components/ListingImage";
import Modal from "@/components/Modal";
import { PriceTag } from "@/components/ui";
import { apiFetch, errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { showToast } from "@/lib/toast";

// Round amounts just below the asking price, such as 2,900 and 2,600 for 3,200
function suggestions(price) {
  const step = price >= 1000 ? 100 : 10;
  const lower = [0.9, 0.8].map((part) => Math.round((price * part) / step) * step);
  return [...new Set([price, ...lower])].filter((amount) => amount > 0 && amount <= price);
}

export default function MakeOfferModal({ listing, onClose, onOfferSuccess }) {
  const [offerPrice, setOfferPrice] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      const res = await apiFetch(`/offers/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listing_id: listing.id, offer_price: Number(offerPrice) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(errorMessage(data, "The offer could not be sent"));
        return;
      }
      showToast(`Offer of ${formatPrice(Number(offerPrice))} sent`);
      onOfferSuccess(data.offer);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal title="Make an offer" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="flex items-center gap-4">
          <ListingImage
            src={listing.images?.[0]}
            width={200}
            alt=""
            className="h-16 w-16 rounded-lg bg-line object-cover"
          />
          <div className="min-w-0">
            <p className="line-clamp-2 font-semibold">{listing.title}</p>
            <PriceTag price={listing.price} className="mt-1" />
          </div>
        </div>

        <label className="mt-5 block">
          <span className="field-label">Your offer (₹)</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="1000000"
            step="1"
            required
            autoFocus
            value={offerPrice}
            onChange={(e) => setOfferPrice(e.target.value)}
            className="field text-2xl font-bold"
          />
        </label>

        <div className="mt-3 flex flex-wrap gap-2">
          {suggestions(listing.price).map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => setOfferPrice(String(amount))}
              aria-pressed={offerPrice === String(amount)}
              className="btn btn-quiet aria-pressed:border-leaf aria-pressed:bg-leaf-soft"
            >
              {formatPrice(amount)}
            </button>
          ))}
        </div>

        <p className="hint mt-3">The seller can accept, reject or suggest another price.</p>
        {error && (
          <p role="alert" className="mt-3 font-semibold text-chili">
            {error}
          </p>
        )}
        <button type="submit" disabled={sending} className="btn btn-primary mt-5 w-full">
          {sending ? "Sending..." : "Send offer"}
        </button>
      </form>
    </Modal>
  );
}
