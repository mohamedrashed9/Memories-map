// js/chat-cards.js
// How the chat draws what the app sends for them, so each kind is known at a glance: a letter from "open when" is a
// sheet of paper, "I need you" a red card with a beating heart, a used coupon a gold ticket, and what "اختارلنا" chose a
// list of dishes (chat-plate.js). The kind is read from the words, so the messages already in the chat get it too.

import { createElement } from "./ui.js?v=c0efbc8f";
import { plateNames, buildPlateCard } from "./chat-plate.js?v=c0efbc8f";
import { NEED_ME_TEXT, NEED_ME_TEXT_HIM, COUPON_USE_TEXT, VETO_USE_TEXT, OPEN_WHEN_LETTERS } from "./content.js?v=c0efbc8f";
import { OPEN_WHEN_LETTERS_HIM } from "./content-him.js?v=c0efbc8f";
import { lineIcon } from "./icons.js?v=c0efbc8f";

const TAGS = {
  letter: { label: "جواب افتح لما", icon: lineIcon('<rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7 8.5 6.5L20.500 7" />') },
  coupon: { label: "كوبون", icon: lineIcon('<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Z" /><path d="M14 6v2M14 11v2M14 16v2" />') },
  food: { label: "أكل النهاردة", icon: lineIcon('<path d="M4 3v6a2.5 2.5 0 0 0 5 0V3M6.5 3v18M19 14V3a4 4 0 0 0-3.5 4v5a2 2 0 0 0 2 2Zm0 0v7" />') },
  other: { label: "من الأبلكيشن ✨", icon: "" },
};

// A letter's message opens with whose mood it was ("آدم زعلان"); the ones sent before said "افتح لما …"
const LETTER = /^((?:آدم|نور|افتحي? لما) .+?) 💌\n([\s\S]+)$/;
const OLD_TITLES = new Map(
  [...OPEN_WHEN_LETTERS, ...OPEN_WHEN_LETTERS_HIM].flatMap((letter) => [
    [`افتح لما ${letter.label}`, letter.mood],
    [`افتحي لما ${letter.label}`, letter.mood],
  ]),
);
const [COUPON_LEAD] = COUPON_USE_TEXT.split("\n");
const [VETO_LEAD] = VETO_USE_TEXT.split("\n");

/** A letter: its name on top, its words under it. */
function letterCard([, title, words]) {
  const card = createElement("div", "chat-letter");
  const body = createElement("p", "chat-letter-words", words.replace(/\n\s*\n+/g, "\n"));
  card.append(createElement("b", "chat-letter-title", OLD_TITLES.get(title) ?? title), body);
  // A long letter shows its first lines; a tap opens the rest
  card.addEventListener("click", () => card.classList.toggle("is-open"));
  return card;
}

/** One line: the words, and a small heart that beats on their left. */
function needCard(text) {
  const card = createElement("div", "chat-need");
  card.append(createElement("b", "", text.replace(" 🤍", "")));
  card.insertAdjacentHTML("beforeend", '<svg class="chat-need-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500C5 16 3 12.500 3 9a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 3.500-2 7-9 11.500Z" /></svg>');
  return card;
}

/** A ticket: what happened above the tear line, the coupon itself under it. */
function couponCard(lead, name, veto) {
  const card = createElement("div", `chat-ticket${veto ? " is-veto" : ""}`);
  card.append(createElement("span", "chat-ticket-lead", lead), createElement("b", "chat-ticket-name", name));
  return card;
}

/** The card of a message of the app: { kind, tag, card }; `card` is null for one that is only words. */
export function appCard(text) {
  const letter = text.match(LETTER);
  const plate = plateNames(text);
  const [first, ...rest] = text.split("\n");
  let kind = "other";
  let card = null;
  if (letter) [kind, card] = ["letter", letterCard(letter)];
  else if (plate) [kind, card] = ["food", buildPlateCard(plate)];
  else if (text === NEED_ME_TEXT || text === NEED_ME_TEXT_HIM) [kind, card] = ["need", needCard(text)];
  else if (first === COUPON_LEAD && rest.length) [kind, card] = ["coupon", couponCard(first, rest.join(" "), false)];
  else if (first === VETO_LEAD && rest.length) [kind, card] = ["coupon", couponCard(first, rest.join(" "), true)];

  // "I need you" is known by its look alone, with no tag over it
  if (kind === "need") return { kind, tag: null, card };
  const tag = createElement("span", "chat-via", TAGS[kind].label);
  // The words on the right, the icon on the left
  tag.insertAdjacentHTML("beforeend", TAGS[kind].icon);
  return { kind, tag, card };
}
