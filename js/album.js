// js/album.js
// Every photo, as a pile of prints on the table, starting with the photo picked for this visit.
// The top print is thrown aside with a swipe to show the next one, and opened full screen with a tap.
// Only the top three prints are ever in the page. Beside the pile, "الألبوم" shows every photo in a grid,
// and the + button adds photos from the phone's gallery (kept by album-store.js, shared by both of them).
// Either of them (and the admin) can delete any photo (the red button under the pile and in the viewer); it waits in the trash.

import { FEATURED_PHOTO } from "./photos.js?v=c0efbc8f";
import { shuffle, createElement, createButton, photoCount, tapFeedback, onTap } from "./ui.js?v=c0efbc8f";
import { DECK_DEPTH, placeInDeck, fillDeck, createSwipeDeck } from "./swipe-deck.js?v=c0efbc8f";
import { openLightbox, closeLightbox, showSent } from "./lightbox.js?v=c0efbc8f";
import { openChatAlbumPicker } from "./chat-album-picker.js?v=c0efbc8f";
import { sendPhoto, shareRefused, setAlbumPicker } from "./chat-send.js?v=c0efbc8f";
import { openSheet, closeSheet, buildSheetMessage, askInSheet } from "./sheet.js?v=c0efbc8f";
import { isSignedIn, say } from "./cloud-sync.js?v=c0efbc8f";
import { compressPhoto } from "./photo-compress.js?v=c0efbc8f";
import { ARABIC_MONTHS } from "./date-utils.js?v=c0efbc8f";
import { ADAM_EMAIL } from "./firebase-config.js?v=c0efbc8f";
import { onAddedPhotos, canAddPhotos, addPhotos, deletePhoto, adderName, bundledPhotos, onBundledPhotos, MAX_PER_BATCH } from "./album-store.js?v=c0efbc8f";
import { TRASH_ICON, PLUS_ICON } from "./icons.js?v=c0efbc8f";
import { setUpAlbumPick } from "./album-pick.js?v=c0efbc8f";

// How many photos below the pile are fetched and decoded in advance
const PRELOAD_AHEAD = 2;

const albumPile = document.getElementById("album-pile");
// The visit's photo opens the pile, and every other photo (the bundled ones and the ones they added) follows in a random order
let albumOrder = shuffle(bundledPhotos().filter((photo) => photo !== FEATURED_PHOTO));
if (bundledPhotos().includes(FEATURED_PHOTO)) albumOrder.unshift(FEATURED_PHOTO);
let albumPosition = 0;
// The photos added from the phones, oldest first (album-store.js)
let addedPhotos = [];
// A bundled photo is known by its file, an added one by its document id (its address is the whole picture)
const keyOf = (photo) => photo.id ?? photo.src;

const photoAt = (offset) => albumOrder[(albumPosition + offset + albumOrder.length) % albumOrder.length];

// Loaded <img> elements ({ image, src }) by photo key, so a print reuses the very image that was fetched and decoded ahead of time,
// whatever the server's caching headers say.
const photoImages = new Map();
// A photo that failed to load is asked for again this many times, each wait a little longer
const PHOTO_RETRIES = 4;
const PHOTO_RETRY_MS = 1500;

/** The loaded <img> for a photo, created and decoded in the background the first time it is asked for. */
function photoImage(photo) {
  let image = photoImages.get(keyOf(photo))?.image;
  if (!image) {
    image = createElement("img", "print-photo");
    image.decoding = "async";
    image.draggable = false;
    image.alt = "";
    // Shown only once it has really loaded, so a photo still on its way is a plain card, never a broken-image icon
    image.addEventListener("load", () => image.classList.add("is-loaded"));
    // On a weak connection a photo can fail; it is asked for again a little later instead of staying broken
    let tries = 0;
    image.addEventListener("error", () => {
      if (tries >= PHOTO_RETRIES) return;
      tries += 1;
      setTimeout(() => reloadImage(image, photo.src), PHOTO_RETRY_MS * tries);
    });
    image.src = photo.src;
    image.decode().catch(() => {});
    photoImages.set(keyOf(photo), { image, src: photo.src });
  }
  return image;
}

/** Asks for a photo again: clearing the address first makes the browser really fetch it once more. */
function reloadImage(image, src) {
  if (image.classList.contains("is-loaded")) return;
  image.removeAttribute("src");
  image.src = src;
}

// When the connection comes back, every photo still in the pile that had failed is asked for again
window.addEventListener("online", () => {
  photoImages.forEach(({ image, src }) => {
    if (image.complete && !image.naturalWidth) reloadImage(image, src);
  });
});

/** Forgets every image that is neither in the pile nor about to be, so memory stays small however long she browses. */
function trimPhotoImages() {
  const needed = new Set();
  for (let offset = -1; offset < DECK_DEPTH + PRELOAD_AHEAD; offset++) needed.add(keyOf(photoAt(offset)));
  photoImages.forEach((_, key) => {
    if (!needed.has(key)) photoImages.delete(key);
  });
}

/** Builds one print around the photo's ready image. */
function buildPrint(photo, depth) {
  const print = createElement("div", "swipe-card album-print taped-print");
  print.style.setProperty("--ratio", photo.ratio.toFixed(4));
  placeInDeck(print, depth);
  const clip = createElement("span", "photo-clip");
  clip.append(photoImage(photo));
  // A photo they added says who added it and when, on a small glass chip in its corner
  if (photo.added) clip.append(createElement("span", "print-chip", addedText(photo)));
  print.append(clip);
  return print;
}

/** Starts loading the photos waiting just below the pile, and drops the ones left behind. */
function warmUpcomingPhotos() {
  if (albumOrder.length === 0) return;
  for (let offset = DECK_DEPTH; offset < DECK_DEPTH + PRELOAD_AHEAD; offset++) photoImage(photoAt(offset));
  trimPhotoImages();
}

/** Draws the first pile: the top three prints, with the top one draggable. */
function renderPile() {
  fillDeck({ pile: albumPile, total: albumOrder.length, buildCard: (depth) => buildPrint(photoAt(depth), depth) });
  warmUpcomingPhotos();
}

/** Adds the print that joins the bottom of the pile after the top one was thrown, and starts loading what follows. */
function advancePile() {
  albumPosition = (albumPosition + 1) % albumOrder.length;
  if (albumOrder.length > DECK_DEPTH) {
    albumPile.prepend(buildPrint(photoAt(DECK_DEPTH - 1), DECK_DEPTH - 1));
  }
  warmUpcomingPhotos();
}

createSwipeDeck({
  pile: albumPile,
  onThrow: advancePile,
  onOpen: () => openAlbumPhoto(photoAt(0), albumPile),
});

// The button under the pile sends the photo on top in the chat with one tap, and the chat opens on it
const albumSent = document.getElementById("album-sent");
const albumShare = document.getElementById("album-share");
if (albumShare) {
  onTap(albumShare, () => {
    const photo = photoAt(0);
    if (!photo) return;
    if (sendPhoto(photo.src, { ratio: photo.ratio, open: true })) showSent(albumSent);
    else shareRefused();
  });
}

renderPile();

// ---------- Who added a photo, and when ----------

/** "12 نوفمبر" for a day, with the year when it is not this year's. */
function shortDate(millis) {
  const date = new Date(millis);
  const year = date.getFullYear() === new Date().getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]}${year}`;
}

/** The chip on a print: "ضافتها نور · 12 نوفمبر" (a feminine verb for her, a masculine one for him). */
function addedText(photo) {
  return `${photo.from === ADAM_EMAIL ? "ضافها" : "ضافتها"} ${adderName(photo)} · ${shortDate(photo.at)}`;
}

// ---------- Opening a photo full screen, with its delete ----------

/** Asks once more before a photo is deleted for both of them. */
function confirmDelete(photo) {
  const yes = createButton("pill-button is-delete", "امسحها");
  yes.insertAdjacentHTML("beforeend", TRASH_ICON);
  yes.addEventListener("click", () => {
    tapFeedback();
    deletePhoto(photo);
    closeSheet();
    closeLightbox();
  });
  askInSheet({
    yes,
    noWords: "لأ، سيبها",
    badge: { icon: TRASH_ICON, tone: "delete" },
    title: say("تمسحي الصورة دي؟", "تمسح الصورة دي؟"),
    text: "هتتمسح من الألبوم عند الاتنين، وهتفضل في سلة المحذوفات 30 يوم. لو اتبعتت في الشات هتفضل هناك.",
  });
}

/** Opens a photo in the viewer, with delete for the two of them; one they added shows who added it and its caption. */
function openAlbumPhoto(photo, returnFocus) {
  if (!photo) return;
  openLightbox(photo.src, returnFocus, {
    ratio: photo.ratio,
    // A photo from the chat is already there: it only shows who sent it, with no share
    share: !photo.inChat,
    info: photo.inChat
      ? { name: `${photo.from === ADAM_EMAIL ? "بعتها" : "بعتتها"} ${adderName(photo)} في الشات`, meta: shortDate(photo.at), caption: photo.text }
      : photo.added ? { name: `${photo.from === ADAM_EMAIL ? "ضافها" : "ضافتها"} ${adderName(photo)}`, meta: shortDate(photo.at), caption: photo.caption } : null,
    // The two of them and the admin delete photos
    onDelete: isSignedIn() ? () => confirmDelete(photo) : null,
  });
}

// ---------- Browse and album ----------

const page = document.querySelector('.page[data-page="memories"]');
const albumView = document.getElementById("album-view");
const albumGrid = document.getElementById("album-grid");
const modeButtons = [...document.querySelectorAll("#album-tabs [data-mode]")];
const browseBody = page.querySelector(".page-body");
const addButton = document.getElementById("album-add");
const addInput = document.getElementById("album-add-input");
let mode = "browse";

/** The + belongs to the album and is for the two of them. */
function syncButtons() {
  addButton.hidden = !canAddPhotos() || mode !== "album";
}


/** The photos of the album grid: the ones added (newest first), then the bundled ones. */
function gridPhotos() {
  return [...[...addedPhotos].reverse(), ...bundledPhotos()];
}

// Which photo each square shows, for choosing several of them (album-pick.js)
const tilePhotos = new WeakMap();

/** One square of the grid; the pictures load only as they come near the screen. */
function buildTile(photo) {
  const tile = createElement("button", "album-tile");
  tile.type = "button";
  const image = createElement("img");
  image.loading = "lazy";
  image.decoding = "async";
  image.alt = "";
  image.draggable = false;
  image.src = photo.src;
  tile.append(image);
  tile.addEventListener("click", () => openAlbumPhoto(photo, tile));
  tilePhotos.set(tile, photo);
  return tile;
}

// A long press on a photo of the grid chooses several, to send or delete together
const picker = setUpAlbumPick({
  grid: albumGrid,
  page,
  sendIcon: albumShare.querySelector("svg"),
  photoOf: (tile) => tilePhotos.get(tile),
  keyOf,
  open: openAlbumPhoto,
});

/** Draws the grid (only while the album is on screen: it is up to a few hundred pictures). */
function renderGrid() {
  if (mode !== "album") return;
  albumGrid.replaceChildren(...gridPhotos().map(buildTile));
  picker.paint();
}

/** Switches between the pile ("المعرض") and the grid ("الألبوم"); the share button belongs to the pile only. */
function setMode(next) {
  picker.stop();
  mode = next;
  page.classList.toggle("is-album", mode === "album");
  browseBody.hidden = mode === "album";
  albumView.hidden = mode !== "album";
  document.getElementById("album-share").hidden = mode === "album";
  modeButtons.forEach((button) => button.setAttribute("aria-checked", String(button.dataset.mode === mode)));
  syncButtons();
  renderGrid();
  // Coming to the grid always starts from its first photos, not where it was left
  albumView.scrollTop = 0;
}

modeButtons.forEach((button) =>
  button.addEventListener("click", () => {
    tapFeedback();
    setMode(button.dataset.mode);
  }),
);
/** Starts the pile again when photos were added or deleted: the photo on top stays on top, and the rest are shuffled. */
function rebuildPile() {
  const pool = [...bundledPhotos(), ...addedPhotos];
  const alive = new Map(pool.map((photo) => [keyOf(photo), photo]));
  // When the top photo was deleted, the one that was just under it comes up
  let top;
  for (let offset = 0; offset < albumOrder.length && !top; offset++) top = alive.get(keyOf(photoAt(offset)));
  top ??= pool[0];
  albumOrder = top ? [top, ...shuffle(pool.filter((photo) => photo !== top))] : [];
  albumPosition = 0;
  renderPile();
}

// The chat's "from the album" picker: every photo on a full screen, several chosen at a time (chat-album-picker.js)
setAlbumPicker((onPick) => {
  closeSheet();
  openChatAlbumPicker({ photos: gridPhotos(), onPick });
});

onAddedPhotos((added) => {
  const sameSet = added.length === addedPhotos.length && added.every((photo, index) => photo.id === addedPhotos[index].id);
  addedPhotos = added;
  renderGrid();
  if (!sameSet) rebuildPile();
  // Only the two of them add photos (the admin looks, deletes and restores)
  syncButtons();
});
let bundledCount = bundledPhotos().length;
onBundledPhotos(() => {
  const count = bundledPhotos().length;
  if (count === bundledCount) return;
  bundledCount = count;
  renderGrid();
  rebuildPile();
});
document.addEventListener("cloud:account", syncButtons);
syncButtons();

// ---------- Adding photos from the phone ----------


/** Said when none of the photos picked could be prepared (not a picture, or still too big when small). */
const addFailed = () =>
  openSheet({ content: buildSheetMessage({ icon: "🖼️", title: "مقدرتش أضيف الصور", text: "جرّب صورة تانية، ومعلش الفيديو لسه مش متاح" }) });

/** The sheet after picking: the photos, whether to send them in the chat too, and the add and cancel buttons. */
function showAddSheet(photos, skipped) {
  const box = createElement("div", "plan-editor album-add-sheet");
  const thumbs = createElement("div", `add-thumbs${photos.length === 1 ? " is-single" : ""}`);
  photos.forEach(({ src }) => {
    // The frame clips the picture a hair inside its own edges, so no light corners of the picture ever show
    const thumb = createElement("span", "add-thumb");
    const image = createElement("img");
    image.src = src;
    image.alt = "";
    thumb.append(image);
    thumbs.append(thumb);
  });
  const toggleRow = createElement("label", "add-toggle");
  const switchInput = createElement("input", "add-switch");
  switchInput.type = "checkbox";
  switchInput.setAttribute("role", "switch");
  toggleRow.append(createElement("span", "", "ابعتها في الشات كمان"), switchInput);

  const save = createButton("pill-button is-green");
  save.append("ضيفها للألبوم");
  save.insertAdjacentHTML("beforeend", PLUS_ICON);
  save.addEventListener("click", () => {
    tapFeedback();
    addPhotos(photos);
    if (switchInput.checked) photos.forEach(({ src, ratio }) => sendPhoto(src, { ratio, open: true }));
    closeSheet();
  });
  const cancel = createButton("pill-button pill-button--quiet", "إلغاء");
  cancel.addEventListener("click", closeSheet);
  const actions = createElement("div", "add-actions");
  actions.append(save, cancel);

  box.setAttribute("aria-label", "ضيف صور للألبوم");
  box.append(thumbs);
  // Only worth a line when some of the picked files could not be prepared
  if (skipped > 0) box.append(createElement("p", "add-count", `${photoCount(skipped)} مقدرتش أجهّزها`));
  box.append(toggleRow, actions);
  openSheet({ content: box });
}

addButton.addEventListener("click", () => {
  tapFeedback();
  addInput.click();
});

/** Lets the screen draw before the next heavy step. */
const nextFrame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));

/**
 * Shrinks the picks strictly one after another, saying how far it got: opening several phone photos at once takes so
 * much memory that the whole screen stops answering. The ones that cannot be shrunk (not pictures, too big) are left out.
 */
async function preparePhotos(files) {
  const message = buildSheetMessage({ icon: "🖼️", title: "بجهّز الصور…", text: `0 من ${files.length}` });
  openSheet({ content: message });
  const counter = message.querySelector(".sheet-text");
  const photos = [];
  for (const [index, file] of files.entries()) {
    await nextFrame();
    // Closed with the X: they changed their mind
    if (!message.isConnected) return null;
    try {
      if (file.type.startsWith("image/")) photos.push(await compressPhoto(file));
    } catch {
      // This one is left out and counted
    }
    counter.textContent = `${index + 1} من ${files.length}`;
  }
  return message.isConnected ? photos : null;
}

// The gallery's picks are shrunk one by one; the ones that cannot be (not pictures, too big) are left out and counted
addInput.addEventListener("change", async () => {
  const picked = [...addInput.files].slice(0, MAX_PER_BATCH);
  addInput.value = "";
  if (!picked.length || !canAddPhotos()) return;
  const photos = await preparePhotos(picked);
  if (!photos) return;
  if (photos.length === 0) return addFailed();
  showAddSheet(photos, picked.length - photos.length);
});

// The same when the page is left and opened again
document.addEventListener("page:show", (event) => {
  if (event.detail === "memories") albumView.scrollTop = 0;
});
