// js/sea-trash.js
// Every trash but the photo album's is a bottle in the water. On the other pages it floats at the bottom left and
// comes up out of the water each time its page shows (page-bottle). The home map's trash is a bottle thrown in the sea: while the map is scrolled up or down it goes under, and a second
// after the map rests it comes up out of the water at another free place, leaning another way. Going to another page and
// back, or panning sideways, leaves it where it is. (A tap on it opens the trash: trash.js.)

const bottle = document.getElementById("sea-trash");
const page = bottle.closest(".page");
const map = document.getElementById("plan-map");

const SURFACE_AFTER_MS = 600;
// A scroll up or down shorter than this is a wobble of the finger
const SCROLLED_PX = 24;
// Coming back to the page, the map finds this month again by itself: that scroll is not hers
const RETURN_SCROLL_MS = 600;
const TRIES = 60;
// What the bottle must not float over
const TAKEN = ".map-pin, .page-head, #home-year, #home-months, .corner-button, .game-button, #theme-toggle, #sound-toggle, #locks-toggle:not([hidden]), #today-button:not([hidden]), #tab-bar";

const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** A free place on the page, preferably well away from where the bottle is now. */
function freeSpot() {
  const area = page.getBoundingClientRect();
  const width = bottle.offsetWidth;
  const height = bottle.offsetHeight;
  const taken = [...document.querySelectorAll(TAKEN)].map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > 0);
  const now = bottle.getBoundingClientRect();
  let best = null;
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const left = 8 + Math.random() * Math.max(0, area.width - width - 16);
    const top = 170 + Math.random() * Math.max(0, area.height - height - 190);
    const rect = { left: area.left + left, top: area.top + top, right: area.left + left + width, bottom: area.top + top + height };
    const covered = taken.filter((other) => overlaps(rect, other)).length;
    const far = Math.hypot(rect.left - now.left, rect.top - now.top);
    const score = Math.min(far, 220) - covered * 1000;
    if (!best || score > best.score) best = { left, top, score };
  }
  return best;
}

// Where the map stands now, and where it stood when the bottle last came up
let mapTop = null;
let restingTop = null;
let placed = false;
let returnedAt = 0;

const rise = bottle.querySelector(".sea-rise");
const float = bottle.querySelector(".sea-float");
const ripple = bottle.querySelector(".sea-ripple");

const between = (min, max) => min + Math.random() * (max - min);
const either = () => (Math.random() < 0.5 ? -1 : 1);

// How long the way up takes, and how many points draw it (enough that no corner shows between two)
const RISE_MS = 1500;
const POINTS = 48;
const DEPTH_PX = 40;

/** The way up as one gentle motion: it floats up, passes its place a little and settles, straightening as it comes.
 * Drawn from a single curve, so it never stops or changes speed suddenly on the way; where it starts from differs.
 * `grow` is how much bigger than the map's bottle the drawing is. */
function riseFrames(grow) {
  const side = either();
  const tilt = side * between(14, 30);
  const drift = side * between(4, 12) * grow;
  return Array.from({ length: POINTS + 1 }, (_, index) => {
    const t = index / POINTS;
    // A damped spring: 1 at the start, a small dip past 0, and at rest (no speed, no offset) at the end
    const left = Math.exp(-4.2 * t) * (Math.cos(5.2 * t) + 0.8 * Math.sin(5.2 * t)) * (1 - t * t * t);
    return { offset: t, transform: `translate(${(drift * left).toFixed(2)}px, ${(DEPTH_PX * grow * left).toFixed(2)}px) rotate(${(tilt * left).toFixed(2)}deg)` };
  });
}

/** One way up out of the water, from its start: the bottle rises, its own pace of bobbing is drawn, and a ring spreads
 * on the water. Used by the map's bottle and by the one of the empty trash (trash.js). */
export function playRise({ rise, float, ripple }, grow = 1) {
  [rise, ripple].forEach((part) => part.getAnimations().forEach((animation) => animation.cancel()));
  float.style.setProperty("--bob-time", `${between(2, 2.9).toFixed(2)}s`);
  float.style.setProperty("--bob-swing", `${between(4, 9).toFixed(1)}deg`);
  rise.animate(riseFrames(grow), { duration: RISE_MS, easing: "linear", fill: "backwards" });
  ripple.animate(
    [
      { opacity: 0, transform: "scale(0.4)" },
      { opacity: 0.6, transform: "scale(0.8)", offset: 0.25 },
      { opacity: 0, transform: `scale(${between(1.4, 1.7)})` },
    ],
    { duration: 1100, delay: RISE_MS * 0.15, easing: "ease-out" },
  );
}

/** Plays the map's bottle coming up. */
function emerge() {
  bottle.classList.remove("is-under");
  // The neck points right or left, and it floats at its own pace
  const size = between(0.9, 1.08);
  float.firstElementChild.style.cssText = `transform-origin:36px 34px;transform:scale(${either() * size}, ${size})`;
  playRise({ rise, float, ripple });
}

/** Brings the bottle up at a new place (it moves while still under, so it is never seen travelling). */
function surface() {
  if (bottle.hidden || document.body.dataset.page !== "home" || !page.getBoundingClientRect().width) return;
  const spot = freeSpot();
  bottle.style.left = `${Math.round(spot.left)}px`;
  bottle.style.top = `${Math.round(spot.top)}px`;
  bottle.style.rotate = `${Math.round(Math.random() * 24 - 12)}deg`;
  emerge();
  placed = true;
  restingTop = mapTop;
}

let waiting = 0;
function surfaceIn(ms) {
  clearTimeout(waiting);
  waiting = setTimeout(surface, ms);
}

// The map draws its scroller anew now and then, so the scroll is caught on its way down
map.addEventListener(
  "scroll",
  (event) => {
    mapTop = event.target.scrollTop;
    if (restingTop === null || Date.now() - returnedAt < RETURN_SCROLL_MS) {
      restingTop = mapTop;
      return;
    }
    if (!bottle.classList.contains("is-under") && Math.abs(mapTop - restingTop) < SCROLLED_PX) return;
    rise.getAnimations().forEach((animation) => animation.cancel());
    bottle.classList.add("is-under");
    surfaceIn(SURFACE_AFTER_MS);
  },
  { capture: true, passive: true },
);

// The first time (or once the button appears for this account) it starts under and comes up
function start() {
  bottle.classList.add("is-under");
  surfaceIn(500);
}

document.addEventListener("page:show", (event) => {
  if (event.detail !== "home") return;
  returnedAt = Date.now();
  if (!placed) return start();

/** The bottle of another page comes up out of the water each time the page shows. */
function riseOnPage(name) {
  const pageBottle = document.querySelector(`.page[data-page="${name}"] .page-bottle:not([hidden])`);
  if (!pageBottle) return;
  playRise({ rise: pageBottle.querySelector(".sea-rise"), float: pageBottle.querySelector(".sea-float"), ripple: pageBottle.querySelector(".sea-ripple") });
}
document.addEventListener("page:show", (event) => riseOnPage(event.detail));
  // Back on the page: the same place, coming up out of the water again
  clearTimeout(waiting);
  emerge();
});
// The first time, the cover is still over the page: it comes up once the cover has faded
document.addEventListener("story:open", () => {
  clearTimeout(waiting);
  bottle.classList.add("is-under");
  surfaceIn(900);
});
new MutationObserver(() => {
  if (!placed) start();
}).observe(bottle, { attributes: true, attributeFilter: ["hidden"] });
start();
