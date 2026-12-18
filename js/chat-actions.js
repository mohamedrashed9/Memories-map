// js/chat-actions.js
// What a finger does to a message in the chat: a double tap puts a heart on it (or takes it off), a sideways swipe
// answers it (only a message moves sideways, the pages never do), and a long press offers to answer it or pin it at the
// top. The pinned message shows in a bar under the title; a tap there goes to it. Started by chat.js, which hands over
// how to find a message by its id.

import { createButton, createElement, tapFeedback } from "./ui.js?v=c0efbc8f";
import { openSheet, closeSheet, buildSheetMessage } from "./sheet.js?v=c0efbc8f";
import { toggleHeart, pinnedMessage, setPinned } from "./chat-presence.js?v=c0efbc8f";
import { replyTo, quoteText } from "./chat-send.js?v=c0efbc8f";

const DOUBLE_TAP_MS = 320;
const LONG_PRESS_MS = 550;
// How far a message follows the finger, and how far it must go to answer it
const SWIPE_MAX_PX = 72;
const SWIPE_REPLY_PX = 52;
// A finger that moved this much is not a tap or a long press
const MOVE_PX = 10;

const list = document.getElementById("chat-list");
const pinnedBar = document.getElementById("chat-pinned");

/** Scrolls the chat to a message and makes it glow for a moment. */
function goToMessage(id) {
  const bubble = list.querySelector(`.chat-bubble[data-id="${CSS.escape(id)}"]`);
  if (!bubble) return;
  bubble.scrollIntoView({ block: "center", behavior: "smooth" });
  bubble.classList.remove("is-found");
  void bubble.offsetWidth;
  bubble.classList.add("is-found");
}

/** Shows the pinned message in its bar under the title, or hides the bar when nothing is pinned. */
function syncPinnedBar() {
  const pinned = pinnedMessage();
  pinnedBar.hidden = !pinned;
  if (pinned) pinnedBar.querySelector(".chat-pinned-text").textContent = pinned.text;
}

/** The long-press popup of a message: answer it, and pin it (or unpin it when it is the pinned one). */
function openMessageMenu(message) {
  tapFeedback();
  const isPinned = pinnedMessage()?.id === message.id;
  const answer = createButton("pill-button pill-button--quiet", "رد عليها");
  answer.addEventListener("click", () => {
    closeSheet();
    replyTo(message);
  });
  const pin = createButton(`pill-button ${isPinned ? "is-delete" : "is-edit"}`, isPinned ? "شيل التثبيت" : "ثبّتها");
  pin.addEventListener("click", () => {
    closeSheet();
    setPinned(isPinned ? null : message);
  });
  const actions = createElement("div", "sheet-actions");
  actions.append(pin, answer);
  openSheet({ content: buildSheetMessage({ icon: "💬", title: quoteText(message).slice(0, 80), text: "", extras: [actions] }) });
}

/** Starts listening to the fingers on the messages. `messageOf(id)` gives a message by the id on its bubble. */
export function setUpChatActions({ messageOf }) {
  let lastTap = { id: "", at: 0 };
  let press = null;
  let pressTimer = 0;
  let swallowClick = false;

  list.addEventListener(
    "click",
    (event) => {
      if (swallowClick) {
        swallowClick = false;
        event.stopPropagation();
        event.preventDefault();
        return;
      }
      const bubble = event.target.closest(".chat-bubble[data-id]");
      if (!bubble || event.target.closest(".chat-voice, .chat-card button, a")) return;
      const now = Date.now();
      if (lastTap.id === bubble.dataset.id && now - lastTap.at < DOUBLE_TAP_MS) {
        lastTap = { id: "", at: 0 };
        tapFeedback();
        toggleHeart(bubble.dataset.id);
        return;
      }
      lastTap = { id: bubble.dataset.id, at: now };
      const quote = event.target.closest(".chat-quote[data-to]");
      if (quote) goToMessage(quote.dataset.to);
    },
    true,
  );

  list.addEventListener("pointerdown", (event) => {
    const bubble = event.target.closest(".chat-bubble[data-id]");
    if (!bubble) return;
    press = { bubble, x: event.clientX, y: event.clientY, dx: 0, swiping: false, id: event.pointerId };
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      if (!press || press.swiping) return;
      const message = messageOf(press.bubble.dataset.id);
      press = null;
      swallowClick = true;
      if (message) openMessageMenu(message);
    }, LONG_PRESS_MS);
  });

  list.addEventListener("pointermove", (event) => {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.swiping && Math.hypot(dx, dy) > MOVE_PX) {
      clearTimeout(pressTimer);
      // Only a mostly sideways move answers; up and down scrolls the chat as always
      if (event.pointerType !== "touch" || Math.abs(dx) < Math.abs(dy) * 1.5) {
        press = null;
        return;
      }
      press.swiping = true;
      press.bubble.classList.add("is-swiping");
    }
    if (!press.swiping) return;
    press.dx = Math.max(-SWIPE_MAX_PX, Math.min(SWIPE_MAX_PX, dx));
    press.bubble.style.translate = `${press.dx}px 0`;
  });

  const release = () => {
    clearTimeout(pressTimer);
    if (!press) return;
    const { bubble, dx, swiping } = press;
    press = null;
    if (!swiping) return;
    bubble.classList.remove("is-swiping");
    bubble.style.translate = "";
    if (Math.abs(dx) >= SWIPE_REPLY_PX) {
      const message = messageOf(bubble.dataset.id);
      if (message) {
        tapFeedback();
        replyTo(message);
      }
    }
  };
  list.addEventListener("pointerup", release);
  list.addEventListener("pointercancel", release);

  pinnedBar.addEventListener("click", () => {
    const pinned = pinnedMessage();
    if (pinned) goToMessage(pinned.id);
  });
  document.addEventListener("chat:extras", syncPinnedBar);
  syncPinnedBar();
}
