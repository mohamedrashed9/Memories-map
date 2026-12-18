// js/clouds.js
// Sailing to another part of the map behind clouds, as a game does between two villages: cream clouds roll in from the
// right side at the top and from the left side at the bottom, meet in the middle until nothing else shows, the change is made underneath, and they drift apart again.

import { createElement } from "./ui.js?v=c0efbc8f";

const COLUMNS = 3;
const ROWS = 7;
const CLOSE_MS = 440;
const HOLD_MS = 140;
const OPEN_MS = 600;
// How much later the last cloud of a side sets off than the first, so they roll in as a bank and not as a wall
const STAGGER_MS = 60;
const EASE = "cubic-bezier(0.45, 0, 0.25, 1)";
// Coming in they are moving from the first frame: nothing waits to see them arrive
const CLOSE_EASE = "cubic-bezier(0.2, 0.5, 0.3, 1)";

/** A steady pseudo-random number from 0 to 1 for a given step. */
const scatter = (step) => Math.abs(Math.sin(step * 12.9898) * 43758.5453) % 1;

let busy = false;

/** Whether the clouds are moving now (a tap then would be ignored). */
export const cloudsBusy = () => busy;

/** One cloud: where it rests when the sky is closed, and how far off its corner it waits. */
function buildPuff(column, row) {
  const step = row * COLUMNS + column;
  const puff = createElement("span", "cloud-puff");
  const left = (column + 0.5) * (100 / COLUMNS) + (scatter(step) - 0.5) * 14;
  const width = 62 + scatter(step + 21) * 26;
  puff.style.left = `${left}%`;
  puff.style.top = `${(row + 0.5) * (100 / ROWS) + (scatter(step + 9) - 0.5) * 8}%`;
  puff.style.width = `${width}%`;
  puff.style.zIndex = String(Math.floor(scatter(step + 33) * 3));
  // Two banks, split by the diagonal from the top left to the bottom right: the upper one waits off the right side,
  // a little above, and the lower one off the left side, a little below. The middle column takes turns where it sits on the diagonal
  const across = (column + 0.5) / COLUMNS - (row + 0.5) / ROWS;
  const side = Math.abs(across) < 0.05 ? (row % 2 ? 1 : -1) : Math.sign(across);
  // A whole bank slides in mostly from its side, far enough that all of it starts off the screen
  const off = 112 + scatter(step + 5) * 14;
  const away = `translate(calc(-50% + ${side * off}vw), calc(-50% + ${-side * off * 0.28}vh)) scale(0.75)`;
  return { puff, away, delay: scatter(step + 13) * STAGGER_MS };
}

const RESTING = "translate(-50%, -50%) scale(1)";

/** Waits for the animations, but never for frames a hidden tab does not draw. */
const finished = (animations, ms) => Promise.race([Promise.all(animations.map((animation) => animation.finished)), new Promise((done) => setTimeout(done, ms + 120))]);

// How long after setting off the first clouds are well on the screen (they start beyond its sides)
const IN_SIGHT_MS = 150;

/** Closes the clouds over the app, makes the change, and opens them again. `seen` runs as the clouds come into sight,
 * for what should move together with them. A second call while they move is ignored. */
export async function behindClouds(change, seen) {
  if (busy) return;
  busy = true;
  const sky = createElement("div", "clouds");
  sky.setAttribute("aria-hidden", "true");
  // A veil under the puffs closes the last gaps between them
  const veil = createElement("span", "cloud-veil");
  const puffs = Array.from({ length: COLUMNS * ROWS }, (_, step) => buildPuff(step % COLUMNS, Math.floor(step / COLUMNS)));
  sky.append(veil, ...puffs.map((item) => item.puff));
  document.body.append(sky);
  const closing = puffs.map(({ puff, away, delay }) => puff.animate({ transform: [away, RESTING] }, { duration: CLOSE_MS, delay, easing: CLOSE_EASE, fill: "both" }));
  closing.push(veil.animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], { duration: CLOSE_MS + STAGGER_MS, fill: "both" }));
  if (seen) setTimeout(seen, IN_SIGHT_MS);
  await finished(closing, CLOSE_MS + STAGGER_MS);
  try {
    change();
    await new Promise((done) => setTimeout(done, HOLD_MS));
    const opening = puffs.map(({ puff, away, delay }) => puff.animate({ transform: [RESTING, away] }, { duration: OPEN_MS, delay, easing: EASE, fill: "both" }));
    opening.push(veil.animate([{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: OPEN_MS, fill: "both" }));
    await finished(opening, OPEN_MS + STAGGER_MS);
  } finally {
    sky.remove();
    busy = false;
  }
}
