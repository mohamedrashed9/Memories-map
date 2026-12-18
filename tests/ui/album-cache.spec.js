// tests/ui/album-cache.spec.js
// The added photos are downloaded once and kept on the phone: later only the new and the deleted ones are asked for.

const { test } = require("@playwright/test");
const { start, expect } = require("./helpers");

const SRC = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCnRRRXmn2p/9k=";
const PATH = "shared/album/photos/";

/** Puts photos on the stand-in server, as added from the other phone `minutesAgo`. */
const addOnServer = (page, ids, minutesAgo) =>
  page.evaluate(
    ({ ids, minutesAgo, src, path }) =>
      ids.forEach((id, index) =>
        window.__fb.set(path + id, { from: "adam@example.com", image: src, ratio: 1, caption: "", at: { __time: Date.now() - minutesAgo * 60000 - (ids.length - index) * 20000 } }),
      ),
    { ids, minutesAgo, src: SRC, path: PATH },
  );
const setOnServer = (page, id, fields) =>
  page.evaluate(({ path, fields }) => window.__fb.set(path, { ...window.__fb.get(path), ...fields }), { path: PATH + id, fields });
const added = (page) => page.locator(`#album-grid img[src="${SRC}"]`);
const newestAsk = (page) => page.evaluate(() => (window.__stubReads ?? []).filter((read) => !read.filters.includes("deleted")).at(-1));
const reload = async (page) => {
  await page.goto("/index.html");
  // Coming back soon opens where the app was left, with no cover (resume.js)
  await expect(page.locator(".tab-bar")).toBeVisible();
};
const openAlbum = async (page) => {
  await page.click('.tab[data-tab="memories"]');
  await page.getByText("الألبوم").first().click();
};

test("every added photo shows, more than a hundred too, and after a reload only new ones are downloaded", async ({ page }) => {
  await start(page, "nour");
  const ids = Array.from({ length: 130 }, (_, i) => `p${String(i).padStart(3, "0")}`);
  await addOnServer(page, ids, 60);
  await openAlbum(page);
  await expect(added(page)).toHaveCount(130);
  await page.waitForTimeout(500);
  await reload(page);
  await addOnServer(page, ["new1"], 1);
  await openAlbum(page);
  await expect(added(page)).toHaveCount(131);
  const ask = await newestAsk(page);
  expect(ask.filters).toEqual(["at"]);
  // Only the new photo, and the ones from the last few seconds before the newest one already on the phone
  expect(ask.ids).toContain("new1");
  expect(ask.ids.length).toBeLessThanOrEqual(2);
  expect(page.errors).toEqual([]);
});

test("a photo deleted or restored on the other phone follows, also when it happened while the app was closed", async ({ page }) => {
  await start(page, "nour");
  await addOnServer(page, ["old1"], 120);
  await addOnServer(page, ["old2"], 60);
  await openAlbum(page);
  await expect(added(page)).toHaveCount(2);
  await page.waitForTimeout(500);

  // Closed: the photos page is left by a reload, and the server changes before the app asks again
  await setOnServer(page, "old1", { deleted: true, deletedAt: Date.now(), goneUs: false });
  await reload(page);
  await openAlbum(page);
  await expect(added(page)).toHaveCount(1);

  // Restored while open
  await setOnServer(page, "old1", { deleted: false });
  await expect(added(page)).toHaveCount(2);

  // Deleted for good while open
  await setOnServer(page, "old1", { deleted: true, deletedAt: Date.now(), goneUs: true, image: undefined });
  await expect(added(page)).toHaveCount(1);
  await page.waitForTimeout(500);
  await reload(page);
  await openAlbum(page);
  await expect(added(page)).toHaveCount(1);
  expect(page.errors).toEqual([]);
});
