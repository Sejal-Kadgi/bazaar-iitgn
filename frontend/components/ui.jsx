import Link from "next/link";
import { formatPrice } from "@/lib/format";

export function PriceTag({ price, off = false, className = "" }) {
  return (
    <span className={`price-tag ${off ? "price-tag-off" : ""} ${className}`}>
      {formatPrice(price)}
    </span>
  );
}

const PILL_COLORS = {
  green: "bg-leaf-soft text-leaf-deep",
  yellow: "bg-marigold-soft text-[#6b4a00]",
  red: "bg-chili-soft text-chili",
  grey: "bg-[#e4eae6] text-muted",
};

export function Pill({ color = "grey", children }) {
  return (
    <span
      className={`inline-block w-fit whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold ${PILL_COLORS[color]}`}
    >
      {children}
    </span>
  );
}

const ITEM_STATUS = {
  available: ["Available", "green"],
  reserved: ["Reserved", "yellow"],
  sold: ["Sold", "grey"],
};

export function ItemStatus({ status }) {
  const [label, color] = ITEM_STATUS[status] || ITEM_STATUS.available;
  return <Pill color={color}>{label}</Pill>;
}

// The first letter of a name, in place of a photo
export function Avatar({ name, className = "h-11 w-11 text-lg" }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-leaf font-bold uppercase text-white ${className}`}
    >
      {(name || "?").trim().charAt(0)}
    </span>
  );
}

export function EmptyState({ title, text, action, href }) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="text-lg font-bold">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-sm text-muted">{text}</p>}
      {action && (
        <Link href={href} className="btn btn-primary mt-5">
          {action}
        </Link>
      )}
    </div>
  );
}

export function SkeletonRows({ count = 3 }) {
  return (
    <div role="status" aria-label="Loading" className="divide-y divide-line">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex animate-pulse gap-4 p-4">
          <div className="h-16 w-16 rounded-lg bg-line" />
          <div className="flex-1 space-y-2 py-1">
            <div className="h-4 w-2/3 rounded bg-line" />
            <div className="h-4 w-1/3 rounded bg-line" />
          </div>
        </div>
      ))}
    </div>
  );
}
