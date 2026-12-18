// tests/ui/admin.spec.js
// Two accounts only: Adam is the admin (the section locks and the link to Firebase's usage), Nour is not, and there is no
// account switch or test account any more.

const { test } = require("@playwright/test");
const { start, goTo, serverDoc, expect } = require("./helpers");

const NEW_SECTIONS = [
  ["games", "gamesOpen"],
  ["jar", "jarOpen"],
  ["year", "yearOpen"],
];

test("Adam is the admin: he has the locks, and there is no account switch or reset", async ({ page }) => {
  await start(page, "adam");
  await expect(page.locator("#locks-toggle")).toBeVisible();
  await expect(page.locator("#account-switch")).toHaveCount(0);
  await expect(page.locator("#reset-button")).toHaveCount(0);
  await page.click("#locks-toggle");
  // One switch for every section, the new ones too
  await expect(page.locator("#sheet .admin-switch")).toHaveCount(8 + NEW_SECTIONS.length);
  for (const [name] of NEW_SECTIONS) await expect(page.locator(`#${name}-switch`)).toBeVisible();
  await expect(page.locator("#sheet .sheet-text")).toHaveText("اللي تقفله بيتقفل عند نور، وإنت كل حاجة مفتوحة عندك");
  expect(page.errors).toEqual([]);
});

test("Nour has no locks and no account switch", async ({ page }) => {
  await start(page, "nour");
  await expect(page.locator("#locks-toggle")).toBeHidden();
  await expect(page.locator("#account-switch")).toHaveCount(0);
});

for (const [name, field] of NEW_SECTIONS) {
  test(`closing ${name} saves ${field}, locks it for Nour and leaves it open for Adam`, async ({ page }) => {
    await start(page, "adam");
    await page.click("#locks-toggle");
    await expect(page.locator(`#${name}-switch`)).toHaveAttribute("aria-pressed", "true");
    await page.click(`#${name}-switch`);
    await expect(page.locator(`#${name}-switch`)).toHaveAttribute("aria-pressed", "false");
    expect((await serverDoc(page, "shared/story"))[field]).toBe(false);
    await page.locator("#sheet-close").click();
    await goTo(page, name);
    await expect(page.locator(`.page[data-page="${name}"]`)).toHaveClass(/is-active/);
  });
}

test("a closed new section stays shut for Nour and says so", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate(() => window.__fb.set("shared/story", { jarOpen: false, giftsOpen: true }));
  await goTo(page, "scratch");
  await expect(page.locator("#jar-button")).toHaveAttribute("data-locked", "");
  await page.click("#jar-button");
  await expect(page.locator("#tab-lock-bubble")).toContainText("البرطمان مقفول");
  await expect(page.locator('.page[data-page="jar"]')).not.toHaveClass(/is-active/);
});

test("the admin keeps speaking for himself: he writes in the chat and adds photos", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "chat");
  await page.fill("#chat-field", "أهلا");
  await page.click("#chat-send");
  await expect(page.locator(".chat-bubble.is-mine")).toContainText("أهلا");
  await goTo(page, "memories");
  await page.click('#album-tabs [data-mode="album"]');
  await expect(page.locator("#album-add")).toBeVisible();
});

test("under the locks, a link opens Firebase's own usage page of the project, where the real numbers are", async ({ page }) => {
  await start(page, "adam");
  await page.click("#locks-toggle");
  const link = page.locator("#sheet a.usage-link");
  await expect(link).toBeVisible();
  await expect(link).toHaveText("افتح الاستهلاك في Firebase");
  await expect(link).toHaveAttribute("href", "https://console.firebase.google.com/project/your-firebase-project/firestore/databases/-default-/usage");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(page.locator("#sheet .usage-row")).toHaveCount(0);
});
