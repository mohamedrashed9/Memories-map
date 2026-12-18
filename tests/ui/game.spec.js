// tests/ui/game.spec.js
// The heart game: when a heart falls the start screen takes the round's place at once, fading in with the result.

const { test } = require("@playwright/test");
const { openHeartGame, start, goTo, withModule, expect } = require("./helpers");

test("a heart that falls ends the round: the start screen replaces it at once, with the result", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "home");
  await openHeartGame(page);
  await page.locator(".game-start").click();
  await expect(page.locator(".game-box--round")).toBeVisible();
  // Nobody taps, so a heart reaches the ground
  const arriving = page.locator(".game-box--start.is-arriving.is-after-loss");
  await expect(arriving).toHaveCount(1, { timeout: 20000 });
  await expect(arriving).toBeVisible();
  await expect(page.locator(".game-box--round")).toHaveCount(0);
  // Just the result, with no "آخر جولة" before it and no broken heart in it, and no rule line under the button
  await expect(page.locator(".game-result")).toHaveText("وقعت قلب ورجعتي لأول طوبة في الصف ده");
  await expect(page.locator(".game-rule-line")).toHaveCount(0);
  await expect(page.locator(".game-start")).toHaveText("العب تاني");
  expect(page.errors).toEqual([]);
});

// The end of the minute with hearts still in the air (reported as "the game stops when the time runs out"): the round
// must keep running until the last heart is caught or lands, and then end.

// The hearts move, so they are tapped from inside the page; `below` leaves the ones still high up alone
const tapAll = (page, selector, below = -100) =>
  page.evaluate(
    ([hearts, top]) => {
      document.querySelectorAll(`${hearts}:not(.is-caught)`).forEach((heart) => {
        if (parseFloat(heart.style.top || "0") >= top) heart.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      });
    },
    [selector, below],
  );

const WHOLE = "button.game-heart:not(.game-heart--broken)";

/** Starts a round on a clock the test drives and plays it to 0:00, catching each whole heart only once it is half way
 * down, so the newest ones are always still in the air when the time runs out. */
async function playToTimeUp(page) {
  await page.clock.install();
  await start(page, "nour");
  await goTo(page, "home");
  await openHeartGame(page);
  await page.locator(".game-start").click();
  for (let step = 0; step < 400; step += 1) {
    await page.clock.runFor(200);
    if ((await page.locator(".game-hud-timer span").textContent()) === "0:00") break;
    await tapAll(page, WHOLE, 250);
  }
  await expect(page.locator(".game-hud-timer span")).toHaveText("0:00");
  expect(await page.locator(`${WHOLE}:not(.is-caught)`).count()).toBeGreaterThan(0);
}

for (const ending of ["caught", "missed"]) {
  test(`time up with hearts still falling: they keep falling, and ${ending === "caught" ? "catching them wins" : "a whole one that lands loses"}`, async ({ page }) => {
    test.setTimeout(90000);
    await playToTimeUp(page);
    for (let step = 0; step < 40 && (await page.locator(".game-box--round").count()) > 0; step += 1) {
      if (ending === "caught") await tapAll(page, WHOLE);
      await page.clock.runFor(250);
    }
    await expect(page.locator(".game-box--round")).toHaveCount(0);
    await expect(page.locator(".game-result")).toContainText(ending === "caught" ? "عدّيتي الدقيقة" : "وقعت قلب");
    expect(page.errors).toEqual([]);
  });
}

test("eating the grey broken heart kills: a skull, then the start screen says why", async ({ page }) => {
  await page.clock.install();
  await start(page, "nour");
  await goTo(page, "home");
  await openHeartGame(page);
  await expect(page.locator(".game-result")).toHaveCount(0);
  await page.locator(".game-start").click();
  for (let step = 0; step < 600 && (await page.locator("button.game-heart--broken.is-tint-grey").count()) === 0; step += 1) {
    await page.clock.runFor(200);
    await tapAll(page, WHOLE);
  }
  await tapAll(page, "button.game-heart--broken.is-tint-grey");
  await expect(page.locator(".game-death")).toBeVisible();
  await page.clock.runFor(1500);
  await expect(page.locator(".game-box--round")).toHaveCount(0);
  await expect(page.locator(".game-start")).toHaveText("العب تاني");
  await expect(page.locator(".game-result")).toHaveCount(0);
  expect(page.errors).toEqual([]);
});

test("the key shows one heart for each colour with +n/−n next to it, and the grey broken one with the skull", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "home");
  await openHeartGame(page);
  await page.locator(".game-start").click();
  const items = page.locator(".game-legend-kind");
  await expect(items).toHaveCount(4);
  await expect(page.locator(".game-legend b")).toHaveText(["+1/−1", "+2/−2", "+3/−3", "💀"]);
  await expect(page.locator(".game-legend .game-heart-crack")).toHaveCount(1);
  const colours = await page.locator(".game-legend svg").evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).fill));
  expect(new Set(colours).size).toBe(4);
  // Each one sits in its own little chip, tinted with its colour
  const chips = await items.evaluateAll((all) => all.map((item) => [getComputedStyle(item).backgroundColor, item.getBoundingClientRect().height]));
  chips.forEach(([background]) => expect(background).not.toBe("rgba(0, 0, 0, 0)"));
  chips.forEach(([, height]) => expect(height).toBeGreaterThanOrEqual(26));
  // The chips are one size, with what is in each in its middle
  const middles = await items.evaluateAll((all) =>
    all.map((item) => {
      const box = item.getBoundingClientRect();
      const inside = [...item.children].map((child) => child.getBoundingClientRect());
      const left = Math.min(...inside.map((part) => part.left)) - box.left;
      const right = box.right - Math.max(...inside.map((part) => part.right));
      const uneven = inside.map((part) => Math.abs(part.top + part.height / 2 - (box.top + box.height / 2)));
      return { width: box.width, side: Math.abs(left - right), high: Math.max(...uneven) };
    }),
  );
  expect(new Set(middles.map((chip) => Math.round(chip.width))).size).toBe(1);
  middles.forEach((chip) => {
    expect(chip.side).toBeLessThanOrEqual(1);
    expect(chip.high).toBeLessThanOrEqual(1);
  });
  // One line, and in each the heart is left of its words
  const boxes = await items.evaluateAll((all) =>
    all.map((item) => ({ top: item.getBoundingClientRect().top, icon: item.querySelector("svg").getBoundingClientRect().left, words: item.querySelector("b").getBoundingClientRect().left })),
  );
  expect(new Set(boxes.map((box) => box.top)).size).toBe(1);
  boxes.forEach((box) => expect(box.icon).toBeLessThan(box.words));
});

test("a coloured broken heart takes away what its colour gives, never under zero, and the round goes on", async ({ page }) => {
  // Many small steps of the round's clock: slow on a small machine
  test.setTimeout(90_000);
  await page.clock.install();
  await start(page, "nour");
  await goTo(page, "home");
  await openHeartGame(page);
  await page.locator(".game-start").click();
  const score = async () => Number(await page.locator(".game-hud-score b").textContent());
  const worth = { rose: 1, violet: 2, gold: 3 };
  // Taps one heart of a colour if there is one on the field, and gives its colour
  const tapOne = (selector) =>
    page.evaluate((selector) => {
      const heart = document.querySelector(`${selector}:not(.is-caught)`);
      heart?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      return heart ? (heart.className.match(/is-tint-(\w+)/)?.[1] ?? "whole") : null;
    }, selector);
  const coloured = "button.game-heart--broken:not(.is-tint-grey)";
  const taken = new Set();
  let checkedFloor = false;
  for (let step = 0; step < 250 && !(checkedFloor && taken.size > 0); step += 1) {
    await page.clock.runFor(100);
    if (!checkedFloor && (await score()) === 0) {
      if (await tapOne(coloured)) {
        await page.clock.runFor(50);
        expect(await score()).toBe(0);
        checkedFloor = true;
      }
      continue;
    }
    await tapAll(page, WHOLE);
    await page.clock.runFor(50);
    const before = await score();
    if (before < 3) continue;
    const tint = await tapOne(coloured);
    if (!tint) continue;
    await page.clock.runFor(20);
    expect(await score()).toBe(before - worth[tint]);
    await expect(page.locator(".game-points.is-minus").last()).toHaveText(`\u2212${worth[tint]}`);
    taken.add(tint);
  }
  expect(checkedFloor).toBe(true);
  expect(taken.size).toBeGreaterThan(0);
  await expect(page.locator(".game-death")).toHaveCount(0);
  await expect(page.locator(".game-box--round")).toBeVisible();
});

test("the game is fast and hard: every level falls faster and thicker than the one before, from a quick start", async ({ page }) => {
  await start(page, "nour");
  const levels = await withModule(page, "game-config.js", (config) => config.LEVELS);
  expect(levels[0].spawnEverySeconds).toBeLessThanOrEqual(0.45);
  // Slowed a fifth at the owner's request (the redesign plan), still a quick start
  expect(levels[0].fallMinPx).toBeGreaterThanOrEqual(160);
  expect(levels[0].brokenChance).toBeGreaterThanOrEqual(0.25);
  levels.slice(1).forEach((level, index) => {
    const before = levels[index];
    expect(level.spawnEverySeconds).toBeLessThan(before.spawnEverySeconds);
    expect(level.fallMinPx).toBeGreaterThan(before.fallMinPx);
    expect(level.fallMaxPx).toBeGreaterThan(before.fallMaxPx);
    expect(level.brokenChance).toBeGreaterThan(before.brokenChance);
  });
});

test("broken hearts always come, whatever the luck: the third one, then never more than four whole ones in a row, in every colour", async ({ page }) => {
  await page.clock.install();
  // A luck that would never send a broken heart
  await start(page, "nour", { beforeLoad: () => (Math.random = () => 0.99) });
  await goTo(page, "home");
  await openHeartGame(page);
  await page.locator(".game-start").click();
  await page.evaluate(() => {
    window.__spawned = [];
    new MutationObserver((changes) => {
      changes.forEach((change) =>
        change.addedNodes.forEach((node) => node.matches?.("button.game-heart") && window.__spawned.push(node.className)),
      );
    }).observe(document.querySelector(".game-field"), { childList: true });
  });
  for (let step = 0; step < 200; step += 1) {
    await page.clock.runFor(200);
    await tapAll(page, WHOLE);
    if ((await page.evaluate(() => window.__spawned.length)) >= 22) break;
  }
  const spawned = await page.evaluate(() => window.__spawned);
  const broken = spawned.map((name) => name.includes("game-heart--broken"));
  expect(broken.indexOf(true)).toBe(2);
  expect(broken.map((is) => (is ? "x" : "o")).join("")).not.toContain("ooooo");
  const tints = new Set(spawned.filter((name) => name.includes("broken")).map((name) => name.match(/is-tint-(\w+)/)[1]));
  expect([...tints].sort()).toEqual(["gold", "grey", "rose", "violet"]);
});
