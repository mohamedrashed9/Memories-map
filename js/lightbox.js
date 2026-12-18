// js/lightbox.js
// Full-screen view of one photo, opened from the daily print, the album and the timeline.

import { sheet, pushLayer, releaseLayer } from "./sheet.js?v=c0efbc8f";
import { onTap } from "./ui.js?v=c0efbc8f";
import { sendPhoto, shareRefused } from "./chat-send.js?v=c0efbc8f";

const lightbox = document.getElementById("lightbox");
const lightboxImage = document.getElementById("lightbox-image");
const lightboxClose = document.getElementById("lightbox-close");
const lightboxShare = document.getElementById("lightbox-share");
const lightboxDelete = document.getElementById("lightbox-delete");
const lightboxInfo = document.getElementById("lightbox-info");
// The photo's width / height (a photo added from a phone sends with it) and what its delete button does
let lightboxRatio = 0;
let deleteHandler = null;

// Must match the transition duration of .lightbox in photos.css
const LIGHTBOX_FADE_MS = 300;

let lightboxHideTimer = 0;
// When the viewer opened, and how long after that a click on its backdrop is still the opening tap's own click
const BACKDROP_CLICK_GRACE_MS = 450;
let openedAt = 0;
let lightboxReturnFocus = null;

/**
 * Shows a photo full screen with a fade, locks the page behind it and takes a history step so Back closes it. The share
 * button is left out with `share: false`, for a photo that is already in the chat; `blur: true` keeps the page behind
 * it in view, blurred (the chat). A photo added to the album comes with its `ratio`, an `info` line ({ name, meta, caption })
 * and, for the one who added it, an `onDelete` (a red button next to the share button).
 */
export function openLightbox(src, returnFocus, { share = true, blur = false, ratio = 0, info = null, onDelete = null } = {}) {
  clearTimeout(lightboxHideTimer);
  lightboxReturnFocus = returnFocus;
  lightboxImage.src = src;
  lightboxShare.hidden = !share;
  lightboxRatio = ratio;
  deleteHandler = onDelete;
  lightboxDelete.hidden = !onDelete;
  showInfo(info);
  lightbox.classList.toggle("is-blur", blur);
  lightbox.hidden = false;
  openedAt = performance.now();
  // Apply the hidden state first so the fade-in transition runs
  void lightbox.offsetWidth;
  lightbox.classList.add("is-open");
  document.body.style.overflow = "hidden";
  lightboxClose.focus();
  pushLayer(closeLightbox);
}

/** Fills the line under the photo (who added it, when, and its caption), or hides it. */
function showInfo(info) {
  lightboxInfo.hidden = !info;
  lightbox.classList.toggle("has-info", Boolean(info));
  if (!info) return;
  lightboxInfo.querySelector(".lightbox-info-name").textContent = info.name;
  lightboxInfo.querySelector(".lightbox-info-meta").textContent = info.caption ? `${info.meta} · \u201C${info.caption}\u201D` : info.meta;
}

/** Fades the photo viewer out, unlocks the page and gives the focus back to where it was opened from. */
export function closeLightbox() {
  if (lightbox.hidden) return;
  releaseLayer(closeLightbox);
  lightbox.classList.remove("is-open");
  document.body.style.overflow = "";
  lightboxHideTimer = setTimeout(() => {
    lightbox.hidden = true;
  }, LIGHTBOX_FADE_MS);
  lightboxReturnFocus?.focus();
}

lightboxClose.addEventListener("click", closeLightbox);
const SENT_SHOWN_MS = 1400;
const sentTimers = new WeakMap();

/** Shows the soft "sent" word under a share button for a moment. */
export function showSent(label) {
  if (!label) return;
  clearTimeout(sentTimers.get(label));
  label.classList.remove("is-shown");
  void label.offsetWidth;
  label.classList.add("is-shown");
  sentTimers.set(label, setTimeout(() => label.classList.remove("is-shown"), SENT_SHOWN_MS));
}

// Sends the photo in the chat with one tap, and the chat opens on it
onTap(lightboxShare, () => {
  const src = lightboxImage.getAttribute("src") ?? "";
  if (!src) return;
  if (sendPhoto(src, { ratio: lightboxRatio, open: true })) showSent(document.getElementById("lightbox-sent"));
  else shareRefused();
});
// The red button of a photo they added: the album asks "are you sure?" and deletes it
onTap(lightboxDelete, () => deleteHandler?.());
// The tap that opens the viewer is still finishing when it appears: its click must not land on the backdrop and
// close the photo again (it looked like the photo only opened on the second tap)
lightbox.addEventListener("click", (event) => {
  if (event.target !== lightbox || performance.now() - openedAt < BACKDROP_CLICK_GRACE_MS) return;
  closeLightbox();
});
document.addEventListener("keydown", (event) => {
  // Escape also dismisses the note sheet, which sits on top of the photo and should leave the photo open
  if (event.key === "Escape" && !sheet.open) closeLightbox();
});
