// tests/ui/games.spec.js
// Our Games: one banner with the week's score of both games (a switch between them), a row per game, the heart game's
// wording and timer, and "تعرفني قد إيه؟": five questions a day about yourself, then guessing the other's answers.
const { test } = require("@playwright/test");
const { start, goTo, serverDoc, withModule, expect } = require("./helpers");

// Tuesday 2026-12-15: its week runs from Saturday the 12th to Friday the 18th
const NOW = new Date(2026, 11, 15, 14, 6).getTime();
const TODAY = "2026-12-15";

/** Opens the app on the games page at a fixed time. */
async function openGames(page, who) {
  await page.clock.setFixedTime(NOW);
  await start(page, who);
  await goTo(page, "games");
}

/** Today's questions as the app has them. */
const todaysQuestions = (page) => withModule(page, "know-questions.js", (module, day) => module.questionsOf(day), TODAY);

/** Answers the open question popup with the choice of that index, then presses its main button. */
async function choose(page, index, button) {
  await page.locator("#sheet .know-option").nth(index).click();
  await page.locator("#sheet .pill-button", { hasText: button }).click();
}

test("the banner shows this week's heart game score for both, the leader with a crown, and switches to the other game", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await start(page, "nour");
  await page.evaluate(() => window.__fb.set("shared/game", { weeks: { "2026-12-12": { adam: 118, nour: 96 } } }));
  await goTo(page, "games");
  const banner = page.locator(".games-banner");
  await expect(banner).toContainText("12 – 18 ديسمبر");
  await expect(banner.locator(".games-side.is-ahead")).toContainText("آدم");
  await expect(banner.locator(".games-side.is-ahead")).toContainText("118");
  await expect(banner.locator(".games-side.is-ahead")).toContainText("👑");
  await expect(banner.locator(".games-side", { hasText: "نور" })).toContainText("96");
  await banner.locator('[role="radio"]', { hasText: "تعرفني قد إيه؟" }).click();
  await expect(banner.locator('[role="radio"][aria-checked="true"]')).toContainText("تعرفني");
  await expect(banner.locator(".games-side", { hasText: "آدم" })).toContainText("0");
});

test("each game has its own row: the heart game with its house and bricks, and the know-me game", async ({ page }) => {
  await openGames(page, "nour");
  const heart = page.locator(".games-row--game");
  await expect(heart.locator(".game-house")).toBeVisible();
  await expect(heart).toContainText("/ 25 طوبة");
  await expect(heart.locator(".pill-button", { hasText: "العب" })).toBeVisible();
  const know = page.locator(".games-row--know");
  await expect(know).toContainText("تعرفني قد إيه؟");
  await expect(know).toContainText("أسئلة النهارده · 0 من 5");
  await expect(know.locator(".know-step")).toHaveCount(5);
});

test("the heart game's house key says a full row and the row being built", async ({ page }) => {
  await openGames(page, "nour");
  await page.click('.games-play[data-open="game"]');
  await expect(page.locator(".game-house-key")).toContainText("صف كامل");
  await expect(page.locator(".game-house-key")).toContainText("بيتبني");
});

test("the hearts fall slower than before", async ({ page }) => {
  await openGames(page, "nour");
  const levels = await withModule(page, "game-config.js", (module) => module.LEVELS.map((level) => level.fallMaxPx));
  expect(Math.max(...levels)).toBeLessThanOrEqual(440);
  expect(levels[0]).toBeLessThanOrEqual(270);
});

test("know-me: you answer five questions about yourself, and your answers are kept for the other one", async ({ page }) => {
  await openGames(page, "nour");
  const questions = await todaysQuestions(page);
  await page.locator(".games-row--know .pill-button").click();
  for (let index = 0; index < 5; index += 1) {
    await expect(page.locator("#sheet")).toContainText("اللعبة بتسألك");
    await expect(page.locator("#sheet .know-question")).toHaveText(questions[index].text);
    await expect(page.locator("#sheet .know-option")).toHaveCount(3);
    await choose(page, 1, "اختار");
  }
  await expect(page.locator(".games-row--know")).toContainText("أسئلة النهارده · 5 من 5");
  const saved = await serverDoc(page, "shared/know");
  expect(saved.days[TODAY].nour.answers).toEqual([1, 1, 1, 1, 1]);
});

test("know-me: once the other answered, you guess their answers, see right or wrong, and score the right ones", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await start(page, "adam");
  await page.evaluate((day) => window.__fb.set("shared/know", { days: { [day]: { nour: { answers: [0, 1, 2, 0, 1] }, adam: { answers: [0, 0, 0, 0, 0] } } } }), TODAY);
  await goTo(page, "games");
  await page.locator(".games-row--know .pill-button").click();
  await expect(page.locator("#sheet")).toContainText("اللعبة بتسألك عن نور");
  // Right on the first, wrong on the second
  await choose(page, 0, "اختار");
  await expect(page.locator("#sheet .know-verdict")).toHaveText("إجابة صحيحة");
  await page.locator("#sheet .pill-button", { hasText: "السؤال اللي بعده" }).click();
  await choose(page, 0, "اختار");
  await expect(page.locator("#sheet .know-verdict")).toHaveText("إجابة غلط");
  await expect(page.locator("#sheet .know-option.is-right")).toHaveCount(1);
  await page.locator("#sheet .pill-button", { hasText: "السؤال اللي بعده" }).click();
  for (const answer of [2, 0, 1]) {
    await choose(page, answer, "اختار");
    await page.locator("#sheet .pill-button", { hasText: /السؤال اللي بعده|النتيجة/ }).click();
  }
  await expect(page.locator("#sheet .know-result")).toContainText("4 من 5");
  const saved = await serverDoc(page, "shared/know");
  expect(saved.days[TODAY].adam.guesses).toEqual([0, 0, 2, 0, 1]);
  // The week's know-me score counts the right guesses
  await page.keyboard.press("Escape");
  await page.locator('.games-banner [role="radio"]', { hasText: "تعرفني قد إيه؟" }).click();
  await expect(page.locator(".games-banner .games-side", { hasText: "آدم" })).toContainText("4");
});

test("know-me: before the other has answered, there is nothing to guess yet", async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await start(page, "adam");
  await page.evaluate((day) => window.__fb.set("shared/know", { days: { [day]: { adam: { answers: [0, 0, 0, 0, 0] } } } }), TODAY);
  await goTo(page, "games");
  await expect(page.locator(".games-row--know")).toContainText("مستني نور تجاوب");
});
