// js/date-picker.js
// A date in an editor: a short field with the picked day, and behind it a month calendar that opens in place of the
// editor (so the popup stays small). The whole month shows at once, so picking a day needs no scrolling. Tapping the month and
// year swaps the days for the years in the same place, a list that scrolls up and down.

import { createElement, createButton, tapFeedback, createSvgElement } from "./ui.js?v=c0efbc8f";
import { openStep } from "./sheet.js?v=c0efbc8f";
import { ARABIC_MONTHS, localDateValue, longDate, dateOf } from "./date-utils.js?v=c0efbc8f";
import { CALENDAR_ICON } from "./icons.js?v=c0efbc8f";

// The week starts on Sunday, as Egyptian wall calendars do; one English letter per day
const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];
// Six rows of seven days, the most any month can need, so the calendar never changes height
const MONTH_GRID_CELLS = 42;
// The years listed go back at least this far
const FIRST_YEAR = 1950;
// In a right-to-left page the earlier month sits on the right, so its arrow points right
const CHEVRON_PREVIOUS_PATH = "M9.5 6l6 6-6 6";
const CHEVRON_NEXT_PATH = "M14.5 6l-6 6 6 6";

/** A saved YYYY-MM-DD turned back into a local date at midnight. */
function fromValue(value) {
  return new Date(`${value}T00:00:00`);
}

/** A round arrow button that moves the calendar back or forward. */
function buildNavButton({ path, label, onClick }) {
  const button = createButton("date-nav");
  button.setAttribute("aria-label", label);
  const svg = createSvgElement("svg", { class: "date-nav-icon", viewBox: "0 0 24 24", "aria-hidden": "true" });
  svg.append(createSvgElement("path", { d: path }));
  button.append(svg);
  button.addEventListener("click", onClick);
  return button;
}

/**
 * Builds the calendar card. Days after `max` (YYYY-MM-DD) cannot be picked. Tapping the chosen day again clears it.
 * Returns the element to place and `getValue`, which gives YYYY-MM-DD or "" when no day is chosen.
 */
function buildDatePicker({ value = "", max }) {
  const maxDate = fromValue(max);
  const maxMonthStart = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
  let selected = value;
  let shownMonth = fromValue(value || max);
  shownMonth.setDate(1);
  let view = "days";

  const root = createElement("div", "date-picker");

  /** The header: arrows that step by a month and the month-year button that opens the years (which scroll, with no arrows). */
  function buildHeader() {
    const previous = buildNavButton({ path: CHEVRON_PREVIOUS_PATH, label: "اللي قبله", onClick: () => step(-1) });
    const next = buildNavButton({ path: CHEVRON_NEXT_PATH, label: "اللي بعده", onClick: () => step(1) });
    next.disabled = shownMonth >= maxMonthStart;
    previous.style.visibility = next.style.visibility = view === "days" ? "" : "hidden";

    const title = createButton("date-title", `${ARABIC_MONTHS[shownMonth.getMonth()]} ${shownMonth.getFullYear()}`);
    title.setAttribute("aria-expanded", String(view === "years"));
    title.addEventListener("click", toggleYears);
    const header = createElement("div", "date-header");
    header.append(previous, title, next);
    return header;
  }

  /** The month's days under the weekday letters, padded to six rows. */
  function buildDaysGrid() {
    const grid = createElement("div", "date-grid");
    WEEKDAY_LABELS.forEach((label) => grid.append(createElement("span", "date-weekday", label)));
    // The cells around the month show the neighbouring months' days, faded, so no row looks empty
    const other = (day) => createElement("span", "date-other", String(day));
    const daysBefore = new Date(shownMonth.getFullYear(), shownMonth.getMonth(), 0).getDate();
    for (let blank = shownMonth.getDay(); blank > 0; blank -= 1) grid.append(other(daysBefore - blank + 1));
    const daysInMonth = new Date(shownMonth.getFullYear(), shownMonth.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(shownMonth.getFullYear(), shownMonth.getMonth(), day);
      const cellValue = localDateValue(date);
      const cell = createButton("date-day", String(day));
      cell.disabled = date > maxDate;
      cell.classList.toggle("is-selected", cellValue === selected);
      cell.classList.toggle("is-today", cellValue === max);
      cell.setAttribute("aria-pressed", String(cellValue === selected));
      cell.addEventListener("click", () => choose(cellValue === selected ? "" : cellValue));
      grid.append(cell);
    }
    for (let filled = shownMonth.getDay() + daysInMonth, day = 1; filled < MONTH_GRID_CELLS; filled += 1, day += 1) {
      grid.append(other(day));
    }
    return grid;
  }

  /** Every year up to the last one that can be picked, three in a row; picking one goes back to the same month of it. */
  function buildYearsGrid() {
    const grid = createElement("div", "date-pick-grid");
    for (let year = Math.min(FIRST_YEAR, shownMonth.getFullYear()); year <= maxDate.getFullYear(); year += 1) {
      const cell = createButton("date-pick", String(year));
      cell.classList.toggle("is-current", year === shownMonth.getFullYear());
      cell.addEventListener("click", () => {
        tapFeedback();
        const month = year === maxDate.getFullYear() ? Math.min(shownMonth.getMonth(), maxDate.getMonth()) : shownMonth.getMonth();
        shownMonth = new Date(year, month, 1);
        view = "days";
        render();
      });
      grid.append(cell);
    }
    return grid;
  }

  function render() {
    const body = createElement("div", "date-body");
    const grid = view === "days" ? buildDaysGrid() : buildYearsGrid();
    body.append(grid);
    root.replaceChildren(buildHeader(), body);
    // The years open with the shown one in the middle
    const current = view === "years" && grid.querySelector(".is-current");
    if (current) grid.scrollTop = current.offsetTop - (grid.clientHeight - current.offsetHeight) / 2;
  }

  function step(amount) {
    tapFeedback();
    shownMonth = new Date(shownMonth.getFullYear(), shownMonth.getMonth() + amount, 1);
    render();
  }

  function toggleYears() {
    tapFeedback();
    view = view === "days" ? "years" : "days";
    render();
  }

  function choose(newValue) {
    tapFeedback();
    selected = newValue;
    render();
  }

  render();
  return { element: root, getValue: () => selected };
}


const SWAP_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Changes what the editor shows as a movement that is easy to see: what is there slides away and fades, the popup
 * glides to its new height, and what comes in slides into its place one piece after the other. `opening` (the calendar)
 * comes up from below; closing sends the calendar back down and lets the editor come down from above.
 */
async function swapSmoothly(editor, opening, change) {
  // The calendar step moves as its two pieces, the calendar and then its button
  const shown = () =>
    [...editor.children]
      .flatMap((child) => (child.classList.contains("date-step") ? [...child.children] : [child]))
      .filter((child) => child.getClientRects().length > 0);
  const from = editor.offsetHeight;
  const away = opening ? "translateY(-28px) scale(0.95)" : "translateY(56px) scale(0.92)";
  const leaving = shown().map((child) =>
    child.animate({ opacity: [1, 0], transform: ["none", away] }, { duration: 150, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }),
  );
  // A tab in the background draws no frames: the change must not wait for one
  await Promise.race([Promise.all(leaving.map((animation) => animation.finished)), new Promise((done) => setTimeout(done, 220))]);
  change();
  leaving.forEach((animation) => animation.cancel());
  editor.style.overflow = "hidden";
  editor.animate({ height: [`${from}px`, `${editor.offsetHeight}px`] }, { duration: 300, easing: SWAP_EASE });
  const start = opening ? "translateY(72px) scale(0.92)" : "translateY(-32px) scale(0.95)";
  const arriving = shown().map((child, index) =>
    child.animate({ opacity: [0, 1], transform: [start, "none"] }, { duration: 300, delay: index * 25, easing: SWAP_EASE, fill: "backwards" }),
  );
  await Promise.race([Promise.all(arriving.map((animation) => animation.finished)), new Promise((done) => setTimeout(done, 500))]);
  editor.style.overflow = "";
}

/**
 * The date of an editor: `field` is the short box showing the picked day, `step` the calendar with its button, which
 * takes the editor's place while it is open. Both go into `editor`. `getValue` gives YYYY-MM-DD or "" for no day.
 */
export function buildDateField({ editor, value = "", max, className = "" }) {
  const picker = buildDatePicker({ value, max });
  const field = createButton(`note-field date-field ${className}`.trim());
  const text = createElement("span");
  field.append(text);
  field.insertAdjacentHTML("beforeend", CALENDAR_ICON);
  const sync = () => {
    text.textContent = picker.getValue() ? longDate(dateOf(picker.getValue())) : "اختار التاريخ";
  };
  sync();
  const done = createButton("pill-button is-green date-done", "اختار");
  const step = createElement("div", "date-step");
  step.append(picker.element, done);
  step.hidden = true;
  let switching = false;
  let leaveStep = null;
  const show = async (open) => {
    if (switching) return;
    switching = true;
    tapFeedback();
    // While it is open, Back, the X and a tap outside return to the editor instead of closing the popup
    if (open) leaveStep = openStep(() => show(false));
    else leaveStep?.();
    await swapSmoothly(editor, open, () => {
      sync();
      step.hidden = !open;
      editor.classList.toggle("is-picking-date", open);
    });
    switching = false;
  };
  field.addEventListener("click", () => show(true));
  done.addEventListener("click", () => show(false));
  return { field, step, getValue: picker.getValue };
}
