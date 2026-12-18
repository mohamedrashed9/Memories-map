// tests/ui/year.spec.js
// "Our Year": a strip of the whole year and its months; the year's banner (the days with a memory, the photos added,
// the outings), the most eaten dish, the most visited outing, who is winning the game, the photos, and one bar per
// month of how much they did, the busiest month marked. A month shows the same for that month only.
const { test } = require("@playwright/test");
const { start, goTo, withModule, serverDoc, expect } = require("./helpers");

const NOW = new Date(2026, 11, 15, 14, 0).getTime();

/** A memory on a day of 2026. */
const memory = (id, text, date, kind = "outing") => ({ id, text, date, kind, at: 1 });

const PLANS = [
  memory("p1", "كورنيش إسكندرية", "2026-08-03"),
  memory("p2", "كورنيش إسكندرية", "2026-08-10"),
  memory("p3", "كورنيش  اسكندرية", "2026-08-17"),
  memory("p4", "عيد ميلادها", "2026-08-20", "occasion"),
  memory("p5", "يسر", "2026-12-02"),
  memory("p6", "يسر", "2026-12-09"),
  memory("p7", "سينما", "2026-12-09"),
  memory("p8", "رحلة قديمة", "2025-12-30"),
];

const DISHES = {
  d1: { id: "d1", name: "كشري", cat: "main", kind: "out", place: "", state: "tried", count: 6, lastAt: "2026-11-02", eaten: ["2026-06-01", "2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01", "2026-11-02"], fav: false, at: 1 },
  d2: { id: "d2", name: "مكرونة بشاميل", cat: "main", kind: "home", place: "", state: "tried", count: 3, lastAt: "2026-12-05", eaten: ["2026-12-01", "2026-12-03", "2026-12-05"], fav: false, at: 1 },
};

/** Opens Our Year with the memories, dishes, game weeks and photos above. */
async function openYear(page) {
  await page.clock.setFixedTime(NOW);
  await start(page, "nour");
  await page.evaluate(
    ({ plans, dishes }) => {
      window.__fb.set("shared/memories", { data: JSON.stringify({ plans }) });
      window.__fb.set("shared/menu", { seeded: 2, lunches: true, pastas: true, items: dishes });
      window.__fb.set("shared/game", { weeks: { "2026-12-05": { adam: 70, nour: 50 }, "2026-12-12": { adam: 48, nour: 46 }, "2026-07-04": { adam: 10, nour: 300 } } });
      const photo = (id, month, day) =>
        window.__fb.set(`shared/album/photos/${id}`, { from: "nour@x", image: "images/photos/002.jpg", ratio: 1, at: { __time: new Date(2026, month, day).getTime() } });
      photo("y1", 11, 1);
      photo("y2", 11, 3);
      photo("y3", 7, 5);
    },
    { plans: PLANS, dishes: DISHES },
  );
  await goTo(page, "year");
}

test("the whole year: its banner, the most eaten dish, the most visited outing, the game, the photos and the busiest month", async ({ page }) => {
  await openYear(page);
  await expect(page.locator(".year-month[aria-checked='true']")).toHaveText("كل السنة");
  const banner = page.locator(".year-banner");
  await expect(banner.locator(".year-banner-year")).toHaveText("2026");
  await expect(banner.locator(".year-stat").nth(0)).toContainText("6");
  await expect(banner.locator(".year-stat").nth(0)).toContainText("يوم");
  await expect(banner.locator(".year-stat").nth(1)).toContainText("3");
  await expect(banner.locator(".year-stat").nth(1)).toContainText("صورة");
  await expect(banner.locator(".year-stat").nth(2)).toContainText("6");
  await expect(banner.locator(".year-stat").nth(2)).toContainText("خروجة");
  await expect(page.locator(".year-card--food")).toContainText("كشري");
  await expect(page.locator(".year-card--food")).toContainText("اتأكل 6 مرات");
  await expect(page.locator(".year-card--outing")).toContainText("كورنيش إسكندرية");
  await expect(page.locator(".year-card--outing")).toContainText("3 مرات");
  await expect(page.locator(".year-card--game")).toContainText("كسبان اللعب");
  await expect(page.locator(".year-card--game")).toContainText("نور");
  await expect(page.locator(".year-card--game")).toContainText("396 نقطة مقابل 128");
  await expect(page.locator(".year-card--photos")).toContainText("3 صور");
  await expect(page.locator(".year-chart-best")).toHaveText("أنشط شهر: أغسطس");
  await expect(page.locator(".year-bar.is-best")).toHaveCount(1);
  await expect(page.locator(".year-bar")).toHaveCount(12);
});

test("the most eaten dish is counted from the days it was really eaten: a month counts only its own days", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await start(page, "nour");
  await page.evaluate(() =>
    window.__fb.set("shared/menu", {
      seeded: 2,
      lunches: true,
      pastas: true,
      items: {
        k: { id: "k", name: "كشري", cat: "main", kind: "out", place: "", state: "tried", count: 6, lastAt: "2026-12-01", eaten: ["2026-10-01", "2026-11-02", "2026-11-09", "2026-11-20", "2026-12-01", "2025-05-01"], fav: false, at: 1 },
        b: { id: "b", name: "مكرونة بشاميل", cat: "main", kind: "home", place: "", state: "tried", count: 3, lastAt: "2026-12-10", eaten: ["2026-12-03", "2026-12-05", "2026-12-10"], fav: false, at: 1 },
      },
    }),
  );
  await goTo(page, "year");
  const food = page.locator(".year-card--food");
  await expect(food).toContainText("كشري");
  await expect(food).toContainText("5 مرات");
  await page.locator(".year-month", { hasText: "نوفمبر" }).click();
  await expect(food).toContainText("كشري");
  await expect(food).toContainText("3 مرات");
  await page.locator(".year-month", { hasText: "ديسمبر" }).click();
  await expect(food).toContainText("مكرونة بشاميل");
  await expect(food).toContainText("3 مرات");
});

test("eating a dish from the menu writes down the day, so Our Year counts it", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await start(page, "nour");
  await page.evaluate(() =>
    window.__fb.set("shared/menu", { seeded: 2, lunches: true, pastas: true, items: { k: { id: "k", name: "كشري", cat: "main", kind: "out", place: "", state: "tried", count: 1, lastAt: "2026-11-02", eaten: ["2026-11-02"], fav: false, at: 1 } } }),
  );
  await expect.poll(() => withModule(page, "menu-store.js", (store) => store.loadDishes().some((dish) => dish.id === "k"))).toBe(true);
  await withModule(page, "menu-store.js", (store) => store.markTried("k"));
  await expect.poll(async () => (await serverDoc(page, "shared/menu")).items.k.eaten).toEqual(["2026-11-02", "2026-12-15"]);
});

test("a month shows only that month: its line, its dish, its outing, both game totals and its photos", async ({ page }) => {
  await openYear(page);
  await page.locator(".year-month", { hasText: "ديسمبر" }).click();
  await expect(page.locator(".year-month[aria-checked='true']")).toHaveText("ديسمبر");
  const head = page.locator(".year-month-head");
  await expect(head).toContainText("ديسمبر 2026");
  await expect(head).toContainText("يومين · صورتين · 3 خروجات");
  await expect(page.locator(".year-card--food")).toContainText("مكرونة بشاميل");
  await expect(page.locator(".year-card--outing")).toContainText("يسر");
  await expect(page.locator(".year-card--outing")).toContainText("مرتين");
  const game = page.locator(".year-game");
  await expect(game).toContainText("آدم");
  await expect(game).toContainText("118 نقطة");
  await expect(game).toContainText("96 نقطة");
  await expect(page.locator(".year-photos-count")).toHaveText("صورتين");
  await expect(page.locator(".year-photo")).toHaveCount(2);
  await page.click(".year-photos-all");
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
});
