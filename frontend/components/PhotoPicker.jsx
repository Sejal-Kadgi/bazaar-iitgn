"use client";

import { useState } from "react";
import { Camera, ChevronLeft, ChevronRight, X } from "lucide-react";
import ListingImage from "@/components/ListingImage";
import { MAX_PHOTOS } from "@/lib/constants";
import { compressPhoto } from "@/lib/images";

// Each photo is { id, url } once uploaded, or { id, blob, preview } before that.
export default function PhotoPicker({ photos, onChange, disabled }) {
  const [message, setMessage] = useState("");
  const [preparing, setPreparing] = useState(false);
  const room = MAX_PHOTOS - photos.length;

  const handleAdd = async (e) => {
    const files = [...e.target.files];
    e.target.value = ""; // so the same photo can be chosen again
    if (files.length === 0) return;

    setPreparing(true);
    const problems = [];
    if (files.length > room) problems.push(`Only ${MAX_PHOTOS} photos can be added.`);
    const added = [];
    for (const file of files.slice(0, room)) {
      try {
        const blob = await compressPhoto(file);
        added.push({ id: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) });
      } catch (error) {
        problems.push(error.message);
      }
    }
    onChange((current) => [...current, ...added].slice(0, MAX_PHOTOS));
    setMessage(problems.join(" "));
    setPreparing(false);
  };

  const remove = (photo) => {
    if (photo.preview) URL.revokeObjectURL(photo.preview);
    onChange((current) => current.filter((other) => other.id !== photo.id));
    setMessage("");
  };

  const move = (index, step) =>
    onChange((current) => {
      const next = [...current];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });

  const smallButton =
    "w-10 h-10 rounded-full bg-white/95 shadow-sm flex items-center justify-center hover:bg-white disabled:opacity-40";

  return (
    <fieldset disabled={disabled || preparing}>
      <legend className="field-label">
        Photos ({photos.length} of {MAX_PHOTOS})
      </legend>

      {photos.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className="relative overflow-hidden rounded-lg bg-line"
            >
              <ListingImage
                src={photo.preview || photo.url}
                width={400}
                alt={`Photo ${index + 1}`}
                className="aspect-square w-full object-cover"
              />
              {index === 0 && (
                <span className="absolute top-2 left-2 rounded-md bg-ink px-2 text-sm font-semibold text-white">
                  Cover
                </span>
              )}
              <button
                type="button"
                onClick={() => remove(photo)}
                aria-label={`Remove photo ${index + 1}`}
                className={`absolute top-2 right-2 ${smallButton}`}
              >
                <X className="w-4 h-4" />
              </button>
              {photos.length > 1 && (
                <div className="absolute bottom-2 inset-x-2 flex justify-between">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={`Move photo ${index + 1} earlier`}
                    className={smallButton}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === photos.length - 1}
                    aria-label={`Move photo ${index + 1} later`}
                    className={smallButton}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {room > 0 && (
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#a9b9b0] p-6 text-center transition-colors focus-within:border-leaf hover:border-leaf hover:bg-leaf-soft">
          <Camera className="mb-2 h-8 w-8 text-leaf" aria-hidden="true" />
          <span className="font-semibold">
            {preparing ? "Preparing photos..." : photos.length ? "Add more photos" : "Add photos"}
          </span>
          <span className="mt-1 text-sm text-muted">
            JPG, PNG or WebP. Large photos are made smaller for you.
          </span>
          <input
            type="file"
            multiple
            className="sr-only"
            accept="image/png, image/jpeg, image/webp"
            onChange={handleAdd}
          />
        </label>
      )}

      {photos.length > 1 && (
        <p className="hint">
          The first photo is the cover. Use the arrows to change the order.
        </p>
      )}
      {message && (
        <p role="alert" className="mt-2 font-semibold text-chili">
          {message}
        </p>
      )}
    </fieldset>
  );
}
