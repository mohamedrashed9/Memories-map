// js/recipes-view.js
// "Our Recipes": a card for each dish of the day's plate (its time, how many it feeds, a few of its ingredients and a
// button to its recipe), and "Recipe": one dish's ingredients and steps, each part folding to its title.
// Opened from the draw's result (menu-draw.js) and from the plate message in the chat (chat-plate.js): they send
// "recipes:show" with the dish names, and their button opens the page through data-open (tabs.js).

import { createButton, createElement, readSaved, writeSaved } from "./ui.js?v=c0efbc8f";
import { MENU_CATS, loadDishes } from "./menu-store.js?v=c0efbc8f";
import { EXTRAS } from "./menu-plate.js?v=c0efbc8f";
import { DISH_ICONS } from "./chat-plate.js?v=c0efbc8f";
import { recipeOf } from "./recipes.js?v=c0efbc8f";

const NAMES_KEY = "recipes-names";
// How many ingredients a card shows before "+N"
const CARD_CHIPS = 6;
const recipesBody = document.getElementById("recipes-body");
const recipeBody = document.getElementById("recipe-body");
let names = readSaved(NAMES_KEY, []);
let openName = "";

/** The category of a dish by its name (a dish of the menu, or a side of a plate), main when unknown. */
function catOf(name) {
  return (loadDishes().find((dish) => dish.name === name) ?? Object.values(EXTRAS).find((extra) => extra.name === name))?.cat ?? "main";
}

/** "45 دقيقة · 4 أفراد": how long a recipe takes and how many it feeds. */
const metaText = (recipe) => `${recipe.minutes} دقيقة · ${recipe.serves} أفراد`;

/** The round icon of a dish, in its category's colour. */
function buildIcon(cat) {
  const icon = createElement("span", "recipe-icon");
  icon.insertAdjacentHTML("afterbegin", DISH_ICONS[cat] ?? DISH_ICONS.main);
  return icon;
}

/** One dish's card on the recipes page. */
function buildCard(name) {
  const cat = catOf(name);
  const recipe = recipeOf(name);
  const card = createElement("article", `recipe-card recipe-card--${cat}`);
  const head = createElement("div", "recipe-card-head");
  const words = createElement("div", "recipe-card-words");
  words.append(createElement("h3", "recipe-card-title", name), createElement("p", "recipe-meta", recipe ? metaText(recipe) : "لسه مفيش وصفة للأكلة دي"));
  head.append(buildIcon(cat), words);
  card.append(head);
  if (!recipe) return card;
  const chips = createElement("div", "recipe-chips");
  recipe.ingredients.slice(0, CARD_CHIPS).forEach(([ingredient]) => chips.append(createElement("span", "recipe-chip", ingredient)));
  if (recipe.ingredients.length > CARD_CHIPS) chips.append(createElement("span", "recipe-chip is-more", `+${recipe.ingredients.length - CARD_CHIPS}`));
  const open = createButton("pill-button recipe-open", "افتح الوصفة");
  open.dataset.open = "recipe";
  open.addEventListener("click", () => showRecipe(name));
  card.append(createElement("p", "recipe-label", "المقادير"), chips, open);
  return card;
}

/** Draws the recipes page for the dishes last sent to it. */
function renderRecipes() {
  recipesBody.replaceChildren(...names.map(buildCard));
}

/** One folding part of a recipe: its title with a small turning triangle on the left, and what is under it. */
function buildPart(title, content) {
  const part = createElement("section", "recipe-part");
  const toggle = createButton("recipe-part-toggle");
  toggle.setAttribute("aria-expanded", "true");
  toggle.append(createElement("h3", "recipe-part-title", title), createElement("span", "recipe-part-arrow"));
  const body = createElement("div", "recipe-part-body");
  body.append(content);
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    body.hidden = !open;
  });
  part.append(toggle, body);
  return part;
}

/** Fills the recipe page with one dish: its head, then the ingredients and the steps. */
function showRecipe(name) {
  openName = name;
  const recipe = recipeOf(name);
  if (!recipe) return;
  const cat = catOf(name);
  const head = createElement("div", `recipe-head recipe-card--${cat}`);
  const words = createElement("div", "recipe-head-words");
  words.append(createElement("h3", "recipe-title", name), createElement("p", "recipe-cat", MENU_CATS.find((entry) => entry.id === cat)?.label ?? ""));
  const pills = createElement("div", "recipe-pills");
  pills.append(createElement("span", "recipe-pill", `${recipe.minutes} دقيقة`), createElement("span", "recipe-pill", `${recipe.serves} أفراد`));
  head.append(buildIcon(cat), words, pills);
  const chips = createElement("div", "recipe-chips");
  recipe.ingredients.forEach(([ingredient, amount]) => {
    const chip = createElement("span", "recipe-chip");
    chip.append(createElement("b", "", ingredient));
    if (amount) chip.append(createElement("span", "recipe-amount", amount));
    chips.append(chip);
  });
  const steps = createElement("ol", "recipe-steps");
  recipe.steps.forEach((step, index) => {
    const item = createElement("li", "recipe-step");
    item.append(createElement("span", "recipe-step-number", String(index + 1)), createElement("p", "", step));
    steps.append(item);
  });
  recipeBody.replaceChildren(head, buildPart("المقادير", chips), buildPart("طريقة التحضير", steps));
  recipeBody.scrollTop = 0;
}

document.addEventListener("recipes:show", (event) => {
  names = event.detail.filter(Boolean);
  writeSaved(NAMES_KEY, names);
  renderRecipes();
});
document.addEventListener("page:show", (event) => {
  if (event.detail === "recipes") renderRecipes();
  if (event.detail === "recipe" && !openName && names[0]) showRecipe(names[0]);
});
renderRecipes();
