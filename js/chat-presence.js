// js/chat-presence.js
// Who is online and what each has seen, in shared/chat-state (a map per account: { online, lastActive, seenAt, hearts }):
// this account says it is here, the line under the chat's title says whether the other one is, and the seen time of each
// turns a message's single tick into two. The same document keeps the hearts each one put on messages (hearts: { id: true })
// and the message pinned at the top of the chat (pinned: { id, text, from }), since messages themselves never change.

import { readSaved, writeSaved } from "./ui.js?v=c0efbc8f";
import { db, isSignedIn, myRole, partnerRole } from "./cloud-sync.js?v=c0efbc8f";
import { onSnapshot, doc, serverTimestamp } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { formatTime, formatDay, CHAT_SEEN_KEY } from "./chat-format.js?v=c0efbc8f";

// How often an open app says it is online, and how long after its last sign of life it counts as gone
// "online" is said once a minute while the app is in front and was touched in the last few minutes (a screen left on
// does not keep writing all day); the other phone shows "online" while the last one is under 2.5 minutes old
const HEARTBEAT_MS = 60 * 1000;
const ONLINE_TIMEOUT_MS = 150 * 1000;
const IDLE_MS = 5 * 60 * 1000;
let lastTouch = Date.now();
["pointerdown", "keydown", "scroll"].forEach((type) => window.addEventListener(type, () => (lastTouch = Date.now()), { capture: true, passive: true }));

// What the other one's side of shared/chat-state says, and the newest message this account has already marked as seen
let partnerState = { online: false, lastActive: 0, seenAt: 0 };
let ownSeenAt = 0;
// The hearts of both (role → { messageId: true }) and the pinned message, as last read
let hearts = {};
let pinned = null;
let stopState = null;
let heartbeat = null;

const statusLine = document.getElementById("chat-status");

/** Whoever of the two is signed in writes their own state. */
const canWriteState = () => isSignedIn();

/** Merges fields into this account's side of shared/chat-state. */
function writeState(fields) {
  setDoc(doc(db, "shared", "chat-state"), { [myRole()]: fields }, { merge: true }).catch(() => {});
}

/** Says "online" while the app is open in front, once now and then every HEARTBEAT_MS. */
function beat() {
  if (!document.hidden && Date.now() - lastTouch < IDLE_MS) writeState({ online: true, lastActive: serverTimestamp() });
}

/** Says "last seen" when the app goes to the background or closes. */
function goOffline() {
  if (canWriteState()) writeState({ online: false, lastActive: serverTimestamp() });
}

/** The line under the title: "online", or when the other one was last here. */
function renderStatus() {
  const online = partnerState.online && Date.now() - partnerState.lastActive < ONLINE_TIMEOUT_MS;
  statusLine.hidden = !canWriteState() || (!online && partnerState.lastActive === 0);
  statusLine.classList.toggle("is-online", online);
  if (statusLine.hidden) return;
  const seenAt = new Date(partnerState.lastActive);
  const day = formatDay(seenAt);
  const time = formatTime(seenAt);
  const when = day === "Today" ? "today" : day === "Yesterday" ? "yesterday" : day;
  statusLine.textContent = online ? "online" : `last seen ${when} at ${time}`;
}

/** Stops reporting and watching the state, for sign-out or a different account. */
function stopPresence() {
  stopState?.();
  stopState = null;
  clearInterval(heartbeat);
  heartbeat = null;
  partnerState = { online: false, lastActive: 0, seenAt: 0 };
  ownSeenAt = 0;
  hearts = {};
  pinned = null;
  renderStatus();
}

/** Starts reporting this account as online and watching the other one's side of the state. */
export function startPresence(changed) {
  stopPresence();
  if (!canWriteState()) return;
  beat();
  heartbeat = setInterval(beat, HEARTBEAT_MS);
  stopState = onSnapshot(
    doc(db, "shared", "chat-state"),
    (snapshot) => {
      const data = snapshot.exists() ? snapshot.data() : {};
      const theirs = data[partnerRole()] ?? {};
      const seenBefore = partnerState.seenAt;
      partnerState = { online: theirs.online === true, lastActive: theirs.lastActive?.toMillis?.() ?? 0, seenAt: Number(theirs.seenAt) || 0 };
      ownSeenAt = Math.max(ownSeenAt, Number(data[myRole()]?.seenAt) || 0);
      // The phone takes back what Firebase says was seen (after its data was cleared, or seen on the other phone)
      if (ownSeenAt > readSaved(CHAT_SEEN_KEY, 0)) writeSaved(CHAT_SEEN_KEY, ownSeenAt);
      renderStatus();
      const extrasBefore = JSON.stringify([hearts, pinned]);
      hearts = { [myRole()]: data[myRole()]?.hearts ?? {}, [partnerRole()]: theirs.hearts ?? {} };
      pinned = data.pinned?.id ? data.pinned : null;
      const extrasChanged = JSON.stringify([hearts, pinned]) !== extrasBefore;
      if (extrasChanged) document.dispatchEvent(new Event("chat:extras"));
      changed(partnerState.seenAt !== seenBefore || extrasChanged);
    },
    () => {},
  );
}

setInterval(renderStatus, 15 * 1000);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return goOffline();
  lastTouch = Date.now();
  if (canWriteState()) beat();
});
window.addEventListener("pagehide", goOffline);

/** When the other one last saw this account's messages (0 while unknown): what turns one tick into two. */
export const partnerSeenAt = () => partnerState.seenAt;
/** The newest of their messages this account is known to have seen, on this phone or the other one. */
export const seenByMe = () => ownSeenAt;
/** Tells their phone that this account has had the messages up to `at` in front of it. */
export function reportSeen(at) {
  if (at <= ownSeenAt || !canWriteState()) return;
  ownSeenAt = at;
  writeState({ seenAt: at });
}

/** Who put a heart on a message: the roles ("nour", "adam") whose heart is on it. */
export const heartsOn = (id) => Object.keys(hearts).filter((role) => hearts[role]?.[id] === true);

/** Puts this account's heart on a message, or takes it off when it is already there. */
export function toggleHeart(id) {
  if (!canWriteState()) return;
  const on = hearts[myRole()]?.[id] !== true;
  hearts = { ...hearts, [myRole()]: { ...hearts[myRole()], [id]: on } };
  writeState({ hearts: { [id]: on } });
  document.dispatchEvent(new Event("chat:extras"));
}

/** The message pinned at the top of the chat ({ id, text, from }), or null. */
export const pinnedMessage = () => pinned;

/** Pins a message at the top of the chat for both of them, or unpins it with null. */
export function setPinned(message) {
  if (!canWriteState()) return;
  pinned = message ? { id: message.id, text: message.text || "صورة", from: message.from } : null;
  setDoc(doc(db, "shared", "chat-state"), { pinned: pinned ?? { id: "" } }, { merge: true }).catch(() => {});
  document.dispatchEvent(new Event("chat:extras"));
}
