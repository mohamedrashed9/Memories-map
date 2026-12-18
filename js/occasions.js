// js/occasions.js
// The counter of one day of Memories Map, in a popup opened by a tap on it in the timeline (story.js): a line with its
// name level with the X, a heart in a ring, six boxes counting the time since it (or, for a day still ahead, the time
// left) from the seconds on the right to the years on the left, for a birthday how long until the next one, a thin
// line and its date. It ticks every second while the popup is open, and on the day itself it turns from counting down
// to counting up. A change on the other phone shows at once; a day deleted closes the popup.

import { MS_PER_SECOND, MS_PER_MINUTE, MS_PER_HOUR, MS_PER_DAY, dateOf, longDate } from "./date-utils.js?v=c0efbc8f";
import { createElement } from "./ui.js?v=c0efbc8f";
import { openSheet, closeSheet, replaceSheetContent, sheet } from "./sheet.js?v=c0efbc8f";
import { momentById } from "./story.js?v=c0efbc8f";
import { buildHeartRing } from "./icons.js?v=c0efbc8f";

/** The time between two moments (`from` before `to`): whole calendar years, then months, then days and the clock. */
function between(from, to) {
  const step = (years, months) => {
    const moved = new Date(from);
    moved.setFullYear(from.getFullYear() + years, from.getMonth() + months);
    // A month without this day (the 31st into a 30-day month) rolls over: such a step counts as too far
    return moved.getDate() === from.getDate() ? moved : new Date(Infinity);
  };
  let years = 0;
  while (step(years + 1, 0) <= to) years += 1;
  let months = 0;
  while (months < 11 && step(years, months + 1) <= to) months += 1;
  const left = to.getTime() - step(years, months).getTime();
  return {
    years,
    months,
    days: Math.floor(left / MS_PER_DAY),
    hours: Math.floor((left % MS_PER_DAY) / MS_PER_HOUR),
    minutes: Math.floor((left % MS_PER_HOUR) / MS_PER_MINUTE),
    seconds: Math.floor((left % MS_PER_MINUTE) / MS_PER_SECOND),
  };
}

// The six boxes, right to left: [part, its word]
const CELLS = [
  ["seconds", "ثواني"],
  ["minutes", "دقايق"],
  ["hours", "ساعات"],
  ["days", "أيام"],
  ["months", "شهور"],
  ["years", "سنين"],
];

const isBirthday = (moment) => moment.id === "born-m" || moment.id === "born-s" || moment.title.includes("ميلاد");

/** How long until the next birthday, and how much of the year since the last one has passed. */
function nextBirthday(born, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const on = (year) => new Date(year, born.getMonth(), born.getDate());
  let next = on(today.getFullYear());
  if (next < today) next = on(today.getFullYear() + 1);
  const last = on(next.getFullYear() - 1);
  const days = Math.round((next - today) / MS_PER_DAY);
  return { days, passed: days === 0 ? 1 : (today - last) / (next - last) };
}

/** "كمان يوم", "كمان يومين", "كمان 7 أيام", "كمان 288 يوم". */
function daysAway(days) {
  if (days === 0) return "النهاردة 🤍";
  if (days === 1) return "كمان يوم";
  if (days === 2) return "كمان يومين";
  return `كمان ${days} ${days <= 10 ? "أيام" : "يوم"}`;
}

let currentId = null;
let timer = 0;

/** The popup's content for a day, ticking every second. */
function buildCounter(moment) {
  clearInterval(timer);
  const start = dateOf(moment.date, 0);
  const box = createElement("div", "moment-counter");
  const caption = createElement("p", "moment-caption");
  const cells = createElement("div", "moment-cells");
  const figures = Object.fromEntries(
    CELLS.map(([part, word]) => {
      const cell = createElement("span", `moment-cell${part === "seconds" ? " is-seconds" : ""}`);
      const figure = createElement("b");
      cell.append(figure, createElement("small", "", word));
      cells.append(cell);
      return [part, figure];
    }),
  );
  const date = createElement("p", "moment-date", longDate(start));
  box.append(caption, buildHeartRing(), cells);
  // A birthday already had also says how long until the next one
  if (isBirthday(moment) && start <= new Date()) {
    const next = createElement("div", "moment-next");
    const head = createElement("p", "moment-next-head");
    const away = createElement("b");
    head.append(createElement("span", "", "عيد الميلاد الجاي"), away);
    const track = createElement("span", "moment-next-track");
    const fill = createElement("i");
    track.append(fill);
    next.append(head, track);
    next.update = (now) => {
      const { days, passed } = nextBirthday(start, now);
      away.textContent = daysAway(days);
      fill.style.width = `${Math.round(passed * 100)}%`;
    };
    box.append(next);
    box.next = next;
  }
  box.append(createElement("span", "moment-line"), date);

  const render = () => {
    const now = new Date();
    const ahead = start > now;
    caption.textContent = `${ahead ? "فاضل على" : "عدّى على"} ${moment.title}`;
    box.next?.update(now);
    const parts = ahead ? between(now, start) : between(start, now);
    CELLS.forEach(([part]) => (figures[part].textContent = String(parts[part])));
  };
  render();
  timer = setInterval(render, MS_PER_SECOND);
  return box;
}

/** Stops the ticking once the popup is gone. */
function stopCounter() {
  clearInterval(timer);
  timer = 0;
  currentId = null;
}

document.addEventListener("moment:open", (event) => {
  const moment = momentById(event.detail);
  if (!moment) return;
  currentId = moment.id;
  openSheet({ content: buildCounter(moment), variant: "sheet--counter", onClose: stopCounter });
});

// The day changed on Memories Map (here or on the other phone), or the account changed its name: drawn again; deleted: closed
document.addEventListener("story:rendered", () => {
  if (!currentId || !sheet.open) return;
  const moment = momentById(currentId);
  if (moment) replaceSheetContent({ content: buildCounter(moment), variant: "sheet--counter" });
  else closeSheet();
});
