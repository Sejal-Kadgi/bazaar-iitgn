import Link from "next/link";
import { Heart, MapPin } from "lucide-react";
import ListingImage from "@/components/ListingImage";
import { PriceTag } from "@/components/ui";
import { timeAgo } from "@/lib/time";

export default function ListingCard({ item, saved, onToggleSave }) {
  const isReserved = item.status === "reserved";
  const photos = item.images?.length || 0;

  return (
    <article className="group relative min-w-0">
      <div className="relative">
        <ListingImage
          src={item.images?.[0]}
          width={600}
          loading="lazy"
          alt=""
          className="aspect-square w-full rounded-xl bg-line object-cover"
        />
        <PriceTag
          price={item.price}
          off={isReserved}
          className="absolute -left-1 bottom-3 text-lg sm:text-xl"
        />
        {isReserved && (
          <span className="absolute left-2 top-2 rounded-md bg-ink px-2 py-0.5 text-sm font-semibold text-white">
            Reserved
          </span>
        )}
        {photos > 1 && (
          <span className="absolute bottom-3 right-2 rounded-md bg-ink/75 px-1.5 text-sm font-semibold text-white">
            {photos} photos
          </span>
        )}
      </div>

      <h3 className="mt-2 line-clamp-2 break-words font-semibold leading-snug">
        {/* The link covers the whole card */}
        <Link
          href={`/item-details?id=${item.id}`}
          className="after:absolute after:inset-0 after:rounded-xl group-hover:underline"
        >
          {item.title || "Untitled item"}
        </Link>
      </h3>
      <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{item.hostel || "Campus"}</span>
      </p>
      <p className="text-sm text-muted">{timeAgo(item.created_at)}</p>

      {onToggleSave && (
        <button
          type="button"
          onClick={() => onToggleSave(String(item.id))}
          aria-label={saved ? `Remove ${item.title} from saved` : `Save ${item.title}`}
          aria-pressed={saved}
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 shadow-sm hover:bg-white"
        >
          <Heart className={`h-5 w-5 ${saved ? "fill-chili text-chili" : "text-ink"}`} />
        </button>
      )}
    </article>
  );
}

export function CardSkeletons({ count = 8 }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className="animate-pulse">
      <div className="aspect-square rounded-xl bg-line" />
      <div className="mt-2 h-4 w-4/5 rounded bg-line" />
      <div className="mt-2 h-4 w-1/2 rounded bg-line" />
    </div>
  ));
}
