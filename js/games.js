// js/games.js
// Our Games, opened from the game button on home: a banner with this week's score of the two of them (a switch picks
// the heart game or the know-me game), then one card per game. The heart game's card shows the house and opens the
// game (data-open="game", see tabs.js and heart-game.js); the know-me card shows today's questions (know-game.js).

import { createElement, createButton, readSaved } from "./ui.js?v=c0efbc8f";
import { HOUSE_BRICKS } from "./game-config.js?v=c0efbc8f";
import { buildHouse, showRules } from "./game-house-view.js?v=c0efbc8f";
import { thisWeek } from "./game-score.js?v=c0efbc8f";
import { weekRange } from "./game-scores-view.js?v=c0efbc8f";
import { partnerRole, say } from "./cloud-sync.js?v=c0efbc8f";
import { QUESTIONS_PER_DAY, knowWeek, playKnow, showKnowRules, today } from "./know-game.js?v=c0efbc8f";

const NAMES = { nour: "نور", adam: "آدم" };
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="is-filled" d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>';
const QUESTION = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v10H10l-4 4v-4H5Z" /><path d="M10 8.5a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9V12M12 13.6v.1" /></svg>';
const HOUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5h4v5" /></svg>';

const body = document.getElementById("games-body");
let shown = "game";

/** The banner: the switch between the two games, the week, both totals (the leader in wine with a crown) and a bar. */
function buildBanner() {
  const banner = createElement("section", "games-banner");
  const switcher = createElement("div", "games-switch");
  switcher.setAttribute("role", "radiogroup");
  switcher.setAttribute("aria-label", "اللعبة");
  [
    ["game", "لعبة الطوب", HEART],
    ["know", "تعرفني قد إيه؟", QUESTION],
  ].forEach(([id, label, icon]) => {
    const option = createButton("games-switch-option", label);
    option.insertAdjacentHTML("beforeend", icon);
    option.setAttribute("role", "radio");
    option.dataset.game = id;
    option.addEventListener("click", () => {
      shown = id;
      renderBanner();
    });
    switcher.append(option);
  });
  const duel = createElement("div", "games-duel");
  const bar = createElement("div", "games-bar");
  bar.append(createElement("span", "games-bar-fill"));
  banner.append(switcher, createElement("p", "games-week"), duel, bar);
  return banner;
}

/** Fills the banner with the week's totals of the game picked in the switch. */
function renderBanner() {
  const banner = body.querySelector(".games-banner");
  const week = thisWeek();
  const totals = shown === "game" ? week : knowWeek(week.week);
  banner.querySelectorAll(".games-switch-option").forEach((option) => option.setAttribute("aria-checked", String(option.dataset.game === shown)));
  banner.querySelector(".games-week").textContent = `سكور الأسبوع · ${weekRange(week.week)}`;
  // Adam on the right and Nour on the left, as the bar fills Adam's share from the right
  banner.querySelector(".games-duel").replaceChildren(
    ...["adam", "nour"].map((role) => {
      const other = role === "adam" ? "nour" : "adam";
      const ahead = totals[role] > totals[other];
      const side = createElement("span", `games-side${ahead ? " is-ahead" : ""}`, `${ahead ? "👑 " : ""}${NAMES[role]} ${totals[role]}`);
      return side;
    }),
  );
  const sum = totals.adam + totals.nour;
  banner.querySelector(".games-bar-fill").style.width = `${sum ? Math.round((totals.adam / sum) * 100) : 50}%`;
}

/** The head of a game card: its name, and a round button on the left with the game's icon. */
function buildCardHead(title, icon, label, onTap) {
  const head = createElement("div", "games-card-head");
  const button = createButton("games-card-icon");
  button.insertAdjacentHTML("afterbegin", icon);
  button.setAttribute("aria-label", label);
  button.addEventListener("click", onTap);
  head.append(createElement("h3", "games-card-title", title), button);
  return head;
}

/** The know-me card: how many of today's questions were answered, how the other did, and the button for what is next. */
function renderKnow() {
  const card = body.querySelector(".games-row--know");
  const { mine, theirs } = today();
  const partner = NAMES[partnerRole()];
  const herPartner = partnerRole() === "nour";
  const steps = createElement("div", "know-steps");
  for (let index = 0; index < QUESTIONS_PER_DAY; index += 1) steps.append(createElement("i", `know-step${index < mine.answers.length ? " is-done" : ""}`));
  const answered = mine.answers.length >= QUESTIONS_PER_DAY;
  const theyAnswered = theirs.answers.length >= QUESTIONS_PER_DAY;
  let line = say("جاوبي عن نفسك الأول", "جاوب عن نفسك الأول");
  let action = mine.answers.length ? "كمّل" : "ابدأ";
  if (answered && !theyAnswered) {
    line = herPartner ? `مستني ${partner} تجاوب` : `لسه ${partner} مجاوبش`;
    action = "";
  } else if (answered && mine.guesses.length < QUESTIONS_PER_DAY) {
    line = say(`يلا خمّني إجابات ${partner}`, `يلا خمّن إجابات ${partner}`);
    action = "خمّن";
  } else if (answered) {
    const right = mine.guesses.filter((guess, index) => guess === theirs.answers[index]).length;
    line = `خمّنت ${right} من ${QUESTIONS_PER_DAY}`;
    action = "النتيجة";
  }
  if (theirs.guesses.length >= QUESTIONS_PER_DAY) {
    const theirRight = theirs.guesses.filter((guess, index) => guess === mine.answers[index]).length;
    line += ` · ${partner} ${herPartner ? "خمّنت" : "خمّن"} ${theirRight} من ${QUESTIONS_PER_DAY} على إجاباتك`;
  }
  const parts = [buildCardHead("تعرفني قد إيه؟", QUESTION, "طريقة اللعب", showKnowRules), createElement("p", "games-card-line", `أسئلة النهارده · ${mine.answers.length} من ${QUESTIONS_PER_DAY}`), steps, createElement("p", "games-card-note", line)];
  if (action) {
    const play = createButton("pill-button games-play", action);
    play.addEventListener("click", playKnow);
    parts.push(play);
  }
  card.replaceChildren(...parts);
}

/** The heart game card: the house as it stands, the bricks built, and the play button. */
function renderHeart() {
  const card = body.querySelector(".games-row--game");
  const bricks = Math.min(readSaved("game-bricks", 0), HOUSE_BRICKS);
  const play = createButton("pill-button games-play", "العب");
  play.dataset.open = "game";
  const words = createElement("div", "games-heart-words");
  words.append(createElement("p", "games-card-line", "ابني البيت طوبة طوبة"), createElement("p", "games-bricks", `${bricks} / ${HOUSE_BRICKS} طوبة`));
  const middle = createElement("div", "games-heart-middle");
  middle.append(words, buildHouse(bricks));
  card.replaceChildren(buildCardHead("لعبة الطوب", HOUSE, "طريقة اللعب", showRules), middle, play);
}

body.replaceChildren(buildBanner(), createElement("section", "games-row games-row--know"), createElement("section", "games-row games-row--game"));
renderBanner();
renderKnow();
renderHeart();

document.addEventListener("know:change", () => {
  renderKnow();
  renderBanner();
});
document.addEventListener("game:scores", renderBanner);
document.addEventListener("store:write", (event) => event.detail === "game-bricks" && renderHeart());
document.addEventListener("page:show", (event) => {
  if (event.detail !== "games") return;
  renderBanner();
  renderKnow();
  renderHeart();
});
