// js/scratch.js
// A gold scratch card hiding one love coupon a day. Scratched away with a finger (or the mouse);
// tiny flakes of gold fly off while scratching, and once most of the gold is gone the rest fades away. The day's coupon and whether it was found are remembered.

import { BETTER_LUCK_COUPON, BETTER_LUCK_CHANCE } from "./content.js?v=c0efbc8f";
import { dayKey } from "./date-utils.js?v=c0efbc8f";
import { readToday, writeSaved, nextUnseen, cssVariable, randomBetween, tapFeedback } from "./ui.js?v=c0efbc8f";
import { buildTicket } from "./coupons.js?v=c0efbc8f";
import { addToWallet, loveCoupons, partnerCoupons } from "./wallet-store.js?v=c0efbc8f";
import { isAdam, say } from "./cloud-sync.js?v=c0efbc8f";
import { partnerToday, partnerLastUsed, mineToday, sharePick } from "./coupon-share.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";
import { launchConfetti } from "./confetti.js?v=c0efbc8f";

export const SCRATCH_STORAGE_KEY = "scratch-of-the-day";
const SCRATCH_BRUSH_PX = 22;
// Share of the gift's words and button that must be clear for the rest of the gold to fall away
const SCRATCH_DONE_RATIO = 0.88;
// While scratching, the card is checked once per this many pointer moves
const SCRATCH_CHECK_EVERY_MOVES = 8;
// Coverage is sampled on a coarse grid; checking every pixel on each move would be wasteful
const SCRATCH_SAMPLE_STEP = 8;
// The gold card's label is as large as fits in this share of the card's width, between these sizes
const SCRATCH_LABEL_MAX_PX = 16;
const SCRATCH_LABEL_MIN_PX = 11;
const SCRATCH_LABEL_WIDTH_RATIO = 0.8;
// While scratching, tiny flakes of gold fly off the brush: this many per pointer move, each in the air for a random time in this range
const FLAKES_PER_MOVE = 2;
const FLAKE_MIN_PX = 3;
const FLAKE_MAX_PX = 6;
const FLAKE_LIFE_MIN_MS = 450;
const FLAKE_LIFE_MAX_MS = 800;
// Most flakes in the air at once, so a long scratch never piles up elements
const FLAKES_MAX = 40;
const FLAKE_COLORS = ["var(--gold)", "var(--gold-light)", "var(--gold-dark)"];
// When the gift is revealed, its parts rise in softly one after another while the leftover gold fades
const PRIZE_IN_MS = 450;
const PRIZE_IN_DELAY_MS = 100;
const PRIZE_IN_STAGGER_MS = 70;

const scratchCard = document.getElementById("scratch-card");
const scratchCanvas = document.getElementById("scratch-canvas");
const scratchPrize = document.getElementById("scratch-prize");
const scratchNote = document.getElementById("scratch-note");
// The hint about the hidden secret waits until she has scratched a gift (secret.js hides it for good once it is found)
const teaser = document.querySelector(".wallet-teaser");
const scratchContext = scratchCanvas.getContext("2d", { willReadFrequently: true });

// The line under the page's title about the other one's gift of the day
const partnerLine = document.getElementById("partner-coupon");

/** Every ticket the card can hide on this account: its gifts and the joke. */
const scratchTickets = () => [...loveCoupons(), BETTER_LUCK_COUPON];
const ticketOf = (couponId) => scratchTickets().find((ticket) => ticket.id === couponId);

/** The other one's real gift today, which this account must not get too (the joke may come up for both). */
function partnerGiftId() {
  const partner = partnerToday();
  return partner && partner.id !== BETTER_LUCK_COUPON.id ? partner.id : null;
}

/** A new real gift: never seen in this round, and never the other one's gift of today. */
const freshGiftId = () => nextUnseen(loveCoupons().map((coupon) => coupon.id), "scratch-order", [partnerGiftId()].filter(Boolean));

/** Picks today's ticket (saved for the day): a "better luck" joke some of the time, otherwise a gift that never repeats until all were seen. */
function todaysScratch() {
  const today = dayKey();
  const saved = readToday(SCRATCH_STORAGE_KEY);
  if (saved && ticketOf(saved.couponId)) return saved;
  // Picked already today on another phone of this account (or before the app was reinstalled): the same card
  const mine = mineToday();
  const couponId = mine && ticketOf(mine.id) ? mine.id : Math.random() < BETTER_LUCK_CHANCE ? BETTER_LUCK_COUPON.id : freshGiftId();
  const fresh = { day: today, couponId, scratched: Boolean(mine?.scratched && mine.id === couponId) };
  writeSaved(SCRATCH_STORAGE_KEY, fresh);
  sharePick(fresh);
  return fresh;
}

let scratchState = todaysScratch();
scratchPrize.append(buildTicket(ticketOf(scratchState.couponId), scratchState.day));

/** Fills the canvas with the gold coating and its label, sized to the card as it is now. */
function paintGold() {
  const { width, height } = scratchCanvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  scratchCanvas.width = width * scale;
  scratchCanvas.height = height * scale;
  scratchContext.setTransform(scale, 0, 0, scale, 0, 0);

  const gradient = scratchContext.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, cssVariable("--gold-light"));
  gradient.addColorStop(0.5, cssVariable("--gold-shine"));
  gradient.addColorStop(1, cssVariable("--gold"));
  scratchContext.globalCompositeOperation = "source-over";
  scratchContext.fillStyle = gradient;
  scratchContext.fillRect(0, 0, width, height);

  scratchContext.fillStyle = cssVariable("--gold-dark");
  scratchContext.textAlign = "center";
  scratchContext.textBaseline = "middle";
  scratchContext.direction = "rtl";
  // Cairo is the page's Arabic font and is already loaded, since the intro waits for every font
  const label = say("خربشي وشوفي هدية النهاردة ✨", "خربش وشوف هدية النهاردة ✨");
  let fontSize = SCRATCH_LABEL_MAX_PX;
  scratchContext.font = `700 ${fontSize}px "Cairo", sans-serif`;
  // Shrinks the label until it fits inside the card with some air around it
  while (fontSize > SCRATCH_LABEL_MIN_PX && scratchContext.measureText(label).width > width * SCRATCH_LABEL_WIDTH_RATIO) {
    fontSize -= 1;
    scratchContext.font = `700 ${fontSize}px "Cairo", sans-serif`;
  }
  scratchContext.fillText(label, width / 2, height / 2);
}

/** The rectangle the gift's icon, words and button take, in canvas pixels: seeing it is what counts as seeing the gift. */
function prizeContentArea() {
  const canvasBounds = scratchCanvas.getBoundingClientRect();
  const scale = scratchCanvas.width / canvasBounds.width;
  const parts = [...scratchPrize.querySelectorAll(".coupon-icon, .coupon-info, .coupon-use")];
  const rects = parts.map((part) => part.getBoundingClientRect());
  const left = Math.min(...rects.map((rect) => rect.left));
  const top = Math.min(...rects.map((rect) => rect.top));
  const right = Math.max(...rects.map((rect) => rect.right));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  return {
    x: Math.max(0, (left - canvasBounds.left) * scale),
    y: Math.max(0, (top - canvasBounds.top) * scale),
    width: (right - left) * scale,
    height: (bottom - top) * scale,
  };
}

/** The share of the gift's content area that has been scratched clear. */
function scratchedRatio() {
  const { data, width: imageWidth } = scratchContext.getImageData(0, 0, scratchCanvas.width, scratchCanvas.height);
  const area = prizeContentArea();
  let cleared = 0;
  let total = 0;
  for (let y = Math.floor(area.y); y < area.y + area.height; y += SCRATCH_SAMPLE_STEP) {
    for (let x = Math.floor(area.x); x < area.x + area.width; x += SCRATCH_SAMPLE_STEP) {
      total++;
      if (data[(y * imageWidth + x) * 4 + 3] === 0) cleared++;
    }
  }
  return total === 0 ? 0 : cleared / total;
}

let liveFlakes = 0;

/** Flings a few tiny flakes of gold up and then down from the point being scratched. */
function flingFlakes(event) {
  const bounds = scratchCard.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  for (let i = 0; i < FLAKES_PER_MOVE && liveFlakes < FLAKES_MAX; i++) {
    const size = randomBetween(FLAKE_MIN_PX, FLAKE_MAX_PX);
    const flake = document.createElement("span");
    flake.className = "scratch-flake";
    Object.assign(flake.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${size}px`,
      height: `${size * randomBetween(0.6, 1.4)}px`,
      background: FLAKE_COLORS[Math.floor(Math.random() * FLAKE_COLORS.length)],
    });
    scratchCard.append(flake);
    liveFlakes++;
    const sideways = randomBetween(-34, 34);
    const fly = flake.animate(
      [
        { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${sideways * 0.5}px, ${-randomBetween(8, 18)}px) rotate(${randomBetween(-90, 90)}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${sideways}px, ${randomBetween(26, 70)}px) rotate(${randomBetween(-200, 200)}deg)`, opacity: 0 },
      ],
      { duration: randomBetween(FLAKE_LIFE_MIN_MS, FLAKE_LIFE_MAX_MS), easing: "cubic-bezier(0.3, 0.6, 0.7, 1)", fill: "both" },
    );
    const land = () => {
      flake.remove();
      liveFlakes--;
    };
    fly.finished.then(land, land);
  }
}

/** Brings the gift in softly when the gold goes: the icon grows in, then the words and the button rise one after another. */
function animatePrizeIn() {
  const parts = scratchPrize.querySelectorAll(".coupon-icon, .coupon-info, .coupon-use");
  parts.forEach((part, index) => {
    part.animate(
      [
        { opacity: 0, transform: index === 0 ? "scale(0.7)" : "translateY(10px) scale(0.97)" },
        { opacity: 1, transform: "none" },
      ],
      {
        duration: PRIZE_IN_MS,
        delay: PRIZE_IN_DELAY_MS + index * PRIZE_IN_STAGGER_MS,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "backwards",
      },
    );
  });
}

/** Clears the gold and shows the gift; `celebrate` is true only for a gift scratched just now. */
function revealPrize({ celebrate }) {
  // Only a gift scratched just now sees the gold fade and the gift come in; one already opened simply shows
  if (celebrate) animatePrizeIn();
  scratchCard.classList.add("is-revealed");
  teaser?.classList.add("is-shown");
  scratchPrize.inert = false;
  scratchNote.textContent = say("هدية تانية بكرة مستنياكي 🤎", "هدية تانية بكرة مستنياك 🤎");
  // A real gift is kept in the wallet until she uses it (the joke ticket is not kept)
  addToWallet(scratchState.couponId, scratchState.day);
  if (!celebrate) return;
  markScratched();
  tapFeedback([15, 50, 30]);
  playSound("chime");
  launchConfetti();
}

/** Remembers the gift as opened the moment the first scratch lands, so a refresh can never hand out a fresh card. */
function markScratched() {
  if (scratchState.scratched) return;
  scratchState.scratched = true;
  writeSaved(SCRATCH_STORAGE_KEY, scratchState);
  sharePick(scratchState);
}

/** Wipes a round spot of gold under the finger and flings flakes from it. */
function scratchAt(event) {
  markScratched();
  const bounds = scratchCanvas.getBoundingClientRect();
  scratchContext.globalCompositeOperation = "destination-out";
  scratchContext.beginPath();
  scratchContext.arc(event.clientX - bounds.left, event.clientY - bounds.top, SCRATCH_BRUSH_PX, 0, Math.PI * 2);
  scratchContext.fill();
  flingFlakes(event);
}

let scratchingWired = false;

/** Wires the card to the finger (or mouse) and the keyboard, once. */
function enableScratching() {
  if (scratchingWired) return;
  scratchingWired = true;
  let scratching = false;
  let moves = 0;

  scratchCanvas.addEventListener("pointerdown", (event) => {
    scratching = true;
    scratchCanvas.setPointerCapture(event.pointerId);
    scratchAt(event);
  });

  /** Lets the rest of the gold fall away once the gift's words are clear, and ends the scratching. */
  const revealIfCleared = () => {
    if (scratchedRatio() < SCRATCH_DONE_RATIO) return;
    scratching = false;
    revealPrize({ celebrate: true });
  };

  scratchCanvas.addEventListener("pointermove", (event) => {
    if (!scratching) return;
    scratchAt(event);
    moves += 1;
    if (moves % 6 === 0) {
      tapFeedback(4);
      playSound("scratch");
    }
    if (moves % SCRATCH_CHECK_EVERY_MOVES === 0) revealIfCleared();
  });

  const stop = () => {
    if (!scratching) return;
    revealIfCleared();
    scratching = false;
  };

  // Without a pointer, Enter or Space wipes the gold away in one go
  scratchCanvas.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (scratchCard.classList.contains("is-revealed")) return;
    event.preventDefault();
    revealPrize({ celebrate: true });
  });

  scratchCanvas.addEventListener("pointerup", stop);
  scratchCanvas.addEventListener("pointercancel", stop);
}

// ---------- A new gift under fresh gold ----------

// Set when the card needs its gold painted while the page is hidden (it has no size then); painted when the page shows
let goldWaiting = false;

/** Lays fresh gold over the ticket of `scratchState` (a new day's card, or a gift changed so the two of them do not
 * share it), with `note` above the card. */
function coverCard(note = "مفاجأة جديدة كل يوم") {
  scratchPrize.replaceChildren(buildTicket(ticketOf(scratchState.couponId), scratchState.day));
  scratchPrize.inert = true;
  scratchCard.classList.remove("is-revealed");
  scratchNote.textContent = note;
  enableScratching();
  if (scratchCanvas.getBoundingClientRect().width > 0) {
    goldWaiting = false;
    paintGold();
  } else {
    goldWaiting = true;
  }
}

/** Shows the card as `scratchState` has it now: the gift if it was opened, gold over it if not. */
function showCard() {
  if (scratchState.scratched) {
    scratchPrize.replaceChildren(buildTicket(ticketOf(scratchState.couponId), scratchState.day));
    revealPrize({ celebrate: false });
  } else {
    coverCard();
  }
}

document.addEventListener("page:show", (event) => {
  if (event.detail !== "scratch" || !goldWaiting || scratchState.scratched) return;
  goldWaiting = false;
  requestAnimationFrame(paintGold);
});

// ---------- The other one's gift ----------

/** The line under the title: the other one's gift of today once they scratched it, or that they have not yet. */
function renderPartnerLine() {
  const partner = partnerToday();
  const name = say("آدم", "نور");
  let icon = "🎁";
  let text = say("آدم لسه مفتحش هديته النهاردة", "نور لسه مفتحتش هديتها النهاردة");
  if (partner?.scratched && partner.id === BETTER_LUCK_COUPON.id) {
    icon = BETTER_LUCK_COUPON.icon;
    text = `${name} ${say("طلعله", "طلعلها")} حظ أوفر النهاردة`;
  } else if (partner?.scratched) {
    const gift = partnerCoupons().find((coupon) => coupon.id === partner.id);
    if (gift) {
      icon = gift.icon;
      text = `هدية ${name} النهاردة: ${gift.title}`;
      // Once they used it, the line says it was sent
      const used = partnerLastUsed();
      if (used && used.id === partner.id && used.day === dayKey() && !used.cancelled) text += " · اتبعتت";
    }
  }
  partnerLine.querySelector(".partner-coupon-icon").textContent = icon;
  partnerLine.querySelector(".partner-coupon-text").textContent = text;
  partnerLine.classList.toggle("is-open", Boolean(partner?.scratched));
}

/**
 * Keeps today's card in step with Firebase: takes the card already opened on another phone of this account, changes a
 * gift the other one has too (only while it is still under the gold: whoever has not scratched yet changes, and
 * Adam when neither has), and sends this card up when Firebase does not have it yet.
 */
function reconcile() {
  // A new day, or the phone's copy was wiped (another account signed in): the card of today for this account
  if (readToday(SCRATCH_STORAGE_KEY)?.couponId !== scratchState.couponId) {
    scratchState = todaysScratch();
    showCard();
  }
  const mine = mineToday();
  if (mine?.scratched && !scratchState.scratched && mine.id !== scratchState.couponId && ticketOf(mine.id)) {
    scratchState = { day: scratchState.day, couponId: mine.id, scratched: true };
    writeSaved(SCRATCH_STORAGE_KEY, scratchState);
    showCard();
  }
  // Another phone of this account picked a different card that nobody has scratched yet: this phone takes that one.
  // Firebase's card always wins here; if each phone sent its own instead, the two would overwrite each other forever
  if (mine && !mine.scratched && !scratchState.scratched && mine.id !== scratchState.couponId && ticketOf(mine.id)) {
    scratchState = { day: scratchState.day, couponId: mine.id, scratched: false };
    writeSaved(SCRATCH_STORAGE_KEY, scratchState);
    coverCard(scratchNote.textContent);
  }
  const partner = partnerToday();
  const clash = partner && partner.id === scratchState.couponId && partner.id !== BETTER_LUCK_COUPON.id;
  if (clash && !scratchState.scratched && (partner.scratched || isAdam())) {
    scratchState = { day: scratchState.day, couponId: freshGiftId(), scratched: false };
    writeSaved(SCRATCH_STORAGE_KEY, scratchState);
    coverCard(scratchNote.textContent);
  }
  if (!mine || mine.id !== scratchState.couponId || mine.scratched !== scratchState.scratched) sharePick(scratchState);
  renderPartnerLine();
}

document.addEventListener("coupons:shared", reconcile);

/** The words on the page that speak to whoever is signed in. */
function syncWords() {
  scratchCanvas.setAttribute("aria-label", say("خربشي عشان تشوفي المفاجأة، أو اضغطي Enter", "خربش عشان تشوف المفاجأة، أو اضغط Enter"));
  if (teaser) teaser.textContent = say("وعلى فكرة… في سر في الأبلكيشن مستني تكتشفيه", "وعلى فكرة… في سر في الأبلكيشن مستني تكتشفه");
}

// Another account signed in on this phone: its own card, gifts and words
document.addEventListener("cloud:account", () => {
  syncWords();
  scratchState = todaysScratch();
  showCard();
  reconcile();
});

if (scratchState.scratched) {
  revealPrize({ celebrate: false });
} else {
  enableScratching();
  goldWaiting = true;
}
syncWords();
reconcile();
