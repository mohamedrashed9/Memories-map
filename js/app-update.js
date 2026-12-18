// js/app-update.js
// Keeps every phone on the newest version without asking: the app looks at the page on the server now and then (when
// it opens, when it comes back to the front, and every few minutes while it is on screen). When the server's page links
// newer styles or scripts than the ones running (their ?v=<version>, see scripts/stamp-versions.js), the app reloads
// itself at once, or, if she is in the middle of something (typing, playing, a sheet open), as soon as she is not.

const CHECK_EVERY_MS = 5 * 60 * 1000;
const FIRST_CHECK_AFTER_MS = 3000;
const BUSY_RETRY_MS = 20 * 1000;
// The service worker leaves requests with this in the address to the network (see sw.js)
const CHECK_PARAM = "update-check";
// The version this tab already reloaded for and how many times, so a page the network still serves old can never
// cause a reload loop, yet one reload that still came back old (a weak signal) is tried again a couple of times
const RELOADED_KEY = "app-update-reloaded-for";
const MAX_RELOADS_PER_VERSION = 3;
// The service worker's cache (sw.js): the new page is put there before the reload, so the reload opens it even when
// the network is too slow to answer in time and the worker falls back to its saved copy
const SW_CACHE = "our-story-v4";

const VERSIONED_LINK = /(?:css|js)\/[\w.-]+\.(?:css|js)\?v=[\w-]+/g;

/** The versions a page links, in a fixed order: two pages with the same versions run the same code. */
const versionsOf = (html) => [...new Set(html.match(VERSIONED_LINK) ?? [])].sort().join("|");

const running = versionsOf(document.documentElement.outerHTML);
let waitingFor = "";
let checking = false;
let busyTimer = 0;

/** Whether reloading now would interrupt her: typing, the game open, a sheet or another layer up. */
function isBusy() {
  const field = document.activeElement;
  if (field?.matches?.("input, textarea") && field.value) return true;
  return document.body.classList.contains("game-open") || Boolean(document.querySelector("dialog[open], .secret-screen"));
}

/** Reloads into the new version, now if she is free, otherwise as soon as she is. */
function applyUpdate() {
  clearTimeout(busyTimer);
  if (!waitingFor) return;
  if (!document.hidden && isBusy()) {
    busyTimer = setTimeout(applyUpdate, BUSY_RETRY_MS);
    return;
  }
  try {
    const [version, count] = JSON.parse(sessionStorage.getItem(RELOADED_KEY) || "[]");
    const tries = version === waitingFor ? Number(count) || 0 : 0;
    if (tries >= MAX_RELOADS_PER_VERSION) return;
    sessionStorage.setItem(RELOADED_KEY, JSON.stringify([waitingFor, tries + 1]));
  } catch {
    // No session storage: reload anyway
  }
  location.reload();
}

/** Keeps the new page in the service worker's cache under the addresses it opens from. */
async function keepNewPage(html, response) {
  if (!("caches" in window)) return;
  try {
    const cache = await caches.open(SW_CACHE);
    const headers = { "Content-Type": response.headers.get("Content-Type") || "text/html; charset=utf-8" };
    const addresses = new Set([location.href.split("#")[0], new URL("./", location.href).href, new URL("index.html", location.href).href]);
    await Promise.all([...addresses].map((address) => cache.put(address, new Response(html, { headers }))));
  } catch {
    // No cache to write to: the reload asks the network as usual
  }
}

/** Asks the server for its page and compares the versions it links with the running ones. */
async function checkForUpdate() {
  if (checking || !navigator.onLine) return;
  checking = true;
  try {
    const url = new URL("./", location.href);
    url.searchParams.set(CHECK_PARAM, String(Date.now()));
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return;
    const html = await response.text();
    const latest = versionsOf(html);
    if (latest && latest !== running) {
      waitingFor = latest;
      await keepNewPage(html, response);
      // The service worker may have changed too: let the browser fetch it before the reload
      await navigator.serviceWorker?.getRegistration().then((registration) => registration?.update()).catch(() => {});
      applyUpdate();
    }
  } catch {
    // No connection right now: the next check tries again
  } finally {
    checking = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (waitingFor) applyUpdate();
  else checkForUpdate();
});
window.addEventListener("online", checkForUpdate);
setInterval(() => {
  if (!document.hidden) checkForUpdate();
}, CHECK_EVERY_MS);
setTimeout(checkForUpdate, FIRST_CHECK_AFTER_MS);
