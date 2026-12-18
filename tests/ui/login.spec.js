// tests/ui/login.spec.js
// Signing in: the right password lets her in, a wrong one says so, and a phone that switches account starts clean.

const { test } = require("@playwright/test");
const { openApp, signIn, expect } = require("./helpers");

test("a wrong password shows an error and stays on the login screen", async ({ page }) => {
  await openApp(page);
  await page.fill("#login-email", "nour@example.com");
  await page.fill("#login-password", "wrong");
  await page.click("#login-submit");
  await expect(page.locator("#login-error")).toHaveText("Wrong email or password");
  await expect(page.locator("#login-password")).toHaveValue("");
  await expect(page.locator(".tab-bar")).toBeHidden();
});

test("the right password opens the app on the home page", async ({ page }) => {
  await openApp(page);
  await signIn(page, "nour");
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
  expect(page.errors).toEqual([]);
});

test("signing in with another account wipes what the old account left on the phone", async ({ page }) => {
  await openApp(page, {
    beforeLoad: () => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      // A phone that belonged to another account, with its memories and coupons still on it
      localStorage.setItem("cloud-owner", JSON.stringify("SOMEONE-ELSE"));
      localStorage.setItem("plans", JSON.stringify([{ id: "old", text: "from the old account" }]));
      localStorage.setItem("coupon-wallet", JSON.stringify([{ id: "x", day: "2026-01-01", used: "" }]));
    },
  });
  await signIn(page, "nour");
  const left = await page.evaluate(() => [localStorage.getItem("plans"), localStorage.getItem("coupon-wallet")]);
  expect(left.join(" ")).not.toContain("from the old account");
  expect(left[1] ?? "[]").not.toContain('"x"');
});
