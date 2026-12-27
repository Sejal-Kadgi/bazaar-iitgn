"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { signOut } from "firebase/auth";
import { BadgeCheck, ChevronRight, LogOut, Pencil } from "lucide-react";
import Modal from "@/components/Modal";
import PasswordForm from "@/components/PasswordForm";
import SiteHeader from "@/components/SiteHeader";
import { Avatar, Pill } from "@/components/ui";
import { apiFetch, clearSession, errorMessage } from "@/lib/api";
import { PICKUP_POINTS } from "@/lib/constants";
import { auth } from "@/lib/firebase";
import { showError, showToast } from "@/lib/toast";

export default function ProfilePage() {
  const [userEmail, setUserEmail] = useState("");
  const [userRole, setUserRole] = useState("user");

  const [profileData, setProfileData] = useState({
    full_name: "",
    phone: "",
    hostel: "",
    verified: false,
    has_password: false,
  });

  const [stats, setStats] = useState({
    listings: 0,
    offers: 0,
    watchlist: 0,
  });

  const [karma, setKarma] = useState({
    score: 0,
    trust_label: "New Seller",
    account_age_days: 0,
    successful_trades: 0,
  });

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);

  const [editForm, setEditForm] = useState({
    full_name: "",
    phone: "",
    hostel: "",
  });

  const fetchProfileData = async (email) => {
    try {
      const res = await apiFetch(`/user/profile/${encodeURIComponent(email)}`);
      if (!res.ok) return;

      const data = await res.json();

      setUserEmail(data.email || email);
      setUserRole(data.role || localStorage.getItem("userRole") || "user");

      setProfileData({
        full_name: data.full_name || "",
        phone: data.phone || "",
        hostel: data.hostel || "",
        verified: data.verified || false,
        has_password: data.has_password || false,
      });

      setStats({
        listings: data?.stats?.listings || 0,
        offers: data?.stats?.offers || 0,
        watchlist: data?.stats?.watchlist || 0,
      });

      setKarma({
        score: data?.karma?.score || 0,
        trust_label: data?.karma?.trust_label || "New Seller",
        account_age_days: data?.karma?.account_age_days || 0,
        successful_trades: data?.karma?.successful_trades || 0,
      });
    } catch (error) {
      console.error("Error fetching profile data:", error);
    }
  };

  useEffect(() => {
    const savedEmail = localStorage.getItem("userEmail");
    const savedRole = localStorage.getItem("userRole");

    if (savedEmail) {
      setUserEmail(savedEmail);
      fetchProfileData(savedEmail);
    }

    if (savedRole) setUserRole(savedRole);
  }, []);

  // Open the form with the current values
  const handleOpenEdit = () => {
    setEditForm({
      full_name: profileData.full_name || "",
      phone: profileData.phone || "",
      hostel: profileData.hostel || "",
    });
    setIsEditOpen(true);
  };

  const handleEditInputChange = (e) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await apiFetch(`/user/update-profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      if (!res.ok) {
        showError(errorMessage(await res.json(), "Your profile could not be saved"));
        return;
      }
      setProfileData((prev) => ({ ...prev, ...editForm }));
      showToast("Profile saved");
      setIsEditOpen(false);
    } catch {
      showError("Could not reach the server. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth).catch(() => {});
    clearSession();
    window.location.href = "/login";
  };

  const getAccountAgeText = (days) => {
    if (days < 30) return `${days} days`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} month${months > 1 ? "s" : ""}`;
    const years = Math.floor(months / 12);
    return `${years} year${years > 1 ? "s" : ""}`;
  };

  const name = profileData.full_name || userEmail.split("@")[0];
  const deals = karma.successful_trades;
  const badges = [
    profileData.verified && "Verified IITGN email",
    deals >= 3 && "Top trader",
    karma.score >= 70 && "Highly trusted",
  ].filter(Boolean);
  const details = [
    ["Name", name],
    ["Email", userEmail],
    ["Phone", profileData.phone || "Not added"],
    ["Hostel or pickup place", profileData.hostel || "Not added"],
  ];
  const links = [
    ["Items listed", stats.listings, "/dashboard?tab=selling"],
    ["Offers made", stats.offers, "/dashboard?tab=offers"],
    ["Saved items", stats.watchlist, "/dashboard?tab=saved"],
  ];

  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main className="mx-auto max-w-3xl space-y-6 px-4 pb-12 pt-6">
        <div className="flex items-center gap-4">
          <Avatar name={name} className="h-16 w-16 text-2xl" />
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
              <span className="break-words">{name || "Profile"}</span>
              {profileData.verified && (
                <BadgeCheck className="h-6 w-6 shrink-0 text-leaf" aria-label="Verified IITGN email" />
              )}
            </h1>
            <p className="break-words text-muted">{userEmail}</p>
            {userRole === "admin" && <Pill color="green">Admin</Pill>}
          </div>
        </div>

        <section className="rounded-xl bg-leaf p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-bold">Karma score</h2>
              <p className="text-2xl font-bold">{karma.trust_label}</p>
            </div>
            <p className="text-5xl font-extrabold leading-none">
              {karma.score}
              <span className="text-xl font-semibold text-white/80"> of 100</span>
            </p>
          </div>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-leaf-deep">
            <div
              className="h-full rounded-full bg-marigold"
              style={{ width: `${Math.min(karma.score, 100)}%` }}
            />
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3">
            {[
              ["On the site", getAccountAgeText(karma.account_age_days)],
              ["Completed deals", deals],
              ["IITGN email", profileData.verified ? "Verified" : "Not verified"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-white/80">{label}</dt>
                <dd className="font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-white/90">
            Completing deals raises your score the most. Reports confirmed by an admin lower it.
          </p>
          {badges.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-2">
              {badges.map((badge) => (
                <Pill key={badge} color="yellow">
                  {badge}
                </Pill>
              ))}
            </p>
          )}
        </section>

        <section className="panel">
          <h2 className="sr-only">Your activity</h2>
          <ul className="divide-y divide-line">
            {links.map(([label, count, href]) => (
              <li key={label}>
                <Link href={href} className="flex min-h-14 items-center gap-3 px-4 hover:bg-leaf-soft">
                  <span className="flex-1 font-semibold">{label}</span>
                  <strong>{count}</strong>
                  <ChevronRight className="h-5 w-5 text-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Your details</h2>
            <button type="button" onClick={handleOpenEdit} className="btn btn-quiet">
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit
            </button>
          </div>
          <dl className="mt-3 grid gap-4 sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="break-words font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="hint">Only you can see your phone and hostel here.</p>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setIsPasswordOpen(true)}
            className="btn btn-quiet min-h-12"
          >
            {profileData.has_password ? "Change password" : "Set a password"}
          </button>
          <button type="button" onClick={handleLogout} className="btn btn-danger min-h-12">
            <LogOut className="h-5 w-5" aria-hidden="true" />
            Log out
          </button>
        </div>
      </main>

      {isPasswordOpen && (
        <Modal
          title={profileData.has_password ? "Change password" : "Set a password"}
          onClose={() => setIsPasswordOpen(false)}
        >
          <PasswordForm
            hasPassword={profileData.has_password}
            onCancel={() => setIsPasswordOpen(false)}
            onSaved={() => {
              setProfileData((prev) => ({ ...prev, has_password: true }));
              setIsPasswordOpen(false);
              showToast("Password saved. You can now log in with it.");
            }}
          />
        </Modal>
      )}

      {isEditOpen && (
        <Modal title="Edit your details" onClose={() => setIsEditOpen(false)}>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <label className="block">
              <span className="field-label">Name</span>
              <input
                type="text"
                name="full_name"
                autoComplete="name"
                maxLength={100}
                value={editForm.full_name}
                onChange={handleEditInputChange}
                className="field"
              />
            </label>
            <label className="block">
              <span className="field-label">Phone</span>
              <input
                type="tel"
                name="phone"
                autoComplete="tel"
                maxLength={20}
                value={editForm.phone}
                onChange={handleEditInputChange}
                className="field"
              />
            </label>
            <label className="block">
              <span className="field-label">Hostel or pickup place</span>
              <select
                name="hostel"
                value={editForm.hostel}
                onChange={handleEditInputChange}
                className="field"
              >
                <option value="">Not added</option>
                {[...new Set([editForm.hostel, ...PICKUP_POINTS])].filter(Boolean).map((point) => (
                  <option key={point} value={point}>
                    {point}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={isSaving} className="btn btn-primary w-full">
              {isSaving ? "Saving..." : "Save details"}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
