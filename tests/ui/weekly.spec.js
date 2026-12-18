// tests/ui/weekly.spec.js
// The prize of the week that just ended: it is settled when the new week starts (no round needed), arrives as a note
// inside the game screen (not a popup) with both totals, and never names the coupon.

const { test } = require("@playwright/test");
const { openHeartGame, start, goTo, withModule, expect } = require("./helpers");

/** The Saturday that started last week, as the app counts it. */
const lastWeekKey = (page) =>
  withModule(page, "date-utils.js", ({ dayKey, dateOf, localDateValue, MS_PER_DAY }) => {
    const day = dateOf(dayKey());
    const back = (day.getDay() - 6 + 7) % 7;
    return localDateValue(new Date(day.getTime() - (back + 7) * MS_PER_DAY));
  });

async function seedLastWeek(page, adam, nour) {
  const week = await lastWeekKey(page);
  await page.evaluate(() => window.__fb.set("shared/story", { giftsOpen: true }));
  await page.evaluate(([w, m, s]) => window.__fb.set("shared/game", { weeks: { [w]: { adam: m, nour: s } } }), [week, adam, nour]);
}

test("the winner gets the note in the game, with both scores, and a coupon without its name", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "home");
  const before = await withModule(page, "wallet-store.js", (m) => m.loadWallet().length);
  await seedLastWeek(page, 12, 20);
  // No popup by itself, only a dot on the game button
  await expect(page.locator("#game-button.has-notice")).toBeVisible();
  await expect(page.locator("dialog[open], .sheet-box")).toHaveCount(0);
  expect(await withModule(page, "wallet-store.js", (m) => m.loadWallet().length)).toBe(before + 1);

  await openHeartGame(page);
  const note = page.locator(".game-week-notice");
  await expect(note).toBeVisible();
  await expect(note.locator(".game-week-notice-title")).toHaveText("كسبتي الأسبوع اللي فات! 👑");
  await expect(note.locator(".game-week-notice-line")).toHaveText("كسبتي كوبون في المحفظة 🎁");
  await expect(note.locator(".game-score-row b")).toHaveText(["20", "12"]);
  await expect(note.locator(".game-score-row span")).toHaveText(["نور", "آدم"]);

  await note.locator(".game-week-notice-close").click();
  await expect(page.locator(".game-week-notice")).toHaveCount(0);
  await expect(page.locator(".game-start")).toBeVisible();
  expect(page.errors).toEqual([]);
});

test("the one who lost sees the scores but gets no coupon, and the note is not shown again once closed", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "home");
  const before = await withModule(page, "wallet-store.js", (m) => m.loadWallet().length);
  await seedLastWeek(page, 5, 9);
  await expect(page.locator("#game-button.has-notice")).toBeVisible();
  expect(await withModule(page, "wallet-store.js", (m) => m.loadWallet().length)).toBe(before);
  await openHeartGame(page);
  const note = page.locator(".game-week-notice");
  await expect(note.locator(".game-week-notice-title")).toHaveText("نور كسبت الأسبوع اللي فات 👑");
  await expect(note.locator(".game-score-row span")).toHaveText(["آدم", "نور"]);
  await expect(note).not.toContainText("كوبون");
  await note.locator(".game-week-notice-close").click();
  await expect(page.locator("#game-button.has-notice")).toHaveCount(0);
  // The same week's totals arriving again change nothing
  await seedLastWeek(page, 5, 10);
  await expect(page.locator(".game-week-notice")).toHaveCount(0);
  expect(page.errors).toEqual([]);
});

test("a week nobody played says nothing", async ({ page }) => {
  await start(page, "nour");
  await seedLastWeek(page, 0, 0);
  await page.waitForTimeout(300);
  await expect(page.locator("#game-button.has-notice")).toHaveCount(0);
});

test("with the gifts closed the winner gets no coupon, only the week in the list of wins", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "home");
  const week = await lastWeekKey(page);
  await page.evaluate((w) => window.__fb.set("shared/game", { weeks: { [w]: { adam: 3, nour: 8 } } }), week);
  await expect(page.locator("#game-button.has-notice")).toBeVisible();
  expect(await withModule(page, "wallet-store.js", (m) => m.loadWallet().length)).toBe(0);
  await openHeartGame(page);
  await expect(page.locator(".game-week-notice")).not.toContainText("كوبون");
  expect(await withModule(page, "game-score.js", (m) => m.weeksWon())).toEqual({ adam: 0, nour: 1 });
});
