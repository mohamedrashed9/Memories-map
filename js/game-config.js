// js/game-config.js
// The heart game's numbers and kinds: the round's length, the house size, the levels (one for each row of the house) and the
// heart colours with their points. Plain data, nothing starts from here. Used by heart-game.js and game-house-view.js.

export const ROUND_SECONDS = 60;
// How the round's length is said in the rules
export const ROUND_WORDS = ROUND_SECONDS === 60 ? "دقيقة" : `${ROUND_SECONDS} ثانية`;
export const HEART_SIZE_PX = 44;
// Matches the .game-box--round.is-won animation in game.css (a lost round has no way out: the start screen replaces it)
export const ROUND_EXIT_MS = { won: 550 };
// Matches .game-screen.is-leaving in game.css: the game slips down and fades as it closes
export const GAME_EXIT_MS = 320;
// How long the skull stays over the field after a broken heart was eaten
export const DEATH_MS = 900;
export const BRICKS_PER_ROW = 5;
export const HOUSE_BRICKS = 25;
export const SVG_HEART = '<svg viewBox="0 0 32 32" aria-hidden="true"><use href="#heart-shape" /></svg>';
export const SVG_BROKEN_HEART =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><use href="#heart-shape" /><path class="game-heart-crack" d="M16 5.5 12 13l7 4-5 5 2.5 7.5" /></svg>';

// One level for each row of the house: the next row is always a little harder than the one before it
export const LEVELS = [
  // What a broken heart does is the same on every level; higher levels just send more of them
  { name: "إحماء", spawnEverySeconds: 0.45, fallMinPx: 168, fallMaxPx: 264, brokenChance: 0.25 },
  { name: "أسرع", spawnEverySeconds: 0.38, fallMinPx: 200, fallMaxPx: 308, brokenChance: 0.28 },
  { name: "مطر قلوب", spawnEverySeconds: 0.32, fallMinPx: 232, fallMaxPx: 352, brokenChance: 0.31 },
  { name: "عاصفة", spawnEverySeconds: 0.27, fallMinPx: 264, fallMaxPx: 392, brokenChance: 0.34 },
  { name: "مستحيل", spawnEverySeconds: 0.23, fallMinPx: 296, fallMaxPx: 432, brokenChance: 0.37 },
];

// Luck alone could leave a long stretch with no broken heart, so they are also sent: one after this many whole ones at
// the latest, and the first one no later than the third heart of a round
export const MAX_WHOLE_IN_ROW = 4;
export const FIRST_BROKEN_AT = 3;

// The colours of the hearts that are worth points, and how often each one comes (the rest of the time a broken one does)
export const HEART_KINDS = [
  { id: "rose", label: "أحمر", points: 1, weight: 0.62 },
  { id: "violet", label: "بنفسجي", points: 2, weight: 0.24 },
  { id: "gold", label: "دهبي", points: 3, weight: 0.14 },
];
// A broken heart in a colour takes away what the whole one gives; the grey one is death: the round is over, as when a
// whole heart falls
export const BROKEN_HEARTS = [
  ...HEART_KINDS.map((kind) => ({ id: "broken", tint: kind.id, points: -kind.points })),
  { id: "broken", tint: "grey", points: 0 },
];
export const isBroken = (kind) => kind.id === "broken";
export const isDeadly = (kind) => kind.tint === "grey";

/** The level she is on: one more than the rows she has finished, up to the last level. */
export const levelFor = (bricks) => Math.min(Math.floor(bricks / BRICKS_PER_ROW), LEVELS.length - 1);
