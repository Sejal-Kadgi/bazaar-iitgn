// Choices shared by selling and filtering. Keep backend/constants.py the same.
export const CATEGORIES = [
  "Books",
  "Electronics",
  "Cycles",
  "Lab Essentials",
  "Hostel Gear",
  "Furniture",
  "Clothing",
  "Sports",
  "Others",
];

export const PICKUP_POINTS = [
  "Aibaan",
  "Beauki",
  "Chimair",
  "Duven",
  "Emiet",
  "Firpeal",
  "Griwiksh",
  "Hiqom",
  "Ijokha",
  "Jurqia",
  "Kyzeel",
  "Lekhaag",
  "Other campus location",
];

export const PLACEHOLDER_IMAGE = "/placeholder.svg";

export const MAX_PHOTOS = 5;

export const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "price_low", label: "Price: low to high" },
  { value: "price_high", label: "Price: high to low" },
];

export const LISTING_REPORT_REASONS = [
  "Fake or misleading listing",
  "Item not allowed on campus",
  "Wrong price or already sold",
  "Offensive photos or text",
  "Duplicate or spam",
  "Something else",
];

export const USER_REPORT_REASONS = [
  "Did not turn up for an agreed deal",
  "Tried to cheat or asked for money in advance",
  "Rude or threatening messages",
  "Pretending to be someone else",
  "Something else",
];
