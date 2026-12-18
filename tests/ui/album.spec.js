// tests/ui/album.spec.js
// Through My Eyes: photos added from the phone, the album grid, and deleting any photo (the two of them only).

const { test } = require("@playwright/test");
const { start, goTo, box, serverDoc, serverChat, expect } = require("./helpers");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function addPhoto(page) {
  await page.setInputFiles("#album-add-input", { name: "a.png", mimeType: "image/png", buffer: png });
  await page.click(".album-add-sheet .is-green");
}

test("a photo is added from the gallery, shown in the album with no who-added circle, and can be deleted", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "memories");
  await page.click('#album-tabs [data-mode="album"]');
  await expect(page.locator("#album-add")).toBeVisible();
  const before = await page.locator(".album-tile").count();
  await addPhoto(page);
  await expect(page.locator(".album-tile")).toHaveCount(before + 1);
  await expect(page.locator(".album-tile .album-badge")).toHaveCount(0);
  await page.locator(".album-tile").first().click();
  await expect(page.locator("#lightbox-info")).toContainText("آدم");
  await expect(page.locator("#lightbox-delete")).toBeVisible();
  await page.click("#lightbox-delete");
  await page.locator(".confirm-actions .is-delete").click();
  await expect(page.locator(".album-tile")).toHaveCount(before);
  expect(page.errors).toEqual([]);
});

test("the pile has only the send button; the album has the + alone in the middle and the trash in the top-right corner", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "memories");
  const letters = page.locator("#letters-button");
  await expect(page.locator("#album-share")).toBeVisible();
  await expect(page.locator("#album-add")).toBeHidden();
  await expect(page.locator('[data-trash="photo"]')).toBeHidden();
  await expect(letters).toBeVisible();
  await page.click('#album-tabs [data-mode="album"]');
  await expect(page.locator("#album-share")).toBeHidden();
  // The trash takes the letters button's corner, round like it
  await expect(letters).toBeHidden();
  const trash = page.locator('[data-trash="photo"]');
  await expect(trash).toBeVisible();
  await expect(trash).toHaveClass(/corner-button/);
  await expect
    .poll(async () => {
      const add = await box(page, "#album-add");
      const corner = await box(page, '[data-trash="photo"]');
      const screen = page.viewportSize();
      return [Math.abs(add.x + add.width / 2 - screen.width / 2) < 2, corner.x > screen.width / 2, corner.y < 100];
    })
    .toEqual([true, true, true]);
});

test("a bundled photo is deleted from the viewer, stays out after a reload, and comes back from the trash", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "memories");
  await page.click('#album-tabs [data-mode="album"]');
  const total = await page.locator(".album-tile").count();
  await page.locator(".album-tile").first().click();
  await page.click("#lightbox-delete");
  await page.locator(".confirm-actions .is-delete").click();
  await page.click('#album-tabs [data-mode="album"]');
  await expect(page.locator(".album-tile")).toHaveCount(total - 1);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("photos-hidden"))).length)).toBe(1);
  await page.click('[data-trash="photo"]');
  await expect(page.locator(".trash-item")).toHaveCount(1);
  await page.locator(".trash-action--restore").click();
  await expect(page.locator(".trash-empty")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".album-tile")).toHaveCount(total);
  expect(page.errors).toEqual([]);
});

test("the chat's photo button asks where from, the album picker sends a photo, and the album keeps to its own photos", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate(() => {
    const from = "adam@example.com";
    window.__fb.set("shared/chat/messages/zp1", { from, text: "", image: "images/photos/002.jpg", ratio: 1, at: { __time: Date.now() } });
  });
  await goTo(page, "chat");
  await page.click("#chat-attach");
  await expect(page.locator(".attach-choice")).toHaveCount(2);
  await page.locator(".attach-choice", { hasText: "من ألبوم الصور" }).click();
  await expect(page.locator(".chat-album-picker .album-tile").first()).toBeVisible();
  await page.locator(".chat-album-picker .album-tile .album-check").first().click();
  await page.locator(".chat-album-send").click();
  await expect(page.locator(".chat-bubble.is-mine .chat-photo")).toHaveCount(1);
  await goTo(page, "memories");
  await page.click('#album-tabs [data-mode="album"]');
  // The chat's photos stay in the chat: the album has no filters and only its own photos
  await expect(page.locator("#album-filters")).toHaveCount(0);
});

test("a new food memory can also go into the menu as a dish, and the switch shows only for food", async ({ page }) => {
  await start(page, "nour");
  await page.click(".map-pin--empty");
  await expect(page.locator(".plan-menu-toggle")).toBeHidden();
  await page.fill(".plan-editor textarea", "عشا حلو");
  await page.click('.plan-kind[data-kind="food"]');
  await expect(page.locator(".plan-menu-toggle")).toBeVisible();
  await page.locator(".plan-menu-toggle .add-switch").check();
  await page.click(".plan-save");
  await page.click("#menu-button");
  await expect(page.locator(".menu-dish-name", { hasText: "عشا حلو" })).toHaveCount(1);
});

test("the sound button sits under the theme button on the home page only, and turns the sounds off and on", async ({ page }) => {
  await start(page, "nour");
  const theme = await box(page, "#theme-toggle");
  const sound = await box(page, "#sound-toggle");
  expect(Math.abs(sound.x - theme.x)).toBeLessThan(2);
  expect(Math.round(sound.y - (theme.y + theme.height))).toBe(10);
  await page.click("#sound-toggle");
  await expect(page.locator("#sound-toggle")).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => localStorage.getItem("sound-muted"))).toBe("1");
  await goTo(page, "chat");
  await expect(page.locator("#sound-toggle")).toBeHidden();
});

test("a deleted photo waits in the trash, and the admin can bring it back for everyone", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "memories");
  await addPhoto(page);
  await page.click('#album-tabs [data-mode="album"]');
  const before = await page.locator(".album-tile").count();
  await page.locator(".album-tile").first().click();
  await page.click("#lightbox-delete");
  await page.locator(".confirm-actions .is-delete").click();
  await expect(page.locator(".album-tile")).toHaveCount(before - 1);
  await page.click('[data-trash="photo"]');
  await expect(page.locator(".trash-item")).toHaveCount(1);
  await page.locator(".trash-action--restore").click();
  await expect(page.locator(".trash-empty")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".album-tile")).toHaveCount(before);
  expect(page.errors).toEqual([]);
});

/** A finger resting on a photo of the grid long enough to start choosing. */
async function longPress(page, tile) {
  const at = await tile.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
}

async function openAlbum(page, who) {
  await start(page, who);
  await goTo(page, "memories");
  await page.click('#album-tabs [data-mode="album"]');
  await expect(page.locator(".album-tile").nth(3)).toBeVisible();
  await page.waitForTimeout(500);
}

test("a long press starts choosing photos, laid out like the phone's gallery, and Cancel stops", async ({ page }) => {
  await openAlbum(page, "nour");
  const tiles = page.locator(".album-tile");
  await longPress(page, tiles.nth(0));
  await expect(page.locator(".album-tile.is-picked")).toHaveCount(1);
  await expect(page.locator("#lightbox")).toBeHidden();
  await expect(page.locator("#pick-count")).toHaveText("1 مختارة");
  await tiles.nth(1).click();
  await tiles.nth(2).click();
  await expect(page.locator("#pick-count")).toHaveText("3 مختارة");
  await tiles.nth(2).click();
  await expect(page.locator(".album-tile.is-picked")).toHaveCount(2);
  await expect(page.locator("#pick-count")).toHaveText("2 مختارة");
  // The title, the switch, the theme button and the tab bar give their places away
  for (const gone of [".tab-bar", "#theme-toggle", "#album-tabs", "#album-add"]) await expect(page.locator(gone)).toBeHidden();
  // On top: Cancel on the left, how many in the middle, choose all on the right
  const cancel = await box(page, "#pick-cancel");
  const count = await box(page, "#pick-count");
  const all = await box(page, "#pick-all");
  expect(cancel.x).toBeLessThan(count.x);
  expect(count.x).toBeLessThan(all.x);
  // A square box in the bottom right corner of every photo, the open-full button in the top left
  const tile = await box(page, ".album-tile");
  const check = await box(page, ".album-tile .album-check");
  const full = await box(page, ".album-tile .album-expand");
  expect(check.x + check.width / 2).toBeGreaterThan(tile.x + tile.width / 2);
  expect(check.y + check.height / 2).toBeGreaterThan(tile.y + tile.height / 2);
  expect(full.x + full.width / 2).toBeLessThan(tile.x + tile.width / 2);
  expect(full.y + full.height / 2).toBeLessThan(tile.y + tile.height / 2);
  expect(await page.locator(".album-tile .album-check").first().evaluate((el) => parseFloat(getComputedStyle(el).borderRadius))).toBeLessThan(12);
  // The bar at the bottom: two pills of one size side by side, send on the right, delete on the left
  const send = await box(page, "#pick-send");
  const remove = await box(page, "#pick-delete");
  expect(Math.abs(send.y - remove.y)).toBeLessThan(1);
  expect(Math.abs(send.width - remove.width)).toBeLessThan(1);
  expect(send.x).toBeGreaterThan(remove.x);
  expect(send.y + send.height).toBeGreaterThan(page.viewportSize().height - 90);
  await expect(page.locator("#pick-send")).toHaveText("ابعتهم في الشات");
  await expect(page.locator("#pick-delete")).toHaveText("امسحهم");
  // Words on the right, the icon on the left
  const icon = await box(page, "#pick-send svg");
  expect(icon.x + icon.width / 2).toBeLessThan(send.x + send.width / 2);
  // The album's trash is not there while choosing
  await expect(page.locator('[data-trash="photo"]')).toBeHidden();
  // The open-full button shows the photo and leaves the choice alone; its X comes back to choosing
  await tiles.nth(3).locator(".album-expand").click();
  await expect(page.locator("#lightbox")).toBeVisible();
  await page.click("#lightbox-close");
  await expect(page.locator("#lightbox")).toBeHidden();
  await expect(page.locator(".album-tile.is-picked")).toHaveCount(2);
  // Choose all, and the same button takes them all off
  const total = await tiles.count();
  await page.click("#pick-all");
  await expect(page.locator(".album-tile.is-picked")).toHaveCount(total);
  await page.click("#pick-all");
  await expect(page.locator(".album-tile.is-picked")).toHaveCount(0);
  await expect(page.locator("#pick-send")).toBeDisabled();
  await page.click("#pick-cancel");
  await expect(page.locator("#pick-send")).toBeHidden();
  await expect(page.locator("#album-add")).toBeVisible();
  await expect(page.locator(".tab-bar")).toBeVisible();
  await expect(page.locator(".album-check").first()).toBeHidden();
  // A tap opens a photo again
  await tiles.nth(0).click();
  await expect(page.locator("#lightbox")).toBeVisible();
  expect(page.errors).toEqual([]);
});

test("a great many chosen photos are sent only after asking", async ({ page }) => {
  await openAlbum(page, "nour");
  await longPress(page, page.locator(".album-tile").nth(0));
  await page.click("#pick-all");
  await page.click("#pick-send");
  await expect(page.locator("#sheet .confirm-actions")).toBeVisible();
  await page.click("#sheet .confirm-actions .pill-button--quiet");
  expect(await serverChat(page)).toEqual([]);
});

test("the chosen photos go to the chat, each as a message, and the chat opens", async ({ page }) => {
  await openAlbum(page, "nour");
  const tiles = page.locator(".album-tile");
  await longPress(page, tiles.nth(0));
  await tiles.nth(1).click();
  await tiles.nth(2).click();
  await page.click("#pick-send");
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  await expect.poll(() => page.evaluate(() => [...window.__fb.store.keys()].filter((key) => key.startsWith("shared/chat/messages/")).length)).toBe(3);
});

test("the chosen photos are deleted together after being asked once", async ({ page }) => {
  await openAlbum(page, "nour");
  const tiles = page.locator(".album-tile");
  const before = await tiles.count();
  await longPress(page, tiles.nth(0));
  await tiles.nth(1).click();
  await tiles.nth(2).click();
  await page.click("#pick-delete");
  await expect(page.locator("#sheet .sheet-title, #sheet h3").first()).toContainText("3 صور");
  // Her buttons talk to the app, which is masculine; the question talks to her
  await expect(page.locator(".confirm-actions .is-delete")).toHaveText("امسحهم");
  await expect(page.locator(".confirm-actions .pill-button--quiet")).toHaveText("لأ، سيبهم");
  await page.locator(".confirm-actions .is-delete").click();
  await expect(tiles).toHaveCount(before - 3);
  await expect(page.locator("#pick-delete")).toBeHidden();
  const gone = await serverDoc(page, "shared/trash");
  expect(Object.keys(gone.photos)).toHaveLength(3);
});

test("Back stops the choosing and stays on the album", async ({ page }) => {
  await openAlbum(page, "nour");
  await longPress(page, page.locator(".album-tile").nth(0));
  await page.goBack();
  await expect(page.locator(".album-tile.is-picked")).toHaveCount(0);
  await expect(page.locator('.page[data-page="memories"]')).toHaveClass(/is-active/);
});

test("the photo viewer has its X on the photo's top left, and two worded pills under it: delete on the right, send on the left", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "memories");
  await page.click('#album-tabs [data-mode="album"]');
  await page.locator(".album-tile").first().click();
  const remove = page.locator("#lightbox-delete");
  const send = page.locator("#lightbox-share");
  await expect(remove).toHaveText("امسحها");
  await expect(send).toHaveText("ابعتها في الشات");
  await expect
    .poll(async () => {
      const photo = await box(page, "#lightbox-image");
      const close = await box(page, "#lightbox-close");
      const a = await box(page, "#lightbox-delete");
      const b = await box(page, "#lightbox-share");
      return [
        close.x > photo.x && close.x + close.width < photo.x + photo.width / 2 && close.y > photo.y && close.y < photo.y + photo.height / 2,
        Math.abs(a.y - b.y) < 1 && Math.abs(a.height - b.height) < 1,
        a.x > b.x,
        a.y > photo.y + photo.height,
      ];
    })
    .toEqual([true, true, true, true]);
  // Words on the right, the icon on the left
  const icon = await box(page, "#lightbox-share svg");
  const sendBox = await box(page, "#lightbox-share");
  expect(icon.x + icon.width / 2).toBeLessThan(sendBox.x + sendBox.width / 2);
});

test("the photo trash is a page titled Deleted: a grid with the days left, two pills at the bottom, and the bottle when empty", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "memories");
  await page.click('#album-tabs [data-mode="album"]');
  await page.locator(".album-tile").first().click();
  await page.click("#lightbox-delete");
  await page.locator(".confirm-actions .is-delete").click();
  await page.click('#album-tabs [data-mode="album"]');
  await page.click('[data-trash="photo"]');
  await expect(page.locator(".trash-page .page-head h2")).toHaveText("Deleted");
  await expect(page.locator(".trash-page .trash-note")).toHaveText("الصور بتفضل هنا 30 يوم قبل ما تتمسح نهائي");
  await expect(page.locator(".trash-grid .trash-tile-days")).toHaveText("باقي 30 يوم");
  // Two pills of one size: restore on the right, delete for good on the left
  const restore = page.locator(".trash-bar .trash-action--restore");
  const remove = page.locator(".trash-bar .trash-action--delete");
  await expect(restore).toHaveText("رجّعها");
  await expect(remove).toHaveText("امسحها نهائي");
  const a = await box(page, ".trash-bar .trash-action--restore");
  const b = await box(page, ".trash-bar .trash-action--delete");
  expect(a.x).toBeGreaterThan(b.x);
  expect(Math.abs(a.width - b.width)).toBeLessThan(1);
  await restore.click();
  // Empty: the bottle and its words
  await expect(page.locator(".trash-empty .trash-art")).toBeVisible();
  await expect(page.locator(".trash-empty b")).toHaveText("لسه مفيش صور محذوفة");
  await expect(page.locator(".trash-empty p")).toHaveText("أي صورة تمسحيها هتستنى هنا 30 يوم قبل ما تتمسح نهائي، وتقدري ترجّعيها في أي وقت");
});
