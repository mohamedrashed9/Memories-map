// js/confetti.js
// Hearts and paper bits falling from the top of the screen, for a gift, a secret or a special day.

import { createElement, randomBetween } from "./ui.js?v=c0efbc8f";

const CONFETTI_PIECES = 46;
const CONFETTI_LIFETIME_MS = 3200;
const CONFETTI_COLORS = ["var(--gold)", "var(--gold-light)", "var(--ink-rose)", "var(--rose-deep)", "var(--leaf-green)"];

/** Drops a layer of confetti over the page and removes it once it has landed. */
export function launchConfetti() {
  const layer = createElement("div", "confetti-layer");
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < CONFETTI_PIECES; i++) {
    const piece = createElement("span", i % 3 === 0 ? "confetti-piece confetti-heart" : "confetti-piece");
    if (i % 3 === 0) piece.innerHTML = '<svg><use href="#heart-shape" /></svg>';
    piece.style.setProperty("--x", `${randomBetween(0, 100)}vw`);
    piece.style.setProperty("--drift", `${randomBetween(-18, 18)}vw`);
    piece.style.setProperty("--spin", `${randomBetween(-720, 720)}deg`);
    piece.style.setProperty("--delay", `${randomBetween(0, 0.6)}s`);
    piece.style.setProperty("--fall", `${randomBetween(2, 2.8)}s`);
    piece.style.setProperty("--color", CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
    layer.append(piece);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), CONFETTI_LIFETIME_MS);
}
