"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Armchair, Bed, Bike, BookOpen, Dumbbell, FlaskConical, Laptop, Package, Search, Shirt,
  SlidersHorizontal, X,
} from "lucide-react";
import ListingCard, { CardSkeletons } from "@/components/ListingCard";
import SiteHeader from "@/components/SiteHeader";
import { EmptyState } from "@/components/ui";
import { apiFetch, errorMessage } from "@/lib/api";
import { CATEGORIES, PICKUP_POINTS, SORT_OPTIONS } from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import { useSession } from "@/lib/session";
import { showError, showToast } from "@/lib/toast";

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
const PANEL_FILTERS = ["hostel", "min_price", "max_price"];

// Only the choices that were made, for the address bar and the backend
function toParams(filters) {
  return new URLSearchParams(
    Object.entries(filters).filter(([name, value]) => value.trim() && value !== NO_FILTERS[name])
  );
}

function filterLabel(name, value) {
  if (name === "q") return `“${value.trim()}”`;
  if (name === "min_price") return `From ${formatPrice(Number(value))}`;
  if (name === "max_price") return `Up to ${formatPrice(Number(value))}`;
  return value;
}

async function loadPage(query, page, signal) {
  const params = new URLSearchParams(query);
  params.set("page", page);
  const res = await apiFetch(`/listings/search?${params}`, { signal });
  if (!res.ok) throw new Error("Failed to fetch listings");
  return res.json();
}

function VisitorIntro() {
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8 sm:pt-12">
      <h1 className="max-w-2xl text-3xl font-extrabold leading-[1.1] sm:text-5xl">
        Someone on campus is selling what you need
      </h1>
      <p className="mt-3 max-w-xl text-lg text-muted">
        Books, cycles, lamps and lab coats from other IITGN students. Look around freely, and log
        in with your IITGN email to make an offer or sell something.
      </p>
      <Link href="/login" className="btn btn-primary mt-5">
        Log in with IITGN email
      </Link>
    </section>
  );
}

function HomePageContent() {
  const searchParams = useSearchParams();
  const { email } = useSession();
  const resultsRef = useRef(null);
  const firstLoad = useRef(true);
  const latestQuery = useRef("");

  // The choices are kept in the address, so going back or sharing it keeps the search
  const [filters, setFilters] = useState(() =>
    Object.fromEntries(
      Object.entries(NO_FILTERS).map(([name, value]) => [name, searchParams.get(name) || value])
    )
  );
  const [showFilters, setShowFilters] = useState(false);
  const [savedItems, setSavedItems] = useState([]);
  const [listings, setListings] = useState([]);
  const [total, setTotal] = useState(0);
  const [nextPage, setNextPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const query = toParams(filters).toString();
  const chosen = Object.keys(NO_FILTERS).filter((name) => name !== "sort" && filters[name].trim());
  const panelCount = PANEL_FILTERS.filter((name) => filters[name]).length;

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
        setListings(data.items);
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
  }, [query, attempt]);

  // The server sleeps when nobody has visited for a while, so explain a long wait
  useEffect(() => {
    if (!loading) return undefined;
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [loading]);

  useEffect(() => {
    if (!email) return;
    apiFetch(`/watchlist/${encodeURIComponent(email)}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setSavedItems(data.map((item) => String(item.id))))
      .catch((error) => console.error("Error fetching saved items:", error));
  }, [email]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const data = await loadPage(query, nextPage);
      if (query !== latestQuery.current) return; // the search changed meanwhile
      setListings((shown) => {
        const ids = new Set(shown.map((item) => item.id));
        return [...shown, ...data.items.filter((item) => !ids.has(item.id))];
      });
      setTotal(data.total);
      setNextPage(data.has_more ? nextPage + 1 : null);
    } catch (error) {
      console.error("Error fetching more listings:", error);
      showError("More items could not be loaded. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  };

  const setFilter = (name, value) => setFilters((prev) => ({ ...prev, [name]: value }));

  // Changes the heart at once, and puts it back if the server refuses
  const toggleSaveItem = async (itemId) => {
    if (!email) {
      showError("Log in to save items.");
      return;
    }
    const wasSaved = savedItems.includes(itemId);
    const setSaved = (saved) =>
      setSavedItems((prev) => [...prev.filter((id) => id !== itemId), ...(saved ? [itemId] : [])]);

    setSaved(!wasSaved);
    try {
      const res = wasSaved
        ? await apiFetch(`/watchlist/remove?listing_id=${encodeURIComponent(itemId)}`, {
            method: "DELETE",
          })
        : await apiFetch(`/watchlist/add`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ listing_id: itemId }),
          });
      if (!res.ok) throw new Error(errorMessage(await res.json(), "Could not save the item"));
      showToast(wasSaved ? "Removed from saved" : "Saved to your dashboard");
    } catch (error) {
      setSaved(wasSaved);
      showError(error.message || "Could not save the item");
    }
  };

  // Enter moves to the results and closes the phone keyboard
  const handleSearch = (e) => {
    e.preventDefault();
    document.activeElement?.blur();
    resultsRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen">
      <SiteHeader>
        <form onSubmit={handleSearch} role="search" className="relative">
          <Search
            className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => setFilter("q", e.target.value)}
            maxLength={100}
            aria-label="Search items"
            placeholder="Search books, cycles, MA 101..."
            className="field pl-11"
          />
        </form>
      </SiteHeader>
      <div className="toran" aria-hidden="true" />

      {email ? <h1 className="sr-only">Items for sale</h1> : <VisitorIntro />}

      <main className="mx-auto max-w-6xl px-4 pb-12 pt-4">
        {/* Categories: one row to swipe on phones */}
        <div
          role="group"
          aria-label="Categories"
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:flex-wrap lg:gap-1.5"
        >
          {CATEGORIES.map((category) => {
            const Icon = categoryIcons[category] || Package;
            const isActive = filters.category === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={isActive}
                onClick={() => setFilter("category", isActive ? "" : category)}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold transition-colors lg:px-3 ${
                  isActive
                    ? "border-leaf bg-leaf text-white"
                    : "border-line bg-white hover:bg-leaf-soft"
                }`}
              >
                <Icon className={`h-4.5 w-4.5 ${isActive ? "" : "text-leaf"}`} aria-hidden="true" />
                {category}
              </button>
            );
          })}
        </div>

        <section ref={resultsRef} className="scroll-mt-32 pt-5 md:scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 aria-live="polite" className="text-xl font-bold sm:text-2xl">
              {loading && listings.length === 0
                ? "Finding items..."
                : chosen.length > 0
                ? `${total} ${total === 1 ? "item" : "items"} found`
                : `${total} ${total === 1 ? "item" : "items"} for sale`}
            </h2>

            <div className="flex w-full gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => setShowFilters(!showFilters)}
                aria-expanded={showFilters}
                aria-controls="filters"
                className="btn btn-quiet flex-1 sm:flex-none"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Filters{panelCount > 0 && ` (${panelCount})`}
              </button>
              <select
                aria-label="Sort by"
                value={filters.sort}
                onChange={(e) => setFilter("sort", e.target.value)}
                className="min-h-11 flex-1 rounded-lg border border-line bg-white px-3 font-semibold sm:flex-none"
              >
                {SORT_OPTIONS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showFilters && (
            <div id="filters" className="panel mt-3 grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
              <label className="col-span-2 sm:col-span-1">
                <span className="field-label">Hostel</span>
                <select
                  value={filters.hostel}
                  onChange={(e) => setFilter("hostel", e.target.value)}
                  className="field"
                >
                  <option value="">Anywhere on campus</option>
                  {PICKUP_POINTS.map((hostel) => (
                    <option key={hostel} value={hostel}>
                      {hostel}
                    </option>
                  ))}
                </select>
              </label>
              {[["min_price", "Lowest price (₹)"], ["max_price", "Highest price (₹)"]].map(
                ([name, label]) => (
                  <label key={name}>
                    <span className="field-label">{label}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={filters[name]}
                      onChange={(e) =>
                        setFilter(name, e.target.value.replace(/\D/g, "").slice(0, 7))
                      }
                      placeholder="Any"
                      className="field"
                    />
                  </label>
                )
              )}
            </div>
          )}

          {chosen.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {chosen.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setFilter(name, "")}
                  className="flex min-h-9 items-center gap-1.5 rounded-full bg-leaf-soft pl-3 pr-2 font-semibold text-leaf-deep hover:bg-leaf hover:text-white"
                >
                  {filterLabel(name, filters[name])}
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Remove filter</span>
                </button>
              ))}
              <button type="button" onClick={() => setFilters(NO_FILTERS)} className="link px-1">
                Clear all
              </button>
            </div>
          )}

          {slow && (
            <p role="status" className="mt-4 rounded-lg bg-marigold-soft p-3">
              Waking up the server. The first visit after a quiet spell can take up to a minute.
            </p>
          )}

          {loading && listings.length === 0 ? (
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
              <CardSkeletons />
            </div>
          ) : loadFailed ? (
            <div role="alert" className="panel mt-5 px-4 py-12 text-center">
              <p className="text-lg font-bold">Items could not be loaded</p>
              <p className="mt-1 text-muted">Check your internet connection, then try again.</p>
              <button
                type="button"
                onClick={() => setAttempt((count) => count + 1)}
                className="btn btn-primary mt-5"
              >
                Try again
              </button>
            </div>
          ) : listings.length > 0 ? (
            <div
              className={`mt-5 grid grid-cols-2 gap-x-4 gap-y-6 transition-opacity sm:grid-cols-3 lg:grid-cols-4 ${
                loading ? "opacity-50" : ""
              }`}
            >
              {listings.map((item) => (
                <ListingCard
                  key={item.id}
                  item={item}
                  saved={savedItems.includes(String(item.id))}
                  onToggleSave={toggleSaveItem}
                />
              ))}
            </div>
          ) : chosen.length > 0 ? (
            <div className="panel mt-5">
              <EmptyState
                title="No items match"
                text="Try fewer words, another hostel or a wider price range."
              />
            </div>
          ) : (
            <div className="panel mt-5">
              <EmptyState
                title="Nothing is listed yet"
                text="Have a spare lamp, book or cycle? Be the first to sell something."
                action="Sell an item"
                href="/sell"
              />
            </div>
          )}

          {nextPage && !loading && (
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="btn btn-quiet px-8"
              >
                {loadingMore ? "Loading..." : `Show more (${total - listings.length} left)`}
              </button>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-line bg-white">
        <nav aria-label="More" className="mx-auto flex max-w-6xl flex-wrap gap-6 px-4 py-6">
          <Link href="/about" className="link">
            About
          </Link>
          <Link href="/safety" className="link">
            Safety and rules
          </Link>
        </nav>
      </footer>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <HomePageContent />
    </Suspense>
  );
}
