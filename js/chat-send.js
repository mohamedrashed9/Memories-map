// js/chat-send.js
// Everything that goes into the chat: the box to write and its send button (the record button stands in its place while
// the box is empty, chat-voice.js), the answer to a message (its quote above the box), voice messages, the messages other
// sections send for them (a coupon, a letter, the menu's pick), and photos (the app's own, or one from the phone's gallery).

import { tapFeedback, createElement, createButton } from "./ui.js?v=c0efbc8f";
import { db, isSignedIn, signedInEmail } from "./cloud-sync.js?v=c0efbc8f";
import { isSectionOpen } from "./gift-unlock.js?v=c0efbc8f";
import { collection, addDoc, serverTimestamp } from "../vendor/firebase-13.5.0.js";
import { openSheet, closeSheet, buildSheetMessage } from "./sheet.js?v=c0efbc8f";
import { PHOTO_POOL } from "./photos.js?v=c0efbc8f";
import { compressPhoto } from "./photo-compress.js?v=c0efbc8f";
import { sendPush, openChatPage } from "./chat-notify.js?v=c0efbc8f";

const form = document.getElementById("chat-compose");
const field = document.getElementById("chat-field");
const list = document.getElementById("chat-list");

// Photos sent in the chat are the app's own photos, sent by their place in the app, so they never need uploading
const PHOTO_PREFIX = "images/";
// A photo picked from the phone travels inside the message as a small JPEG data URL (see photo-compress.js)
const UPLOAD_PREFIX = "data:image/jpeg;base64,";
const UPLOAD_MAX_LENGTH = 800_000;
/** Whether a message's image is one this chat shows: one of the app's own photos, or a compressed upload. */
export const isChatImage = (src) => src.startsWith(PHOTO_PREFIX) || (src.startsWith(UPLOAD_PREFIX) && src.length <= UPLOAD_MAX_LENGTH);
// The width / height of each app photo, so its bubble has its final size before the picture loads and the chat can open at the very bottom
export const PHOTO_RATIOS = new Map(PHOTO_POOL.map((photo) => [photo.src, photo.ratio]));

/** Shows the send button only while there is something to send, like WhatsApp; the record button otherwise. */
function syncSendButton() {
  form.classList.toggle("has-text", field.value.trim() !== "");
}

// ---------- Answering a message ----------
const replyBar = document.getElementById("chat-reply-bar");
let replyTarget = null;

/** What a message says in a quote: its words, or what it is. */
export const quoteText = (message) => message.text || (message.audio ? "رسالة صوت 🎙️" : message.image ? "صورة 📷" : "");

/** Starts an answer to a message: its quote shows above the box until the answer is sent or the quote is closed. */
export function replyTo(message) {
  replyTarget = { id: message.id, text: quoteText(message).slice(0, 140), from: message.from };
  replyBar.querySelector(".chat-reply-text").textContent = replyTarget.text;
  replyBar.hidden = false;
  field.focus({ preventScroll: true });
}

/** Drops the answer being written (its quote goes away). */
function clearReply() {
  replyTarget = null;
  replyBar.hidden = true;
}
replyBar.querySelector(".chat-reply-close").addEventListener("click", clearReply);

/** Adds a message from the signed-in account, answering the quoted one if any, and tells the other phone. */
function postMessage(fields) {
  const message = { from: signedInEmail(), text: "", ...fields, at: serverTimestamp() };
  if (replyTarget) message.replyTo = replyTarget;
  clearReply();
  addDoc(collection(db, "shared", "chat", "messages"), message)
    .then(({ id }) => sendPush({ id, from: message.from, text: message.text, image: message.image }))
    .catch(() => {});
}

// A voice message travels inside the message as a data URL, like a photo, so it stays well under Firestore's size limit
const AUDIO_MAX_LENGTH = 700_000;

/** Sends a recorded voice message (a data URL) with its length in seconds. Returns false when it cannot go. */
export function sendVoice(audio, duration) {
  if (!isSignedIn() || !isSectionOpen("chat") || audio.length > AUDIO_MAX_LENGTH) return false;
  tapFeedback();
  postMessage({ audio, duration });
  list.scrollTop = list.scrollHeight;
  return true;
}

field.addEventListener("input", syncSendButton);

// Pressing send never takes the focus from the field, so the keyboard stays up between messages, like WhatsApp
document.getElementById("chat-send").addEventListener("pointerdown", (event) => event.preventDefault());
document.getElementById("chat-send").addEventListener("mousedown", (event) => event.preventDefault());

// Enter sends on a keyboard; Shift+Enter starts a new line
field.addEventListener("keydown", (event) => {
  event.stopPropagation();
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = field.value.trim();
  if (!text || !isSignedIn()) return field.focus();
  tapFeedback();
  field.value = "";
  syncSendButton();
  // Shown at once; it goes up now, or as soon as the phone is back online
  postMessage({ text });
  list.scrollTop = list.scrollHeight;
  // The keyboard stays open for the next message
  if (document.activeElement !== field) field.focus({ preventScroll: true });
});

/**
 * Sends a message from somewhere else in the app (a coupon used, a letter opened), marked as written by the app. Opens
 * the chat so the message is seen going, unless `stay` keeps the page as it is. Returns false when this account cannot
 * write (signed out, or the test account, which only reads).
 */
export function sendAppMessage(text, { stay = false } = {}) {
  if (!isSignedIn() || !isSectionOpen("chat")) return false;
  tapFeedback([8, 40, 8]);
  addDoc(collection(db, "shared", "chat", "messages"), { from: signedInEmail(), text, at: serverTimestamp(), via: "app" })
    .then(({ id }) => sendPush({ id, from: signedInEmail(), text, byApp: true }))
    .catch(() => {});
  if (!stay) openChatPage();
  return true;
}

/** Says why something could not be sent to the chat: only the two of them write in it. The icon fits what was being sent
 * (the camera only for a photo; the speech bubble for anything else). */
export function sendRefused(icon = "💬") {
  openSheet({
    content: buildSheetMessage({
      icon,
      title: "مش هينفع تتبعت",
      text: !isSignedIn() ? "لازم تسجّل دخول الأول" : "الشات مقفول دلوقتي",
    }),
  });
}

/** The same, for a photo. */
export const shareRefused = () => sendRefused("📷");

/** Adds a photo message from the signed-in account, with its caption if any (the ratio lets its bubble take its
 * final size before it loads). */
function postImage(src, ratio, text = "") {
  tapFeedback([8, 40, 8]);
  postMessage({ text, image: src, ratio });
}

/** Sends one of the app's photos, or one added to the album (its `ratio` is then given), in the chat, as a message from the one who shared it. The page stays as it is (the
 * button says "sent"); `open: true` moves to the chat. */
export function sendPhoto(src, { open = false, ratio, text = "" } = {}) {
  if (!isSignedIn() || !isSectionOpen("chat") || !isChatImage(src)) return false;
  postImage(src, ratio || PHOTO_RATIOS.get(src) || 1, text);
  if (open) openChatPage();
  return true;
}

// ---------- A photo from the phone ----------
const attachButton = document.getElementById("chat-attach");
const attachInput = document.getElementById("chat-attach-input");

const photoFailed = () =>
  openSheet({ content: buildSheetMessage({ icon: "📷", title: "مقدرتش أبعت الصورة", text: "جرّب صورة تانية، ومعلش الفيديو لسه مش متاح" }) });

// The gallery only: only pictures are offered, so the phone goes to its photos instead of asking for an app each time.
// With the keyboard up it is closed first and the gallery opens once it is down: opened at once, the phone's picker
// came up over a page still lifted for the keyboard, with a big empty gap between the box and the picker
const KEYBOARD_CLOSE_MS = 300;
function openGallery() {
  if (!document.body.classList.contains("keyboard-open")) return attachInput.click();
  document.activeElement?.blur();
  setTimeout(() => attachInput.click(), KEYBOARD_CLOSE_MS);
}

// The album's own photo picker (album.js hands it over: the album imports the chat, not the other way round)
let albumPicker = null;
export const setAlbumPicker = (picker) => {
  albumPicker = picker;
};

/** The photo button asks where the photo comes from: the phone's gallery, or the album of photos already in the app. */
attachButton.addEventListener("click", () => {
  tapFeedback();
  const row = (label, run) => {
    const button = createButton("pill-button attach-choice", label);
    button.addEventListener("click", () => {
      run();
    });
    return button;
  };
  const actions = createElement("div", "attach-choices");
  actions.append(
    row("من الجاليري", () => {
      closeSheet();
      openGallery();
    }),
    row("من ألبوم الصور", () =>
      albumPicker?.((photos) => {
        // What was written in the box goes with the first photo, as its caption
        const caption = field.value.trim();
        const sent = photos.filter(({ src, ratio }, index) => sendPhoto(src, { ratio, text: index === 0 ? caption : "" }));
        if (!sent.length) return;
        field.value = "";
        syncSendButton();
        list.scrollTop = list.scrollHeight;
      }),
    ),
  );
  openSheet({ content: buildSheetMessage({ icon: "📷", title: "تبعت صورة منين؟", text: "", extras: [actions] }) });
});
// The ✓ in the phone's own gallery is the only confirmation: the photo picked goes straight away, with whatever was
// already written in the box as its caption (the box is emptied, like a message sent)
attachInput.addEventListener("change", async () => {
  const [file] = attachInput.files;
  attachInput.value = "";
  if (!file || !isSignedIn()) return;
  if (!file.type.startsWith("image/")) return photoFailed();
  const caption = field.value.trim();
  field.value = "";
  syncSendButton();
  try {
    const { src, ratio } = await compressPhoto(file);
    postImage(src, ratio, caption);
    list.scrollTop = list.scrollHeight;
  } catch {
    photoFailed();
  }
});
