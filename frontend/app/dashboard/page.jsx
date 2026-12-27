"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShoppingBag,
  ArrowLeft,
  LayoutDashboard,
  Package,
  Tag,
  Heart,
  Bell,
  Clock3,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/api";
import { timeAgo } from "@/lib/time";
import ChatInbox from "@/components/ChatInbox";
import OfferActions, { OfferStatus } from "@/components/OfferActions";

const isActiveOffer = (offer) => ["pending", "countered", "accepted"].includes(offer.status);

function OfferCard({ offer, userEmail, onChanged }) {
  const isSeller = offer.seller_email === userEmail;
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900">
            {offer.listing_exists ? (
              <Link href={`/item-details?id=${offer.listing_id}`} className="hover:underline">
                {offer.listing_title}
              </Link>
            ) : (
              offer.listing_title
            )}
          </h3>
          <p className="text-sm text-slate-500 mt-1 break-words">
            {isSeller ? `Buyer: ${offer.buyer_email}` : `Seller: ${offer.seller_email}`}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            Listed at ₹{offer.original_price} · Offer ₹{offer.current_price}
          </p>
        </div>
        <OfferStatus status={offer.status} />
      </div>
      <OfferActions offer={offer} userEmail={userEmail} onChanged={onChanged} />
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();

  const [userEmail, setUserEmail] = useState("");

  const [myListings, setMyListings] = useState([]);
  const [sellerOffers, setSellerOffers] = useState([]); // offers on my listings
  const [buyerOffers, setBuyerOffers] = useState([]);   // offers I made
  const [watchlistItems, setWatchlistItems] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [stats, setStats] = useState({
    listings: 0,
    sellerOffers: 0,
    buyerOffers: 0,
    watchlist: 0,
    alerts: 0,
  });

  const fetchDashboardData = async (email) => {
    try {
      const [listingsRes, sellerOffersRes, buyerOffersRes, watchlistRes, notificationsRes] =
        await Promise.all([
          apiFetch(`/listings/my/${encodeURIComponent(email)}`),
          apiFetch(`/offers/seller/${encodeURIComponent(email)}`),
          apiFetch(`/offers/buyer/${encodeURIComponent(email)}`),
          apiFetch(`/watchlist/${encodeURIComponent(email)}`),
          apiFetch(`/notifications/${encodeURIComponent(email)}`),
        ]);

      const responses = [listingsRes, sellerOffersRes, buyerOffersRes, watchlistRes, notificationsRes];
      setLoadFailed(responses.some((res) => !res.ok));
      const [listingsData, sellerOffersData, buyerOffersData, watchlistData, notificationsData] =
        await Promise.all(responses.map((res) => (res.ok ? res.json() : [])));

      setMyListings(
        listingsData.map((item) => ({
          id: item.id || item._id,
          title: item.title,
          price: `₹${item.price}`,
          status: item.status
            ? item.status.charAt(0).toUpperCase() + item.status.slice(1)
            : "Available",
          postedAt: item.created_at,
          hidden: Boolean(item.is_hidden),
        }))
      );

      setSellerOffers(sellerOffersData);
      setBuyerOffers(buyerOffersData);

      setWatchlistItems(
        watchlistData.map((item) => ({
          id: item.id || item._id,
          title: item.title || "Watchlisted Item",
          price: item.price ? `₹${item.price}` : "Price unavailable",
        }))
      );

      setNotifications(notificationsData);

      setStats({
        listings: listingsData.filter((item) => item.status !== "sold").length,
        sellerOffers: sellerOffersData.filter(isActiveOffer).length,
        buyerOffers: buyerOffersData.filter(isActiveOffer).length,
        watchlist: watchlistData.length,
        alerts: notificationsData.filter((note) => !note.read).length,
      });
    } catch (error) {
      console.error("Error fetching dashboard data:", error);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const handleViewListing = (listingId) => {
    router.push(`/item-details?id=${listingId}`);
  };

  const handleEditListing = (listingId) => {
    router.push(`/sell?edit=${listingId}`);
  };

  useEffect(() => {
    const savedEmail = localStorage.getItem("userEmail");
    if (savedEmail) {
      setUserEmail(savedEmail);
      fetchDashboardData(savedEmail);
    }
  }, []);

  const handleDeleteListing = async (listingId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this listing?"
    );

    if (!confirmed) return;

    try {
      const res = await apiFetch(`/listings/${listingId}`, {
        method: "DELETE",
      });

      const data = await res.json();

      if (res.ok) {
        setMyListings((prev) => prev.filter((item) => item.id !== listingId));
        fetchDashboardData(userEmail);
        alert("Listing deleted successfully");
      } else {
        alert(data.detail || "Failed to delete listing");
      }
    } catch (error) {
      console.error("Error deleting listing:", error);
      alert("Error deleting listing");
    }
  };

  const handleSetStatus = async (listingId, status) => {
    if (
      status === "sold" &&
      !window.confirm("Mark this item as sold? Any open offers on it will be closed.")
    ) {
      return;
    }

    try {
      const res = await apiFetch(`/listings/${listingId}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) alert(errorMessage(await res.json(), "Failed to update the item"));
      fetchDashboardData(userEmail);
    } catch (error) {
      console.error("Error updating item status:", error);
      alert("Error updating the item");
    }
  };

  const handleReadAlerts = async () => {
    const res = await apiFetch(`/notifications/read-all/${encodeURIComponent(userEmail)}`, {
      method: "PUT",
    });
    if (res.ok) {
      setNotifications((prev) => prev.map((note) => ({ ...note, read: true })));
      setStats((prev) => ({ ...prev, alerts: 0 }));
    }
  };

  const handleRemoveWatchlist = async (listingId) => {
    try {
      const res = await apiFetch(
        `/watchlist/remove?listing_id=${encodeURIComponent(listingId)}`,
        {
          method: "DELETE",
        }
      );

      const data = await res.json();

      if (res.ok) {
        fetchDashboardData(userEmail);
      } else {
        alert(data.detail || "Failed to remove from watchlist");
      }
    } catch (error) {
      console.error("Error removing watchlist item:", error);
      alert("Error removing from watchlist");
    }
  };

  // Items sold to a buyer on this site cannot be put back on sale
  const soldHere = new Set(
    sellerOffers.filter((offer) => offer.status === "completed").map((offer) => offer.listing_id)
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link
            href="/home"
            className="flex items-center gap-3 text-2xl font-bold text-slate-900"
          >
            <ShoppingBag className="w-8 h-8 text-blue-600" />
            <span>Bazaar@IITGN</span>
          </Link>

          <Link
            href="/home"
            className="flex items-center gap-2 text-slate-600 hover:text-blue-600 font-medium"
          >
            <ArrowLeft className="w-5 h-5" />
            Back to Home
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 mb-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <LayoutDashboard className="w-8 h-8 text-blue-600" />
                <h1 className="text-3xl font-bold text-slate-900">My Dashboard</h1>
              </div>
              <p className="text-slate-500">
                Active hub for your marketplace activity
              </p>
              <p className="text-sm text-slate-400 mt-2">
                {userEmail || "user@iitgn.ac.in"}
              </p>
            </div>

            <Link
              href="/sell"
              className="inline-flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-2xl font-semibold transition"
            >
              + Add New Listing
            </Link>
          </div>
        </div>

        {loadFailed && (
          <p role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 mb-8">
            Some of your dashboard could not be loaded. Please refresh the page.
          </p>
        )}

        <section className="grid sm:grid-cols-2 lg:grid-cols-5 gap-5 mb-8">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center gap-3 mb-3">
              <Package className="w-6 h-6 text-blue-600" />
              <h3 className="font-semibold text-slate-800">Items Selling</h3>
            </div>
            <p className="text-3xl font-bold text-slate-900">{stats.listings}</p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center gap-3 mb-3">
              <Tag className="w-6 h-6 text-amber-600" />
              <h3 className="font-semibold text-slate-800">Open Offers Received</h3>
            </div>
            <p className="text-3xl font-bold text-slate-900">{stats.sellerOffers}</p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center gap-3 mb-3">
              <Tag className="w-6 h-6 text-indigo-600" />
              <h3 className="font-semibold text-slate-800">My Open Offers</h3>
            </div>
            <p className="text-3xl font-bold text-slate-900">{stats.buyerOffers}</p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center gap-3 mb-3">
              <Heart className="w-6 h-6 text-pink-600" />
              <h3 className="font-semibold text-slate-800">Watchlist</h3>
            </div>
            <p className="text-3xl font-bold text-slate-900">{stats.watchlist}</p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center gap-3 mb-3">
              <Bell className="w-6 h-6 text-emerald-600" />
              <h3 className="font-semibold text-slate-800">New Alerts</h3>
            </div>
            <p className="text-3xl font-bold text-slate-900">{stats.alerts}</p>
          </div>
        </section>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-2xl font-bold text-slate-900 mb-5">Items I’m Selling</h2>

              <div className="space-y-4">
                {myListings.length > 0 ? (
                  myListings.map((item) => (
                    <div
                      key={item.id}
                      className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                    >
                      <div>
                        <h3 className="font-semibold text-slate-900">{item.title}</h3>
                        <p className="text-sm text-slate-500 mt-1">
                          {item.price} · posted {timeAgo(item.postedAt)}
                        </p>
                        {item.hidden && (
                          <p className="text-sm text-red-600 mt-1">
                            Hidden from other people by moderation. See your alerts for the reason.
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3 flex-wrap">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            item.status === "Available"
                              ? "bg-emerald-100 text-emerald-700"
                              : item.status === "Reserved"
                              ? "bg-amber-100 text-amber-700"
                              : item.status === "Sold"
                              ? "bg-red-100 text-red-700"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {item.status}
                        </span>

                        {item.status === "Available" && (
                          <button
                            onClick={() => handleSetStatus(item.id, "sold")}
                            className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-sm text-slate-700"
                          >
                            Mark as sold
                          </button>
                        )}

                        {item.status === "Sold" && !soldHere.has(item.id) && (
                          <button
                            onClick={() => handleSetStatus(item.id, "available")}
                            className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-sm text-slate-700"
                          >
                            Sell again
                          </button>
                        )}

                        <button
                          onClick={() => handleViewListing(item.id)}
                          className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100"
                          title="View listing"
                        >
                          <Eye className="w-4 h-4 text-slate-700" />
                        </button>

                        <button
                          onClick={() => handleEditListing(item.id)}
                          className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100"
                          title="Edit listing"
                        >
                          <Pencil className="w-4 h-4 text-slate-700" />
                        </button>

                        <button
                          onClick={() => handleDeleteListing(item.id)}
                          className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-red-50"
                          title="Delete listing"
                        >
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500">{loading ? "Loading..." : "No listings yet."}</p>
                )}
              </div>
            </section>

            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-2xl font-bold text-slate-900 mb-2">Messages</h2>
              {userEmail && <ChatInbox userEmail={userEmail} />}
            </section>

            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-2xl font-bold text-slate-900 mb-5">Offers on My Listings</h2>

              <div className="space-y-4">
                {sellerOffers.length > 0 ? (
                  sellerOffers.map((offer) => (
                    <OfferCard
                      key={offer.id}
                      offer={offer}
                      userEmail={userEmail}
                      onChanged={() => fetchDashboardData(userEmail)}
                    />
                  ))
                ) : (
                  <p className="text-slate-500">{loading ? "Loading..." : "No offers on your listings yet."}</p>
                )}
              </div>
            </section>

            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-2xl font-bold text-slate-900 mb-5">My Offers Made</h2>

              <div className="space-y-4">
                {buyerOffers.length > 0 ? (
                  buyerOffers.map((offer) => (
                    <OfferCard
                      key={offer.id}
                      offer={offer}
                      userEmail={userEmail}
                      onChanged={() => fetchDashboardData(userEmail)}
                    />
                  ))
                ) : (
                  <p className="text-slate-500">{loading ? "Loading..." : "You have not made any offers yet."}</p>
                )}
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-2xl font-bold text-slate-900 mb-5">Watchlist</h2>

              <div className="space-y-4">
                {watchlistItems.length > 0 ? (
                  watchlistItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-slate-50 border border-slate-200 rounded-2xl p-4"
                    >
                      <h3 className="font-semibold text-slate-900">{item.title}</h3>
                      <p className="text-sm text-slate-500 mt-1 mb-3">{item.price}</p>

                      <div className="flex gap-2">
                        <button
                          onClick={() => handleViewListing(item.id)}
                          className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-sm"
                        >
                          View
                        </button>

                        <button
                          onClick={() => handleRemoveWatchlist(item.id)}
                          className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-red-600 text-sm"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500">{loading ? "Loading..." : "No watchlist items yet."}</p>
                )}
              </div>
            </section>

            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between gap-3 mb-5">
                <h2 className="text-2xl font-bold text-slate-900">Alerts</h2>
                {stats.alerts > 0 && (
                  <button
                    onClick={handleReadAlerts}
                    className="text-sm font-medium text-blue-600 hover:underline"
                  >
                    Mark all as read
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {notifications.length > 0 ? (
                  notifications.map((note) => (
                    <div
                      key={note.id}
                      className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-start gap-3"
                    >
                      <Clock3 className="w-5 h-5 text-blue-600 mt-0.5" />
                      <div>
                        <p className="text-sm text-slate-700">
                          {note.listing_id ? (
                            <Link
                              href={`/item-details?id=${note.listing_id}`}
                              className="hover:underline"
                            >
                              {note.message}
                            </Link>
                          ) : (
                            note.message || "New activity"
                          )}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">{timeAgo(note.created_at)}</p>
                        {!note.read && (
                          <p className="text-xs text-emerald-600 mt-1 font-medium">
                            New
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500">{loading ? "Loading..." : "No notifications yet."}</p>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}