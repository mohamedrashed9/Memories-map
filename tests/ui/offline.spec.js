// tests/ui/offline.spec.js
// The app opens with no internet: once it has been opened online, its files are on the phone (sw.js) and Firebase
// keeps the account and the data there too, so a later open without a connection goes through the intro to home.
// This file lets the service worker run (the other tests block it), so the stand-in Firebase is routed for the whole
// browser, the worker's own requests included.

const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const { signIn } = require("./helpers");

const STUB = fs.readFileSync(path.join(__dirname, "firebase-stub.js"), "utf8");
// The name the worker keeps its files under, read from it so a new version never breaks this test
const CACHE = fs.readFileSync(path.join(__dirname, "..", "..", "sw.js"), "utf8").match(/const CACHE = "([^"]+)"/)[1];

test.use({ serviceWorkers: "allow" });

test("after one open online, the app opens without internet and reaches home", async ({ page, context }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await context.route("**/vendor/firebase-*.js", (route) => route.fulfill({ status: 200, body: STUB, contentType: "text/javascript" }));
  await page.goto("/index.html");
  await signIn(page, "nour");
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The worker keeps the files the page loaded before it was in charge
  await expect.poll(() => page.evaluate(async (name) => (await (await caches.open(name)).keys()).length, CACHE), { timeout: 10000 }).toBeGreaterThan(20);

  await context.setOffline(true);
  await page.reload();
  // Coming back soon opens with no cover, on the page that was left (resume.js)
  await expect(page.locator('.page[data-page="home"]')).toHaveClass(/is-active/);
  await expect(page.locator(".tab-bar")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the server's answers (/api) always come fresh, never from the worker's saved files", async ({ page, context }) => {
  let asked = 0;
  await context.route("**/vendor/firebase-*.js", (route) => route.fulfill({ status: 200, body: STUB, contentType: "text/javascript" }));
  await context.route("**/api/anything", (route) => {
    asked += 1;
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reads: asked }) });
  });
  await page.goto("/index.html");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const ask = () => page.evaluate(async () => (await (await fetch("/api/anything")).json()).reads);
  const first = await ask();
  expect(await ask()).toBeGreaterThan(first);
});
