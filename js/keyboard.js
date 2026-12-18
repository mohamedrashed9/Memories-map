// js/keyboard.js
// Keeps the screen still while the phone's keyboard is open. When a field gets the focus, the browser tries to bring
// it into view by scrolling whatever can scroll, even boxes set to overflow: hidden, and that pushes the title cards
// and the sign-in heading off the top. The pages never scroll as a whole, so anything that moves them is put back at
// once. The keyboard's height is kept in --keyboard (0px while it is closed), and body.keyboard-open is set while it
// is up, for the layouts that need to make room for it. Where the phone does not shrink the page for the keyboard but
// slides the visible part of it up instead (some app WebViews do), the part still visible is kept in --vv-top and
// --vv-height, so the chat can sit exactly in it with its title on screen (see chat.css).

const root = document.documentElement;
const viewport = window.visualViewport;
// A drop in the visible height bigger than this means the keyboard is up (a browser bar coming and going is smaller)
const KEYBOARD_MIN_PX = 120;
let fullHeight = window.innerHeight;

/** Puts back the page and every page box that the browser scrolled to show the field. */
function holdStill() {
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  document.querySelectorAll(".page, .app, .login-screen").forEach((box) => {
    if (box.scrollTop) box.scrollTop = 0;
  });
}

/** Where the visible part of the page is, while the keyboard is up. */
function syncVisible(open) {
  root.style.setProperty("--vv-top", `${open && viewport ? Math.max(0, Math.round(viewport.offsetTop)) : 0}px`);
  root.style.setProperty("--vv-height", open && viewport ? `${Math.round(viewport.height)}px` : "100%");
}

function sync() {
  const visible = viewport ? viewport.height : window.innerHeight;
  // With the keyboard closed the visible height is the whole screen; remember it (it changes on rotation)
  if (!document.activeElement?.matches?.("input, textarea")) fullHeight = Math.max(window.innerHeight, visible);
  const keyboard = Math.max(0, Math.round(fullHeight - visible));
  const open = keyboard > KEYBOARD_MIN_PX;
  root.style.setProperty("--keyboard", `${open ? keyboard : 0}px`);
  document.body.classList.toggle("keyboard-open", open);
  syncVisible(open);
  holdStill();
}

viewport?.addEventListener("resize", sync);
viewport?.addEventListener("scroll", () => {
  holdStill();
  syncVisible(document.body.classList.contains("keyboard-open"));
});
window.addEventListener("resize", sync);
window.addEventListener("scroll", holdStill, { passive: true });
document.addEventListener("focusin", () => requestAnimationFrame(holdStill));
document.addEventListener("focusout", () => setTimeout(sync, 100));
// The page boxes themselves: put back the moment the browser scrolls one of them
document.addEventListener("scroll", (event) => {
  if (event.target instanceof Element && event.target.matches(".page, .app, .login-screen")) event.target.scrollTop = 0;
}, { capture: true, passive: true });
sync();
