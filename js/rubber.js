// js/rubber.js
// The app's rule: a finger that drags up or down always gets an answer. Where there is nothing (left) to scroll that way,
// what is under the finger gives a little and springs back when it lifts. Lists that can still scroll just scroll.

/** The furthest the content gives, however far the finger goes. */
const MAX_PX = 90;
const GIVE = 0.55;
const DECIDE_PX = 6;
const BACK = "translate 0.45s cubic-bezier(0.22, 1, 0.36, 1)";
// What keeps the drag to itself: the things a finger draws on, throws or types in
const OWN = "canvas, input, textarea, select, #scratch-card, .swipe-card, .home-months, .menu-list.is-sorting, .game-box--round";
// What stays where it is while the rest of a page or a list gives
const STILL = ".page-head, .map-head, .sheet-close, #sheet-close";

let gesture = null;

const scrolls = (element) => /auto|scroll/.test(getComputedStyle(element).overflowY);

/** The scrolling boxes the finger is in, from the nearest one out. */
function scrollersOf(target) {
  const found = [];
  for (let element = target; element && element !== document.body; element = element.parentElement) {
    if (scrolls(element)) found.push(element);
  }
  return found;
}

const canScroll = (element, down) => (down ? element.scrollTop > 1 : element.scrollTop + element.clientHeight < element.scrollHeight - 1);

/** What gives under this finger: the inside of the list, popup or page it is on. */
function contentOf(target, scroller) {
  const box = scroller ?? target.closest("dialog[open], .page, .login-screen, .game-screen");
  if (!box) return { box: null, items: [] };
  const items = [...box.children].filter((child) => {
    if (child.matches(STILL) || !child.offsetHeight) return false;
    const { position } = getComputedStyle(child);
    // A page's floating buttons keep their place; inside a list everything scrolls together
    return position !== "fixed" && position !== "sticky" && (scroller || position !== "absolute");
  });
  return { box, items };
}

/** A list that gives melts away at the edge its content leaves by, like any scrolling one. */
function fadeEdges(box, offset) {
  if (!box || !scrolls(box)) return;
  box.style.setProperty(offset > 0 ? "--fade-bottom" : "--fade-top", offset ? "28px" : "0px");
}

function release() {
  const was = gesture;
  gesture = null;
  if (!was?.offset) return;
  was.items.forEach((item) => {
    item.style.transition = BACK;
    item.style.translate = "0 0";
    item.addEventListener("transitionend", () => (item.style.transition = item.style.translate = ""), { once: true });
  });
  fadeEdges(was.box, 0);
}

document.addEventListener(
  "touchstart",
  (event) => {
    release();
    const { target } = event;
    if (event.touches.length !== 1 || !(target instanceof Element) || target.closest(OWN)) return;
    const touch = event.touches[0];
    gesture = { target, x: touch.clientX, y: touch.clientY, down: null, items: null, box: null, offset: 0 };
  },
  { passive: true },
);

document.addEventListener(
  "touchmove",
  (event) => {
    if (!gesture) return;
    if (event.touches.length !== 1) return release();
    const touch = event.touches[0];
    const dx = touch.clientX - gesture.x;
    const dy = touch.clientY - gesture.y;
    if (gesture.down === null) {
      if (Math.hypot(dx, dy) < DECIDE_PX) return;
      // Sideways drags belong to the page swipes and the rows
      if (Math.abs(dx) >= Math.abs(dy)) return void (gesture = null);
      gesture.down = dy > 0;
      const scrollers = scrollersOf(gesture.target);
      if (scrollers.some((element) => canScroll(element, gesture.down))) return void (gesture = null);
      Object.assign(gesture, contentOf(gesture.target, scrollers[0]));
    }
    // Only the way it set off: coming back past the start rests there
    const far = Math.max(0, gesture.down ? dy : -dy);
    const give = MAX_PX * (1 - 1 / ((far * GIVE) / MAX_PX + 1));
    gesture.offset = gesture.down ? give : -give;
    if (event.cancelable && give) event.preventDefault();
    gesture.items.forEach((item) => {
      item.style.transition = "none";
      item.style.translate = `0 ${gesture.offset}px`;
    });
    fadeEdges(gesture.box, gesture.offset);
  },
  { passive: false },
);

document.addEventListener("touchend", release, { passive: true });
document.addEventListener("touchcancel", release, { passive: true });
