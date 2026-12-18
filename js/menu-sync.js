// js/menu-sync.js
// Keeps Our Menu in step with Firebase, live, for both accounts: the dishes are a map in one shared document,
// shared/menu (field `items`, one entry per dish id), the same shape as the memories in shared/memories (see cloud-sync.js).
// What Firebase has shows on the phone; what changes on the phone goes up as the dishes added, changed or deleted.
// The admin (test account) reads and changes the shared menu too; only while it is empty does it keep its own local copy.

import { db, followSharedDoc, isSignedIn } from "./cloud-sync.js?v=c0efbc8f";
import { doc, deleteField, serverTimestamp } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { MENU_KEY, loadDishes, seedDishes, seedLunchDishes, seedVermicelliRice, seedSingleMahshi, seedPastas } from "./menu-store.js?v=c0efbc8f";
import { sameData } from "./ui.js?v=c0efbc8f";


const menuRef = doc(db, "shared", "menu");
// The dishes as Firebase last had them (null until the first answer), so a change on the phone is sent as the dishes
// added, changed or deleted
let serverItems = null;

/** Writes the dishes into the phone's storage without sending them back up (they came from Firebase). Returns whether they changed. */
function putLocal(dishes) {
  const text = JSON.stringify(dishes);
  try {
    if (localStorage.getItem(MENU_KEY) === text) return false;
    localStorage.setItem(MENU_KEY, text);
    return true;
  } catch {
    return false;
  }
}

/** The shared document changed: shows on the phone what Firebase has. */
function onMenu(snapshot) {
  // Offline before anything was ever read: nothing known yet, so the phone keeps what it has (and sends it once online)
  if (!snapshot.exists() && snapshot.metadata.fromCache) {
    serverItems ??= {};
    return;
  }
  const data = snapshot.exists() ? snapshot.data() : {};
  serverItems = data.items && typeof data.items === "object" ? data.items : {};
  const dishes = Object.values(serverItems)
    .filter((dish) => dish?.id)
    .sort((a, b) => parseInt(a.id, 36) - parseInt(b.id, 36));
  if (putLocal(dishes)) document.dispatchEvent(new Event("menu:restored"));
  // The first time either of them opens the app with this feature, the ready-made Egyptian dishes are added for both
  // (seeded: 2 = the second set, with the categories; the first time it was `true`)
  // The lunches added later have their own mark, so a phone still on the older app does not add the first sets again
  if (isSignedIn()) {
    const first = data.seeded !== 2;
    if (first) seedDishes();
    if (first || !data.lunches) seedLunchDishes();
    if (first || !data.vermicelli) seedVermicelliRice();
    if (first || !data.mahshi) seedSingleMahshi();
    if (first || !data.pastas) seedPastas();
    if (first || !data.lunches || !data.vermicelli || !data.mahshi || !data.pastas) setDoc(menuRef, { seeded: 2, lunches: true, vermicelli: true, mahshi: true, pastas: true }, { merge: true }).catch(() => {});
  }
}

/** Sends the dishes changed on this phone: only the ones added, edited or deleted here. */
function pushMenu() {
  if (!isSignedIn() || serverItems === null) return;
  const localById = new Map(loadDishes().map((dish) => [dish.id, dish]));
  const items = {};
  localById.forEach((dish, id) => {
    if (!serverItems[id] || !sameData(serverItems[id], dish)) items[id] = dish;
  });
  Object.keys(serverItems).forEach((id) => {
    if (!localById.has(id)) items[id] = deleteField();
  });
  if (Object.keys(items).length === 0) return;
  setDoc(menuRef, { items, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}

// Follows the document for whoever is signed in, and starts again when the account changes
followSharedDoc(menuRef, {
  reset: () => {
    serverItems = null;
  },
  onData: onMenu,
});

// Every change on the phone goes up right away (Firestore queues it while offline; see writeSaved in ui.js)
document.addEventListener("store:write", (event) => {
  if (event.detail === MENU_KEY) pushMenu();
});

