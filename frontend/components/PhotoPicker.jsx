"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Upload, X } from "lucide-react";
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
    "w-9 h-9 rounded-full bg-white/95 shadow flex items-center justify-center text-slate-700 hover:bg-white disabled:opacity-40";

  return (
    <fieldset disabled={disabled || preparing}>
      <legend className="block text-sm font-medium text-slate-700 mb-2">
        Photos ({photos.length} of {MAX_PHOTOS})
      </legend>

      {photos.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100"
            >
              <ListingImage
                src={photo.preview || photo.url}
                width={400}
                alt={`Photo ${index + 1}`}
                className="w-full h-36 object-cover"
              />
              {index === 0 && (
                <span className="absolute top-2 left-2 bg-blue-600 text-white text-xs font-semibold px-2 py-1 rounded-full">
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
        <label className="border-2 border-dashed border-slate-300 rounded-3xl p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50 focus-within:ring-2 focus-within:ring-blue-500 transition">
          <Upload className="w-8 h-8 text-blue-500 mb-3" />
          <span className="font-medium text-slate-700">
            {preparing ? "Preparing photos..." : photos.length ? "Add more photos" : "Add photos"}
          </span>
          <span className="text-sm text-slate-500 mt-1">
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
        <p className="text-xs text-slate-500 mt-2">
          The first photo is the cover. Use the arrows to change the order.
        </p>
      )}
      {message && (
        <p role="alert" className="text-sm text-red-600 mt-2">
          {message}
        </p>
      )}
    </fieldset>
  );
}
