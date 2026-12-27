"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ListingImage from "@/components/ListingImage";

// Swipe on a phone, or use the arrows and small photos on a computer.
export default function PhotoGallery({ images, title }) {
  const stripRef = useRef(null);
  const [current, setCurrent] = useState(0);
  const photos = images?.length > 0 ? images : [""];
  const several = photos.length > 1;

  const show = (index) => {
    const strip = stripRef.current;
    strip.scrollTo({ left: strip.clientWidth * index, behavior: "smooth" });
  };

  const handleScroll = (e) =>
    setCurrent(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth));

  const arrow =
    "absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-sm hover:bg-white disabled:opacity-0 sm:flex";

  return (
    <div>
      <div className="relative overflow-hidden bg-line sm:rounded-xl">
        <div
          ref={stripRef}
          onScroll={handleScroll}
          tabIndex={several ? 0 : -1}
          role="group"
          aria-label={`Photos of ${title}`}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
        >
          {photos.map((photo, index) => (
            <ListingImage
              key={photo || index}
              src={photo}
              width={1200}
              loading={index === 0 ? "eager" : "lazy"}
              alt={several ? `${title}, photo ${index + 1}` : title}
              className="aspect-square w-full shrink-0 snap-center object-contain sm:aspect-[4/3]"
            />
          ))}
        </div>

        {several && (
          <>
            <button
              type="button"
              onClick={() => show(current - 1)}
              disabled={current === 0}
              aria-label="Previous photo"
              className={`${arrow} left-3`}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => show(current + 1)}
              disabled={current === photos.length - 1}
              aria-label="Next photo"
              className={`${arrow} right-3`}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <p className="absolute bottom-3 right-3 rounded-md bg-ink/75 px-2 text-sm font-semibold text-white">
              {current + 1} of {photos.length}
            </p>
          </>
        )}
      </div>

      {several && (
        <div className="mt-3 hidden gap-3 sm:flex">
          {photos.map((photo, index) => (
            <button
              key={photo}
              type="button"
              onClick={() => show(index)}
              aria-label={`Show photo ${index + 1} of ${photos.length}`}
              aria-pressed={index === current}
              className={`overflow-hidden rounded-lg border-[3px] ${
                index === current ? "border-leaf" : "border-transparent"
              }`}
            >
              <ListingImage src={photo} width={300} alt="" className="h-16 w-16 object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
