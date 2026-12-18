// js/countdown.js
// The countdown in the middle of the gold bar on the story page: the name of the nearest day still ahead on the
// timeline (story.js), and the days, hours, minutes and seconds left until it. On that day it says the day has come;
// when no day is ahead it says so. It moves to the next day by itself whenever the timeline changes or a day passes.

import { upcomingMoment } from "./story.js?v=c0efbc8f";
import { MS_PER_SECOND, MS_PER_MINUTE, MS_PER_HOUR, MS_PER_DAY, pad2 } from "./date-utils.js?v=c0efbc8f";

const card = document.getElementById("wedding-countdown");
const title = document.getElementById("countdown-title");
const done = document.getElementById("countdown-done");
const fields = {
  days: document.getElementById("countdown-days"),
  hours: document.getElementById("countdown-hours"),
  minutes: document.getElementById("countdown-minutes"),
  seconds: document.getElementById("countdown-seconds"),
};
const unit = document.getElementById("countdown-unit");
let timer = 0;

/** Local midnight of a YYYY-MM-DD day. */
const midnightOf = (value) => new Date(`${value}T00:00:00`);

/** Writes the nearest day and the time left to it; on the day itself, or with none ahead, one line instead. */
function tick() {
  const next = upcomingMoment();
  card.classList.toggle("is-empty", !next);
  if (!next) {
    card.classList.remove("is-done");
    done.textContent = "مفيش أيام جاية لسه";
    return;
  }
  const left = midnightOf(next.date).getTime() - Date.now();
  title.textContent = `لحد ${next.title}`;
  card.setAttribute("aria-label", `لحد ${next.title}`);
  card.classList.toggle("is-done", left <= 0);
  if (left <= 0) {
    done.textContent = `النهاردة ${next.title} 🤍`;
    return;
  }
  const days = Math.floor(left / MS_PER_DAY);
  // "يوم", "يومين" (with no figure), "3 أيام" up to 10, then "11 يوم"
  fields.days.textContent = days === 2 ? "" : String(days);
  unit.textContent = days === 2 ? "يومين" : days >= 3 && days <= 10 ? "أيام" : "يوم";
  fields.hours.textContent = pad2(Math.floor((left % MS_PER_DAY) / MS_PER_HOUR));
  fields.minutes.textContent = pad2(Math.floor((left % MS_PER_HOUR) / MS_PER_MINUTE));
  fields.seconds.textContent = pad2(Math.floor((left % MS_PER_MINUTE) / MS_PER_SECOND));
}

/** Ticks only while the story page is on screen and the app is in front, so it costs nothing the rest of the time. */
function syncTimer() {
  const visible = !document.hidden && card.closest(".page")?.classList.contains("is-active");
  if (visible && !timer) {
    tick();
    timer = setInterval(tick, MS_PER_SECOND);
  } else if (!visible && timer) {
    clearInterval(timer);
    timer = 0;
  }
}

if (card) {
  tick();
  document.addEventListener("page:show", () => requestAnimationFrame(syncTimer));
  document.addEventListener("visibilitychange", syncTimer);
  // The timeline changed (a day added, moved or deleted): count to whichever day is now the nearest
  document.addEventListener("story:rendered", tick);
  syncTimer();
}
