// js/gift-switch.js
// The admin's (Adam's) section locks: a round padlock button on the home page, under the sound button, opens a
// popup with one switch per section of the app. Open is green, closed is red with a small padlock; a tap closes or opens
// that section for Nour, live (the admin keeps everything open). The choices are fields of shared/story in Firebase
// (giftsOpen, menuOpen, storyOpen, chatOpen, photosOpen, lettersOpen, gameOpen, homeOpen, gamesOpen, jarOpen,
// yearOpen). The gifts and the menu start closed; every other section starts open. The home page is never
// closed: its switch only stops its memories from being changed. Under the switches, a link to Firebase's own usage page.

import { readSaved, writeSaved, tapFeedback, createElement, createButton } from "./ui.js?v=c0efbc8f";
import { db, followSharedDoc } from "./cloud-sync.js?v=c0efbc8f";
import { isAdmin, OPEN_SECTIONS, SHARED_GIFTS_OPEN_KEY, SHARED_MENU_OPEN_KEY } from "./gift-unlock.js?v=c0efbc8f";
import { openSheet, closeSheet } from "./sheet.js?v=c0efbc8f";
import { doc } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { FIREBASE_PROJECT_ID } from "./firebase-config.js?v=c0efbc8f";
import { lineIcon } from "./icons.js?v=c0efbc8f";

const storyDoc = doc(db, "shared", "story");

const ICONS = {
  home: '<path d="M4 11.5 12 4.5l8 7" /><path d="M6 10v9.5h12V10" /><path d="M10 19.5v-5h4v5" />',
  story: '<path d="M10 6h10M10 12h10M10 18h10" /><circle cx="5" cy="6" r="1.4" /><circle cx="5" cy="12" r="1.4" /><circle cx="5" cy="18" r="1.4" />',
  chat: '<path d="M20 4 3.5 11.2l6.3 2.3 2.3 6.3L20 4Z" /><path d="m9.8 13.5 4.4-4.4" />',
  memories: '<rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4" />',
  letters: '<rect x="3" y="5.5" width="18" height="13" rx="3" /><path d="m4 8 8 5.5L20 8" />',
  scratch: '<rect x="3.5" y="8.5" width="17" height="4" rx="1" /><path d="M5 12.5V20h14v-7.5M12 8.5V20" /><path d="M12 8.5C9.8 8.5 8 7.6 8 6.2S9.6 4.5 12 8.5c2.4-4 4-3.7 4-2.3S14.2 8.5 12 8.5Z" />',
  menu: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3Zm0 0v7" />',
  game: '<path d="M7.5 7h9a4.5 4.5 0 0 1 4.4 3.6l.9 4.7a2.6 2.6 0 0 1-4.5 2.2L15.6 16H8.4l-1.7 1.5a2.6 2.6 0 0 1-4.5-2.2l.9-4.7A4.5 4.5 0 0 1 7.5 7Z" /><path d="M8 10v3M6.5 11.5h3" />',
  games: '<rect x="4" y="4" width="16" height="16" rx="3.5" /><circle cx="9" cy="9" r="1.2" /><circle cx="15" cy="15" r="1.2" /><circle cx="15" cy="9" r="1.2" /><circle cx="9" cy="15" r="1.2" />',
  jar: '<path d="M8 3.5h8M7.5 6h9" /><path d="M7.5 6C5.5 7.5 5 9 5 11v7a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 18v-7c0-2-.5-3.5-2.5-5" />',
  year: '<path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2Z" />',
};

// `shut` is what a section is while nothing was chosen yet
const lock = (id, name, icon, { field, key }, shut = false) => ({ id, name, icon, field, key, shut });
const SWITCHES = [
  lock("home-switch", "أحداث الرئيسية", ICONS.home, OPEN_SECTIONS.home),
  lock("story-switch", "حكايتنا", ICONS.story, OPEN_SECTIONS.story),
  lock("chat-switch", "الشات", ICONS.chat, OPEN_SECTIONS.chat),
  lock("photos-switch", "الصور", ICONS.memories, OPEN_SECTIONS.memories),
  lock("letters-switch", "رسايل «افتح لما»", ICONS.letters, OPEN_SECTIONS.letters),
  lock("gift-switch", "المفاجأة", ICONS.scratch, { field: "giftsOpen", key: SHARED_GIFTS_OPEN_KEY }, true),
  lock("menu-switch", "المنيو", ICONS.menu, { field: "menuOpen", key: SHARED_MENU_OPEN_KEY }, true),
  lock("game-switch", "لعبة الطوب", ICONS.game, OPEN_SECTIONS.game),
  lock("games-switch", "ألعابنا", ICONS.games, OPEN_SECTIONS.games),
  lock("jar-switch", "برطمان الحب", ICONS.jar, OPEN_SECTIONS.jar),
  lock("year-switch", "سنتنا", ICONS.year, OPEN_SECTIONS.year),
];

const isOpen = (entry) => readSaved(entry.key, !entry.shut) === true;

// Set once Firebase answered, so what reads the locks knows the phone's copy is not an old one
let seen = false;
/** Whether the locks were heard from Firebase since this account signed in. */
export const areSwitchesSeen = () => seen;

/** Shows a switch as open or closed. */
function draw(entry, open) {
  entry.button.classList.toggle("is-open", open);
  entry.button.setAttribute("aria-pressed", String(open));
  entry.button.setAttribute("aria-label", `${entry.name}: ${open ? "مفتوح" : "مقفول"}`);
  entry.state.textContent = open ? "مفتوح" : "مقفول";
}

/** Keeps this phone's copy of a choice, and tells the tabs when it changed. */
function apply(entry, open) {
  if (isOpen(entry) !== open) {
    writeSaved(entry.key, open);
    document.dispatchEvent(new Event("gift:unlocked"));
  }
  draw(entry, open);
}

// ---------- The popup ----------

const list = createElement("div", "lock-list");

SWITCHES.forEach((entry) => {
  // In the DOM the words come first and the icon last: right to left, the words are on the right and the icon on the left
  const button = createButton("admin-switch");
  button.id = entry.id;
  const words = createElement("span", "lock-words");
  entry.state = createElement("small", "lock-state");
  words.append(createElement("b", "", entry.name), entry.state);
  const icon = createElement("span", "lock-icon");
  icon.innerHTML = lineIcon(entry.icon);
  button.append(words, icon);
  entry.button = button;
  button.addEventListener("click", () => {
    if (!isAdmin()) return;
    tapFeedback();
    const open = !isOpen(entry);
    apply(entry, open);
    setDoc(storyDoc, { [entry.field]: open }, { merge: true }).catch(() => {});
  });
  draw(entry, isOpen(entry));
  list.append(button);
});

// ---------- Firebase's usage: Google gives the numbers only to paid projects, so its own page opens instead ----------

const USAGE_PAGE = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/-default-/usage`;
const OPEN_OUT_ICON = lineIcon('<path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4" />');
const usageLink = createElement("a", "pill-button usage-link", "افتح الاستهلاك في Firebase");
Object.assign(usageLink, { href: USAGE_PAGE, target: "_blank", rel: "noopener" });
usageLink.dir = "rtl";
usageLink.insertAdjacentHTML("beforeend", OPEN_OUT_ICON);

const box = createElement("div", "sheet-box locks-box");
box.append(
  createElement("h3", "sheet-box-title", "أقفال الأقسام"),
  createElement("p", "sheet-text", "اللي تقفله بيتقفل عند نور، وإنت كل حاجة مفتوحة عندك"),
  list,
  createElement("h3", "usage-title", "استهلاك Firebase"),
  createElement("p", "usage-note", "القراءات والكتابات والتخزين زي ما Firebase نفسه بيعدّها"),
  usageLink,
);

const locksButton = document.getElementById("locks-toggle");
locksButton?.addEventListener("click", () => {
  if (!isAdmin()) return;
  tapFeedback();
  openSheet({ content: box });
});

followSharedDoc(storyDoc, {
  reset: () => {
    seen = false;
    // From the phone's copy of the sign-in, so the padlock does not pop in late after a switch of account
    const admin = isAdmin();
    if (locksButton) locksButton.hidden = !admin;
    if (!admin && box.isConnected) closeSheet();
  },
  onData: (snapshot) => {
    const data = snapshot.exists() ? snapshot.data() : {};
    SWITCHES.forEach((entry) => apply(entry, entry.shut ? data[entry.field] === true : data[entry.field] !== false));
    if (!snapshot.metadata.fromCache) {
      seen = true;
      document.dispatchEvent(new Event("switches:seen"));
    }
  },
});
