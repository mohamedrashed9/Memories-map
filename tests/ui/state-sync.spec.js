// tests/ui/state-sync.spec.js
// Things kept on one phone follow the account to its other phone: the secret, today's letter and the
// game's last result go up to the account's backup and come back down on the other phone.
const { test } = require("@playwright/test");
const { start, serverDoc, expect } = require("./helpers");

const dayKeyIn = (page, offset) =>
  page.evaluate((offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }, offset);

test("what the other phone saved comes down here", async ({ page }) => {
  await start(page, "nour");
  const today = await dayKeyIn(page, 0);
  const yesterday = await dayKeyIn(page, -1);
  await page.evaluate(
    ({ today, yesterday }) => {
      const backup = window.__fb.get("backups/Mz5N") ?? {};
      backup.state = {
        "secret-found": true,
        "game-last-result": { day: today, text: "جبتي 6 قلوب" },
        "open-when-log": [{ day: yesterday, id: "x" }],
      };
      window.__fb.set("backups/Mz5N", backup);
    },
    { today, yesterday },
  );
  await expect(page.locator("#wallet-teaser")).toBeHidden();
  const read = (key) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  await expect.poll(() => read("game-last-result")).not.toBeNull();
  expect(await read("game-last-result")).toEqual({ day: today, text: "جبتي 6 قلوب" });
  // The joined copy goes back up, so the other phone gets it too
  await expect.poll(async () => (await serverDoc(page, "backups/Mz5N")).state["secret-found"]).toBe(true);
});

test("finding the secret on this phone goes up to the backup", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate(async () => {
    const version = new URL(document.querySelector('script[type="module"]').src).searchParams.get("v");
    const { writeSaved } = await import(`/js/ui.js?v=${version}`);
    writeSaved("secret-found", true);
  });
  await expect.poll(async () => (await serverDoc(page, "backups/Mz5N"))?.state?.["secret-found"]).toBe(true);
});

test("joining the synced things settles: the backup is not written over and over (Firestore sorts a map's keys)", async ({ page }) => {
  await start(page, "nour");
  const today = await dayKeyIn(page, 0);
  const yesterday = await dayKeyIn(page, -1);
  await page.evaluate(
    ({ today, yesterday }) => {
      const backup = window.__fb.get("backups/Mz5N") ?? {};
      backup.state = { "open-when-log": [{ day: yesterday, id: "x" }], "game-last-result": { day: today, text: "جبتي 6 قلوب" } };
      // Read on this phone in an order that is not alphabetical: Firebase hands the map back sorted
      localStorage.setItem("open-when-discovered", JSON.stringify({ sad: [0], miss: [1] }));
      window.__fb.set("backups/Mz5N", backup);
    },
    { today, yesterday },
  );
  await page.waitForTimeout(1500);
  const writes = () => page.evaluate(() => window.__stubWrites?.["backups/Mz5N"] ?? 0);
  const settled = await writes();
  await page.waitForTimeout(1500);
  expect(await writes()).toBe(settled);
  expect(settled).toBeLessThan(10);
});
