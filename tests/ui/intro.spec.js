// tests/ui/intro.spec.js
// The cover after signing in: none of home's floating hearts show through it, and its signature carries the same
// upright brown heart as the gift line (🤎), not a slanted one.

const { test } = require("@playwright/test");
const { openApp, signIn, expect } = require("./helpers");

test("the floating hearts of home stay hidden while the cover is up, and show once it is opened", async ({ page }) => {
  await openApp(page);
  await signIn(page, "nour", { skipIntro: false });
  await page.waitForTimeout(1500);
  const opacity = () => page.locator("#ambient-bg").evaluate((layer) => getComputedStyle(layer).opacity);
  expect(await opacity()).toBe("0");
  await page.locator("#intro-screen").click();
  await expect(page.locator(".tab-bar")).toBeVisible();
  await expect.poll(opacity).toBe("1");
});

test("the cover's signature is Made with 🤎 by Adam, with the heart standing upright", async ({ page }) => {
  await openApp(page);
  await signIn(page, "nour", { skipIntro: false });
  await expect(page.locator(".intro-footer")).toHaveText("Made with 🤎 by Adam");
  const heart = page.locator(".intro-footer .intro-heart");
  await expect(heart).toHaveText("🤎");
  expect(await heart.evaluate((el) => getComputedStyle(el).fontStyle)).toBe("normal");
});
