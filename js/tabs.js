// js/tabs.js
// Turns the story into a small app: pages shown one at a time, chosen with the bottom tab bar (right to left: Our
// Story, chat, home, photos, today's gift). Our Year, the letters and the jar have no tab: they open from the top-right
// button of Memories Map, the photos and the gift, whose tab stays lit while they are open; the menu and the games open from home. The current page lives in the URL hash, so a reload lands on the same page.
// Back always steps up one level towards home, never back along the way she came: a page opened from a button (the
// letters, the countdowns) goes back to the page it belongs to, the chat goes back to the page it was opened from, every
// other page goes to home, and Back on home leaves the app. The history holds at most two entries for this: home, and
// one entry for whatever page is open (it is replaced, not added to, as she moves between pages).

import { resumePage, keepPage } from "./resume.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";
import { isSectionOpen } from "./gift-unlock.js?v=c0efbc8f";
import { closeLayersForPageChange, sheet } from "./sheet.js?v=c0efbc8f";
import { setUpMapPan } from "./map-pan.js?v=c0efbc8f";

const APP_PAGES = ["home", "memories", "story", "chat", "scratch", "letters", "menu", "games", "recipes", "recipe", "jar", "year"];
// Pages without a tab of their own, and the tab that stays lit while they are open
const TAB_OF_PAGE = { letters: "memories", menu: "home", games: "home", recipes: "home", recipe: "home", jar: "scratch", year: "story" };
// A page opened from a button on another page that is not its tab's own page: its X goes back to that page
const PARENT_OF_PAGE = {};
const tabOf = (name) => TAB_OF_PAGE[name] ?? name;
const DEFAULT_PAGE = "home";
// The chat hides the tab bar, so its circle slides to the chat tab first, then the page opens. In ms
const CHAT_OPEN_DELAY_MS = 200;
// How long the tab icons take to fade back in when the chat closes (matches .tab-bar.is-returning in shell.css), in ms
const BAR_RETURN_MS = 180;
const tabBar = document.getElementById("tab-bar");
const appPages = document.querySelectorAll(".page[data-page]");
const appTabs = document.querySelectorAll(".tab[data-tab]");

// What the admin can close (gift-switch.js), and what is said when its button is pressed while it is closed. The game is
// not a page, but its button on the map locks the same way (heart-game.js keeps it shut)
const LOCK_MESSAGES = {
  story: "حكايتنا لسه مقفولة 📖",
  chat: "الشات مقفول دلوقتي 💬",
  memories: "الصور مقفولة دلوقتي 📷",
  letters: "الرسايل مقفولة دلوقتي 💌",
  scratch: "الهدية لسه مقفولة 🎁",
  menu: "المنيو لسه مقفول 🍽️",
  game: "اللعبة مقفولة دلوقتي 🎮",
  games: "الألعاب مقفولة دلوقتي 🎲",
  jar: "البرطمان مقفول دلوقتي 🫙",
  year: "سنتنا مقفولة دلوقتي ✨",
};
/** Whether a page is closed right now; the letters live under the photos, so closing the photos closes them too. */
// Home is always open: its lock only stops the editing (plan-map.js)
const isLocked = (name) => name !== "home" && (!isSectionOpen(name) || (name === "letters" && !isSectionOpen("memories")));
// The ink drops take about 0.8s to melt into the message, which then stays for one second
const LOCK_BUBBLE_MS = 1800;
const lockBubble = document.getElementById("tab-lock-bubble");
const lockText = document.getElementById("tab-lock-text");
let lockBubbleTimer;

/** Hides the locked-tab message right away and cancels its timer. */
function hideLockedMessage() {
  clearTimeout(lockBubbleTimer);
  lockBubble.classList.remove("is-visible");
}

// A tap anywhere on the screen dismisses the message; the next press of the locked tab shows it again
document.addEventListener("pointerdown", hideLockedMessage);

/** The page named in the URL hash, or the home page when the hash names none or a locked page. */
function pageFromHash() {
  const name = location.hash.replace("#", "");
  return APP_PAGES.includes(name) && !isLocked(name) ? name : DEFAULT_PAGE;
}

/** Shakes the pressed locked tab and pops the "still locked" message above the bar. */
function showLockedMessage(tab, message) {
  tab.classList.remove("is-shaking");
  void tab.offsetWidth; // restart the animation when pressed again quickly
  tab.classList.add("is-shaking");
  lockText.textContent = message;
  lockBubble.classList.add("is-visible");
  clearTimeout(lockBubbleTimer);
  lockBubbleTimer = setTimeout(hideLockedMessage, LOCK_BUBBLE_MS);
}

// The tabs that can be closed, and the round buttons that open the menu and the games. The cards of Our World and the
// games page (anything with data-open) lock the same way, see below
const lockableButtons = [
  ...[...appTabs].filter((tab) => Object.hasOwn(LOCK_MESSAGES, tab.dataset.tab)).map((tab) => [tab.dataset.tab, tab]),
  ["menu", document.getElementById("menu-button")],
  ["games", document.getElementById("game-button")],
];
lockableButtons.forEach(([page, button]) => {
  button.addEventListener("click", (event) => {
    // While the section is open, the button is a normal one
    if (!isLocked(page)) return;
    event.preventDefault();
    // Every "locked" message melts out of the tab bar, for the round buttons too
    showLockedMessage(button, LOCK_MESSAGES[page]);
  });
});
document.addEventListener("animationend", (event) => event.target.classList?.remove("is-shaking"));

/** A button that opens a section (a tab's top-right button): the page, or the "locked" message while it is closed. */
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-open]");
  if (!button) return;
  const name = button.dataset.open;
  if (isLocked(name)) showLockedMessage(button, LOCK_MESSAGES[name]);
  else if (APP_PAGES.includes(name)) {
    // A page opened from a button inside the app goes back to where it was opened from (the recipes: the menu or the chat)
    if (TAB_OF_PAGE[name] && currentPageName !== name) PARENT_OF_PAGE[name] = currentPageName;
    goToPage(name);
  } else document.dispatchEvent(new CustomEvent(`open:${name}`, { detail: button }));
});

// The same message for what is locked inside a page (the memories on home, see gift-unlock.js)
document.addEventListener("lock:say", (event) => showLockedMessage(event.detail.button, event.detail.message));

/** Shows the padlock on what is still closed, and takes it off what opened. */
function syncLockedTabs() {
  lockableButtons.forEach(([page, button]) => button.toggleAttribute("data-locked", isLocked(page)));
  document.querySelectorAll("[data-open]").forEach((button) => button.toggleAttribute("data-locked", isLocked(button.dataset.open)));
  // The page was closed again while she was on it: back to home
  const current = document.querySelector(".page.is-active")?.dataset.page;
  if (current && isLocked(current)) location.hash = `#${DEFAULT_PAGE}`;
}
syncLockedTabs();
document.addEventListener("gift:unlocked", syncLockedTabs);


// On the letters page the whole tab bar turns into the "I need you now" button once it is wanted
const tabBarNeedMe = document.getElementById("need-me-button");
let currentPageName = DEFAULT_PAGE;
// True after she tapped outside the button: the tabs stay until she leaves the page
let tabsPinned = false;

// How long the ink takes to cover the bar (or to leave it), in ms
const CTA_INK_MS = 850;
let ctaShown = false;
let ctaTimer;

/** Turns the tab bar into the button while it is wanted on the letters page, and back into the tabs otherwise, with the ink animation. */
function syncTabBarMode() {
  const wantCta = currentPageName === "letters" && !tabBarNeedMe.hidden && !tabsPinned;
  if (wantCta === ctaShown) return;
  ctaShown = wantCta;
  clearTimeout(ctaTimer);
  if (wantCta) {
    tabBar.classList.add("is-cta");
    void tabBar.offsetWidth; // let the closed state paint so the drops grow from nothing
    tabBar.classList.add("is-cta-in");
    ctaTimer = setTimeout(() => tabBar.classList.add("is-cta-solid"), CTA_INK_MS);
  } else if (currentPageName !== "letters") {
    // Leaving the page: the tabs are back at once, with no ink to wait for
    tabBar.classList.remove("is-cta", "is-cta-solid", "is-cta-in");
  } else {
    // The tabs come back under the ink, which then shrinks away
    tabBar.classList.remove("is-cta-solid", "is-cta-in");
    ctaTimer = setTimeout(() => tabBar.classList.remove("is-cta"), CTA_INK_MS);
  }
}

new MutationObserver(() => {
  if (!tabBarNeedMe.hidden) tabsPinned = false;
  syncTabBarMode();
}).observe(tabBarNeedMe, { attributes: true, attributeFilter: ["hidden"] });

/** A tap anywhere outside the bar, while it is the button, brings the tabs back until she leaves the page. */
document.addEventListener("pointerdown", (event) => {
  if (!ctaShown || tabBar.contains(event.target)) return;
  tabsPinned = true;
  syncTabBarMode();
});

const storyTimeline = document.querySelector(".timeline");

/** Gives the timeline its bottom margin only while it really has to scroll, so a timeline that fits is never pushed into scrolling by it. */
function syncTimelineEdge() {
  if (!storyTimeline) return;
  storyTimeline.classList.remove("is-scrollable");
  storyTimeline.classList.toggle("is-scrollable", storyTimeline.scrollHeight > storyTimeline.clientHeight);
}

window.addEventListener("resize", syncTimelineEdge);
// The timeline is redrawn whenever its moments change in Firebase (story.js)
document.addEventListener("story:rendered", syncTimelineEdge);
document.addEventListener("page:show", (event) => {
  if (event.detail === "story") syncTimelineEdge();
});

/** Where a tab sits in the bar, counted from its left edge (the bar is laid out left to right). */
const tabIndex = (name) => [...appTabs].findIndex((tab) => tab.dataset.tab === tabOf(name));

/**
 * Moves the filled circle under the current tab. The bar reads its place from --tab-index and slides it there
 * (see .tab-ink in shell.css), so the circle travels between the tabs instead of jumping.
 */
function moveTabIndicator(name) {
  const index = tabIndex(name);
  if (index < 0) return;
  tabBar.style.setProperty("--tab-index", index);
  if (tabBar.classList.contains("has-indicator")) return;
  // First placement: show the circle where it belongs, and only let it slide from the next page on
  tabBar.classList.add("has-indicator");
  requestAnimationFrame(() => requestAnimationFrame(() => tabBar.classList.add("indicator-ready")));
}

/**
 * Shows one page, marks its tab as current, scrolls to the top and tells the page scripts it appeared. The new page
 * slides in from the side of its tab: a tab to the right of the current one brings its page in from the right, and
 * the other way round, so the pages feel laid out in a row like the tabs.
 */
function showPage(name, { back = false } = {}) {
  const direction = Math.sign(tabIndex(name) - tabIndex(currentPageName));
  const leavingChat = currentPageName === "chat" && name !== "chat";
  const samePage = currentPageName === name;
  currentPageName = name;
  // The page on screen, for the styles that change with it (the chat hides the tab bar)
  document.body.dataset.page = name;
  tabsPinned = false;
  syncTabBarMode();
  appPages.forEach((page) => {
    const isTarget = page.dataset.page === name;
    if (isTarget) {
      // The chat animates its own parts (chat-layout.css); leaving it is closing a screen
      if (name === "chat") delete page.dataset.enter;
      else if (leavingChat) page.dataset.enter = "back";
      else if (direction > 0) page.dataset.enter = "right";
      else if (direction < 0) page.dataset.enter = "left";
      // Back to a page under the same tab (the letters back to the photos): a soft step back
      else if (back) page.dataset.enter = "back";
      // Into a page opened from a button on its tab's page (the letters, the countdowns): a soft step in
      else if (!samePage) page.dataset.enter = "forward";
      else delete page.dataset.enter;
    }
    page.classList.toggle("is-active", isTarget);
  });
  appTabs.forEach((tab) => {
    const isCurrent = tab.dataset.tab === tabOf(name);
    tab.classList.toggle("is-current", isCurrent);
    if (isCurrent) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  if (leavingChat) {
    // Out of the chat the bar comes back with its circle still on the chat tab, then slides to the page she returns
    // to, the same move as going in, the other way
    tabBar.style.setProperty("--tab-index", tabIndex("chat"));
    tabBar.classList.add("is-returning");
    setTimeout(() => tabBar.classList.remove("is-returning"), BAR_RETURN_MS);
    void tabBar.offsetWidth;
    requestAnimationFrame(() => moveTabIndicator(name));
  } else {
    moveTabIndicator(name);
  }
  window.scrollTo({ top: 0 });
  document.dispatchEvent(new CustomEvent("page:show", { detail: name }));
  keepPage(name);
}

/** The page Back goes to from a page: home for the tab pages, the page a sub-page belongs to, and for the chat the page
 * it was opened from. Home has none (Back leaves the app). */
let chatReturn = DEFAULT_PAGE;
function parentOf(name) {
  if (name === DEFAULT_PAGE) return null;
  if (name === "chat") return chatReturn === "chat" ? DEFAULT_PAGE : chatReturn;
  if (TAB_OF_PAGE[name]) return PARENT_OF_PAGE[name] ?? tabOf(name);
  return DEFAULT_PAGE;
}

/** Starts the app's history on the home entry every time the story opens, so a reload never lands on another page. */
function setUpHistory() {
  history.replaceState({ app: "home", depth: 0 }, "", `#${DEFAULT_PAGE}`);
}

/** Points the history at a page: home is the first entry (anything above it is dropped), any other page is the one
 * entry above home, pushed the first time and replaced after that, so the history never grows. */
function recordPage(name) {
  const depth = history.state?.depth ?? 0;
  if (name === DEFAULT_PAGE) {
    if (depth > 0) history.go(-depth);
    else history.replaceState({ app: "home", depth: 0 }, "", `#${DEFAULT_PAGE}`);
  } else if (depth === 0) {
    history.pushState({ app: "page", depth: 1 }, "", `#${name}`);
  } else {
    history.replaceState({ app: "page", depth }, "", `#${name}`);
  }
}

/** The sound of entering a page; left out when a popup comes up with the page. */
function pageSound() {
  setTimeout(() => {
    if (!sheet.open || sheet.classList.contains("is-closing")) playSound("page");
  }, 0);
}

/** Moves to a page: shows it at once and points the history at it. */
function goToPage(name, { back = false } = {}) {
  if (name === currentPageName) return;
  if (name === "chat") chatReturn = currentPageName;
  // A sheet still open (or closing) lets go of its history step now, or its closing would step back off the new page
  closeLayersForPageChange();
  showPage(name, { back });
  pageSound();
  recordPage(name);
}

/** The phone's Back (or a link that changed the address): steps up one level, see the top of this file. */
window.addEventListener("popstate", () => {
  const landed = pageFromHash();
  // A layer (a sheet, the photo viewer, the game) was closed and the page stays, or home was reached on purpose
  if (landed === currentPageName) return;
  // A link or a script changed the address (not a step back): that page opens like from its button
  if (history.state === null) {
    // The link added an entry above the one she was on: home's (0) or the open page's (1)
    history.replaceState({ app: "page", depth: currentPageName === DEFAULT_PAGE ? 1 : 2 }, "", location.hash);
    openPage(landed);
    return;
  }
  const depth = history.state.depth ?? 0;
  if (currentPageName === DEFAULT_PAGE) {
    // Already home: an old entry left under it (a layer that closed with its page); go down to the first entry
    if (depth > 0) history.go(-depth);
    return;
  }
  const target = parentOf(currentPageName);
  showPage(target, { back: true });
  pageSound();
  if (target === DEFAULT_PAGE) {
    if (depth > 0) history.go(-depth);
    else history.replaceState({ app: "home", depth: 0 }, "", `#${DEFAULT_PAGE}`);
  } else if (depth === 0) {
    history.pushState({ app: "page", depth: 1 }, "", `#${target}`);
  } else {
    history.replaceState({ app: "page", depth }, "", `#${target}`);
  }
});

/** Opens a page asked for by another part of the app (the chat from a coupon, a letter, a notification). */
function openPage(name) {
  if (!APP_PAGES.includes(name) || isLocked(name)) return;
  if (name === "chat" && currentPageName !== "chat") {
    const tab = document.querySelector('.tab[data-tab="chat"]');
    if (tab && !tabBar.hidden) lightTab(tab);
  }
  goToPage(name);
}
document.addEventListener("app:open", (event) => openPage(event.detail));

// Browsers that do not report a link's address change as a history step: the same as above
window.addEventListener("hashchange", () => {
  const name = pageFromHash();
  if (name === currentPageName || history.state !== null) return;
  history.replaceState({ app: "page", depth: currentPageName === DEFAULT_PAGE ? 1 : 2 }, "", location.hash);
  openPage(name);
});

let chatOpening = false;

/** Lights a tab and slides the ink to it, so a tap is felt before the page changes. */
function lightTab(tab) {
  moveTabIndicator(tab.dataset.tab);
  appTabs.forEach((other) => other.classList.toggle("is-current", other === tab));
}

appTabs.forEach((tab) => {
  tab.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    if (tab.dataset.tab === "chat" && currentPageName !== "chat") {
      if (chatOpening) return;
      chatOpening = true;
      lightTab(tab);
      setTimeout(() => {
        chatOpening = false;
        goToPage("chat");
      }, CHAT_OPEN_DELAY_MS);
      return;
    }
    // Pressing the tab of a page opened from a button on it (the photos under the letters, Memories Map under the
    // countdowns) goes back to that page
    if (tab.dataset.tab !== currentPageName && tab.dataset.tab === tabOf(currentPageName)) {
      closeSubpage(currentPageName);
      return;
    }
    // Pressing home while the game covers the home page closes the game
    if (tab.dataset.tab === DEFAULT_PAGE && currentPageName === DEFAULT_PAGE) {
      document.dispatchEvent(new CustomEvent("game:close", { detail: tab }));
      return;
    }
    goToPage(tab.dataset.tab);
  });
});

// Pages opened from a round button on home: the menu and the games. The back arrow there (or Back) returns home.
const SUBPAGE_BUTTONS = [
  { page: "menu", open: "menu-button" },
  { page: "games", open: "game-button" },
];

/** Leaves a page opened from a button, back to the page it belongs to. */
function closeSubpage(name) {
  if (currentPageName === name) goToPage(parentOf(name), { back: true });
}

// The round buttons that open and close pages change the page with the page's own short move; the circle reveal
// stays the theme button's alone
SUBPAGE_BUTTONS.forEach(({ page, open }) => {
  document.getElementById(open)?.addEventListener("click", (event) => {
    event.preventDefault();
    if (!isLocked(page)) goToPage(page);
  });
});

// The back arrow at the top right of every page but home: like the phone's Back, one step up (the chat returns to the
// page she opened it from)
document.addEventListener("click", (event) => {
  if (!event.target.closest?.(".page-back")) return;
  const target = parentOf(currentPageName);
  if (target) goToPage(target, { back: true });
});

/** Inside a Median app, turns off its own swipe-for-back/forward gesture, which would steal the horizontal swipes the app uses itself. */
function disableAppSwipeGestures() {
  try {
    window.median?.android?.swipeGestures?.disable?.();
  } catch {
    // Outside Median there is no bridge; nothing to turn off
  }
}

disableAppSwipeGestures();
// The bridge can arrive after this script runs, and a WebView may re-enable the gesture when it comes back to the foreground
document.addEventListener("median_library_ready", disableAppSwipeGestures);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) disableAppSwipeGestures();
});

// The time away is counted from when they left, not from when the page was opened (resume.js)
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !tabBar.hidden) keepPage(currentPageName);
});

// The pages change only by a tap; a finger on the home map pans it (map-pan.js)
setUpMapPan();

// The tab bar appears only after the intro envelope is opened
document.addEventListener(
  "story:open",
  () => {
    tabBar.hidden = false;
    setUpHistory();
    showPage(DEFAULT_PAGE);
    if (resumePage) openPage(resumePage);
  },
  { once: true },
);
