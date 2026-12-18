// js/chat.js
// The chat page between the two of them: each writes from their own account, and both see the messages live, in
// order, with the time. Messages live in Firestore under shared/chat/messages (fields: from, text, at, and via: "app"
// on a message the app wrote for her, like a coupon she used); only the two
// accounts can write, each in its own name, and the test account can only read (see the security rules).
// Who is online and what each has seen live in one small document, shared/chat-state, a map per account:
// { nour: { online, lastActive, seenAt }, adam: { ... } }. seenAt is the time of the newest message of the other
// one that this account has had in front of it, which turns a message's single tick into two coloured ones.
// Here: drawing the messages and listening to them. Beside it: chat-send.js (writing and sending), chat-presence.js
// (online and seen), chat-format.js (times), chat-notify.js (phone notifications).
// Built on the Firebase SDK set up in cloud-sync.js: new messages appear at once, a message written without internet
// waits on the phone and goes when the connection is back, and a message deleted in the console disappears.

import { NEED_ME_TEXT, NEED_ME_TEXT_HIM } from "./content.js?v=c0efbc8f";
import { readSaved, writeSaved, createElement, createSvgElement } from "./ui.js?v=c0efbc8f";
import { appCard } from "./chat-cards.js?v=c0efbc8f";
import { db, isSignedIn, say, signedInEmail } from "./cloud-sync.js?v=c0efbc8f";
import { isSectionOpen } from "./gift-unlock.js?v=c0efbc8f";
import { collection, query, orderBy, limitToLast, onSnapshot } from "../vendor/firebase-13.5.0.js";
import { ADAM_EMAIL } from "./firebase-config.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";
import { openLightbox } from "./lightbox.js?v=c0efbc8f";
import { setUpNotifications, notify, clearNotifications } from "./chat-notify.js?v=c0efbc8f";
import { formatTime, formatDay, CHAT_SEEN_KEY } from "./chat-format.js?v=c0efbc8f";
import { buildVoice } from "./chat-voice.js?v=c0efbc8f";
import { setUpChatActions } from "./chat-actions.js?v=c0efbc8f";
import { startPresence, partnerSeenAt, seenByMe, reportSeen, heartsOn } from "./chat-presence.js?v=c0efbc8f";
import { PHOTO_RATIOS, isChatImage } from "./chat-send.js?v=c0efbc8f";

// How many messages come at a time: the latest when the chat opens, and as many older ones each time it is scrolled to the top
const PAGE_SIZE = 200;
// The newest messages kept on the phone, drawn the moment the chat opens while Firebase is still signing in
const LATEST_KEY = "chat-latest";
const LATEST_KEPT = 30;
// Photos and voice notes travel inside the messages, so past this size the copy keeps only their words
const LATEST_MAX_CHARS = 1_500_000;

/** Keeps a copy of the newest messages on the phone (only the ones the server already has). */
function keepLatest() {
  const latest = messages.filter((message) => !message.pending).slice(-LATEST_KEPT);
  const whole = JSON.stringify(latest);
  writeSaved(LATEST_KEY, whole.length <= LATEST_MAX_CHARS ? latest : latest.map((message) => ({ ...message, image: "", audio: "" })));
}

/** The copy of the newest messages kept on the phone, when someone is signed in on it ([] otherwise). */
const savedLatest = () => (signedInEmail() ? readSaved(LATEST_KEY, []) : []);
// How close to the top (px) scrolling starts bringing the older messages
const LOAD_OLDER_AT = 120;
// Messages from the same one less than this far apart are drawn as one group
const GROUP_GAP_MS = 5 * 60 * 1000;

const page = document.querySelector('.page[data-page="chat"]');
const list = document.getElementById("chat-list");
const form = document.getElementById("chat-compose");
const field = document.getElementById("chat-field");
const tab = document.querySelector('.tab[data-tab="chat"]');

let messages = [];
let stop = null;
let firstLoad = true;
// How many of the latest messages the chat listens to; it grows by PAGE_SIZE each time older ones are brought
let shownLimit = PAGE_SIZE;
// Whether Firebase holds messages older than the ones shown, and whether a batch of them is on its way
let hasOlder = false;
let loadingOlder = false;
// When the oldest message on the screen was sent, to tell when older ones were added above it
let firstShown = null;
// The drawn bubble of each message, kept between renders so a new message adds one bubble instead of redrawing the chat
const bubbleCache = new Map();
// The messages that already made their entrance (or never needed one), so it never plays again
const settledIds = new Set();
// The messages this phone just sent: they rise from the box to write, also after they are confirmed
const sentIds = new Set();
// The line of each day, kept too: a node that stays in place never restarts what it is doing
const dayLines = new Map();
// A message sent this recently still makes its entrance when the chat is opened by sending it (from a coupon, a letter)
const FRESH_MS = 8000;
// A message still not gone after this long has no real connection, whatever the phone says
const STUCK_MS = 8000;
let stuckTimer = 0;

const isMine = (message) => message.from === signedInEmail();
/** Who sent a message, written above it. */
const senderName = (message) => (message.from === ADAM_EMAIL ? "آدم" : "نور");
const isOpen = () => page.classList.contains("is-active");
const newestFromOther = () => [...messages].reverse().find((message) => !isMine(message) && !message.pending);

// What of the other one's waits unread: "need" (a need-me message among them), "message" or ""
let waiting = "";
export const unreadKind = () => waiting;

/** The dot on the chat tab while the other one's newest message is unseen, and word of it to the home page's ribbon
 * (ribbon.js). What was seen is kept on the phone and in
 * Firebase (shared/chat-state), so after the app's data is cleared the messages seen before stay seen. */
function syncDot() {
  const seenAt = Math.max(readSaved(CHAT_SEEN_KEY, 0), seenByMe());
  const unread = isOpen() ? [] : messages.filter((message) => !isMine(message) && !message.pending && message.at > seenAt);
  tab?.classList.toggle("has-new", unread.length > 0);
  const kind = unread.some((message) => message.text === NEED_ME_TEXT || message.text === NEED_ME_TEXT_HIM) ? "need" : unread.length ? "message" : "";
  if (kind === waiting) return;
  waiting = kind;
  document.dispatchEvent(new Event("chat:unread"));
}

/** Marks the other one's newest message as seen: for the dot on the tab, and for the two ticks on their phone. */
function markSeen() {
  clearNotifications();
  const newest = newestFromOther();
  if (newest && newest.at > readSaved(CHAT_SEEN_KEY, 0)) writeSaved(CHAT_SEEN_KEY, newest.at);
  if (newest) reportSeen(newest.at);
  syncDot();
}

/** Whether the other one has seen a message of this account (the ticks only show on the signed-in account's own messages). */
const isSeen = (message) => isMine(message) && message.at <= partnerSeenAt();

/** One tick for a message that was sent, two for one that was seen; the second pair of strokes is drawn only when seen. */
function buildTicks(seen) {
  const svg = createSvgElement("svg", { viewBox: "0 0 20 14", class: `chat-ticks${seen ? " is-seen" : ""}`, "aria-label": seen ? "اتشافت" : "اتبعتت", role: "img" });
  svg.append(createSvgElement("path", { d: "M2 7.5 5.5 11 12 3" }));
  if (seen) svg.append(createSvgElement("path", { d: "M8 10.2 9.3 11.5 17 3" }));
  return svg;
}

/** Whether a message still waiting on the phone cannot go: no internet, or it has been waiting too long. */
const isStuck = (message) => message.pending && (!navigator.onLine || Date.now() - message.at >= STUCK_MS);

const CLOCK_PATH = "M10 2a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM10 4.5V7l1.8 1.2";

/** The small clock of a message on its way, in the place its tick will take, so nothing changes size when it arrives. */
function buildClock() {
  const svg = createSvgElement("svg", { viewBox: "0 0 20 14", class: "chat-ticks is-waiting", "aria-label": "بتتبعت", role: "img" });
  svg.append(createSvgElement("path", { d: CLOCK_PATH }));
  return svg;
}

/** The bubble for a message, reused while its words, time and state stay the same. When something changes, what is
 * inside it is redrawn in the same node, so it never blinks or plays its entrance again. */
function bubbleFor(message) {
  const seen = isSeen(message);
  const stuck = isStuck(message);
  const hearts = heartsOn(message.id);
  const key = `${message.from}|${message.text}|${message.image.length}|${message.pending}|${stuck}|${message.byApp}|${seen}|${formatTime(new Date(message.at))}|${hearts.join()}`;
  const cached = bubbleCache.get(message.id);
  if (cached?.key === key) return cached.node;
  const bubble = createElement("div", "chat-bubble");
  bubble.append(createElement("span", "chat-name", senderName(message)));
  // The message it answers, quoted at its top (a tap there goes to it, chat-actions.js)
  if (message.replyTo) {
    const quote = createElement("div", "chat-quote");
    quote.dataset.to = message.replyTo.id;
    quote.append(createElement("b", "", senderName(message.replyTo)), createElement("span", "", message.replyTo.text));
    bubble.append(quote);
  }
  if (message.audio) bubble.append(buildVoice(message.audio, message.duration));
  // A message the app sent for her says so above its words, so it never reads as typed by her; each kind has its own
  // tag and look (chat-cards.js)
  const app = message.byApp ? appCard(message.image ? "" : message.text) : null;
  if (app) {
    bubble.dataset.app = app.kind;
    if (app.tag) {
      const row = createElement("div", "chat-via-row");
      row.append(app.tag);
      bubble.append(row);
    }
  }
  if (message.image) {
    const photo = createElement("img", "chat-photo");
    photo.src = message.image;
    photo.alt = "صورة";
    photo.loading = "lazy";
    photo.style.setProperty("--ratio", PHOTO_RATIOS.get(message.image) ?? (message.ratio || 1));
    photo.draggable = false;
    photo.addEventListener("click", () => openLightbox(message.image, photo, { share: false, blur: true }));
    bubble.classList.add("has-photo");
    bubble.append(photo);
  }
  const time = createElement("span", "chat-time");
  time.append(createElement("span", stuck ? "chat-clock is-offline" : "chat-clock", stuck ? "مفيش نت" : formatTime(new Date(message.at))));
  if (isMine(message)) time.append(message.pending ? buildClock() : buildTicks(seen));
  if (app?.card) {
    bubble.append(app.card, time);
  } else if (message.text) {
    // The time sits inside the last line of the words, at the right of it, as in WhatsApp
    // A message of the app keeps its lines but never an empty line between them (older letters were sent with one)
    const words = createElement("p", "chat-text", message.byApp ? message.text.replace(/\n\s*\n+/g, "\n") : message.text);
    words.dir = "auto";
    words.append(time);
    bubble.append(words);
  } else {
    bubble.append(time);
  }
  // A heart for each one who put it there, hanging at the bottom corner of the bubble
  if (hearts.length) bubble.append(createElement("span", "chat-heart", hearts.length > 1 ? "❤️ 2" : "❤️"));
  if (cached) {
    // The same node, filled again (the photo already loaded is kept as it is)
    const photo = cached.node.querySelector(".chat-photo");
    if (photo) bubble.querySelector(".chat-photo")?.replaceWith(photo);
    if (app) cached.node.dataset.app = app.kind;
    cached.node.replaceChildren(...bubble.childNodes);
    cached.key = key;
    return cached.node;
  }
  bubble.dataset.id = message.id;
  bubble.addEventListener("animationend", (event) => {
    if (event.target === bubble) settledIds.add(message.id);
  });
  bubbleCache.set(message.id, { key, node: bubble });
  return bubble;
}

/** Puts the list's children in this order, moving only what must move. */
function placeInList(items) {
  const keep = new Set(items);
  [...list.children].forEach((child) => keep.has(child) || child.remove());
  items.forEach((item, index) => {
    if (list.children[index] !== item) list.insertBefore(item, list.children[index] ?? null);
  });
}

/** The line of a day, the same node every time. */
function dayLine(day) {
  if (!dayLines.has(day)) dayLines.set(day, createElement("p", "chat-day", day));
  return dayLines.get(day);
}

/** Draws the messages, a day line before each new day, and keeps the newest in view (or, after older ones were
 * brought in above, keeps the same message under the finger). */
function render(scrollToEnd, keepPlace = false) {
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  const fromBottom = list.scrollHeight - list.scrollTop;
  const before = new Set(list.querySelectorAll(".chat-bubble"));
  const heightBefore = list.scrollHeight;
  document.dispatchEvent(new Event("chat:messages"));
  if (messages.length === 0) {
    list.replaceChildren(createElement("p", "chat-empty", say("لسه مفيش رسايل، ابدئي انتي 🤍", "لسه مفيش رسايل، ابدأ انت 🤍")));
    return;
  }
  const items = [];
  if (loadingOlder) items.push(createElement("p", "chat-older", "بيحمّل رسايل أقدم…"));
  let lastDay = "";
  const sameGroup = (a, b) => a && b && a.from === b.from && formatDay(new Date(a.at)) === formatDay(new Date(b.at)) && Math.abs(b.at - a.at) < GROUP_GAP_MS;
  messages.forEach((message, index) => {
    const day = formatDay(new Date(message.at));
    if (day !== lastDay) {
      items.push(dayLine(day));
      lastDay = day;
    }
    // Messages in a row from the same one, a few minutes apart, sit close together as one group
    const bubble = bubbleFor(message);
    const freshMine = isMine(message) && Date.now() - message.at < FRESH_MS;
    if (isMine(message) && message.pending) sentIds.add(message.id);
    // Drawn while the chat is not on screen, it is simply there when she comes (unless it was only just sent)
    if (!isOpen() && !freshMine) settledIds.add(message.id);
    bubble.className = `chat-bubble${message.image ? " has-photo" : ""}${message.image && message.text ? " has-caption" : ""} ${isMine(message) ? "is-mine" : "is-theirs"}${sameGroup(messages[index - 1], message) ? " is-cont" : ""}${sameGroup(message, messages[index + 1]) ? " has-next" : ""}${message.pending ? " is-pending" : ""}${message.byApp ? " is-app" : ""}${sentIds.has(message.id) ? " is-sent" : ""}${settledIds.has(message.id) ? " is-settled" : ""}`;
    items.push(bubble);
  });
  placeInList(items);
  // A message still on its way is looked at again when it would count as stuck
  clearTimeout(stuckTimer);
  const waiting = messages.filter((message) => message.pending && !isStuck(message));
  if (waiting.length > 0) stuckTimer = setTimeout(() => render(false), Math.max(200, STUCK_MS - (Date.now() - waiting[0].at)));
  // Bubbles of messages no longer in the chat are let go
  if (bubbleCache.size > messages.length) {
    const ids = new Set(messages.map((message) => message.id));
    for (const id of bubbleCache.keys()) if (!ids.has(id)) bubbleCache.delete(id);
    for (const id of settledIds) if (!ids.has(id)) settledIds.delete(id);
    for (const id of sentIds) if (!ids.has(id)) sentIds.delete(id);
  }
  if (keepPlace) list.scrollTop = list.scrollHeight - fromBottom;
  else if (scrollToEnd || nearBottom) {
    list.scrollTop = list.scrollHeight;
    glideUp(before, list.scrollHeight - heightBefore);
  }
}

/** A new message under the others pushes them up softly instead of in one jump. */
function glideUp(before, grown) {
  if (!isOpen() || before.size === 0 || grown <= 0 || grown > list.clientHeight) return;
  before.forEach((bubble) => {
    if (bubble.isConnected) bubble.animate({ translate: [`0 ${grown}px`, "0 0"] }, { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  });
}

// When the list itself changes size (the keyboard coming up or going), the same messages stay above the box to write
let belowView = 0;
const rememberPlace = () => {
  if (list.clientHeight) belowView = list.scrollHeight - list.scrollTop - list.clientHeight;
};
new ResizeObserver(() => {
  if (!list.clientHeight) return;
  list.scrollTop = list.scrollHeight - list.clientHeight - belowView;
}).observe(list);

window.addEventListener("online", () => render(false));
window.addEventListener("offline", () => render(false));

/** Scrolled to the top: listens to PAGE_SIZE more of the older messages, so they appear above without moving the chat. */
function loadOlder() {
  if (!hasOlder || loadingOlder || !isSignedIn()) return;
  loadingOlder = true;
  render(false, true);
  shownLimit += PAGE_SIZE;
  subscribe();
}

list.addEventListener("scroll", () => {
  rememberPlace();
  if (list.scrollTop < LOAD_OLDER_AT) loadOlder();
}, { passive: true });

// ---------- Hearts, answers and the pinned message: see chat-actions.js ----------
setUpChatActions({ messageOf: (id) => messages.find((message) => message.id === id) });
document.addEventListener("chat:extras", () => render(false));

// ---------- Phone notifications: see chat-notify.js ----------
setUpNotifications({ isOpen, senderName });

/** Listens to the messages of the signed-in account (and stops listening to the previous one's). */
function listen() {
  stop?.();
  stop = null;
  settledIds.clear();
  sentIds.clear();
  bubbleCache.clear();
  messages = savedLatest();
  firstLoad = true;
  firstShown = null;
  loadingOlder = false;
  render(true);
  syncDot();
  form.hidden = !isSignedIn();
  field.placeholder = "Type a message";
  // The chat is redrawn only when the ticks change, never for a heartbeat
  startPresence((ticksChanged) => {
    syncDot();
    if (ticksChanged) render(false);
  });
  if (!isSignedIn()) return;
  shownLimit = PAGE_SIZE;
  subscribe();
}

/** Listens to the latest shownLimit messages (it replaces the listener before it, when older messages were asked for). */
function subscribe() {
  stop?.();
  const latest = query(collection(db, "shared", "chat", "messages"), orderBy("at"), limitToLast(shownLimit));
  stop = onSnapshot(
    latest,
    { includeMetadataChanges: true },
    (snapshot) => {
      const before = newestFromOther()?.id;
      messages = snapshot.docs.map((item) => {
        const data = item.data({ serverTimestamps: "estimate" });
        return {
          id: item.id,
          from: String(data.from ?? "").toLowerCase(),
          text: String(data.text ?? ""),
          image: typeof data.image === "string" && isChatImage(data.image) ? data.image : "",
          ratio: Number(data.ratio) || 0,
          audio: typeof data.audio === "string" && data.audio.startsWith("data:audio/") ? data.audio : "",
          duration: Number(data.duration) || 0,
          replyTo: data.replyTo?.id ? { id: String(data.replyTo.id), text: String(data.replyTo.text ?? ""), from: String(data.replyTo.from ?? "").toLowerCase() } : null,
          byApp: data.via === "app",
          at: data.at?.toMillis?.() ?? Date.now(),
          pending: item.metadata.hasPendingWrites,
        };
      });
      const after = newestFromOther();
      hasOlder = snapshot.docs.length >= shownLimit;
      // Older messages came in above (the first one shown is now an older one): the chat stays on the same message
      const broughtOlder = firstShown !== null && messages.length > 0 && messages[0].at < firstShown;
      firstShown = messages[0]?.at ?? null;
      loadingOlder = false;
      render(firstLoad, broughtOlder);
      if (!firstLoad && after && after.id !== before && isSectionOpen("chat")) {
        playSound("message");
        notify(after);
      }
      firstLoad = false;
      if (!snapshot.metadata.fromCache) keepLatest();
      if (isOpen() && !document.hidden) markSeen();
      else syncDot();
    },
    () => {
      // Not allowed to read (an account outside the two of them): an empty chat
      loadingOlder = false;
      hasOlder = false;
      messages = [];
      render(true);
      syncDot();
    },
  );
}

document.addEventListener("page:show", (event) => {
  if (event.detail !== "chat") {
    // Leaving the chat lets go of the older messages brought in, so it stays light; they come back on scrolling up again
    if (shownLimit > PAGE_SIZE && isSignedIn()) {
      shownLimit = PAGE_SIZE;
      firstShown = null;
      subscribe();
    }
    return syncDot();
  }
  belowView = 0;
  render(true);
  // Opens on the newest message, like WhatsApp: once more after the page has been laid out
  requestAnimationFrame(() => (list.scrollTop = list.scrollHeight));
  markSeen();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && isOpen()) markSeen();
});
document.addEventListener("cloud:account", listen);
listen();
