// js/write-guard.js
// A safety net for the free Firebase plan (20,000 writes a day for the whole app). Every setDoc of the app goes through
// here; chat messages (addDoc) do not, so a message is never held back. If some bug ever makes the app write the same
// document over and over (two phones answering each other, a listener writing back what it just read), the writes to
// that document stop for a while instead of eating the day's quota, and the console says which document it was.
// Normal use never comes near these limits: a document changes a few times a minute at most.

import { setDoc as firebaseSetDoc } from "../vendor/firebase-13.5.0.js";

// The same document written this many times within a minute is a loop: it is left alone for BLOCK_MS
const SAME_DOC_PER_MINUTE = 30;
// All documents together, within ten minutes: past this the app stops writing for BLOCK_MS
const ALL_DOCS_PER_TEN_MINUTES = 400;
const MINUTE_MS = 60 * 1000;
const BLOCK_MS = 10 * MINUTE_MS;

const recentByPath = new Map();
let recentAll = [];
const blockedUntil = new Map();
let allBlockedUntil = 0;

/** Keeps only the times within the last `windowMs`. */
const within = (times, now, windowMs) => times.filter((time) => now - time < windowMs);

/** Whether a write to `path` may go now; counts it when it may. */
function mayWrite(path) {
  const now = Date.now();
  if (now < allBlockedUntil || now < (blockedUntil.get(path) ?? 0)) return false;
  const forPath = within(recentByPath.get(path) ?? [], now, MINUTE_MS);
  recentAll = within(recentAll, now, 10 * MINUTE_MS);
  if (forPath.length >= SAME_DOC_PER_MINUTE) {
    blockedUntil.set(path, now + BLOCK_MS);
    console.warn(`[write-guard] ${path} was written ${forPath.length} times in a minute: paused for 10 minutes`);
    return false;
  }
  if (recentAll.length >= ALL_DOCS_PER_TEN_MINUTES) {
    allBlockedUntil = now + BLOCK_MS;
    console.warn(`[write-guard] ${recentAll.length} writes in 10 minutes: all writes paused for 10 minutes`);
    return false;
  }
  forPath.push(now);
  recentByPath.set(path, forPath);
  recentAll.push(now);
  return true;
}

/** setDoc, unless this document (or the app as a whole) is writing far more than any real use would. */
export function setDoc(ref, data, options) {
  if (!mayWrite(ref.path)) return Promise.resolve();
  return options === undefined ? firebaseSetDoc(ref, data) : firebaseSetDoc(ref, data, options);
}
