// js/heart-game.js
// The daily game: hearts fall for a minute and she taps them. Living through the whole minute earns a brick, and the bricks build a
// little house of five rows that is kept on this phone. Each finished row is a level: the hearts come faster and
// thicker. Hearts come in colours worth different points; a broken one in a colour takes those points away, and eating the grey
// broken one kills.

import { markHouseDoneToday, isHouseDoneToday, isGiftUnlockedToday, isSectionOpen } from "./gift-unlock.js?v=c0efbc8f";
import { addToWallet, loadWallet, loveCoupons } from "./wallet-store.js?v=c0efbc8f";
import { pushLayer, releaseLayer, dropLayer } from "./sheet.js?v=c0efbc8f";
import { createElement, createButton, readSaved, writeSaved, readToday, tapFeedback, randomBetween, pickRandom } from "./ui.js?v=c0efbc8f";
import { dayKey, pad2 } from "./date-utils.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { addPoints, pendingWeekNotice } from "./game-score.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";
import { showScores, buildWeekNotice } from "./game-scores-view.js?v=c0efbc8f";
import { buildHouse, buildHouseKey, showRules } from "./game-house-view.js?v=c0efbc8f";
import { CLOSE_ICON } from "./icons.js?v=c0efbc8f";
import {
  ROUND_SECONDS, HEART_SIZE_PX, ROUND_EXIT_MS, GAME_EXIT_MS, BRICKS_PER_ROW, HOUSE_BRICKS, SVG_HEART, SVG_BROKEN_HEART, BROKEN_HEARTS,
  LEVELS, HEART_KINDS, isBroken, isDeadly, levelFor, DEATH_MS, MAX_WHOLE_IN_ROW, FIRST_BROKEN_AT,
} from "./game-config.js?v=c0efbc8f";

const BRICKS_KEY = "game-bricks";
const LAST_RESULT_KEY = "game-last-result";

const gameScreen = document.getElementById("game-screen");
const gameButton = document.getElementById("game-button");
const gameButtonCount = document.getElementById("game-button-count");

/** The bricks she has earned so far. */
const loadBricks = () => Math.min(readSaved(BRICKS_KEY, 0), HOUSE_BRICKS);

/** Saves the bricks and shows the new count on the home button. */
function saveBricks(count) {
  writeSaved(BRICKS_KEY, count);
  updateBadge();
}


/** Shows how many bricks are built on the game button of the home page. */
function updateBadge() {
  const bricks = loadBricks();
  if (gameButtonCount) gameButtonCount.textContent = `${bricks}/${HOUSE_BRICKS}`;
  gameButton?.setAttribute("aria-label", `لعبة الطوب، ${bricks} من ${HOUSE_BRICKS} طوبة`);
  // A note about the finished week is waiting inside the game
  gameButton?.classList.toggle("has-notice", Boolean(pendingWeekNotice()));
}
document.addEventListener("game:notice", () => {
  updateBadge();
  // The start screen shows the note when it is already open
  if (gameScreen.querySelector(".game-box--start") && !gameScreen.querySelector(".game-week-notice") && pendingWeekNotice()) showStart();
});

/** The house is finished: it counts for today, and while the gift tab is open it puts a random coupon straight into
 * the wallet (one not already there from today, so a second house the same day brings a new one). */
function completeHouse() {
  markHouseDoneToday();
  if (!isGiftUnlockedToday()) return;
  const today = dayKey();
  const taken = new Set(loadWallet().filter((entry) => entry.day === today).map((entry) => entry.id));
  const fresh = loveCoupons().filter((coupon) => !taken.has(coupon.id));
  const coupon = pickRandom(fresh.length > 0 ? fresh : loveCoupons());
  addToWallet(coupon.id, today);
}

/** The top of the start screen: the score of the week where the game button sits on the home page, and the rules where the theme button sits. */
function buildStartBar() {
  const bar = createElement("div", "game-bar");
  const rules = createButton("game-round-button game-rules");
  rules.setAttribute("aria-label", "طريقة اللعب");
  rules.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" /></svg>';
  rules.addEventListener("click", showRules);
  // The score of the week and the weeks before it
  const scores = createButton("game-round-button game-scores");
  scores.setAttribute("aria-label", "سكور الأسبوع");
  scores.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" /></svg>';
  scores.addEventListener("click", showScores);
  bar.append(scores, rules);
  return bar;
}

/** The line under the title: while the gift tab is closed the house is for fun; while it is open it earns an extra scratch card. */
function goalText(done) {
  if (isGiftUnlockedToday()) {
    return done
      ? say("البيت اكتمل! خدتي كوبون زيادة 🎁", "البيت اكتمل! خدت كوبون زيادة 🎁")
      : say("ابني البيت كله وخدي كوبون زيادة 🎁", "ابني البيت كله وخد كوبون زيادة 🎁");
  }
  return done ? "البيت اكتمل! 🏠 بكرة نبني بيت جديد سوا" : "ابني البيت كله، طوبة طوبة 🏠";
}

/** The start screen: the title on top, what the game is for over the house in the middle, and the play button at the bottom. */
function showStart(result, arriving = false) {
  let bricks = loadBricks();
  // A house finished on an earlier day starts over, so she can build a new one
  if (bricks >= HOUSE_BRICKS && !isHouseDoneToday()) {
    saveBricks(0);
    bricks = 0;
  }
  const done = bricks >= HOUSE_BRICKS;
  // An empty result still counts as a round played today (the button then says "again"), with no line to show
  if (result !== undefined) writeSaved(LAST_RESULT_KEY, { day: dayKey(), text: result });
  const lastResult = result ?? readToday(LAST_RESULT_KEY)?.text;
  const played = lastResult !== undefined;

  const box = createElement("div", "game-box game-box--start");
  const head = createElement("div", "game-head");
  head.append(
    createElement("span", "page-eyebrow", "Brick game"),
    createElement("h2", "game-title", "Build the House"),
  );
  const card = createElement("div", "game-house-card");
  card.append(buildHouse(bricks), createElement("p", "game-house-count", `${bricks} / ${HOUSE_BRICKS} طوبة`), buildHouseKey());
  // The house sits in the middle of the screen, with the line about what it is for just above it
  const stage = createElement("div", "game-stage");
  stage.append(createElement("p", "game-goal", goalText(done)), card);
  // The same room above the house as below it, and the result of the last round exactly in the middle of the room
  // between the house and the play button
  const spacer = createElement("div", "game-spacer");
  const resultSlot = createElement("div", "game-result-slot");

  const start = createButton("pill-button game-start", played ? "العب تاني" : "ابدأ");
  start.addEventListener("click", startRound);
  const footer = createElement("div", "game-start-foot");
  if (lastResult) {
    // A result saved before the broken heart left the line still shows without it
    resultSlot.append(createElement("p", "game-result", lastResult.replace(/\s*💔\s*/u, " ")));
  }
  footer.append(start);

  box.append(buildStartBar(), head, ...[buildWeekNotice()].filter(Boolean), spacer, stage, resultSlot, footer);
  // After a round it settles in softly (see endRound); opening the game or stopping a round shows it at once
  box.classList.toggle("is-arriving", Boolean(arriving));
  box.classList.toggle("is-after-loss", arriving === "lost");
  gameScreen.replaceChildren(box);
  // The start screen always comes in from its top, never halfway down where the round left the scroll
  gameScreen.scrollTop = 0;
}

/**
 * Ends a round: it plays its way out (a soft rise when she made it, a shake when a heart fell), then the start screen
 * comes in with the result. The saving (`settle`, which also reaches Firebase and returns the result line) waits until
 * the way out has started, so it never holds up the animation's first frames.
 */
function endRound(outcome, settle) {
  // A heart fell: no way out to wait for (the empty screen between the round and the house felt slow and heavy). The
  // start screen takes the round's place at once and fades in softly over it
  if (outcome === "lost") {
    showStart(settle(), "lost");
    return;
  }
  const startedAt = performance.now();
  gameScreen.querySelector(".game-box--round")?.classList.add("is-leaving", `is-${outcome}`);
  requestAnimationFrame(() =>
    setTimeout(() => {
      const result = settle();
      setTimeout(() => showStart(result, true), Math.max(0, ROUND_EXIT_MS[outcome] - (performance.now() - startedAt)));
    }),
  );
}

/** "0:09" for nine seconds, "1:00" for a minute. */
const clockText = (seconds) => {
  const whole = Math.ceil(seconds);
  return `${Math.floor(whole / 60)}:${pad2(whole % 60)}`;
};

/** One heart of the key with what it does next to it, as small as a line of text. */
function legendItem(className, icon, label, effect) {
  const item = createElement("div", `game-legend-kind ${className}`);
  item.innerHTML = icon;
  item.setAttribute("aria-label", label);
  // Left to right, so each sign stays in front of its number
  const words = createElement("b", "", effect);
  words.dir = "ltr";
  // Before the icon in the page, so the words are on its right
  item.prepend(words);
  return item;
}

/** The key under the timer: each colour once, with what it gives and what its broken one takes, then the deadly one. */
function buildLegend() {
  const strip = createElement("div", "game-legend");
  strip.append(
    ...HEART_KINDS.map((kind) => legendItem(`game-heart--${kind.id}`, SVG_HEART, kind.label, `+${kind.points}/\u2212${kind.points}`)),
    ...BROKEN_HEARTS.filter(isDeadly).map((kind) =>
      legendItem(`game-heart--broken is-tint-${kind.tint}`, SVG_BROKEN_HEART, "مكسور رمادي: موت", "💀"),
    ),
  );
  return strip;
}

/** "+2" for what is gained, "−2" for what is lost. */
const signed = (points) => (points > 0 ? `+${points}` : `\u2212${-points}`);

/** Picks the next heart: null for a broken one (now and then, more often on higher levels, and always after too many
 * whole ones), otherwise a colour by its weight. */
function pickHeartKind(level, wholeInRow) {
  if (wholeInRow >= MAX_WHOLE_IN_ROW || Math.random() < LEVELS[level].brokenChance) return null;
  let roll = Math.random();
  for (const kind of HEART_KINDS) {
    roll -= kind.weight;
    if (roll <= 0) return kind;
  }
  return HEART_KINDS[0];
}

/** Runs one round: hearts fall for the whole minute, each tap scores, and living through it (no whole heart on the ground) earns a brick. */
function startRound() {
  const level = levelFor(loadBricks());
  const settings = LEVELS[level];
  const box = createElement("div", "game-box game-box--round");

  const hud = createElement("div", "game-hud");
  const top = createElement("div", "game-hud-top");
  const stop = createButton("game-round-button");
  stop.setAttribute("aria-label", "إيقاف ورجوع");
  stop.innerHTML = CLOSE_ICON;
  stop.addEventListener("click", () => {
    // Too late to stop once she has eaten a broken heart
    if (over) return;
    over = true;
    hearts.length = 0;
    showStart(undefined, true);
  });
  const levelBox = createElement("div", "game-hud-level");
  const levelNumber = createElement("b", "", String(level + 1));
  levelNumber.append(createElement("small", "", ` / ${LEVELS.length}`));
  levelBox.append(createElement("span", "", "Level"), levelNumber);
  const scoreBox = createElement("div", "game-hud-score");
  // A round button's size, like the theme button, with only the points in it
  const scoreValue = createElement("b", "", "0");
  scoreBox.setAttribute("aria-label", "النقط: 0");
  scoreBox.append(scoreValue);
  top.append(stop, levelBox, scoreBox);
  const timer = createElement("div", "game-hud-timer");
  const clock = createElement("span", "", clockText(ROUND_SECONDS));
  const track = createElement("div", "game-hud-track");
  const fill = createElement("i");
  track.append(fill);
  timer.append(clock, track);
  hud.append(top, timer, buildLegend());

  const field = createElement("div", "game-field");
  box.append(hud, field);
  gameScreen.replaceChildren(box);

  let score = 0;
  let sinceSpawn = 0;
  let last = performance.now();
  const startedAt = last;
  const hearts = [];
  // The round was stopped, or she died: nothing moves and nothing can be caught any more
  let over = false;
  let wholeInRow = MAX_WHOLE_IN_ROW - FIRST_BROKEN_AT + 1;
  // The broken ones come in turn, so all of them are seen
  let brokenTurn = Math.floor(Math.random() * BROKEN_HEARTS.length);

  /** Shows "+3" or "−3" rising from where she tapped. */
  function floatPoints(heart, points) {
    const label = createElement("span", points < 0 ? "game-points is-minus" : "game-points", signed(points));
    label.dir = "ltr";
    label.style.left = heart.button.style.left;
    label.style.top = `${heart.y}px`;
    field.append(label);
    setTimeout(() => label.remove(), 700);
  }

  /** Adds one heart at the top of the field. */
  function spawn() {
    let kind = pickHeartKind(level, wholeInRow);
    if (!kind) {
      kind = BROKEN_HEARTS[brokenTurn % BROKEN_HEARTS.length];
      brokenTurn += 1;
    }
    wholeInRow = isBroken(kind) ? 0 : wholeInRow + 1;
    const button = createButton(`game-heart game-heart--${kind.id}`);
    button.innerHTML = isBroken(kind) ? SVG_BROKEN_HEART : SVG_HEART;
    button.setAttribute("aria-label", isBroken(kind) ? "قلب مكسور" : "قلب");
    if (isBroken(kind)) button.classList.add(`is-tint-${kind.tint}`);
    button.style.left = `${randomBetween(0, Math.max(field.clientWidth - HEART_SIZE_PX, 0))}px`;
    const heart = { button, kind, y: -HEART_SIZE_PX, speed: randomBetween(settings.fallMinPx, settings.fallMaxPx) };
    button.addEventListener("pointerdown", () => {
      if (over || button.classList.contains("is-caught")) return;
      if (isDeadly(kind)) return die(heart);
      // A broken one in a colour takes its points back, never under zero
      score = Math.max(0, score + kind.points);
      tapFeedback(kind.points < 0 ? [30, 30, 30] : 10);
      floatPoints(heart, kind.points);
      button.classList.add("is-caught");
      setTimeout(() => button.remove(), 250);
      hearts.splice(hearts.indexOf(heart), 1);
    });
    field.append(button);
    hearts.push(heart);
  }

  /** She ate the grey broken heart: everything stops under a skull for a moment, then the round is lost. */
  function die(heart) {
    over = true;
    tapFeedback([60, 40, 120]);
    heart.button.classList.add("is-caught");
    const skull = createElement("div", "game-death", "💀");
    field.append(skull);
    setTimeout(() => {
      // Closed or left while the skull was up: nothing to show any more
      // The skull has said it: the start screen comes with no line over the button
      if (field.isConnected) failRound(score, "");
    }, DEATH_MS);
  }

  /** One frame: moves the hearts, drops the ones that fell out, and ends the round once time is up and the field is clear. */
  function frame(now) {
    if (over || !field.isConnected) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const left = Math.max(ROUND_SECONDS - (now - startedAt) / 1000, 0);
    clock.textContent = clockText(left);
    // The minute fills from the right towards the left as it runs out
    fill.style.transform = `scaleX(${1 - left / ROUND_SECONDS})`;
    scoreValue.textContent = String(score);
    scoreBox.setAttribute("aria-label", `النقط: ${score}`);
    // Time up: no new hearts, and the round ends only once the field is empty: every heart still falling is caught or
    // reaches the ground as it would during the round (a broken one falls away, a whole one on the ground loses the
    // round), so nothing ever stops or vanishes in mid-air
    if (left <= 0 && hearts.length === 0) {
      finish(score);
      return;
    }
    sinceSpawn += dt;
    if (left > 0 && sinceSpawn >= settings.spawnEverySeconds) {
      sinceSpawn = 0;
      spawn();
    }
    for (let index = hearts.length - 1; index >= 0; index -= 1) {
      const heart = hearts[index];
      heart.y += heart.speed * dt;
      heart.button.style.top = `${heart.y}px`;
      if (heart.y > field.clientHeight) {
        // A broken heart is meant to fall; any other heart that reaches the ground ends the round and brings the row down
        if (isBroken(heart.kind)) {
          heart.button.remove();
          hearts.splice(index, 1);
          continue;
        }
        failRound(score, say("وقعت قلب ورجعتي لأول طوبة في الصف ده", "وقعت قلب ورجعت لأول طوبة في الصف ده"));
        return;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/** A heart hit the ground, or she ate the grey broken one: the row she was building starts over from its first brick (finished
 * rows stay), then the start screen shows `line`. */
function failRound(score, line) {
  endRound("lost", () => {
    // The points scored before that still count for the week
    addPoints(score);
    const bricks = loadBricks();
    if (bricks < HOUSE_BRICKS) saveBricks(Math.floor(bricks / BRICKS_PER_ROW) * BRICKS_PER_ROW);
    return line;
  });
}

/** Ends a round she lived through to the end: it adds a brick (there is no score to reach; the points only count for the
 * week), and the brick that finishes the house completes it for the day. Then shows the start screen with the result. */
function finish(score) {
  endRound("won", () => {
    const bricks = loadBricks();
    addPoints(score);
    if (bricks < HOUSE_BRICKS) {
      saveBricks(bricks + 1);
      if (bricks + 1 >= HOUSE_BRICKS) {
        completeHouse();
        // With the gift tab open the finished house turns into a scratch card, and the counter starts over for a new house
        if (isGiftUnlockedToday()) {
          saveBricks(0);
          return say("البيت اكتمل! خدتي كوبون زيادة 🎁", "البيت اكتمل! خدت كوبون زيادة 🎁");
        }
      }
    }
    return `${say("عدّيتي", "عدّيت")} الدقيقة بـ${score} نقطة و${say("خدتي", "خدت")} طوبة`;
  });
}

/** Opens the game full screen on its start screen. */
function openGame() {
  playSound("page");
  gameScreen.hidden = false;
  // The game is one step of its own: Back closes it and lands on home
  pushLayer(closeGameByBack);
  // The theme button sits where the game keeps its score, so it steps aside while the game is open
  document.body.classList.add("game-open");
  showStart();
}

/** Opens or closes the game with its own short fade (the circle reveal is kept for the theme button alone). */
function withReveal(change) {
  change();
}

let leavingTimer = 0;

/** Plays the game's way out (a fade that settles back a little) and hides it once it is done. The theme button fades
 * back in at the same time, so nothing pops. */
function leaveGame() {
  if (gameScreen.hidden || leavingTimer) return;
  document.body.classList.remove("game-open");
  gameScreen.classList.add("is-leaving");
  leavingTimer = setTimeout(() => {
    leavingTimer = 0;
    gameScreen.classList.remove("is-leaving");
    hideGame();
  }, GAME_EXIT_MS);
}

/** Back closes the game with its way out (a view transition started during a history step can crash the browser). */
function closeGameByBack() {
  leaveGame();
}

/** Hides the game and empties it, which also ends a round in progress. */
function hideGame() {
  gameScreen.hidden = true;
  document.body.classList.remove("game-open");
  gameScreen.replaceChildren();
}

/** Closes the game from the app (its tab, or another page shown) and gives back its history step. */
function closeGame({ pageChanged = false } = {}) {
  if (gameScreen.hidden || leavingTimer) return;
  if (pageChanged) dropLayer(closeGameByBack);
  else releaseLayer(closeGameByBack);
  leaveGame();
}

/** Opens the game from its button, unless it is already open. */
function openGameFromButton() {
  // Closed by the admin: tabs.js says so
  if (!isSectionOpen("game") || !gameScreen.hidden || leavingTimer) return;
  tapFeedback();
  withReveal(openGame);
}

/** Closes the game from the home tab, if it is open. */
function closeGameFrom(origin) {
  if (gameScreen.hidden || leavingTimer) return;
  tapFeedback();
  withReveal(() => closeGame(), origin);
}

// Opened from its row on the games page (data-open="game", see tabs.js)
document.addEventListener("open:game", openGameFromButton);
// The home tab closes the game when it covers the home page; moving to another page closes it at once
document.addEventListener("game:close", (event) => closeGameFrom(event.detail));
document.addEventListener("page:show", () => closeGame({ pageChanged: true }));
// Closed while being played: the game goes away
document.addEventListener("gift:unlocked", () => {
  if (!isSectionOpen("game")) closeGame();
});
updateBadge();
// The backup brought bricks back onto this phone
document.addEventListener("cloud:restored", updateBadge);
