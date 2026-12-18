// js/resume.js
// The phone often closes the app while it is in the background, so coming back loads it from the start. Coming back
// soon should feel like it never closed: tabs.js keeps the page they were on, and intro.js skips the cover.

const RESUME_KEY = "resume-page";
const RESUME_WITHIN_MS = 30 * 60 * 1000;

function read() {
  try {
    const { page, at } = JSON.parse(localStorage.getItem(RESUME_KEY));
    return Date.now() - at < RESUME_WITHIN_MS ? page : null;
  } catch {
    return null;
  }
}

/** The page to open again, or null after a longer time away (read once, before this run keeps its own). */
export const resumePage = read();

export function keepPage(page) {
  try {
    localStorage.setItem(RESUME_KEY, JSON.stringify({ page, at: Date.now() }));
  } catch {
    // Nothing kept: the app opens on its cover as usual
  }
}
