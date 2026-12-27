"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  ArrowLeft,
  Shield,
  AlertTriangle,
  Trash2,
  Users,
  FileWarning,
  Eye,
  EyeOff,
  Ban,
  CheckCircle2,
  UserCheck,
  Package,
  XCircle,
  RotateCcw,
} from "lucide-react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { apiFetch, errorMessage } from "@/lib/api";
import { clockTime, timeAgo } from "@/lib/time";

const REPORT_STATUS = {
  pending: { label: "New", className: "bg-red-100 text-red-700" },
  reviewed: { label: "Under review", className: "bg-amber-100 text-amber-700" },
  resolved: { label: "Resolved", className: "bg-emerald-100 text-emerald-700" },
  dismissed: { label: "Dismissed", className: "bg-slate-200 text-slate-700" },
};

const LOG_TEXT = {
  report_pending: "reopened a report on",
  report_reviewed: "started reviewing a report on",
  report_resolved: "resolved a report on",
  report_dismissed: "dismissed a report on",
  listing_hidden: "hid",
  listing_unhidden: "showed again",
  listing_deleted: "deleted",
  user_promoted: "made an admin:",
  user_suspended: "suspended",
  user_restored: "restored",
};

const COLORS = {
  plain: "bg-white text-slate-700 border-slate-200 hover:bg-slate-100",
  green: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
  amber: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100",
  red: "bg-red-50 text-red-600 border-red-200 hover:bg-red-100",
};

const buttonClass = (color) =>
  `flex items-center gap-2 px-3 py-2 rounded-xl border text-sm transition ${COLORS[color]}`;

function ActionButton({ icon: Icon, color = "plain", children, ...props }) {
  return (
    <button type="button" className={buttonClass(color)} {...props}>
      <Icon className="w-4 h-4" />
      {children}
    </button>
  );
}

function StatCard({ icon: Icon, color, label, value }) {
  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5">
      <div className="flex items-center gap-3 mb-3">
        <Icon className={`w-6 h-6 ${color}`} />
        <h2 className="font-semibold text-slate-800">{label}</h2>
      </div>
      <p className="text-3xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

const isOpen = (report) => ["pending", "reviewed"].includes(report.status || "pending");

async function load(path) {
  const res = await apiFetch(path);
  const data = await res.json();
  if (!res.ok) throw new Error(errorMessage(data, "Something went wrong"));
  return data;
}

export default function AdminPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [dialog, setDialog] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const [reports, listings, users, log] = await Promise.all([
        load(`/reports/admin/all`),
        load(`/admin/listings`),
        load(`/admin/users`),
        load(`/admin/log`),
      ]);
      setData({ reports: reports.reports, listings, users, log });
      setError("");
    } catch (err) {
      setError(err.message || "Could not load the admin page");
    }
  }, []);

  useEffect(() => {
    if (localStorage.getItem("userRole") !== "admin") {
      window.location.href = "/home";
      return;
    }
    refresh();
  }, [refresh]);

  // Returns a message if it failed, so a dialog can show it.
  const send = async (method, path, body) => {
    try {
      const res = await apiFetch(path, {
        method,
        ...(body && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      });
      if (!res.ok) return errorMessage(await res.json(), "That did not work");
      await refresh();
      return "";
    } catch {
      return "Could not reach the server. Please try again.";
    }
  };

  const run = async (...request) => setError(await send(...request));

  const setReportStatus = (report, status) =>
    run("PATCH", `/reports/admin/${report._id}?status=${status}`);

  const askHide = (id, title) =>
    setDialog({
      title: `Hide "${title}"?`,
      text: "Other people will no longer see it. The seller is told the reason, and you can show it again.",
      askReason: "Reason (the seller sees this)",
      confirmLabel: "Hide listing",
      onConfirm: (reason) => send("PUT", `/admin/listing/hide/${id}`, { reason }),
    });

  const askDelete = (id, title) =>
    setDialog({
      title: `Delete "${title}"?`,
      text: "This cannot be undone. Its offers and any agreed deal are ended, and everyone involved is told.",
      askReason: "Reason (the seller sees this)",
      confirmLabel: "Delete listing",
      onConfirm: (reason) =>
        send("DELETE", `/admin/listing/${id}?${new URLSearchParams({ reason })}`),
    });

  const askSuspend = (user) =>
    setDialog({
      title: `Suspend ${user.email}?`,
      text: "They cannot use the site, and their items are hidden until you restore them.",
      askReason: "Reason (kept in the admin history)",
      confirmLabel: "Suspend",
      onConfirm: (reason) => send("PUT", `/admin/user/flag/${user.id}`, { reason }),
    });

  const askPromote = (user) =>
    setDialog({
      title: `Make ${user.email} an admin?`,
      text: "They will be able to hide or delete listings and suspend people. This page cannot undo it.",
      confirmLabel: "Make admin",
      onConfirm: () => send("PUT", `/admin/user/promote/${user.id}`),
    });

  const reports = data?.reports || [];
  const openReports = reports.filter(isOpen);
  const shownReports = showClosed ? reports.filter((r) => !isOpen(r)) : openReports;
  const hiddenListings = (data?.listings || []).filter((item) => item.is_hidden);
  const usersByEmail = Object.fromEntries((data?.users || []).map((u) => [u.email, u]));
  const search = userSearch.trim().toLowerCase();
  const shownUsers = (data?.users || []).filter((user) =>
    `${user.full_name || ""} ${user.email}`.toLowerCase().includes(search)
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
            <span className="hidden sm:inline">Back to Home</span>
            <span className="sm:hidden">Home</span>
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-gradient-to-r from-emerald-600 via-emerald-500 to-blue-600 rounded-3xl p-8 text-white shadow-lg mb-8">
          <div className="flex items-center gap-3 mb-3">
            <Shield className="w-8 h-8" />
            <h1 className="text-3xl md:text-4xl font-bold">Admin Panel</h1>
          </div>
          <p className="text-emerald-100 text-base md:text-lg max-w-2xl">
            Monitor reports, moderate suspicious listings, and manage platform users
            to maintain trust and safety within Bazaar@IITGN.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-between gap-4"
          >
            {error}
            <button type="button" onClick={refresh} className="font-semibold underline">
              Reload
            </button>
          </div>
        )}

        {!data ? (
          <p className="text-slate-500">{error ? "" : "Loading..."}</p>
        ) : (
          <>
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
              <StatCard icon={AlertTriangle} color="text-amber-500" label="Open Reports" value={openReports.length} />
              <StatCard icon={FileWarning} color="text-red-500" label="All Reports" value={reports.length} />
              <StatCard icon={Package} color="text-blue-600" label="Total Listings" value={data.listings.length} />
              <StatCard icon={Users} color="text-emerald-600" label="Users" value={data.users.length} />
            </section>

            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6 min-w-0">
                <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <h2 className="text-2xl font-bold text-slate-900">Reports</h2>
                    <div className="flex gap-2">
                      {[false, true].map((closed) => (
                        <button
                          key={String(closed)}
                          type="button"
                          aria-pressed={showClosed === closed}
                          onClick={() => setShowClosed(closed)}
                          className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                            showClosed === closed
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          {closed
                            ? `Closed (${reports.length - openReports.length})`
                            : `Open (${openReports.length})`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {shownReports.length === 0 && (
                      <p className="text-slate-500">
                        {showClosed ? "No closed reports yet." : "Nothing to check. All reports are handled."}
                      </p>
                    )}
                    {shownReports.map((report) => {
                      const isListing = report.target_type === "listing";
                      const title = isListing
                        ? report.target_title || "Removed item"
                        : report.target_user_email;
                      const status = REPORT_STATUS[report.status] || REPORT_STATUS.pending;
                      const reportedUser = isListing ? null : usersByEmail[report.target_user_email];

                      return (
                        <article
                          key={report._id}
                          className="bg-slate-50 border border-slate-200 rounded-2xl p-4"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0 break-words">
                              <h3 className="font-semibold text-slate-900">
                                {isListing ? title : `User: ${title}`}
                                {report.listing_exists && report.listing_price != null &&
                                  ` · ₹${report.listing_price}`}
                              </h3>
                              {isListing && (
                                <p className="text-sm text-slate-500 mt-1">
                                  Seller: {report.target_owner || "Unknown"}
                                  {!report.listing_exists && " · item deleted"}
                                  {report.listing_hidden && " · currently hidden"}
                                </p>
                              )}
                              <p className="text-sm text-red-600 mt-2">Reason: {report.reason}</p>
                              {report.description && (
                                <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">
                                  {report.description}
                                </p>
                              )}
                              <p className="text-xs text-slate-500 mt-2">
                                Reported by {report.reporter_email} · {timeAgo(report.created_at)}
                              </p>
                            </div>
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap ${status.className}`}
                            >
                              {status.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 mt-4 flex-wrap">
                            {report.listing_exists && (
                              <>
                                <Link
                                  href={`/item-details?id=${report.target_id}`}
                                  className={buttonClass("plain")}
                                >
                                  <Eye className="w-4 h-4" />
                                  View
                                </Link>
                                {!report.listing_hidden && (
                                  <ActionButton icon={EyeOff} color="amber" onClick={() => askHide(report.target_id, title)}>
                                    Hide
                                  </ActionButton>
                                )}
                                <ActionButton icon={Trash2} color="red" onClick={() => askDelete(report.target_id, title)}>
                                  Delete Listing
                                </ActionButton>
                              </>
                            )}
                            {reportedUser && !reportedUser.banned && (
                              <ActionButton icon={Ban} color="red" onClick={() => askSuspend(reportedUser)}>
                                Suspend
                              </ActionButton>
                            )}
                            {isOpen(report) ? (
                              <>
                                {report.status !== "reviewed" && (
                                  <ActionButton icon={FileWarning} onClick={() => setReportStatus(report, "reviewed")}>
                                    Start review
                                  </ActionButton>
                                )}
                                <ActionButton icon={CheckCircle2} color="green" onClick={() => setReportStatus(report, "resolved")}>
                                  Mark Resolved
                                </ActionButton>
                                <ActionButton icon={XCircle} onClick={() => setReportStatus(report, "dismissed")}>
                                  Dismiss
                                </ActionButton>
                              </>
                            ) : (
                              <ActionButton icon={RotateCcw} onClick={() => setReportStatus(report, "pending")}>
                                Reopen
                              </ActionButton>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>

                <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
                  <h2 className="text-2xl font-bold text-slate-900">Hidden Listings</h2>
                  <p className="text-sm text-slate-500 mt-1 mb-5">
                    Items with three open reports are hidden automatically. Showing one again
                    dismisses its open reports.
                  </p>
                  <div className="space-y-4">
                    {hiddenListings.length === 0 && (
                      <p className="text-slate-500">No hidden listings.</p>
                    )}
                    {hiddenListings.map((item) => (
                      <div
                        key={item.id}
                        className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                      >
                        <div className="min-w-0 break-words">
                          <h3 className="font-semibold text-slate-900">{item.title}</h3>
                          <p className="text-sm text-slate-500 mt-1">Seller: {item.owner_email}</p>
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          <ActionButton icon={Eye} color="green" onClick={() => run("PUT", `/admin/listing/unhide/${item.id}`)}>
                            Show again
                          </ActionButton>
                          <ActionButton icon={Trash2} color="red" onClick={() => askDelete(item.id, item.title)}>
                            Delete
                          </ActionButton>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6">
                  <h2 className="text-2xl font-bold text-slate-900 mb-5">Admin History</h2>
                  {data.log.length === 0 && <p className="text-slate-500">No actions yet.</p>}
                  <ul className="space-y-3 max-h-96 overflow-y-auto">
                    {data.log.map((entry) => (
                      <li key={entry.id} className="text-sm text-slate-700 break-words">
                        <span className="font-medium">{entry.admin_email}</span>{" "}
                        {LOG_TEXT[entry.action] || entry.action}{" "}
                        <span className="font-medium">{entry.target}</span>
                        {entry.note && ` (${entry.note})`}
                        <span className="text-slate-500"> · {clockTime(entry.created_at)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 h-fit min-w-0">
                <h2 className="text-2xl font-bold text-slate-900 mb-4">Manage Users</h2>
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name or email"
                  aria-label="Search users"
                  className="w-full mb-4 px-4 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />

                <div className="space-y-4">
                  {shownUsers.length === 0 && <p className="text-slate-500">No one found.</p>}
                  {shownUsers.map((user) => (
                    <div
                      key={user.id}
                      className="bg-slate-50 border border-slate-200 rounded-2xl p-4 break-words"
                    >
                      <h3 className="font-semibold text-slate-900">
                        {user.full_name || user.email.split("@")[0]}
                      </h3>
                      <p className="text-sm text-slate-500 mt-1">{user.email}</p>
                      <div className="flex gap-2 mt-3 flex-wrap">
                        <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                          {user.role}
                        </span>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            user.banned
                              ? "bg-red-100 text-red-700"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {user.banned ? "Suspended" : "Active"}
                        </span>
                        {user.valid_reports_count > 0 && (
                          <span className="px-3 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                            Confirmed reports: {user.valid_reports_count}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-4 flex-wrap">
                        {user.role !== "admin" && !user.banned && (
                          <ActionButton icon={UserCheck} onClick={() => askPromote(user)}>
                            Promote
                          </ActionButton>
                        )}
                        {user.banned ? (
                          <ActionButton icon={RotateCcw} color="green" onClick={() => run("PUT", `/admin/user/unflag/${user.id}`)}>
                            Restore
                          </ActionButton>
                        ) : (
                          <ActionButton icon={Ban} color="red" onClick={() => askSuspend(user)}>
                            Suspend
                          </ActionButton>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </main>

      {dialog && <ConfirmDialog {...dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}
