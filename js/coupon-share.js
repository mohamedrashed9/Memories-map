// js/coupon-share.js
// What each of the two got on today's scratch card, shared live through shared/coupons in Firebase, so:
// - the two never get the same gift on the same day (scratch.js picks around the other one's gift);
// - each one sees, under the page's title, the other one's gift of the day once it was scratched.
//
// Firestore: shared/coupons → days: { "<day>": { adam: { id, scratched }, nour: { id, scratched } } }, and
// lastUsed: { adam: { id, day, title, icon, cancelled }, nour: … }, the last coupon each one used, so the other one's
// veto coupon knows what it cancels.
// Only the last few days are kept. Both of them read and write it; the test account only reads it.

import { doc, deleteField, serverTimestamp } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { db, isSignedIn, myRole, partnerRole, followSharedDoc } from "./cloud-sync.js?v=c0efbc8f";
import { dayKey, MS_PER_DAY } from "./date-utils.js?v=c0efbc8f";

const couponsDoc = doc(db, "shared", "coupons");
// Days older than this many days are cleared from the document whenever a new pick is written
const KEEP_DAYS = 3;

let days = {};
let lastUsed = {};


/** The other one's card today ({ id, scratched }), or null when they have none yet (or it is not known yet). */
export const partnerToday = () => days[dayKey()]?.[partnerRole()] ?? null;

/** This account's card today as Firebase has it, or null. */
export const mineToday = () => days[dayKey()]?.[myRole()] ?? null;

/** The last coupon the other one used ({ id, day, title, icon, cancelled }), or null. */
export const partnerLastUsed = () => lastUsed[partnerRole()] ?? null;

/** The last coupon this account used, or null. */
export const myLastUsed = () => lastUsed[myRole()] ?? null;

/** Remembers the coupon this account just used, in this account's own words. */
export function shareUsed(coupon, day) {
  if (!isSignedIn()) return;
  const entry = { id: coupon.id, day, title: coupon.title, icon: coupon.icon, cancelled: false };
  lastUsed = { ...lastUsed, [myRole()]: entry };
  setDoc(couponsDoc, { lastUsed: { [myRole()]: entry }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}

/** Marks the other one's last coupon as cancelled (by a veto coupon). */
export function cancelPartnerLast() {
  if (!isSignedIn() || !partnerLastUsed()) return;
  lastUsed = { ...lastUsed, [partnerRole()]: { ...partnerLastUsed(), cancelled: true } };
  setDoc(couponsDoc, { lastUsed: { [partnerRole()]: { cancelled: true } }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}

/** Writes this account's card of the day. */
export function sharePick({ day, couponId, scratched }) {
  if (!isSignedIn()) return;
  // Firebase already has exactly this card: nothing to send
  const known = days[day]?.[myRole()];
  if (known && known.id === couponId && Boolean(known.scratched) === Boolean(scratched)) return;
  const update = { [day]: { [myRole()]: { id: couponId, scratched: Boolean(scratched) } } };
  const oldest = dayKey(new Date(Date.now() - KEEP_DAYS * MS_PER_DAY));
  Object.keys(days).forEach((key) => {
    if (key < oldest) update[key] = deleteField();
  });
  setDoc(couponsDoc, { days: update, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}

followSharedDoc(couponsDoc, {
  reset: () => {
    days = {};
    lastUsed = {};
    document.dispatchEvent(new Event("coupons:shared"));
  },
  onData: (snapshot) => {
    if (!snapshot.exists() && snapshot.metadata.fromCache) return;
    const data = snapshot.exists() ? snapshot.data() : {};
    days = data.days && typeof data.days === "object" ? data.days : {};
    lastUsed = data.lastUsed && typeof data.lastUsed === "object" ? data.lastUsed : {};
    document.dispatchEvent(new Event("coupons:shared"));
  },
});
