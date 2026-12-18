// js/segmented-slide.js
// Every segmented switch (the taste switch of the menu, the browse/album switch of the photos) moves like the bottom tab
// bar: the same three drops of ink (a lead drop, the body and a small trailing one) run to the picked option and the goo
// filter melts them into one stretching blob that settles into the pill (see .tab-ink in css/tab-bar.css).
// The pill is placed from the option that has aria-checked="true", so the pages only keep setting that attribute.

const GROUPS = ".year-months, .games-switch, .menu-taste, .album-tabs, .year-list, .menu-segment, .plan-kinds";

/** Puts the pill under the picked option. Returns false while the switch cannot be measured (its page is hidden). */
const BLEED = 14; // how far the ink layer reaches past the switch, so the blur has room
const TRAIL = 6; // the trailing drop is this much smaller on every side

/** A switch that scrolls sideways keeps its options in a track (padded by BLEED, so the ink has room inside it); the ink then
 * lives in the track and its pieces are placed from the track's own corner. */
const hostOf = (group) => group.querySelector(".menu-taste-track, .year-list-track, .year-months-track") ?? group;

function place(group, ink) {
  const host = hostOf(group);
  const picked = host.querySelector('[aria-checked="true"]:not([hidden])');
  if (!picked || !group.offsetWidth) return false;
  const bleed = host === group ? BLEED : 0;
  if (host !== group) {
    ink.style.width = `${host.scrollWidth}px`;
    ink.style.height = `${host.clientHeight}px`;
  }
  ink.querySelectorAll("i").forEach((drop, index) => {
    const inset = index === 2 ? TRAIL : 0;
    drop.style.width = `${picked.offsetWidth - inset * 2}px`;
    drop.style.height = `${picked.offsetHeight - inset * 2}px`;
    drop.style.transform = `translate(${picked.offsetLeft + bleed + inset}px, ${picked.offsetTop + bleed + inset}px)`;
  });
  return true;
}

function setUp(group) {
  const ink = document.createElement("span");
  ink.className = "seg-ink";
  ink.setAttribute("aria-hidden", "true");
  ink.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
  const host = hostOf(group);
  if (host !== group) ink.classList.add("is-inset");
  host.prepend(ink);
  host.classList.add("has-thumb");
  let placedOnce = false;
  const update = () => {
    if (!place(group, ink)) return;
    if (placedOnce) return;
    // First placement: show the pill where it belongs, and only let it slide from the next change on
    placedOnce = true;
    ink.classList.add("is-placed");
    requestAnimationFrame(() => requestAnimationFrame(() => host.classList.add("is-ready")));
  };
  new MutationObserver(update).observe(host, { attributes: true, attributeFilter: ["aria-checked"], childList: true, characterData: true, subtree: true });
  new ResizeObserver(update).observe(group);
  // Taking the picked option into view when the switch scrolls
  host.addEventListener("click", (event) => event.target.closest?.("[aria-checked]")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }));
  // A switch inside a popup goes away with it: then it stops listening
  const gone = new AbortController();
  document.addEventListener("page:show", () => (group.isConnected ? requestAnimationFrame(update) : gone.abort()), { signal: gone.signal });
  update();
}

document.querySelectorAll(GROUPS).forEach(setUp);
// The switches built later, inside popups, as they appear
new MutationObserver((changes) => {
  changes.forEach((change) =>
    change.addedNodes.forEach((node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      [...(node.matches(GROUPS) ? [node] : []), ...node.querySelectorAll(GROUPS)].filter((group) => !hostOf(group).classList.contains("has-thumb")).forEach(setUp);
    }),
  );
}).observe(document.body, { childList: true, subtree: true });
