// js/game-scores-view.js
// The weekly score of the heart game: the "score of the week" sheet (this week and the weeks before it) and the note
// about the week that just ended at the top of the game screen. Opened by heart-game.js.

import { openSheet } from "./sheet.js?v=c0efbc8f";
import { createElement, createButton, tapFeedback } from "./ui.js?v=c0efbc8f";
import { dateOf, ARABIC_MONTHS, MS_PER_DAY } from "./date-utils.js?v=c0efbc8f";
import { say, isAdam } from "./cloud-sync.js?v=c0efbc8f";
import { thisWeek, scoreWeeks, pendingWeekNotice, dismissWeekNotice, weeksWon } from "./game-score.js?v=c0efbc8f";

/** "6 ديسمبر" */
const shortDate = (date) => `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]}`;

/** "6 – 12 ديسمبر" or "29 نوفمبر – 5 ديسمبر" for the week starting on that Saturday. */
export function weekRange(week) {
  const start = dateOf(week);
  const end = new Date(start.getTime() + 6 * MS_PER_DAY);
  return start.getMonth() === end.getMonth() ? `${start.getDate()} – ${shortDate(end)}` : `${shortDate(start)} – ${shortDate(end)}`;
}

/** Who is ahead (or won) a week, in a few words; `done` for a week that is over. */
function weekVerdict({ adam, nour }, done) {
  if (adam === nour) return adam === 0 ? "لسه محدش لعب" : "متعادلين 🤝";
  const herAhead = nour > adam;
  if (done) return herAhead ? "نور كسبت 👑" : "آدم كسب 👑";
  return herAhead ? "نور متقدمة" : "آدم متقدم";
}

/** One person's total in the week's card: name, points, and a crown for whoever is ahead. */
function scoreRow(name, points, ahead) {
  const row = createElement("div", `game-score-row${ahead ? " is-ahead" : ""}`);
  row.append(createElement("span", "", name), createElement("b", "", `${points}`));
  return row;
}

/** "لسه ما كسبش", "كسب أسبوع", "كسب أسبوعين", "كسب 3 أسابيع" — said of him or of her. */
function weeksText(count, her) {
  const verb = her ? "كسبت" : "كسب";
  if (count === 0) return her ? "لسه ما كسبتش أسبوع" : "لسه ما كسبش أسبوع";
  if (count === 1) return `${verb} أسبوع`;
  if (count === 2) return `${verb} أسبوعين`;
  return `${verb} ${count} ${count <= 10 ? "أسابيع" : "أسبوع"}`;
}

/** The two of them in order: each one sees their own name first. */
function bothSides({ adam, nour }) {
  const sides = [
    { her: true, name: "نور", points: nour, ahead: nour > adam },
    { her: false, name: "آدم", points: adam, ahead: adam > nour },
  ];
  return isAdam() ? sides.reverse() : sides;
}

/**
 * The score of the week, kept to what matters: the two totals face to face with the crown on whoever leads (and how many
 * weeks each has won under them), one line saying it in words, then a short row for every week before.
 */
export function showScores() {
  tapFeedback();
  const week = thisWeek();
  const won = weeksWon();
  const box = createElement("div", "sheet-box score-box");
  box.append(createElement("h3", "sheet-box-title", "سكور الأسبوع"), createElement("p", "score-range", weekRange(week.week)));

  const duel = createElement("div", "score-duel");
  bothSides(week).forEach(({ her, name, points, ahead }) => {
    const side = createElement("div", `score-side${ahead ? " is-ahead" : ""}`);
    side.append(
      createElement("span", "score-name", ahead ? `👑 ${name}` : name),
      createElement("b", "score-points", String(points)),
      createElement("small", "score-weeks", weeksText(her ? won.nour : won.adam, her)),
    );
    duel.append(side);
  });
  const gap = Math.abs(week.adam - week.nour);
  const verdict = gap === 0 ? weekVerdict(week, false) : `${weekVerdict(week, false)} بـ${gap} نقطة`;
  box.append(duel, createElement("p", "score-verdict", verdict));

  const past = scoreWeeks().filter((entry) => entry.week < week.week);
  if (past.length > 0) {
    const list = createElement("ul", "score-past");
    past.forEach((entry) => {
      const item = createElement("li");
      const totals = createElement("div", "score-pair");
      bothSides(entry).forEach(({ name, points, ahead }) => totals.append(createElement("span", ahead ? "is-ahead" : "", `${name} ${points}`)));
      item.append(createElement("span", "score-past-range", weekRange(entry.week)), totals);
      list.append(item);
    });
    box.append(createElement("h4", "score-sub", "اللي فات"), list);
  }
  openSheet({ content: box });
}

/** The note about the week that just ended, at the top of the game screen: who won, both totals, and that a coupon is waiting in the wallet (never which one). Null when there is none. */
export function buildWeekNotice() {
  const notice = pendingWeekNotice();
  if (!notice) return null;
  const { outcome, adam, nour } = notice;
  const hisName = isAdam();
  const title =
    outcome === "tie"
      ? "اتعادلتوا الأسبوع اللي فات 🤝"
      : outcome === "win"
        ? say("كسبتي الأسبوع اللي فات! 👑", "كسبت الأسبوع اللي فات! 👑")
        : nour > adam
          ? "نور كسبت الأسبوع اللي فات 👑"
          : "آدم كسب الأسبوع اللي فات 👑";
  const line =
    outcome === "lose"
      ? "أسبوع جديد بدأ، والسكور اتصفّر 🤍"
      : notice.prize === false
        ? "الأسبوع ده اتحسب في قايمة المكسب 🤍"
        : say("كسبتي كوبون في المحفظة 🎁", "كسبت كوبون في المحفظة 🎁");
  const rows = [
    ["نور", nour, nour > adam],
    ["آدم", adam, adam > nour],
  ];
  if (hisName) rows.reverse();
  const card = createElement("div", "game-score-card");
  card.append(...rows.map((row) => scoreRow(...row)));
  const close = createButton("game-week-notice-close", "تمام");
  const note = createElement("section", "game-week-notice");
  note.append(createElement("h3", "game-week-notice-title", title), card, createElement("p", "game-week-notice-line", line), close);
  close.addEventListener("click", () => {
    tapFeedback();
    note.remove();
    dismissWeekNotice();
  });
  return note;
}
