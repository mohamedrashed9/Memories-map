// js/year-stats.js
// The numbers of "Our Year", worked out from what the app already keeps: the memories on the map (plan-store.js), the
// photos added to the album (album-store.js), the dishes they ate (menu-store.js) and the game's weeks (game-score.js).
// A span is a year ({ year }) or one month of it ({ year, month }, month 0–11).

import { loadPlans } from "./plan-store.js?v=c0efbc8f";
import { loadDishes } from "./menu-store.js?v=c0efbc8f";
import { scoreWeeks } from "./game-score.js?v=c0efbc8f";
import { onAddedPhotos } from "./album-store.js?v=c0efbc8f";

let photos = [];
onAddedPhotos((list) => {
  photos = list;
  document.dispatchEvent(new Event("year:data"));
});

/** Whether a "YYYY-MM-DD" day falls in the span. */
function dayIn(day, { year, month }) {
  if (!day || Number(day.slice(0, 4)) !== year) return false;
  return month === undefined || Number(day.slice(5, 7)) - 1 === month;
}

/** Whether a moment (ms) falls in the span. */
const momentIn = (at, span) => {
  const date = new Date(at);
  return date.getFullYear() === span.year && (span.month === undefined || date.getMonth() === span.month);
};

/** A memory's name the same however it was typed (spaces, alef forms, taa marbuta), so repeats are counted together. */
const sameName = (text) => text.trim().replace(/\s+/g, " ").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه");

/** The memories of the span that happened. */
const memoriesIn = (span) => loadPlans().filter((plan) => dayIn(plan.date, span));

/** Plans saved before kinds existed count as an outing (as on the map). */
const isOuting = (plan) => !plan.kind || plan.kind === "outing";

/** The photos added in the span, oldest first. */
export const photosIn = (span) => photos.filter((photo) => momentIn(photo.at, span));

/** The span's three numbers: days with a memory, photos added, outings. */
export function spanCounts(span) {
  const memories = memoriesIn(span);
  return { days: new Set(memories.map((plan) => plan.date)).size, photos: photosIn(span).length, outings: memories.filter(isOuting).length };
}

/** The days a dish was eaten: the ones written down, or for a dish from before they were, only its last day (the one sure). */
const eatenDays = (dish) => (Array.isArray(dish.eaten) ? dish.eaten : dish.count > 0 && dish.lastAt ? [dish.lastAt] : []);

/** The dish eaten most times in the span, counting only its days in the span: { name, cat, count }, or null. */
export function topDish(span) {
  const counted = loadDishes()
    .map((dish) => ({ ...dish, count: eatenDays(dish).filter((day) => dayIn(day, span)).length }))
    .filter((dish) => dish.count > 0);
  return counted.sort((a, b) => b.count - a.count || String(b.lastAt).localeCompare(String(a.lastAt)))[0] ?? null;
}

/** The outing gone to most in the span: { name, count }, or null. */
export function topOuting(span) {
  const groups = new Map();
  memoriesIn(span)
    .filter(isOuting)
    .forEach((plan) => {
      const key = sameName(plan.text);
      const group = groups.get(key) ?? { name: plan.text.trim(), count: 0 };
      group.count += 1;
      groups.set(key, group);
    });
  return [...groups.values()].sort((a, b) => b.count - a.count)[0] ?? null;
}

/** Both game totals of the weeks that start in the span: { adam, nour }. */
export function gameTotals(span) {
  const totals = { adam: 0, nour: 0 };
  scoreWeeks()
    .filter((week) => dayIn(week.week, span))
    .forEach((week) => {
      totals.adam += week.adam;
      totals.nour += week.nour;
    });
  return totals;
}

/** How much they did in each month of a year (days with a memory plus photos added): twelve numbers. */
export function monthlyActivity(year) {
  return Array.from({ length: 12 }, (_, month) => {
    const counts = spanCounts({ year, month });
    return counts.days + counts.photos;
  });
}
