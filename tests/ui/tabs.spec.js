// tests/ui/tabs.spec.js
// The tab bar and moving between pages: the circle under the current one, no swiping between pages, the title cards all
// at the same height, and Back stepping up towards home.

const { test } = require("@playwright/test");
const { openHeartGame, start, goTo, box, drag, expect } = require("./helpers");

test("the tab bar reads from right to left: Memories Map, the chat, home, the photos, today's gift", async ({ page }) => {
  await start(page, "adam");
  const tabs = await page.locator(".tab[data-tab]").evaluateAll((all) => all.map((tab) => ({ name: tab.dataset.tab, x: tab.getBoundingClientRect().x })));
  const rightToLeft = tabs.sort((a, b) => b.x - a.x).map((tab) => tab.name);
  expect(rightToLeft).toEqual(["story", "chat", "home", "memories", "scratch"]);
  // Memories Map carries the list icon Our World had
  await expect(page.locator('.tab[data-tab="story"] .tab-icon')).toHaveClass(/tab-icon--mirror/);
  await expect(page.locator('.tab[data-tab="story"] .tab-icon circle')).toHaveCount(3);
});

test("Our World, Our Day and the budget are gone from the app", async ({ page }) => {
  await start(page, "adam");
  for (const name of ["world", "day", "budget", "budget-list"]) {
    await expect(page.locator(`.page[data-page="${name}"]`)).toHaveCount(0);
    await expect(page.locator(`.tab[data-tab="${name}"]`)).toHaveCount(0);
  }
  await page.click("#locks-toggle");
  await expect(page.locator("#sheet .admin-switch").first()).toBeVisible();
  await expect(page.locator("#day-switch")).toHaveCount(0);
  await expect(page.locator("#budget-switch")).toHaveCount(0);
  expect(page.errors).toEqual([]);
});

for (const [tab, button, opened] of [
  ["story", "#year-button", "year"],
  ["memories", "#letters-button", "letters"],
  ["scratch", "#jar-button", "jar"],
]) {
  test(`the ${tab} tab's top-right button opens ${opened} in the back arrow's place, and Back returns to ${tab}`, async ({ page }) => {
    await start(page, "adam");
    await page.click(`.tab[data-tab="${tab}"]`);
    await expect(page.locator(`.page[data-page="${tab}"]`)).toHaveClass(/is-active/);
    await expect(page.locator(`.page[data-page="${tab}"] .page-back`)).toHaveCount(0);
    await page.waitForTimeout(400);
    const corner = await box(page, button);
    const screen = page.viewportSize();
    expect(corner.x + corner.width / 2).toBeGreaterThan(screen.width / 2);
    expect(corner.y).toBeLessThan(120);
    await page.click(button);
    await expect(page.locator(`.page[data-page="${opened}"]`)).toHaveClass(/is-active/);
    // The tab of the page it was opened from stays lit
    await expect(page.locator(`.tab[data-tab="${tab}"]`)).toHaveClass(/is-current/);
    await page.goBack();
    await expect(page.locator(`.page[data-page="${tab}"]`)).toHaveClass(/is-active/);
    await page.click(button);
    await expect(page.locator(`.page[data-page="${opened}"]`)).toHaveClass(/is-active/);
    await page.click(`.page[data-page="${opened}"] .page-back`);
    await expect(page.locator(`.page[data-page="${tab}"]`)).toHaveClass(/is-active/);
  });
}

test("today's gift: the coupons button sits under the scratch card", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "scratch");
  await page.waitForTimeout(400);
  const card = await box(page, "#scratch-card");
  const wallet = await box(page, "#wallet-button");
  expect(wallet.y).toBeGreaterThan(card.y + card.height);
  expect(Math.abs(wallet.x + wallet.width / 2 - (card.x + card.width / 2))).toBeLessThan(2);
});

test("tapping a tab opens its page and lights that tab", async ({ page }) => {
  await start(page, "adam");
  for (const name of ["story", "memories", "scratch", "home"]) {
    await page.click(`.tab[data-tab="${name}"]`);
    await expect(page.locator(`.page[data-page="${name}"]`)).toHaveClass(/is-active/);
    await expect(page.locator(`.tab[data-tab="${name}"]`)).toHaveClass(/is-current/);
  }
});

test("the chat tab opens the chat without a tab bar, and its back button returns to the page before", async ({ page }) => {
  await start(page, "nour");
  await page.click('.tab[data-tab="chat"]');
  // The tab lights up first, then the chat opens
  await expect(page.locator('.tab[data-tab="chat"]')).toHaveClass(/is-current/);
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  await expect(page.locator(".tab-bar")).toBeHidden();
  await page.click("#chat-back");
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
  await expect(page.locator(".tab-bar")).toBeVisible();
});

test("Back from the chat (the phone's or its X) returns to the page it was opened from, one step at a time", async ({ page }) => {
  await start(page, "nour");
  await page.click('.tab[data-tab="memories"]');
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
  await page.click('.tab[data-tab="chat"]');
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  await page.goBack();
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
  await expect(page.locator('.tab[data-tab="memories"]')).toHaveClass(/is-current/);
  await expect(page.locator(".tab-bar")).toBeVisible();
  await page.click('.tab[data-tab="chat"]');
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  await page.click("#chat-back");
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
  // One more Back: home
  await page.goBack();
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
});

test("Back steps up towards home, never back along the way she came, and Back on home leaves the app", async ({ page }) => {
  await start(page, "nour");
  const active = (name) => expect(page.locator(`.page[data-page="${name}"]`)).toHaveClass(/is-active/);
  // home → photos → Memories Map: Back goes straight from Memories Map to home (photos is skipped)
  await page.click('.tab[data-tab="memories"]');
  await active("memories");
  await page.click('.tab[data-tab="story"]');
  await active("story");
  await page.goBack();
  await active("home");
  expect(await page.evaluate(() => history.state?.depth)).toBe(0);
  // From Our Year: Back to Memories Map, then home
  await page.click('.tab[data-tab="story"]');
  await page.click("#year-button");
  await active("year");
  await page.goBack();
  await active("story");
  await page.goBack();
  await active("home");
  expect(await page.evaluate(() => history.state?.depth)).toBe(0);
});

test("Back from the coupons returns to today's gift on the same page, and Back from the game to the games page, one step at a time", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "scratch");
  await page.click("#wallet-button");
  await expect(page.locator("#wallet-panel-coupons")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#wallet-panel-today")).toBeVisible();
  await expect(page.locator('.page[data-page="scratch"]')).toHaveClass(/is-active/);
  await goTo(page, "home");
  await openHeartGame(page);
  await expect(page.locator("#game-screen")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#game-screen")).toBeHidden();
  await expect(page.locator('.page[data-page="games"]')).toHaveClass(/is-active/);
  await page.goBack();
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
});

test("the gift tab stays locked for Nour until the admin opens it", async ({ page }) => {
  await start(page, "nour");
  await expect(page.locator('.tab[data-tab="scratch"]')).toHaveAttribute("data-locked", "");
});

test("the gift tab is open for the admin", async ({ page }) => {
  await start(page, "adam");
  await expect(page.locator('.tab[data-tab="scratch"]')).not.toHaveAttribute("data-locked", "");
});

test("a sideways swipe never changes the page: the tabs change only by a tap", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "memories");
  await page.waitForTimeout(400);
  const screen = page.viewportSize();
  const y = screen.height * 0.8;
  await drag(page, { x: screen.width * 0.3, y }, { x: screen.width * 0.8, y });
  await drag(page, { x: screen.width * 0.8, y }, { x: screen.width * 0.2, y });
  await page.waitForTimeout(400);
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
  await goTo(page, "chat");
  await page.waitForTimeout(400);
  await drag(page, { x: screen.width * 0.8, y: screen.height * 0.5 }, { x: screen.width * 0.2, y: screen.height * 0.5 });
  await page.waitForTimeout(400);
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
});

test("every page's title card sits at the same height, the home map included", async ({ page }) => {
  await start(page, "adam");
  // The app's entrance after the cover (a short zoom) is over before measuring
  await page.waitForTimeout(1100);
  const tops = {};
  for (const name of ["home", "memories", "story", "chat", "scratch"]) {
    await goTo(page, name);
    await page.waitForTimeout(400);
    tops[name] = Math.round((await box(page, `.page[data-page="${name}"] header`)).y);
  }
  expect(new Set(Object.values(tops)).size, JSON.stringify(tops)).toBe(1);
});

/** A real finger swipe (touch events), `ms` long, from one point to another, in `steps` moves (fewer is a flick). */
async function touchSwipe(page, from, to, ms, steps = 10) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(ms / steps);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("on the home map a finger pans the map every way, sideways too, and the page stays", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "home");
  await page.waitForTimeout(600);
  const scroller = page.locator(".map-scroller");
  const left = () => scroller.evaluate((element) => element.scrollLeft);
  const top = () => scroller.evaluate((element) => element.scrollTop);
  const screen = page.viewportSize();
  const topBefore = await top();
  const leftBefore = await left();
  await touchSwipe(page, { x: screen.width * 0.6, y: screen.height * 0.7 }, { x: screen.width * 0.45, y: screen.height * 0.5 }, 900);
  expect(Math.abs((await top()) - topBefore)).toBeGreaterThan(30);
  expect(Math.abs((await left()) - leftBefore)).toBeGreaterThan(10);
  await page.waitForTimeout(1500);
  const leftThen = await left();
  const y = screen.height * 0.75;
  await touchSwipe(page, { x: screen.width * 0.3, y }, { x: screen.width * 0.75, y }, 900);
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
  expect(Math.abs((await left()) - leftThen)).toBeGreaterThan(30);
});

test("on the photos page a swipe on the photo throws it, and a swipe beside it changes nothing", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "memories");
  await page.waitForTimeout(600);
  const pile = await page.locator("#album-pile").boundingBox();
  const topCard = () => page.evaluate(() => document.querySelector("#album-pile .swipe-card:not(.is-thrown):last-child")?.outerHTML);
  const first = await topCard();
  const middle = pile.y + pile.height / 2;
  await touchSwipe(page, { x: pile.x + pile.width * 0.8, y: middle }, { x: pile.x + pile.width * 0.1, y: middle }, 150);
  await expect.poll(topCard).not.toBe(first);
  const screen = page.viewportSize();
  const below = Math.min(screen.height - 100, pile.y + pile.height + 20);
  await touchSwipe(page, { x: screen.width * 0.8, y: below }, { x: screen.width * 0.2, y: below }, 150);
  await page.waitForTimeout(400);
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
});

test("the games open from the button at the top of home, as a page of their own", async ({ page }) => {
  await start(page, "adam");
  await page.waitForTimeout(400);
  await page.click("#game-button");
  await expect(page.locator('.page[data-page="games"]')).toHaveClass(/is-active/);
  await expect(page.locator('.tab[data-tab="home"]')).toHaveClass(/is-current/);
  await page.locator('.page[data-page="games"] .page-back').click();
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
});

test("the chat's top right button is a back arrow, not an X", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "chat");
  await expect(page.locator("#chat-back")).toHaveClass(/page-back/);
  const back = await box(page, "#chat-back");
  expect(back.x).toBeGreaterThan(page.viewportSize().width / 2);
});
