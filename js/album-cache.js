// js/album-cache.js
// The phone's own copy of the added album photos (IndexedDB), so each one is downloaded from Firebase only once.
// album-store.js keeps it up to date. Every call here fails quietly: with no storage the album still works, it only
// downloads the photos again next time.

const DB_NAME = "our-story-album";
const PHOTOS = "photos";
const META = "meta";
const SYNCED_KEY = "syncedAt";

let opening = null;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(PHOTOS, { keyPath: "id" });
      request.result.createObjectStore(META);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

const done = (transaction) =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });

/** What the phone has: { photos, syncedAt } (the time of the newest photo the server has sent, 0 when none). */
export async function readCache() {
  try {
    const transaction = (await open()).transaction([PHOTOS, META]);
    const photos = transaction.objectStore(PHOTOS).getAll();
    const syncedAt = transaction.objectStore(META).get(SYNCED_KEY);
    await done(transaction);
    return { photos: photos.result, syncedAt: Number(syncedAt.result) || 0 };
  } catch {
    return { photos: [], syncedAt: 0 };
  }
}

/** Saves and removes photos, and moves `syncedAt` when given, all at once (so it never runs ahead of the photos). */
export async function writeCache({ put = [], remove = [], syncedAt = 0 }) {
  try {
    const transaction = (await open()).transaction([PHOTOS, META], "readwrite");
    const photos = transaction.objectStore(PHOTOS);
    put.forEach((photo) => photos.put(photo));
    remove.forEach((id) => photos.delete(id));
    if (syncedAt) transaction.objectStore(META).put(syncedAt, SYNCED_KEY);
    await done(transaction);
  } catch {}
}
