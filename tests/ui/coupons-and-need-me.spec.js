// tests/ui/coupons-and-need-me.spec.js
// Using a coupon sends it to Adam in the app's chat, marked as sent by the app. "I need you now" sends a message in the
// app's chat (never WhatsApp), but only on a real tap: a swipe across the tab bar must never set it off, and the tab bar comes back at once.

const { test } = require("@playwright/test");
const { ACCOUNTS, start, goTo, box, drag, withModule, serverChat, expect } = require("./helpers");

/** Puts the first coupon in her wallet and uses it, as pressing "استخدمي" does. Returns the coupon's title. */
async function useFirstCoupon(page) {
  const coupon = await withModule(page, "content.js", (content) => ({ id: content.LOVE_COUPONS[0].id, title: content.LOVE_COUPONS[0].title }));
  await withModule(
    page,
    "wallet-store.js",
    (store, id) => {
      store.addToWallet(id);
      store.useCoupon(id, store.loadWallet()[0].day);
    },
    coupon.id,
  );
  return coupon.title;
}

/** Turns the tab bar into the "I need you now" button, the way a letter that waits for tomorrow does. */
async function showNeedMe(page) {
  await goTo(page, "letters");
  await page.evaluate(() => {
    const button = document.getElementById("need-me-button");
    button.hidden = true;
    setTimeout(() => (button.hidden = false), 30);
  });
  await expect(page.locator(".tab-bar")).toHaveClass(/is-cta-in/);
  await page.waitForTimeout(900);
}

test("a used coupon arrives in the app's chat, tagged as sent by the app, and the chat opens", async ({ page }) => {
  await start(page, "nour");
  const title = await useFirstCoupon(page);
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
  const sent = await serverChat(page);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ from: ACCOUNTS.nour, via: "app" });
  expect(sent[0].text).toContain(title);
  await expect(page.locator(".chat-bubble.is-app .chat-via")).toHaveText("كوبون");
  expect(await page.evaluate(() => window.__whatsApp)).toEqual([]);
});

test('a tap on "I need you now" sends it in the app\'s chat, not WhatsApp', async ({ page }) => {
  await start(page, "nour");
  await showNeedMe(page);
  const bar = await box(page, ".tab-bar");
  await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await expect.poll(async () => (await serverChat(page)).length).toBe(1);
  expect((await serverChat(page))[0]).toMatchObject({ from: ACCOUNTS.nour, via: "app", text: "محتاجاك دلوقتي 🤍" });
  expect(await page.evaluate(() => window.__whatsApp)).toEqual([]);
});

test('a swipe across the bar never sets off "I need you now"', async ({ page }) => {
  await start(page, "nour");
  await showNeedMe(page);
  const bar = await box(page, ".tab-bar");
  const y = bar.y + bar.height / 2;
  await drag(page, { x: bar.x + bar.width - 20, y }, { x: bar.x + 20, y });
  await drag(page, { x: bar.x + 20, y }, { x: bar.x + bar.width - 20, y });
  await page.waitForTimeout(1200);
  expect(await serverChat(page)).toEqual([]);
});

test('leaving the letters page brings the tabs back at once, not after the button\'s animation', async ({ page }) => {
  await start(page, "nour");
  await showNeedMe(page);
  await goTo(page, "home");
  await expect(page.locator(".tab-bar")).not.toHaveClass(/is-cta/, { timeout: 150 });
  await expect(page.locator(".tab-ink")).toHaveCSS("opacity", "1", { timeout: 400 });
});

test("the veto coupon cancels the other one's last coupon, and says so when there is none", async ({ page }) => {
  await start(page, "nour");
  const useVeto = () =>
    withModule(page, "wallet-store.js", (store) => {
      store.addToWallet("veto");
      const entry = store.loadWallet().find((item) => item.id === "veto" && !item.used);
      return store.useCoupon("veto", entry.day);
    });
  // Nothing of his to cancel yet: it stays in her wallet and a sheet says so
  expect(await useVeto()).toBe(false);
  await expect(page.locator("dialog[open]")).toContainText("مفيش كوبون تلغيه");
  await page.keyboard.press("Escape");
  // He used a coupon: her veto cancels it, in the chat and in the shared document
  await page.evaluate(() => {
    const data = window.__fb.get("shared/coupons") ?? {};
    data.lastUsed = { adam: { id: "food", day: "2026-12-01", title: "أكلة من اختيارك", icon: "🍕", cancelled: false } };
    window.__fb.set("shared/coupons", data);
  });
  await page.waitForTimeout(200);
  expect(await useVeto()).toBe(true);
  await expect.poll(async () => (await serverChat(page)).at(-1)?.text ?? "").toContain("أكلة من اختيارك");
  await expect.poll(async () => (await page.evaluate(() => window.__fb.get("shared/coupons"))).lastUsed.adam.cancelled).toBe(true);
});
