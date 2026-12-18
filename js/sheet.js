// js/sheet.js
// The layers that take a history step (the photo viewer and the sheet, so Back closes them first),
// and the one dialog reused by letters, coupons and the secret.

import { createElement, createButton } from "./ui.js?v=c0efbc8f";

// ---------- Layers ----------

// The close function of every layer that is open, the top one last
const openLayers = [];
// History moves made by the app itself (a layer closed with its own button) that must not close another layer
let ignoredHistoryMoves = 0;

/** Opens a layer: Back (or the phone's back gesture) will call `close` instead of leaving the page. */
export function pushLayer(close) {
  // Its depth counts its own step, so going home from under it rewinds the history all the way (tabs.js)
  history.pushState({ ...history.state, layer: true, depth: (history.state?.depth ?? 0) + 1 }, "");
  openLayers.push(close);
}

/** Called by a layer once it has closed itself; gives back the history step it took (nothing to do when Back already closed it). */
export function releaseLayer(close) {
  const index = openLayers.lastIndexOf(close);
  if (index === -1) return;
  openLayers.splice(index, 1);
  ignoredHistoryMoves += 1;
  history.back();
}

/** Hands the history step of a layer over to another one that opens in its place at once (the editor taking over from
 * the two buttons over a pin), so nothing waits for the history to move. Returns false when `from` is not open. */
function swapLayer(from, to) {
  const index = openLayers.lastIndexOf(from);
  if (index === -1) return false;
  openLayers[index] = to;
  return true;
}

/** Forgets a layer that closed because the page changed under it, without stepping the history back (that would
 * undo the page change). Its history step stays: Back from the new page lands where the layer was opened. */
export function dropLayer(close) {
  const index = openLayers.lastIndexOf(close);
  if (index !== -1) openLayers.splice(index, 1);
}

/** The page changes while layers are open (the chat opened from a coupon's sheet): they close without stepping the
 * history back, which would undo the page change; their steps are reused by the new page (tabs.js). */
export function closeLayersForPageChange() {
  const closing = openLayers.splice(0);
  closing.reverse().forEach((close) => {
    try {
      close();
    } catch {
      // A layer that fails to close must not stop the page change
    }
  });
}

/** Back closes the top layer that is open; with none open it is left to the page navigation. */
window.addEventListener("popstate", () => {
  if (ignoredHistoryMoves > 0) {
    ignoredHistoryMoves -= 1;
    return;
  }
  // The layer leaves the list before it closes: the sheet reports its closing a moment later, and by then the layer
  // must already be gone, or it would step the history back a second time
  const close = openLayers.pop();
  close?.();
});

// ---------- Sheet ----------

// A part opened inside the sheet (the date's calendar): leaving the sheet leaves it first
let sheetStep = null;

/** Opens a step inside the sheet: Back, the X and a tap outside call `close` and keep the sheet. Returns how to leave it. */
export function openStep(close) {
  const back = () => {
    sheetStep = null;
    close();
  };
  sheetStep = back;
  pushLayer(back);
  return () => {
    if (sheetStep !== back) return;
    sheetStep = null;
    releaseLayer(back);
  };
}

/** Forgets the step when the sheet goes or shows something else. */
function endStep() {
  if (sheetStep) releaseLayer(sheetStep);
  sheetStep = null;
}

/** The X, a tap outside and Escape: out of the step when there is one, otherwise out of the sheet. */
function dismiss() {
  if (!sheetStep) return closeSheet();
  const back = sheetStep;
  releaseLayer(back);
  back();
}

export const sheet = document.getElementById("sheet");
const sheetBody = document.getElementById("sheet-body");
// The tap that opens the sheet is still finishing when it appears; its click must not land on the backdrop and close it again
const BACKDROP_CLICK_GRACE_MS = 400;
let openedAt = 0;
// How long the closing animation runs (see .sheet.is-closing in sheet.css) before the dialog really closes
const CLOSE_ANIMATION_MS = 320;
// A full page (the trashes) closes like a screen (see .sheet--page in trash.css)
const PAGE_CLOSE_ANIMATION_MS = 320;
let closeTimer = null;
// What the open sheet does once it is closed (its history step, its onClose); null while none is open. Given true, it
// leaves its history step to the sheet that opens in its place
let finishClose = null;

/** Shows the sheet with `content` (a node built by the caller); `onClose` runs once the sheet is dismissed. With
 * `takeLayerOf`, the sheet takes over the history step of that layer instead of adding a new one. */
export function openSheet({ content, variant = "", onClose, takeLayerOf }) {
  // The last sheet is still on its way out: it closes now, with all it leaves behind, so this one starts fresh
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
    sheet.close();
    finishClose?.(true);
  }
  replaceSheetContent({ content, variant });
  // Already open (a second tap got through before the first sheet showed): the new content is all that is needed
  if (sheet.open) return;
  openedAt = performance.now();
  sheet.showModal();
  document.body.style.overflow = "hidden";
  // The step of a sheet closed by its X a moment ago is still there: this one takes it over
  const hasStep = openLayers.includes(closeSheet);
  if (!(takeLayerOf && swapLayer(takeLayerOf, closeSheet)) && !hasStep) pushLayer(closeSheet);
  const finish = (keepStep) => {
    // A close event of an earlier sheet arriving late (this one is open) changes nothing
    if (sheet.open || finishClose !== finish) return;
    sheet.removeEventListener("close", onDialogClose);
    finishClose = null;
    endStep();
    if (!keepStep) releaseLayer(closeSheet);
    document.body.style.overflow = "";
    onClose?.();
  };
  const onDialogClose = () => finish(false);
  finishClose = finish;
  sheet.addEventListener("close", onDialogClose);
}

/** Swaps what the open sheet shows without closing it, so one step can lead straight into the next. */
export function replaceSheetContent({ content, variant = "" }) {
  // New content while the sheet is on its way out keeps it open
  clearTimeout(closeTimer);
  closeTimer = null;
  endStep();
  sheetBody.replaceChildren(content);
  sheet.className = `sheet ${variant}`.trim();
}

/** Closes the sheet when it is open: it slides down and fades out, the way it came in, and then the dialog closes. */
export function closeSheet() {
  if (!sheet.open || closeTimer) return;
  sheet.classList.add("is-closing");
  closeTimer = setTimeout(() => {
    closeTimer = null;
    sheet.close();
    sheet.classList.remove("is-closing");
  }, sheet.classList.contains("sheet--page") ? PAGE_CLOSE_ANIMATION_MS : CLOSE_ANIMATION_MS);
}

document.getElementById("sheet-close").addEventListener("click", dismiss);
// A tap anywhere outside the card (on the dimmed backdrop) dismisses it; taps on the card's own padding do not
sheet.addEventListener("click", (event) => {
  if (event.target !== sheet || performance.now() - openedAt <= BACKDROP_CLICK_GRACE_MS) return;
  const box = sheet.getBoundingClientRect();
  const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
  if (!inside) dismiss();
});

/** The soft tinted square with a line icon at the top of a popup; `tone` is "edit" (gold) or "delete" (red). */
export function buildBadge({ icon, tone = "edit" }, className = "") {
  const badge = createElement("span", `sheet-badge sheet-badge--${tone} ${className}`.trim());
  badge.innerHTML = icon;
  return badge;
}

/** Builds the centred message the sheet shows: a badge or an emoji, a title, an optional line of text, and anything else after it. */
export function buildSheetMessage({ icon, badge, title, text, extras = [] }) {
  const box = createElement("div", "sheet-confirm");
  if (badge) box.append(buildBadge(badge));
  else if (icon) box.append(createElement("p", "sheet-icon", icon));
  box.append(createElement("h3", "sheet-title", title));
  if (text) box.append(createElement("p", "sheet-text", text));
  box.append(...extras);
  return box;
}

/** Asks a question in the sheet: the caller's `yes` button on the right and a quiet "no" on the left that only closes it. */
export function askInSheet({ yes, noWords, noClass = "", onClose, ...message }) {
  const no = createButton(`pill-button pill-button--quiet ${noClass}`.trim(), noWords);
  no.addEventListener("click", closeSheet);
  const actions = createElement("div", "confirm-actions");
  actions.append(yes, no);
  openSheet({ content: buildSheetMessage({ ...message, extras: [actions] }), onClose });
}

// The Escape key closes through the same animated path instead of cutting the sheet off
sheet.addEventListener("cancel", (event) => {
  event.preventDefault();
  dismiss();
});
