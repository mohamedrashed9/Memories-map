// The ribbon on the home title card: it says what is waiting, and the date when nothing is.
const { test } = require("@playwright/test");
const { ACCOUNTS, start, goTo, withModule, expect } = require("./helpers");

const ribbon = ".title-ribbon button";
// "محتاجك دلوقتي" as Adam's app sends it
const NEED = "محتاجك دلوقتي 🤍";

const dayFrom = (page, days) =>
  page.evaluate((days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }, days);
const storyDays = (page, items) => page.evaluate((items) => window.__fb.set("shared/story", { items }), items);
const message = (page, data) =>
  page.evaluate(({ from, data }) => window.__fb.set("shared/chat/messages/zz", { from, at: { __time: Date.now() }, ...data }), { from: ACCOUNTS.adam, data });

test("with nothing waiting the ribbon says today's date", async ({ page }) => {
  await start(page, "nour");
  await storyDays(page, []);
  await expect(page.locator(ribbon)).toHaveText(/^\d{1,2} [؀-ۿ]+$/);
  expect(page.errors).toEqual([]);
});

test("a new message, and louder still a need-me one, show on the ribbon and a tap opens the chat", async ({ page }) => {
  await start(page, "nour");
  await storyDays(page, []);
  await message(page, { text: "صباح الخير" });
  await expect(page.locator(ribbon)).toHaveText("رسالة جديدة");
  await message(page, { text: NEED, via: "app" });
  await expect(page.locator(ribbon)).toHaveText("آدم محتاجك");
  await page.locator(ribbon).click();
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  await goTo(page, "home");
  await expect(page.locator(ribbon)).not.toHaveText("آدم محتاجك");
  expect(page.errors).toEqual([]);
});

test("a day of the story within a week is counted down, and a tap opens its counter", async ({ page }) => {
  await start(page, "nour");
  await storyDays(page, [{ id: "a", date: await dayFrom(page, 3), title: "الفرح", text: "", kind: "" }]);
  await expect(page.locator(ribbon)).toHaveText("الفرح كمان 3");
  await page.locator(ribbon).click();
  await expect(page.locator(".moment-counter")).toBeVisible();
  await storyDays(page, [{ id: "a", date: await dayFrom(page, 30), title: "الفرح", text: "", kind: "" }]);
  await expect(page.locator(ribbon)).toHaveText(/^\d{1,2} /);
});

test("several things waiting take turns on the ribbon", async ({ page }) => {
  await page.clock.install();
  await start(page, "nour");
  await storyDays(page, [{ id: "a", date: await dayFrom(page, 1), title: "الفرح", text: "", kind: "" }]);
  await message(page, { text: "صباح الخير" });
  const seen = new Set();
  for (let turn = 0; turn < 12; turn += 1) {
    await page.clock.runFor(1500);
    seen.add(await page.locator(ribbon).textContent());
  }
  expect([...seen].sort()).toEqual(["بكرة الفرح", "رسالة جديدة"].sort());
});

test("an open gift not scratched, a coupon about to run out, the other one ahead in the game and a memory of this day", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-02-10T12:00:00") });
  await start(page, "nour");
  await storyDays(page, []);
  const lastYear = `${Number((await dayFrom(page, 0)).slice(0, 4)) - 1}${(await dayFrom(page, 0)).slice(4)}`;
  const couponDay = await dayFrom(page, -28);
  await withModule(
    page,
    "game-score.js",
    (module, { lastYear, couponDay }) => {
      window.__fb.set("shared/game", { weeks: { [module.thisWeek().week]: { adam: 9, nour: 2 } } });
      localStorage.setItem("gifts-open-shared", "true");
      localStorage.setItem("plans", JSON.stringify([{ id: "p", text: "يوم البحر", date: lastYear, kind: "", at: 1 }]));
      localStorage.setItem("coupon-wallet", JSON.stringify([{ id: "walk", day: couponDay, used: "" }]));
    },
    { lastYear, couponDay },
  );
  const seen = new Set();
  for (let turn = 0; turn < 24; turn += 1) {
    await page.clock.runFor(1500);
    seen.add(await page.locator(ribbon).textContent());
  }
  expect([...seen]).toEqual(expect.arrayContaining(["مكافأة مستنياكي", "آدم سابقك", "زي النهاردة 🤍", "كوبون هيخلص"]));
});
