// js/ambient.js
// The soft hearts that drift up the screen behind everything, once the story is open; and putting the floating things
// away while the app is out of sight.

import { createElement } from "./ui.js?v=c0efbc8f";

const PARTICLE_COUNT = 16;
const PARTICLE_SYMBOLS = ["🤎", "✨", "🤍"];
const ambientLayer = document.getElementById("ambient-bg");

/** Scatters the floating symbols across the layer, each with its own size, speed and starting height. */
function createParticles() {
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const particle = createElement("span", "particle", PARTICLE_SYMBOLS[i % PARTICLE_SYMBOLS.length]);
    particle.style.left = Math.random() * 100 + "vw";
    particle.style.fontSize = Math.random() * 8 + 10 + "px";
    const duration = Math.random() * 8 + 8;
    particle.style.animationDuration = duration + "s";
    // A negative delay starts each one part-way up, so the screen is already full when the story opens
    particle.style.animationDelay = -Math.random() * duration + "s";
    ambientLayer.appendChild(particle);
  }
}

createParticles();

// Out of sight the app is kept as a still picture, and hearts and the bottle stopped mid-air made it look stuck. They
// are put away on leaving and fade back in on the way back (base.css)
document.addEventListener("visibilitychange", () => document.body.classList.toggle("is-away", document.hidden));
