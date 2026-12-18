// js/plan-map.js
// The home page: a map of the things the two of them did together. Every memory is a pin, and there is always one empty pin waiting at
// the end of the trail for the next one. The empty pin opens the editor for a new memory; a saved one shows two small
// buttons over it, a pencil to change it (the same editor) and a bin to delete it (a second tap confirms).

import { createElement, createButton, createField, createLabelled, tapFeedback, createSvgElement, readSaved, hasText } from "./ui.js?v=c0efbc8f";
import { localDateValue, ARABIC_MONTHS } from "./date-utils.js?v=c0efbc8f";
import { keepPlan } from "./trash-store.js?v=c0efbc8f";
import { canEditHome, sayLocked, HOME_LOCKED_MESSAGE } from "./gift-unlock.js?v=c0efbc8f";
import { behindClouds, cloudsBusy } from "./clouds.js?v=c0efbc8f";
import { createMonthStrip } from "./month-strip.js?v=c0efbc8f";
import { sheet, openSheet, closeSheet, pushLayer, releaseLayer, dropLayer } from "./sheet.js?v=c0efbc8f";
import { buildDateField } from "./date-picker.js?v=c0efbc8f";
import { loadPlans, savePlan, deletePlan, PLAN_TEXT_MAX_LENGTH } from "./plan-store.js?v=c0efbc8f";
import { loadDishes, saveDish } from "./menu-store.js?v=c0efbc8f";
import { ADAM_EMAIL } from "./firebase-config.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { PENCIL_ICON, BIN_ICON } from "./icons.js?v=c0efbc8f";

const SHEET_VARIANT = "sheet--map";
const PIN_ROW_HEIGHT_PX = 104;
// The map fills the page and the header card floats over its top, so the first pin starts below the card
const PIN_FIRST_ROW_PX = 290;
// Pins zigzag down the map: the horizontal place (in percent) of each row, repeating
const PIN_COLUMNS_PERCENT = [27, 71, 31, 70, 29, 72];
// What kind of memory a pin is; each kind has its own colour (see [data-kind] in home.css).
// Plans saved before kinds existed count as an outing, which keeps the gold they always had.
const PLAN_KINDS = [
  { id: "occasion", label: "مناسبة" },
  { id: "outing", label: "خروجة" },
  { id: "food", label: "أكل" },
  { id: "travel", label: "سفر" },
];
const DEFAULT_KIND = "outing";
const kindOf = (plan) => PLAN_KINDS.find((kind) => kind.id === plan?.kind) ?? PLAN_KINDS.find((kind) => kind.id === DEFAULT_KIND);


const mapHost = document.getElementById("plan-map");
const summaryLine = document.getElementById("plan-summary");

/** A date written the way she says it, such as "12 مارس"; empty while the plan has no date. */
function formatDate(date) {
  if (!date) return "";
  return new Date(`${date}T00:00:00`).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long" });
}

/** The row of kinds she picks from in the editor; returns the element and a getter for the picked kind. */
function buildKindPicker(selected, onChange = () => {}) {
  const group = createElement("div", "plan-kinds");
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", "نوعها");
  let picked = selected;
  const chips = PLAN_KINDS.map((kind) => {
    const chip = createButton("plan-kind", kind.label);
    chip.dataset.kind = kind.id;
    chip.setAttribute("role", "radio");
    const select = () => {
      picked = kind.id;
      onChange(picked);
      chips.forEach((other) => other.setAttribute("aria-checked", String(other === chip)));
    };
    chip.addEventListener("click", () => {
      tapFeedback();
      select();
    });
    return chip;
  });
  chips.forEach((chip) => chip.setAttribute("aria-checked", String(chip.dataset.kind === picked)));
  group.append(...chips);
  return { element: group, getValue: () => picked };
}

/** The heart or plus drawn inside a pin. */
function buildPinIcon(kind) {
  const svg = createSvgElement("svg", { viewBox: "0 0 32 32", "aria-hidden": "true" });
  svg.append(kind === "plus" ? createSvgElement("path", { d: "M16 8v16M8 16h16" }) : createSvgElement("use", { href: "#heart-shape" }));
  return svg;
}

/** Builds one pin at row `index`. A plan with a date is "done", a plan without one is still "planned", no plan is the empty pin. */
function buildPin({ plan, index, onOpen }) {
  const state = plan ? (plan.date ? "done" : "planned") : "empty";
  const pin = createButton(`map-pin map-pin--${state}`);
  if (plan) pin.dataset.kind = kindOf(plan).id;
  pin.style.left = `${PIN_COLUMNS_PERCENT[index % PIN_COLUMNS_PERCENT.length]}%`;
  pin.style.top = `${rowY(index)}px`;
  const dot = createElement("span", "map-pin-dot");
  dot.append(buildPinIcon(plan ? "heart" : "plus"));
  const label = createElement("span", "map-pin-label", plan ? plan.text : "ذكرى جديدة");
  pin.append(dot, label);
  // Under the name: when it happened and what kind it was, or that it is still waiting for a date
  if (plan) {
    const when = plan.date ? formatDate(plan.date) : "من غير تاريخ";
    pin.append(createElement("span", "map-pin-date", plan.date ? `${when} · ${kindOf(plan).label}` : `${kindOf(plan).label} · ${when}`));
  }
  pin.addEventListener("click", () => {
    tapFeedback();
    onOpen(plan ?? null, pin);
  });
  return pin;
}

// The trail runs on past the empty pin for this many rows, fading out, like a road ahead. It is short, so a scroll
// never ends up on a screen with nothing on it
const TRAIL_AHEAD_ROWS = 3;

/** A steady pseudo-random number from -1 to 1 for a given step, so the wave of the trail is the same on every visit. */
const wobble = (step) => Math.sin(step * 12.9898) * Math.cos(step * 4.1414);

/** How far down the pin of row `index` sits. */
const rowY = (index) => PIN_FIRST_ROW_PX + index * PIN_ROW_HEIGHT_PX;

/** Where the pin of row `index` sits: across in % of the width, down in px. */
const rowPoint = (index) => ({ x: PIN_COLUMNS_PERCENT[index % PIN_COLUMNS_PERCENT.length], y: rowY(index) });

/** The wavy curve from row `index - 1` to row `index`, as one SVG path segment. */
function trailSegment(index) {
  const from = rowPoint(index - 1);
  const to = rowPoint(index);
  const middle = (from.y + to.y) / 2;
  // Both handles leave and arrive sideways by a different amount each time, which bends the line into an S
  return ` C ${from.x + wobble(index) * 26} ${middle + wobble(index + 7) * 14}, ${to.x + wobble(index + 3) * 26} ${middle + wobble(index + 11) * 14}, ${to.x} ${to.y}`;
}

/**
 * The dashed trail that joins the pins in order as a loose wave, drawn under them. It ends at the empty pin, then runs
 * on for a few rows with no pins, fading away, like the road still ahead.
 */
function buildTrail({ count, height }) {
  const svg = createSvgElement("svg", {
    class: "map-trail",
    viewBox: `0 0 100 ${height}`,
    preserveAspectRatio: "none",
    "aria-hidden": "true",
  });
  svg.style.height = `${height}px`;
  const first = rowPoint(0);
  // The trail comes in from the top of the map, behind the header card, so it reads as a road that was already there
  let d = `M ${first.x + 14} 0 C ${first.x + 30} ${first.y * 0.35}, ${first.x - 20} ${first.y * 0.7}, ${first.x} ${first.y}`;
  for (let index = 1; index < count; index += 1) d += trailSegment(index);
  const line = createSvgElement("path", { d });

  // The road ahead: from the empty pin on, fading out row by row
  const last = rowPoint(count - 1);
  let ahead = `M ${last.x} ${last.y}`;
  for (let index = count; index < count + TRAIL_AHEAD_ROWS; index += 1) ahead += trailSegment(index);
  const fadeId = "map-trail-fade";
  const defs = createSvgElement("defs");
  defs.innerHTML = `<linearGradient id="${fadeId}" gradientUnits="userSpaceOnUse" x1="0" y1="${last.y}" x2="0" y2="${rowPoint(count + TRAIL_AHEAD_ROWS - 1).y}"><stop offset="0" stop-color="currentColor" stop-opacity="1"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>`;
  const aheadLine = createSvgElement("path", { class: "map-trail-ahead", d: ahead });
  aheadLine.style.stroke = `url(#${fadeId})`;
  svg.append(defs, line, aheadLine);
  return svg;
}

// ---------- The months strip under the title card ----------

// The day of every memory there is ("" for one without a date), for the months and years the strip offers
let pinDates = [];
let shownYear = new Date().getFullYear();

const currentMonth = () => localDateValue().slice(0, 7);
const monthKey = (year, number) => `${year}-${String(number).padStart(2, "0")}`;

// The map holds one month at a time, picked from the strip; scrolling never leaves it
let viewMonth = currentMonth();
// The month the map on screen was drawn for, so a redraw knows whether to keep the place
let drawnMonth = "";

/** The month a memory is shown in: the day it happened, and this month while it has no date. */
export const monthOfPlan = (date) => date?.slice(0, 7) || currentMonth();

/** The years that hold memories, and this one. */
const yearsOnMap = () => [...new Set([...pinDates.filter(Boolean).map((date) => Number(date.slice(0, 4))), new Date().getFullYear()])].sort((a, b) => a - b);

/** The memories in the order of the trail: by the day they happened, the ones still without a date at the end. */
const byDate = (a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.at ?? 0) - (b.at ?? 0);

/** A month's key ("2026-03") as its place in the strip. */
const monthIndex = (month) => Number(month.slice(5, 7)) - 1;

/** How far down the screen the pins start to be clear of the title card and the months. */
function clearTop(scroller) {
  const bottom = strip.hidden ? document.querySelector(".map-head")?.getBoundingClientRect().bottom : strip.bottom();
  return bottom ? bottom - scroller.getBoundingClientRect().top : 160;
}

/** Puts the start of the month's trail just under the strip, with the track centred across. */
function scrollToStart(scroller) {
  // The first pin sits close under the closed tab; with the strip open (a month just picked) it clears the strip
  scroller.scrollTop = Math.max(0, rowPoint(0).y - clearTop(scroller) - 32);
  scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
}

/** Shows another month behind the clouds. The pill and the row of months move as the clouds come into sight, and the
 * month's memories are there when they leave. */
export function goToMonth(month) {
  if (!mapHost.querySelector(".map-scroller") || cloudsBusy()) return;
  behindClouds(
    () => {
      viewMonth = month;
      renderMap();
    },
    () => {
      // A month of another year puts that year's months on the strip first, with the pill where it was
      const year = Number(month.slice(0, 4));
      if (year !== shownYear) showYear(year, monthKey(year, strip.lit + 1));
      strip.pick(monthIndex(month));
    },
  );
}

// Another month on the map: the two of them get a button back to this one (the admin's reset stands there)
const todayButton = document.getElementById("today-button");
todayButton.addEventListener("click", () => {
  tapFeedback();
  goToMonth(currentMonth());
});

/** Writes January to December of a year on the strip, with one of them lit; the empty months are faded. */
function showYear(year, month) {
  shownYear = year;
  strip.show({
    year,
    index: monthIndex(month),
    months: ARABIC_MONTHS.map((name, at) => {
      const key = monthKey(year, at + 1);
      return { name, key, empty: !pinDates.some((date) => monthOfPlan(date) === key) };
    }),
  });
}

// How long the pill takes to run to the picked year before the popup closes
const YEAR_PICK_MS = 420;

/** The years to pick from, in a popup; the picked one puts its months on the strip and runs the map to its January. */
function pickYear() {
  tapFeedback();
  const list = createElement("div", "year-list");
  const track = createElement("div", "year-list-track");
  track.setAttribute("role", "radiogroup");
  let picked = false;
  yearsOnMap().forEach((year) => {
    const button = createButton("year-choice", String(year));
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(year === shownYear));
    button.addEventListener("click", () => {
      if (picked) return;
      picked = true;
      tapFeedback();
      const moves = year !== shownYear;
      list.classList.toggle("is-moving", moves);
      track.querySelectorAll(".year-choice").forEach((other) => other.setAttribute("aria-checked", String(other === button)));
      setTimeout(() => {
        list.classList.remove("is-moving");
        // The popup was closed meanwhile: nothing is picked
        if (!list.isConnected || !sheet.open) return;
        closeSheet();
        // The new year's strip and its January come with the clouds
        goToMonth(monthKey(year, 1));
      }, moves ? YEAR_PICK_MS : 0);
    });
    track.append(button);
  });
  list.append(track);
  const box = createElement("div", "sheet-box");
  box.append(createElement("h3", "sheet-box-title", "اختار السنة"), list);
  openSheet({ content: box });
}

const strip = createMonthStrip({
  onTap: tapFeedback,
  onPick: (index) => goToMonth(monthKey(shownYear, index + 1)),
});
strip.yearButton.addEventListener("click", pickYear);
// A touch on the map puts the months away, and so does leaving the page
["pointerdown", "wheel"].forEach((type) => mapHost.addEventListener(type, () => strip.close(), { passive: true }));
document.addEventListener("page:show", () => strip.close({ instant: true }));

/** Writes the strip for the month on the map. It is always there, even before any memory has a date. */
function renderMonths(plans) {
  pinDates = plans.map((plan) => plan.date ?? "");
  strip.hidden = false;
  showYear(shownYear, viewMonth);
}

/** Draws the map into the home page: the trail, the month's memories as pins, and the empty pin at the end. */
function renderMap() {
  const all = loadPlans().sort(byDate);
  renderMonths(all);
  todayButton.hidden = viewMonth === currentMonth();
  const plans = all.filter((plan) => monthOfPlan(plan.date) === viewMonth);
  const total = plans.length + 1;
  const height = rowY(total - 1 + TRAIL_AHEAD_ROWS);
  // Under the title, whose account this is, signed in the title's own script
  // Read from the phone's copy of the sign-in: Firebase has not answered yet when the map is first drawn
  const email = String(readSaved("cloud-auth", null)?.email ?? "").toLowerCase();
  summaryLine.textContent = `— ${email === ADAM_EMAIL ? "Adam" : "Nour"} —`;

  // The canvas is wider than the screen and taller than the pins, so the map pans freely in every direction; the pins
  // and the trail sit on a screen-wide track in its middle
  const canvas = createElement("div", "map-canvas");
  // A month with a memory or two still pans a little, like the longer ones
  canvas.style.minHeight = `max(${height}px, calc(100% + 100px))`;
  const track = createElement("div", "map-track");
  track.append(buildTrail({ count: total, height }));
  [...plans, null].forEach((plan, index) => track.append(buildPin({ plan, index, onOpen: openPin })));
  // A month with nothing in it says so, under the empty pin
  if (plans.length === 0) {
    const none = createElement("p", "map-empty", `مفيش ذكريات في ${ARABIC_MONTHS[monthIndex(viewMonth)]}`);
    none.style.top = `${rowY(1) + 24}px`;
    track.append(none);
  }
  canvas.append(track);
  const scroller = createElement("div", "map-scroller");
  // Every drag here pans the map (map-pan.js); the pages never change by a swipe
  scroller.dataset.mapPan = "";
  scroller.append(canvas);
  closePinActions({ fromRedraw: true });
  const previous = mapHost.querySelector(".map-scroller");
  const previousScroll = previous ? { top: previous.scrollTop, left: previous.scrollLeft } : null;
  mapHost.replaceChildren(scroller);
  // After saving or deleting a memory the map keeps its place; another month, or the first draw, starts at its top
  // (a map drawn before it is on screen waits to be shown, below)
  if (previousScroll && drawnMonth === viewMonth) {
    scroller.scrollTop = previousScroll.top;
    scroller.scrollLeft = previousScroll.left;
  } else if (scroller.clientHeight > 0) scrollToStart(scroller);
  drawnMonth = viewMonth;
}

/** Brings the map back to this month, from its top. */
function centerOnTrail() {
  if (!mapHost.querySelector(".map-scroller")?.clientHeight) return;
  viewMonth = currentMonth();
  shownYear = Number(viewMonth.slice(0, 4));
  // Drawn as a new month, so it starts at the top
  drawnMonth = "";
  renderMap();
}

// The backup brought memories back onto this phone: draw them
document.addEventListener("cloud:restored", renderMap);
// The admin locked or opened the editing: buttons already open over a memory go
document.addEventListener("gift:unlocked", () => {
  if (!canEditHome()) closePinActions();
});
// His account speaks to him: the map is drawn again with his words once the sign-in is known
document.addEventListener("cloud:account", renderMap);

// However far she wandered, coming back to the home page from another page finds the trail again
document.addEventListener("page:show", (event) => {
  if (event.detail === "home") requestAnimationFrame(centerOnTrail);
  else closePinActions({ pageChanged: true });
});

// ---------- The two small buttons over a saved pin ----------

// Room the buttons need between the header card and the pin; with less, they open under the pin instead
const ACTIONS_ROOM_PX = 12;
let pinActions = null;

/** A small round button with only an icon; its name is read out by screen readers. */
function actionButton(className, icon, label) {
  const button = createButton(`pin-action ${className}`);
  button.setAttribute("aria-label", label);
  button.innerHTML = icon;
  return button;
}

/** Hides the buttons. Back closes them too; a redraw of the map or another page drops them without a history step.
 * With `handOver` the history step is not given back: it is kept for the editor that opens right after, and the
 * function returns the layer's close function to hand it over with. */
function closePinActions({ fromRedraw = false, pageChanged = false, handOver = false } = {}) {
  if (!pinActions) return null;
  const { element, pin, close } = pinActions;
  pinActions = null;
  pin.classList.remove("is-picked");
  element.remove();
  document.removeEventListener("pointerdown", closeOnOutsideTap, true);
  if (handOver) return close;
  if (fromRedraw || pageChanged) dropLayer(close);
  else releaseLayer(close);
  return null;
}

function closeOnOutsideTap(event) {
  if (pinActions && !pinActions.element.contains(event.target) && !pinActions.pin.contains(event.target)) closePinActions();
}

/** Shows "edit" and "delete" over a saved pin (under it, when the header card is in the way). */
function showPinActions(plan, pin) {
  if (pinActions?.pin === pin) return closePinActions();
  closePinActions();
  const element = createElement("div", "pin-actions");
  element.style.left = pin.style.left;
  element.style.top = pin.style.top;
  const edit = actionButton("pin-action--edit", PENCIL_ICON, "عدّل");
  const remove = actionButton("pin-action--delete", BIN_ICON, "امسح");
  edit.addEventListener("click", () => {
    tapFeedback();
    // The editor opens at once and takes over the history step of the buttons (waiting for the history to move made it
    // appear late, and she pressed the memory again), so Back still closes the editor and nothing else
    showEditor(plan, closePinActions({ handOver: true }));
  });
  let confirming = false;
  remove.addEventListener("click", () => {
    tapFeedback();
    // The first tap turns the bin rose: a second tap deletes
    if (!confirming) {
      confirming = true;
      remove.classList.add("is-confirming");
      remove.setAttribute("aria-label", say("اضغطي تاني عشان تمسحيها", "اضغط تاني عشان تمسحها"));
      return;
    }
    closePinActions();
    if (!canEditHome()) return;
    keepPlan(plan);
    deletePlan(plan.id);
    renderMap();
  });
  element.append(edit, remove);
  pin.after(element);
  pin.classList.add("is-picked");
  const close = () => closePinActions({ fromRedraw: true });
  pinActions = { element, pin, close };
  pushLayer(close);
  document.addEventListener("pointerdown", closeOnOutsideTap, true);
  // Under the pin when the header card leaves no room above it
  const head = (strip.hidden ? document.querySelector(".map-head") : document.getElementById("home-months"))?.getBoundingClientRect();
  if (head && element.getBoundingClientRect().top < head.bottom + ACTIONS_ROOM_PX) element.classList.add("is-below");
}

/** A tap on a pin: the empty one opens the editor for a new memory, a saved one shows its two buttons. */
function openPin(plan, pin) {
  if (!canEditHome()) {
    closePinActions();
    sayLocked(pin, HOME_LOCKED_MESSAGE);
  } else if (plan) showPinActions(plan, pin);
  else {
    closePinActions();
    showEditor(null);
  }
}

/** Closes the editor and shows the map again with what changed. */
function backToMap() {
  closeSheet();
  renderMap();
}

/** The editor for a plan, new (null) or saved: what it is, the date it happened if it did, and what she can do with it. */
function buildEditor(plan) {
  const editor = createElement("div", "plan-editor");
  const field = createField({ placeholder: "عملنا إيه؟", maxLength: PLAN_TEXT_MAX_LENGTH, rows: 2, value: plan?.text ?? "" });
  // A new food memory can also go into Our Menu (menu.js shows it there): the switch shows only while the kind is "food"
  const menuRow = createElement("label", "add-toggle plan-menu-toggle");
  const menuSwitch = createElement("input", "add-switch");
  menuSwitch.type = "checkbox";
  menuSwitch.setAttribute("role", "switch");
  menuRow.append(createElement("span", "", "ضيفها في منيو الأكل كمان"), menuSwitch);
  const showMenuRow = (kind) => {
    menuRow.hidden = plan !== null && plan !== undefined ? true : kind !== "food";
  };
  const kindPicker = buildKindPicker(kindOf(plan).id, showMenuRow);
  showMenuRow(kindPicker.getValue());
  const kindLabel = createLabelled("نوعها", kindPicker.element);
  const date = buildDateField({ editor, value: plan?.date ?? "", max: localDateValue() });
  const dateLabel = createLabelled("حصلت امتى؟", date.field);

  /** Saves the memory with the day picked on the calendar, or with no day when it is still only a plan. */
  function saveWith(date) {
    // Locked while the editor or the buttons were already open
    if (!canEditHome()) return backToMap();
    if (!hasText(field)) return;
    savePlan({ id: plan?.id, text: field.value, date, kind: kindPicker.getValue() });
    // Into the menu as a dish they ate that day (or a wish when it is still only a plan); a dish with the same name is not added twice
    const name = field.value.trim().slice(0, 60);
    if (!menuRow.hidden && menuSwitch.checked && !loadDishes().some((dish) => dish.name === name)) {
      saveDish({ name, cat: "main", kind: "out", state: date ? "tried" : "wish", count: date ? 1 : 0, lastAt: date });
    }
    // The map turns to the month the memory went into, so it is seen there
    viewMonth = monthOfPlan(date);
    shownYear = Number(viewMonth.slice(0, 4));
    backToMap();
  }

  const save = createButton(`pill-button plan-save ${plan ? "is-edit" : "is-add"}`, "احفظ الذكرى");
  save.addEventListener("click", () => saveWith(date.getValue()));
  // A plan they have not done yet is saved with no day, whatever the calendar shows
  const later = createButton("pill-button pill-button--quiet", "لسه خطة");
  later.addEventListener("click", () => saveWith(""));

  // Deleting is on the pin itself (its two small buttons), so the editor only saves
  const actions = createElement("div", "sheet-actions plan-actions");
  actions.append(save, later);
  editor.append(createElement("h3", "sheet-title", plan ? say("عدّلي الذكرى", "عدّل الذكرى") : "ذكرى جديدة"), field, kindLabel, menuRow, dateLabel, date.step, actions);
  return editor;
}

/** Shows the editor in the sheet (`takeLayerOf`: the layer of the buttons it replaces, if it comes from them). */
function showEditor(plan, takeLayerOf) {
  openSheet({ content: buildEditor(plan), variant: SHEET_VARIANT, takeLayerOf });
}

renderMap();
