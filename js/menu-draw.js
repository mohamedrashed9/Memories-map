// js/menu-draw.js
// «اختارلنا»: the sweet switch, the plate that is drawn box by box, swapping one dish with a tap, and sending the pick
// to the chat. What goes with what is in menu-plate.js. What it needs from the page (menu.js) is handed over by setUpDraw.

import { createElement, tapFeedback, readSaved, writeSaved, createIconButton } from "./ui.js?v=c0efbc8f";
import { openSheet, closeSheet, buildSheetMessage } from "./sheet.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { sendAppMessage, sendRefused } from "./chat-send.js?v=c0efbc8f";
import { MS_PER_DAY, dateOf, localDateValue } from "./date-utils.js?v=c0efbc8f";
import { MENU_CATS, loadDishes, markTried } from "./menu-store.js?v=c0efbc8f";
import { plateMessage, BOOK_ICON } from "./chat-plate.js?v=c0efbc8f";
import { buildPlate, swapDish, EXTRAS } from "./menu-plate.js?v=c0efbc8f";

const DICE_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" /></svg>';
const SEND_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 3 10.5l7 3 3 7L21 3ZM10 13.5 21 3" /></svg>';
// A dish never eaten is as likely as one not eaten for this many days or more
const LONG_AGO_DAYS = 30;
const WISH_WEIGHT = 4;
const pickButton = document.getElementById("menu-pick");
// { render, decidedToday }: what the page does once a pick is sent
let page;
export const setUpDraw = (hooks) => (page = hooks);

const SWEET_KEY = "menu-with-sweet";
// The plate on the table: kept (by dish ids) until "اختار تاني", so closing the popup or the app does not lose it
const PLATE_KEY = "menu-plate-3";
const sweetSwitch = document.getElementById("menu-sweet");
// Whether the suggestion also has a sweet: kept on the phone
let withSweet = readSaved(SWEET_KEY, false) === true;
const syncSweet = () => sweetSwitch.setAttribute("aria-checked", String(withSweet));
sweetSwitch.addEventListener("click", () => {
  tapFeedback();
  withSweet = !withSweet;
  writeSaved(SWEET_KEY, withSweet);
  syncSweet();
});
syncSweet();

/** How much a dish wants to be picked: more for one not eaten for a long while (or never), and for a wish they have not tried. */
function pickWeight(dish) {
  if (dish.state === "wish") return WISH_WEIGHT;
  if (!dish.lastAt) return LONG_AGO_DAYS / 10 + 1;
  const days = Math.max(0, Math.floor((Date.now() - dateOf(dish.lastAt).getTime()) / MS_PER_DAY));
  return 1 + Math.min(days, LONG_AGO_DAYS) / 10;
}

/** A dish of the pool at random, never one of the plate before (unless there is nothing else). */
function pickFrom(pool, before) {
  const fresh = pool.filter((dish) => !before.includes(dish.id));
  const choices = fresh.length > 0 ? fresh : pool;
  const total = choices.reduce((sum, dish) => sum + pickWeight(dish), 0);
  let left = Math.random() * total;
  return choices.find((dish) => (left -= pickWeight(dish)) < 0) ?? choices.at(-1) ?? null;
}

// What is kept of each box of the plate: the dish's id and its place on it
const savePlate = (plate) => writeSaved(PLATE_KEY, plate.map(({ id, role, shape }) => ({ id, role, shape })));

const savedPlate = () => {
  const plate = readSaved(PLATE_KEY, []);
  return Array.isArray(plate) ? plate : [];
};

/** A new plate (see menu-plate.js for what goes with what), kept as the one on the table. */
function pickPlate() {
  const before = savedPlate().map((item) => item.id);
  const plate = buildPlate(loadDishes(), { withSweet, today: localDateValue(), pick: (pool) => pickFrom(pool, before) });
  savePlate(plate);
  return plate;
}

/** The plate kept from before, with the sweet added or taken off as the switch says now; empty when there is none or
 * one of its dishes was deleted. */
function keptPlate() {
  const dishes = loadDishes();
  const saved = savedPlate();
  const kept = saved.map((item) => {
    const dish = EXTRAS[item.id] ?? dishes.find((other) => other.id === item.id);
    return dish && { ...dish, role: item.role, shape: item.shape };
  });
  if (saved.length === 0 || kept.some((dish) => !dish)) return [];
  const plate = kept.filter((dish) => withSweet || dish.role !== "sweet");
  if (withSweet && !plate.some((dish) => dish.role === "sweet")) {
    const sweet = pickFrom(dishes.filter((dish) => dish.cat === "sweet"), []);
    if (sweet) plate.push({ ...sweet, role: "sweet", shape: plate[0]?.shape });
  }
  savePlate(plate);
  return plate;
}

// The draw: how often a box changes its name, when the first one stops, and how long after it each next one does
const SPIN_STEP_MS = 85;
const SPIN_FIRST_MS = 800;
const SPIN_GAP_MS = 400;

/** The boxes of the draw: one for each part a plate can have, whatever came out, so how many dishes there are shows only
 * at the end. Returns [{ cat, dish }], with no dish for a box that will leave. */
function drawSlots(dishes) {
  const cats = ["main", "veg", "protein", ...(dishes.some((dish) => dish.cat === "sweet") ? ["sweet"] : [])];
  const left = [...dishes];
  const slots = cats.map((cat) => {
    const at = left.findIndex((dish) => dish.cat === cat);
    return { cat, dish: at === -1 ? null : left.splice(at, 1)[0] };
  });
  // A second dish of one kind (fries beside طعمية) takes a free box
  left.forEach((dish) => {
    const [free] = slots.splice(slots.findIndex((slot) => !slot.dish), 1);
    slots.splice(slots.findLastIndex((slot) => slot.cat === dish.cat) + 1, 0, Object.assign(free, { dish, cat: dish.cat }));
  });
  return slots;
}

// The smallest a long name is written on the plate
const MIN_NAME_PX = 8;

/** Makes the letters smaller until the name's longest word fits inside its box. */
function fitName(name) {
  name.style.fontSize = "";
  if (!name.clientWidth) return;
  for (let size = parseFloat(getComputedStyle(name).fontSize) - 0.5; name.scrollWidth > name.clientWidth && size >= MIN_NAME_PX; size -= 0.5) {
    name.style.fontSize = `${size}px`;
  }
}

/** Writes a dish's name in its box, sized to stay inside it. */
function setName(name, text) {
  name.textContent = text;
  fitName(name);
}

// A box changes its width as the empty ones close up (and is measured the first time the popup shows it)
const boxWatch = new ResizeObserver((entries) => entries.forEach((entry) => fitName(entry.target.firstElementChild)));

/** One box of the plate. */
function plateLine(cat, name) {
  const line = createElement("li", "menu-plate-line");
  line.dataset.dish = cat;
  line.append(createElement("b", "menu-plate-name", name));
  boxWatch.observe(line);
  return line;
}

/** A box with nothing in it closes up, and the others spread into its room. */
async function dropLine(line) {
  await line.animate(
    [
      { flexGrow: 1, opacity: 1 },
      { flexGrow: 0, opacity: 0, paddingInline: "0px", marginInlineEnd: "-6px" },
    ],
    { duration: 260, easing: "ease-in-out", fill: "forwards" },
  ).finished;
  line.remove();
}

/** Sets a box running through the names of its section; the function it returns stops it on the name given, with a bump. */
function rollLine(line, cat, dishes) {
  const name = line.firstElementChild;
  const names = dishes.filter((dish) => dish.cat === cat).map((dish) => dish.name);
  const roll = () => setName(name, names[Math.floor(Math.random() * names.length)] ?? "…");
  line.classList.remove("is-landed");
  line.classList.add("is-spinning");
  roll();
  const timer = setInterval(roll, SPIN_STEP_MS);
  return (final) => {
    clearInterval(timer);
    if (final === undefined) return;
    setName(name, final);
    line.classList.replace("is-spinning", "is-landed");
  };
}

/** The draw: every box runs through the names of its section; the dishes stop one after another, then the boxes left
 * empty close up, and `done` runs. */
function spin(plate, slots, done) {
  const all = loadDishes();
  const lines = [...plate.children];
  plate.classList.add("is-spinning");
  const stops = lines.map((line, index) => rollLine(line, slots[index].cat, all));
  const filled = slots.map((slot, index) => (slot.dish ? index : -1)).filter((index) => index >= 0);
  filled.forEach((index, turn) =>
    setTimeout(() => {
      stops[index](slots[index].dish.name);
    }, SPIN_FIRST_MS + SPIN_GAP_MS * turn),
  );
  setTimeout(async () => {
    const empty = lines.filter((line, index) => !slots[index].dish);
    stops.forEach((stop) => stop());
    await Promise.all(empty.map(dropLine));
    plate.classList.remove("is-spinning");
    done();
  }, SPIN_FIRST_MS + SPIN_GAP_MS * filled.length);
}

/** One box drawn again, the same way as the whole plate, then `done` runs. */
function spinOne(plate, line, slot, done) {
  plate.classList.add("is-spinning");
  const stop = rollLine(line, slot.cat, loadDishes());
  setTimeout(() => {
    stop(slot.dish.name);
    plate.classList.remove("is-spinning");
    done();
  }, SPIN_FIRST_MS);
}

/** A tap on a box changes that dish alone for another that goes with the rest; a box with no other just shakes. */
function setUpSwaps(plate, slots, picked) {
  [...plate.children].forEach((line, at) => {
    const dish = slots[at].dish;
    if (!dish) return;
    line.dataset.role = dish.role;
    line.setAttribute("role", "button");
    line.setAttribute("tabindex", "0");
    const swap = () => {
      if (plate.classList.contains("is-spinning")) return;
      tapFeedback();
      const before = picked.map((item) => item.id);
      const next = swapDish(loadDishes(), picked, picked.indexOf(dish), { today: localDateValue(), pick: (pool) => pickFrom(pool, before) });
      if (!next) {
        line.animate([{ translate: "0" }, { translate: "-4px" }, { translate: "4px" }, { translate: "0" }], { duration: 260 });
        return;
      }
      savePlate(next);
      showPick(next, { changed: dish.role });
    };
    line.addEventListener("click", swap);
    line.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        swap();
      }
    });
  });
}

/** The pick: "النهاردة هناكل…" and the plate, the dishes side by side; they can send it to the chat (which counts as eaten today) or pick again. */
function showPick(picked, { draw = false, changed = null } = {}) {
  // Always the same order, drawn or kept: main dish, vegetable, protein, sweet
  const dishes = [...picked].sort((a, b) => MENU_CATS.findIndex((cat) => cat.id === a.cat) - MENU_CATS.findIndex((cat) => cat.id === b.cat));
  const result = createElement("div", "menu-pick-result");
  const plate = createElement("ul", "menu-plate");
  const slots = draw ? drawSlots(dishes) : dishes.map((dish) => ({ cat: dish.cat, dish }));
  plate.append(...slots.map((slot) => plateLine(slot.cat, slot.dish?.name ?? "")));
  result.append(createElement("p", "menu-pick-lead", "النهاردة هناكل"), plate, createElement("p", "menu-pick-hint", say("دوسي على أي أكلة عشان تغيّريها", "دوس على أي أكلة عشان تغيّرها")));
  const agree = createIconButton("pill-button", SEND_ICON, "ابعتها في الشات");
  agree.addEventListener("click", () => {
    if (!sendAppMessage(plateMessage(dishes.map((dish) => dish.name)))) return sendRefused("🍽️");
    dishes.forEach((dish) => markTried(dish.id));
    page.decidedToday();
    closeSheet();
    page.render();
  });
  const again = createIconButton("pill-button pill-button--quiet", DICE_ICON, "اختار تاني");
  again.addEventListener("click", () => {
    tapFeedback();
    const next = pickPlate();
    if (next.length > 0) showPick(next, { draw: true });
  });
  // Across the top: the recipes of what came out (recipes-view.js), opened through data-open
  const recipes = createIconButton("pill-button menu-recipes-button", BOOK_ICON, "وصفات أكل قرعة النهاردة");
  recipes.dataset.open = "recipes";
  recipes.addEventListener("click", () => document.dispatchEvent(new CustomEvent("recipes:show", { detail: dishes.map((dish) => dish.name) })));
  const actions = createElement("div", "sheet-actions");
  actions.append(agree, again);
  const box = createElement("div", "menu-pick");
  box.append(result, recipes, actions);
  setUpSwaps(plate, slots, picked);
  openSheet({ content: box });
  const line = changed && plate.querySelector(`[data-role="${changed}"]`);
  if (!draw && !line) return;
  // Nothing to send or draw again until the boxes stop
  agree.disabled = again.disabled = recipes.disabled = true;
  const done = () => (agree.disabled = again.disabled = recipes.disabled = false);
  if (draw) spin(plate, slots, done);
  else spinOne(plate, line, slots[[...plate.children].indexOf(line)], done);
}

pickButton.addEventListener("click", () => {
  tapFeedback();
  const kept = keptPlate();
  const plate = kept.length > 0 ? kept : pickPlate();
  // A new plate is drawn in front of them; the one already on the table just shows
  if (plate.length > 0) return showPick(plate, { draw: kept.length === 0 });
  openSheet({
    content: buildSheetMessage({
      icon: "🍽️",
      title: "لسه مفيش أكلات",
      text: "ضيفوا أول أكلة الأول وبعدين نختار",
    }),
  });
});
