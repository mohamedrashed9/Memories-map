// js/month-strip.js
// The months under the home title card. Closed, it is a wine tab hanging from the card with the month in sight; a tap
// or a pull opens it into a strip of the twelve months, and the year then hangs under its middle in a wine tab like the
// closed one. The surface is one SVG path, so the tab and the strip read as one shape; the picked month's pill moves like the bottom tab bar (three
// drops of ink), melted only while it travels and a clean pill at rest.

import { pushLayer, releaseLayer, dropLayer } from "./sheet.js?v=c0efbc8f";

const SLOT = 60; // the room of one month
const TAB_W = 96;
const TAB_H = 30;
const BAR_H = 36;
const GAP = 10; // between the title card and the open strip
const PILL_W = 56;
const PILL_H = 28;
const OPEN_MS = 460;
const CLOSE_MS = 340;
// Picking a month takes as long as the clouds take to close, so the pill, the row and the clouds move together
const PICK_MS = 440;
// The strip stays through the turn (the clouds cover, then leave) before it closes
const PICK_CLOSE_MS = PICK_MS + 360;
const INK_PACE = 1.18; // the tab bar's own timings, stretched by this to fill PICK_MS

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (from, to, t) => from + (to - from) * t;
const soft = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const out = (t) => 1 - (1 - t) ** 4;

/** The CSS cubic-bezier as a function of time. */
function bezier(x1, y1, x2, y2) {
  const at = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step += 1) {
      const middle = (low + high) / 2;
      if (at(middle, x1, x2) < x) low = middle;
      else high = middle;
    }
    return at(low, y1, y2);
  };
}

// The lead drop, the body and the small tail (the same as .tab-ink in css/tab-bar.css)
const LEAD = bezier(0.45, 0, 0.2, 1.15);
const FOLLOW = bezier(0.45, 0, 0.2, 1);
const DROPS = [[LEAD, 240, 0], [FOLLOW, 280, 30], [FOLLOW, 320, 50]];

/**
 * Wires the strip that is in index.html (#month-dock). `onPick(index)` is a tap on another month, `onTap` is any tap
 * that opens, closes or picks (for its sound).
 */
export function createMonthStrip({ onPick, onTap }) {
  const dock = document.getElementById("month-dock");
  const paths = [...dock.querySelectorAll(".dock-line, .dock-fill")];
  const yearPaths = [...dock.querySelectorAll(".dock-year-line, .dock-year-fill")];
  const bar = dock.querySelector(".home-months");
  const track = bar.querySelector(".home-months-track");
  const ink = bar.querySelector(".month-ink");
  const yearButton = dock.querySelector(".home-year");
  const head = dock.parentElement.querySelector(".map-head");

  let buttons = [];
  let lit = 0;
  let empty = [];
  let p = 0; // how open it is
  let target = 0;
  let view = 0; // which month sits in the middle of the open strip
  let drops = [0, 0, 0]; // where each drop of the pill is
  let openFrame = 0;
  let moveFrame = 0;

  const width = () => dock.clientWidth;
  const barWidth = () => Math.min(width() - 36, 440);
  const headBottom = () => head.offsetTop + head.offsetHeight;
  // The row stops at its ends, like a list: January sits at the far right and December at the far left
  const rowEnd = () => (barWidth() / 2 - SLOT / 2 - 6) / SLOT;
  const rest = (month) => clamp(month, rowEnd(), 11 - rowEnd());
  const settle = () => {
    view = rest(lit);
    drops = [lit, lit, lit];
  };

  /** A rectangle with its own radius at the top and at the bottom, drawn clockwise. */
  const box = (l, t, r, b, top, bottom) =>
    `M${l + top} ${t}H${r - top}A${top} ${top} 0 0 1 ${r} ${t + top}V${b - bottom}A${bottom} ${bottom} 0 0 1 ${r - bottom} ${b}` +
    `H${l + bottom}A${bottom} ${bottom} 0 0 1 ${l} ${b - bottom}V${t + top}A${top} ${top} 0 0 1 ${l + top} ${t}Z`;
  /** The soft shoulders where a shape hangs from the one above it. */
  const shoulders = (l, r, y, size) =>
    size <= 0.2 ? "" : `M${l - size} ${y}H${l}V${y + size}A${size} ${size} 0 0 0 ${l - size} ${y}ZM${r} ${y}H${r + size}A${size} ${size} 0 0 0 ${r} ${y + size}Z`;

  function render() {
    if (dock.hidden || !buttons.length || !head.offsetHeight) {
      document.querySelectorAll(".is-under-months").forEach((button) => button.classList.remove("is-under-months"));
      return;
    }
    const W = width();
    const cx = W / 2;
    const hb = headBottom();
    const part = (from, to) => soft(clamp((p - from) / (to - from)));
    const down = part(0, 0.62); // the month comes down
    const wide = part(0.24, 0.9); // the others open right and left
    const yr = part(0.6, 1); // then the year
    const V = lerp(lit, view, wide); // closed, the month is in the middle of its tab
    const w = lerp(TAB_W, barWidth(), wide);
    const h = lerp(TAB_H, BAR_H, down);
    const top = lerp(hb - 1, hb + GAP, down);
    const left = cx - w / 2;
    const rt = (BAR_H / 2) * down;
    const rb = lerp(TAB_H / 2, BAR_H / 2, down);

    let shape = box(left, top, left + w, top + h, rt, rb);
    shape += shoulders(left, left + w, hb, 12 * (1 - clamp(down / 0.3)));
    // A short neck keeps it joined to the card, thinning until it lets go
    const k = clamp(down / 0.6);
    if (down > 0 && k < 1) {
      const neck = w * (1 - k * k);
      const a = cx - neck / 2;
      const b = cx + neck / 2;
      const pinch = neck * 0.42 * k * k;
      const middle = hb + (top - hb) / 2;
      const end = top + rt + 1;
      shape += `M${a} ${hb - 1}H${b}Q${b - pinch} ${middle} ${b} ${end}H${a}Q${a + pinch} ${middle} ${a} ${hb - 1}Z`;
    }
    paths.forEach((path) => path.setAttribute("d", shape));
    dock.style.setProperty("--dock-open", `${Math.round(part(0.05, 0.6) * 100)}%`);

    bar.style.cssText = `width:${w}px;height:${h}px;transform:translate(${left}px,${top}px);border-radius:${rt}px ${rt}px ${rb}px ${rb}px`;
    // The picked month only goes straight down; its row fills in around it
    // Closed, the name sits in the middle of the tab (which starts 1px up, behind the card)
    const middle = lerp((TAB_H + 1) / 2, h / 2, down);
    const lo = rowEnd();
    const pillShown = clamp((p - 0.18) / 0.52) > 0.12;
    buttons.forEach((button, index) => {
      const dx = (V - index) * SLOT;
      const picked = index === lit;
      // How far this month is from the middle of the strip
      const half = w / 2;
      // A side melts away only while there are more months beyond it
      const more = clamp(((dx > 0 ? V - lo : 11 - lo - V) * SLOT) / 44);
      const edge = 1 - lerp(1, more, wide) * (1 - clamp((half - Math.abs(dx) - 4) / 36));
      const opacity = picked ? 1 : edge * wide * (empty[index] ? 0.8 : 1);
      button.style.transform = `translate(${cx + dx - left - SLOT / 2}px,${middle - PILL_H / 2}px)`;
      button.style.opacity = opacity;
      button.style.visibility = opacity > 0.01 ? "visible" : "hidden";
      button.tabIndex = picked || target === 1 ? 0 : -1;
      button.classList.toggle("on-ink", picked && pillShown);
    });

    const grow = out(clamp((p - 0.18) / 0.52));
    const moving = Math.max(...drops) - Math.min(...drops) > 0.04;
    ink.style.opacity = clamp(grow * 3);
    ink.style.filter = moving ? "url(#goo-small)" : "none";
    [...ink.children].forEach((drop, index) => {
      const inset = index === 2 ? 6 : 0;
      const dw = lerp(38, PILL_W, grow) - inset * 2;
      const dh = lerp(20, PILL_H, grow) - inset * 2;
      drop.style.width = `${dw}px`;
      drop.style.height = `${dh}px`;
      drop.style.transform = `translate(${cx + (V - drops[index]) * SLOT - left - dw / 2}px,${middle - dh / 2}px)`;
    });
    // The year hangs under the open strip as the month hangs under the card
    const foot = top + h;
    const tabLeft = cx - TAB_W / 2;
    const tall = TAB_H * yr;
    const yearShape =
      yr > 0
        ? box(tabLeft, foot - 1, tabLeft + TAB_W, foot - 1 + tall, 0, Math.min(TAB_H / 2, tall / 2)) +
          shoulders(tabLeft, tabLeft + TAB_W, foot, 12 * yr)
        : "";
    yearPaths.forEach((path) => path.setAttribute("d", yearShape));
    yearButton.style.cssText = `width:${TAB_W}px;height:${TAB_H}px;transform:translate(${tabLeft}px,${foot}px);` +
      `opacity:${yr};visibility:${yr > 0 ? "visible" : "hidden"}`;
    bar.classList.toggle("is-open", p > 0.98);
    coverButtons();
  }

  /** The round buttons the open strip reaches give way to it (most of them are fixed above the whole page). */
  function coverButtons() {
    const strip = bar.getBoundingClientRect();
    document.querySelectorAll(".theme-toggle, .menu-button, .game-button").forEach((button) => {
      const box = button.getBoundingClientRect();
      const under = p > 0.02 && box.right > strip.left && box.left < strip.right && box.bottom > strip.top && box.top < strip.bottom;
      button.classList.toggle("is-under-months", under);
    });
  }

  // While it is open the strip is a layer, so Back closes it first (and only a second Back leaves the app)
  let layered = false;
  const closeByBack = () => {
    layered = false;
    close();
  };
  function syncLayer(opening) {
    if (opening === layered) return;
    layered = opening;
    if (opening) pushLayer(closeByBack);
    else releaseLayer(closeByBack);
  }

  function animateTo(to, ms) {
    cancelAnimationFrame(openFrame);
    syncLayer(to === 1);
    target = to;
    const from = p;
    const duration = ms * Math.max(0.35, Math.abs(to - from));
    const start = performance.now();
    const step = (now) => {
      const t = duration ? clamp((now - start) / duration) : 1;
      p = lerp(from, to, t);
      render();
      if (t < 1) openFrame = requestAnimationFrame(step);
    };
    openFrame = requestAnimationFrame(step);
  }

  // A picked month closes the strip once the map has turned to it
  let closeTimer = 0;
  function open() {
    clearTimeout(closeTimer);
    if (p === 0) settle();
    animateTo(1, OPEN_MS);
  }

  function close({ instant = false } = {}) {
    if (p === 0 && target === 0) return;
    drops = [lit, lit, lit];
    if (!instant) return animateTo(0, CLOSE_MS);
    cancelAnimationFrame(openFrame);
    // Closed at once only as the page changes: the history is left as the page change made it
    if (layered) dropLayer(closeByBack);
    layered = false;
    p = target = 0;
    render();
  }

  function mark(index) {
    lit = index;
    buttons.forEach((button, at) => button.setAttribute("aria-checked", String(at === index)));
  }

  /** Lights another month: the pill runs to it while the row brings it to the middle. */
  function pick(index) {
    if (index === lit) return;
    const from = [...drops];
    const viewFrom = view;
    mark(index);
    cancelAnimationFrame(moveFrame);
    if (p === 0) {
      settle();
      return render();
    }
    const start = performance.now();
    const step = (now) => {
      const t = now - start;
      drops = DROPS.map(([ease, ms, delay], at) => lerp(from[at], index, ease((t / INK_PACE - delay) / ms)));
      view = lerp(viewFrom, rest(index), soft(clamp(t / PICK_MS)));
      render();
      if (t < PICK_MS) moveFrame = requestAnimationFrame(step);
      else drops = [index, index, index];
    };
    moveFrame = requestAnimationFrame(step);
  }

  /** The month in sight as the map is moved: closed, the name in the tab just fades over to the new one. */
  function light(index) {
    if (index === lit) return;
    if (p > 0) return pick(index);
    mark(index);
    settle();
    render();
    buttons[index]?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
  }

  /** Writes the twelve months of a year, with one of them lit; the empty ones are faded. */
  function show({ year, months, index }) {
    yearButton.firstElementChild.textContent = String(year);
    if (!buttons.length) {
      buttons = months.map((month) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "home-month";
        button.textContent = month.name;
        button.setAttribute("role", "radio");
        track.append(button);
        return button;
      });
    }
    months.forEach((month, at) => {
      buttons[at].dataset.month = month.key;
      buttons[at].classList.toggle("is-empty", month.empty);
      empty[at] = month.empty;
    });
    const changed = index !== lit;
    mark(index);
    if (changed || p === 0) settle();
    render();
  }

  // Tap or pull down to open, push up to close, drag sideways to look through the months
  let drag = null;
  let dragged = false;
  bar.addEventListener("pointerdown", (event) => {
    cancelAnimationFrame(openFrame);
    clearTimeout(closeTimer);
    dragged = false;
    if (p === 0) settle();
    drag = { x: event.clientX, y: event.clientY, p, view, axis: null, last: event.clientX, at: event.timeStamp, speed: 0 };
  });
  bar.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) <= 6) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      dragged = true;
      bar.setPointerCapture(event.pointerId);
    }
    if (drag.axis === "y") p = clamp(drag.p + dy / 140);
    else if (drag.p > 0.98) {
      cancelAnimationFrame(moveFrame);
      view = clamp(drag.view + dx / SLOT, rowEnd(), 11 - rowEnd());
      drag.speed = (event.clientX - drag.last) / Math.max(1, event.timeStamp - drag.at);
      drag.last = event.clientX;
      drag.at = event.timeStamp;
    }
    render();
  });
  const release = () => {
    const was = drag;
    drag = null;
    if (!was) return;
    if (was.axis === "y") {
      const opens = p > (was.p < 0.5 ? 0.28 : 0.72);
      animateTo(opens ? 1 : 0, opens ? OPEN_MS : CLOSE_MS);
    } else if (was.axis === "x" && was.p > 0.98) {
      // A flick carries the row on a little
      const from = view;
      const to = clamp(view + (was.speed * 140) / SLOT, rowEnd(), 11 - rowEnd());
      const start = performance.now();
      const glide = (now) => {
        const t = clamp((now - start) / 300);
        view = lerp(from, to, out(t));
        render();
        if (t < 1) moveFrame = requestAnimationFrame(glide);
      };
      moveFrame = requestAnimationFrame(glide);
    } else if (p !== target) animateTo(target, OPEN_MS);
  };
  bar.addEventListener("pointerup", release);
  bar.addEventListener("pointercancel", release);
  bar.addEventListener("click", (event) => {
    if (dragged) {
      dragged = false;
      return;
    }
    if (target === 0) {
      onTap();
      return open();
    }
    const index = buttons.indexOf(event.target.closest(".home-month"));
    if (index === -1) return;
    onTap();
    if (index === lit) return close();
    onPick(index);
    closeTimer = setTimeout(close, PICK_CLOSE_MS);
  });

  const watch = new ResizeObserver(() => {
    if (p === 0) settle();
    render();
  });
  watch.observe(dock);
  watch.observe(head);

  return {
    show,
    pick,
    light,
    close,
    open,
    yearButton,
    get lit() {
      return lit;
    },
    get hidden() {
      return dock.hidden;
    },
    set hidden(value) {
      dock.hidden = value;
      render();
    },
    /** How far down the screen the strip reaches: the open one, or just the closed tab. */
    bottom: () => dock.getBoundingClientRect().top + headBottom() + (p > 0.5 ? GAP + BAR_H + TAB_H : TAB_H),
  };
}
