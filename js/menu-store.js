// js/menu-store.js
// Where the dishes of Our Menu are kept. They live in this phone's storage; every other file reads and writes dishes only
// through these functions, and menu-sync.js keeps them in step with Firebase (shared/menu).

import { readSaved, writeSaved } from "./ui.js?v=c0efbc8f";
import { localDateValue } from "./date-utils.js?v=c0efbc8f";

export const MENU_KEY = "menu";
export const DISH_NAME_MAX_LENGTH = 60;
export const DISH_PLACE_MAX_LENGTH = 80;

// Where the dish comes from: out (a restaurant), home, delivery or a sweet
const DISH_KINDS = [
  { id: "out", label: "برّه" },
  { id: "home", label: "بيتي" },
  { id: "delivery", label: "دليفري" },
  { id: "sweet", label: "حلويات" },
];
// What the dish is on the plate: the main dish (rice, pasta, bread and the like), a vegetable, a protein, or a sweet. The
// suggestion ("اختارلنا") puts together one main dish, one vegetable and one protein, and a sweet when they ask for it.
export const MENU_CATS = [
  { id: "main", label: "الطبق الرئيسي" },
  { id: "veg", label: "الخضار" },
  { id: "protein", label: "البروتين" },
  { id: "sweet", label: "الحلويات" },
];
// Whether they ate it already, or only wish to try it
export const DISH_STATES = [
  { id: "tried", label: "جربناها" },
  { id: "wish", label: "نفسنا نجربها" },
];
const DEFAULT_KIND = "home";
const DEFAULT_STATE = "tried";

// The dishes saved before the categories existed: sorted by name; any other dish without a category is a main dish (a sweet by its kind)
const OLD_CATS = {
  veg: ["ملوخية", "بامية باللحمة", "محشي", "ورق عنب", "كرنب محشي", "فاصوليا بالصلصة", "بسلة بالجزر"],
  protein: [
    "كبدة إسكندراني", "سجق", "شاورما فراخ", "شاورما لحمة", "كفتة مشوية", "كباب", "طاجن لحمة بالبصل", "فراخ مشوية", "سمك مشوي", "جمبري", "كوارع",
    "حمام محشي", "سمك مقلي", "بطاطس بالفراخ في الفرن", "صينية بطاطس باللحمة", "فراخ بالفريك", "فراخ مقرمشة", "شاورما دليفري", "ستيك",
  ],
};
const catOf = (dish) => {
  // طعمية and eggs are main dishes, and so are قرنبيط and مسقعة (they were saved as proteins and vegetables before)
  if (dish.cat === "protein" && /طعمي|فلافل|(^|\s)(ال)?بيض(\s|$)/.test(dish.name)) return "main";
  if (dish.cat === "veg" && /قرنبيط|مسقعة/.test(dish.name)) return "main";
  // Stuffed vegetables of every kind are a main dish (the owner's rule), saved as vegetables before
  if (dish.cat === "veg" && /محشي|ورق عنب/.test(dish.name)) return "main";
  if (MENU_CATS.some((entry) => entry.id === dish.cat)) return dish.cat;
  if (dish.kind === "sweet") return "sweet";
  return Object.keys(OLD_CATS).find((cat) => OLD_CATS[cat].includes(dish.name)) ?? "main";
};

/** Every saved dish, oldest first. A dish is { id, name, cat, kind, place, state, count, lastAt, eaten, fav, at }: `count` is how
 * many times they ate it, `lastAt` the day of the last time ("YYYY-MM-DD", or "" when never) and `eaten` every day they ate it
 * from the menu (Our Year counts them); `at` is when it was last saved, so the newest edit wins when two phones changed it. */
export function loadDishes() {
  const dishes = readSaved(MENU_KEY, []);
  return Array.isArray(dishes) ? dishes.filter((dish) => dish?.id && typeof dish.name === "string").map((dish) => ({ ...dish, cat: catOf(dish) })) : [];
}

/** Saves a new dish, or changes the one with the same id (fields left out keep their saved value), and returns the saved dish. */
export function saveDish({ id, name, cat, kind, place, state, count, lastAt, eaten, fav, style, pos, favPos }) {
  const dishes = loadDishes();
  const old = dishes.find((saved) => saved.id === id);
  const nextState = DISH_STATES.some((entry) => entry.id === state) ? state : (old?.state ?? DEFAULT_STATE);
  const nextCat = MENU_CATS.some((entry) => entry.id === cat) ? cat : (old?.cat ?? "main");
  let times = Math.max(0, Math.floor(Number(count ?? old?.count) || 0));
  // A dish they already ate was eaten at least once
  if (nextState === "tried" && times === 0) times = 1;
  const dish = {
    id: id ?? Date.now().toString(36),
    name: String(name ?? old?.name ?? "").trim().slice(0, DISH_NAME_MAX_LENGTH),
    cat: nextCat,
    kind: nextCat === "sweet" ? "sweet" : DISH_KINDS.some((entry) => entry.id === kind && entry.id !== "sweet") ? kind : old?.kind && old.kind !== "sweet" ? old.kind : DEFAULT_KIND,
    place: String(place ?? old?.place ?? "").trim().slice(0, DISH_PLACE_MAX_LENGTH),
    state: nextState,
    count: times,
    lastAt: lastAt ?? old?.lastAt ?? "",
    fav: (fav ?? old?.fav) === true,
    at: Date.now(),
  };
  // How it is eaten, when they said (see DISH_STYLES in menu-plate.js); otherwise its name says
  const howEaten = style ?? (old?.cat === nextCat ? old.style : undefined);
  if (howEaten) dish.style = howEaten;
  const days = eaten ?? old?.eaten;
  if (Array.isArray(days) && days.length) dish.eaten = days;
  // Its place where they arranged it by hand (see arrangeDishes); a dish moved to another category leaves it
  const placed = pos ?? (old && old.cat === nextCat ? old.pos : undefined);
  if (Number.isFinite(placed)) dish.pos = placed;
  const lovedAt = favPos ?? old?.favPos;
  if (dish.fav && Number.isFinite(lovedAt)) dish.favPos = lovedAt;
  const index = dishes.findIndex((saved) => saved.id === dish.id);
  if (index === -1) dishes.push(dish);
  else dishes[index] = dish;
  writeSaved(MENU_KEY, dishes);
  return dish;
}

/** Keeps the order they gave a section by hand: `field` is "pos" (inside its category) or "favPos" (the favourites). */
export function arrangeDishes(ids, field) {
  const now = Date.now();
  writeSaved(
    MENU_KEY,
    loadDishes().map((dish) => {
      const place = ids.indexOf(dish.id);
      return place === -1 || dish[field] === place ? dish : { ...dish, [field]: place, at: now };
    }),
  );
}

/** Removes a dish for good. */
export function deleteDish(id) {
  // menu-sync.js sends the deletion: Firebase had this dish and the phone no longer does
  writeSaved(
    MENU_KEY,
    loadDishes().filter((dish) => dish.id !== id),
  );
}

/** They ate it (again) today: one more time, written down with its day, and it is no longer only a wish. */
export function markTried(id) {
  const dish = loadDishes().find((saved) => saved.id === id);
  if (!dish) return null;
  const today = localDateValue();
  return saveDish({ ...dish, state: "tried", count: dish.count + 1, lastAt: today, eaten: [...(dish.eaten ?? []), today] });
}

/** Puts the dish among the favourites, or takes it out. */
export function toggleFavourite(id) {
  const dish = loadDishes().find((saved) => saved.id === id);
  return dish ? saveDish({ ...dish, fav: !dish.fav }) : null;
}

// ---------- The ready-made dishes ----------

// Egyptian dishes to start with, so they do not have to be typed in: each is { name, kind } and starts as a wish ("نفسنا نجربها"),
// without a place or a count, to be marked tried when they eat it. Their ids ("s" + the number, base 36) never change, so
// adding them twice (two phones) cannot make a dish twice.
const SEED_DISHES = [
  ["كشري", "out"], ["فول وطعمية", "out"], ["حواوشي", "out"], ["كبدة إسكندراني", "out"], ["سجق", "out"], ["شاورما فراخ", "out"],
  ["شاورما لحمة", "out"], ["كفتة مشوية", "out"], ["كباب", "out"], ["طاجن لحمة بالبصل", "out"], ["فراخ مشوية", "out"], ["سمك مشوي", "out"],
  ["جمبري", "out"], ["فطير مشلتت", "out"], ["ممبار", "out"], ["كوارع", "out"], ["حمام محشي", "out"], ["طعمية سخنة", "out"],
  ["محشي", "home"], ["ملوخية", "home"], ["بامية باللحمة", "home"], ["فتة", "home"], ["رز معمر", "home"], ["مسقعة", "home"],
  ["مكرونة بشاميل", "home"], ["ورق عنب", "home"], ["كرنب محشي", "home"], ["فاصوليا بالصلصة", "home"], ["بسلة بالجزر", "home"],
  ["بطاطس بالفراخ في الفرن", "home"], ["شوربة عدس", "home"], ["سمك مقلي", "home"], ["أرز بالخلطة", "home"], ["صينية بطاطس باللحمة", "home"],
  ["كشري بيتي", "home"], ["عدس بجبة", "home"], ["فراخ بالفريك", "home"],
  ["بيتزا مارجريتا", "delivery"], ["برجر", "delivery"], ["فراخ مقرمشة", "delivery"], ["مكرونة ألفريدو", "delivery"], ["سوشي", "delivery"],
  ["شاورما دليفري", "delivery"], ["كريب", "delivery"], ["ستيك", "delivery"],
  ["كنافة بالقشطة", "sweet"], ["بسبوسة", "sweet"], ["أم علي", "sweet"], ["قطايف", "sweet"], ["مهلبية", "sweet"], ["رز بلبن", "sweet"],
  ["لقمة القاضي", "sweet"], ["بقلاوة", "sweet"], ["آيس كريم", "sweet"], ["بسبوسة بالقشطة", "sweet"], ["عيش السرايا", "sweet"], ["زلابية", "sweet"],
  ["كيك الشوكولاتة", "sweet"], ["جيلاتي", "sweet"],
];

// More dishes, made to fill the categories: each is { name, cat }. Their ids ("n" + the number, base 36) never change either.
const NEW_SEED_DISHES = [
  ["رز أبيض", "main"], ["رز بالشعرية", "main"], ["رز بالبسلة", "main"], ["مكرونة بالصلصة", "main"], ["مكرونة بالجبنة", "main"],
  ["مكرونة بالخضار", "main"], ["بطاطس مهروسة", "main"], ["بطاطس محمرة", "main"],
  ["كوسة بالصلصة", "veg"], ["سبانخ", "veg"], ["بروكلي بالجبنة", "veg"], ["سلطة خضراء", "veg"], ["باذنجان مقلي", "veg"], ["قرنبيط", "main"],
  ["خضار سوتيه", "veg"], ["سلطة زبادي", "veg"], ["طماطم مشوية", "veg"],
  ["فراخ بانيه", "protein"], ["فراخ مسحبة", "protein"], ["سمك بلطي", "protein"], ["سمك فيليه", "protein"], ["لحمة مفرومة", "protein"],
  ["كفتة داوود باشا", "protein"], ["بيض بالبسطرمة", "main"], ["فراخ بالكريمة", "protein"], ["كبدة فراخ", "protein"],
];

/** Adds the ready-made dishes that are not in the menu yet (by their fixed id); the dishes they already have stay as they are. */
export function seedDishes() {
  const dishes = loadDishes();
  const known = new Set(dishes.map((dish) => dish.id));
  const now = Date.now();
  const add = (id, name, cat, kind) => {
    if (!known.has(id)) dishes.push({ id, name, cat, kind, place: "", state: "wish", count: 0, lastAt: "", fav: false, at: now });
  };
  SEED_DISHES.forEach(([name, kind], index) => add(`s${(index + 1).toString(36).padStart(2, "0")}`, name, catOf({ name, kind }), kind));
  NEW_SEED_DISHES.forEach(([name, cat], index) => add(`n${(index + 1).toString(36).padStart(2, "0")}`, name, cat, cat === "sweet" ? "sweet" : "home"));
  writeSaved(MENU_KEY, dishes);
}

// Lunches added later: the plain فطير and eggs, and the kinds of محشي in place of the one "محشي". Ids ("t" + the
// number) never change
const LUNCH_SEED_DISHES = [
  ["فطير عادي", "main"], ["أومليت", "main"], ["محشي بتنجان", "veg"], ["محشي كوسة", "veg"], ["محشي مشكل", "veg"],
];

/** Adds that third set once, takes out the plain "محشي" the kinds replace, and names كرنب like the other kinds. A dish of
 * the first two sets they deleted stays deleted, and one they renamed keeps its name. */
export function seedLunchDishes() {
  const dishes = loadDishes().filter((dish) => !(dish.id === "s19" && dish.name === "محشي"));
  const names = new Set(dishes.map((dish) => dish.name));
  const now = Date.now();
  LUNCH_SEED_DISHES.forEach(([name, cat], index) => {
    const id = `t${(index + 1).toString(36).padStart(2, "0")}`;
    if (!names.has(name)) dishes.push({ id, name, cat, kind: "home", place: "", state: "wish", count: 0, lastAt: "", fav: false, at: now });
  });
  writeSaved(
    MENU_KEY,
    dishes.map((dish) => (dish.id === "s27" && dish.name === "كرنب محشي" ? { ...dish, name: "محشي كرنب", at: now } : dish)),
  );
}

/** One kind of محشي to a name, once: the dish of two kinds becomes محشي كوسة, and محشي فلفل (id "v02") stands beside it. */
export function seedSingleMahshi() {
  const now = Date.now();
  let had = false;
  const dishes = loadDishes().map((dish) => {
    if (dish.name !== "محشي كوسة وفلفل") return dish;
    had = true;
    return { ...dish, name: "محشي كوسة", at: now };
  });
  if (!had && !dishes.some((dish) => dish.id === "t04")) return;
  if (!dishes.some((dish) => dish.name === "محشي فلفل")) {
    dishes.push({ id: "v02", name: "محشي فلفل", cat: "veg", kind: "home", place: "", state: "wish", count: 0, lastAt: "", fav: false, at: now });
  }
  writeSaved(MENU_KEY, dishes);
}

/** Adds rice with vermicelli beside the plain rice, once, for a menu that does not have it (id "v01"). */
export function seedVermicelliRice() {
  const dishes = loadDishes();
  if (dishes.some((dish) => dish.cat === "main" && /(رز|أرز).*شعري/.test(dish.name))) return;
  dishes.push({ id: "v01", name: "رز بالشعرية", cat: "main", kind: "home", place: "", state: "wish", count: 0, lastAt: "", fav: false, at: Date.now() });
  writeSaved(MENU_KEY, dishes);
}

// Pastas added later; ids ("p" + the number) never change. The white sauce one takes a chicken beside it (بانيه goes
// well with it); the others carry their own meat, chicken or tuna and are a meal on their own (menu-plate.js)
const PASTA_SEED_DISHES = ["مكرونة بالوايت صوص", "مكرونة نجرسكو", "مكرونة بالتونة", "اسباجتي بولونيز", "مكرونة بالسجق", "مكرونة ألفريدو بالفراخ"];

/** Adds the pastas once; one they already have by name, or deleted after it was added, is left as it is. */
export function seedPastas() {
  const dishes = loadDishes();
  const names = new Set(dishes.map((dish) => dish.name));
  const now = Date.now();
  PASTA_SEED_DISHES.forEach((name, index) => {
    if (!names.has(name)) dishes.push({ id: `p${(index + 1).toString(36).padStart(2, "0")}`, name, cat: "main", kind: "home", place: "", state: "wish", count: 0, lastAt: "", fav: false, at: now });
  });
  writeSaved(MENU_KEY, dishes);
}
