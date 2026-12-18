// js/menu-plate.js
// What "اختارلنا" puts on the table: always a lunch. Pure functions only (no page, no storage), so they are easy to test.
// A plate has one of four shapes: a cooked stew (طبيخ) with plain rice and a protein; a tray, a grill, fish or a starch
// with its salad; a meal of its own (كشري, بشاميل, and طعمية, فول, eggs or فطير with what goes beside them); or stuffed
// vegetables with a protein. What kind of dish each one is comes from `style` (picked when the dish is added), and is
// read from its name for the dishes that have none.

// The shapes and how often each comes (they add up to 100)
const SHAPE_WEIGHTS = { stew: 50, tray: 20, alone: 20, stuffed: 10 };

// How a dish is eaten, by category: what the editor offers (a sweet has none)
export const DISH_STYLES = {
  main: [
    { id: "with", label: "مع أكل تاني" },
    { id: "alone", label: "أكلة لوحدها" },
    { id: "stuffed", label: "محشي" },
  ],
  veg: [
    { id: "stew", label: "طبيخ" },
    { id: "side", label: "جنب خفيف" },
    { id: "stuffed", label: "محشي" },
    { id: "alone", label: "لوحدها" },
  ],
  protein: [
    { id: "plain", label: "عادي" },
    { id: "tray", label: "صينية أو مشوي" },
    { id: "alone", label: "لوحدها" },
  ],
};

// What stands beside a breakfast-like meal. They are not dishes of the menu, only parts of a plate
export const EXTRAS = Object.fromEntries(
  [
    ["x-fool", "فول", "protein"],
    ["x-taameya", "طعمية", "protein"],
    ["x-egg", "بيض", "protein"],
    ["x-fries", "بطاطس محمرة", "main"],
    ["x-cheese", "جبنة", "protein"],
    ["x-salad", "سلطة", "veg"],
    ["x-tahina", "سلطة طحينة", "veg"],
    ["x-honey", "جبنة وعسل", "protein"],
  ].map(([id, name, cat]) => [id, { id, name, cat, extra: true }]),
);

// Eaten on its own (eggs, مسقعة and ممبار are dishes of their own here, not sides)
const WHOLE_MEAL = /نجرسكو|بالتونة|بولونيز|مكرونة بالسجق|مكرونه بالسجق|كشري|عدس|فول|طعمي|فلافل|حواوشي|فطير|فتة|بيتزا|برجر|برغر|كريب|سوشي|بشاميل|ألفريدو|الفريدو|لازانيا|ساندوتش|سندوتش|مكرونة بالجبنة|مكرونه بالجبنه|مكرونة بالخضار|مسقعة|مسقعه|ممبار|شكشوكة|أومليت|اومليت|(^|\s)(ال)?بيض(\s|$)/;
const SANDWICH = /شاورما|سجق|كبدة إسكندراني|كبده اسكندراني|هوت ?دوج|كفتة سندوتش|مقرمش|بروست/;
const OWN_GRAIN = /بالفريك|حمام محشي/;
const STUFFED = /محشي|ورق عنب|كرنب/;
// Mains that already are the vegetable: no salad or vegetable beside them
const NO_VEG = /قرنبيط|قرنابيط|بالبسلة|بالبسله|رز بالخضار/;
const FLAVOURED_RICE = /معمر|خلطة|خلطه|بسمتي|كبسة|مندي|صيادية/;
const OVEN_TRAY = /في الفرن|صينية/;
const FISH = /سمك|جمبري|سبيط|كابوريا|فيليه|بلطي/;
const GRILL_OR_SAUCE = /كباب|كفتة مشوي|ستيك|طاجن|داوود باشا|داود باشا|كوارع|بانيه|بالكريمة|كبدة فراخ/;
const TRAY_PROTEIN = /في الفرن|صينية|مشوي|سمك|جمبري|سبيط|كابوريا|فيليه|بلطي|كباب|طاجن|ستيك|كوارع|بالفريك|حمام/;
const MINCED = /مفرومة|مفرومه/;
const PASTA = /مكرونة|مكرونه|باستا|اسباجتي|إسباجتي/;
const POTATO = /بطاطس/;
const RICE = /(^|\s)(ال)?(رز|أرز)(\s|$)/;
const LIGHT_VEG = /سلطة|سلطه|مشوية|مشويه|مقلي|سوتيه|طحينة|زبادي|مخلل|بروكلي/;
const SALAD = /سلطة|سلطه|طحينة/;
const DRY_PROTEIN = /فراخ|دجاج|ستيك|كفتة مشوي|بانيه|مفرومة|مفرومه/;
const HAS_MEAT = /باللحمة|باللحمه|بالفراخ|باللحم/;
const CHICKEN = /فراخ|دجاج|بانيه|حمام|وراك|صدور|رومي|(^|\s)(ال)?بط(\s|$)/;
const MEAT = /لحم|كباب|كفتة|كفته|كبدة|كبده|سجق|ستيك|كوارع|مفرومة|مفرومه|ممبار|برجر|برغر|داوود|داود|حواوشي/;

// Meat or chicken that brings its own bread, rice or potatoes: never beside stuffed vegetables
const OWN_STARCH = /حواوشي|برجر|برغر|فتة|بطاطس|مكرونة|مكرونه|كشري|بيتزا|كريب|فطير/;

// The same dish does not come back before this many days (plain rice and salads always may)
const REPEAT_DAYS = 4;
// Fish and stuffed vegetables: once a week at most
const WEEK_DAYS = 7;

/** How a dish is eaten, read from its name; null for a sweet. */
export function guessStyle({ name = "", cat }) {
  if (cat === "sweet") return null;
  if (cat === "veg") {
    if (STUFFED.test(name)) return "stuffed";
    if (WHOLE_MEAL.test(name)) return "alone";
    return LIGHT_VEG.test(name) ? "side" : "stew";
  }
  if (cat === "protein") {
    if (SANDWICH.test(name) || (!OWN_GRAIN.test(name) && WHOLE_MEAL.test(name))) return "alone";
    return TRAY_PROTEIN.test(name) ? "tray" : "plain";
  }
  // Stuffed vegetables are a main dish of the plate (the owner's rule); they still take meat or chicken beside them
  if (STUFFED.test(name)) return "stuffed";
  return WHOLE_MEAL.test(name) ? "alone" : "with";
}

/** The style picked for a dish, or the one its name says. */
export const styleOf = (dish) => (DISH_STYLES[dish.cat]?.some((style) => style.id === dish.style) ? dish.style : guessStyle(dish));

const isPlainRice = (dish) => dish.cat === "main" && styleOf(dish) === "with" && RICE.test(dish.name) && !FLAVOURED_RICE.test(dish.name) && !NO_VEG.test(dish.name);
const isSaladDish = (dish) => dish.cat === "veg" && styleOf(dish) === "side" && SALAD.test(dish.name);
const proteinKind = (dish) => (CHICKEN.test(dish.name) ? "chicken" : FISH.test(dish.name) ? "fish" : MEAT.test(dish.name) ? "meat" : null);

/** Whether this protein sits well beside what is already on the plate. */
export function proteinFits(protein, main, veg) {
  const name = protein.name;
  if (OWN_GRAIN.test(name)) return false;
  if (veg && HAS_MEAT.test(veg.name)) return false;
  // Stuffed vegetables take meat or chicken of any kind, cooked any way (liver and sausage too), and nothing else
  if (veg && styleOf(veg) === "stuffed") return ["chicken", "meat"].includes(proteinKind(protein)) && !OWN_STARCH.test(name);
  if (styleOf(protein) === "alone") return false;
  const stew = Boolean(veg) && styleOf(veg) === "stew";
  const onRice = !main || RICE.test(main.name);
  if (FISH.test(name) || OVEN_TRAY.test(name)) return onRice && !stew && (!main || !NO_VEG.test(main.name));
  if (main && (PASTA.test(main.name) || POTATO.test(main.name))) return DRY_PROTEIN.test(name);
  if (MINCED.test(name)) return false;
  if (GRILL_OR_SAUCE.test(name)) return !stew;
  return true;
}

// ---------- Not the same thing again and again ----------

const daysSince = (day, today) => (day ? Math.round((Date.parse(today) - Date.parse(day)) / 86400000) : Infinity);

/** The rules against repeating, the last one the first to be let go of when nothing is left. */
function rotationRules(dishes, today) {
  const eatenWithin = (days) => dishes.filter((dish) => daysSince(dish.lastAt, today) < days);
  // The kinds of protein eaten today or yesterday, and whether fish or stuffed vegetables were eaten this week
  const kinds = new Set(eatenWithin(2).map(proteinKind).filter(Boolean));
  const week = eatenWithin(WEEK_DAYS);
  const hadFish = week.some((dish) => FISH.test(dish.name));
  const hadStuffed = week.some((dish) => styleOf(dish) === "stuffed");
  return [
    (dish) => isPlainRice(dish) || isSaladDish(dish) || daysSince(dish.lastAt, today) >= REPEAT_DAYS,
    (dish) => !(hadFish && FISH.test(dish.name)) && !(hadStuffed && styleOf(dish) === "stuffed"),
    (dish) => !kinds.has(proteinKind(dish)),
  ];
}

/** The pool without what the first `level` rules refuse. */
const allowed = (pool, rules, level) => pool.filter((dish) => dish.extra || rules.slice(0, level).every((rule) => rule(dish)));

/** The pool under as many rules as leave something in it. */
function relaxed(pool, rules) {
  for (let level = rules.length; level > 0; level -= 1) {
    const left = allowed(pool, rules, level);
    if (left.length > 0) return left;
  }
  return pool;
}

// ---------- The plate ----------

// The sides of the breakfast-like meals: one box, or two
function companions(lead) {
  const name = lead.name;
  if (/فطير/.test(name)) return [["x-honey"]];
  if (/فول/.test(name)) return [/طعمي/.test(name) ? ["x-egg", "x-fries"] : ["x-taameya", "x-egg"], ["x-salad"]];
  if (/طعمي|فلافل/.test(name)) return [["x-fool", "x-fries"], ["x-tahina"]];
  if (/بيض|أومليت|اومليت|شكشوكة/.test(name)) return [["x-fries", "x-cheese"], ["x-salad"]];
  return [];
}

/** The dishes a shape can start from. */
function leads(dishes, shape) {
  const rice = dishes.some(isPlainRice);
  return dishes.filter((dish) => {
    const style = styleOf(dish);
    if (shape === "stew") return rice && dish.cat === "veg" && style === "stew";
    if (shape === "stuffed") return dish.cat !== "protein" && style === "stuffed";
    if (shape === "alone") return style === "alone";
    // A tray or grill, or a starch that is not plain rice (pasta, معمر…)
    return (dish.cat === "protein" && style === "tray") || (dish.cat === "main" && style === "with" && !isPlainRice(dish));
  });
}

/** The boxes that follow the lead, in order: [role, the dishes that can fill it given what is chosen]. */
function followers(dishes, shape, lead) {
  const proteins = dishes.filter((dish) => dish.cat === "protein");
  const protein = (main, veg) => () => proteins.filter((dish) => proteinFits(dish, main(), veg));
  if (shape === "alone") return companions(lead).map((ids, index) => [`with${index + 1}`, () => ids.map((id) => EXTRAS[id])]);
  if (shape === "stuffed") return [["protein", protein(() => null, lead)]];
  let rice = null;
  const plainRice = () => dishes.filter(isPlainRice);
  if (shape === "stew") return [["rice", plainRice, (dish) => (rice = dish)], ["protein", protein(() => rice, lead)]];
  const salad = () => {
    const own = dishes.filter(isSaladDish);
    return own.length > 0 ? own : [EXTRAS["x-salad"]];
  };
  // A starch leads: its protein, and a salad unless it already is the vegetable
  if (lead.cat === "main") return [["protein", protein(() => lead, null)], ...(NO_VEG.test(lead.name) ? [] : [["salad", salad]])];
  // A protein leads: rice beside it (unless it brings its own grain), and a salad
  return [...(OWN_GRAIN.test(lead.name) ? [] : [["rice", plainRice]]), ["salad", salad]];
}

const boxed = (dish, role, shape) => ({ ...dish, role, shape });

/** Fills the boxes after the lead, keeping from `keep` whatever still goes with it. */
function complete(dishes, shape, lead, { pick, rules, keep = [] }) {
  const plate = [boxed(lead, "lead", shape)];
  for (const [role, pool, chosen] of followers(dishes, shape, lead)) {
    const options = pool();
    const old = keep.find((item) => item.role === role && options.some((dish) => dish.id === item.id));
    const dish = old ?? pick(relaxed(options, rules));
    if (!dish) continue;
    chosen?.(dish);
    plate.push(boxed(dish, role, shape));
  }
  return plate;
}

/** A shape by its weight among those that have a dish to start from, under as many rules as leave one. */
function pickShape(dishes, rules, chance) {
  for (let level = rules.length; level >= 0; level -= 1) {
    const open = Object.keys(SHAPE_WEIGHTS)
      .map((shape) => [shape, allowed(leads(dishes, shape), rules, level)])
      .filter(([, pool]) => pool.length > 0);
    if (open.length === 0) continue;
    let left = chance() * open.reduce((sum, [shape]) => sum + SHAPE_WEIGHTS[shape], 0);
    return open.find(([shape]) => (left -= SHAPE_WEIGHTS[shape]) < 0) ?? open.at(-1);
  }
  return null;
}

// Delivery is never drawn: whoever wants it goes straight to it
const cooked = (dishes) => dishes.filter((dish) => dish.kind !== "delivery");

/**
 * A plate from the menu. `pick(pool)` chooses one dish of a pool (or null when the pool is empty); `today` is
 * "YYYY-MM-DD", read against each dish's `lastAt`. Returns the dishes, each with its `role` and the plate's `shape`;
 * then a sweet when asked for.
 */
export function buildPlate(dishes, { withSweet = false, pick, chance = Math.random, today = new Date().toISOString().slice(0, 10) } = {}) {
  const menu = cooked(dishes);
  const rules = rotationRules(dishes, today);
  const shaped = pickShape(menu.filter((dish) => dish.cat !== "sweet"), rules, chance);
  const lead = shaped && pick(shaped[1]);
  const plate = lead ? complete(menu, shaped[0], lead, { pick, rules }) : [];
  if (withSweet) {
    const sweet = pick(relaxed(menu.filter((dish) => dish.cat === "sweet"), rules));
    if (sweet) plate.push(boxed(sweet, "sweet", shaped?.[0]));
  }
  return plate;
}

/**
 * The plate with only the dish at `index` changed for another that goes with the rest; null when there is no other.
 * Changing the lead keeps whatever still goes with the new one.
 */
export function swapDish(dishes, plate, index, { pick, today = new Date().toISOString().slice(0, 10) } = {}) {
  const menu = cooked(dishes);
  const rules = rotationRules(dishes, today);
  const { role, shape, id } = plate[index];
  const taken = new Set(plate.map((item) => item.id));
  const others = (pool) => pool.filter((dish) => !taken.has(dish.id));
  const replace = (dish) => plate.map((item, at) => (at === index ? boxed(dish, role, shape) : item));
  if (role === "sweet") {
    const sweet = pick(relaxed(others(menu.filter((dish) => dish.cat === "sweet")), rules));
    return sweet ? replace(sweet) : null;
  }
  const lead = plate.find((item) => item.role === "lead");
  if (!lead) return null;
  if (role === "lead") {
    const next = pick(relaxed(leads(menu, shape).filter((dish) => dish.id !== id), rules));
    if (!next) return null;
    return [...complete(menu, shape, next, { pick, rules, keep: plate }), ...plate.filter((item) => item.role === "sweet")];
  }
  for (const [part, pool, chosen] of followers(menu, shape, lead)) {
    if (part === role) {
      const next = pick(relaxed(others(pool()), rules));
      return next ? replace(next) : null;
    }
    const kept = plate.find((item) => item.role === part);
    if (kept) chosen?.(kept);
  }
  return null;
}
