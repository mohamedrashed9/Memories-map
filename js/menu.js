// js/menu.js
// Our Menu: the page of dishes the two of them eat or wish to try. It is a sub-page of home (tabs.js opens it from the
// menu button on the map). The list is split in sections (main dishes, vegetables, proteins, sweets, favourites), a dish is added, changed, marked as eaten again or deleted
// from a small sheet (menu-editor.js), and "اختارلنا" picks one at random and can send it to the chat (menu-draw.js). The dishes are kept by menu-store.js
// and shared by menu-sync.js.

import { createElement, createButton, tapFeedback, readSaved, writeSaved } from "./ui.js?v=c0efbc8f";
import { localDateValue } from "./date-utils.js?v=c0efbc8f";
import { MENU_CATS, loadDishes, toggleFavourite, arrangeDishes } from "./menu-store.js?v=c0efbc8f";
import { setUpDragSort } from "./drag-sort.js?v=c0efbc8f";
import { DISH_ICONS } from "./chat-plate.js?v=c0efbc8f";
import { showDishSheet, showEditor, setUpEditor } from "./menu-editor.js?v=c0efbc8f";
import { setUpDraw } from "./menu-draw.js?v=c0efbc8f";

// The day (YYYY-MM-DD) they last decided what to eat: the rose dot on the menu button shows every day until they do
const DECIDED_KEY = "menu-decided";

// Drawn around the middle of its box (the shared #heart-shape sits off-centre), so it stays centred in the round buttons
const HEART_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.6 13.3A5 5 0 0 1 12 6.6a5 5 0 0 1 7.4 6.7L12 20.5Z" /></svg>';

const menuButton = document.getElementById("menu-button");
const list = document.getElementById("menu-list");
const emptyNote = document.getElementById("menu-empty");
const addButton = document.getElementById("menu-add");

// Under the picker: one section per category (main dishes, vegetables, proteins, sweets) and the favourites
const tasteButtons = [...document.querySelectorAll("#menu-taste [data-taste]")];
let taste = "main";
/** Whether a dish is in a section: one of the categories, or the favourites. */
const inTaste = (dish, section) => (section === "fav" ? dish.fav : dish.cat === section);
const inView = (dish) => inTaste(dish, taste);

const kindLabel = (dish) => MENU_CATS.find((cat) => cat.id === dish.cat)?.label ?? "";

/** "اتجربت مرة واحدة", "اتجربت مرتين", "اتجربت 3 مرات"… */
function countText(count) {
  if (count === 1) return "اتجربت مرة واحدة";
  if (count === 2) return "اتجربت مرتين";
  return `اتجربت ${count} ${count <= 10 ? "مرات" : "مرة"}`;
}

/** The place of a dish as a short line: a link shows only its site's name. */
function placeText(place) {
  if (!/^https?:\/\//i.test(place)) return place;
  try {
    return new URL(place).hostname.replace(/^www\./, "");
  } catch {
    return place;
  }
}

/** The grey line under a dish's name: its category, how many times it was eaten, and where. */
function metaText(dish) {
  return [kindLabel(dish), dish.state === "tried" ? countText(dish.count) : "", placeText(dish.place)].filter(Boolean).join(" · ");
}

// ---------- The list ----------

const GLIDE_MS = 520;

/** Where every row of the list is right now, by dish. */
const rowTops = () => new Map([...list.children].map((row) => [row.dataset.id, row.getBoundingClientRect().top]));

/** After a redraw, each row slides from where it was to where it is, above the others for the one that was tapped. A
 * tapped row whose new place is far above what is in sight only travels to just past the top edge, so it is seen going
 * up instead of vanishing in one jump; the list itself stays where it was. */
function glideRows(before, tapped) {
  const top = list.closest(".menu-results").getBoundingClientRect().top;
  [...list.children].forEach((row) => {
    const from = before.get(row.dataset.id);
    const box = row.getBoundingClientRect();
    const lifted = row.dataset.id === tapped;
    const end = lifted && from !== undefined ? Math.max(0, top - box.height - box.top) : 0;
    const start = from === undefined ? 0 : from - box.top;
    if (start === end) return;
    row.style.position = "relative";
    row.style.zIndex = lifted ? "2" : "";
    row.animate([{ transform: `translateY(${start}px)` }, { transform: `translateY(${end}px)` }], {
      duration: GLIDE_MS,
      easing: "cubic-bezier(0.45, 0, 0.2, 1)",
    });
  });
}

/** One dish of the list: its coloured icon and name, and a heart (favourite) or a "wish" badge on the other side. */
function buildRow(dish) {
  const row = createButton("menu-dish");
  row.dataset.dish = dish.cat;
  row.dataset.id = dish.id;
  const icon = createElement("span", "menu-dish-icon");
  icon.innerHTML = DISH_ICONS[dish.cat] ?? DISH_ICONS.main;
  const text = createElement("span", "menu-dish-text");
  text.append(createElement("span", "menu-dish-name", dish.name));
  row.append(icon, text);
  const tried = dish.state !== "wish";
  row.append(createElement("span", `menu-dish-wish${tried ? " is-tried" : ""}`, tried ? "جربناها" : "نفسنا نجربها"));
  // The heart sits on the far left of the row: a tap on it marks or unmarks the favourite without opening the dish
  const heart = createElement("span", `menu-dish-fav${dish.fav ? " is-on" : ""}`);
  heart.innerHTML = HEART_ICON;
  heart.setAttribute("role", "button");
  heart.setAttribute("tabindex", "0");
  heart.setAttribute("aria-label", dish.fav ? "شيلها من المفضلة" : "حطها في المفضلة");
  const flip = (event) => {
    event.stopPropagation();
    tapFeedback();
    const before = rowTops();
    toggleFavourite(dish.id);
    render();
    glideRows(before, dish.id);
  };
  heart.addEventListener("click", flip);
  heart.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      flip(event);
    }
  });
  row.append(heart);
  row.addEventListener("click", () => {
    tapFeedback();
    showDishSheet(dish);
  });
  return row;
}

let lastDrawn = "";
// Moving a dish by hand (set up below)
let sorting = null;

// The field that holds a dish's place in the section on screen, once they arrange it by hand
const placeField = () => (taste === "fav" ? "favPos" : "pos");

/** The order of a section: the one they gave it by hand (a dish not placed yet shows first, so it is seen); until then
 * the most loved first: favourites, then the ones eaten most often, then the newest. */
function bySection(a, b) {
  const field = placeField();
  const placedA = Number.isFinite(a[field]);
  const placedB = Number.isFinite(b[field]);
  if (placedA && placedB) return a[field] - b[field];
  if (placedA !== placedB) return placedA ? 1 : -1;
  return Number(b.fav) - Number(a.fav) || b.count - a.count || parseInt(b.id, 36) - parseInt(a.id, 36);
}

/** Draws the dishes of the picked section, or a short line when there are none. */
function render() {
  // Not under the finger: it is drawn again when the row is let go
  if (sorting?.isDragging()) return;
  const dishes = loadDishes();
  const shown = dishes.filter(inView).sort(bySection);
  // How many dishes each section holds, written on its option
  tasteButtons.forEach((button) => {
    let count = button.querySelector(".menu-taste-count");
    if (!count) {
      count = createElement("span", "menu-taste-count");
      button.append(count);
    }
    const section = button.dataset.taste;
    count.textContent = String(dishes.filter((dish) => inTaste(dish, section)).length);
  });
  // Left as it is when nothing changed (the shared copy echoes every save back), so rows keep sliding undisturbed
  const drawn = JSON.stringify(shown.map((dish) => [dish.id, dish.name, dish.cat, dish.state, dish.fav]));
  if (drawn !== lastDrawn) list.replaceChildren(...shown.map(buildRow));
  lastDrawn = drawn;
  emptyNote.hidden = shown.length > 0;
  emptyNote.textContent = dishes.length === 0 ? "لسه مفيش أكلات، ضيفوا أول واحدة 🤍" : taste === "fav" ? "لسه مفيش أكلات مفضلة، دوسوا على القلب جنب أي أكلة" : "مفيش أكلات في القسم ده لسه";
}

// The suggestion's bar leaves the dishes more room: it slides away while they are scrolled down, and comes back as soon
// as the list is scrolled up again
const results = list.closest(".menu-results");
const fold = document.getElementById("menu-picker-fold");
// A scroll shorter than this is a finger resting, not a direction
const TURN_PX = 8;
// Only a list with clearly more to show folds the bar: a short one would have nothing left to scroll, and would flicker
const MIN_OVERFLOW_PX = 120;
let turnedAt = 0;

const room = results.parentElement;
const SLIDE = { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
let slides = [];

/** How far down an element is moved right now, in the middle of a slide too. */
const movedBy = (element) => new DOMMatrix(getComputedStyle(element).transform).m42;

/**
 * Slides the bar away or back, and the list with it. The list's room changes at once (at the start when the bar leaves,
 * at the end when it returns) and the rest is transforms from wherever the two are now.
 */
function showPicker(show) {
  if (show !== fold.classList.contains("is-away")) return;
  const listTop = results.offsetTop + movedBy(results);
  const barFrom = { transform: `translateY(${movedBy(fold)}px)`, opacity: getComputedStyle(fold).opacity };
  slides.forEach((slide) => slide.cancel());
  fold.classList.toggle("is-away", !show);
  fold.inert = !show;
  // The page is not on screen: nothing to slide
  if (!results.offsetHeight) {
    room.classList.toggle("is-tall", !show);
    slides = [];
    return;
  }
  if (!show) room.classList.add("is-tall");
  const down = show && room.classList.contains("is-tall") ? room.querySelector(".menu-picker-fold").offsetHeight + 10 : 0;
  const barTo = { transform: getComputedStyle(fold).transform, opacity: getComputedStyle(fold).opacity };
  const list = results.animate([{ transform: `translateY(${listTop - results.offsetTop}px)` }, { transform: `translateY(${down}px)` }], { ...SLIDE, fill: "forwards" });
  slides = [list, fold.animate([barFrom, barTo], SLIDE)];
  list.onfinish = () => {
    room.classList.toggle("is-tall", !show);
    list.cancel();
  };
}

results.addEventListener(
  "scroll",
  () => {
    const top = results.scrollTop;
    const overflow = results.scrollHeight - results.clientHeight;
    const away = fold.classList.contains("is-away");
    if (top <= 2) showPicker(true);
    // At the very end the list itself moves when the bar folds: that is not the finger turning back
    else if (away && top >= overflow - 2) turnedAt = top;
    else if (top - turnedAt > TURN_PX) {
      if (!away && overflow > MIN_OVERFLOW_PX) showPicker(false);
    } else if (turnedAt - top > TURN_PX) showPicker(true);
    else return;
    turnedAt = top;
  },
  { passive: true },
);
document.addEventListener("page:show", () => showPicker(true));

sorting = setUpDragSort(list, {
  scroller: list.closest(".menu-results"),
  rowSelector: ".menu-dish",
  ignore: ".menu-dish-fav",
  onDrop: (rows, moved) => {
    if (moved) arrangeDishes(rows.map((row) => row.dataset.id), placeField());
    lastDrawn = "";
    render();
  },
});

tasteButtons.forEach((button) => {
  button.addEventListener("click", () => {
    showPicker(true);
    tapFeedback();
    taste = button.dataset.taste;
    tasteButtons.forEach((other) => other.setAttribute("aria-checked", String(other === button)));
    render();
  });
});

// ---------- The page ----------

/** The rose dot on the menu button shows each day until they agree on what to eat today. */
const syncDot = () => menuButton?.classList.toggle("has-new", readSaved(DECIDED_KEY, "") !== localDateValue());
/** They decided today (agreed on a pick in the chat, or marked a dish as eaten): the dot rests until tomorrow. */
const decidedToday = () => {
  writeSaved(DECIDED_KEY, localDateValue());
  syncDot();
};

document.addEventListener("page:show", (event) => {
  syncDot();
  if (event.detail === "menu") render();
});
// A phone left open overnight gets the dot back with the new day
document.addEventListener("visibilitychange", syncDot);
// What Firebase sent (menu-sync.js), or the phone's things wiped for another account (cloud-sync.js)
document.addEventListener("menu:restored", render);
document.addEventListener("cloud:restored", () => {
  syncDot();
  render();
});

addButton.addEventListener("click", () => {
  tapFeedback();
  showEditor(null);
});
setUpEditor({ taste: () => taste, render, decidedToday, metaText });
setUpDraw({ render, decidedToday });

syncDot();
render();
