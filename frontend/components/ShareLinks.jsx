"use client";

import { useState } from "react";
import { Link2, Share2 } from "lucide-react";

// Shares only the title, price and address of an item, never the seller's details.
export default function ShareLinks({ listing, listingId }) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/item-details?id=${listingId}`;
  const text = `${listing.title} for ₹${listing.price} on Bazaar@IITGN: ${url}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("Copy this link:", url);
    }
  };

  const style =
    "flex items-center justify-center gap-2 py-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 font-medium transition";

  return (
    <div className="grid grid-cols-2 gap-4">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={style}
      >
        <Share2 className="w-4 h-4 text-emerald-600" />
        WhatsApp
      </a>
      <button type="button" onClick={handleCopy} className={style}>
        <Link2 className="w-4 h-4 text-blue-600" />
        <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
      </button>
    </div>
  );
}
