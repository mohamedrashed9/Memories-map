// js/scroll-fade.js
// Every scrolling list in the app melts away softly at an edge where there is more to scroll, like the chat, instead of
// being cut by a hard line. An edge with nothing beyond it stays sharp, so the first and last items are never faded.
// The styles (css/base.css) read --fade-top and --fade-bottom, set here as the list scrolls.

const LISTS = ".timeline, .games-body, .jar-body, .year-content, .recipes-body, .recipe-body, .occasions-list, .wallet-list, .score-past, .menu-results, .album-view, .chat-album-grid, .trash-list, .date-pick-grid, #sheet-body";
// Rows that scroll sideways melt away at a side with more beyond it (--fade-left, --fade-right)
const ROWS = ".menu-taste-track, .year-months-track, .letters-month-line";
const FADE_PX = 28;

/** Sets how far each edge of a list fades: only where something is hidden past it. */
function updateFade(list) {
  const hiddenAbove = list.scrollTop > 1;
  const hiddenBelow = list.scrollTop + list.clientHeight < list.scrollHeight - 1;
  list.style.setProperty("--fade-top", hiddenAbove ? `${FADE_PX}px` : "0px");
  list.style.setProperty("--fade-bottom", hiddenBelow ? `${FADE_PX}px` : "0px");
}

/** The same for a sideways row: looked at by where its first and last things are, so it works whichever way it reads. */
function updateRowFade(row) {
  const items = [...row.children].filter((child) => !child.classList.contains("seg-ink") && child.offsetWidth > 0);
  const box = row.getBoundingClientRect();
  const padding = parseFloat(getComputedStyle(row).paddingLeft) || 0;
  const hiddenLeft = items.some((child) => child.getBoundingClientRect().left < box.left + padding - 1);
  const hiddenRight = items.some((child) => child.getBoundingClientRect().right > box.right - padding + 1);
  row.style.setProperty("--fade-left", hiddenLeft ? `${FADE_PX}px` : "0px");
  row.style.setProperty("--fade-right", hiddenRight ? `${FADE_PX}px` : "0px");
}

function updateAll() {
  document.querySelectorAll(LISTS).forEach(updateFade);
  document.querySelectorAll(ROWS).forEach(updateRowFade);
}

document.addEventListener(
  "scroll",
  (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.matches(LISTS)) updateFade(event.target);
    else if (event.target.matches(ROWS)) updateRowFade(event.target);
  },
  { capture: true, passive: true },
);

// Lists fill and change size after they are drawn: looked at again on the next frame after any change
let queued = false;
function queueUpdate() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    updateAll();
  });
}

new MutationObserver(queueUpdate).observe(document.body, { childList: true, subtree: true });
window.addEventListener("resize", queueUpdate);
document.addEventListener("page:show", queueUpdate);
queueUpdate();
