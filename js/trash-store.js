// js/trash-store.js
// The deleted memories of the map and days of the timeline, kept for 30 days in shared/trash in Firebase:
//   items: { "<kind>_<id>": { kind: "plan" | "moment", id, data, at } }
// (Deleted photos stay in their own documents, see album-store.js.) One trash for the two of them: "restore" brings a
// thing back for both, "delete for good" takes it out for both, and after 30 days it goes by itself.

import { db, followSharedDoc, isSignedIn } from "./cloud-sync.js?v=c0efbc8f";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { loadPlans } from "./plan-store.js?v=c0efbc8f";
import { doc, deleteField, serverTimestamp } from "../vendor/firebase-13.5.0.js";

export const TRASH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const trashDoc = doc(db, "shared", "trash");

/** Whether a thing has been in the trash for the whole 30 days. */
export const isExpired = (entry) => Date.now() - (Number(entry.at) || 0) >= TRASH_DAYS * DAY_MS;
/** How many days a thing still has in the trash (at least 1 while it is there). */
export const daysLeft = (entry) => Math.max(1, Math.ceil(TRASH_DAYS - (Date.now() - (Number(entry.at) || 0)) / DAY_MS));

let shared = {};
const listeners = new Set();
const changed = () => listeners.forEach((listener) => listener());
/** Runs `listener` whenever the trash changes. */
export const onTrashChange = (listener) => listeners.add(listener);

const keyOf = (kind, id) => `${kind}_${id}`;
const write = (items) => setDoc(trashDoc, { items, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});

/** What the trash holds of one kind, the latest deleted first (goneUs: deleted for good by an older app). */
export function trashed(kind) {
  return Object.values(shared)
    .filter((entry) => entry?.kind === kind && entry.data && !entry.goneUs && !isExpired(entry))
    .sort((a, b) => b.at - a.at);
}

const newEntry = (kind, data) => ({ kind, id: data.id, data, at: Date.now() });

/** Keeps a copy of a memory that is about to be taken off the map. */
export function keepPlan(plan) {
  if (!isSignedIn()) return;
  const entry = newEntry("plan", plan);
  shared = { ...shared, [keyOf("plan", plan.id)]: entry };
  write({ [keyOf("plan", plan.id)]: entry });
  changed();
}

/** Keeps a copy of a day that is about to be taken off the timeline. */
export function keepMoment(moment) {
  if (!isSignedIn()) return;
  const entry = newEntry("moment", moment);
  shared = { ...shared, [keyOf("moment", moment.id)]: entry };
  write({ [keyOf("moment", moment.id)]: entry });
  changed();
}

/** Takes an entry out of the trash altogether: it was restored, or deleted for good. */
export function forget(entry) {
  const key = keyOf(entry.kind, entry.id);
  const { [key]: _, ...rest } = shared;
  shared = rest;
  write({ [key]: deleteField() });
  changed();
}

/** Deletes a memory or a day for good, for both of them. */
export const deleteForever = forget;

/** Puts a deleted memory back on the map, for everyone. */
export function restorePlan(entry) {
  if (!loadPlans().some((plan) => plan.id === entry.id)) {
    setDoc(doc(db, "shared", "memories"), { items: { [entry.id]: entry.data }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
  }
  forget(entry);
}

followSharedDoc(trashDoc, {
  reset: () => {
    shared = {};
    changed();
  },
  onData: (snapshot) => {
    const items = snapshot.exists() ? snapshot.data().items : null;
    shared = items && typeof items === "object" ? items : {};
    // What has been there for 30 days is deleted for good
    if (!snapshot.metadata.fromCache) {
      const old = Object.entries(shared).filter(([, entry]) => isExpired(entry));
      if (old.length > 0) write(Object.fromEntries(old.map(([key]) => [key, deleteField()])));
    }
    changed();
  },
});
