// js/envelope.js
// The cover: shows it once its fonts are ready; intro.js decides when the story opens, through enterStory.

import { playSound } from "./sounds.js?v=c0efbc8f";

const FONTS_FALLBACK_MS = 2500;

const introScreen = document.getElementById("intro-screen");
const mainContent = document.getElementById("main-content");

/** Shows the cover only after all fonts are loaded, so the names never swap fonts on screen. */
function showIntro() {
  document.body.classList.add("fonts-ready");
}

Promise.all([
  document.fonts.load('italic 600 1rem "Playfair Display"'),
  document.fonts.load('400 1rem "Cairo"'),
  document.fonts.load('600 1rem "Cairo"'),
  document.fonts.load('700 1rem "Cairo"'),
]).then(showIntro, showIntro);

setTimeout(showIntro, FONTS_FALLBACK_MS);

let entering = false;

/**
 * Leaves the cover and shows the story, then tells the sections that react to her arrival to start. The app is built and
 * measured under the still opaque cover first (two frames), so the cross-fade has nothing left to do but fade: without
 * that the map was laid out and moved into place in the middle of it, which stuttered.
 */
export function enterStory({ quiet = false } = {}) {
  if (entering) return;
  entering = true;
  if (!quiet) playSound("enter");
  mainContent.classList.remove("hidden");
  // Lets the sections that react to her arrival (confetti, the tab bar) get ready
  document.dispatchEvent(new Event("story:open"));
  if (quiet) {
    // The page they left is shown as it was: its own way in is skipped
    mainContent.getAnimations({ subtree: true }).forEach((animation) => animation.animationName?.startsWith("pageIn") && animation.finish());
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      introScreen.classList.add("fade-out");
      // Back after a short while, or a switch of account: the app is simply there, with no entrance of any kind
      if (quiet) {
        document.body.classList.add("story-open");
        return;
      }
      document.body.classList.add("story-open", "story-entering");
      // The entrance plays once; the class goes so the pages animate on their own afterwards
      setTimeout(() => document.body.classList.remove("story-entering"), 1000);
    }),
  );
}
