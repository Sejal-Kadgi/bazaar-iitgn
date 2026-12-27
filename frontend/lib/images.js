const MAX_SIDE = 1600; // pixels
const QUALITY = 0.82;

// Makes a photo small enough to upload quickly on campus Wi-Fi or mobile data.
// Redrawing it also removes hidden details such as the location where it was taken.
export async function compressPhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`"${file.name}" could not be read. Please use a JPG, PNG or WebP photo.`);
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // JPG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  if (!blob) throw new Error(`"${file.name}" could not be prepared. Please try another photo.`);
  return blob;
}

// Asks Cloudinary for a copy that fits the space, instead of the full photo.
export function resizedUrl(url, width) {
  const marker = "/image/upload/";
  if (!url?.startsWith("https://res.cloudinary.com/") || !url.includes(marker)) return url;
  return url.replace(marker, `${marker}c_limit,w_${width},q_auto,f_auto/`);
}
