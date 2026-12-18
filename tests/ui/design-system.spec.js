// tests/ui/design-system.spec.js
// The owner's shared look: every pill button has one size everywhere, and every floating add (+) button is the same
// green circle at the same height above the tab bar on every page.

const { test } = require("@playwright/test");
const { start, goTo, withModule, expect } = require("./helpers");

/** The measured size of every visible pill button inside a container. */
async function pillSizes(page, selector) {
  return page.locator(`${selector} .pill-button:visible`).evaluateAll((buttons) =>
    buttons.map((button) => {
      const style = getComputedStyle(button);
      const icon = button.querySelector("svg");
      return {
        height: Math.round(button.getBoundingClientRect().height),
        font: style.fontSize,
        weight: style.fontWeight,
        padding: style.paddingInlineStart,
        icon: icon ? Math.round(icon.getBoundingClientRect().width) : 16,
        gap: style.columnGap,
      };
    }),
  );
}

const ONE_SIZE = { height: 36, font: "13.12px", weight: "600", padding: "16px", icon: 16, gap: "7px" };

test("the pill buttons of a popup and of a page have the one shared size", async ({ page }) => {
  await start(page, "adam");
  await page.evaluate(() => window.__fb.set("shared/story", { menuOpen: true }));
  await goTo(page, "menu");
  // The page slides in first
  await page.waitForTimeout(500);
  const pagePills = await pillSizes(page, ".menu-picker");
  expect(pagePills.length).toBeGreaterThan(0);
  pagePills.forEach((size) => expect(size).toEqual(ONE_SIZE));
  await page.click("#menu-add");
  await expect(page.locator("#sheet")).toBeVisible();
  await page.waitForTimeout(500);
  const sheetPills = await pillSizes(page, "#sheet");
  expect(sheetPills.length).toBeGreaterThan(1);
  // Two buttons side by side share the width, so only the side padding may differ there
  sheetPills.forEach((size) => expect({ ...size, padding: "16px" }).toEqual(ONE_SIZE));
  expect(page.errors).toEqual([]);
});

test("every floating add button is a 42px green circle with a 23px plus, 102px above the bottom of the screen", async ({ page }) => {
  await start(page, "adam");
  await page.evaluate(() => window.__fb.set("shared/story", { menuOpen: true }));
  const viewport = page.viewportSize();
  for (const [name, selector] of [["story", "#story-add"], ["menu", "#menu-add"]]) {
    await goTo(page, name);
    await page.waitForTimeout(450);
    const button = page.locator(selector);
    await expect(button).toBeVisible();
    const rect = await button.boundingBox();
    expect(Math.round(rect.width)).toBe(42);
    expect(Math.round(rect.height)).toBe(42);
    expect(Math.round(viewport.height - (rect.y + rect.height))).toBe(102);
    const icon = await button.locator("svg").boundingBox();
    expect(Math.round(icon.width)).toBe(23);
  }
  expect(page.errors).toEqual([]);
});

test("the red dots on the top buttons sit on their right corner", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate(() => window.__fb.set("shared/story", { menuOpen: true }));
  await expect(page.locator("#menu-button")).toHaveClass(/has-new/);
  await page.waitForTimeout(400);
  const button = await page.locator("#menu-button").boundingBox();
  const dot = await page.locator("#menu-button .corner-dot").boundingBox();
  expect(dot.x + dot.width / 2).toBeGreaterThan(button.x + button.width / 2);
});

test("a popup that scrolls keeps its X in place: only the content under it moves", async ({ page }) => {
  await start(page, "adam");
  await withModule(page, "sheet.js", (module) => {
    const content = document.createElement("div");
    content.style.height = "3000px";
    content.textContent = "long";
    module.openSheet({ content });
  });
  const close = page.locator("#sheet-close");
  await expect(close).toBeVisible();
  await page.waitForTimeout(450);
  const before = await close.boundingBox();
  await page.evaluate(() => {
    document.getElementById("sheet").scrollTop = 2000;
    document.getElementById("sheet-body").scrollTop = 2000;
  });
  const after = await close.boundingBox();
  expect(Math.round(after.y)).toBe(Math.round(before.y));
  expect(await page.evaluate(() => document.getElementById("sheet-body").scrollTop)).toBeGreaterThan(0);
});
