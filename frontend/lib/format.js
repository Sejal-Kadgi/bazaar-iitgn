const rupees = new Intl.NumberFormat("en-IN");

export function formatPrice(price) {
  return typeof price === "number" ? `₹${rupees.format(price)}` : "Ask for price";
}
