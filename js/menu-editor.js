// js/menu-editor.js
// The menu's sheets: add or change a dish, what a tap on a dish opens (ate it, change, delete), and the question before
// a delete. What it needs from the page (menu.js) is handed over by setUpEditor.

import { createElement, createButton, createField, createLabelled, tapFeedback, createIconButton, buildSegmented, hasText } from "./ui.js?v=c0efbc8f";
import { openSheet, closeSheet, buildSheetMessage, askInSheet } from "./sheet.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { MENU_CATS, DISH_STATES, DISH_NAME_MAX_LENGTH, DISH_PLACE_MAX_LENGTH, saveDish, deleteDish, markTried } from "./menu-store.js?v=c0efbc8f";
import { guessStyle, DISH_STYLES } from "./menu-plate.js?v=c0efbc8f";
import { PLUS_ICON, TRASH_ICON } from "./icons.js?v=c0efbc8f";

const DISH_EMOJI = { main: "🍚", veg: "🥬", protein: "🍗", sweet: "🧁" };
// { taste, render, decidedToday, metaText }: the section on screen, and what the page does after a change
let page;
export const setUpEditor = (hooks) => (page = hooks);

/** The sheet to add a dish (null) or change a saved one: its name, category, place and whether they ate it already. */
function buildEditor(dish) {
  const editor = createElement("div", "plan-editor menu-editor");
  const name = createField({ tag: "input", className: "note-field menu-field", placeholder: "اسم الأكلة", maxLength: DISH_NAME_MAX_LENGTH, value: dish?.name ?? "" });
  const cat = buildSegmented(MENU_CATS, dish?.cat ?? (MENU_CATS.some((entry) => entry.id === page.taste()) ? page.taste() : "main"), "نوعها", () => showStyles());
  const place = createField({ tag: "input", className: "note-field menu-field", placeholder: "اسم المطعم", maxLength: DISH_PLACE_MAX_LENGTH, value: dish?.place ?? "" });
  const state = buildSegmented(DISH_STATES, dish?.state ?? "tried", "حالتها");

  // "بتتاكل إزاي؟": the choices of its category, the one its name suggests picked until they choose (a sweet has none)
  const styleBox = createElement("div");
  const styleRow = createLabelled("بتتاكل إزاي؟", styleBox);
  let styles = null;
  let chosen = dish?.style ?? null;
  let shownStyles = "";
  function showStyles() {
    const options = DISH_STYLES[cat.getValue()];
    styleRow.hidden = !options;
    if (!options) return;
    const fits = (id) => options.some((option) => option.id === id);
    const picked = fits(chosen) ? chosen : guessStyle({ name: name.value, cat: cat.getValue() });
    if (shownStyles === `${cat.getValue()}:${picked}`) return;
    shownStyles = `${cat.getValue()}:${picked}`;
    styles = buildSegmented(options, picked, "بتتاكل إزاي؟", () => {
      chosen = styles.getValue();
      shownStyles = `${cat.getValue()}:${chosen}`;
    });
    styleBox.replaceChildren(styles.element);
  }
  name.addEventListener("input", showStyles);

  function save() {
    if (!hasText(name)) return;
    saveDish({ id: dish?.id, name: name.value, cat: cat.getValue(), place: place.value, state: state.getValue(), style: DISH_STYLES[cat.getValue()] ? styles.getValue() : undefined });
    closeSheet();
    page.render();
  }
  name.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      save();
    }
  });

  const saveButton = dish ? createButton("pill-button is-edit menu-save", "احفظ التعديل") : createIconButton("pill-button is-green menu-save", PLUS_ICON, "ضيفها للمنيو");
  saveButton.addEventListener("click", save);
  const cancel = createButton("pill-button pill-button--quiet", "إلغاء");
  cancel.addEventListener("click", closeSheet);
  const actions = createElement("div", "sheet-actions menu-editor-actions");
  actions.append(saveButton, cancel);

  place.setAttribute("autocomplete", "off");
  editor.append(
    createElement("h3", "sheet-title", dish ? say("عدّلي الأكلة", "عدّل الأكلة") : "ضيف أكلة"),
    createLabelled("اسم الأكلة", name),
    createLabelled("نوعها", cat.element),
    styleRow,
    createLabelled("المكان (اختياري)", place),
    createLabelled("حالتها", state.element),
    actions,
  );
  showStyles();
  return editor;
}

export function showEditor(dish) {
  openSheet({ content: buildEditor(dish) });
}

/** Asks once more before a dish is deleted for good. */
function showDeleteConfirm(dish) {
  const yes = createButton("pill-button is-delete", "امسحها");
  yes.addEventListener("click", () => {
    tapFeedback();
    deleteDish(dish.id);
    closeSheet();
    page.render();
  });
  askInSheet({ yes, noWords: "لأ، سيبها", icon: "🗑️", title: say("تمسحي الأكلة دي؟", "تمسح الأكلة دي؟"), text: dish.name });
}

const CHECK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5" /></svg>';
const PENCIL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" /></svg>';

/** A round button with only an icon (its words are for the screen reader). */
function roundAction(className, icon, label) {
  const button = createButton(`menu-act ${className}`);
  button.insertAdjacentHTML("afterbegin", icon);
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
}

/** What a tap on a dish opens: ate it again, change, delete: three round icons side by side (ate it, edit and delete; the favourite heart lives on the row). */
export function showDishSheet(dish) {
  const tried = roundAction("is-green", CHECK_ICON, dish.state === "wish" ? "جربناها النهاردة" : "أكلناها تاني النهاردة");
  tried.addEventListener("click", () => {
    tapFeedback();
    markTried(dish.id);
    page.decidedToday();
    closeSheet();
    page.render();
  });
  const edit = roundAction("is-edit", PENCIL_ICON, "عدّل");
  edit.addEventListener("click", () => showEditor(dish));
  const remove = roundAction("is-delete", TRASH_ICON, "امسح");
  remove.addEventListener("click", () => showDeleteConfirm(dish));
  const actions = createElement("div", "sheet-actions menu-acts");
  actions.append(tried, edit, remove);
  openSheet({ content: buildSheetMessage({ icon: DISH_EMOJI[dish.cat] ?? "🍚", title: dish.name, text: page.metaText(dish), extras: [actions] }) });
}
