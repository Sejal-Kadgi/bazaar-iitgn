"use client";

import { useState } from "react";
import Modal from "@/components/Modal";

// Asks before an important action. Set `askReason` to also collect a reason.
export default function ConfirmDialog({ title, text, confirmLabel, askReason, onConfirm, onClose }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const problem = await onConfirm(reason.trim());
    if (problem) {
      setError(problem);
      setBusy(false);
    } else {
      onClose();
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <p className="text-muted">{text}</p>
        {askReason && (
          <label className="mt-4 block">
            <span className="field-label">{askReason}</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              maxLength={300}
              className="field"
            />
          </label>
        )}
        {error && (
          <p role="alert" className="mt-3 font-semibold text-chili">
            {error}
          </p>
        )}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="btn btn-quiet">
            Go back
          </button>
          <button type="submit" disabled={busy} className="btn btn-danger-solid">
            {busy ? "Please wait..." : confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
