// js/chat-format.js
// How the chat writes a time and the day above its messages, and the key the seen time is kept under.

import { MS_PER_DAY, pad2 } from "./date-utils.js?v=c0efbc8f";

/** "9:30 pm" style time, written like WhatsApp does. */
export function formatTime(date) {
  return `${date.getHours() % 12 || 12}:${pad2(date.getMinutes())} ${date.getHours() < 12 ? "am" : "pm"}`;
}

/** "Today", "Yesterday" or the date, for the line that starts each day in the chat. */
export function formatDay(date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysAgo = Math.round((today - day) / MS_PER_DAY);
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// When the newest message from the other one that was seen was sent, so the tab knows whether to show its dot
export const CHAT_SEEN_KEY = "chat-seen-at";
