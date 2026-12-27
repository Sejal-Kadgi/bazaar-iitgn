"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ShoppingBag,
  Search,
  Plus,
  User,
  LayoutDashboard,
  Shield,
  BookOpen,
  Laptop,
  Bike,
  FlaskConical,
  Bed,
  Dumbbell,
  Heart,
  MapPin,
  MessageCircle,
  Armchair,
  Shirt,
  SlidersHorizontal,
  Package,
} from "lucide-react";
import ListingImage from "@/components/ListingImage";
import { apiFetch } from "@/lib/api";
import { CATEGORIES, PICKUP_POINTS, SORT_OPTIONS } from "@/lib/constants";
import { timeAgo } from "@/lib/time";

const categoryIcons = {
  Books: BookOpen,
  Electronics: Laptop,
  Cycles: Bike,
  "Lab Essentials": FlaskConical,
  "Hostel Gear": Bed,
  Furniture: Armchair,
  Clothing: Shirt,
  Sports: Dumbbell,
};

const NO_FILTERS = {
  q: "", category: "", hostel: "", min_price: "", max_price: "", sort: "newest",
};

// Only the choices that were made, for the address bar and the backend
function toParams(filters) {
  return new URLSearchParams(
    Object.entries(filters).filter(([name, value]) => value.trim() && value !== NO_FILTERS[name])
  );
}

function toCard(item) {
  return {
    id: String(item.id),
    title: item.title || "Untitled Item",
    price: typeof item.price === "number" ? `₹${item.price}` : "Price not available",
    category: item.category || "Other",
    hostel: item.hostel || "Campus",
    image: item.images?.[0],
    photoCount: item.images?.length || 0,
    owner_email: item.owner_email || "",
    status: item.status || "available",
    postedAt: item.created_at,
  };
}

function UnreadBadge({ count, label }) {
  return (
    <span className="absolute -top-0.5 -right-0.5 sm:static bg-red-500 text-white text-xs font-semibold px-1.5 sm:px-2 py-0.5 rounded-full">
      {count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

async function loadPage(query, page, signal) {
  const params = new URLSearchParams(query);
  params.set("page", page);
  const res = await apiFetch(`/listings/search?${params}`, { signal });
  if (!res.ok) throw new Error("Failed to fetch listings");
  return res.json();
}

function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resultsRef = useRef(null);
  const firstLoad = useRef(true);
  const latestQuery = useRef("");

  const [userRole, setUserRole] = useState("user");
  const [userEmail, setUserEmail] = useState("");
  // The choices are kept in the address, so going back or sharing it keeps the search
  const [showFilters, setShowFilters] = useState(false); // phones only
  const [filters, setFilters] = useState(() =>
    Object.fromEntries(
      Object.entries(NO_FILTERS).map(([name, value]) => [name, searchParams.get(name) || value])
    )
  );
  const [savedItems, setSavedItems] = useState([]);
  const [listings, setListings] = useState([]);
  const [total, setTotal] = useState(0);
  const [nextPage, setNextPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [unread, setUnread] = useState({ alerts: 0, messages: 0 });

  const query = toParams(filters).toString();
  const isFiltered = Object.keys(NO_FILTERS).some(
    (name) => name !== "sort" && filters[name].trim()
  );

  useEffect(() => {
    latestQuery.current = query;
  }, [query]);

  // Search again shortly after the person stops typing. Older answers are ignored.
  useEffect(() => {
    const request = new AbortController();
    const timer = setTimeout(async () => {
      window.history.replaceState(null, "", query ? `/home?${query}` : "/home");
      setLoading(true);
      try {
        const data = await loadPage(query, 1, request.signal);
        setListings(data.items.map(toCard));
        setTotal(data.total);
        setNextPage(data.has_more ? 2 : null);
        setLoadFailed(false);
      } catch (error) {
        if (request.signal.aborted) return;
        console.error("Error fetching listings:", error);
        setListings([]);
        setNextPage(null);
        setLoadFailed(true);
      }
      setLoading(false);
    }, firstLoad.current ? 0 : 350);
    firstLoad.current = false;

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [query]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const data = await loadPage(query, nextPage);
      if (query !== latestQuery.current) return; // the search changed meanwhile
      setListings((shown) => {
        const ids = new Set(shown.map((item) => item.id));
        return [...shown, ...data.items.map(toCard).filter((item) => !ids.has(item.id))];
      });
      setTotal(data.total);
      setNextPage(data.has_more ? nextPage + 1 : null);
    } catch (error) {
      console.error("Error fetching more listings:", error);
      alert("More items could not be loaded. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  };

  const setFilter = (name, value) => setFilters((prev) => ({ ...prev, [name]: value }));

  const fetchUnread = async (email) => {
    const load = async (path) => {
      try {
        const res = await apiFetch(`${path}${encodeURIComponent(email)}`);
        return res.ok ? await res.json() : null;
      } catch {
        return null;
      }
    };
    const [alerts, chats] = await Promise.all([load("/notifications/"), load("/chat/user/")]);
    setUnread({
      alerts: (alerts || []).filter((alert) => !alert.read).length,
      messages: (chats?.conversations || []).reduce((sum, chat) => sum + chat.unread, 0),
    });
  };

  const fetchWatchlist = async (email) => {
    try {
      const res = await apiFetch(`/watchlist/${encodeURIComponent(email)}`);
      if (!res.ok) {
        throw new Error("Failed to fetch watchlist");
      }

      const data = await res.json();

      const ids = data.map((item) => String(item.id));
      setSavedItems(ids);
    } catch (error) {
      console.error("Error fetching watchlist:", error);
      setSavedItems([]);
    }
  };

  useEffect(() => {
    const savedRole = localStorage.getItem("userRole");
    const savedEmail = localStorage.getItem("userEmail");

    if (savedRole) {
      setUserRole(savedRole);
    }

    if (savedEmail) {
      setUserEmail(savedEmail);
      fetchWatchlist(savedEmail);
      fetchUnread(savedEmail);
    }
  }, []);

  const toggleSaveItem = async (itemId) => {
    if (!userEmail) {
      alert("Please log in to use watchlist.");
      return;
    }

    const isAlreadySaved = savedItems.includes(itemId);

    try {
      if (isAlreadySaved) {
        const res = await apiFetch(
          `/watchlist/remove?listing_id=${encodeURIComponent(itemId)}`,
          { method: "DELETE" }
        );

        if (!res.ok) {
          throw new Error("Failed to remove from watchlist");
        }

        setSavedItems((prev) => prev.filter((id) => id !== itemId));
      } else {
        const res = await apiFetch(`/watchlist/add`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            listing_id: itemId,
          }),
        });

        if (!res.ok) {
          throw new Error("Failed to add to watchlist");
        }

        setSavedItems((prev) => [...prev, itemId]);
      }
    } catch (error) {
      console.error("Watchlist update error:", error);
    }
  };

  const handleChatSeller = async (item) => {
    try {
      const buyer_email = userEmail || localStorage.getItem("userEmail") || "";
      const seller_email = item.owner_email;

      if (!buyer_email) {
        router.push("/login");
        return;
      }

      if (!seller_email) {
        alert("Seller information missing");
        return;
      }

      if (buyer_email === seller_email) {
        alert("You cannot chat with yourself for your own listing.");
        return;
      }

      const res = await apiFetch(`/chat/conversation`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          listing_id: item.id,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.detail || "Failed to create conversation");
      }

      const conversationId = data.conversation._id;

      router.push(
        `/chat?conversationId=${conversationId}&with=${encodeURIComponent(seller_email)}`
      );
    } catch (error) {
      console.error("Error starting chat:", error);
      alert("Failed to start chat");
    }
  };

  const handleCategoryClick = (category) =>
    setFilter("category", filters.category === category ? "" : category);

  const panelChoices = ["hostel", "min_price", "max_price", "sort"].filter(
    (name) => filters[name] !== NO_FILTERS[name]
  ).length;

  // The results are below the filters, so Enter moves to them
  const handleSearch = (e) => {
    e.preventDefault();
    document.activeElement?.blur();
    resultsRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Navbar */}
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 py-3 lg:py-4 flex flex-wrap lg:flex-nowrap items-center gap-x-2 gap-y-1.5 lg:gap-4">
          <Link
            href="/about"
            className="order-1 flex items-center gap-2 lg:gap-3 text-lg sm:text-2xl font-bold text-slate-900 hover:opacity-90 transition"
          >
            <ShoppingBag className="w-7 h-7 lg:w-8 lg:h-8 text-blue-600" />
            <span className="max-[339px]:sr-only">Bazaar@IITGN</span>
          </Link>

          <form onSubmit={handleSearch} role="search" className="order-3 lg:order-2 flex-1 min-w-0 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="search"
              value={filters.q}
              onChange={(e) => setFilter("q", e.target.value)}
              maxLength={100}
              aria-label="Search items"
              placeholder="Search books, cycles, electronics..."
              className="w-full pl-12 pr-4 py-3 rounded-2xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50 text-black placeholder:text-slate-400"
            />
          </form>

          <Link
            href="/sell"
            className="order-4 lg:order-3 flex items-center gap-1 sm:gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 sm:px-5 py-3 rounded-2xl font-semibold transition"
          >
            <Plus className="w-5 h-5" />
            <span>
              Sell<span className="hidden sm:inline"> Item</span>
            </span>
          </Link>

          <nav
            aria-label="Main"
            className="order-2 lg:order-4 ml-auto lg:ml-0 flex items-center sm:gap-2 lg:gap-3"
          >
            <Link
              href="/dashboard"
              aria-label="Dashboard"
              className="relative flex items-center gap-2 p-2 min-[375px]:p-2.5 sm:px-4 sm:py-2 rounded-xl text-slate-700 hover:bg-slate-100 transition"
            >
              <LayoutDashboard className="w-5 h-5" />
              <span className="hidden sm:inline">Dashboard</span>
              {unread.alerts > 0 && <UnreadBadge count={unread.alerts} label="new alerts" />}
            </Link>

            <Link
              href="/chat"
              aria-label="Messages"
              className="relative flex items-center gap-2 p-2 min-[375px]:p-2.5 sm:px-4 sm:py-2 rounded-xl text-slate-700 hover:bg-slate-100 transition"
            >
              <MessageCircle className="w-5 h-5" />
              <span className="hidden sm:inline">Messages</span>
              {unread.messages > 0 && <UnreadBadge count={unread.messages} label="new messages" />}
            </Link>

            <Link
              href="/profile"
              aria-label="Profile"
              className="relative flex items-center gap-2 p-2 min-[375px]:p-2.5 sm:px-4 sm:py-2 rounded-xl text-slate-700 hover:bg-slate-100 transition"
            >
              <User className="w-5 h-5" />
              <span className="hidden sm:inline">Profile</span>
            </Link>

            {userRole === "admin" && (
              <Link
                href="/admin"
                aria-label="Admin Panel"
                className="flex items-center gap-2 p-2 min-[375px]:p-2.5 sm:px-4 sm:py-2 rounded-xl bg-emerald-100 text-emerald-700 hover:bg-emerald-200 transition font-medium"
              >
                <Shield className="w-5 h-5" />
                <span className="hidden sm:inline">Admin Panel</span>
              </Link>
            )}
          </nav>

          {/* Starts a second row for search and Sell on smaller screens */}
          <div className="order-2 basis-full lg:hidden" />
        </div>
      </header>

      {/* Banner. Phones go straight to the items. */}
      <section className="hidden sm:block max-w-7xl mx-auto px-4 pt-8">
        <div className="bg-gradient-to-r from-blue-600 via-blue-500 to-emerald-500 rounded-3xl p-8 md:p-10 text-white shadow-lg">
          <h1 className="text-3xl md:text-5xl font-bold leading-tight">
            Buy, Sell & Exchange within IITGN
          </h1>
          <p className="mt-4 text-blue-100 text-base md:text-lg max-w-2xl">
            A trusted student marketplace for books, electronics, cycles, lab essentials,
            hostel items, and more — built for the IITGN community.
          </p>
        </div>
      </section>

      <div className="flex flex-col">
        {/* Filters */}
        <section
          id="filters"
          className={`${showFilters ? "" : "hidden sm:block"} order-2 sm:order-1 w-full max-w-7xl mx-auto px-4 pt-4 sm:pt-6`}
        >
          <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="text-xl font-bold text-slate-900">Filter and Sort</h2>
              {(isFiltered || filters.sort !== "newest") && (
                <button
                  type="button"
                  onClick={() => setFilters(NO_FILTERS)}
                  className="text-sm font-medium text-blue-600 hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="text-sm text-slate-600 col-span-2 sm:col-span-1">
                Hostel
                <select
                  value={filters.hostel}
                  onChange={(e) => setFilter("hostel", e.target.value)}
                  className="mt-1 w-full px-4 py-3 rounded-2xl border border-slate-300 bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">All</option>
                  {PICKUP_POINTS.map((hostel) => (
                    <option key={hostel} value={hostel}>
                      {hostel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm text-slate-600 col-span-2 sm:col-span-1">
                Sort by
                <select
                  value={filters.sort}
                  onChange={(e) => setFilter("sort", e.target.value)}
                  className="mt-1 w-full px-4 py-3 rounded-2xl border border-slate-300 bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {SORT_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              {[["min_price", "Min price (₹)"], ["max_price", "Max price (₹)"]].map(([name, label]) => (
                <label key={name} className="text-sm text-slate-600">
                  {label}
                  <input
                    type="text"
                    inputMode="numeric"
                    value={filters[name]}
                    onChange={(e) => setFilter(name, e.target.value.replace(/\D/g, "").slice(0, 7))}
                    placeholder="Any"
                    className="mt-1 w-full px-4 py-3 rounded-2xl border border-slate-300 bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </label>
              ))}
            </div>
          </div>
        </section>

        {/* Categories */}
        <section className="order-1 sm:order-2 w-full max-w-7xl mx-auto px-4 pt-4 sm:pt-8">
          <div className="flex gap-2 sm:block sm:bg-white sm:rounded-3xl sm:p-6 sm:border border-slate-200 sm:shadow-sm">
            <h2 className="hidden sm:block text-2xl font-bold text-slate-900 mb-5">Popular Categories</h2>

            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              aria-controls="filters"
              className="sm:hidden shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 text-white text-sm font-medium"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters{panelChoices > 0 && ` (${panelChoices})`}
            </button>

            {/* One row to swipe on phones, a grid on larger screens */}
            <div className="flex overflow-x-auto [scrollbar-width:none] gap-2 min-w-0 -mr-4 pr-4 sm:m-0 sm:p-0 sm:overflow-visible sm:grid sm:grid-cols-3 lg:grid-cols-5 sm:gap-4">
              {CATEGORIES.map((category) => {
                const Icon = categoryIcons[category] || Package;
                const isActive = filters.category === category;

                return (
                  <button
                    key={category}
                    onClick={() => handleCategoryClick(category)}
                    aria-pressed={isActive}
                    className={`shrink-0 flex sm:flex-col items-center justify-center gap-2 sm:gap-3 border rounded-full sm:rounded-2xl px-4 py-2.5 sm:p-5 transition ${
                      isActive
                        ? "bg-blue-50 border-blue-300"
                        : "bg-white sm:bg-slate-50 hover:bg-blue-50 border-slate-200"
                    }`}
                  >
                    <Icon className="w-4 h-4 sm:w-7 sm:h-7 text-blue-600" />
                    <span className="text-sm font-medium text-slate-700 text-center whitespace-nowrap sm:whitespace-normal">
                      {category}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Featured Listings */}
      <section ref={resultsRef} className="max-w-7xl mx-auto px-4 pt-5 sm:pt-8 pb-12 scroll-mt-32 lg:scroll-mt-20">
        <div className="flex items-center justify-between gap-3 mb-4 sm:mb-5">
          <h2 aria-live="polite" className="text-lg sm:text-2xl font-bold text-slate-900">
            {isFiltered ? `Search Results (${total})` : `All Listings (${total})`}
          </h2>

          <div className="text-sm text-slate-500">
            Saved Items: <span className="font-semibold text-blue-600">{savedItems.length}</span>
          </div>
        </div>

        {loading && listings.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-10 text-center">
            <h3 className="text-2xl font-bold text-slate-900">Loading listings...</h3>
            <p className="text-slate-500 mt-2">This can take up to a minute if nobody has visited recently.</p>
          </div>
        ) : listings.length > 0 ? (
          <div
            className={`grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 transition-opacity ${
              loading ? "opacity-50" : ""
            }`}
          >
            {listings.map((item) => {
              const isSaved = savedItems.includes(item.id);

              return (
                <div
                  key={item.id}
                  className="flex flex-col bg-white rounded-2xl sm:rounded-3xl overflow-hidden border border-slate-200 shadow-sm hover:shadow-md transition"
                >
                  <div className="relative">
                    <Link href={`/item-details?id=${item.id}`} tabIndex={-1} aria-hidden="true">
                      <ListingImage
                        src={item.image}
                        width={600}
                        loading="lazy"
                        alt=""
                        className="w-full h-36 sm:h-52 object-cover"
                      />
                    </Link>

                    {item.status === "reserved" && (
                      <span className="absolute top-2 left-2 sm:top-4 sm:left-4 bg-amber-100 text-amber-800 text-xs font-semibold px-3 py-1 rounded-full">
                        Reserved
                      </span>
                    )}

                    {item.photoCount > 1 && (
                      <span className="absolute bottom-2 right-2 sm:bottom-4 sm:right-4 bg-black/60 text-white text-xs font-medium px-3 py-1 rounded-full">
                        {item.photoCount} photos
                      </span>
                    )}

                    <button
                      onClick={() => toggleSaveItem(item.id)}
                      aria-label={isSaved ? `Remove ${item.title} from saved` : `Save ${item.title}`}
                      className="absolute top-2 right-2 sm:top-4 sm:right-4 bg-white/90 p-2 rounded-full shadow hover:scale-105 transition"
                    >
                      <Heart
                        className={`w-5 h-5 transition ${
                          isSaved ? "fill-red-500 text-red-500" : "text-slate-700"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-col flex-1 p-3 sm:p-5">
                    <div className="flex items-center justify-between mb-1 sm:mb-2">
                      <span className="text-lg font-bold text-slate-900">{item.price}</span>
                      <span className="hidden sm:inline text-xs bg-blue-100 text-blue-700 px-3 py-1 rounded-full font-medium">
                        {item.category}
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-lg font-semibold text-slate-900 line-clamp-2 break-words">
                      <Link href={`/item-details?id=${item.id}`} className="hover:underline">
                        {item.title}
                      </Link>
                    </h3>

                    <div className="flex items-center gap-1 sm:gap-2 mt-2 sm:mt-3 mb-3 sm:mb-5 text-xs sm:text-sm text-slate-500">
                      <MapPin className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.hostel}</span>
                      {item.postedAt && <span className="whitespace-nowrap">· {timeAgo(item.postedAt)}</span>}
                    </div>

                    {/* Action Buttons */}
                    <div className="mt-auto grid sm:grid-cols-2 gap-3">
                      <Link
                        href={`/item-details?id=${item.id}`}
                        className="hidden sm:block w-full text-center bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium py-3 rounded-2xl transition"
                      >
                        View Details
                      </Link>

                      <button
                        onClick={() => handleChatSeller(item)}
                        className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm sm:text-base font-medium py-2.5 sm:py-3 rounded-xl sm:rounded-2xl transition"
                      >
                        <MessageCircle className="w-4 h-4" />
                        Chat Seller
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-10 text-center">
            <h3 className="text-2xl font-bold text-slate-900">
              {loadFailed
                ? "Items could not be loaded"
                : !isFiltered
                ? "Nothing is listed yet"
                : "No items match your search"}
            </h3>
            <p className="text-slate-500 mt-2">
              {loadFailed
                ? "Please check your connection and refresh the page."
                : !isFiltered
                ? "Be the first to sell something."
                : "Try different words or clear a filter."}
            </p>
          </div>
        )}

        {nextPage && !loading && (
          <div className="text-center mt-8">
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="px-6 py-3 rounded-2xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold transition disabled:opacity-60"
            >
              {loadingMore ? "Loading..." : `Show more (${total - listings.length} left)`}
            </button>
          </div>
        )}
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <nav
          aria-label="More"
          className="max-w-7xl mx-auto px-4 py-6 flex flex-wrap gap-6 text-sm text-slate-600"
        >
          <Link href="/about" className="hover:text-blue-600">
            About
          </Link>
          <Link href="/safety" className="hover:text-blue-600">
            Safety and Rules
          </Link>
        </nav>
      </footer>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <HomePageContent />
    </Suspense>
  );
}
