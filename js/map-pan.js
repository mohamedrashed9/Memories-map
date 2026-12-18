// js/map-pan.js
// The home map moves under the finger every way and glides on a little after a flick, like any map. The pages never
// change by a swipe (the owner's rule: the tabs change only by a tap), so every drag on the map pans it.
// (The browser moves nothing by itself there, see .map-scroller.)

const GLIDE_FRICTION = 0.94; // the speed kept from one frame (16ms) to the next once the finger lets go
const GLIDE_MIN_SPEED = 0.02; // px per ms
const SPEED_WINDOW_MS = 90; // how far back the finger's speed is measured
let mapGesture = null;
let glideFrame = 0;

/** True while a sheet or the photo viewer is open above the pages. */
function isOverlayOpen() {
  return Boolean(document.querySelector("dialog[open], .lightbox:not([hidden])"));
}

/** The finger's speed (px per ms, each way) over its last moments. */
function fingerSpeed(gesture) {
  const now = gesture.samples.at(-1);
  const then = gesture.samples.find((sample) => now.t - sample.t <= SPEED_WINDOW_MS) ?? gesture.samples[0];
  const elapsed = Math.max(1, now.t - then.t);
  return { x: (now.x - then.x) / elapsed, y: (now.y - then.y) / elapsed };
}

/** Moves the map with the finger. */
function moveOnMap(touch) {
  const gesture = mapGesture;
  gesture.samples.push({ x: touch.clientX, y: touch.clientY, t: performance.now() });
  if (gesture.samples.length > 12) gesture.samples.shift();
  gesture.scroller.scrollLeft = gesture.left - (touch.clientX - gesture.x);
  gesture.scroller.scrollTop = gesture.top - (touch.clientY - gesture.y);
}

/** After the finger lets go, the map glides on and slows down to a stop. */
function glide(scroller, speed) {
  let { x, y } = speed;
  let last = performance.now();
  const step = (now) => {
    const frames = (now - last) / 16;
    last = now;
    scroller.scrollLeft -= x * 16 * frames;
    scroller.scrollTop -= y * 16 * frames;
    const keep = GLIDE_FRICTION ** frames;
    x *= keep;
    y *= keep;
    glideFrame = Math.hypot(x, y) > GLIDE_MIN_SPEED ? requestAnimationFrame(step) : 0;
  };
  glideFrame = requestAnimationFrame(step);
}

/** The finger left the map: a quick pan glides on. */
function endMapGesture() {
  const gesture = mapGesture;
  mapGesture = null;
  if (gesture && gesture.samples.length > 1 && performance.now() - gesture.samples.at(-1).t < 60) glide(gesture.scroller, fingerSpeed(gesture));
}

/** Starts panning the home map under the finger. Called once by tabs.js. */
export function setUpMapPan() {
  document.addEventListener(
    "touchstart",
    (event) => {
      cancelAnimationFrame(glideFrame); // a finger on the map stops its glide, as on any map
      const touch = event.touches[0];
      const scroller = event.touches.length === 1 && !isOverlayOpen() && !event.target.closest(".home-months") ? event.target.closest("[data-map-pan]") : null;
      mapGesture = scroller
        ? { scroller, x: touch.clientX, y: touch.clientY, left: scroller.scrollLeft, top: scroller.scrollTop, samples: [{ x: touch.clientX, y: touch.clientY, t: performance.now() }] }
        : null;
    },
    { passive: true },
  );
  document.addEventListener(
    "touchmove",
    (event) => {
      if (mapGesture && event.touches.length === 1) moveOnMap(event.touches[0]);
    },
    { passive: true },
  );
  document.addEventListener("touchend", endMapGesture, { passive: true });
  document.addEventListener("touchcancel", () => (mapGesture = null), { passive: true });
}
