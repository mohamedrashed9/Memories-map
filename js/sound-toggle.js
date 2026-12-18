// js/sound-toggle.js
// The sound button under the theme button on the home page: turns every sound of the app off or on (the choice is kept on this phone).

import { isSoundMuted, setSoundMuted } from "./sounds.js?v=c0efbc8f";
import { tapFeedback } from "./ui.js?v=c0efbc8f";

const button = document.getElementById("sound-toggle");

/** Shows whether the sounds are on or off. */
function show() {
  button.setAttribute("aria-pressed", String(isSoundMuted()));
  button.setAttribute("aria-label", isSoundMuted() ? "شغّل الصوت" : "كتم الصوت");
}

button.addEventListener("click", () => {
  setSoundMuted(!isSoundMuted());
  tapFeedback();
  show();
});

// Like the theme button, it appears once the first page is shown (after the intro), and only the home page keeps it
document.addEventListener("page:show", () => {
  button.hidden = false;
});
show();
