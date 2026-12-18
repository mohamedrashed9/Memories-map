// js/ink.js
// Handwriting ink: Arabic text that appears a word at a time, like ink being written, with the pen sound under it.

import { createElement } from "./ui.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";

/**
 * Splits the text into words that appear one after another and returns when the last one shows.
 * Arabic letters join to their neighbours, and a span around each letter would break the joins,
 * so the text is written a whole word at a time.
 */
export function writeInk(target, text, { startMs, stepMs }) {
  const words = text.split(" ");
  words.forEach((word, index) => {
    if (index > 0) target.append(" ");
    const wordSpan = createElement("span", "ink-word ink-letter", word);
    wordSpan.style.setProperty("--ink-delay", `${startMs + index * stepMs}ms`);
    target.append(wordSpan);
  });
  return startMs + words.length * stepMs;
}

/** Plays the pen sound over exactly the time the letter is being written, so the sound ends with the last letter. */
export function soundInkWriting(startMs, endMs) {
  if (endMs <= startMs) return;
  setTimeout(() => playSound("write", { durationMs: endMs - startMs }), startMs);
}
