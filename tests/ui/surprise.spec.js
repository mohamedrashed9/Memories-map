// tests/ui/surprise.spec.js
// The daily surprise: the love jar's button in the top-right corner (no back arrow there), the coupons button under the
// scratch card, the wallet going back with an arrow in the top-right corner (no X), and the other one's gift line saying it was sent once they used it.
const { test } = require("@playwright/test");
const { start, goTo, box, withModule, expect } = require("./helpers");

/** Signed in with the gifts open for both. */
async function openSurprise(page, who) {
  await start(page, who);
  await page.evaluate(() => window.__fb.set("shared/story", { giftsOpen: true }));
  await goTo(page, "scratch");
}

test("the surprise page has the coupons button under the card, and the wallet goes back with an arrow in the top-right corner", async ({ page }) => {
  await openSurprise(page, "nour");
  const button = page.locator("#wallet-button");
  await expect(page.locator('.page[data-page="scratch"] .page-back')).toHaveCount(0);
  await expect(button.locator(".wallet-button-ticket")).toBeVisible();
  await expect(page.locator("#jar-button")).toBeVisible();
  // The page has finished sliding in before the corner is measured
  await page.waitForTimeout(400);
  const jar = await box(page, "#jar-button");
  await button.click();
  await expect(button.locator(".wallet-button-back")).toBeVisible();
  await expect(button.locator(".wallet-button-ticket")).toBeHidden();
  await expect(button).toHaveAttribute("aria-label", "رجوع لمفاجأة النهاردة");
  // The arrow takes the jar's corner while the coupons are open
  await expect(page.locator("#jar-button")).toBeHidden();
  const back = await box(page, "#wallet-button");
  expect(Math.round(back.x)).toBe(Math.round(jar.x));
  expect(Math.round(back.y)).toBe(Math.round(jar.y));
  await button.click();
  await expect(page.locator("#wallet-panel-today")).toBeVisible();
});

test("the other one's gift of today says it was sent once they used it", async ({ page }) => {
  await openSurprise(page, "nour");
  const gift = await withModule(page, "wallet-store.js", (module) => module.partnerCoupons()[0]);
  const today = await withModule(page, "date-utils.js", (module) => module.dayKey());
  await page.evaluate(({ gift, today }) => window.__fb.set("shared/coupons", { days: { [today]: { adam: { id: gift.id, scratched: true } } } }), { gift, today });
  const line = page.locator("#partner-coupon");
  await expect(line).toContainText(`هدية آدم النهاردة: ${gift.title}`);
  await expect(line).not.toContainText("اتبعتت");
  await page.evaluate(
    ({ gift, today }) =>
      window.__fb.set("shared/coupons", {
        days: { [today]: { adam: { id: gift.id, scratched: true } } },
        lastUsed: { adam: { id: gift.id, day: today, title: gift.title, icon: gift.icon, cancelled: false } },
      }),
    { gift, today },
  );
  await expect(line).toContainText("اتبعتت");
});

test("the coupons button under the card is a real button with its name on it, not a bare icon", async ({ page }) => {
  await openSurprise(page, "nour");
  const button = page.locator("#wallet-button");
  await expect(button).toContainText("كوبوناتي");
  await expect(button.locator(".wallet-button-label")).toBeVisible();
  const size = await box(page, "#wallet-button");
  expect(size.width).toBeGreaterThan(size.height * 2);
  // Back in the corner while the wallet is open: only the arrow, no words
  await button.click();
  await expect(button.locator(".wallet-button-label")).toBeHidden();
});
