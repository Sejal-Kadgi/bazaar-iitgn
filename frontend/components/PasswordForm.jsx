"use client";

import { useState } from "react";
import { apiFetch, errorMessage, saveSession } from "@/lib/api";

export default function PasswordForm({ hasPassword, onSaved, onCancel }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newPassword !== repeatPassword) {
      setError("The new passwords do not match");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await apiFetch("/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(errorMessage(data, "Password could not be saved"));
        return;
      }
      saveSession(data);
      onSaved();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {hasPassword && (
        <div>
          <label htmlFor="current-password" className="field-label">
            Current password
          </label>
          <input
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="field"
          />
          <p className="hint">
            Forgot it? Log in with Google and leave this empty.
          </p>
        </div>
      )}

      <div>
        <label htmlFor="new-password" className="field-label">
          New password (at least 8 characters)
        </label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="field"
        />
      </div>

      <div>
        <label htmlFor="repeat-password" className="field-label">
          Repeat new password
        </label>
        <input
          id="repeat-password"
          type="password"
          autoComplete="new-password"
          required
          value={repeatPassword}
          onChange={(e) => setRepeatPassword(e.target.value)}
          className="field"
        />
      </div>

      {error && <p role="alert" className="font-semibold text-chili">{error}</p>}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="btn btn-quiet flex-1"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="btn btn-primary flex-1"
        >
          {saving ? "Saving..." : "Save password"}
        </button>
      </div>
    </form>
  );
}
