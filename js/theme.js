// js/theme.js
// Dark and light looks, switched with the round button on every page. Loaded in the head, before anything is
// painted, so a page opened in the light look never flashes dark first. The page starts dark until she switches it,
// and her choice is remembered for the next visit. The new look spreads over the screen as a circle that grows
// from the button.

// These two must match the page colours (--ink in base.css, the theme-color meta tag in index.html);
// they are written here because this file runs before the stylesheet is loaded.
const DARK_THEME_COLOR = "#140d10";
const LIGHT_THEME_COLOR = "#f6eee4";
const THEME_STORAGE_KEY = "theme-choice";
// How long the new look takes to spread from the button over the whole screen
const THEME_REVEAL_MS = 650;
// If the browser has not started the page transition by then, it is not going to, and the ripple is shown instead
const TRANSITION_START_WAIT_MS = 400;
// Milliseconds after a colour change when the status bar text style is sent, to land after the app's own update
const STATUS_BAR_STYLE_DELAYS = [150, 700];

// No one is signed in on this phone yet (or only with the sign-in from before the live version): the sign-in screen
// shows from the first paint (see cloud-sync.js)
try {
  if (!JSON.parse(localStorage.getItem("cloud-auth") || "null")?.sdk) document.documentElement.dataset.auth = "needed";
} catch {
  document.documentElement.dataset.auth = "needed";
}

/** The browser bar colour of the given theme ("dark" or "light"). */
const themeColor = (theme) => (theme === "light" ? LIGHT_THEME_COLOR : DARK_THEME_COLOR);

/** The theme she picked with the button ("dark" or "light"); dark when she has not picked one. */
function readThemeChoice() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

/** Remembers her pick; where storage is blocked the choice simply lasts until the page closes. */
function saveThemeChoice(theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private mode or full storage: the look still changes, it just is not remembered
  }
}

/**
 * Colours the browser bar. The tag is replaced rather than edited, because some mobile browsers only pick up a new
 * bar colour when a fresh tag appears; the colour scheme is pinned to the theme so the system parts of the page
 * (bars, scrollbars, form controls) follow the page, not the phone's own setting.
 */
function paintBrowserBar(theme) {
  const bar = document.createElement("meta");
  bar.name = "theme-color";
  bar.content = themeColor(theme);
  const old = document.querySelector('meta[name="theme-color"]');
  if (old) old.replaceWith(bar);
  else document.head.append(bar);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", theme);
}

// Pause between two colour steps while the native bars fade; the bridge is asynchronous, so steps closer than this pile up
const BAR_FADE_STEP_MS = 50;

// The colour the native bars were last given; null until the bridge has taken one
let lastBarColor = null;
// Bumped on every new fade so an older fade stops when a newer one starts
let barFadeId = 0;

/** The colour between two "#rrggbb" colours; `amount` is 0 for the first and 1 for the second. */
function mixColors(from, to, amount) {
  const channel = (hex, index) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  const mixed = [0, 1, 2].map((index) => {
    const start = channel(from, index);
    return Math.round(start + (channel(to, index) - start) * amount);
  });
  return `#${mixed.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** Gives the native bars one colour; the Android navigation bar has its own call and takes the colour without the "#". */
function setBarColor(bridge, color) {
  bridge.statusbar?.set({ color, overlay: false });
  bridge.systemNavBar?.set({ color: color.replace("#", "") });
}

/**
 * Tells the Median app wrapper to colour its status bar and Android navigation bar for the given theme.
 * The look is chosen with the page button, so the app cannot follow it on its own (it only follows the phone's setting).
 * The native bars cannot be animated with CSS, so a change of look fades their colour step by step over the same time
 * as the page reveal; the first colour after load is set at once.
 * Does nothing in a normal browser, where the Median bridge does not exist.
 */
function tintAppBars(theme) {
  const bridge = window.median;
  if (!bridge) return;
  const textStyle = theme !== "light" ? "dark" : "light";
  const target = themeColor(theme);
  const fadeId = ++barFadeId;
  try {
    const start = lastBarColor;
    lastBarColor = target;
    if (!start || start === target) {
      setBarColor(bridge, target);
      bridge.systemNavBar?.set({ style: textStyle });
    } else {
      const startedAt = performance.now();
      const step = () => {
        if (fadeId !== barFadeId) return;
        const progress = Math.min((performance.now() - startedAt) / THEME_REVEAL_MS, 1);
        setBarColor(bridge, mixColors(start, target, progress));
        if (progress < 1) setTimeout(step, BAR_FADE_STEP_MS);
      };
      step();
      // The icon style cannot fade, so it flips halfway, where the bar colour passes the middle
      setTimeout(() => {
        if (fadeId === barFadeId) bridge.systemNavBar?.set({ style: textStyle });
      }, THEME_REVEAL_MS / 2);
    }
    // The text style goes in its own calls: sent together with the colour, the app picked the text colour itself and got it backwards
    for (const delay of STATUS_BAR_STYLE_DELAYS) {
      setTimeout(() => {
        if (document.documentElement.dataset.theme === theme) bridge.statusbar?.set({ style: textStyle });
      }, delay + (start && start !== target ? THEME_REVEAL_MS / 2 : 0));
    }
  } catch {
    // The bridge is not ready or the feature is missing on this platform; the app keeps its own colours
  }
}

/** The Median bridge loads after the page, so the bars are tinted again for the current look once it is ready. */
window.median_library_ready = function () {
  tintAppBars(document.documentElement.dataset.theme);
};

/** Shows the given theme and colours the browser bar and the button's state to match. */
function showTheme(theme) {
  document.documentElement.dataset.theme = theme;
  paintBrowserBar(theme);
  tintAppBars(theme);
  document.getElementById("theme-toggle")?.setAttribute("aria-pressed", String(theme === "light"));
}

/** Resolves when the animation is done; if the page does not run it (a hidden page), it is finished by force so nothing gets stuck. */
function finishWithin(animation, durationMs) {
  const forceTimer = setTimeout(() => animation.finish(), durationMs + 300);
  return animation.finished.finally(() => clearTimeout(forceTimer));
}

/** The distance from a point to the farthest corner of the screen: a circle this big, centred there, covers everything. */
function reachRadius({ x, y }) {
  return Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
}

/**
 * Where the browser cannot animate between two page states: the page switches at once and a soft ring of the new
 * theme's colour spreads from the button and fades, so nothing on the page is ever hidden.
 */
function rippleTheme(color, origin) {
  const ring = document.createElement("div");
  ring.className = "theme-ripple";
  ring.style.setProperty("--ripple-color", color);
  ring.style.left = `${origin.x}px`;
  ring.style.top = `${origin.y}px`;
  ring.style.width = ring.style.height = `${reachRadius(origin) * 2}px`;
  document.body.append(ring);
  const spread = ring.animate(
    [
      { transform: "translate(-50%, -50%) scale(0)", opacity: 0.9 },
      { transform: "translate(-50%, -50%) scale(1)", opacity: 0 },
    ],
    { duration: THEME_REVEAL_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" },
  );
  finishWithin(spread, THEME_REVEAL_MS).finally(() => ring.remove());
}

/**
 * Applies a change to the page (`apply`) with a circle that grows from `origin`, showing the new state inside it and the
 * old one outside, until it covers the screen. It uses the browser's page transitions; where those do not start, the
 * change is applied at once with a ripple of `rippleColor`. Where animations are unavailable, it just applies it.
 * Shared by the theme button and the game button in the tab bar.
 */
function revealChange(apply, origin, rippleColor) {
  // The reveal is a single motion she starts herself, and phones often report "reduced motion" just from battery
  // saver, which would hide it for good; so only a missing animation API skips it.
  if (!document.body.animate) {
    apply();
    return;
  }
  if (!document.startViewTransition) {
    apply();
    rippleTheme(rippleColor, origin);
    return;
  }
  const radius = reachRadius(origin);
  // The change must run exactly once, whichever of the transition, the give-up timer or the error path gets there first
  let applied = false;
  // What the change returns (a promise, for a change that ends later) is passed on, so the reveal waits for it
  const applyOnce = () => {
    if (applied) return undefined;
    applied = true;
    return apply();
  };
  const transition = document.startViewTransition(applyOnce);
  const giveUpTimer = setTimeout(() => {
    transition.skipTransition();
    applyOnce();
    rippleTheme(rippleColor, origin);
  }, TRANSITION_START_WAIT_MS);
  transition.ready
    .then(() => {
      clearTimeout(giveUpTimer);
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${origin.x}px ${origin.y}px)`, `circle(${radius}px at ${origin.x}px ${origin.y}px)`] },
        { duration: THEME_REVEAL_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {
      // The transition was skipped (for example the page was hidden); the theme is already switched
      clearTimeout(giveUpTimer);
      applyOnce();
    });
}

/** The centre of an element, the point the reveal circle grows from. */
function centerOf(element) {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** Lets other scripts (the game button, the round buttons that open and close pages) run a change with the same circle reveal as the theme. */
window.revealFromElement = (apply, element) =>
  revealChange(apply, centerOf(element), themeColor(document.documentElement.dataset.theme));

/** Flips between dark and light when the button is pressed, and remembers it. */
function toggleTheme(event) {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  saveThemeChoice(next);
  revealChange(() => showTheme(next), centerOf(event.currentTarget), themeColor(next));
}

showTheme(readThemeChoice());
// The button lives in the body, which does not exist yet while this runs in the head
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("theme-toggle")?.addEventListener("click", toggleTheme);
  showTheme(readThemeChoice());
});

// The button shows on every page; tabs.js announces the first page after the intro, so it stays hidden until then
document.addEventListener("page:show", () => {
  const button = document.getElementById("theme-toggle");
  if (button) button.hidden = false;
});
