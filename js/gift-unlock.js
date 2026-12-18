// js/gift-unlock.js
// The gift tab stays locked until the admin (Adam) opens it for Nour (see gift-switch.js), and locks again when he closes it;
// the wedding date has nothing to do with it.
// Finishing the house in the game is recorded for the day too, so the game knows to start a new house the next day;
// while the gift tab is open, each finished house also puts a random coupon in the wallet (see heart-game.js).

import { readSaved, readToday, writeSaved } from "./ui.js?v=c0efbc8f";
import { dayKey } from "./date-utils.js?v=c0efbc8f";
import { ADAM_EMAIL } from "./firebase-config.js?v=c0efbc8f";

const HOUSE_DONE_KEY = "gift-unlocked-today";

// Set from the signed-in account's backup in Firebase (a `giftsOpen: true` field Adam adds by hand, see cloud-sync.js),
// so an account can see the gift tab before the wedding
export const GIFTS_OPEN_KEY = "gifts-open";

// Set from shared/story in Firebase (giftsOpen), the switch the admin flips (see gift-switch.js)
export const SHARED_GIFTS_OPEN_KEY = "gifts-open-shared";

// The same for Our Menu (menuOpen in shared/story)
export const SHARED_MENU_OPEN_KEY = "menu-open-shared";

/** Whether the admin (Adam) is the one signed in on this phone: read from the phone's copy of the sign-in, so it is
 * known from the first paint. He keeps every section open and holds the locks. */
export const isAdmin = () => String(readSaved("cloud-auth", null)?.email ?? "").toLowerCase() === ADAM_EMAIL;

/** Whether the gift tab is open: only when the admin opened it (it has nothing to do with the wedding date), on the
 * admin himself, or for an account it was opened for by hand. */
export const isGiftUnlockedToday = () => isAdmin() || readSaved(GIFTS_OPEN_KEY, false) === true || readSaved(SHARED_GIFTS_OPEN_KEY, false) === true;

/** Whether Our Menu is open: only when the admin opened it, and always on the admin himself. */
const isMenuUnlocked = () => isAdmin() || readSaved(SHARED_MENU_OPEN_KEY, false) === true;

// The other sections are open until the admin closes them: each one's field in shared/story, and the
// phone's copy of it. Nothing saved means open, so only an explicit false closes a section.
export const OPEN_SECTIONS = {
  // Not a page lock: closed, the home page stays as it is but its memories can only be looked at (see canEditHome)
  home: { field: "homeOpen", key: "home-open-shared" },
  story: { field: "storyOpen", key: "story-open-shared" },
  chat: { field: "chatOpen", key: "chat-open-shared" },
  memories: { field: "photosOpen", key: "photos-open-shared" },
  letters: { field: "lettersOpen", key: "letters-open-shared" },
  game: { field: "gameOpen", key: "game-open-shared" },
  games: { field: "gamesOpen", key: "games-open-shared" },
  jar: { field: "jarOpen", key: "jar-open-shared" },
  year: { field: "yearOpen", key: "year-open-shared" },
};

/** Whether a section of the app is open for the account signed in. The admin always has everything open. */
export function isSectionOpen(name) {
  if (name === "scratch") return isGiftUnlockedToday();
  if (name === "menu") return isMenuUnlocked();
  return isAdmin() || !Object.hasOwn(OPEN_SECTIONS, name) || readSaved(OPEN_SECTIONS[name].key, true) !== false;
}

/** Whether the memories on the home map may be added, changed, deleted or brought back. */
export const canEditHome = () => isSectionOpen("home");

/** What is said when they try to while it is locked. */
export const HOME_LOCKED_MESSAGE = "تعديل الأحداث مقفول دلوقتي 🔒";

/** Says a "locked" message over the tab bar and shakes what was pressed (tabs.js shows it). */
export const sayLocked = (button, message) => document.dispatchEvent(new CustomEvent("lock:say", { detail: { button, message } }));

/** Whether she finished the house today. */
export const isHouseDoneToday = () => readToday(HOUSE_DONE_KEY) !== null;

/** Records that she finished the house today. */
export function markHouseDoneToday() {
  writeSaved(HOUSE_DONE_KEY, { day: dayKey() });
}
