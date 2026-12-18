// tests/ui/home-and-reset.spec.js
// The home map: memories saved and deleted, opening on the first memory, the months strip and the trash bottle.

const { test } = require("@playwright/test");
const { start, openApp, signIn, goTo, box, serverDoc, expect } = require("./helpers");

/** Puts memories on the server, as if saved on the other phone. */
const seedMemories = (page, count) =>
  page.evaluate((count) => {
    const items = {};
    for (let index = 0; index < count; index += 1) items[`m${index}`] = { id: `m${index}`, text: `ذكرى ${index + 1}`, date: "", kind: "outing", at: index + 1 };
    window.__fb.set("shared/memories", { items });
  }, count);

test("memories saved on the other phone appear on the map, and one deleted in the console disappears", async ({ page }) => {
  await start(page, "nour");
  await seedMemories(page, 3);
  // Three memories and the empty "add a memory" pin
  await expect(page.locator(".map-pin")).toHaveCount(4);
  await page.evaluate(() => window.__fb.delField("shared/memories", "m1"));
  await expect(page.locator(".map-pin")).toHaveCount(3);
  await expect(page.locator(".map-pin-label", { hasText: "ذكرى 2" })).toHaveCount(0);
});

test("coming back to home, the map shows the first memory just under the title card", async ({ page }) => {
  await start(page, "nour");
  await seedMemories(page, 8);
  await expect(page.locator(".map-pin")).toHaveCount(9);
  await goTo(page, "chat");
  await goTo(page, "home");
  await page.waitForTimeout(200);
  const head = await box(page, ".map-head");
  const first = await box(page, ".map-pin");
  const below = first.y - (head.y + head.height);
  expect(below).toBeGreaterThan(0);
  expect(below).toBeLessThan(120);
});

test("the backup of the account gets the bricks it builds", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate(() => {
    localStorage.setItem("game-bricks", "3");
    document.dispatchEvent(new CustomEvent("store:write", { detail: "game-bricks" }));
  });
  await expect.poll(async () => (await serverDoc(page, "backups/Mz5N"))?.bricks).toBe(3);
});

test("a tap on a memory shows edit and delete over it: edit opens the editor, delete asks twice", async ({ page }) => {
  await start(page, "nour");
  await seedMemories(page, 2);
  await expect(page.locator(".map-pin")).toHaveCount(3);
  await page.locator(".map-pin", { hasText: "ذكرى 1" }).click();
  await expect(page.locator(".pin-actions")).toBeVisible();
  await page.locator(".pin-action--edit").click();
  await expect(page.locator("#sheet .sheet-title")).toHaveText("عدّلي الذكرى");
  await expect(page.locator("#sheet textarea")).toHaveValue("ذكرى 1");
  // Back closes the editor and stays on home
  await page.goBack();
  await expect(page.locator("#sheet")).not.toHaveAttribute("open", "");
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);

  await page.locator(".map-pin", { hasText: "ذكرى 2" }).click();
  const remove = page.locator(".pin-action--delete");
  await remove.click();
  await expect(remove).toHaveClass(/is-confirming/);
  await expect(page.locator(".map-pin")).toHaveCount(3);
  await remove.click();
  await expect(page.locator(".map-pin")).toHaveCount(2);
  await expect(page.locator(".pin-actions")).toHaveCount(0);
});

test("a tap outside closes the buttons over a memory", async ({ page }) => {
  await start(page, "nour");
  await seedMemories(page, 1);
  await page.locator(".map-pin", { hasText: "ذكرى 1" }).click();
  await expect(page.locator(".pin-actions")).toBeVisible();
  await page.mouse.click(30, 700);
  await expect(page.locator(".pin-actions")).toHaveCount(0);
});

/** Watches for the month to change, and notes whether clouds were in sight at that very moment. */
const watchMonth = (page) =>
  page.evaluate(() => {
    window.__seen = null;
    const lit = () => document.querySelector('.home-month[aria-checked="true"]').textContent;
    const first = lit();
    new MutationObserver((_, observer) => {
      if (lit() === first) return;
      observer.disconnect();
      window.__seen = [...document.querySelectorAll(".cloud-puff")].some((puff) => {
        const box = puff.getBoundingClientRect();
        return box.right > 0 && box.left < innerWidth && box.bottom > 0 && box.top < innerHeight;
      });
    }).observe(document.querySelector(".home-months-track"), { subtree: true, attributeFilter: ["aria-checked"] });
  });

test("picking a month on the strip changes it together with the clouds, not before them", async ({ page }) => {
  await start(page, "nour");
  await page.click("#home-months");
  await page.waitForTimeout(700);
  await watchMonth(page);
  await page.evaluate(() => document.querySelector('.home-month[aria-checked="false"]').click());
  await expect.poll(() => page.evaluate(() => window.__seen)).toBe(true);
});

test("going back to this month changes it together with the clouds too", async ({ page }) => {
  await start(page, "nour");
  await page.click("#home-months");
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('.home-month[aria-checked="false"]').click());
  await expect(page.locator("#today-button")).toBeVisible();
  await page.waitForTimeout(2000);
  await watchMonth(page);
  await page.click("#today-button");
  await expect.poll(() => page.evaluate(() => window.__seen)).toBe(true);
});

test("the button back to this month wears the turning-back arrow", async ({ page }) => {
  await start(page, "nour");
  expect(await page.evaluate(() => document.querySelector("#today-button use").getAttribute("href"))).toBe("#reset-arrow");
});

test("the months strip is low with small names, and the year hangs under its middle, as the month does when closed", async ({ page }) => {
  await start(page, "nour");
  const closed = await box(page, "#home-months");
  await expect(page.locator("#home-year")).toBeHidden();
  await page.click("#home-months");
  await page.waitForTimeout(800);
  const strip = await box(page, "#home-months");
  const year = await box(page, "#home-year");
  expect(strip.height).toBeLessThanOrEqual(38);
  const size = await page.locator(".home-month").first().evaluate((month) => parseFloat(getComputedStyle(month).fontSize));
  expect(size).toBeLessThanOrEqual(12.5);
  // Right under the strip, in its middle, the size of the closed month's tab
  expect(Math.abs(year.x + year.width / 2 - (strip.x + strip.width / 2))).toBeLessThan(1);
  expect(Math.abs(year.y - (strip.y + strip.height))).toBeLessThan(2);
  expect(Math.abs(year.width - closed.width)).toBeLessThan(2);
  expect(Math.abs(year.height - closed.height)).toBeLessThan(2);
  // The same colour as that tab, and it opens the years
  expect(await page.locator(".dock-year-fill").evaluate((path) => getComputedStyle(path).fill)).toBe("rgb(31, 61, 120)");
  await page.click("#home-year");
  await expect(page.locator(".year-choice").first()).toBeVisible();
  expect(page.errors).toEqual([]);
});

test("leaving the app puts the floating things away, so none is frozen mid-air on the way back", async ({ page }) => {
  await start(page, "nour");
  const hide = (hidden) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  const shown = (selector) => page.locator(selector).evaluate((element) => Number(getComputedStyle(element).opacity));
  await hide(true);
  expect(await shown("#ambient-bg")).toBe(0);
  expect(await shown("#sea-trash")).toBe(0);
  await hide(false);
  await expect.poll(() => shown("#ambient-bg")).toBeGreaterThan(0.9);
  await expect.poll(() => shown("#sea-trash")).toBeGreaterThan(0.9);
});

test("the bottle of the empty trash comes up out of the water and bobs, like the one on the map", async ({ page }) => {
  await start(page, "nour");
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector("#sea-trash").click());
  const running = (selector) =>
    page.locator(selector).evaluate((element) => element.getAnimations().map((animation) => animation.animationName ?? "move"));
  await expect.poll(() => running(".trash-art .sea-rise")).toEqual(["move"]);
  expect(await running(".trash-art .sea-float")).toEqual(["sea-bob"]);
  expect(await running(".trash-art .sea-ripple")).toEqual(["move"]);
  expect(page.errors).toEqual([]);
});

test("the empty trash's bottle shows only above the water: nothing of it is drawn under the waves", async ({ page }) => {
  await start(page, "nour");
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector("#sea-trash").click());
  const [clipBottom, waveTop] = await page.locator(".trash-art").evaluate((art) => {
    const clip = art.querySelector("clipPath path").getBBox();
    const wave = art.querySelector(".trash-art-wave").getBBox();
    return [clip.y + clip.height, wave.y];
  });
  // The clip ends on the wave itself, so its lowest point is no lower than the wave's middle
  expect(clipBottom).toBeLessThanOrEqual(waveTop + 12);
  const middle = await page.locator(".trash-art .trash-art-wave").evaluate((wave) => wave.getBBox().y + wave.getBBox().height / 2);
  expect(clipBottom).toBeLessThanOrEqual(middle + 6);
});
