// js/jar-store.js
// The love jar's papers, shared live in shared/jar (field `notes`, one entry per paper: { id, text, by, at, month }).
// Each of the two drops papers about something sweet the other one did; the page keeps them covered until the jar
// opens on the last day of the month (jarOpenMonth). The rules about time are pure functions, so they are easy to test.

import { db, followSharedDoc, myRole } from "./cloud-sync.js?v=c0efbc8f";
import { doc } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { dayKey, pad2 } from "./date-utils.js?v=c0efbc8f";

const jarRef = doc(db, "shared", "jar");
// The days into a new month that the last month's jar still shows open
const OPEN_DAYS_AFTER = 2;
let notes = [];

/** "2026-12" for a date: the month a paper belongs to. */
export const monthKeyOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;

/** The month whose jar is open on this date (its last day, and the first two days after it), or null while it is closed. */
export function jarOpenMonth(date = new Date()) {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  if (date.getDate() === lastDay) return monthKeyOf(date);
  if (date.getDate() <= OPEN_DAYS_AFTER) return monthKeyOf(new Date(date.getFullYear(), date.getMonth() - 1, 1));
  return null;
}

/** How many days are left until this month's jar opens (0 on its last day). */
export function daysUntilOpen(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() - date.getDate();
}

/** Every paper of a month, oldest first. */
export const papersOf = (month) => notes.filter((note) => note.month === month).sort((a, b) => a.at - b.at);

/** The papers this account wrote in a month. */
export const myPapersOf = (month) => papersOf(month).filter((note) => note.by === myRole());

/** Whether this account already dropped a paper today. */
export const wroteToday = () => notes.some((note) => note.by === myRole() && dayKey(new Date(note.at)) === dayKey());

/** Drops a paper into this month's jar in the name of whoever is signed in. */
export function addPaper(text) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const note = { id, text, by: myRole(), at: Date.now(), month: monthKeyOf(new Date()) };
  notes = [...notes, note];
  document.dispatchEvent(new Event("jar:notes"));
  setDoc(jarRef, { notes: { [id]: note } }, { merge: true }).catch(() => {});
}

// Follows the document for whoever is signed in, and starts again when the account changes
followSharedDoc(jarRef, {
  reset: () => {
    notes = [];
  },
  onData: (snapshot) => {
    notes = Object.values(snapshot.exists() ? (snapshot.data().notes ?? {}) : {}).filter((note) => note?.id && note.text);
    document.dispatchEvent(new Event("jar:notes"));
  },
});
