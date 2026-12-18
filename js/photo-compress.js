// js/photo-compress.js
// Shrinks a photo picked from the phone into a small JPEG data URL, so it can travel inside a chat message: a
// Firestore document holds at most 1 MiB, and a phone photo is several times that.

// The longest side the photo is drawn at, and the most characters its data URL may have (about 520 KB of picture)
const MAX_SIDE_PX = 1280;
const MAX_DATA_URL_LENGTH = 700_000;
const FIRST_QUALITY = 0.78;
const QUALITY_STEP = 0.08;
const SHRINK_STEP = 0.8;
const MAX_ATTEMPTS = 5;

/**
 * Resizes and re-encodes an image file until it fits in a message. Resolves with the data URL and the photo's
 * width / height; rejects when the file is not an image the browser can read or stays too big even when small.
 */
export async function compressPhoto(file) {
  const bitmap = await createImageBitmap(file);
  try {
    let scale = Math.min(1, MAX_SIDE_PX / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
      const src = canvas.toDataURL("image/jpeg", FIRST_QUALITY - attempt * QUALITY_STEP);
      if (src.length <= MAX_DATA_URL_LENGTH) return { src, ratio: width / height };
      scale *= SHRINK_STEP;
    }
    throw new Error("photo-too-large");
  } finally {
    bitmap.close();
  }
}
