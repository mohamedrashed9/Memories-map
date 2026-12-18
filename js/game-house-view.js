// js/game-house-view.js
// What the heart game draws that does not change while playing: the little house of bricks, the key under it, and the rules popup.
// Used by heart-game.js.

import { openSheet, buildSheetMessage } from "./sheet.js?v=c0efbc8f";
import { createElement } from "./ui.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { ROUND_WORDS, BRICKS_PER_ROW, HOUSE_BRICKS, HEART_KINDS } from "./game-config.js?v=c0efbc8f";

/** The little house: a roof over a grid of bricks, the earned ones lit. It is built from the bottom row up, like a real wall. */
export function buildHouse(count) {
  const wrap = createElement("div", "game-house-build");
  const roof = createElement("div", "game-house-roof");
  roof.innerHTML =
    '<svg viewBox="0 0 236 64" aria-hidden="true"><path class="game-roof" d="M8 62 118 6l110 56Z" /><path class="game-door" d="M110 40a8 8 0 0 1 16 0v22h-16Z" /></svg>';
  const house = createElement("div", "game-house");
  house.setAttribute("role", "img");
  house.setAttribute("aria-label", `${count} من ${HOUSE_BRICKS} طوبة`);
  // A finished row is sealed in gold: a fallen heart can no longer take it back
  const sealed = Math.floor(count / BRICKS_PER_ROW) * BRICKS_PER_ROW;
  const rows = HOUSE_BRICKS / BRICKS_PER_ROW;
  for (let position = 0; position < HOUSE_BRICKS; position += 1) {
    // The first row filled is drawn last, at the bottom
    const index = (rows - 1 - Math.floor(position / BRICKS_PER_ROW)) * BRICKS_PER_ROW + (position % BRICKS_PER_ROW);
    house.append(createElement("i", index < sealed ? "is-sealed" : index < count ? "is-built" : ""));
  }
  wrap.append(roof, house);
  return wrap;
}

/** A small key under the house: what the gold and the rose bricks mean. */
export function buildHouseKey() {
  const key = createElement("div", "game-house-key");
  [
    ["is-sealed", "صف كامل"],
    ["is-built", "بيتبني"],
  ].forEach(([className, text]) => {
    const item = createElement("span");
    item.append(createElement("i", className), text);
    key.append(item);
  });
  return key;
}

/** The rules, opened from the bulb button: one short line for each rule, each with its own icon. */
export function showRules() {
  // The points in words ("بنقطتين"), so no "+1" gets turned round inside the Arabic line
  const pointsWords = (points) => (points === 1 ? "نقطة" : points === 2 ? "نقطتين" : `${points} نقط`);
  const kinds = HEART_KINDS.map((kind) => `${kind.label} ب${pointsWords(kind.points)}`).join("، ");
  const lines = [
    ["🎯", say(`كمّلي ${ROUND_WORDS} كاملة من غير ما يقع قلب سليم، وخدي طوبة 🧱`, `كمّل ${ROUND_WORDS} كاملة من غير ما يقع قلب سليم، وخد طوبة 🧱`)],
    ["👆", say(`دوسي على القلوب قبل ما توصل لتحت: ${kinds}`, `دوس على القلوب قبل ما توصل لتحت: ${kinds}`)],
    ["💔", say("القلب المكسور الملوّن لو دوستي عليه بينقّص من السكور قد ما لونه بيزوّد", "القلب المكسور الملوّن لو دوست عليه بينقّص من السكور قد ما لونه بيزوّد")],
    ["💀", say("القلب المكسور الرمادي سيبيه يقع، لو أكلتيه هتموتي والجولة تخلص", "القلب المكسور الرمادي سيبه يقع، لو أكلته هتموت والجولة تخلص")],
    ["🏠", say(`كل ${BRICKS_PER_ROW} طوب بيكمّلوا صف بيتدهّب ومبيضيعش، ولو وقع قلب سليم بترجعي لأول الصف اللي بتبنيه`, `كل ${BRICKS_PER_ROW} طوب بيكمّلوا صف بيتدهّب ومبيضيعش، ولو وقع قلب سليم بترجع لأول الصف اللي بتبنيه`)],
    ["⚡", "كل صف جديد ليفل أصعب، والقلوب بتنزل أسرع"],
    ["🏆", say("كل نقطة بتجيبيها بتتحسب في سكور الأسبوع", "كل نقطة بتجيبها بتتحسب في سكور الأسبوع")],
  ];
  const list = createElement("ul", "game-rules-list");
  lines.forEach(([icon, text]) => {
    const item = createElement("li");
    item.append(createElement("span", "game-rules-icon", icon), createElement("span", "", text));
    list.append(item);
  });
  openSheet({ content: buildSheetMessage({ icon: "💡", title: "طريقة اللعب", extras: [list] }) });
}
