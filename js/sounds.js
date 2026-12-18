// js/sounds.js
// Soft sounds made with the Web Audio API (no audio files): paper, a light paper swish, a drop, a click,
// a page turn, scratching, glitter, a curtain swell and heartbeats. They only play from something she did, never on their own,
// and the sound button on the home page turns them all off.

import { randomBetween } from "./ui.js?v=c0efbc8f";

const SOUND_MASTER_GAIN = 0.6;
// Sounds closer together than this are dropped, so quick repeated taps never pile up into noise
const SOUND_MIN_GAP_MS = 80;
// In the dark theme everything is a little quieter
const DARK_GAIN_FACTOR = 0.7;
const NOISE_SECONDS = 1;

let audioContext = null;
let noiseBuffer = null;
let lastSoundAt = 0;

/** The shared audio context, created on first use (inside a tap) because browsers refuse to start sound on their own. */
function getAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioContext = new AudioContextClass();
  }
  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

// Phones only let sound start from a real touch, and the scratch card plays while the finger moves,
// so the very first touch or key press wakes the audio up before any sound is asked for.
["pointerdown", "keydown"].forEach((type) => window.addEventListener(type, getAudioContext, { once: true, passive: true }));

/** A source of random noise, the raw material of the paper and wax sounds; the buffer is made once and reused. */
function noiseSource(context) {
  if (!noiseBuffer) {
    noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * NOISE_SECONDS), context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = randomBetween(-1, 1);
  }
  const source = context.createBufferSource();
  source.buffer = noiseBuffer;
  return source;
}

/** The overall loudness right now: a little lower in the dark theme. */
function masterGain() {
  return SOUND_MASTER_GAIN * (document.documentElement.dataset.theme === "dark" ? DARK_GAIN_FACTOR : 1);
}

/** Routes a source through a filter and a gain envelope (attack, then fade out) to the speakers, optionally after a delay. */
function playShaped({ context, source, filter, peak, attackSeconds, totalSeconds, delaySeconds = 0 }) {
  const gain = context.createGain();
  const begin = context.currentTime + delaySeconds;
  gain.gain.setValueAtTime(0.0001, begin);
  gain.gain.exponentialRampToValueAtTime(peak * masterGain(), begin + attackSeconds);
  gain.gain.exponentialRampToValueAtTime(0.0001, begin + totalSeconds);
  // Reaches true silence just before the source stops, so no click is heard at the end
  gain.gain.setValueAtTime(0, begin + totalSeconds);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(begin);
  source.stop(begin + totalSeconds);
}

/** Filtered noise whose filter glides from one frequency to another: air, paper, scrapes and clicks. */
function playNoise({ context, type = "bandpass", fromHz, toHz = fromHz, resonance = 1, ...shape }) {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = resonance;
  filter.frequency.setValueAtTime(fromHz, context.currentTime + (shape.delaySeconds ?? 0));
  filter.frequency.exponentialRampToValueAtTime(toHz, context.currentTime + (shape.delaySeconds ?? 0) + shape.totalSeconds);
  playShaped({ context, source: noiseSource(context), filter, ...shape });
}

/** One oscillator tone that glides from one pitch to another, softened by a low-pass filter. */
function playTone({ context, type = "sine", fromHz, toHz, lowpassHz = 5000, ...shape }) {
  const tone = context.createOscillator();
  const softener = context.createBiquadFilter();
  softener.type = "lowpass";
  softener.frequency.value = lowpassHz;
  tone.type = type;
  const begin = context.currentTime + (shape.delaySeconds ?? 0);
  tone.frequency.setValueAtTime(fromHz, begin);
  if (toHz) tone.frequency.exponentialRampToValueAtTime(toHz, begin + shape.totalSeconds * 0.9);
  playShaped({ context, source: tone, filter: softener, ...shape });
}

/** One soft heartbeat thump that falls in pitch. */
function playThump({ context, hz, peak, delaySeconds = 0 }) {
  playTone({ context, fromHz: hz, toHz: 40, lowpassHz: 320, peak, attackSeconds: 0.01, totalSeconds: 0.14, delaySeconds });
}

/** A crinkly rustle: many tiny uneven ticks spread over half a second, like paper being unfolded. */
function playPaper(context) {
  playTicks({ context, count: 16, spanSeconds: 0.5, lowHz: 1500, highHz: 5000, resonance: 1.5, peak: 0.5 });
}

/** A sheet of paper lifted lightly: a short rising breath of air with a faint high shimmer, for a card or print thrown aside. */
function playSwish(context) {
  playNoise({ context, fromHz: 1200, toHz: 3500, resonance: 1.1, peak: 0.34, attackSeconds: 0.07, totalSeconds: 0.22 });
  playNoise({ context, type: "highpass", fromHz: 5000, peak: 0.12, attackSeconds: 0.05, totalSeconds: 0.14, delaySeconds: 0.04 });
}

/** A curtain being drawn: a slow airy swell with a low soft body, as the page appears. */
function playEnter(context) {
  playNoise({ context, fromHz: 500, toHz: 1500, resonance: 0.6, peak: 0.4, attackSeconds: 0.5, totalSeconds: 0.9 });
  playNoise({ context, type: "lowpass", fromHz: 300, peak: 0.3, attackSeconds: 0.4, totalSeconds: 0.9 });
}

/** A soft airy whoosh with a faint low tone under it, for moving between the pages of the app. */
function playPage(context) {
  playNoise({ context, fromHz: 700, toHz: 1900, resonance: 0.9, peak: 0.55, attackSeconds: 0.06, totalSeconds: 0.2 });
  playTone({ context, fromHz: 420, toHz: 620, peak: 0.2, attackSeconds: 0.04, totalSeconds: 0.16 });
}

/** A single drop of water: a quick falling blip, for a photo opening full screen. */
function playDrop(context) {
  playTone({ context, fromHz: 1400, toHz: 500, peak: 0.5, attackSeconds: 0.003, totalSeconds: 0.1 });
}

/** A pen moving over paper: tiny scratches spread over the whole time the letter is being written, so the sound lasts as long as the writing. */
function playWrite(context, { durationMs = 1000 } = {}) {
  const spanSeconds = durationMs / 1000;
  playTicks({ context, count: Math.max(4, Math.round(spanSeconds * 22)), spanSeconds, lowHz: 2500, highHz: 6500, resonance: 2, peak: 0.3, tickSeconds: 0.02 });
}

/** A soft button click: two tiny dry ticks, for confirming a choice. */
function playClick(context) {
  playNoise({ context, fromHz: 3000, resonance: 3, peak: 0.6, attackSeconds: 0.002, totalSeconds: 0.01 });
  playNoise({ context, fromHz: 1800, resonance: 3, peak: 0.4, attackSeconds: 0.002, totalSeconds: 0.01, delaySeconds: 0.04 });
}

/** Plays a handful of tiny noise ticks at random moments, each at a random pitch inside the given range. */
function playTicks({ context, count, spanSeconds, lowHz, highHz, resonance, peak, tickSeconds = 0.025 }) {
  for (let i = 0; i < count; i++) {
    playNoise({
      context,
      fromHz: randomBetween(lowHz, highHz),
      resonance,
      peak: peak * (1 - (i / count) * 0.6),
      attackSeconds: 0.002,
      totalSeconds: tickSeconds,
      delaySeconds: randomBetween(0, spanSeconds),
    });
  }
}

/** A light wooden scrape, like a fingernail dragged over a wooden board; it is short, so it can repeat as the finger moves. */
function playScratch(context) {
  playNoise({ context, fromHz: 900, toHz: 1400, resonance: 3, peak: 0.4, attackSeconds: 0.02, totalSeconds: 0.12 });
  playTone({ context, type: "triangle", fromHz: 300, peak: 0.1, attackSeconds: 0.005, totalSeconds: 0.04 });
}

/** A glittering scatter of tiny high ticks over about a third of a second: a small prize or a special day. */
function playChime(context) {
  playTicks({ context, count: 9, spanSeconds: 0.35, lowHz: 6000, highHz: 10000, resonance: 6, peak: 0.45 });
}

/** A small double heartbeat that stands for "I am here", played when she asks for him. */
function playMessage(context) {
  playThump({ context, hz: 130, peak: 0.7 });
  playThump({ context, hz: 110, peak: 0.5, delaySeconds: 0.13 });
}

/** A deep, slow swell that blooms and fades, kept for the secret message. */
function playReveal(context) {
  playNoise({ context, type: "lowpass", fromHz: 150, toHz: 1400, peak: 0.6, attackSeconds: 0.5, totalSeconds: 0.95 });
  playHeartbeat(context, { step: 6, echo: false });
}

/** A double heartbeat that gets a little higher with every tap of the secret heart (step 0 to 6), with a fainter echo after it. */
function playHeartbeat(context, { step = 0, echo = true } = {}) {
  const base = 80 + step * 8;
  const beats = [
    [0, base, 0.85],
    [0.15, base * 0.85, 0.6],
    [0.38, base, 0.35],
    [0.53, base * 0.85, 0.25],
  ];
  beats.slice(0, echo ? beats.length : 2).forEach(([delaySeconds, hz, peak]) => playThump({ context, hz, peak, delaySeconds }));
}

const SOUND_PLAYERS = {
  paper: playPaper,
  write: playWrite,
  enter: playEnter,
  swish: playSwish,
  page: playPage,
  drop: playDrop,
  click: playClick,
  scratch: playScratch,
  chime: playChime,
  message: playMessage,
  reveal: playReveal,
  heartbeat: playHeartbeat,
};

// The sound button on the home page turns every sound off; the choice stays on this phone
const MUTED_KEY = "sound-muted";
let muted = false;
try {
  muted = localStorage.getItem(MUTED_KEY) === "1";
} catch {
  muted = false;
}
export const isSoundMuted = () => muted;
/** Turns the app's sounds off or on, and remembers it. */
export function setSoundMuted(value) {
  muted = value;
  try {
    localStorage.setItem(MUTED_KEY, value ? "1" : "0");
  } catch {
    // Not remembered: it still holds until the app closes
  }
}

/** Plays one of the named sounds unless another sound just played, or the sounds are off; `options` go to the sound itself. */
export function playSound(name, options) {
  if (muted) return;
  const now = performance.now();
  if (now - lastSoundAt < SOUND_MIN_GAP_MS) return;
  const context = getAudioContext();
  if (!context) return;
  lastSoundAt = now;
  SOUND_PLAYERS[name](context, options);
}

