// tests/ui/empty-save.spec.js
// A save button never looks dead: tapped while its name field is still empty, the popup stays open and the field is
// marked (red and shaken) so it is plain what is missing.
const { test } = require("@playwright/test");
const { start, goTo, expect } = require("./helpers");

const EDITORS = [
  { name: "the love jar's new paper", page: "jar", open: ".jar-add", save: "حطها", field: ".jar-field" },
  { name: "a new dish on the menu", page: "menu", open: "#menu-add", save: "ضيفها للمنيو", field: ".menu-field" },
  { name: "a new day on the story", page: "story", open: "#story-add", save: "ضيف", field: ".story-title-field" },
  { name: "a new memory on the map", page: "home", open: ".map-pin--empty", save: "احفظ الذكرى", field: ".plan-editor > .note-field" },
];

for (const editor of EDITORS) {
  test(`saving ${editor.name} with nothing written marks the empty field`, async ({ page }) => {
    await start(page, "adam");
    await goTo(page, editor.page);
    await page.locator(editor.open).first().click();
    await expect(page.locator("#sheet")).toBeVisible();
    await page.locator("#sheet .pill-button", { hasText: editor.save }).click();
    await expect(page.locator("#sheet")).toBeVisible();
    const field = page.locator(`#sheet ${editor.field}`).first();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    // Writing in it takes the mark away
    await field.fill("حاجة");
    await expect(field).not.toHaveAttribute("aria-invalid", "true");
  });
}
