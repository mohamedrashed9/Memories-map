// js/chat-plate.js
// The message "اختارلنا" writes in the chat ("we agreed to eat…"): its words (one dish a line), and how the chat draws
// it, each dish on its own line in its category's colour.

import { createElement, createButton } from "./ui.js?v=c0efbc8f";
import { EXTRAS } from "./menu-plate.js?v=c0efbc8f";
import { loadDishes } from "./menu-store.js?v=c0efbc8f";
import { lineIcon } from "./icons.js?v=c0efbc8f";

const LEAD = "اتفقنا ناكل النهاردة";
// How it was spelled before: those messages are still in the chat
const OLD_LEAD = "اتفقنا نأكل النهاردة";
const MARK = "🍽️";

// A drawing for each part of a plate (the menu's list and the plate in the chat): a bowl of rice, a leafy green, a drumstick
// and a cupcake
export const DISH_ICONS = {
  main: lineIcon('<path d="M3 12h18a9 8 0 0 1-18 0Z" /><path d="M5.5 12a6.5 5.5 0 0 1 13 0" /><path d="M10 2.5v2M14 2.5v2" />'),
  veg: lineIcon('<path d="M2 22c1.25-.987 2.27-1.975 3.9-2.2a5.56 5.56 0 0 1 3.8 1.5 4 4 0 0 0 6.187-2.353 3.5 3.5 0 0 0 3.69-5.116A3.5 3.5 0 0 0 20.95 8 3.5 3.5 0 1 0 16 3.050a3.5 3.5 0 0 0-5.831 1.373 3.5 3.5 0 0 0-5.116 3.690 4 4 0 0 0-2.348 6.155C3.499 15.420 4.409 16.712 4.200 18.100 3.926 19.743 3.014 20.732 2 22" /><path d="M2 22 17 7" />'),
  protein: lineIcon('<path d="M15.4 15.63a7.875 6 135 1 1 6.23-6.23 4.5 3.43 135 0 0-6.23 6.23" /><path d="m8.29 12.71-2.6 2.6a2.5 2.5 0 1 0-1.65 4.65A2.5 2.5 0 1 0 8.7 18.3l2.59-2.59" />'),
  sweet: lineIcon('<path d="M6.4 12.5h11.2l-1.5 7.5H7.9z" /><path d="M6.2 12.5a5.8 5 0 0 1 11.6 0" /><path d="M12 7.5V5.6" />'),
};

// An open book: the recipes button of the draw and of the plate in the chat
export const BOOK_ICON = lineIcon('<path d="M6 4h11a1 1 0 0 1 1 1v15H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1Z" /><path d="M5 18a2 2 0 0 1 2-2h11M9 8h6M9 11h4" />');

export const plateMessage = (names) => [`${LEAD} ${MARK}`, ...names].join("\n");

/** The dishes named on one line, as messages sent before were written ("X وY وZ"): read by the dishes of the menu, since
 * a name may itself hold a "و" (فول وطعمية). */
function splitLine(line, known) {
  const names = [];
  let rest = line;
  while (rest) {
    const name = known.find((dish) => rest === dish || rest.startsWith(`${dish} و`));
    if (!name) return [...names, rest];
    names.push(name);
    rest = rest.slice(name.length + 2);
  }
  return names;
}

/** The dishes of a message like that, or null when it is any other message. */
export function plateNames(text) {
  const lead = [LEAD, OLD_LEAD].find((words) => text.startsWith(words));
  if (!lead) return null;
  const [first, ...lines] = text.split("\n");
  if (lines.length) return lines.filter(Boolean);
  const line = first.slice(lead.length).replace(MARK, "").trim();
  if (!line) return null;
  const known = loadDishes()
    .map((dish) => dish.name)
    .sort((a, b) => b.length - a.length);
  return splitLine(line, known);
}

export function buildPlateCard(names) {
  const dishes = loadDishes();
  const card = createElement("div", "chat-plate");
  const list = createElement("ul", "chat-plate-list");
  names.forEach((name) => {
    const line = createElement("li", "chat-plate-dish");
    line.dataset.dish = (dishes.find((dish) => dish.name === name) ?? Object.values(EXTRAS).find((extra) => extra.name === name))?.cat ?? "main";
    line.append(createElement("span", "", name));
    // The words on the right, the icon on the left
    line.insertAdjacentHTML("beforeend", DISH_ICONS[line.dataset.dish] ?? DISH_ICONS.main);
    list.append(line);
  });
  const mark = createElement("span", "chat-plate-mark", "منيو");
  mark.insertAdjacentHTML("beforeend", BOOK_ICON);
  // Today's recipes of this plate (recipes-view.js), opened through data-open like the draw's button
  const recipes = createButton("chat-plate-recipes", "وصفات النهاردة");
  recipes.insertAdjacentHTML("beforeend", BOOK_ICON);
  recipes.dataset.open = "recipes";
  recipes.addEventListener("click", () => document.dispatchEvent(new CustomEvent("recipes:show", { detail: names })));
  card.append(mark, createElement("b", "chat-plate-lead", "النهاردة هناكل"), list, recipes);
  return card;
}
