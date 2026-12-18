// js/open-when.js
// A deck of letter cards, one for every moment she might need a letter. Swipe to see the next card, tap to open it.
// The deck opens on a random card on every visit (on today's letter once one is opened).
// Every card has several wordings; opening it shows the next one she has not read yet, so the same feeling
// never gives the same letter twice in a row. Only one letter can be opened per day, and that day's letter can be read again.

import { openChatPage } from "./chat-notify.js?v=c0efbc8f";
import { OPEN_WHEN_LETTERS, LETTER_GREETING, LETTER_SIGNATURE, NEED_ME_TEXT, NEED_ME_TEXT_HIM } from "./content.js?v=c0efbc8f";
import { dayKey, ARABIC_MONTHS } from "./date-utils.js?v=c0efbc8f";
import { readSaved, readToday, writeSaved, nextUnseen, createElement, createButton, tapFeedback } from "./ui.js?v=c0efbc8f";
import { writeInk, soundInkWriting } from "./ink.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";
import { sheet, buildSheetMessage, openSheet, replaceSheetContent, askInSheet } from "./sheet.js?v=c0efbc8f";
import { sendAppMessage, sendRefused } from "./chat-send.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { OPEN_WHEN_LETTERS_HIM, LETTER_GREETING_HIM, LETTER_SIGNATURE_HIM } from "./content-him.js?v=c0efbc8f";
import { DECK_DEPTH, placeInDeck, fillDeck, createSwipeDeck } from "./swipe-deck.js?v=c0efbc8f";

const OPEN_WHEN_TODAY_KEY = "open-when-today";
// Every wording she has read, by letter: { [letter id]: [wording index, …] }
const DISCOVERED_KEY = "open-when-discovered";
// Every letter opened, with its day: [{ day: "YYYY-MM-DD", id }], to count each feeling's letters this month
const OPEN_LOG_KEY = "open-when-log";
const LETTER_INK = { startMs: 200, stepMs: 50, byWord: true };
const DECK_TINTS = 3;

// Fetched ahead, so the first letter opened is already in its own font instead of swapping fonts while it is written
document.fonts.load('1rem "Amiri"');

const deckPile = document.getElementById("open-when-deck");
const openWhenNote = document.getElementById("open-when-note");
const progressCard = document.getElementById("letters-progress");
const needMeButton = document.getElementById("need-me-button");
// Starts on a random card (see startingPosition, set once the helpers below exist)
let deckPosition = 0;

// On Adam's own account the letters are Nour's to him, and everything here speaks to him
/** The deck shown on this account. */
const letters = () => say(OPEN_WHEN_LETTERS, OPEN_WHEN_LETTERS_HIM);

const letterAt = (offset) => letters()[(deckPosition + offset) % letters().length];

/** What was opened today ({ id, variant }), or null; an older day's record counts as none. */
const todayRecord = () => readToday(OPEN_WHEN_TODAY_KEY);

const isOpenedToday = (letter) => todayRecord()?.id === letter.id;

/** Whether a card can be opened now: nothing has been opened today, or this is the card that was. */
const isLetterAvailable = (letter) => todayRecord() === null || isOpenedToday(letter);

/** The wording of a card's letter that she was given today. */
const todaysText = (letter) => letter.texts[todayRecord()?.variant ?? 0] ?? letter.texts[0];

/**
 * The wordings she has read, by letter. The first time this runs it starts from what the older rotation already
 * remembers (the wordings read in the current round of each letter), so letters read before keep counting.
 */
function loadDiscovered() {
  const saved = readSaved(DISCOVERED_KEY, null);
  if (saved && typeof saved === "object") return saved;
  const discovered = {};
  letters().forEach((letter) => {
    const seen = readSaved(`open-when-variants-${letter.id}`, null)?.seen ?? [];
    discovered[letter.id] = seen.filter((index) => index < letter.texts.length);
  });
  writeSaved(DISCOVERED_KEY, discovered);
  return discovered;
}

/** Remembers that a wording was read. */
function markDiscovered(letter, variant) {
  const discovered = loadDiscovered();
  const read = discovered[letter.id] ?? [];
  if (!read.includes(variant)) discovered[letter.id] = [...read, variant];
  writeSaved(DISCOVERED_KEY, discovered);
}

/** Every letter opened, oldest first. Letters opened before the log existed are not in it, except today's. */
function loadLog() {
  const saved = readSaved(OPEN_LOG_KEY, null);
  if (Array.isArray(saved)) return saved.filter((entry) => entry?.day && entry?.id);
  const today = todayRecord();
  const log = today ? [{ day: today.day ?? dayKey(), id: today.id }] : [];
  writeSaved(OPEN_LOG_KEY, log);
  return log;
}

function logOpened(letter) {
  writeSaved(OPEN_LOG_KEY, [...loadLog(), { day: dayKey(), id: letter.id }]);
}

/** How many letters of each feeling were opened this month: [{ letter, count }], the most opened first (feelings
 * with the same count keep the deck's order). */
function monthCounts() {
  const month = dayKey().slice(0, 7);
  const log = loadLog().filter((entry) => entry.day.startsWith(month));
  return letters()
    .map((letter) => ({ letter, count: log.filter((entry) => entry.id === letter.id).length }))
    .sort((a, b) => b.count - a.count || MOOD_RANK.indexOf(a.letter.id) - MOOD_RANK.indexOf(b.letter.id));
}

/** The feelings from the most to the least important: the order of the month's strip when counts are equal. */
const MOOD_RANK = ["angry", "doubt", "happy", "heavy-day", "miss-me", "sad", "cant-sleep", "anxious"];

/** The month's letters, every feeling with its count, in a card in the middle of the screen. */
function openMonthDetails() {
  tapFeedback();
  const counts = monthCounts();
  const total = counts.reduce((sum, item) => sum + item.count, 0);
  const list = createElement("ul", "letters-month-list");
  counts.forEach(({ letter, count }) => {
    const row = createElement("li", `letters-month-item${count > 0 ? " is-started" : ""}`);
    row.dataset.mood = letter.id;
    row.append(createElement("span", "", letter.chip ?? letter.label), createElement("b", "", String(count)));
    list.append(row);
  });
  openSheet({
    content: buildSheetMessage({
      icon: "💌",
      title: `جوابات ${ARABIC_MONTHS[new Date().getMonth()]}`,
      text: total === 0 ? "لسه مفيش جوابات اتفتحت الشهر ده" : total === 1 ? "اتفتح جواب واحد الشهر ده" : total === 2 ? "اتفتح جوابين الشهر ده" : `اتفتح ${total} ${total > 10 ? "جواب" : "جوابات"} الشهر ده`,
      extras: [list],
    }),
  });
}

/**
 * A mouse can pull the line sideways as a finger does. Returns a check for the click that ends such a pull, so it does
 * not also open the card.
 */
function dragSideways(line) {
  const WOBBLE_PX = 4;
  let pull = null;
  let moved = false;
  line.addEventListener("pointerdown", (event) => {
    moved = false;
    if (event.pointerType === "mouse" && event.button === 0) pull = { x: event.clientX, left: line.scrollLeft };
  });
  line.addEventListener("pointermove", (event) => {
    if (!pull) return;
    if (!moved && Math.abs(event.clientX - pull.x) < WOBBLE_PX) return;
    if (!moved) line.setPointerCapture(event.pointerId);
    moved = true;
    line.scrollLeft = pull.left - (event.clientX - pull.x);
  });
  const release = () => (pull = null);
  line.addEventListener("pointerup", release);
  line.addEventListener("pointercancel", release);
  return () => moved;
}

/** The line under the header: every feeling with how many times it was opened this month, in a pill of its own colour, the
 * most opened first; the boxes scroll sideways once they fill the line. Tapping it shows every feeling in a card. */
function renderProgress() {
  const row = createButton("letters-progress-row");
  row.setAttribute("aria-haspopup", "dialog");
  const line = createElement("span", "letters-month-line");
  // Every feeling is always there with its count (the ones not opened yet are dimmed); the line scrolls sideways to show them all
  monthCounts().forEach(({ letter, count }) => {
    const chip = createElement("span", `letters-month-chip${count === 0 ? " is-idle" : ""}`);
    chip.dataset.mood = letter.id;
    chip.append(createElement("span", "letters-month-word", letter.chip ?? letter.label), createElement("b", "", String(count)));
    line.append(chip);
  });
  row.append(createElement("b", "letters-month-label", "الشهر ده"), line);
  const dragged = dragSideways(line);
  row.addEventListener("click", () => {
    if (!dragged()) openMonthDetails();
  });
  progressCard.replaceChildren(row);
}

/** Builds the letter paper: greeting, the text written in ink, and the signature. */
function buildLetter(text) {
  const card = createElement("article", "sheet-letter");
  const body = createElement("p", "letter-body");
  const inkEndMs = writeInk(body, text, LETTER_INK);
  card.style.setProperty("--ink-end", `${inkEndMs}ms`);
  soundInkWriting(LETTER_INK.startMs, inkEndMs);
  card.append(
    Object.assign(createElement("p", "letter-dear", say(LETTER_GREETING, LETTER_GREETING_HIM)), { lang: "en", dir: "ltr" }),
    body,
    Object.assign(createElement("p", "letter-sign", say(LETTER_SIGNATURE, LETTER_SIGNATURE_HIM)), { lang: "en", dir: "ltr" }),
  );
  return card;
}

/** What a card says about itself today: ready to open, already read, or waiting for tomorrow. */
function stateText(letter) {
  if (isOpenedToday(letter)) return say("فتحتيها النهاردة · اضغطي تقريها تاني ✓", "فتحتها النهاردة · اضغط تقراها تاني ✓");
  return isLetterAvailable(letter) ? say("اضغطي عشان تفتحي", "اضغط عشان تفتح") : "مقفولة لحد بكرا 🔒";
}

/** Tells her how to choose while no letter is taken today; once one is, the note is left empty. */
function updateNote() {
  needMeButton.hidden = true;
  openWhenNote.textContent =
    todayRecord() === null ? say("اسحبي لحد ما تلاقي اللي حساه · واحدة بس النهاردة", "اسحب لحد ما تلاقي اللي حاسس بيه · واحدة بس النهاردة") : "رسالة النهاردة اتفتحت · اللي بعدها بكرة 🤍";
}

/** The button's words, sent in the app's chat to the other one. */
const needMeText = () => say(NEED_ME_TEXT, NEED_ME_TEXT_HIM);
function syncNeedMe() {
  needMeButton.querySelector(".need-me-label").textContent = say("محتاجاك دلوقتي", "محتاجك دلوقتي");
}
syncNeedMe();
// The button covers the whole tab bar, so a swipe across the bar between pages must never count as pressing it:
// only a real tap sends it, one that starts on the button, barely moves and is let go quickly
const NEED_ME_TAP_MAX_MOVE_PX = 10;
const NEED_ME_TAP_MAX_MS = 600;
let needMePress = null;
needMeButton.addEventListener("pointerdown", (event) => {
  needMePress = { x: event.clientX, y: event.clientY, time: performance.now(), moved: false };
});
document.addEventListener("pointermove", (event) => {
  if (!needMePress) return;
  if (Math.hypot(event.clientX - needMePress.x, event.clientY - needMePress.y) > NEED_ME_TAP_MAX_MOVE_PX) needMePress.moved = true;
});
needMeButton.addEventListener("click", (event) => {
  event.preventDefault();
  const press = needMePress;
  needMePress = null;
  // A click from the keyboard (Enter) has no press and always counts
  const isTap = event.detail === 0 || (press && !press.moved && performance.now() - press.time <= NEED_ME_TAP_MAX_MS);
  // Only while the bar really is the button (not while it is still growing in or leaving)
  const isShown = needMeButton.closest(".tab-bar")?.classList.contains("is-cta-in");
  if (isTap && isShown) sendAppMessage(needMeText()) || sendRefused();
});

/** Redraws the state of every card in the deck after a letter is opened. */
function refreshCards() {
  deckPile.querySelectorAll(".deck-card").forEach((card) => {
    const letter = letters()[Number(card.dataset.index)];
    card.classList.toggle("is-locked", !isLetterAvailable(letter));
    card.querySelector(".deck-card-state").textContent = stateText(letter);
  });
  updateNote();
}

/** Builds the letter sheet and starts writing it a frame after it is shown, so the signature fades in. */
function letterSheetContent(text) {
  playSound("paper");
  const sheetCard = buildLetter(text);
  requestAnimationFrame(() => requestAnimationFrame(() => sheetCard.classList.add("is-inking")));
  return sheetCard;
}

/** The letter is read first: the chat opens once its sheet is closed. */
function chatAfterLetter() {
  sheet.addEventListener(
    "close",
    () => {
      // The sheet gives its history step back first, or that step back would undo the move to the chat
      setTimeout(() => {
        if (document.querySelector('.page[data-page="letters"]')?.classList.contains("is-active")) openChatPage();
      }, 80);
    },
    { once: true },
  );
}

/** Picks the next wording she has not read, records today's dose, and shows it in the sheet that asked. */
function takeDose(letter) {
  const variants = letter.texts.map((_, index) => index);
  const variant = nextUnseen(variants, `open-when-variants-${letter.id}`);
  writeSaved(OPEN_WHEN_TODAY_KEY, { day: dayKey(), id: letter.id, variant });
  markDiscovered(letter, variant);
  logOpened(letter);
  // The letter goes to the chat too, whole, so the other one sees which letter was opened and what it said
  const sent = sendAppMessage(`${letter.mood} 💌\n${letter.texts[variant]}`, { stay: true });
  if (sent) chatAfterLetter();
  refreshCards();
  renderProgress();
  tapFeedback([8, 40, 8]);
  replaceSheetContent({ content: letterSheetContent(letter.texts[variant]), variant: "sheet--letter" });
}

/** Asks once before a new letter is opened, since it uses up the day: she may still swipe to another card. */
function confirmDose(letter) {
  tapFeedback();
  playSound("click");
  const confirm = createButton("pill-button", "ايوة افتحها");
  confirm.addEventListener("click", () => takeDose(letter));
  askInSheet({
    yes: confirm,
    noWords: "لسه هختار",
    icon: "🌹",
    title: `${say("افتحي", "افتح")} لما ${letter.label}`,
    text: say("دي رسالة النهاردة ومفيش غيرها لحد بكرة. متأكدة إنها اللي تناسب حالتك؟", "دي رسالة النهاردة ومفيش غيرها لحد بكرة. متأكد إنها اللي تناسب حالتك؟"),
    onClose: () => deckPile.focus(),
  });
}

/** Opens a card: asks first for a new letter, shows today's letter again, or says it waits for tomorrow. */
function openLetter(letter) {
  if (!isLetterAvailable(letter)) {
    tapFeedback([30, 40, 30]);
    updateNote();
    needMeButton.hidden = false;
    return;
  }
  if (!isOpenedToday(letter)) {
    confirmDose(letter);
    return;
  }
  tapFeedback([8, 40, 8]);
  openSheet({ content: letterSheetContent(todaysText(letter)), variant: "sheet--letter", onClose: () => deckPile.focus() });
}

/** Builds the card of one letter at a given place in the deck. */
function buildCard(letter, depth) {
  const index = letters().indexOf(letter);
  const card = createElement("div", `swipe-card deck-card deck-card--${index % DECK_TINTS}`);
  card.dataset.index = index;
  placeInDeck(card, depth);
  const heart = createElement("span", "deck-card-heart-wrap");
  heart.innerHTML = '<svg class="deck-card-heart" aria-hidden="true"><use href="#heart-shape" /></svg>';
  card.append(
    heart,
    createElement("span", "deck-card-kicker", say("افتحي لما", "افتح لما")),
    createElement("span", "deck-card-title", letter.label),
    createElement("span", "deck-card-state", stateText(letter)),
  );
  card.classList.toggle("is-locked", !isLetterAvailable(letter));
  return card;
}

/** Adds the card that joins the bottom of the deck after the top one was thrown. */
function advanceDeck() {
  deckPosition = (deckPosition + 1) % letters().length;
  deckPile.prepend(buildCard(letterAt(DECK_DEPTH - 1), DECK_DEPTH - 1));
}

/** Steps the deck one card back, for a swipe the other way, and returns the card that goes on top. */
function stepBackDeck() {
  deckPosition = (deckPosition - 1 + letters().length) % letters().length;
  return buildCard(letterAt(0), 0);
}

const letterDeck = createSwipeDeck({ pile: deckPile, onThrow: advanceDeck, onBack: stepBackDeck, onOpen: () => openLetter(letterAt(0)) });

/** Draws the first deck: the top three cards, with the top one draggable. */
function renderDeck() {
  letterDeck.reset();
  fillDeck({
    pile: deckPile,
    total: letters().length,
    buildCard: (depth) => buildCard(letterAt(depth), depth),
  });
  updateNote();
}

deckPosition = startingPosition();
renderDeck();
renderProgress();

// A letter opened (or read) on her other phone: the deck shows it as opened here too
document.addEventListener("state:restored", (event) => {
  if (!event.detail.some((key) => key.startsWith("open-when-"))) return;
  deckPosition = startingPosition();
  renderDeck();
  renderProgress();
});

// Another account signed in (or the sign-in came in after the page loaded): the deck and its words follow it
document.addEventListener("cloud:account", () => {
  syncNeedMe();
  deckPosition = startingPosition();
  renderDeck();
  renderProgress();
});

/** The card the deck opens on: today's letter once one is opened, otherwise a random one (never the card it was on). */
function startingPosition() {
  const today = todayRecord();
  const todayIndex = today ? letters().findIndex((letter) => letter.id === today.id) : -1;
  if (todayIndex >= 0) return todayIndex;
  const others = letters().length - 1;
  if (others < 1) return 0;
  return (deckPosition + 1 + Math.floor(Math.random() * others)) % letters().length;
}

/** Every visit to the letters page starts with the tab bar (the "need me" button comes back only when a locked card
 * is pressed) and with the deck on a new card. */
document.addEventListener("page:show", (event) => {
  if (event.detail !== "letters") return;
  needMeButton.hidden = true;
  deckPosition = startingPosition();
  renderDeck();
});
