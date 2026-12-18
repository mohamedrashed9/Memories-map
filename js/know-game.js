// js/know-game.js
// "تعرفني قد إيه؟": every day the app asks each of them five questions about themselves (know-questions.js), then asks
// each about the other's answers once the other has answered. A right guess is a point in the week's score.
// Shared live in shared/know: days: { "YYYY-MM-DD": { nour: { answers, guesses }, adam: { answers, guesses } } },
// where answers and guesses are the indexes of the choices picked. Each account writes only its own part.

import { createButton, createElement, tapFeedback } from "./ui.js?v=c0efbc8f";
import { openSheet, closeSheet, replaceSheetContent } from "./sheet.js?v=c0efbc8f";
import { db, followSharedDoc, myRole, partnerRole, say } from "./cloud-sync.js?v=c0efbc8f";
import { doc } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { dayKey, dateOf, localDateValue, MS_PER_DAY } from "./date-utils.js?v=c0efbc8f";
import { questionsOf } from "./know-questions.js?v=c0efbc8f";

export const QUESTIONS_PER_DAY = 5;
const NAMES = { nour: "نور", adam: "آدم" };
const knowRef = doc(db, "shared", "know");
let days = {};

/** One account's part of a day: what it answered about itself and what it guessed about the other. */
const partOf = (day, role) => ({ answers: days[day]?.[role]?.answers ?? [], guesses: days[day]?.[role]?.guesses ?? [] });

/** How many of a role's guesses on a day match the other's answers. */
function rightGuesses(day, role) {
  const other = role === "nour" ? "adam" : "nour";
  const answers = partOf(day, other).answers;
  return partOf(day, role).guesses.filter((guess, index) => guess === answers[index]).length;
}

/** Today as the game sees it: the questions, my answers and guesses, and the other one's. */
export function today() {
  const day = dayKey();
  return { day, questions: questionsOf(day), mine: partOf(day, myRole()), theirs: partOf(day, partnerRole()) };
}

/** The week's know-me points (right guesses) of both, for the week starting on the Saturday `week` ("YYYY-MM-DD"). */
export function knowWeek(week) {
  const end = localDateValue(new Date(dateOf(week).getTime() + 7 * MS_PER_DAY));
  const totals = { adam: 0, nour: 0 };
  Object.keys(days)
    .filter((day) => day >= week && day < end)
    .forEach((day) => {
      totals.adam += rightGuesses(day, "adam");
      totals.nour += rightGuesses(day, "nour");
    });
  return totals;
}

/** Saves one list (answers or guesses) of this account for today. */
function save(day, field, list) {
  days[day] = { ...days[day], [myRole()]: { ...partOf(day, myRole()), [field]: list } };
  document.dispatchEvent(new Event("know:change"));
  setDoc(knowRef, { days: { [day]: { [myRole()]: { [field]: list } } } }, { merge: true }).catch(() => {});
}

/** The row of five dots at the top of a question: the ones done lit. */
function buildDots(done) {
  const dots = createElement("div", "know-dots");
  for (let index = 0; index < QUESTIONS_PER_DAY; index += 1) dots.append(createElement("i", index < done ? "is-done" : ""));
  return dots;
}

/** One question popup: who it is about, the question, three choices and the main button (enabled once one is picked). */
function buildQuestion({ index, question, about, onPick }) {
  const box = createElement("div", "know-box");
  const top = createElement("div", "know-top");
  top.append(buildDots(index));
  const asks = about ? `اللعبة بتسألك عن ${NAMES[about]}` : "اللعبة بتسألك";
  const options = createElement("div", "know-options");
  const main = createButton("pill-button know-main", "اختار");
  main.disabled = true;
  let picked = -1;
  question.options.forEach((text, choice) => {
    const option = createButton("know-option", text);
    option.setAttribute("aria-pressed", "false");
    option.addEventListener("click", () => {
      if (main.dataset.done) return;
      tapFeedback();
      picked = choice;
      options.querySelectorAll(".know-option").forEach((other, at) => other.setAttribute("aria-pressed", String(at === choice)));
      main.disabled = false;
    });
    options.append(option);
  });
  main.addEventListener("click", () => picked >= 0 && onPick(picked, { box, top, options, main }));
  box.append(top, createElement("p", "know-asks", `${asks} · سؤال ${index + 1} من ${QUESTIONS_PER_DAY}`), createElement("h3", "know-question", question.text), options, main);
  return box;
}

/** Shows a popup, opening the sheet the first time and swapping its content after. */
function show(content, first) {
  if (first) openSheet({ content });
  else replaceSheetContent({ content });
}

/** Asks the next question about yourself; the answer is saved and the next one follows, until the five are done. */
function askAboutMe(first) {
  const { day, questions, mine } = today();
  const index = mine.answers.length;
  if (index >= QUESTIONS_PER_DAY) return closeSheet();
  show(
    buildQuestion({
      index,
      question: questions[index],
      onPick: (choice) => {
        save(day, "answers", [...mine.answers, choice]);
        askAboutMe(false);
      },
    }),
    first,
  );
}

/** The big popup at the end of guessing: how many of the other's answers were right. */
function showResult() {
  const { day } = today();
  const right = rightGuesses(day, myRole());
  const box = createElement("div", "know-box know-result");
  const close = createButton("pill-button", "تمام");
  close.addEventListener("click", closeSheet);
  box.append(
    createElement("p", "know-result-icon", right >= 4 ? "🏆" : right >= 2 ? "💞" : "🙈"),
    createElement("h3", "know-result-title", `خمّنت ${right} من ${QUESTIONS_PER_DAY}`),
    createElement("p", "know-asks", right >= 4 ? say(`انتي عارفة ${NAMES.adam} كويس أوي`, `انت عارف ${NAMES.nour} كويس أوي`) : say("بكرة أسئلة جديدة", "بكرة أسئلة جديدة")),
    close,
  );
  replaceSheetContent({ content: box });
}

/** Asks about the other's next answer: the guess is checked right away, the right choice shown, then on to the next. */
function guessThem(first) {
  const { day, questions, mine, theirs } = today();
  const index = mine.guesses.length;
  if (index >= QUESTIONS_PER_DAY) return showResult();
  show(
    buildQuestion({
      index,
      question: questions[index],
      about: partnerRole(),
      onPick: (choice, { box, top, options, main }) => {
        const right = theirs.answers[index];
        save(day, "guesses", [...mine.guesses, choice]);
        options.querySelectorAll(".know-option").forEach((option, at) => {
          option.classList.toggle("is-right", at === right);
          option.classList.toggle("is-wrong", at === choice && choice !== right);
        });
        top.replaceChildren(createElement("p", `know-verdict ${choice === right ? "is-right" : "is-wrong"}`, choice === right ? "إجابة صحيحة" : "إجابة غلط"));
        box.classList.add("is-checked");
        const last = index + 1 >= QUESTIONS_PER_DAY;
        const next = createButton("pill-button know-main", last ? "النتيجة" : "السؤال اللي بعده");
        next.addEventListener("click", () => (last ? showResult() : guessThem(false)));
        main.dataset.done = "true";
        main.replaceWith(next);
      },
    }),
    first,
  );
}

/** What the row's button does now: answer about yourself, guess the other, or see today's result. */
export function playKnow() {
  tapFeedback();
  const { mine, theirs } = today();
  if (mine.answers.length < QUESTIONS_PER_DAY) return askAboutMe(true);
  if (theirs.answers.length >= QUESTIONS_PER_DAY && mine.guesses.length < QUESTIONS_PER_DAY) return guessThem(true);
  if (mine.guesses.length >= QUESTIONS_PER_DAY) {
    openSheet({ content: createElement("div") });
    showResult();
  }
}

/** The rules popup of the know-me game. */
export function showKnowRules() {
  tapFeedback();
  const box = createElement("div", "know-box");
  const list = createElement("ul", "game-rules-list");
  [
    ["❓", say("كل يوم 5 أسئلة عنك، جاوبي بصراحة", "كل يوم 5 أسئلة عنك، جاوب بصراحة")],
    ["🔮", say(`بعد ما ${NAMES.adam} يجاوب، خمّني إجاباته`, `بعد ما ${NAMES.nour} تجاوب، خمّن إجاباتها`)],
    ["🏆", "كل تخمينة صح بنقطة في سكور الأسبوع"],
  ].forEach(([icon, text]) => {
    const item = createElement("li");
    item.append(createElement("span", "game-rules-icon", icon), createElement("span", "", text));
    list.append(item);
  });
  box.append(createElement("h3", "sheet-title", "تعرفني قد إيه؟"), list);
  openSheet({ content: box });
}

// Follows the shared game for whoever is signed in
followSharedDoc(knowRef, {
  reset: () => {
    days = {};
  },
  onData: (snapshot) => {
    days = (snapshot.exists() && snapshot.data().days) || {};
    document.dispatchEvent(new Event("know:change"));
  },
});
