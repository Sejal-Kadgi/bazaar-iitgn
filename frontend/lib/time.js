// The backend sends UTC times without a time zone, so add one before reading them.
function toDate(value) {
  if (!value) return null;
  const hasZone = /(Z|[+-]\d{2}:\d{2})$/.test(value);
  const date = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function timeAgo(value) {
  const date = toDate(value);
  if (!date) return "";

  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? "s" : ""} ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function clockTime(value) {
  const date = toDate(value);
  return date
    ? date.toLocaleString("en-IN", {
        day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
      })
    : "";
}


export function timeOfDay(value) {
  return toDate(value)?.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) || "";
}

// "Today", "Yesterday" or the date, for headings between chat messages
export function dayName(value) {
  const date = toDate(value);
  if (!date) return "";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === new Date().toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}
