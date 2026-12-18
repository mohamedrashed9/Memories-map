// js/year.js
// "Our Year": a strip of the whole year and its twelve months (the pill slides, segmented-slide.js). The whole year
// shows its banner (days with a memory, photos, outings), four cards (the most eaten dish, the most visited outing,
// the photos, who is winning the game) and a bar per month of how much they did, the busiest month marked. A month
// shows its own line, dish, outing, both game totals and its photos. The numbers come from year-stats.js.

import { countOf, createButton, createElement, tapFeedback } from "./ui.js?v=c0efbc8f";
import { lineIcon } from "./icons.js?v=c0efbc8f";
import { ARABIC_MONTHS } from "./date-utils.js?v=c0efbc8f";
import { DISH_ICONS } from "./chat-plate.js?v=c0efbc8f";
import { gameTotals, monthlyActivity, photosIn, spanCounts, topDish, topOuting } from "./year-stats.js?v=c0efbc8f";

const NAMES = { adam: "آدم", nour: "نور" };
const PIN_ICON = lineIcon('<path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.4" />');
const TROPHY_ICON = lineIcon('<path d="M8 4h8v5a4 4 0 0 1-8 0Z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" />');
const PHOTO_ICON = lineIcon('<rect x="4" y="5" width="16" height="14" rx="3" /><circle cx="9.5" cy="10" r="1.6" /><path d="m5 17 4.5-4 3.5 3 2.5-2 3.5 3" />');
// How many of a month's photos show on its page
const MONTH_PHOTOS = 8;

const body = document.getElementById("year-body");
// The month picked in the strip, or null for the whole year
let pickedMonth = null;

/** "6 مرات", "مرتين", "مرة واحدة". */
const timesCount = (count) => countOf(count, { one: "مرة واحدة", two: "مرتين", few: "مرات", many: "مرة" });
/** "3 صور", "صورتين". */
const photosCount = (count) => countOf(count, { one: "صورة واحدة", two: "صورتين", few: "صور", many: "صورة" });

/** The strip: the whole year, then its twelve months. */
function buildStrip() {
  const strip = createElement("div", "year-months");
  strip.setAttribute("role", "radiogroup");
  strip.setAttribute("aria-label", "الشهر");
  const track = createElement("div", "year-months-track");
  [null, ...ARABIC_MONTHS.keys()].forEach((month) => {
    const option = createButton("year-month", month === null ? "كل السنة" : ARABIC_MONTHS[month]);
    option.setAttribute("role", "radio");
    option.setAttribute("aria-checked", String(month === pickedMonth));
    option.addEventListener("click", () => {
      if (month === pickedMonth) return;
      tapFeedback();
      pickedMonth = month;
      strip.querySelectorAll(".year-month").forEach((other) => other.setAttribute("aria-checked", String(other === option)));
      option.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
      renderContent();
    });
    track.append(option);
  });
  strip.append(track);
  return strip;
}

/** One card: its icon in a ring, what it counts, the answer and a quiet note. Cards with `open` open that page. */
function buildCard({ tone, icon, label, value, note, open }) {
  const card = open ? createButton(`year-card year-card--${tone}`) : createElement("div", `year-card year-card--${tone}`);
  if (open) card.dataset.open = open;
  const ring = createElement("span", "year-card-icon");
  ring.innerHTML = icon;
  card.append(ring, createElement("span", "year-card-label", label), createElement("span", "year-card-value", value), createElement("span", "year-card-note", note));
  return card;
}

/** The dish and outing cards of a span. */
function buildFoodAndOuting(span, foodNote) {
  const dish = topDish(span);
  const outing = topOuting(span);
  return [
    buildCard({ tone: "food", icon: DISH_ICONS[dish?.cat] ?? DISH_ICONS.main, label: "أكتر أكلة", value: dish?.name ?? "لسه", note: dish ? foodNote(dish.count) : "مفيش أكلات متسجلة" }),
    buildCard({ tone: "outing", icon: PIN_ICON, label: "أكتر خروجة", value: outing?.name ?? "لسه", note: outing ? timesCount(outing.count) : "مفيش خروجات متسجلة" }),
  ];
}

/** The year's banner: a double gold frame, a heart between two lines, the year, and its three numbers. */
function buildBanner(year) {
  const counts = spanCounts({ year });
  const banner = createElement("section", "year-banner");
  const divider = createElement("span", "year-banner-heart");
  divider.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" /></svg>';
  const stats = createElement("div", "year-stats");
  [
    [counts.days, "يوم"],
    [counts.photos, "صورة"],
    [counts.outings, "خروجة"],
  ].forEach(([number, label]) => {
    const stat = createElement("div", "year-stat");
    stat.append(createElement("span", "year-stat-number", String(number)), createElement("span", "year-stat-label", label));
    stats.append(stat);
  });
  banner.append(divider, createElement("p", "year-banner-label", "السنة كلها"), createElement("p", "year-banner-year", String(year)), stats);
  return banner;
}

/** The year's game card: who is ahead on the year's points. */
function buildGameCard(year) {
  const totals = gameTotals({ year });
  const leader = totals.adam === totals.nour ? null : totals.adam > totals.nour ? "adam" : "nour";
  const other = leader === "adam" ? "nour" : "adam";
  let value = "متعادلين";
  let note = `${totals.adam.toLocaleString("en-US")} نقطة لكل واحد`;
  if (leader) {
    value = NAMES[leader];
    note = `${totals[leader].toLocaleString("en-US")} نقطة مقابل ${totals[other].toLocaleString("en-US")}`;
  } else if (!totals.adam) {
    value = "لسه";
    note = "محدش لعب السنة دي";
  }
  return buildCard({ tone: "game", icon: TROPHY_ICON, label: "كسبان اللعب", value, note, open: "games" });
}

/** One bar per month of how much they did; the busiest month stands out and is named. */
function buildChart(year) {
  const activity = monthlyActivity(year);
  const most = Math.max(...activity);
  const best = most ? activity.indexOf(most) : -1;
  const chart = createElement("section", "year-chart");
  const head = createElement("div", "year-chart-head");
  head.append(createElement("h3", "year-chart-title", "نشاطنا في كل شهر"), createElement("span", "year-chart-best", best < 0 ? "لسه مفيش نشاط" : `أنشط شهر: ${ARABIC_MONTHS[best]}`));
  const bars = createElement("div", "year-bars");
  activity.forEach((count, month) => {
    const bar = createElement("div", `year-bar${month === best ? " is-best" : ""}`);
    const fill = createElement("span", "year-bar-fill");
    fill.style.height = `${most ? Math.max(4, (count / most) * 100) : 4}%`;
    fill.title = `${ARABIC_MONTHS[month]}: ${count}`;
    bar.append(fill, createElement("span", "year-bar-month", String(month + 1)));
    bars.append(bar);
  });
  chart.append(head, bars);
  return chart;
}

/** The whole year. */
function renderYear(year) {
  const photos = photosIn({ year }).length;
  const cards = createElement("div", "year-cards");
  cards.append(
    ...buildFoodAndOuting({ year }, (count) => `اتأكل ${timesCount(count)}`),
    buildCard({ tone: "photos", icon: PHOTO_ICON, label: "الصور", value: photos ? photosCount(photos) : "لسه", note: "من أول السنة", open: "memories" }),
    buildGameCard(year),
  );
  return [buildBanner(year), cards, buildChart(year)];
}

/** One month: its line, dish and outing, both game totals, and its photos. */
function renderMonth(year, month) {
  const span = { year, month };
  const counts = spanCounts(span);
  const head = createElement("section", "year-month-head");
  const line = [
    countOf(counts.days, { one: "يوم واحد", two: "يومين", few: "أيام", many: "يوم" }),
    photosCount(counts.photos),
    countOf(counts.outings, { one: "خروجة واحدة", two: "خروجتين", few: "خروجات", many: "خروجة" }),
  ];
  head.append(createElement("h3", "year-month-title", `${ARABIC_MONTHS[month]} ${year}`), createElement("p", "year-month-line", line.join(" · ")));
  const cards = createElement("div", "year-cards");
  cards.append(...buildFoodAndOuting(span, timesCount));

  const totals = gameTotals(span);
  const game = createElement("section", "year-game");
  game.append(createElement("h3", "year-box-title", "اللعب"), createElement("p", "year-box-note", "مجموع نقط كل ألعاب الشهر"));
  ["adam", "nour"].forEach((role) => {
    const row = createElement("div", "year-game-row");
    row.append(createElement("span", "year-game-name", NAMES[role]), createElement("span", "year-game-points", `${totals[role].toLocaleString("en-US")} نقطة`));
    game.append(row);
  });

  const photos = photosIn(span);
  const album = createElement("section", "year-photos");
  const albumHead = createElement("div", "year-photos-head");
  albumHead.append(createElement("h3", "year-box-title", `صور ${ARABIC_MONTHS[month]}`), createElement("span", "year-photos-count", photos.length ? photosCount(photos.length) : "مفيش صور"));
  const grid = createElement("div", "year-photos-grid");
  photos.slice(-MONTH_PHOTOS).forEach((photo) => {
    const image = createElement("img", "year-photo");
    image.src = photo.src;
    image.alt = "";
    image.loading = "lazy";
    grid.append(image);
  });
  const all = createButton("pill-button pill-button--quiet year-photos-all", `كل صور ${ARABIC_MONTHS[month]}`);
  all.dataset.open = "memories";
  album.append(albumHead, ...(photos.length ? [grid] : []), all);
  return [head, cards, game, album];
}

/** Draws what is under the strip for the picked month (or the whole year). */
function renderContent() {
  const year = new Date().getFullYear();
  const content = body.querySelector(".year-content");
  content.replaceChildren(...(pickedMonth === null ? renderYear(year) : renderMonth(year, pickedMonth)));
  content.scrollTop = 0;
}

body.append(buildStrip(), createElement("div", "year-content"));
renderContent();

document.addEventListener("year:data", renderContent);
document.addEventListener("cloud:restored", renderContent);
document.addEventListener("cloud:account", renderContent);
document.addEventListener("menu:restored", renderContent);
document.addEventListener("game:scores", renderContent);
document.addEventListener("page:show", (event) => event.detail === "year" && renderContent());
