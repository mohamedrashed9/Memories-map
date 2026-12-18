// The admin's (Adam's) section locks: a padlock button under the sound button on the home page opens a popup with a
// switch per section. They open and close those parts for Nour (fields of shared/story), and the wedding date plays
// no part.

const { test } = require("@playwright/test");
const { openHeartGame, start, goTo, serverDoc, expect } = require("./helpers");

const giftTab = '.tab[data-tab="scratch"]';

const openLocks = async (page) => {
  await page.click("#locks-toggle");
  await expect(page.locator("#sheet .admin-switch")).toHaveCount(11);
};

test("the admin's locks button sits under the sound button and opens a popup with a switch per section", async ({ page }) => {
  await start(page, "adam");
  const sound = await page.locator("#sound-toggle").boundingBox();
  const locks = await page.locator("#locks-toggle").boundingBox();
  expect(locks.x).toBe(sound.x);
  expect(locks.y).toBeGreaterThanOrEqual(sound.y + sound.height);
  await expect(page.locator("#locks-toggle")).toHaveText("");
  await openLocks(page);
  await page.locator("#sheet-close").click();
  await goTo(page, "story");
  await expect(page.locator("#locks-toggle")).toBeHidden();
});

test("the locks never show for Nour", async ({ page }) => {
  await start(page, "nour");
  await expect(page.locator("#locks-toggle")).toBeHidden();
});

for (const [button, field] of [["#gift-switch", "giftsOpen"], ["#menu-switch", "menuOpen"]]) {
  test(`opening and closing from the admin saves ${field} in shared/story`, async ({ page }) => {
    await start(page, "adam");
    await openLocks(page);
    await expect(page.locator(button)).toHaveAttribute("aria-pressed", "false");
    await page.click(button);
    await expect(page.locator(button)).toHaveAttribute("aria-pressed", "true");
    expect((await serverDoc(page, "shared/story"))[field]).toBe(true);
    await page.click(button);
    await expect(page.locator(button)).toHaveAttribute("aria-pressed", "false");
    expect((await serverDoc(page, "shared/story"))[field]).toBe(false);
  });
}

test("Nour's gift tab opens and closes live with the switch, and closing sends her home", async ({ page }) => {
  await start(page, "nour");
  await expect(page.locator(giftTab)).toHaveAttribute("data-locked", "");
  await page.evaluate(() => window.__fb.set("shared/story", { giftsOpen: true }));
  await expect(page.locator(giftTab)).not.toHaveAttribute("data-locked", "");
  await page.click(giftTab);
  await expect(page.locator('.page[data-page="scratch"]')).toHaveClass(/is-active/);
  await page.evaluate(() => window.__fb.set("shared/story", { giftsOpen: false }));
  await expect(page.locator(giftTab)).toHaveAttribute("data-locked", "");
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
});

for (const [name, field] of [["story", "storyOpen"], ["chat", "chatOpen"], ["memories", "photosOpen"]]) {
  test(`closing ${name} locks its button for Nour and sends her home`, async ({ page }) => {
    await start(page, "nour");
    const tab = page.locator(`.tab[data-tab="${name}"]`);
    await expect(tab).not.toHaveAttribute("data-locked", "");
    await goTo(page, name);
    await page.evaluate((f) => window.__fb.set("shared/story", { [f]: false }), field);
    await expect(tab).toHaveAttribute("data-locked", "");
    await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
    await tab.click();
    await expect(page.locator("#tab-lock-bubble")).toHaveClass(/is-visible/);
    await expect(page.locator(`.page[data-page="${name}"]`)).not.toHaveClass(/is-active/);
    await page.evaluate((f) => window.__fb.set("shared/story", { [f]: true }), field);
    await expect(tab).not.toHaveAttribute("data-locked", "");
    expect(page.errors).toEqual([]);
  });
}

test("a closed game and closed letters say so instead of opening", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate(() => window.__fb.set("shared/story", { gameOpen: false, lettersOpen: false }));
  await openHeartGame(page);
  await expect(page.locator("#tab-lock-bubble")).toContainText("اللعبة مقفولة");
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(page.locator("#game-screen")).toBeHidden();
  await goTo(page, "memories");
  await page.click("#letters-button");
  await expect(page.locator("#tab-lock-bubble")).toContainText("الرسايل مقفولة");
  await expect(page.locator('.page[data-page="letters"]')).not.toHaveClass(/is-active/);
});

test("a locked home stays as it is but its memories cannot be added or changed", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate(() => window.__fb.set("shared/story", { homeOpen: false }));
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
  await page.locator(".map-pin--empty").click();
  await expect(page.locator("#tab-lock-bubble")).toContainText("تعديل الأحداث مقفول");
  await expect(page.locator("#sheet")).toBeHidden();
  await page.evaluate(() => window.__fb.set("shared/story", { homeOpen: true }));
  await page.locator(".map-pin--empty").click();
  await expect(page.locator("#sheet .plan-editor")).toBeVisible();
  expect(page.errors).toEqual([]);
});

test("the admin keeps every section open whatever the locks say", async ({ page }) => {
  await start(page, "adam");
  await openLocks(page);
  for (const id of ["story", "chat", "photos", "letters", "game"]) await page.click(`#${id}-switch`);
  await page.locator("#sheet-close").click();
  await expect(page.locator(".tab[data-locked]")).toHaveCount(0);
  await goTo(page, "story");
});

test("the admin edits the shared menu, and deletes a shared memory into the shared trash", async ({ page }) => {
  await start(page, "adam");
  await page.evaluate(() => {
    window.__fb.set("shared/menu", { seeded: 2, items: { a1: { id: "a1", name: "كشري", cat: "main", kind: "out", place: "", state: "tried", count: 1, lastAt: "", fav: false, at: 1 } } });
    window.__fb.set("shared/memories", { items: { b1: { id: "b1", text: "خروجة", date: new Date().toLocaleDateString("en-CA"), kind: "", at: 1 } } });
  });
  // Dated today, so it is in the month the map opens on
  await expect(page.locator(".map-pin--done").getByText("خروجة", { exact: true })).toBeVisible();
  const { withModule } = require("./helpers");
  await withModule(page, "menu-store.js", (menu) => menu.saveDish({ id: "a1", name: "كشري بالدقة" }));
  await expect.poll(async () => (await serverDoc(page, "shared/menu")).items.a1.name).toBe("كشري بالدقة");
  await withModule(page, "trash-store.js", (trash) => trash.keepPlan({ id: "b1", text: "خروجة", date: "2026-12-01", kind: "", at: 1 }));
  await withModule(page, "plan-store.js", (plans) => plans.deletePlan("b1"));
  await expect.poll(async () => Object.keys((await serverDoc(page, "shared/memories")).items)).toEqual([]);
  expect((await serverDoc(page, "shared/trash")).items.plan_b1).toBeTruthy();
});

test("a wedding date in the past does not open the gift tab", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate(() =>
    window.__fb.set("shared/story", { items: [{ id: "wedding", date: "2020-01-01", title: "السفرية الجاية", text: "", kind: "" }] }),
  );
  await expect(page.locator(".timeline .moment h3")).toHaveText(["السفرية الجاية"]);
  await expect(page.locator(giftTab)).toHaveAttribute("data-locked", "");
});

test("the home map has months to jump between, each holding only its own memories", async ({ page }) => {
  await start(page, "adam");
  const now = new Date();
  const otherIndex = now.getMonth() > 5 ? now.getMonth() - 1 : now.getMonth() + 1;
  await page.evaluate((month) => {
    const day = (d) => `${new Date().getFullYear()}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const items = {};
    for (let index = 1; index <= 10; index += 1) items[`m${index}`] = { id: `m${index}`, text: `خروجة ${index}`, date: day(index), kind: "", at: index };
    window.__fb.set("shared/memories", { items });
  }, otherIndex);
  await expect(page.locator(".home-month")).toHaveCount(12);
  await page.waitForTimeout(1100);
  // It opens on this year and this month
  await expect(page.locator("#home-year")).toHaveText(String(now.getFullYear()));
  await expect(page.locator(".home-month").nth(now.getMonth())).toHaveAttribute("aria-checked", "true");
  // Closed, the strip is a tab with that month; a tap opens it, and a tap on another month runs the map there
  await page.click("#home-months");
  const other = page.locator(".home-month").nth(otherIndex);
  await other.click();
  await expect(other).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".clouds")).toHaveCount(0);
  // The map holds that month only (its ten memories), and scrolling to its end stays in it
  await expect(page.locator(".map-pin--done")).toHaveCount(10);
  await page.locator(".map-scroller").evaluate((element) => (element.scrollTop = element.scrollHeight));
  await page.waitForTimeout(500);
  await expect(other).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".map-pin--done")).toHaveCount(10);
  // The end of the month still has something on it, never an empty screen
  await expect(page.locator(".map-pin--empty")).toBeInViewport();
  // The strip closes once the map has turned to the month; opened again, another year comes from the bump under it:
  // the picked year opens on its January
  await expect(page.locator("#home-months")).not.toHaveClass(/is-open/);
  await page.click("#home-months");
  await page.click("#home-year");
  await expect(page.locator(".year-choice")).not.toHaveCount(0);
  await page.locator(".year-choice").first().click();
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(page.locator(".home-month").first()).toHaveAttribute("aria-checked", "true");
  // A touch on the map puts the months away
  await expect(page.locator(".clouds")).toHaveCount(0);
  await page.locator(".map-scroller").dispatchEvent("pointerdown");
  await expect(page.locator("#home-year")).toBeHidden();
});
