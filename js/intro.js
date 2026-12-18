// js/intro.js
// The cover the app opens on: stars from all over the sky come together into a heart, then the names and the line
// rise under it, and the story opens by itself. A tap anywhere, Enter or Space open it at once.
// The stars follow the app's look (dark or light). If anything here fails, the story opens at once, so she can always get in.

import { enterStory } from "./envelope.js?v=c0efbc8f";
import { resumePage } from "./resume.js?v=c0efbc8f";

// The scene is drawn on a 300 x 620 stage, scaled to fit the screen (the names and the line sit on the same stage)
const STAGE_WIDTH = 300;
const STAGE_HEIGHT = 620;
const MAX_SCALE = 1.6;
const HEART_X = 150;
const HEART_Y = 225;
const HEART_SIZE = 6.8;
const HEART_STARS = 380;
const SKY_STARS = 70;
// The stars take 2.2 s to gather (each starts up to 0.9 s late), the heart beats from 3 s, the line is in by 4.4 s
const GATHER_SECONDS = 2.2;
const BEAT_FROM_SECONDS = 3;
const OPEN_AFTER_SECONDS = 5.6;
const MAX_DPR = 2;

// The star colours of each look: on the light one they are deeper, and drawn normally instead of added as light
const LOOKS = {
  dark: { rose: "224,80,106", gold: "232,207,166", shine: "251,240,218", core: "255,250,240", sky: "251,240,218", blend: "lighter", size: 1, glow: 1 },
  light: { rose: "201,59,87", gold: "169,119,44", shine: "138,42,64", core: "255,246,236", sky: "138,106,58", blend: "source-over", size: 1.12, glow: 1.35 },
};

const introScreen = document.getElementById("intro-screen");
const canvas = document.getElementById("intro-sky");

const rand = (from, to) => from + Math.random() * (to - from);
const easeOut = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const currentLook = () => (document.documentElement.dataset.theme === "light" ? LOOKS.light : LOOKS.dark);

/** A point on the heart curve, t in 0..2π. */
function heartPoint(t, size) {
  return [
    HEART_X + 16 * Math.sin(t) ** 3 * size,
    HEART_Y - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * size,
  ];
}

/** A twinkling star: a soft glow, a bright core and four thin rays that grow and turn a little as it twinkles. */
function drawStar(g, look, x, y, r, rgb, a, spin) {
  const glow = g.createRadialGradient(x, y, 0, x, y, r * 3);
  glow.addColorStop(0, `rgba(${rgb},${a * 0.9})`);
  glow.addColorStop(0.3, `rgba(${rgb},${a * 0.35})`);
  glow.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = glow;
  g.beginPath();
  g.arc(x, y, r * 3, 0, 7);
  g.fill();
  const length = r * (3.2 + 2.6 * a);
  const width = r * 0.42;
  g.save();
  g.translate(x, y);
  g.rotate(spin);
  const rays = g.createRadialGradient(0, 0, 0, 0, 0, length);
  rays.addColorStop(0, `rgba(${look.core},${a})`);
  rays.addColorStop(0.35, `rgba(${rgb},${a * 0.7})`);
  rays.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = rays;
  g.beginPath();
  g.moveTo(-length, 0);
  g.lineTo(0, -width);
  g.lineTo(length, 0);
  g.lineTo(0, width);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(0, -length);
  g.lineTo(width, 0);
  g.lineTo(0, length);
  g.lineTo(-width, 0);
  g.closePath();
  g.fill();
  g.restore();
  g.fillStyle = `rgba(${look.core},${Math.min(1, a * 1.2)})`;
  g.beginPath();
  g.arc(x, y, r * 0.45, 0, 7);
  g.fill();
}

// The heart outline measured along its length: the angle at each share of the way round, so stars can be spread evenly
const OUTLINE_STEPS = 720;
const outlineShares = (() => {
  const lengths = [0];
  let [px, py] = heartPoint(0, 1);
  for (let i = 1; i <= OUTLINE_STEPS; i += 1) {
    const [x, y] = heartPoint((i / OUTLINE_STEPS) * Math.PI * 2, 1);
    lengths.push(lengths[i - 1] + Math.hypot(x - px, y - py));
    [px, py] = [x, y];
  }
  return lengths.map((length) => length / lengths[OUTLINE_STEPS]);
})();

/** The angle on the heart curve that lies `share` (0 to 1) of the way round its outline. */
function angleAtShare(share) {
  const step = outlineShares.findIndex((value) => value >= share);
  return (Math.max(step, 0) / OUTLINE_STEPS) * Math.PI * 2;
}

/** Starts the cover: sizes the stage, gathers the stars, and opens the story when it is over. */
function playIntro() {
  const g = canvas.getContext("2d");
  // Where the stage sits on the screen, in screen pixels: scale and offset
  const view = { width: 0, height: 0, scale: 1, x: 0, y: 0 };

  function resize() {
    const { width, height } = introScreen.getBoundingClientRect();
    const scale = Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT, MAX_SCALE);
    Object.assign(view, { width, height, scale, x: (width - STAGE_WIDTH * scale) / 2, y: (height - STAGE_HEIGHT * scale) / 2 });
    introScreen.style.setProperty("--intro-scale", String(scale));
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  resize();
  window.addEventListener("resize", resize);

  // The sky's edges in stage units, so the stars fill the whole screen and not only the stage
  const left = -view.x / view.scale;
  const top = -view.y / view.scale;
  const right = STAGE_WIDTH + view.x / view.scale;
  const bottom = STAGE_HEIGHT + view.y / view.scale;

  // The stars that come together into the heart: rose and gold, a few bigger and brighter ones among them
  // Spread evenly along the outline: the curve's angle bunches points at the dip and the tip and leaves the round
  // sides thin, so each star gets an even share of the outline's length instead, and the two sides mirror each other
  // (each star on one side has a twin spot on the other), so neither side looks lighter
  const stars = Array.from({ length: HEART_STARS }, (_, index) => {
    const t = angleAtShare((Math.floor(index / 2) + Math.random()) / Math.ceil(HEART_STARS / 2) / 2);
    const [toX, toY] = heartPoint(index % 2 ? t : Math.PI * 2 - t, HEART_SIZE * (0.25 + 0.75 * Math.sqrt(Math.random())));
    const big = Math.random() < 0.09;
    return {
      x: rand(left, right),
      y: rand(top, bottom),
      toX,
      toY,
      delay: rand(0, 0.9),
      r: big ? rand(1.7, 2.4) : rand(0.7, 1.4),
      colour: Math.random() < 0.55 ? "rose" : Math.random() < 0.7 ? "gold" : "shine",
      phase: rand(0, 6),
      spin: rand(0, 0.8),
      twinkle: rand(2, 4),
    };
  });
  // And a quiet sky of small stars that stay where they are, with a clear space around the line so its words read
  const nearLine = (x, y) => x > 40 && x < 260 && y > 532 && y < 592;
  const sky = Array.from({ length: SKY_STARS }, (_, index) => {
    let x, y;
    do {
      x = rand(left, right);
      y = rand(top, bottom);
    } while (nearLine(x, y));
    return { index, x, y, r: rand(0.4, 0.9), phase: rand(0, 6), twinkle: rand(1, 2.5) };
  });

  const start = performance.now();
  let opened = false;
  introScreen.classList.add("is-playing");

  function frame(now) {
    const t = (now - start) / 1000;
    const look = currentLook();
    const ratio = canvas.width / view.width || 1;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, view.width, view.height);
    g.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, ratio * view.x, ratio * view.y);
    g.globalCompositeOperation = look.blend;
    for (const s of sky) {
      const shine = 0.5 + 0.5 * Math.sin(t * s.twinkle + s.phase);
      if (look === LOOKS.light) {
        // On the cream, light dots vanish: the sky there is small rose and gold stars that twinkle more strongly
        drawStar(g, look, s.x, s.y, s.r * 1.5, s.index % 3 ? look.gold : look.rose, 0.3 + 0.45 * shine, s.phase);
        continue;
      }
      g.fillStyle = `rgba(${look.sky},${0.15 + 0.25 * shine})`;
      g.beginPath();
      g.arc(s.x, s.y, s.r, 0, 7);
      g.fill();
    }
    const beat = 1 + (t > BEAT_FROM_SECONDS ? 0.05 * Math.max(0, Math.sin((t - BEAT_FROM_SECONDS) * 5)) ** 8 : 0);
    for (const p of stars) {
      const k = easeOut((t - p.delay) / GATHER_SECONDS);
      const x = p.x + (HEART_X + (p.toX - HEART_X) * beat - p.x) * k;
      const y = p.y + (HEART_Y + (p.toY - HEART_Y) * beat - p.y) * k;
      const a = Math.min(1, Math.max(0.12, 0.45 + 0.45 * Math.sin(t * p.twinkle + p.phase)) * look.glow);
      drawStar(g, look, x, y, p.r * look.size, look[p.colour], a, p.spin + Math.sin(t * 0.8 + p.phase) * 0.25);
    }
    g.globalCompositeOperation = "source-over";

    if (t >= OPEN_AFTER_SECONDS && !opened) {
      opened = true;
      enterStory();
    }
    // Once the cover starts to fade it keeps its last picture: drawing hundreds of glowing stars during the cross-fade
    // made it stutter
    if (introScreen.classList.contains("fade-out")) {
      window.removeEventListener("resize", resize);
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/** Resolves once no sign-in screen is over the cover, so she sees the stars gather and not only their end. */
function whenSignedIn() {
  const root = document.documentElement;
  if (!root.dataset.auth) return Promise.resolve();
  return new Promise((resolve) => {
    const watcher = new MutationObserver(() => {
      if (root.dataset.auth) return;
      watcher.disconnect();
      resolve();
    });
    watcher.observe(root, { attributes: true, attributeFilter: ["data-auth"] });
  });
}

if (introScreen && canvas && resumePage) {
  // Back after a short while: no cover, the app opens where they left it
  introScreen.style.display = "none";
  whenSignedIn().then(() => enterStory({ quiet: true }));
} else if (introScreen && canvas) {
  // A tap anywhere on the cover opens the story at once, with the same soft entrance as when it opens by itself
  introScreen.addEventListener("click", () => enterStory());
  // The keyboard too
  document.addEventListener("keydown", (event) => {
    if (introScreen.classList.contains("fade-out") || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    enterStory();
  });
  // The names must be in their own font before they show, and the stars wait for the sign-in screen to go
  const fonts = Promise.all([
    document.fonts.load('1rem "Great Vibes"'),
    document.fonts.load('italic 600 1rem "Playfair Display"'),
    document.fonts.load('400 1rem "Cairo"'),
  ]).catch(() => {});
  Promise.all([fonts, whenSignedIn()]).then(() => {
    try {
      playIntro();
    } catch (error) {
      console.error("The cover could not start; opening the story instead.", error);
      enterStory();
    }
  });
}
