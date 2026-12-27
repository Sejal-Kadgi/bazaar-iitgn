"use client";

import { useState } from "react";
import Link from "next/link";
import { signInWithPopup, signOut } from "firebase/auth";
import { Eye, EyeOff } from "lucide-react";
import { Brand } from "@/components/SiteHeader";
import { PriceTag } from "@/components/ui";
import { apiFetch, errorMessage, saveSession } from "@/lib/api";
import { auth, googleProvider } from "@/lib/firebase";
import { safeNext } from "@/lib/session";

const UNREACHABLE = "Could not reach the server. Please try again in a minute.";
const CLOSED_POPUP = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];

// Back to the page the person came from
const goOn = () => {
  window.location.href = safeNext(new URLSearchParams(window.location.search).get("next"));
};

export default function LoginPage() {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(""); // "google" or "password"
  const [error, setError] = useState("");

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setBusy("password");
    setError("");
    try {
      const res = await apiFetch(`/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(errorMessage(data, "Login failed"));
        setBusy("");
        return;
      }
      saveSession(data);
      goOn();
    } catch (err) {
      console.error("Login error:", err);
      setError(UNREACHABLE);
      setBusy("");
    }
  };

  // The backend checks Google's proof and the IITGN address before logging anyone in
  const handleGoogleLogin = async () => {
    setBusy("google");
    setError("");
    let idToken;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      idToken = await result.user.getIdToken();
    } catch (err) {
      console.error("Google sign in error:", err);
      if (!CLOSED_POPUP.includes(err.code)) {
        setError(
          err.code === "auth/popup-blocked"
            ? "Your browser blocked the Google window. Allow pop-ups for this site and try again."
            : "Google sign in did not work. Please try again."
        );
      }
      setBusy("");
      return;
    }

    try {
      const res = await apiFetch(`/auth/firebase-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_token: idToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        await signOut(auth);
        setError(errorMessage(data, "Google login failed"));
        setBusy("");
        return;
      }
      saveSession(data);
      goOn();
    } catch (err) {
      console.error("Login error:", err);
      setError(UNREACHABLE);
      setBusy("");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <div className="toran" aria-hidden="true" />
      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-4 py-8 lg:grid-cols-2">
        <section>
          <Link href="/home" className="inline-block rounded-lg">
            <Brand />
          </Link>
          <h1 className="mt-6 max-w-md text-3xl font-extrabold leading-[1.1] sm:text-5xl">
            Buy and sell across hostels
          </h1>
          <p className="mt-3 max-w-md text-lg text-muted">
            Only for people with an IITGN email. Agree on a price, meet on campus and take it home.
          </p>
          <ul className="mt-8 hidden space-y-3 lg:block" aria-label="Examples of items">
            {[["Cycle", 3200], ["MA 101 notes", 150], ["Study lamp", 400]].map(([name, price]) => (
              <li key={name} className="flex items-center gap-4 text-xl">
                <PriceTag price={price} className="w-32" />
                {name}
              </li>
            ))}
          </ul>
        </section>

        <section className="w-full max-w-md justify-self-center lg:justify-self-end">
          <h2 className="text-2xl font-bold">Log in</h2>
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={Boolean(busy)}
            className="btn btn-primary mt-4 min-h-13 w-full text-lg"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white font-extrabold text-[#1a73e8]"
            >
              G
            </span>
            {busy === "google" ? "Logging in..." : "Continue with Google"}
          </button>
          <p className="hint">New here? Use your IITGN Google account. No sign-up form needed.</p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4 border-t border-line pt-6">
            <p className="font-semibold">Or use your password</p>
            <label className="block">
              <span className="field-label">IITGN email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                required
                className="field"
              />
            </label>
            <div>
              <label htmlFor="password" className="field-label">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  className="field pr-13"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              <p className="hint">
                No password, or forgot it? Continue with Google, then set one in your profile.
              </p>
            </div>
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="btn btn-quiet min-h-12 w-full"
            >
              {busy === "password" ? "Logging in..." : "Log in with password"}
            </button>
          </form>

          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-chili-soft p-3 font-semibold text-chili">
              {error}
            </p>
          )}
          <p className="mt-6">
            <Link href="/home" className="link">
              Look around without logging in
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
