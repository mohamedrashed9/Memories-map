// js/game-score.js
// The weekly score of the heart game: every point either of them scores in a round (won or lost) adds to their total
// for the week, and the week (Saturday to Friday) goes to whoever has more. Shared live through shared/game in Firebase:
//   weeks: { "<Saturday YYYY-MM-DD>": { adam: points, nour: points } }
// Each account writes only its own total. Both read it; the test account only reads it.

import { doc, serverTimestamp } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { db, isSignedIn, myRole, followSharedDoc } from "./cloud-sync.js?v=c0efbc8f";
import { isGiftUnlockedToday } from "./gift-unlock.js?v=c0efbc8f";
import { areSwitchesSeen } from "./gift-switch.js?v=c0efbc8f";
import { readSaved, writeSaved, pickRandom } from "./ui.js?v=c0efbc8f";
import { loveCoupons, addToWallet } from "./wallet-store.js?v=c0efbc8f";
import { dayKey, dateOf, localDateValue, MS_PER_DAY } from "./date-utils.js?v=c0efbc8f";

const gameDoc = doc(db, "shared", "game");
// Date.getDay() of Saturday, the first day of the week
const WEEK_START_DAY = 6;

let weeks = {};

/** The key of the week a day falls in: the Saturday that starts it. */
function weekKey(day = dayKey()) {
  const date = dateOf(day);
  const back = (date.getDay() - WEEK_START_DAY + 7) % 7;
  return localDateValue(new Date(date.getTime() - back * MS_PER_DAY));
}

/** Every week's totals, newest first: [{ week, adam, nour }]. */
export function scoreWeeks() {
  return Object.entries(weeks)
    .map(([week, totals]) => ({ week, adam: Number(totals?.adam) || 0, nour: Number(totals?.nour) || 0 }))
    .sort((a, b) => (a.week < b.week ? 1 : -1));
}

/** This week's totals. */
export function thisWeek() {
  const week = weekKey();
  return scoreWeeks().find((entry) => entry.week === week) ?? { week, adam: 0, nour: 0 };
}

/** How many finished weeks each of them won (a tie with points on the board counts for both). */
export function weeksWon() {
  const current = weekKey();
  const won = { adam: 0, nour: 0 };
  scoreWeeks()
    .filter((entry) => entry.week < current && entry.adam + entry.nour > 0)
    .forEach(({ adam, nour }) => {
      if (adam >= nour && adam > 0) won.adam += 1;
      if (nour >= adam && nour > 0) won.nour += 1;
    });
  return won;
}

/** Adds a round's points to this account's total for the week. */
export function addPoints(points) {
  if (!(points > 0) || !isSignedIn()) return;
  const week = weekKey();
  const total = (Number(weeks[week]?.[myRole()]) || 0) + points;
  weeks = { ...weeks, [week]: { ...weeks[week], [myRole()]: total } };
  setDoc(gameDoc, { weeks: { [week]: { [myRole()]: total } }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
  document.dispatchEvent(new Event("game:scores"));
}

// The weeks this account already settled (its prize given, if it won; synced to the account's other phone, see cloud-sync.js)
const PRIZES_KEY = "game-week-prizes";
// The note about the week that just ended, waiting for the game screen to show it (stays on this phone until it is closed)
const NOTICE_KEY = "game-week-notice";

/** The note about the last finished week that nobody has closed yet: { week, adam, nour, outcome: "win" | "tie" | "lose" }, or null. */
export function pendingWeekNotice() {
  const notice = readSaved(NOTICE_KEY, null);
  return notice && typeof notice === "object" && typeof notice.week === "string" ? notice : null;
}

/** Closes the note about the finished week. */
export function dismissWeekNotice() {
  try {
    localStorage.removeItem(NOTICE_KEY);
  } catch {
    // nothing to remove
  }
  document.dispatchEvent(new Event("game:notice"));
}

/**
 * Settles the week that just ended, the moment the new one (Saturday) starts, whether or not anyone plays: whoever
 * scored more gets a random coupon straight into the wallet (on a tie with points on the board, both do) while the gifts
 * are open; while they are closed the week only counts in the list of weeks won. Both get a
 * note in the game screen with the two totals. The note never says which coupon it is. Only the last finished week
 * counts, once per account.
 */
function settleLastWeek() {
  // Whether the gifts are open has to be known too before a prize is given or kept back
  if (!serverSeen || !areSwitchesSeen() || !isSignedIn()) return;
  const current = weekKey();
  const last = scoreWeeks().find((entry) => entry.week < current);
  if (!last || last.week !== weekKey(localDateValue(new Date(dateOf(current).getTime() - MS_PER_DAY)))) return;
  const given = readSaved(PRIZES_KEY, []);
  if (Array.isArray(given) && given.includes(last.week)) return;
  writeSaved(PRIZES_KEY, [...(Array.isArray(given) ? given : []), last.week].slice(-10));
  // A week nobody played has nothing to tell
  if (!(last.adam + last.nour > 0)) return;
  const mine = last[myRole()];
  const theirs = myRole() === "adam" ? last.nour : last.adam;
  const outcome = mine === theirs ? "tie" : mine > theirs ? "win" : "lose";
  const prize = outcome !== "lose" && mine > 0 && isGiftUnlockedToday();
  if (prize) addToWallet(pickRandom(loveCoupons()).id);
  writeSaved(NOTICE_KEY, { week: last.week, adam: last.adam, nour: last.nour, outcome, prize });
  document.dispatchEvent(new Event("game:notice"));
}

// Set once the shared totals came from the server (the phone's own copy of them can be a week old)
let serverSeen = false;

document.addEventListener("switches:seen", settleLastWeek);
// A phone left open over the night, or opened again in the morning, settles the week as soon as it starts
setInterval(settleLastWeek, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) settleLastWeek();
});

followSharedDoc(gameDoc, {
  reset: () => {
    weeks = {};
    serverSeen = false;
  },
  onData: (snapshot) => {
    if (!snapshot.exists() && snapshot.metadata.fromCache) return;
    const data = snapshot.exists() ? snapshot.data() : {};
    weeks = data.weeks && typeof data.weeks === "object" ? data.weeks : {};
    document.dispatchEvent(new Event("game:scores"));
    if (!snapshot.metadata.fromCache) {
      serverSeen = true;
      settleLastWeek();
    }
  },
});
