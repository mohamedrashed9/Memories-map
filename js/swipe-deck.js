// js/swipe-deck.js
// The swipe behaviour shared by the photo pile and the letter deck: the top card follows the finger,
// a long enough sideways swipe throws it aside, a tap opens it, and the arrow keys and Enter do the same.

import { tapFeedback } from "./ui.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";

// How many cards of a pile are ever in the page: the top one and the two peeking out below it
export const DECK_DEPTH = 3;
// The tilt of the card at each depth: the top one straight, the next leaning right, the last leaning left
const DECK_TILTS_DEG = [0, 8, -8];
const DECK_LEAN_DEG = 5;
const SWIPE_THROW_DISTANCE_PX = 80;
const SWIPE_TAP_SLOP_PX = 6;
// A quick flick throws the card even when it travelled less than the throw distance (pixels per millisecond)
const SWIPE_FLICK_SPEED = 0.45;
const SWIPE_FLICK_MIN_DISTANCE_PX = 24;
// Matches the transition of .swipe-card.is-thrown in piles.css
const SWIPE_THROW_MS = 450;
const SWIPE_DRAG_PROPERTIES = ["--drag-x", "--drag-y", "--drag-tilt"];

/** Puts a card at a place in its pile: how far down it sits, and which way it leans. */
export function placeInDeck(card, depth) {
  card.style.setProperty("--depth", depth);
  card.style.setProperty("--tilt", `${DECK_TILTS_DEG[depth] ?? 0}deg`);
}

/**
 * Gives every card below the top one a lean it keeps for the rest of its life in the pile, so a card never flips
 * to the other side when the card above it is thrown: it only straightens once it reaches the top. A card that
 * just joined the bottom leans the opposite way to the card above it, so the two peeking cards always fan apart.
 */
function settleDeckTilts(pile) {
  const cardsTopFirst = [...pile.children].filter((card) => !card.classList.contains("is-thrown")).reverse();
  cardsTopFirst.forEach((card, depth) => {
    if (depth > 0 && !card.dataset.lean) {
      const above = cardsTopFirst[depth - 1];
      const aboveLean = depth > 1 ? Number(above.dataset.lean) : -1;
      card.dataset.lean = String(-aboveLean || 1);
    }
    const lean = depth === 0 ? 0 : Number(card.dataset.lean);
    card.style.setProperty("--tilt", `${lean * DECK_LEAN_DEG}deg`);
  });
}

/** Draws a pile's first cards, the top card last so it is drawn above the others; `buildCard(depth)` builds the card at that depth. */
export function fillDeck({ pile, total, buildCard }) {
  const cards = Array.from({ length: Math.min(DECK_DEPTH, total) }, (_, depth) => buildCard(depth));
  pile.replaceChildren(...cards.reverse());
  settleDeckTilts(pile);
}

/**
 * Makes a pile of `.swipe-card` children swipeable. `onThrow` runs after the top card has left, to move the
 * pile on and add one new card at the bottom; `onOpen` runs when the top card is tapped or Enter is pressed.
 * With `onBack` (moves the pile one card back and returns that card, built for the top), the first swipe sets which side
 * goes on, and a swipe to the other side brings the card before back.
 * Returns the pile's `liveCards`, the cards still in it (top last), and `reset`, for a pile that was drawn again.
 */
export function createSwipeDeck({ pile, onThrow, onOpen, onBack }) {
  // The side that goes on (-1 or 1); 0 until the first swipe
  let onward = 0;
  /** The cards still in the pile, top last; cards already thrown are only finishing their exit animation. */
  const liveCards = () => [...pile.children].filter((card) => !card.classList.contains("is-thrown"));

  /**
   * Throws the top card aside and moves the pile on at once, so quick repeated swipes never wait for the
   * exit animation. The thrown card is removed when it has left.
   */
  function throwTopCard(direction) {
    tapFeedback();
    playSound("swish");
    const top = liveCards().at(-1);
    top.classList.add("is-thrown");
    top.style.setProperty("--throw-x", `${direction * 130}%`);
    top.style.setProperty("--throw-spin", `${direction * 25}deg`);
    setTimeout(() => top.remove(), SWIPE_THROW_MS);

    liveCards()
      .reverse()
      .forEach((card, depth) => placeInDeck(card, depth));
    onThrow();
    settleDeckTilts(pile);
  }

  /** The card before comes back the way it left, and lands on top; the one that was on top sits under it again. */
  function bringBack() {
    tapFeedback();
    playSound("swish");
    SWIPE_DRAG_PROPERTIES.forEach((property) => liveCards().at(-1).style.removeProperty(property));
    const card = onBack();
    card.classList.add("is-thrown", "is-returning");
    card.style.setProperty("--throw-x", `${onward * 130}%`);
    card.style.setProperty("--throw-spin", `${onward * 25}deg`);
    pile.append(card);
    // Read once, so the browser takes the card as being outside before it is let in
    card.getBoundingClientRect();
    card.classList.remove("is-thrown");
    setTimeout(() => card.classList.remove("is-returning"), SWIPE_THROW_MS);
    liveCards()
      .reverse()
      .forEach((each, depth) => (depth < DECK_DEPTH ? placeInDeck(each, depth) : each.remove()));
    settleDeckTilts(pile);
  }

  /** A swipe to one side: on to the next card, or back when it goes against the way they have been going. */
  function swipe(direction) {
    if (onBack && onward && direction !== onward) return bringBack();
    onward = direction;
    throwTopCard(direction);
  }

  // The drag in progress, if any: one at a time, handled for the whole pile by the listeners below
  let drag = null;

  pile.addEventListener("pointerdown", (event) => {
    const top = liveCards().at(-1);
    // Only a touch that lands on a card starts a card swipe, so the empty space around the pile still swipes the page
    if (!top || !event.target.closest(".swipe-card")) return;
    if (drag) drag.card.classList.remove("is-dragging");
    // Only a tap on the top card itself opens it
    drag = {
      card: top,
      onCard: top.contains(event.target),
      startX: event.clientX,
      startY: event.clientY,
      x: 0,
      y: 0,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      speed: 0,
    };
    top.classList.add("is-dragging");
  });

  let frame = 0;

  /** Moves the card to where the finger is. */
  function paintCard(card, x, y) {
    card.style.setProperty("--drag-x", `${x}px`);
    card.style.setProperty("--drag-y", `${y}px`);
    card.style.setProperty("--drag-tilt", `${x / 14}deg`);
  }

  /** Writes the card's drag position once per frame, so a burst of pointer events never causes extra style work. */
  function paintDrag() {
    frame = 0;
    if (drag) paintCard(drag.card, drag.x, drag.y);
  }

  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    drag.x = event.clientX - drag.startX;
    drag.y = event.clientY - drag.startY;
    // A smoothed sideways speed, so a flick at the end of the drag can be told from a slow drag
    const elapsed = event.timeStamp - drag.lastTime;
    if (elapsed > 0) {
      const instant = (event.clientX - drag.lastX) / elapsed;
      drag.speed = drag.speed * 0.6 + instant * 0.4;
      drag.lastX = event.clientX;
      drag.lastTime = event.timeStamp;
    }
    if (!frame) frame = requestAnimationFrame(paintDrag);
  });

  /** Ends the drag: a long enough swipe throws the card, a tap opens it, anything else puts it back. */
  function endDrag(event) {
    if (!drag) return;
    const { card, onCard, x, y, speed } = drag;
    drag = null;
    cancelAnimationFrame(frame);
    frame = 0;
    // Show the final finger position before the card is released, so it never jumps back a frame
    paintCard(card, x, y);
    card.classList.remove("is-dragging");
    // A cancelled gesture means the browser took it over: put the card back, never throw or open it
    const cancelled = event.type === "pointercancel";
    const isFlick =
      Math.abs(speed) > SWIPE_FLICK_SPEED && Math.abs(x) > SWIPE_FLICK_MIN_DISTANCE_PX && Math.sign(speed) === Math.sign(x);
    if (!cancelled && (Math.abs(x) > SWIPE_THROW_DISTANCE_PX || isFlick)) {
      swipe(Math.sign(x));
      return;
    }
    SWIPE_DRAG_PROPERTIES.forEach((property) => card.style.removeProperty(property));
    if (!cancelled && onCard && Math.hypot(x, y) < SWIPE_TAP_SLOP_PX) onOpen();
  }

  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  // Without a pointer, the arrow keys throw the top card and Enter opens it
  pile.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") swipe(event.key === "ArrowLeft" ? -1 : 1);
    else if (event.key === "Enter") onOpen();
  });

  return { liveCards, reset: () => (onward = 0) };
}
