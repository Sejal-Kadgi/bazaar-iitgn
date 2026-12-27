"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/ConfirmDialog";
import ListingImage from "@/components/ListingImage";
import OfferActions, { OfferStatus } from "@/components/OfferActions";
import SiteHeader, { CountBadge } from "@/components/SiteHeader";
import { EmptyState, ItemStatus, PriceTag, SkeletonRows } from "@/components/ui";
import { apiFetch, errorMessage } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { useSession } from "@/lib/session";
import { timeAgo } from "@/lib/time";
import { showError, showToast } from "@/lib/toast";
import { refreshUnread } from "@/lib/unread";

const TABS = [
  ["selling", "Selling"],
  ["offers", "Offers"],
  ["saved", "Saved"],
  ["alerts", "Alerts"],
];
const SOURCES = ["listings", "received", "made", "saved", "alerts"];

const isOpenOffer = (offer) => ["pending", "countered"].includes(offer.status);
const isActiveOffer = (offer) => isOpenOffer(offer) || offer.status === "accepted";

function ItemRow({ image, title, href, children, footer }) {
  const photo = (
    <ListingImage
      src={image}
      width={200}
      loading="lazy"
      alt=""
      className="h-20 w-20 shrink-0 rounded-lg bg-line object-cover"
    />
  );
  return (
    <li className="p-4">
      <div className="flex gap-4">
        {href ? (
          <Link href={href} tabIndex={-1} aria-hidden="true" className="shrink-0">
            {photo}
          </Link>
        ) : (
          photo
        )}
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-bold leading-snug">
            {href ? (
              <Link href={href} className="hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          {children}
        </div>
      </div>
      {footer && <div className="mt-3 sm:pl-24">{footer}</div>}
    </li>
  );
}

function OfferList({ title, offers, email, onChanged, empty }) {
  return (
    <section className="panel">
      <h2 className="border-b border-line p-4 text-lg font-bold">{title}</h2>
      {offers.length === 0 ? (
        <p className="p-4 text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {offers.map((offer) => {
            const isSeller = offer.seller_email === email;
            return (
              <ItemRow
                key={offer.id}
                image={offer.listing_image}
                title={offer.listing_title}
                href={offer.listing_exists ? `/item-details?id=${offer.listing_id}` : ""}
                footer={<OfferActions offer={offer} userEmail={email} onChanged={onChanged} />}
              >
                <p className="mt-0.5">
                  <strong>{formatPrice(offer.current_price)}</strong>{" "}
                  <span className="text-muted">
                    offered, listed at {formatPrice(offer.original_price)}
                  </span>
                </p>
                <p className="mb-1.5 break-words text-sm text-muted">
                  {isSeller ? `Buyer: ${offer.buyer_email}` : `Seller: ${offer.seller_email}`}
                </p>
                <OfferStatus status={offer.status} />
              </ItemRow>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { email } = useSession();
  const tab = TABS.some(([name]) => name === searchParams.get("tab"))
    ? searchParams.get("tab")
    : "selling";

  const [data, setData] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [dialog, setDialog] = useState(null);

  const refresh = useCallback(async () => {
    const me = encodeURIComponent(email);
    const paths = [
      `/listings/my/${me}`, `/offers/seller/${me}`, `/offers/buyer/${me}`,
      `/watchlist/${me}`, `/notifications/${me}`,
    ];
    const parts = await Promise.all(
      paths.map((path) =>
        apiFetch(path)
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null)
      )
    );
    setLoadFailed(parts.includes(null));
    // Keep what was already shown if one part fails
    setData((before) =>
      Object.fromEntries(SOURCES.map((name, i) => [name, parts[i] || before?.[name] || []]))
    );
    refreshUnread();
  }, [email]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (email) refresh();
  }, [email, refresh]);

  // Returns a message if it failed, so a dialog can show it.
  const send = async (method, path, body, done) => {
    try {
      const res = await apiFetch(path, {
        method,
        ...(body && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      });
      if (!res.ok) return errorMessage(await res.json(), "That did not work");
      if (done) showToast(done);
      await refresh();
      return "";
    } catch {
      return "Could not reach the server. Please try again.";
    }
  };

  const run = async (...request) => {
    const problem = await send(...request);
    if (problem) showError(problem);
  };

  const askDelete = (item) =>
    setDialog({
      title: "Delete this listing?",
      text: `“${item.title}” will be removed and its open offers closed. This cannot be undone.`,
      confirmLabel: "Delete",
      onConfirm: () => send("DELETE", `/listings/${item.id}`, null, "Listing deleted"),
    });

  const askSold = (item) =>
    setDialog({
      title: "Mark as sold?",
      text: "It will leave the home page, and any open offers on it will be closed.",
      confirmLabel: "Mark as sold",
      onConfirm: () =>
        send("PUT", `/listings/${item.id}/status`, { status: "sold" }, "Marked as sold"),
    });

  // Goes to where the person can act on the alert, and marks it as read
  const openAlert = (alert) => {
    if (!alert.read) apiFetch(`/notifications/read/${alert.id}`, { method: "PUT" }).then(refreshUnread);
    if (/^(offer|deal)_/.test(alert.type || "")) router.push("/dashboard?tab=offers");
    else if (/^listing_(hidden|removed)/.test(alert.type || "")) router.push("/dashboard?tab=selling");
    else if (alert.listing_id) router.push(`/item-details?id=${alert.listing_id}`);
    setData((prev) => ({
      ...prev,
      alerts: prev.alerts.map((item) => (item.id === alert.id ? { ...item, read: true } : item)),
    }));
  };

  // Items sold to a buyer on this site cannot be put back on sale
  const soldHere = new Set(
    (data?.received || []).filter((o) => o.status === "completed").map((o) => o.listing_id)
  );
  const activeFirst = (offers) => [
    ...offers.filter(isActiveOffer),
    ...offers.filter((offer) => !isActiveOffer(offer)),
  ];
  const counts = {
    offers: [...(data?.received || []), ...(data?.made || [])].filter(
      (offer) => isOpenOffer(offer) && offer.last_by !== email
    ).length,
    alerts: (data?.alerts || []).filter((alert) => !alert.read).length,
  };

  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main className="mx-auto max-w-4xl px-4 pb-12 pt-6">
        <h1 className="text-2xl font-bold sm:text-3xl">Dashboard</h1>

        <nav
          aria-label="Dashboard sections"
          className="mt-4 grid grid-cols-4 border-b border-line sm:flex sm:gap-2"
        >
          {TABS.map(([name, label]) => (
            <Link
              key={name}
              href={`/dashboard?tab=${name}`}
              replace
              scroll={false}
              aria-current={tab === name ? "page" : undefined}
              className={`-mb-px flex min-h-12 items-center justify-center gap-1.5 border-b-[3px] px-1 font-semibold sm:px-4 ${
                tab === name ? "border-leaf text-leaf" : "border-transparent hover:border-line"
              }`}
            >
              {label}
              <CountBadge
                count={counts[name]}
                label={name === "offers" ? "waiting for your reply" : "new"}
              />
            </Link>
          ))}
        </nav>

        {loadFailed && (
          <p role="alert" className="mt-4 rounded-lg bg-chili-soft p-4 text-chili">
            Some of your dashboard could not be loaded.{" "}
            <button type="button" onClick={refresh} className="font-bold underline">
              Try again
            </button>
          </p>
        )}

        <div className="mt-5">
          {!data ? (
            <div className="panel">
              <SkeletonRows />
            </div>
          ) : tab === "selling" ? (
            <section className="panel">
              {data.listings.length === 0 ? (
                <EmptyState
                  title="You are not selling anything"
                  text="A few photos and a price are enough to start."
                  action="Sell an item"
                  href="/sell"
                />
              ) : (
                <ul className="divide-y divide-line">
                  {data.listings.map((item) => (
                    <ItemRow
                      key={item.id}
                      image={item.images?.[0]}
                      title={item.title}
                      href={`/item-details?id=${item.id}`}
                      footer={
                        <div className="flex flex-wrap gap-2">
                          {item.status === "available" && (
                            <button
                              type="button"
                              onClick={() => askSold(item)}
                              className="btn btn-quiet px-3"
                            >
                              Mark as sold
                            </button>
                          )}
                          {item.status === "sold" && !soldHere.has(item.id) && (
                            <button
                              type="button"
                              onClick={() =>
                                run(
                                  "PUT",
                                  `/listings/${item.id}/status`,
                                  { status: "available" },
                                  "Back on sale"
                                )
                              }
                              className="btn btn-quiet px-3"
                            >
                              Sell again
                            </button>
                          )}
                          <Link
                            href={`/sell?edit=${item.id}`}
                            title="Edit listing"
                            className="btn btn-quiet px-3"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                            Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => askDelete(item)}
                            className="btn btn-danger px-3"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                            Delete
                          </button>
                        </div>
                      }
                    >
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <PriceTag price={item.price} off={item.status === "sold"} />
                        <ItemStatus status={item.status} />
                        <span className="text-sm text-muted">{timeAgo(item.created_at)}</span>
                      </div>
                      {item.is_hidden && (
                        <p className="mt-1.5 text-chili">
                          Hidden from other people by an admin. Your alerts show the reason.
                        </p>
                      )}
                    </ItemRow>
                  ))}
                </ul>
              )}
            </section>
          ) : tab === "offers" ? (
            <div className="space-y-6">
              <OfferList
                title="Offers on my items"
                offers={activeFirst(data.received)}
                email={email}
                onChanged={refresh}
                empty="When someone makes an offer, you can accept, reject or suggest a price here."
              />
              <OfferList
                title="Offers I made"
                offers={activeFirst(data.made)}
                email={email}
                onChanged={refresh}
                empty="You have not made any offers yet."
              />
            </div>
          ) : tab === "saved" ? (
            <section className="panel">
              {data.saved.length === 0 ? (
                <EmptyState
                  title="Nothing saved"
                  text="Tap the heart on an item to keep it here."
                  action="Look around"
                  href="/home"
                />
              ) : (
                <ul className="divide-y divide-line">
                  {data.saved.map((item) => (
                    <ItemRow
                      key={item.id}
                      image={item.images?.[0]}
                      title={item.title}
                      href={`/item-details?id=${item.id}`}
                    >
                      <div className="mt-1 flex flex-wrap items-center gap-3">
                        <PriceTag price={item.price} off={item.status !== "available"} />
                        <ItemStatus status={item.status} />
                        <button
                          type="button"
                          onClick={() =>
                            run(
                              "DELETE",
                              `/watchlist/remove?listing_id=${encodeURIComponent(item.id)}`,
                              null,
                              "Removed from saved"
                            )
                          }
                          className="link min-h-11"
                        >
                          Remove
                        </button>
                      </div>
                    </ItemRow>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <section className="panel overflow-hidden">
              {data.alerts.length === 0 ? (
                <EmptyState
                  title="No alerts yet"
                  text="News about your offers, deals and items will show here."
                />
              ) : (
                <>
                  {counts.alerts > 0 && (
                    <div className="border-b border-line px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          run("PUT", `/notifications/read-all/${encodeURIComponent(email)}`)
                        }
                        className="link min-h-11"
                      >
                        Mark all as read
                      </button>
                    </div>
                  )}
                  <ul className="divide-y divide-line">
                    {data.alerts.map((alert) => (
                      <li key={alert.id}>
                        <button
                          type="button"
                          onClick={() => openAlert(alert)}
                          className={`flex w-full items-start gap-3 p-4 text-left hover:bg-leaf-soft ${
                            alert.read ? "" : "bg-marigold-soft"
                          }`}
                        >
                          <span
                            className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${
                              alert.read ? "bg-line" : "bg-chili"
                            }`}
                            aria-hidden="true"
                          />
                          <span className="min-w-0">
                            {!alert.read && <span className="sr-only">New: </span>}
                            <span className="block break-words">{alert.message}</span>
                            <span className="text-sm text-muted">{timeAgo(alert.created_at)}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>
      </main>

      {dialog && <ConfirmDialog {...dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <DashboardContent />
    </Suspense>
  );
}
