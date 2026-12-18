// js/ribbon.js
// The ribbon across the corner of the home title card. It says what is waiting, the most pressing first, taking turns
// when there is more than one, and a tap goes there; with nothing waiting it says today's date.

import { createElement, createButton, readToday, tapFeedback } from "./ui.js?v=c0efbc8f";
import { localDateValue, ARABIC_MONTHS, MS_PER_DAY } from "./date-utils.js?v=c0efbc8f";
import { isSectionOpen, isGiftUnlockedToday } from "./gift-unlock.js?v=c0efbc8f";
import { say, myRole, partnerRole } from "./cloud-sync.js?v=c0efbc8f";
import { unreadKind } from "./chat.js?v=c0efbc8f";
import { upcomingMoment } from "./story.js?v=c0efbc8f";
import { loadWallet, daysLeft } from "./wallet-store.js?v=c0efbc8f";
import { SCRATCH_STORAGE_KEY } from "./scratch.js?v=c0efbc8f";
import { thisWeek } from "./game-score.js?v=c0efbc8f";
import { loadPlans } from "./plan-store.js?v=c0efbc8f";
import { goToMonth, monthOfPlan } from "./plan-map.js?v=c0efbc8f";

const TURN_MS = 3000;
// About what fits on the ribbon
const MAX_LENGTH = 17;
// A day of the story is counted down from this many days before it
const SOON_DAYS = 7;
// A coupon with this many days left, or fewer, is about to run out
const LAST_DAYS = 3;

const home = document.querySelector('.page[data-page="home"]');
// Opens a page by its name, a tab or a page inside Our World alike (tabs.js follows the address)
const openPage = (name) => () => (location.hash = name);

/** The nearest day of the story, once it is close. */
function occasion() {
  const next = upcomingMoment();
  if (!next) return null;
  const days = Math.round((Date.parse(next.date) - Date.parse(localDateValue())) / MS_PER_DAY);
  if (days > SOON_DAYS) return null;
  const named = (title) => (days === 0 ? `النهاردة ${title}` : days === 1 ? `بكرة ${title}` : `${title} كمان ${days}`);
  const text = named(next.title).length > MAX_LENGTH ? named("مناسبة") : named(next.title);
  return { text, open: () => document.dispatchEvent(new CustomEvent("moment:open", { detail: next.id })) };
}

/** A memory of this same day in an earlier year. */
function memoryOfToday() {
  const today = localDateValue();
  const plan = loadPlans().find((saved) => saved.date && saved.date < today && saved.date.slice(5) === today.slice(5));
  return plan ? { text: "زي النهاردة 🤍", open: () => goToMonth(monthOfPlan(plan.date)) } : null;
}

/** Everything waiting, the most pressing first. */
function notices() {
  const unread = isSectionOpen("chat") ? unreadKind() : "";
  const gifts = isGiftUnlockedToday();
  const week = thisWeek();
  return [
    unread === "need" && { text: say("آدم محتاجك", "نور محتاجاك"), open: openPage("chat") },
    unread === "message" && { text: "رسالة جديدة", open: openPage("chat") },
    occasion(),
    gifts && loadWallet().some((entry) => !entry.used && daysLeft(entry) <= LAST_DAYS) && { text: "كوبون هيخلص", open: openPage("scratch") },
    gifts && !readToday(SCRATCH_STORAGE_KEY)?.scratched && { text: say("مكافأة مستنياكي", "مكافأة مستنياك"), open: openPage("scratch") },
    isSectionOpen("game") && week[partnerRole()] > week[myRole()] && { text: say("آدم سابقك", "نور سبقاك"), open: () => document.getElementById("game-button").click() },
    memoryOfToday(),
  ].filter(Boolean);
}

/** What the ribbon says with nothing waiting: today's date. */
function quietLine() {
  const today = localDateValue();
  return { text: `${Number(today.slice(8))} ${ARABIC_MONTHS[Number(today.slice(5, 7)) - 1]}`, open: null };
}

const button = createButton("");
const ribbon = createElement("span", "title-ribbon");
ribbon.append(button);
home.querySelector(".map-head").append(ribbon);

let turn = 0;
let open = null;

/** Writes the notice whose turn it is. */
function show() {
  const list = notices();
  const now = list.length ? list[turn % list.length] : quietLine();
  open = now.open;
  if (button.textContent === now.text) return;
  button.textContent = now.text;
  button.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
}

/** Something changed: back to the most pressing one. */
function restart() {
  turn = 0;
  show();
}

button.addEventListener("click", () => {
  if (!open) return;
  tapFeedback();
  open();
});
["chat:unread", "story:rendered", "wallet:change", "game:scores", "page:show", "visibilitychange", "cloud:account"].forEach((name) => document.addEventListener(name, restart));
setInterval(() => {
  if (document.hidden || !home.classList.contains("is-active")) return;
  turn += 1;
  show();
}, TURN_MS);
show();
