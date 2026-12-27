"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck, Flag, Heart, MessageCircle, Star } from "lucide-react";
import ListingCard from "@/components/ListingCard";
import MakeOfferModal from "@/components/MakeOfferModal";
import OfferActions, { OfferStatus } from "@/components/OfferActions";
import PhotoGallery from "@/components/PhotoGallery";
import ReportModal from "@/components/ReportModal";
import ReviewModal from "@/components/ReviewModal";
import ShareLinks from "@/components/ShareLinks";
import SiteHeader from "@/components/SiteHeader";
import { Avatar, EmptyState, ItemStatus, PriceTag } from "@/components/ui";
import { apiFetch, errorMessage } from "@/lib/api";
import { openChat } from "@/lib/chat";
import { formatPrice } from "@/lib/format";
import { loginLink, useSession } from "@/lib/session";
import { timeAgo } from "@/lib/time";
import { showError, showToast } from "@/lib/toast";

const ACTIVE_OFFERS = ["pending", "countered", "accepted"];

// Returns the data, or null if this part could not be loaded.
async function fetchPart(path) {
  try {
    const res = await apiFetch(path);
    return res.ok ? await res.json() : null;
  } catch (error) {
    console.error(`Error fetching ${path}:`, error);
    return null;
  }
}

function Stars({ rating }) {
  return (
    <span className="inline-flex" role="img" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((number) => (
        <Star
          key={number}
          className={`h-4 w-4 ${
            number <= Math.round(rating) ? "fill-marigold text-[#c98d00]" : "text-[#a9b9b0]"
          }`}
        />
      ))}
    </span>
  );
}

function SellerPanel({ listing, seller, reviews }) {
  const name = seller?.full_name || listing.owner_email?.split("@")[0];
  if (!listing.owner_email) {
    return (
      <p>
        <Link href={loginLink()} className="link">
          Log in to see the seller
        </Link>{" "}
        and make an offer.
      </p>
    );
  }

  const list = reviews?.reviews || [];
  const total = list.reduce((sum, review) => sum + (review.rating || 0), 0);
  const average = list.length ? (total / list.length).toFixed(1) : 0;
  const deals = seller?.karma?.successful_trades;

  return (
    <>
      <div className="flex items-center gap-3">
        <Avatar name={name} />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-bold">
            <span className="truncate">{name}</span>
            {seller?.verified && (
              <BadgeCheck className="h-5 w-5 shrink-0 text-leaf" aria-label="Verified IITGN email" />
            )}
          </p>
          <p className="truncate text-sm text-muted">{listing.owner_email}</p>
        </div>
      </div>

      {seller && (
        <p className="mt-3">
          <strong>{seller.karma?.trust_label}</strong> with {deals} completed{" "}
          {deals === 1 ? "deal" : "deals"} and {seller.stats?.listings ?? 0}{" "}
          {seller.stats?.listings === 1 ? "item" : "items"} listed.
        </p>
      )}

      {list.length > 0 ? (
        <div className="mt-3">
          <p className="flex flex-wrap items-center gap-2">
            <Stars rating={average} />
            <strong>{average}</strong> from {reviews.count}{" "}
            {reviews.count === 1 ? "review" : "reviews"}
          </p>
          <ul className="mt-2 divide-y divide-line">
            {list.slice(0, 3).map((review) => (
              <li key={review.id} className="py-3">
                <Stars rating={review.rating} />
                <p className="break-words">{review.comment?.trim() || "No written comment."}</p>
                <p className="text-sm text-muted">{review.reviewer_name}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        reviews && <p className="mt-1 text-muted">No reviews yet.</p>
      )}
    </>
  );
}

function ItemDetails({ listingId }) {
  const router = useRouter();
  const { email } = useSession();

  const [listing, setListing] = useState(null);
  const [state, setState] = useState("loading"); // loading, ready, missing, failed
  const [seller, setSeller] = useState(null);
  const [reviews, setReviews] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [isSaved, setIsSaved] = useState(false);
  const [myOffer, setMyOffer] = useState(null);
  const [deal, setDeal] = useState(null);
  const [dialog, setDialog] = useState(""); // "offer" or "review"
  const [reportTarget, setReportTarget] = useState(null);
  const [openingChat, setOpeningChat] = useState(false);

  const fetchMyOffer = useCallback(async () => {
    const data = await fetchPart(`/offers/buyer/${encodeURIComponent(email)}`);
    if (!data) return;
    const offer = data.find((item) => item.listing_id === listingId) || null;
    setMyOffer(offer);
    setDeal(
      offer?.status === "completed" ? await fetchPart(`/transactions/by-offer/${offer.id}`) : null
    );
  }, [email, listingId]);

  // Shows the item as soon as it arrives. The rest is requested at the same time.
  const fetchListingDetails = useCallback(async () => {
    if (email) {
      fetchMyOffer();
      fetchPart(`/watchlist/${encodeURIComponent(email)}`).then(
        (data) => data && setIsSaved(data.some((item) => String(item.id) === listingId))
      );
    }

    try {
      const res = await apiFetch(`/listings/${listingId}`);
      if (!res.ok) {
        setState(res.status >= 500 ? "failed" : "missing");
        return;
      }
      const data = await res.json();
      setListing(data);
      setState("ready");

      // Seller details are only shown to people who are logged in
      const owner = email && data.owner_email ? encodeURIComponent(data.owner_email) : "";
      if (owner) {
        fetchPart(`/user/profile/${owner}`).then(setSeller);
        fetchPart(`/reviews/user/${owner}`).then(setReviews);
      }
      const others = await fetchPart(
        `/listings/search?${new URLSearchParams({ category: data.category || "" })}`
      );
      setSimilar((others?.items || []).filter((item) => item.id !== listingId).slice(0, 4));
    } catch (error) {
      console.error("Error fetching item details:", error);
      setState("failed");
    }
  }, [email, listingId, fetchMyOffer]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchListingDetails();
  }, [fetchListingDetails]);

  // Sends visitors to log in, and brings them back here afterwards
  const needsLogin = () => {
    if (email) return false;
    router.push(loginLink());
    return true;
  };

  const handleToggleSave = async () => {
    if (needsLogin()) return;
    const wasSaved = isSaved;
    setIsSaved(!wasSaved);
    try {
      const res = wasSaved
        ? await apiFetch(`/watchlist/remove?listing_id=${encodeURIComponent(listingId)}`, {
            method: "DELETE",
          })
        : await apiFetch(`/watchlist/add`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ listing_id: listingId }),
          });
      if (!res.ok) throw new Error(errorMessage(await res.json(), "Could not save the item"));
      showToast(wasSaved ? "Removed from saved" : "Saved to your dashboard");
    } catch (error) {
      setIsSaved(wasSaved);
      showError(error.message || "Could not save the item");
    }
  };

  const handleChatSeller = async () => {
    if (needsLogin()) return;
    setOpeningChat(true);
    try {
      router.push(await openChat(listingId, listing.owner_email));
    } catch (error) {
      showError(error.message);
      setOpeningChat(false);
    }
  };

  if (state === "loading") {
    return (
      <div
        role="status"
        aria-label="Loading item"
        className="mx-auto grid max-w-6xl animate-pulse gap-8 sm:p-4 lg:grid-cols-[3fr_2fr] lg:pt-8"
      >
        <div className="aspect-square bg-line sm:aspect-[4/3] sm:rounded-xl" />
        <div className="space-y-4 px-4 sm:px-0">
          <div className="h-8 w-4/5 rounded bg-line" />
          <div className="h-10 w-32 rounded bg-line" />
          <div className="h-32 rounded bg-line" />
        </div>
      </div>
    );
  }

  if (state !== "ready") {
    return (
      <main className="mx-auto max-w-xl p-4 pt-10">
        <div className="panel">
          {state === "failed" ? (
            <div role="alert" className="px-4 py-12 text-center">
              <p className="text-lg font-bold">This item could not be loaded</p>
              <p className="mt-1 text-muted">Check your internet connection, then try again.</p>
              <button type="button" onClick={fetchListingDetails} className="btn btn-primary mt-5">
                Try again
              </button>
            </div>
          ) : (
            <EmptyState
              title="Item not found"
              text="The seller may have removed it."
              action="See other items"
              href="/home"
            />
          )}
        </div>
      </main>
    );
  }

  const status = listing.status || "available";
  const isOwner = Boolean(email) && listing.owner_email === email;
  const hasActiveOffer = ACTIVE_OFFERS.includes(myOffer?.status);
  const offerLabel = { reserved: "Reserved", sold: "Sold" }[status] ||
    (hasActiveOffer ? "Offer sent" : "Make offer");
  const facts = [
    ["Condition", listing.condition || "Good"],
    ["Pickup", listing.hostel || "Campus"],
    ["Category", listing.category || "Other"],
    ["Posted", timeAgo(listing.created_at)],
  ];

  // The same buttons are at the bottom of the screen on phones and beside the photos on computers
  const actions = isOwner ? (
    <Link href={`/sell?edit=${listingId}`} className="btn btn-primary min-h-12 flex-1">
      Edit your listing
    </Link>
  ) : (
    <>
      <button
        type="button"
        onClick={handleToggleSave}
        aria-pressed={isSaved}
        aria-label={isSaved ? "Remove from saved" : "Save"}
        className="btn btn-quiet min-h-12 px-3.5"
      >
        <Heart className={`h-5 w-5 ${isSaved ? "fill-chili text-chili" : ""}`} />
      </button>
      <button
        type="button"
        onClick={handleChatSeller}
        disabled={openingChat}
        className="btn btn-quiet min-h-12 flex-1"
      >
        <MessageCircle className="h-5 w-5" aria-hidden="true" />
        {openingChat ? "Opening..." : "Chat"}
      </button>
      <button
        type="button"
        onClick={() => needsLogin() || setDialog("offer")}
        disabled={status !== "available" || hasActiveOffer}
        className="btn btn-primary min-h-12 flex-1"
      >
        {offerLabel}
      </button>
    </>
  );

  return (
    <>
      <main className="mx-auto max-w-6xl pb-32 sm:px-4 sm:pt-6 md:pb-12">
        <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr] lg:gap-10">
          <PhotoGallery images={listing.images} title={listing.title} />

          <div className="space-y-6 px-4 sm:px-0 lg:row-span-2">
            <div>
              <h1 className="break-words text-2xl font-bold leading-tight sm:text-3xl">
                {listing.title || "Untitled item"}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <PriceTag price={listing.price} off={status !== "available"} className="text-3xl" />
                <ItemStatus status={status} />
              </div>
            </div>

            <div className="hidden gap-2 md:flex">{actions}</div>

            {myOffer && (
              <section className="rounded-xl border-2 border-marigold bg-white p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold">Your offer: {formatPrice(myOffer.current_price)}</h2>
                  <OfferStatus status={myOffer.status} />
                </div>
                <OfferActions
                  offer={myOffer}
                  userEmail={email}
                  onChanged={fetchListingDetails}
                />
                {deal && !deal.buyer_reviewed && (
                  <button
                    type="button"
                    onClick={() => setDialog("review")}
                    className="btn btn-primary"
                  >
                    <Star className="h-4 w-4" aria-hidden="true" />
                    Leave a review
                  </button>
                )}
                {deal?.buyer_reviewed && <p>You have already reviewed this seller.</p>}
              </section>
            )}

            <dl className="grid grid-cols-2 gap-x-6 border-y border-line">
              {facts.map(([name, value], index) => (
                <div key={name} className={`py-3 ${index > 1 ? "border-t border-line" : ""}`}>
                  <dt className="text-sm text-muted">{name}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>

            <section>
              <h2 className="mb-2 text-lg font-bold">Description</h2>
              <p className="whitespace-pre-wrap break-words">
                {listing.description || "The seller has not added a description."}
              </p>
            </section>

            <section className="panel p-4">
              <h2 className="mb-3 text-lg font-bold">Seller</h2>
              <SellerPanel listing={listing} seller={seller} reviews={reviews} />
            </section>

            <ShareLinks listing={listing} listingId={listingId} />

            {!isOwner && (
              <div>
                <p>
                  Meet on campus, and pay only when you have the item.{" "}
                  <Link href="/safety" className="link">
                    Safety tips
                  </Link>
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-5 text-sm">
                  <Flag className="h-4 w-4 text-muted" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() =>
                      needsLogin() ||
                      setReportTarget({ target_type: "listing", target_id: listingId })
                    }
                    className="min-h-11 font-semibold text-muted underline underline-offset-4 hover:text-chili"
                  >
                    Report listing
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      needsLogin() ||
                      setReportTarget({
                        target_type: "user",
                        target_user_email: listing.owner_email,
                      })
                    }
                    className="min-h-11 font-semibold text-muted underline underline-offset-4 hover:text-chili"
                  >
                    Report seller
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {similar.length > 0 && (
          <section className="mt-10 px-4 sm:px-0">
            <h2 className="mb-4 text-xl font-bold">More in {listing.category}</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
              {similar.map((item) => (
                <ListingCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-line bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
        {actions}
      </div>

      {dialog === "offer" && (
        <MakeOfferModal
          listing={{ ...listing, id: listingId }}
          onClose={() => setDialog("")}
          onOfferSuccess={() => {
            setDialog("");
            fetchListingDetails();
          }}
        />
      )}
      {dialog === "review" && (
        <ReviewModal
          transactionId={deal.id}
          onClose={() => setDialog("")}
          onSaved={() => {
            setDialog("");
            fetchListingDetails();
          }}
        />
      )}
      {reportTarget && (
        <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />
      )}
    </>
  );
}

function ItemDetailsContent() {
  const listingId = useSearchParams().get("id") || "";
  return (
    <div className="min-h-screen">
      <SiteHeader back="/home" title="Item" />
      {/* The key starts fresh when a similar item is opened */}
      <ItemDetails key={listingId} listingId={listingId} />
    </div>
  );
}

export default function ItemDetailsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <ItemDetailsContent />
    </Suspense>
  );
}
