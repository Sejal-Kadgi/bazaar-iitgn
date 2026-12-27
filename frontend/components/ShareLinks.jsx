"use client";

import { Link2, Share2 } from "lucide-react";
import { formatPrice } from "@/lib/format";
import { showToast } from "@/lib/toast";

// Shares only the title, price and address of an item, never the seller's details.
export default function ShareLinks({ listing, listingId }) {
  const url = `${window.location.origin}/item-details?id=${listingId}`;
  const text = `${listing.title} for ${formatPrice(listing.price)} on Bazaar@IITGN: ${url}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link copied");
    } catch {
      window.prompt("Copy this link:", url);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-quiet"
      >
        <Share2 className="h-4 w-4 text-leaf" aria-hidden="true" />
        Share on WhatsApp
      </a>
      <button type="button" onClick={handleCopy} className="btn btn-quiet">
        <Link2 className="h-4 w-4 text-leaf" aria-hidden="true" />
        Copy link
      </button>
    </div>
  );
}
