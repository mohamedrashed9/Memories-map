// js/ui.js
// Small pieces shared by every section: tap feedback, saved state, element builders and randomness.

import { dayKey } from "./date-utils.js?v=c0efbc8f";

/** The namespace SVG elements are created in. */
const SVG_NS = "http://www.w3.org/2000/svg";

/** A light vibration for a tap; Android only, other devices simply ignore it. */
export function tapFeedback(pattern = 12) {
  if ("vibrate" in navigator) navigator.vibrate(pattern);
}

// How long after a tap ran its action on pointerup the click that follows it is still waited for (and ignored)
const TAP_CLICK_GRACE_MS = 1000;
// How far a finger may drift between pressing and lifting and still be a tap
const TAP_MOVE_PX = 14;

/**
 * Runs `action` the moment a finger (or the mouse) lifts after pressing the button, without waiting for the browser's
 * own click, which a phone's webview sometimes drops or sends late for the first tap after the screen changed. The
 * click still works for the keyboard and for anything that sends a click alone, and never runs the action twice.
 */
export function onTap(button, action) {
  let down = null;
  // Set when the action ran on pointerup and its own click has not come yet
  let clickDueUntil = 0;
  const run = (event) => {
    action(event);
  };
  button.addEventListener("pointerdown", (event) => {
    down = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  button.addEventListener("pointerup", (event) => {
    const start = down;
    down = null;
    if (!start || start.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_MOVE_PX) return;
    clickDueUntil = performance.now() + TAP_CLICK_GRACE_MS;
    run(event);
  });
  button.addEventListener("pointercancel", () => {
    down = null;
  });
  button.addEventListener("click", (event) => {
    // The click that belongs to a tap already handled is used up here; a click that comes alone runs the action
    if (performance.now() < clickDueUntil) {
      clickDueUntil = 0;
      return;
    }
    run(event);
  });
}

/** What is saved under this key on the device, or `fallback` when nothing is saved or storage is unavailable. */
export function readSaved(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Saves a value under this key on the device. */
export function writeSaved(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the page still works, it just forgets
  }
  // Lets cloud-sync.js send the change to the backup
  document.dispatchEvent(new CustomEvent("store:write", { detail: key }));
}

/** What was saved under this key today (a record with a `day`), or null; a record from an earlier day counts as none. */
export function readToday(key) {
  const saved = readSaved(key, null);
  return saved?.day === dayKey() ? saved : null;
}

/** Whether two saved records hold the same data (keys in the same order). */
export const sameData = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The current value of a CSS variable of the page, such as "--gold". */
export function cssVariable(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Builds an element with a class and optional text, the common case of every section's markup. */
export function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** Builds an SVG element with the given attributes (SVG elements need their own namespace, so `createElement` cannot make them). */
export function createSvgElement(tag, attributes = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  return element;
}

/** Whether the page runs inside the Android app (Capacitor's native bridge is there) rather than a browser. */
export const isAndroidApp = () => Boolean(window.Capacitor?.isNativePlatform?.());

/** Builds a button of a class and label; every button here is a plain one that never submits a form. */
export function createButton(className, text) {
  const button = createElement("button", className, text);
  button.type = "button";
  return button;
}

/** A button with its words and an icon: the words on the right, the icon on the left (the app's rule for any words with an icon). */
export function createIconButton(className, icon, text) {
  const button = createButton(className);
  button.append(text);
  button.insertAdjacentHTML("beforeend", icon);
  return button;
}

/** Whether a field that must be filled has words in it. An empty one is marked red, shaken and focused, so a tap on
 * save never looks dead; the mark goes once something is written. */
export function hasText(field) {
  if (field.value.trim()) return true;
  field.setAttribute("aria-invalid", "true");
  field.classList.remove("is-shaking");
  void field.offsetWidth;
  field.classList.add("is-shaking");
  field.addEventListener("input", () => field.removeAttribute("aria-invalid"), { once: true });
  tapFeedback([10, 40, 10]);
  field.focus();
  return false;
}

/** Builds a text field (a textarea, or an input) whose placeholder also names it for screen readers. */
export function createField({ tag = "textarea", className = "note-field", placeholder, maxLength, value = "", rows }) {
  const field = createElement(tag, className);
  if (tag === "input") field.type = "text";
  field.placeholder = placeholder;
  field.maxLength = maxLength;
  if (rows) field.rows = rows;
  field.value = value;
  field.setAttribute("aria-label", placeholder);
  return field;
}

/** A short label with its control under it, as in the editors' "امتى؟" and "نوعها". */
export function createLabelled(text, control) {
  const label = createElement("div", "plan-date-label", text);
  label.append(control);
  return label;
}

/** A count in Arabic, by its four forms: countOf(2, { one: "ورقة واحدة", two: "ورقتين", few: "ورقات", many: "ورقة" }) → "ورقتين", 3 → "3 ورقات", 14 → "14 ورقة". */
export function countOf(count, { one, two, few, many }) {
  if (count === 1) return one;
  if (count === 2) return two;
  return `${count} ${count <= 10 ? few : many}`;
}

/** A row of options to pick one from (a dish's category, an expense's kind; the pill slides, segmented-slide.js); returns the element and a getter. */
export function buildSegmented(options, selected, label, onChange) {
  const group = createElement("div", "menu-segment");
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", label);
  let picked = selected;
  const buttons = options.map((option) => {
    const button = createButton("menu-segment-option", option.label);
    button.setAttribute("role", "radio");
    button.addEventListener("click", () => {
      tapFeedback();
      picked = option.id;
      buttons.forEach((other) => other.setAttribute("aria-checked", String(other === button)));
      onChange?.();
    });
    return button;
  });
  buttons.forEach((button, index) => button.setAttribute("aria-checked", String(options[index].id === picked)));
  group.append(...buttons);
  return { element: group, getValue: () => picked };
}

/** "صورة واحدة", "صورتين", "3 صور", "12 صورة". */
export const photoCount = (count) => countOf(count, { one: "صورة واحدة", two: "صورتين", few: "صور", many: "صورة" });

// ---------- Randomness shared by the photos, letters, gifts and sounds ----------

/** A random number from min up to (not including) max. */
export const randomBetween = (min, max) => min + Math.random() * (max - min);

/** One random item of a list. */
export const pickRandom = (items) => items[Math.floor(Math.random() * items.length)];

/** A shuffled copy of the list (Fisher-Yates). */
export function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Picks a random id that has not been shown on this device yet, so none repeats until all have been seen.
 * What was seen is saved by id (not position), so ids added later simply join the ones still waiting.
 */
export function nextUnseen(ids, storageKey, avoid = []) {
  const saved = readSaved(storageKey, null);
  let seen = saved?.seen ?? [];
  let waiting = ids.filter((id) => !seen.includes(id));
  if (waiting.length === 0) {
    // A new round never starts with the id that ended the last one
    waiting = ids.length > 1 ? ids.filter((id) => id !== seen.at(-1)) : ids;
    seen = [];
  }
  // Leaves out the ids to avoid, unless nothing else is left
  const allowed = waiting.filter((id) => !avoid.includes(id));
  const picked = pickRandom(allowed.length > 0 ? allowed : waiting);
  writeSaved(storageKey, { seen: [...seen, picked] });
  return picked;
}

/** Blocks selecting, copying, dragging and the long-press menu everywhere except inside the note field. */
(function lockTextSelection() {
  const isEditable = (event) => event.target instanceof Element && event.target.closest("textarea, input");
  ["selectstart", "copy", "cut", "contextmenu", "dragstart"].forEach((type) => {
    document.addEventListener(type, (event) => {
      if (!isEditable(event)) event.preventDefault();
    });
  });
})();
