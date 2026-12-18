// tests/menu-plate.test.js
// What "اختارلنا" puts together: a lunch of one of four shapes, breakfast foods as a full meal, nothing repeated too soon.
const test = require("node:test");
const assert = require("node:assert");

const dish = (name, cat, more) => ({ id: name, name, cat, ...more });
const TODAY = "2026-12-13";
const menu = [
  ...["رز أبيض", "رز معمر", "رز بالبسلة", "مكرونة بالصلصة", "كشري", "فول وطعمية", "طعمية سخنة", "بيض بالبسطرمة", "فطير عادي", "مسقعة"].map((name) => dish(name, "main")),
  ...["ملوخية", "بسلة بالجزر", "سلطة خضراء", "محشي كرنب", "ورق عنب", "محشي بتنجان"].map((name) => dish(name, "veg")),
  ...["كباب", "فراخ مشوية", "فراخ بانيه", "سمك مقلي", "فراخ بالفريك", "لحمة مفرومة", "لحمة محمرة"].map((name) => dish(name, "protein")),
  dish("برجر", "main", { kind: "delivery" }),
  dish("بسبوسة", "sweet"),
  dish("أم علي", "sweet"),
];

const load = () => import("../js/menu-plate.js");
const random = (pool) => pool[Math.floor(Math.random() * pool.length)] ?? null;
const names = (plate) => plate.map((item) => item.name);
/** Many plates, each checked. */
const many = async (dishes, check, options = {}) => {
  const { buildPlate } = await load();
  for (let round = 0; round < 3000; round += 1) {
    const plate = buildPlate(dishes, { pick: random, today: TODAY, ...options });
    check(plate, names(plate).join(" + "));
  }
};

test("breakfast foods never come alone, and no plate is more than three dishes", async () => {
  await many(menu, (plate, line) => {
    assert.ok(plate.length >= 1 && plate.length <= 3, line);
    const lead = plate[0].name;
    if (lead === "فطير عادي") assert.deepStrictEqual(names(plate), ["فطير عادي", "جبنة وعسل"]);
    if (/طعمي|فول|بيض/.test(lead)) assert.strictEqual(plate.length, 3, line);
    if (lead === "فول وطعمية") assert.ok(!names(plate).includes("طعمية"), line);
    if (lead === "كشري" || lead === "مسقعة") assert.strictEqual(plate.length, 1, line);
    assert.ok(!names(plate).includes("برجر"), line);
  });
});

test("stews take plain rice, stuffed vegetables a protein without rice or fish", async () => {
  await many(menu, (plate, line) => {
    const all = names(plate);
    if (all.includes("ملوخية")) assert.ok(all.includes("رز أبيض") && !all.includes("سمك مقلي"), line);
    if (/محشي|ورق عنب/.test(plate[0].name)) assert.ok(plate.length === 2 && !all.includes("رز أبيض") && !all.includes("سمك مقلي"), line);
    if (all.includes("فراخ بالفريك")) assert.ok(!all.includes("رز أبيض"), line);
    if (all.includes("رز بالبسلة")) assert.ok(!plate.some((item) => item.cat === "veg"), line);
  });
});

test("the shapes come in their shares", async () => {
  const count = { stew: 0, tray: 0, alone: 0, stuffed: 0 };
  await many(menu, (plate) => (count[plate[0].shape] += 1));
  assert.ok(count.stew > 1300 && count.tray > 450 && count.alone > 450 && count.stuffed > 180 && count.stuffed < 450, JSON.stringify(count));
});

test("nothing comes back too soon: the dish for 4 days, the protein kind the next day, fish and محشي for a week", async () => {
  const eaten = { "كشري": "2026-12-11", "فراخ مشوية": "2026-12-12", "سمك مقلي": "2026-12-08", "ورق عنب": "2026-12-08", "رز أبيض": "2026-12-12" };
  const history = menu.map((item) => ({ ...item, lastAt: eaten[item.name] ?? "" }));
  await many(history, (plate, line) => {
    const all = names(plate);
    assert.ok(!all.includes("كشري") && !all.includes("سمك مقلي"), line);
    assert.ok(!all.some((name) => /فراخ/.test(name)), line);
    assert.ok(!all.some((name) => /محشي|ورق عنب/.test(name)), line);
  });
});

test("when the rules leave nothing, they give way instead of an empty plate", async () => {
  const { buildPlate } = await load();
  const only = [dish("كشري", "main", { lastAt: TODAY })];
  assert.deepStrictEqual(names(buildPlate(only, { pick: random, today: TODAY })), ["كشري"]);
});

test("a picked style wins over the name", async () => {
  const { styleOf, guessStyle } = await load();
  assert.strictEqual(guessStyle(dish("محشي كوسة", "veg")), "stuffed");
  assert.strictEqual(styleOf(dish("طبق جديد", "veg")), "stew");
  assert.strictEqual(styleOf(dish("طبق جديد", "veg", { style: "side" })), "side");
});

test("changing one dish keeps the others and stays a good plate", async () => {
  const { buildPlate, swapDish } = await load();
  for (let round = 0; round < 3000; round += 1) {
    const plate = buildPlate(menu, { pick: random, today: TODAY, withSweet: true });
    const index = Math.floor(Math.random() * plate.length);
    const next = swapDish(menu, plate, index, { pick: random, today: TODAY });
    if (!next) continue;
    const line = `${names(plate)} → ${names(next)}`;
    assert.notStrictEqual(next.find((item) => item.role === plate[index].role)?.name, plate[index].name, `[${plate[index].role}] ${line}`);
    if (plate[index].role !== "lead") plate.forEach((item, at) => at !== index && assert.strictEqual(next[at].name, item.name, line));
    if (names(next).includes("ملوخية")) assert.ok(names(next).includes("رز أبيض"), line);
    assert.strictEqual(new Set(names(next)).size, next.length, line);
  }
});

test("stuffed vegetables always come with meat or chicken of any kind, never fish or eggs", async () => {
  const { proteinFits } = await load();
  const mahshi = dish("محشي بتنجان", "veg");
  for (const name of ["فراخ مشوية", "فراخ في الفرن", "لحمة محمرة", "لحمة مفرومة", "كبدة فراخ", "سجق", "كباب", "شاورما لحمة"]) {
    assert.ok(proteinFits(dish(name, "protein"), null, mahshi), name);
  }
  for (const name of ["سمك مقلي", "جمبري", "بيض", "فراخ بالفريك", "حمام محشي", "بطاطس بالفراخ في الفرن"]) {
    assert.ok(!proteinFits(dish(name, "protein"), null, mahshi), name);
  }
});

test("stuffed vegetables are a main dish too: a محشي saved as a main still leads a stuffed plate with meat or chicken", async () => {
  const { guessStyle } = await load();
  assert.strictEqual(guessStyle(dish("محشي كوسة", "main")), "stuffed");
  assert.strictEqual(guessStyle(dish("ورق عنب", "main")), "stuffed");
  const mains = menu.map((item) => (/محشي|ورق عنب/.test(item.name) ? { ...item, cat: "main" } : item));
  let stuffed = 0;
  await many(mains, (plate, line) => {
    if (!/محشي|ورق عنب/.test(plate[0].name)) return;
    stuffed += 1;
    assert.strictEqual(plate[0].shape, "stuffed", line);
    assert.ok(plate.length === 2 && /فراخ|لحمة|كباب/.test(plate[1].name), line);
  });
  assert.ok(stuffed > 100, `only ${stuffed} stuffed plates`);
});

test("pasta takes a dry chicken like بانيه, and the pastas with their own meat or tuna are meals of their own", async () => {
  const { proteinFits, guessStyle } = await load();
  assert.ok(proteinFits(dish("فراخ بانيه", "protein"), dish("مكرونة بالوايت صوص", "main"), null));
  for (const name of ["مكرونة نجرسكو", "مكرونة بالتونة", "اسباجتي بولونيز", "مكرونة بالسجق"]) assert.strictEqual(guessStyle(dish(name, "main")), "alone", name);
  assert.strictEqual(guessStyle(dish("مكرونة بالوايت صوص", "main")), "with");
});
