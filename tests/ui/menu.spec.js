// tests/ui/menu.spec.js
// Our Menu: opened from the map, a dish added, changed and deleted, the pick, and the menu button's place on the map.

const { test } = require("@playwright/test");
const helpers = require("./helpers");
const { box, expect } = helpers;

/** Signed in with the menu opened (the admin's lock). */
async function start(page, who) {
  await helpers.start(page, who);
  await page.evaluate(() => window.__fb.set("shared/story", { menuOpen: true }));
  await expect(page.locator("#menu-button")).not.toHaveAttribute("data-locked", "");
}

const menuActive = (page) => expect(page.locator('.page[data-page="menu"]')).toHaveClass(/is-active/);

async function addDish(page, name) {
  await page.click("#menu-add");
  await page.fill(".menu-editor input.menu-field >> nth=0", name);
  await page.click(".menu-save");
}

test("the menu button opens Our Menu from the map, and its back arrow goes back to the map", async ({ page }) => {
  await start(page, "nour");
  await expect(page.locator("#menu-button")).toHaveClass(/has-new/);
  await page.click("#menu-button");
  await menuActive(page);
  await expect(page.locator('.tab[data-tab="home"]')).toHaveClass(/is-current/);
  await page.click('.page[data-page="menu"] .page-back');
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
  // Opening it does not clear the dot: it stays until they agree on what to eat today
  await expect(page.locator("#menu-button")).toHaveClass(/has-new/);
  await page.click("#menu-button");
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  await page.click("#menu-pick");
  await page.locator(".sheet-actions .pill-button", { hasText: "ابعتها في الشات" }).click();
  // Sending takes her to the chat
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  await helpers.goTo(page, "home");
  await expect(page.locator("#menu-button")).not.toHaveClass(/has-new/);
});

test("the menu button takes the old game button place and the game button sits under it", async ({ page }) => {
  await start(page, "nour");
  // The page settles after it opens, so the positions are read until they stop moving
  await expect
    .poll(async () => {
      const menu = await box(page, "#menu-button");
      const game = await box(page, "#game-button");
      return [Math.round(game.x - menu.x), Math.round(game.y - (menu.y + menu.height))];
    })
    .toEqual([0, 10]);
});

test("the menu starts with the ready-made Egyptian dishes, and a dish is added, shown in the list, and deleted after a second question", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await menuActive(page);
  await expect(page.locator("#menu-empty")).toBeHidden();
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  const before = await page.locator(".menu-dish").count();
  await addDish(page, "طبق جديد");
  await expect(page.locator(".menu-dish")).toHaveCount(before + 1);
  await expect(page.locator(".menu-dish-name", { hasText: "طبق جديد" })).toHaveCount(1);
  await page.locator(".menu-dish", { hasText: "طبق جديد" }).click();
  await page.click(".sheet-actions .is-delete");
  await page.click(".confirm-actions .is-delete");
  await expect(page.locator(".menu-dish")).toHaveCount(before);
});

test("the pick suggests a plate, keeps it until another is asked for, and adds a sweet only when the switch is on", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  // The names once the draw has stopped
  const plate = async () => {
    await expect(page.locator(".menu-plate.is-spinning")).toHaveCount(0);
    return page.locator(".menu-plate-name").allTextContents();
  };
  await page.click("#menu-pick");
  await expect(page.locator(".menu-plate-line").first()).toBeVisible();
  const first = await plate();
  await expect(page.locator('.menu-plate-line[data-dish="sweet"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#sheet")).toBeHidden();
  await page.click("#menu-pick");
  expect(await plate()).toEqual(first);
  await page.locator(".sheet-actions .pill-button", { hasText: "اختار تاني" }).click();
  expect(await plate()).not.toEqual(first);
  await page.keyboard.press("Escape");
  await expect(page.locator("#sheet")).toBeHidden();
  await page.click("#menu-sweet");
  await expect(page.locator("#menu-sweet")).toHaveAttribute("aria-checked", "true");
  await page.click("#menu-pick");
  await expect(page.locator('.menu-plate-line[data-dish="sweet"]')).toHaveCount(1);
});

test("the menu stays closed for Nour until the admin opens it", async ({ page }) => {
  await helpers.start(page, "nour");
  await expect(page.locator("#menu-button")).toHaveAttribute("data-locked", "");
  await page.click("#menu-button");
  await expect(page.locator("#tab-lock-bubble")).toContainText("المنيو لسه مقفول");
  await expect(page.locator('.page[data-page="menu"]')).not.toHaveClass(/is-active/);
});

test("the sections split the dishes by category and each says how many it holds", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  for (const cat of ["main", "veg", "protein", "sweet"]) {
    await page.click(`#menu-taste [data-taste="${cat}"]`);
    const count = await page.locator(".menu-dish").count();
    expect(count).toBeGreaterThan(5);
    await expect(page.locator(`#menu-taste [data-taste="${cat}"] .menu-taste-count`)).toHaveText(String(count));
    await expect(page.locator(`.menu-dish:not([data-dish="${cat}"])`)).toHaveCount(0);
  }
  await expect(page.locator('#menu-taste [data-taste="all"]')).toHaveCount(0);
});

test("the picker and the sections stay put while the dishes scroll", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  await page.waitForTimeout(1200); // the page settles after it opens
  const before = await box(page, "#menu-taste");
  await page.evaluate(() => { document.querySelector(".menu-results").scrollTop = 400; });
  const after = await box(page, "#menu-taste");
  expect(Math.round(after.y)).toBe(Math.round(before.y));
});

test("the suggestion's bar slides away while the dishes are scrolled down, and comes back on the way up", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  await page.waitForTimeout(1200);
  const tabs = await box(page, "#menu-taste");
  const bar = await box(page, ".menu-picker");
  expect(bar.y).toBeGreaterThan(tabs.y + tabs.height);
  expect(Math.round(bar.height)).toBe(Math.round(tabs.height));
  expect(Math.round(bar.width)).toBe(Math.round(tabs.width));
  const scrollTo = (top) => page.evaluate((top) => (document.querySelector(".menu-results").scrollTop = top), top);
  const fold = page.locator("#menu-picker-fold");
  await scrollTo(300);
  await expect(fold).toHaveClass(/is-away/);
  await scrollTo(220);
  await expect(fold).not.toHaveClass(/is-away/);
  await scrollTo(100000);
  await page.waitForTimeout(600);
  await expect(fold).toHaveClass(/is-away/);
  await scrollTo(0);
  await expect(fold).not.toHaveClass(/is-away/);
});

test("the menu lists the most eaten dish first", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  // Mark the last dish of the list as eaten twice: it moves to the top, and the count says one dish eaten
  const last = page.locator(".menu-dish").last();
  const name = await last.locator(".menu-dish-name").textContent();
  for (let time = 0; time < 2; time += 1) {
    await page.locator(".menu-dish").filter({ has: page.getByText(name, { exact: true }) }).first().click();
    await page.locator(".menu-acts .is-green").click();
  }
  await expect(page.locator(".menu-dish-name").first()).toHaveText(name);
});

test("the favourites section lists only the dishes marked with the heart", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  await page.click('#menu-taste [data-taste="fav"]');
  await expect(page.locator("#menu-empty")).toBeVisible();
  await page.click('#menu-taste [data-taste="main"]');
  const name = await page.locator(".menu-dish-name").first().textContent();
  await page.locator(".menu-dish").first().locator(".menu-dish-fav").click();
  await expect(page.locator('#menu-taste [data-taste="fav"] .menu-taste-count')).toHaveText("1");
  await page.click('#menu-taste [data-taste="fav"]');
  await expect(page.locator(".menu-dish")).toHaveCount(1);
  await expect(page.locator(".menu-dish-name")).toHaveText(name);
});

test("the suggestion's line says خلي المنيو يختار", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await expect(page.locator(".menu-picker-hint")).toHaveText("خلي المنيو يختار");
});

for (const name of ["كيك الشوكولاتة", "بسبوسة بالمكسرات", "مكرونة بالبشاميل والسجق الإسكندراني"]) {
  test(`no dish name goes out of its box on the plate: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 340, height: 740 });
    await start(page, "nour");
    await page.click("#menu-button");
    await menuActive(page);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("menu") ?? "[]").length)).toBeGreaterThan(20);
    await page.evaluate((long) => {
      const dishes = JSON.parse(localStorage.getItem("menu")).map((dish) => ({ ...dish, name: long, at: Date.now() }));
      localStorage.setItem("menu", JSON.stringify(dishes));
      document.dispatchEvent(new Event("menu:restored"));
    }, name);
    await page.click("#menu-sweet");
    await page.click("#menu-pick");
    // The draw is over once its buttons work again
    await expect(page.locator(".menu-pick .sheet-actions .pill-button").first()).toBeEnabled({ timeout: 10_000 });
    // Every line of every name lies inside its own box
    const outside = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".menu-plate-line")].filter((line) => {
          const box = line.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(line.querySelector(".menu-plate-name"));
          return [...range.getClientRects()].some((text) => text.left < box.left + 1 || text.right > box.right - 1);
        }).length,
      );
    await expect.poll(outside).toBe(0);
  });
}

test("a dish marked as favourite further down glides up and out of sight, while the list stays where it was", async ({ page }) => {
  await start(page, "nour");
  await page.click("#menu-button");
  await menuActive(page);
  await expect.poll(() => page.locator(".menu-dish").count()).toBeGreaterThan(20);
  await page.waitForTimeout(800);
  await page.evaluate(() => (document.querySelector(".menu-results").scrollTop = 900));
  await page.waitForTimeout(600);
  const seen = await page.evaluate(() => {
    const view = document.querySelector(".menu-results").getBoundingClientRect();
    const row = [...document.querySelectorAll(".menu-dish")].find((item) => item.getBoundingClientRect().top > view.top + view.height / 2);
    const scroll = document.querySelector(".menu-results").scrollTop;
    const from = row.getBoundingClientRect().top;
    const id = row.dataset.id;
    row.querySelector(".menu-dish-fav").click();
    const moved = document.querySelector(`.menu-dish[data-id="${id}"]`);
    const [glide] = moved.getAnimations();
    if (!glide) return null;
    glide.pause();
    const at = (part) => {
      glide.currentTime = glide.effect.getComputedTiming().duration * part;
      return moved.getBoundingClientRect();
    };
    const early = at(0.25);
    return { from, earlyTop: early.top, earlyBottom: early.bottom, viewTop: view.top, scrolled: document.querySelector(".menu-results").scrollTop - scroll };
  });
  expect(seen).not.toBeNull();
  // A quarter of the way it is on its way up, still in sight: not gone in one jump
  expect(seen.earlyTop).toBeLessThan(seen.from - 10);
  expect(seen.earlyBottom).toBeGreaterThan(seen.viewTop + 20);
  expect(Math.abs(seen.scrolled)).toBeLessThan(2);
});
