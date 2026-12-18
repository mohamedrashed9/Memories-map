// js/album-pick.js
// Choosing several photos of the album grid at once: a long press on one starts it, a tap then adds or takes away, and
// the bar at the bottom sends the chosen ones in the chat or deletes them together. Cancel or Back stops it.

import { createElement, createButton, createIconButton, photoCount, tapFeedback } from "./ui.js?v=c0efbc8f";
import { pushLayer, releaseLayer, closeSheet, askInSheet } from "./sheet.js?v=c0efbc8f";
import { sendPhoto, shareRefused } from "./chat-send.js?v=c0efbc8f";
import { deletePhoto } from "./album-store.js?v=c0efbc8f";
import { isSignedIn, say } from "./cloud-sync.js?v=c0efbc8f";
import { TRASH_ICON } from "./icons.js?v=c0efbc8f";

// How long a finger rests on a photo before choosing starts, and how far it may drift (a scroll) and still count
const HOLD_MS = 420;
const HOLD_MOVE_PX = 10;

// More than this many at once and it asks first: "choose all" could flood the chat
const SEND_ASK_ABOVE = 10;
const EXPAND_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" /></svg>';

/**
 * Wires the grid. `photoOf(tile)` is the photo a tile shows and `keyOf(photo)` what it is known by; `page` gets
 * .is-picking while choosing, `sendIcon` draws the send button, and `open(photo, tile)` shows one full screen.
 * Laid out as the phone's gallery: Cancel, how many and "choose all" on top, a box on every photo, and the actions in
 * a bar at the bottom in the tab bar's place. Returns { paint, stop }: `paint` marks the chosen tiles after the grid
 * is drawn again.
 */
export function setUpAlbumPick({ grid, page, sendIcon, photoOf, keyOf, open }) {
  // The chosen photos by key, in the order they were chosen (they are sent in it)
  const picked = new Map();
  let picking = false;

  const textButton = (id, words) => {
    const button = createButton("pick-word", words);
    button.id = id;
    return button;
  };
  const cancel = textButton("pick-cancel", "إلغاء");
  const count = createElement("b", "pick-count");
  count.id = "pick-count";
  count.setAttribute("aria-live", "polite");
  const all = textButton("pick-all", "حدد الكل");
  const head = createElement("div", "pick-head");
  head.append(cancel, count, all);
  page.append(head);

  // Two pills of one size: the words on the right, the icon on the left
  const barButton = (id, className, icon, words) => {
    const button = createIconButton(`pill-button pick-action ${className}`, icon, words);
    button.id = id;
    return button;
  };
  const send = barButton("pick-send", "is-send", sendIcon.outerHTML, "ابعتهم في الشات");
  const remove = barButton("pick-delete", "is-delete", TRASH_ICON, "امسحهم");
  const bar = createElement("div", "pick-bar");
  bar.append(send, remove);
  document.body.append(bar);

  /** The box in the corner of a tile and its open-full button, added the first time they are needed. */
  function dress(tile) {
    if (tile.querySelector(".album-check")) return;
    const expand = createElement("span", "album-expand");
    expand.innerHTML = EXPAND_ICON;
    tile.append(createElement("span", "album-check"), expand);
  }

  /** Marks the chosen tiles and writes how many there are. */
  function paint() {
    const here = new Set();
    [...grid.children].forEach((tile) => {
      const key = keyOf(photoOf(tile));
      here.add(key);
      if (picking) dress(tile);
      tile.classList.toggle("is-picked", picked.has(key));
      if (picking) tile.setAttribute("aria-pressed", String(picked.has(key)));
      else tile.removeAttribute("aria-pressed");
    });
    // A photo deleted meanwhile (on the other phone) is no longer chosen
    if (here.size) [...picked.keys()].filter((key) => !here.has(key)).forEach((key) => picked.delete(key));
    page.classList.toggle("is-picking", picking);
    document.body.classList.toggle("is-picking-photos", picking);
    send.hidden = !picking;
    remove.hidden = !picking || !isSignedIn();
    const many = picked.size;
    count.textContent = many ? `${many} مختارة` : "اختار الصور";
    send.disabled = remove.disabled = many === 0;
  }

  /** Puts everything back, without touching the history (the page changed, or Back already did). */
  function reset() {
    picking = false;
    picked.clear();
    paint();
  }

  function stop() {
    if (!picking) return;
    releaseLayer(reset);
    reset();
  }

  function toggle(tile) {
    const photo = photoOf(tile);
    const key = keyOf(photo);
    if (picked.has(key)) picked.delete(key);
    else picked.set(key, photo);
    tapFeedback();
    paint();
  }

  let press = null;
  // The click that follows the long press is not a tap
  let held = false;
  const endPress = () => {
    clearTimeout(press?.timer);
    press = null;
  };
  grid.addEventListener("pointerdown", (event) => {
    held = false;
    const tile = event.target.closest(".album-tile");
    if (!tile || picking) return;
    press = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        press = null;
        held = true;
        picking = true;
        pushLayer(reset);
        toggle(tile);
      }, HOLD_MS),
    };
  });
  grid.addEventListener("pointermove", (event) => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > HOLD_MOVE_PX) endPress();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((type) => grid.addEventListener(type, endPress));
  // Before the tile's own click, which opens the photo
  grid.addEventListener(
    "click",
    (event) => {
      const tile = event.target.closest(".album-tile");
      if (!tile || (!picking && !held)) return;
      event.stopPropagation();
      if (held) held = false;
      // The corner button looks at the photo and leaves the choice as it is
      else if (event.target.closest(".album-expand")) open(photoOf(tile), tile);
      else toggle(tile);
    },
    true,
  );

  cancel.addEventListener("click", () => {
    tapFeedback();
    stop();
  });

  // Chooses every photo, or takes them all off when they all are already
  all.addEventListener("click", () => {
    tapFeedback();
    const tiles = [...grid.children];
    if (tiles.every((tile) => picked.has(keyOf(photoOf(tile))))) picked.clear();
    else tiles.forEach((tile) => picked.set(keyOf(photoOf(tile)), photoOf(tile)));
    paint();
  });

  function sendThem(photos) {
    // The last one opens the chat, which also ends the choosing (the page changes)
    const sent = photos.every((photo, index) => sendPhoto(photo.src, { ratio: photo.ratio, open: index === photos.length - 1 }));
    if (!sent) return shareRefused();
    reset();
  }

  send.addEventListener("click", () => {
    tapFeedback();
    const photos = [...picked.values()];
    if (photos.length <= SEND_ASK_ABOVE) return sendThem(photos);
    const words = photoCount(photos.length);
    const yes = createIconButton("pill-button is-green", sendIcon.outerHTML, "ابعتهم");
    yes.addEventListener("click", () => {
      tapFeedback();
      closeSheet();
      // After the popup has given back its step in the history
      setTimeout(() => sendThem(photos), 0);
    });
    askInSheet({
      yes,
      noWords: "لأ، استنى",
      badge: { icon: sendIcon.outerHTML, tone: "add" },
      title: say(`تبعتي ${words}؟`, `تبعت ${words}؟`),
      text: "كل صورة هتوصل في رسالة لوحدها.",
    });
  });

  remove.addEventListener("click", () => {
    tapFeedback();
    const photos = [...picked.values()];
    const words = photoCount(photos.length);
    const yes = createIconButton("pill-button is-delete", TRASH_ICON, "امسحهم");
    yes.addEventListener("click", () => {
      tapFeedback();
      photos.forEach(deletePhoto);
      closeSheet();
      stop();
    });
    askInSheet({
      yes,
      noWords: "لأ، سيبهم",
      badge: { icon: TRASH_ICON, tone: "delete" },
      title: say(`تمسحي ${words}؟`, `تمسح ${words}؟`),
      text: "هتتمسح من الألبوم عند الاتنين، وهتفضل في سلة المحذوفات 30 يوم. اللي اتبعت في الشات هيفضل هناك.",
    });
  });

  // Leaving the page ends it (tabs.js has already let go of its history step)
  document.addEventListener("page:show", (event) => {
    if (picking && event.detail !== "memories") reset();
  });

  return { paint, stop };
}
