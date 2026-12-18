// js/photos.js
// Photos come from js/media-manifest.js (built from images/photos by scripts/build-media.js).

import { PHOTOS_DIR, PHOTO_FILES } from "./media-manifest.js?v=c0efbc8f";
import { nextUnseen } from "./ui.js?v=c0efbc8f";

export const PHOTO_POOL = PHOTO_FILES.map(({ file, ratio }) => ({ src: `${PHOTOS_DIR}/${file}`, ratio }));

// Picked once per page load, so every visit opens on a different photo
const featuredSrc = nextUnseen(
  PHOTO_POOL.map((photo) => photo.src),
  "photo-order",
);
export const FEATURED_PHOTO = PHOTO_POOL.find((photo) => photo.src === featuredSrc);
