// js/chat-album-picker.js
// The chat's "from the album" picker, laid out like the phone's gallery on a full screen: Cancel and how many are
// chosen at the top, every photo in a grid with a box in its corner, and the send pill at the bottom. A tap on a photo
// shows it big (the lightbox); a tap on its box chooses it. Back or Cancel closes it.

import { createElement, createButton, tapFeedback } from "./ui.js?v=c0efbc8f";
import { pushLayer, releaseLayer } from "./sheet.js?v=c0efbc8f";
import { openLightbox } from "./lightbox.js?v=c0efbc8f";
import { lineIcon } from "./icons.js?v=c0efbc8f";

const SEND_ICON = lineIcon('<path d="M20 4 3.5 11.2l6.3 2.3 2.3 6.3L20 4Z" /><path d="m9.8 13.5 4.4-4.4" />');

let screen = null;

/** Closes the picker (from Cancel, after sending, or with Back). */
function closePicker() {
  if (!screen) return;
  const leaving = screen;
  screen = null;
  releaseLayer(closePicker);
  leaving.classList.add("is-leaving");
  setTimeout(() => leaving.remove(), 260);
}

/** Opens the picker over the chat with `photos` ({ src, ratio }); `onPick(chosen)` gets the photos chosen, in order. */
export function openChatAlbumPicker({ photos, onPick }) {
  if (screen) return;
  const picked = [];
  screen = createElement("div", "chat-album-picker is-picking");
  screen.setAttribute("role", "dialog");
  screen.setAttribute("aria-label", "اختار صور من الألبوم");

  const cancel = createButton("pick-word", "إلغاء");
  const count = createElement("b", "pick-count chat-album-count", "اختار الصور");
  const head = createElement("div", "chat-album-head");
  head.append(cancel, count);

  const grid = createElement("div", "album-grid chat-album-grid");
  const send = createButton("pill-button chat-album-send");
  send.innerHTML = SEND_ICON;
  send.prepend(createElement("span", "", "ابعتهم في الشات"));
  send.disabled = true;

  /** Writes how many are chosen. */
  const paint = () => {
    const many = picked.length;
    count.textContent = many ? `${many} مختارة` : "اختار الصور";
    send.disabled = many === 0;
  };

  photos.forEach((photo) => {
    const tile = createElement("button", "album-tile");
    tile.type = "button";
    const image = createElement("img");
    image.loading = "lazy";
    image.decoding = "async";
    image.alt = "";
    image.draggable = false;
    image.src = photo.src;
    const box = createElement("span", "album-check");
    tile.append(image, box);
    tile.addEventListener("click", (event) => {
      if (event.target === box) {
        tapFeedback();
        const at = picked.indexOf(photo);
        if (at >= 0) picked.splice(at, 1);
        else picked.push(photo);
        tile.classList.toggle("is-picked", at < 0);
        paint();
        return;
      }
      openLightbox(photo.src, tile, { share: false, blur: true, ratio: photo.ratio });
    });
    grid.append(tile);
  });

  cancel.addEventListener("click", closePicker);
  send.addEventListener("click", () => {
    if (!picked.length) return;
    const chosen = [...picked];
    closePicker();
    onPick(chosen);
  });
  const foot = createElement("div", "chat-album-foot");
  foot.append(send);
  screen.append(head, grid, foot);
  document.body.append(screen);
  pushLayer(closePicker);
}
