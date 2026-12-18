// tests/ui/helpers.js
// What every UI test starts with: the app opened in the browser, on the stand-in Firebase, signed in with one of the
// two accounts and past the intro, plus a few small helpers the tests share.

const fs = require("node:fs");
const path = require("node:path");
const { expect } = require("@playwright/test");

const STUB = fs.readFileSync(path.join(__dirname, "firebase-stub.js"), "utf8");

const ACCOUNTS = {
  adam: "adam@example.com",
  nour: "nour@example.com",
};

/**
 * Opens the app with the stand-in Firebase in place of the real one. The page's errors are collected in
 * page.errors, so a test can check that nothing broke.
 */
async function openApp(page, { beforeLoad } = {}) {
  page.errors = [];
  page.on("pageerror", (error) => page.errors.push(error.message));
  await page.route("**/vendor/firebase-*.js", (route) => route.fulfill({ status: 200, body: STUB, contentType: "text/javascript" }));
  // WhatsApp never really opens: each attempt is counted in window.__whatsApp instead
  await page.addInitScript(() => {
    window.__whatsApp = [];
    window.open = (url) => {
      window.__whatsApp.push(String(url));
      return {};
    };
  });
  if (beforeLoad) await page.addInitScript(beforeLoad);
  await page.goto("/index.html");
}

/** Signs in with one of the accounts ("adam" or "nour") and skips the intro, landing on the home page. */
async function signIn(page, who, { skipIntro = true } = {}) {
  await page.fill("#login-email", ACCOUNTS[who]);
  await page.fill("#login-password", "pw");
  await page.click("#login-submit");
  if (!skipIntro) return;
  await page.locator("#intro-screen").click();
  await expect(page.locator(".tab-bar")).toBeVisible();
}

/** Opens the app and signs in, in one step. */
async function start(page, who, options) {
  await openApp(page, options);
  await signIn(page, who);
}

/** Moves to a page by its name (home, letters, chat, story, scratch, memories) and waits for it to show. */
async function goTo(page, name) {
  await page.evaluate((hash) => (location.hash = hash), `#${name}`);
  await expect(page.locator(`.page[data-page="${name}"]`)).toHaveClass(/is-active/);
}

/** The box of an element on the screen: { x, y, width, height }. */
const box = (page, selector) => page.locator(selector).first().boundingBox();

/** Drags with the mouse from one point to another in small steps, like a finger swipe. */
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

/**
 * Imports one of the app's own modules inside the page (the same copy the app runs, with its ?v= version) and calls
 * `fn(module, arg)` there. Used to set up a state directly, like a coupon already in the wallet.
 */
async function withModule(page, file, fn, arg) {
  return page.evaluate(
    async ({ file, source, arg }) => {
      const version = new URL(document.querySelector('script[type="module"]').src).searchParams.get("v");
      const module = await import(`/js/${file}?v=${version}`);
      return new Function("module", "arg", `return (${source})(module, arg);`)(module, arg);
    },
    { file, source: fn.toString(), arg },
  );
}

/** What the stand-in Firebase holds at a path (like reading a document in the console). */
const serverDoc = (page, docPath) => page.evaluate((p) => window.__fb.get(p), docPath);

/** Every chat message the stand-in Firebase holds, oldest first: [{ from, text, via }]. */
const serverChat = (page) =>
  page.evaluate(() =>
    [...window.__fb.store.entries()]
      .filter(([key]) => key.startsWith("shared/chat/messages/"))
      .map(([, data]) => ({ from: data.from, text: data.text, via: data.via ?? null })),
  );

/** Opens the heart game: the game button on home opens the games page, and its row there opens the game. */
async function openHeartGame(page) {
  await page.click("#game-button");
  await expect(page.locator('.page[data-page="games"]')).toHaveClass(/is-active/);
  await page.click('.games-play[data-open="game"]');
}

module.exports = { openHeartGame, ACCOUNTS, openApp, signIn, start, goTo, box, drag, withModule, serverDoc, serverChat, expect };
