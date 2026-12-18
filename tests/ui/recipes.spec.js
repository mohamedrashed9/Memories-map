// tests/ui/recipes.spec.js
// The recipes of the day's plate: a full-width button in the draw's result, the "Our Recipes" page with a card per dish,
// one recipe's page with its two parts that fold, and the same recipes from the plate message in the chat.

const { test } = require("@playwright/test");
const helpers = require("./helpers");
const { expect } = helpers;

/** Signed in with the menu open, and a plate already on the table: ملوخية with plain rice and grilled chicken. */
async function startWithPlate(page, who = "nour") {
  await helpers.start(page, who);
  await page.evaluate(() => window.__fb.set("shared/story", { menuOpen: true }));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("menu") ?? "[]").length)).toBeGreaterThan(20);
  await page.evaluate(() => {
    const dishes = JSON.parse(localStorage.getItem("menu"));
    const id = (name) => dishes.find((dish) => dish.name === name).id;
    const plate = [
      { id: id("ملوخية"), role: "lead", shape: "stew" },
      { id: id("رز أبيض"), role: "rice", shape: "stew" },
      { id: id("فراخ مشوية"), role: "protein", shape: "stew" },
    ];
    localStorage.setItem("menu-plate-3", JSON.stringify(plate));
  });
  await page.click("#menu-button");
  await expect(page.locator('.page[data-page="menu"]')).toHaveClass(/is-active/);
  await page.click("#menu-pick");
}

test("the draw's result has the recipes button across the top, and send (right) beside pick again (left) under it", async ({ page }) => {
  await startWithPlate(page);
  const recipes = page.locator(".menu-pick .menu-recipes-button");
  await expect(recipes).toHaveText("وصفات أكل قرعة النهاردة");
  const send = await page.locator(".menu-pick .pill-button", { hasText: "ابعتها في الشات" }).boundingBox();
  const again = await page.locator(".menu-pick .pill-button", { hasText: "اختار تاني" }).boundingBox();
  const top = await recipes.boundingBox();
  expect(top.y).toBeLessThan(send.y);
  expect(Math.abs(send.y - again.y)).toBeLessThan(2);
  expect(send.x).toBeGreaterThan(again.x);
  expect(top.width).toBeGreaterThan(send.width * 1.8);
});

test("the recipes page shows a card for each dish of the plate, and a card opens its recipe with its two parts that fold", async ({ page }) => {
  await startWithPlate(page);
  await page.locator(".menu-pick .menu-recipes-button").click();
  await expect(page.locator('.page[data-page="recipes"]')).toHaveClass(/is-active/);
  const cards = page.locator(".recipe-card");
  await expect(cards).toHaveCount(3);
  // The plate keeps its order: the main dish, the vegetable, the protein
  await expect(cards.nth(0)).toContainText("رز أبيض");
  await expect(cards.nth(1)).toContainText("ملوخية");
  await expect(cards.nth(0).locator(".recipe-meta")).toContainText("دقيقة");
  await expect(cards.nth(0).locator(".recipe-chip").first()).toBeVisible();
  await cards.nth(2).locator(".pill-button", { hasText: "افتح الوصفة" }).click();
  const recipe = page.locator('.page[data-page="recipe"]');
  await expect(recipe).toHaveClass(/is-active/);
  await expect(recipe.locator(".recipe-title")).toHaveText("فراخ مشوية");
  await expect(recipe.locator(".recipe-cat")).toHaveText("البروتين");
  const parts = recipe.locator(".recipe-part");
  await expect(parts).toHaveCount(2);
  await expect(parts.nth(0)).toContainText("المقادير");
  await expect(parts.nth(1)).toContainText("طريقة التحضير");
  await expect(parts.nth(1).locator(".recipe-step").first()).toBeVisible();
  // Folding a part leaves only its title
  await parts.nth(1).locator(".recipe-part-toggle").click();
  await expect(parts.nth(1).locator(".recipe-part-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(parts.nth(1).locator(".recipe-step").first()).toBeHidden();
  await parts.nth(1).locator(".recipe-part-toggle").click();
  await expect(parts.nth(1).locator(".recipe-step").first()).toBeVisible();
  // Back: the recipes, then the menu
  await recipe.locator(".page-back").click();
  await expect(page.locator('.page[data-page="recipes"]')).toHaveClass(/is-active/);
  await page.locator('.page[data-page="recipes"] .page-back').click();
  await expect(page.locator('.page[data-page="menu"]')).toHaveClass(/is-active/);
});

test("the plate message in the chat is the menu card, and its small button opens today's recipes, Back returning to the chat", async ({ page }) => {
  await startWithPlate(page);
  await page.locator(".menu-pick .pill-button", { hasText: "ابعتها في الشات" }).click();
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  const card = page.locator(".chat-plate").last();
  await expect(card).toContainText("منيو");
  await expect(card).toContainText("النهاردة هناكل");
  await expect(card.locator(".chat-plate-dish")).toHaveCount(3);
  await card.locator(".chat-plate-recipes").click();
  await expect(page.locator('.page[data-page="recipes"]')).toHaveClass(/is-active/);
  await expect(page.locator(".recipe-card")).toHaveCount(3);
  await page.locator('.page[data-page="recipes"] .page-back').click();
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
});

test("stuffed vegetables show as a main dish in the menu", async ({ page }) => {
  await helpers.start(page, "nour");
  await page.evaluate(() => window.__fb.set("shared/story", { menuOpen: true }));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("menu") ?? "[]").length)).toBeGreaterThan(20);
  const cats = await helpers.withModule(page, "menu-store.js", (module) =>
    module.loadDishes().filter((dish) => /محشي كوسة|ورق عنب/.test(dish.name)).map((dish) => dish.cat),
  );
  expect(cats.length).toBeGreaterThan(0);
  expect(new Set(cats)).toEqual(new Set(["main"]));
});
