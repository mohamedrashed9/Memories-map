// js/secret.js
// The secret heart: the small gold heart above "Our Map". Seven taps in a row open a full-screen secret; before the
// seventh nothing moves or sounds, so there is nothing to give it away. The secret shows only once: after that the
// heart does nothing and the hint about it on the gift page is gone for good.

import { SECRET_MESSAGE, SECRET_FOOTNOTE } from "./content.js?v=c0efbc8f";
import { SECRET_MESSAGE_HIM, SECRET_FOOTNOTE_HIM } from "./content-him.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { createElement, createButton, tapFeedback, readSaved, writeSaved } from "./ui.js?v=c0efbc8f";
import { pushLayer, releaseLayer } from "./sheet.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";
import { launchConfetti } from "./confetti.js?v=c0efbc8f";
import { CLOSE_ICON } from "./icons.js?v=c0efbc8f";

const TAPS_TO_OPEN = 7;
// A longer pause than this between two taps starts the count over
const MAX_TAP_GAP_MS = 1200;
// Must match the fade of .secret-screen in secret.css
const FADE_MS = 350;

// Remembered once the secret has been seen
const SECRET_FOUND_KEY = "secret-found";

const heart = document.getElementById("secret-heart");
const teaser = document.querySelector(".wallet-teaser");
let found = readSaved(SECRET_FOUND_KEY, false) === true;
let taps = 0;
let lastTapAt = 0;
let screen = null;
// A tap closes the secret only after this long, so a quick extra tap on the heart cannot shut it at once
const TAP_CLOSE_GRACE_MS = 500;

/** Builds the secret screen: the glowing heart, the titles, the message on paper and the line under it. */
function buildScreen() {
  const root = createElement("div", "secret-screen");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Our Secret");
  const close = createButton("secret-close");
  close.setAttribute("aria-label", "إغلاق");
  close.innerHTML = CLOSE_ICON;
  close.addEventListener("click", closeSecret);
  const badge = createElement("div", "secret-badge");
  badge.innerHTML = '<span><svg aria-hidden="true"><use href="#heart-shape" /></svg></span>';
  const eyebrow = createElement("span", "page-eyebrow", "You found a secret");
  const title = createElement("h2", "secret-title", "Our Secret");
  const paper = createElement("article", "secret-paper");
  // Nour reads Adam's secret; on his own account the secret is hers to him
  paper.append(createElement("p", "", say(SECRET_MESSAGE, SECRET_MESSAGE_HIM)));
  root.append(close, badge, eyebrow, title, paper, createElement("p", "secret-footnote", say(SECRET_FOOTNOTE, SECRET_FOOTNOTE_HIM)));
  // A tap anywhere on the screen closes it, once it has been up a moment (so the tap that opened it never closes it)
  const openedAt = performance.now();
  root.addEventListener("click", () => {
    if (performance.now() - openedAt > TAP_CLOSE_GRACE_MS) closeSecret();
  });
  return { root, close };
}

/** Shows the secret over everything, with the reveal sound and confetti; Back closes it. */
function openSecret() {
  if (screen || found) return;
  found = true;
  writeSaved(SECRET_FOUND_KEY, true);
  if (teaser) teaser.hidden = true;
  const built = buildScreen();
  screen = built.root;
  document.body.append(screen);
  void screen.offsetWidth;
  screen.classList.add("is-open");
  playSound("reveal");
  tapFeedback([20, 60, 20, 60, 40]);
  launchConfetti();
  built.close.focus();
  pushLayer(closeSecret);
}

/** Fades the secret out and gives the focus back to the heart. */
function closeSecret() {
  if (!screen) return;
  releaseLayer(closeSecret);
  const leaving = screen;
  screen = null;
  leaving.classList.remove("is-open");
  setTimeout(() => leaving.remove(), FADE_MS);
  heart.focus();
}

/** Counts a tap; the seventh one in a row opens the secret. */
function countTap() {
  if (found) return;
  const now = performance.now();
  taps = now - lastTapAt > MAX_TAP_GAP_MS ? 1 : taps + 1;
  lastTapAt = now;
  if (taps < TAPS_TO_OPEN) return;
  taps = 0;
  openSecret();
}

heart?.addEventListener("click", countTap);
if (found && teaser) teaser.hidden = true;

// Found on her other phone: the secret counts as found here too
document.addEventListener("state:restored", (event) => {
  if (!event.detail.includes(SECRET_FOUND_KEY) || found) return;
  found = readSaved(SECRET_FOUND_KEY, false) === true;
  if (found && teaser) teaser.hidden = true;
});
