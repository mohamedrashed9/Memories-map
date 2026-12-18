// tests/ui/polish.spec.js
// The small things that were wrong on the phone and are kept right here: the popup of a day, the home title card, the
// Memories Map bar and the buttons of its popup, the share button of the photos on the very first tap, the heart game's
// fading ground and its result line, and the editor of a memory opening at once.

const { test } = require("@playwright/test");
const { openHeartGame, start, openApp, signIn, goTo, box, serverChat, serverDoc, expect, withModule } = require("./helpers");

const centre = (rect) => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });

/** Stands in for the app's photos (not in the test folder): every photo is a plain picture of a real size. */
async function stubPhotos(page) {
  await page.route("**/images/photos/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#c46"/></svg>',
    }),
  );
}

// ---------- The home title card ----------

test("the home title card has no Our Map line, writes Moments in the font of every title, and is short", async ({ page }) => {
  await start(page, "nour");
  await expect(page.locator(".map-head")).not.toContainText("Our Map");
  await expect(page.locator(".map-head .page-eyebrow")).toHaveCount(0);
  await expect(page.locator(".map-head h2")).toHaveText("Moments");
  const style = (selector) => page.locator(selector).first().evaluate((el) => ({ font: getComputedStyle(el).fontFamily, size: getComputedStyle(el).fontSize }));
  const home = await style(".map-head h2");
  await goTo(page, "story");
  const story = await style('.page[data-page="story"] h2');
  expect(home).toEqual(story);
  await goTo(page, "home");
  const head = await box(page, ".map-head");
  expect(head.height).toBeLessThan(118);
  // The title's text sits between the heart and the summary line with little room around it
  const heart = await box(page, "#secret-heart .page-ornament");
  const title = await box(page, ".map-head h2");
  const summary = await box(page, "#plan-summary");
  expect(title.y - (heart.y + heart.height)).toBeLessThan(10);
  expect(summary.y - (title.y + title.height)).toBeLessThan(10);
  expect(page.errors).toEqual([]);
});

// ---------- Memories Map ----------

test("the gold bar is three equal parts and each one is centred in its own part", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  // The page slides in from the side first
  await page.waitForTimeout(500);
  const bar = await box(page, "#wedding-countdown");
  const third = bar.width / 3;
  const name = centre(await box(page, "#countdown-title"));
  const clock = centre(await box(page, ".countdown-clock"));
  const days = centre(await box(page, ".countdown-days"));
  // Right to left: the name in the right third, the clock in the middle, the days in the left
  expect(Math.abs(name.x - (bar.x + bar.width - third / 2))).toBeLessThan(3);
  expect(Math.abs(clock.x - (bar.x + bar.width / 2))).toBeLessThan(3);
  expect(Math.abs(days.x - (bar.x + third / 2))).toBeLessThan(3);
  // And each one level with the middle of the bar
  const middle = bar.y + bar.height / 2;
  for (const part of [name, clock, days]) expect(Math.abs(part.y - middle)).toBeLessThan(4);
});

test("the popup of a day keeps its title and date high, and a long name never pushes the bar apart", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await page.locator(".moment").first().click();
  await expect(page.locator(".moment-caption")).toBeVisible();
  await page.waitForTimeout(500);
  const sheet = await box(page, "#sheet");
  const caption = await box(page, ".moment-caption");
  const date = await box(page, ".moment-date");
  expect(caption.y - sheet.y).toBeLessThan(76);
  expect(sheet.y + sheet.height - (date.y + date.height)).toBeLessThan(38);
});

test("the add button of the Memories Map popup is green like the other add buttons, and the save one is ringed", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  const look = () => page.locator("#sheet .plan-save").evaluate((el) => ({ background: getComputedStyle(el).backgroundColor, ring: getComputedStyle(el).boxShadow }));
  await page.click("#story-add");
  await expect(page.locator("#sheet .plan-save")).toBeVisible();
  const add = await look();
  expect(add.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(add.ring).not.toBe("none");
  await page.keyboard.press("Escape");
  await expect(page.locator("#sheet")).toBeHidden();
  // The save of a moment being changed stays the gold edit button
  await page.locator(".moment").first().focus();
  await page.keyboard.press("ContextMenu");
  await page.click(".story-menu-edit");
  await expect(page.locator("#sheet .plan-save.is-edit")).toBeVisible();
  const save = await look();
  expect(save.ring).not.toBe("none");
  expect(save.background).not.toBe(add.background);
});

// ---------- The share button of the photos ----------

test("the share button of the photos sends on the very first touch, from every way of getting there, once", async ({ page }) => {
  await stubPhotos(page);
  await start(page, "nour");
  // By touch, the way it happens on the phone: the tab first, then the button
  await page.locator('.tab[data-tab="memories"]').tap();
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
  await page.locator("#album-share").tap();
  await expect(page.locator("#album-sent")).toHaveClass(/is-shown/);
  await page.waitForTimeout(900);
  // One tap, one message: the pointer and the click that follows it never send twice
  expect(await serverChat(page)).toHaveLength(1);
  // Sending opens the chat; back to the photos, and after throwing the top one aside, the next tap sends too
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  await goTo(page, "memories");
  await page.waitForTimeout(1500);
  const top = await box(page, "#album-pile .swipe-card:last-child");
  await page.mouse.move(top.x + top.width / 2, top.y + top.height / 2);
  await page.mouse.down();
  await page.mouse.move(top.x + top.width / 2 + 160, top.y + top.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  await page.locator("#album-share").tap();
  await expect.poll(async () => (await serverChat(page)).length).toBe(2);
  // A click that comes alone (the keyboard, or a phone that sends no pointer events) still sends
  await goTo(page, "memories");
  await page.waitForTimeout(1500);
  await page.locator("#album-share").evaluate((button) => button.click());
  await expect.poll(async () => (await serverChat(page)).length).toBe(3);
  expect(page.errors).toEqual([]);
});

test("a photo opened by a touch stays open, and its share button sends on the first touch", async ({ page }) => {
  await stubPhotos(page);
  await start(page, "nour");
  await page.locator('.tab[data-tab="memories"]').tap();
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
  await page.waitForTimeout(400);
  // Touch near the edge of the photo, where the opened photo may not reach: the opening tap's own click must not close it
  const card = await box(page, "#album-pile .swipe-card:last-child");
  await page.touchscreen.tap(card.x + 8, card.y + card.height / 2);
  await expect(page.locator("#lightbox-image")).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page.locator("#lightbox")).toHaveClass(/is-open/);
  await page.locator("#lightbox-share").tap();
  await expect(page.locator("#lightbox-sent")).toHaveClass(/is-shown/);
  await page.waitForTimeout(900);
  expect(await serverChat(page)).toHaveLength(1);
  // The chat opens on what was sent, and the viewer is gone
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  await expect(page.locator("#lightbox")).toBeHidden();
});

// ---------- The heart game ----------

test("the ground of the heart game melts away softly instead of cutting the hearts off in a line", async ({ page }) => {
  await start(page, "nour");
  await openHeartGame(page);
  await page.locator(".game-start").click();
  await expect(page.locator(".game-field")).toBeVisible();
  const mask = await page.locator(".game-field").evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage);
  expect(mask).toContain("linear-gradient");
  expect(mask).toContain("rgba(0, 0, 0, 0)");
});

test("the result line is exactly between the house and the play button, and says وقعت قلب", async ({ page }) => {
  await start(page, "nour");
  await openHeartGame(page);
  await page.locator(".game-start").click();
  await expect(page.locator(".game-box--start.is-after-loss")).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(500);
  await expect(page.locator(".game-result")).toHaveText("وقعت قلب ورجعتي لأول طوبة في الصف ده");
  const house = await box(page, ".game-house-card");
  const result = await box(page, ".game-result");
  const button = await box(page, ".game-start");
  const above = result.y - (house.y + house.height);
  const below = button.y - (result.y + result.height);
  expect(above).toBeGreaterThan(8);
  expect(Math.abs(above - below)).toBeLessThan(3);
  // The house itself keeps the middle between the title and the button
  const head = await box(page, ".game-head");
  const roomAbove = house.y - (head.y + head.height);
  const roomBelow = button.y - (house.y + house.height);
  expect(roomAbove).toBeGreaterThan(20);
  expect(roomBelow).toBeGreaterThan(20);
});

test("for Adam the line says وقعت قلب too", async ({ page }) => {
  await start(page, "adam");
  await openHeartGame(page);
  await page.locator(".game-start").click();
  await expect(page.locator(".game-box--start.is-after-loss")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".game-result")).toHaveText("وقعت قلب ورجعت لأول طوبة في الصف ده");
});

// ---------- The editor of a memory ----------

const seedMemory = (page) =>
  page.evaluate(() => window.__fb.set("shared/memories", { items: { m0: { id: "m0", text: "أول خروجة", date: "", kind: "outing", at: 1 } } }));

test("the pencil over a memory opens its editor at once, and Back closes just the editor", async ({ page }) => {
  await start(page, "nour");
  await seedMemory(page);
  await expect(page.locator(".map-pin")).toHaveCount(2);
  const depthBefore = await page.evaluate(() => history.state?.depth ?? 0);
  await page.locator(".map-pin--planned").click();
  await expect(page.locator(".pin-action--edit")).toBeVisible();
  // Timed inside the page, from the press of the pencil to the editor being open (the old way waited for the history
  // to move first, about a third of a second on the phone)
  const opened = await page.evaluate(async () => {
    const startedAt = performance.now();
    document.querySelector(".pin-action--edit").click();
    while (!document.getElementById("sheet").open) await new Promise((resolve) => requestAnimationFrame(resolve));
    return performance.now() - startedAt;
  });
  expect(opened).toBeLessThan(60);
  await expect(page.locator(".plan-editor textarea")).toHaveValue("أول خروجة");
  await expect(page.locator(".pin-actions")).toHaveCount(0);
  // One step of history for the editor, and none left over when it closes
  expect(await page.evaluate(() => history.state?.depth ?? 0)).toBe(depthBefore + 1);
  await page.goBack();
  await expect(page.locator("#sheet")).toBeHidden();
  expect(await page.evaluate(() => history.state?.depth ?? 0)).toBe(depthBefore);
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
});

test("saving a memory from the editor opened with the pencil changes it and leaves no extra step", async ({ page }) => {
  await start(page, "nour");
  await seedMemory(page);
  const depthBefore = await page.evaluate(() => history.state?.depth ?? 0);
  await page.locator(".map-pin--planned").click();
  await page.locator(".pin-action--edit").click();
  await page.locator(".plan-editor textarea").fill("أول خروجة اتعدلت");
  await page.locator("#sheet .plan-save").click();
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(page.locator(".map-pin-label", { hasText: "اتعدلت" })).toBeVisible();
  // Closing the sheet steps history back, which the browser finishes a moment later
  await expect.poll(() => page.evaluate(() => history.state?.depth ?? 0)).toBe(depthBefore);
  expect(page.errors).toEqual([]);
});

// ---------- One copy of every script ----------

test("every script of the app is loaded once, under one version (two versions make two copies that both answer a tap)", async ({ page }) => {
  const loaded = new Map();
  page.on("request", (request) => {
    const match = request.url().match(/\/js\/([\w.-]+\.js)(?:\?v=([\w-]+))?/);
    if (!match) return;
    if (!loaded.has(match[1])) loaded.set(match[1], new Set());
    loaded.get(match[1]).add(match[2] ?? "");
  });
  await openApp(page);
  await signIn(page, "nour");
  for (const name of ["story", "chat", "memories", "letters", "home"]) await goTo(page, name);
  await page.waitForTimeout(500);
  // Run `node scripts/stamp-versions.js` after editing a script to give them all the same version
  const twice = [...loaded].filter(([, versions]) => versions.size > 1).map(([name, versions]) => `${name}: ${[...versions].join(" / ")}`);
  expect(twice).toEqual([]);
});

test("a popup opened while the last one is still closing gets its own Back step, and Back closes just it", async ({ page }) => {
  await start(page, "nour");
  const depth = () => page.evaluate(() => history.state?.depth ?? 0);
  const before = await depth();
  await withModule(page, "sheet.js", (sheet) => {
    const first = document.createElement("p");
    first.textContent = "الأولى";
    sheet.openSheet({ content: first });
  });
  await expect(page.locator("#sheet")).toBeVisible();
  // The first one is dismissed (Back), and the second opens before its closing has finished
  await page.evaluate(() => history.back());
  await page.waitForTimeout(60);
  await withModule(page, "sheet.js", (sheet) => {
    const second = document.createElement("p");
    second.className = "second-popup";
    second.textContent = "التانية";
    sheet.openSheet({ content: second });
  });
  await page.waitForTimeout(600);
  await expect(page.locator("#sheet .second-popup")).toBeVisible();
  await expect.poll(depth).toBe(before + 1);
  await page.goBack();
  await expect(page.locator("#sheet")).toBeHidden();
  await expect.poll(depth).toBe(before);
  expect(page.errors).toEqual([]);
});

test("a popup opened while the last one closes by its X takes over its Back step: one step, and Back closes just it", async ({ page }) => {
  await start(page, "nour");
  const depth = () => page.evaluate(() => history.state?.depth ?? 0);
  const before = await depth();
  await withModule(page, "sheet.js", (sheet) => sheet.openSheet({ content: document.createElement("p") }));
  await expect(page.locator("#sheet")).toBeVisible();
  await withModule(page, "sheet.js", (sheet) => {
    sheet.closeSheet();
    const second = document.createElement("p");
    second.className = "second-popup";
    second.textContent = "التانية";
    sheet.openSheet({ content: second });
  });
  await page.waitForTimeout(600);
  await expect(page.locator("#sheet .second-popup")).toBeVisible();
  await expect.poll(depth).toBe(before + 1);
  await page.goBack();
  await expect(page.locator("#sheet")).toBeHidden();
  await expect.poll(depth).toBe(before);
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
});
