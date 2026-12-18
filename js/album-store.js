// js/album-store.js
// The photos the two of them add to the album from their phones. There is no Firebase Storage in this project, so each
// photo is kept the way the chat keeps a picture: a small compressed JPEG data URL inside a Firestore document, here in
// shared/album/photos (fields: from, image, ratio, caption, at). The bundled photos (images/photos) are not in Firebase;
// a deleted one is only listed by its file in shared/trash (photos: { "001_jpg": { src, at, goneUs } }), and it
// stays listed (so hidden) after it left the trash (goneUs).
// Each added photo is downloaded once and kept on the phone (album-cache.js). After that only two things are asked for:
// the photos newer than the last one received, and the ones marked deleted (one that left that list was restored).
// A deleted photo is marked `deleted` (with `deletedAt`) and waits 30 days in the trash, then its picture is cleared,
// which is what frees its space (the app's Firebase bundle has no delete). Deleted for good, it is marked goneUs and its
// picture goes at once.

import { db, followSharedDoc, isSignedIn, signedInEmail } from "./cloud-sync.js?v=c0efbc8f";
import { isExpired } from "./trash-store.js?v=c0efbc8f";
import { PHOTO_POOL } from "./photos.js?v=c0efbc8f";
import { readSaved, writeSaved } from "./ui.js?v=c0efbc8f";
import { readCache, writeCache } from "./album-cache.js?v=c0efbc8f";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { isChatImage } from "./chat-send.js?v=c0efbc8f";
import { ADAM_EMAIL } from "./firebase-config.js?v=c0efbc8f";
import { collection, query, where, orderBy, onSnapshot, addDoc, doc, deleteField, serverTimestamp } from "../vendor/firebase-13.5.0.js";

// How many photos one "add" takes at most
export const MAX_PER_BATCH = 6;

const photosRef = collection(db, "shared", "album", "photos");

/** The added photos, oldest first; each is { id, src, ratio, caption, from, at, added: true }. */
let addedPhotos = [];
const listeners = new Set();

/** Runs `listener` now and whenever the added photos change (a photo added, deleted, or another account signed in). */
export function onAddedPhotos(listener) {
  listeners.add(listener);
  listener(addedPhotos);
}

const changed = () => listeners.forEach((listener) => listener(addedPhotos));

/** Whether this account may add photos: whoever of the two is signed in. */
export const canAddPhotos = () => isSignedIn();

/** The name of whoever added a photo, from their email. */
export const adderName = (photo) => (photo.from === ADAM_EMAIL ? "آدم" : "نور");

/** Whether the signed-in account added this photo (only then it can delete it). */
/** Saves compressed photos ({ src, ratio }) as the signed-in account's, with one caption for all. */
export function addPhotos(photos, caption = "") {
  photos.forEach(({ src, ratio }) => {
    addDoc(photosRef, { from: signedInEmail(), image: src, ratio, caption: caption.trim().slice(0, 140), at: serverTimestamp() }).catch(() => {});
  });
}

const photoDoc = (id) => doc(db, "shared", "album", "photos", id);
// The photos with a change still on its way to the server: its answer does not include it yet
const unsent = new Map();
function update(id, fields) {
  unsent.set(id, (unsent.get(id) ?? 0) + 1);
  const sent = () => (unsent.get(id) > 1 ? unsent.set(id, unsent.get(id) - 1) : unsent.delete(id));
  setDoc(photoDoc(id), fields, { merge: true }).then(sent, sent);
}

// The deleted bundled photos, kept on the phone too so a deleted one never flashes while Firebase is still answering
const HIDDEN_KEY = "photos-hidden";
const trashDoc = doc(db, "shared", "trash");
let hidden = readSaved(HIDDEN_KEY, {}) ?? {};
const bundledListeners = new Set();
export const onBundledPhotos = (listener) => bundledListeners.add(listener);
const bundledKey = (src) => src.split("/").pop().replace(/\./g, "_");

/** The bundled photos that were not deleted. */
export const bundledPhotos = () => PHOTO_POOL.filter((photo) => !hidden[bundledKey(photo.src)]);

function setHidden(next) {
  hidden = next;
  writeSaved(HIDDEN_KEY, hidden);
  bundledListeners.forEach((listener) => listener());
  trashChanged();
}

const writeHidden = (key, value) => setDoc(trashDoc, { photos: { [key]: value }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});

/** The deleted added photos still in the trash: { id, src, at, goneUs }. */
let deletedPhotos = [];
const trashListeners = new Set();
export const onTrashedPhotos = (listener) => trashListeners.add(listener);
const trashChanged = () => trashListeners.forEach((listener) => listener());

/** The photos in the trash, the latest deleted first. */
export function trashedPhotos() {
  const bundled = Object.entries(hidden).map(([id, entry]) => ({ ...entry, id, bundled: true }));
  return [...deletedPhotos, ...bundled].filter((photo) => !photo.goneUs && !isExpired(photo)).sort((a, b) => b.at - a.at);
}

/** Deletes a photo (added or bundled): it leaves the album on both phones and waits in the trash. */
export function deletePhoto(photo) {
  if (!photo.added) {
    const key = bundledKey(photo.src);
    const entry = { src: photo.src, at: Date.now(), goneUs: false };
    setHidden({ ...hidden, [key]: entry });
    writeHidden(key, entry);
    return;
  }
  const { id } = photo;
  const deletedAt = Date.now();
  change(id, { deleted: true, deletedAt, goneUs: false });
  update(id, { deleted: true, deletedAt, goneUs: false });
}

/** Brings a deleted photo back to the album, for everyone. */
export function restorePhoto(id) {
  if (hidden[id]) {
    const { [id]: _, ...rest } = hidden;
    setHidden(rest);
    writeHidden(id, deleteField());
    return;
  }
  change(id, { deleted: false, goneUs: false });
  update(id, { deleted: false, goneUs: false });
}

/** Deletes a photo for good, for both of them: an added one loses its picture at once. */
export function deletePhotoForever(photo) {
  if (photo.bundled) {
    setHidden({ ...hidden, [photo.id]: { ...hidden[photo.id], goneUs: true } });
    writeHidden(photo.id, { goneUs: true });
    return;
  }
  apply([], [photo.id]);
  update(photo.id, { goneUs: true, image: deleteField() });
}

const hasPicture = (data) => typeof data.image === "string" && isChatImage(data.image);

/** Every added photo the phone knows, deleted ones too, by id (the shape album-cache.js keeps). */
const records = new Map();

const FIELDS = ["src", "ratio", "caption", "from", "at", "deleted", "deletedAt", "goneUs"];
const same = (a, b) => a !== undefined && FIELDS.every((field) => a[field] === b[field]);

/** Rebuilds the album's and the trash's lists from the records, and tells whoever shows them. */
function publish() {
  const all = [...records.values()].sort((a, b) => a.at - b.at);
  addedPhotos = all
    .filter((record) => !record.deleted)
    .map(({ id, src, ratio, caption, from, at }) => ({ id, src, ratio, caption, from, at, added: true }));
  deletedPhotos = all
    .filter((record) => record.deleted)
    .map(({ id, src, deletedAt, goneUs }) => ({ id, src, at: deletedAt, goneUs }));
  changed();
  trashChanged();
}

/** Takes in new or changed records and removed ids, saving them on the phone; `keep: false` shows them only. */
function apply(put, remove = [], { keep = true, syncedAt = 0 } = {}) {
  const fresh = put.filter((record) => !same(records.get(record.id), record));
  const gone = remove.filter((id) => records.has(id));
  fresh.forEach((record) => records.set(record.id, record));
  gone.forEach((id) => records.delete(id));
  if (keep && (fresh.length || gone.length || syncedAt)) writeCache({ put: fresh, remove: gone, syncedAt });
  if (fresh.length || gone.length) publish();
}

const change = (id, fields) => {
  if (records.has(id)) apply([{ ...records.get(id), ...fields }]);
};

/** One document of the shared collection as a record, or null when it has no picture we show (any more). */
function toRecord(item) {
  const data = item.data({ serverTimestamps: "estimate" });
  if (!hasPicture(data)) return null;
  const record = {
    id: item.id,
    src: data.image,
    ratio: Number(data.ratio) || 1,
    caption: String(data.caption ?? ""),
    from: String(data.from ?? "").toLowerCase(),
    at: data.at?.toMillis?.() ?? Date.now(),
    deleted: data.deleted === true,
    deletedAt: Number(data.deletedAt) || 0,
    goneUs: data.goneUs === true,
  };
  // A photo that waited 30 days in the trash loses its picture here
  if (record.deleted && isExpired({ at: record.deletedAt })) {
    update(item.id, { image: deleteField() });
    return null;
  }
  return record;
}

/** The photos added since the last one received (all of them on a phone's first time). */
function onNewPhotos(snapshot) {
  const settled = [];
  const pending = [];
  const gone = [];
  let newest = 0;
  snapshot.docs.forEach((item) => {
    if (unsent.has(item.id)) return;
    const record = toRecord(item);
    if (!record) gone.push(item.id);
    else if (item.metadata.hasPendingWrites) pending.push(record);
    else {
      settled.push(record);
      newest = Math.max(newest, record.at);
    }
  });
  apply(pending, [], { keep: false });
  // Only the server's own answer says that nothing older is missing; the phone's Firebase cache may hold a part
  apply(settled, gone, { syncedAt: snapshot.metadata.fromCache ? 0 : newest });
}

/** The photos marked deleted, old or new: a record that is deleted here but no longer there was restored. */
function onDeletedPhotos(snapshot) {
  const put = [];
  const gone = [];
  const listed = new Set();
  snapshot.docs.forEach((item) => {
    listed.add(item.id);
    if (unsent.has(item.id)) return;
    const record = toRecord(item);
    if (record) put.push(record);
    else gone.push(item.id);
  });
  if (!snapshot.metadata.fromCache) {
    records.forEach((record) => {
      if (record.deleted && !listed.has(record.id) && !unsent.has(record.id)) put.push({ ...record, deleted: false, goneUs: false });
    });
  }
  apply(put, gone);
}

// How far back before the newest photo received to ask again: two added at the same moment may arrive out of order
const OVERLAP_MS = 10 * 1000;

let stops = [];
let account = 0;

/** Shows the phone's copy for whoever is signed in, then follows what changed; starts again when the account changes. */
async function followPhotos() {
  const mine = ++account;
  stops.forEach((stop) => stop());
  stops = [];
  records.clear();
  publish();
  if (!isSignedIn()) return;
  const cache = await readCache();
  if (mine !== account) return;
  cache.photos.forEach((record) => records.set(record.id, record));
  publish();
  const newer = cache.syncedAt ? [where("at", ">", new Date(cache.syncedAt - OVERLAP_MS))] : [];
  const live = { includeMetadataChanges: true };
  stops = [
    onSnapshot(query(photosRef, ...newer, orderBy("at")), live, onNewPhotos, () => {}),
    onSnapshot(query(photosRef, where("deleted", "==", true)), live, onDeletedPhotos, () => {}),
  ];
}

document.addEventListener("cloud:account", followPhotos);
// After this module's imports settle, so the listeners of album.js and trash.js are in place
queueMicrotask(followPhotos);

followSharedDoc(trashDoc, {
  reset: () => {},
  onData: (snapshot) => {
    // An empty answer from the phone's cache says nothing yet
    if (!snapshot.exists() && snapshot.metadata.fromCache) return;
    const photos = snapshot.exists() ? snapshot.data().photos : null;
    setHidden(photos && typeof photos === "object" ? photos : {});
  },
});
