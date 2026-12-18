// js/drag-sort.js
// Reordering a list by hand: a long press lifts a row, it follows the finger up and down while the others make room,
// and it settles where it is let go. A shorter press stays a tap, and a finger that moves first just scrolls.

import { tapFeedback } from "./ui.js?v=c0efbc8f";

const HOLD_MS = 420;
const HOLD_MOVE_PX = 10;
// How close to the top or bottom of the list the finger makes it scroll by itself, and how fast
const EDGE_PX = 70;
const EDGE_SPEED = 9;
const SETTLE_MS = 220;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Makes the rows of `list` (inside the scrolling `scroller`) movable. `onDrop(rows)` gets the rows in their new order.
 * Returns { isDragging } so the list is not drawn anew under the finger.
 */
export function setUpDragSort(list, { scroller, rowSelector, ignore, onDrop }) {
  let press = null; // a finger down, not lifted a row yet
  let drag = null;
  let dropped = false; // the click that follows a drag is not a tap

  const endPress = () => {
    clearTimeout(press?.timer);
    press = null;
  };

  /** Moves the lifted row with the finger and opens a gap where it would land. */
  function follow() {
    const { row, rows, tops, from, height } = drag;
    const scrolled = scroller.scrollTop - drag.scrollTop;
    const lowest = tops.at(-1) - tops[from];
    const move = Math.min(lowest + 12, Math.max(tops[0] - tops[from] - 12, drag.y - drag.startY + scrolled));
    row.style.transform = `translateY(${move}px) scale(1.03)`;
    const middle = tops[from] + move + row.offsetHeight / 2;
    let to = 0;
    rows.forEach((other, index) => {
      if (index !== from && middle > tops[index] + other.offsetHeight / 2) to += 1;
    });
    drag.to = to;
    rows.forEach((other, index) => {
      if (other === row) return;
      let shift = 0;
      if (index > from && index <= to) shift = -height;
      else if (index < from && index >= to) shift = height;
      other.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  }

  function scrollAtEdges() {
    if (!drag) return;
    const box = scroller.getBoundingClientRect();
    const up = box.top + EDGE_PX - drag.y;
    const down = drag.y - (box.bottom - EDGE_PX);
    const speed = up > 0 ? -Math.min(1, up / EDGE_PX) : down > 0 ? Math.min(1, down / EDGE_PX) : 0;
    if (speed) {
      scroller.scrollTop += speed * EDGE_SPEED;
      follow();
    }
    drag.frame = requestAnimationFrame(scrollAtEdges);
  }

  function lift() {
    const { row, pointerId, x, y } = press;
    endPress();
    const rows = [...list.querySelectorAll(rowSelector)];
    if (rows.length < 2 || !row.isConnected) return;
    const tops = rows.map((item) => item.offsetTop);
    const from = rows.indexOf(row);
    drag = { row, rows, tops, from, to: from, height: tops[1] - tops[0], x, y, startY: y, scrollTop: scroller.scrollTop };
    list.classList.add("is-sorting");
    row.classList.add("is-lifted");
    row.style.transform = "scale(1.03)";
    try {
      row.setPointerCapture(pointerId);
    } catch {
      // The finger already left
    }
    tapFeedback();
    navigator.vibrate?.(15);
    drag.frame = requestAnimationFrame(scrollAtEdges);
  }

  async function drop(keep) {
    if (!drag) return;
    const { row, rows, tops, from, frame } = drag;
    const to = keep ? drag.to : from;
    drag.landing = true;
    cancelAnimationFrame(frame);
    dropped = true;
    setTimeout(() => (dropped = false), 350);
    const rest = `translateY(${tops[to] - tops[from]}px)`;
    if (!keep) rows.forEach((other) => other !== row && (other.style.transform = ""));
    const settle = row.animate([{ transform: row.style.transform || "none" }, { transform: rest }], { duration: SETTLE_MS, easing: EASE, fill: "forwards" });
    await settle.finished;
    const order = [...rows];
    order.splice(from, 1);
    order.splice(to, 0, row);
    list.classList.remove("is-sorting");
    rows.forEach((other) => (other.style.transform = ""));
    list.append(...order);
    settle.cancel();
    row.classList.remove("is-lifted");
    drag = null;
    onDrop(order, to !== from);
  }

  list.addEventListener("pointerdown", (event) => {
    if (drag || event.button > 0) return;
    const row = event.target.closest(rowSelector);
    if (!row || (ignore && event.target.closest(ignore))) return;
    endPress();
    press = { row, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    press.timer = setTimeout(lift, HOLD_MS);
  });
  list.addEventListener("pointermove", (event) => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > HOLD_MOVE_PX) endPress();
    if (!drag || drag.landing) return;
    drag.y = event.clientY;
    follow();
  });
  list.addEventListener("pointerup", (event) => {
    endPress();
    if (!drag) return;
    // A row moved sideways is never a page swipe
    event.stopPropagation();
    drop(true);
  });
  list.addEventListener("pointercancel", () => {
    endPress();
    drop(false);
  });
  // Once a row is lifted the finger moves it, not the list
  list.addEventListener("touchmove", (event) => drag && event.cancelable && event.preventDefault(), { passive: false });
  list.addEventListener("touchend", (event) => (drag || dropped) && event.stopPropagation(), { passive: true });
  list.addEventListener(
    "click",
    (event) => {
      if (!drag && !dropped) return;
      event.stopPropagation();
      event.preventDefault();
    },
    { capture: true },
  );

  return { isDragging: () => Boolean(drag) };
}
