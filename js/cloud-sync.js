// js/cloud-sync.js
// Keeps what the two of them make in the app in Firebase, live: the memories on the map (shared by both accounts),
// and each account's own coupons and bricks. Built on the Firebase JS SDK (vendor/firebase-*.js), so:
// - every change on one phone shows on the other at once (onSnapshot), with no need to reopen the app;
// - the app keeps working without internet: Firestore keeps a copy on the phone and sends the changes when the
//   connection is back;
// - Firebase is the source of truth: what is deleted in the console is deleted on the phones too, and is never sent
//   back up.
//
// The app opens on a sign-in screen (an account Adam made in Firebase Authentication); the sign-in is kept on the
// phone after that. Signing in with a different account wipes the previous account's things from the phone.
//
// Firestore layout (the security rules are unchanged):
// - backups/{uid}: wallet (array), bricks (number), and giftsOpen (true, added by hand, opens the gift tab early)
// - shared/memories: items (a map of plan id -> plan), read and written by both accounts
// - shared/chat-state: who is online and what each has seen in the chat (chat.js), read and written by the two accounts only
// The chat (chat.js) uses the app and database set up here.

import {
  initializeApp,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  onAuthStateChanged,
  initializeFirestore,
  persistentLocalCache,
  doc,
  onSnapshot,
  deleteField,
  serverTimestamp,
} from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { setUpLoginScreen } from "./login-screen.js?v=c0efbc8f";
import { FIREBASE_PROJECT_ID, FIREBASE_API_KEY, ADAM_EMAIL } from "./firebase-config.js?v=c0efbc8f";
import { SYNCED_STATE } from "./sync-merge.js?v=c0efbc8f";
import { readSaved, writeSaved, sameData } from "./ui.js?v=c0efbc8f";
import { GIFTS_OPEN_KEY } from "./gift-unlock.js?v=c0efbc8f";

const app = initializeApp({ apiKey: FIREBASE_API_KEY, projectId: FIREBASE_PROJECT_ID, authDomain: `${FIREBASE_PROJECT_ID}.firebaseapp.com` });
// Where Firestore keeps its copy on the phone (dropped when it breaks, see below)
const FIRESTORE_DB = `firestore/[DEFAULT]/${FIREBASE_PROJECT_ID}/main`;
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
// A runaway loop of writes once filled the browser's storage with Firestore's queue, which stops Firestore (and the chat)
// altogether. When that queue is far beyond anything normal, it is dropped before Firestore starts, so it starts clean.
const STUCK_QUEUE_SIZE = 300;
await (async function dropStuckQueue() {
  try {
    const keys = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith("firestore_")) keys.push(key);
    }
    if (keys.filter((key) => key.startsWith("firestore_mutations_")).length < STUCK_QUEUE_SIZE) return;
    keys.forEach((key) => localStorage.removeItem(key));
    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase(FIRESTORE_DB);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
      setTimeout(resolve, 3000);
    });
  } catch {
    // Nothing to clean, or the storage is not reachable: Firestore starts as it is
  }
})();
// The app runs in one tab (one WebView in the Median app), so Firestore keeps its copy for one tab only. The tab-sharing
// mode put every pending write in localStorage too and gave the connection to whichever tab held a "primary" lease; in
// the app's WebView that lease could stay with a page that was gone, and then nothing was sent or received until the
// app's data was cleared. Its leftover entries in localStorage are dropped once here.
try {
  Object.keys(localStorage)
    .filter((key) => key.startsWith("firestore_"))
    .forEach((key) => localStorage.removeItem(key));
} catch {
  // No storage to clean
}
// Long polling instead of a streaming connection: some phone WebViews and networks hold a stream open without passing
// anything through it, so messages sat waiting; plain requests always get through
export const db = initializeFirestore(app, { localCache: persistentLocalCache(), experimentalForceLongPolling: true });

// When Firestore breaks inside (its saved copy on the phone can no longer be read), it stops sending and receiving for
// good, which used to need clearing the app's data. Its saved copy is dropped and the app opens again, once per open:
// what is in Firebase comes back by itself.
const FIRESTORE_RESET_KEY = "firestore-reset-at";
function recoverFromBrokenFirestore(reason) {
  const text = String(reason?.message ?? reason ?? "");
  if (!/FIRESTORE .*INTERNAL ASSERTION FAILED|IndexedDbTransactionError/.test(text)) return;
  try {
    const last = Number(sessionStorage.getItem(FIRESTORE_RESET_KEY)) || 0;
    if (Date.now() - last < 10 * 60 * 1000) return;
    sessionStorage.setItem(FIRESTORE_RESET_KEY, String(Date.now()));
  } catch {
    return;
  }
  const request = indexedDB.deleteDatabase(FIRESTORE_DB);
  const reload = () => location.reload();
  request.onsuccess = request.onerror = request.onblocked = reload;
  setTimeout(reload, 3000);
}
window.addEventListener("unhandledrejection", (event) => recoverFromBrokenFirestore(event.reason));
window.addEventListener("error", (event) => recoverFromBrokenFirestore(event.error ?? event.message));

// What theme.js reads before the first paint to know whether to show the sign-in screen: { uid, email, sdk: true }
const AUTH_KEY = "cloud-auth";
// Whose things are on this phone now (kept when the sign-in is gone, so the next sign-in knows whether to wipe them)
const OWNER_KEY = "cloud-owner";
const PLANS_KEY = "plans";
const WALLET_KEY = "coupon-wallet";
const BRICKS_KEY = "game-bricks";
// Everything on the phone that belongs to one account, wiped when another account signs in
const ACCOUNT_KEYS = [PLANS_KEY, WALLET_KEY, BRICKS_KEY, GIFTS_OPEN_KEY, "chat-seen-at", "chat-latest", "scratch-of-the-day", "scratch-order", "secret-found", "game-last-result", "open-when-today", "open-when-log", "open-when-discovered", "game-week-prizes", "game-week-notice", "menu", "menu-opened", "menu-decided", "menu-plate-3", "menu-open-shared"];

/** JSON with every object's keys sorted: Firestore hands maps back in its own key order, which must not count as a change. */
function stableJson(value) {
  const sortKeys = (item) => {
    if (Array.isArray(item)) return item.map(sortKeys);
    if (item && typeof item === "object") return Object.fromEntries(Object.keys(item).sort().map((key) => [key, sortKeys(item[key])]));
    return item;
  };
  return JSON.stringify(sortKeys(value));
}
const sameValue = (a, b) => stableJson(a) === stableJson(b);
// What was last sent for each synced thing, so the same value is never sent twice in a row (a guard against loops)
const lastSent = {};

/** Joins the synced things on the phone with Firebase's copy: the phone gets what it missed, Firebase what it lacks. */
function joinState(snapshot, state) {
  const behind = {};
  const restored = [];
  Object.entries(SYNCED_STATE).forEach(([key, join]) => {
    const server = state[key] ?? null;
    const local = readSaved(key, null);
    const joined = join(local, server);
    if (joined === null) return;
    if (!sameValue(joined, local) && putLocal(key, joined)) restored.push(key);
    if (sameValue(joined, server)) lastSent[key] = stableJson(server);
    else if (lastSent[key] !== stableJson(joined)) {
      behind[key] = joined;
      lastSent[key] = stableJson(joined);
    }
  });
  if (Object.keys(behind).length) setDoc(snapshot.ref, { state: behind, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
  if (restored.length) document.dispatchEvent(new CustomEvent("state:restored", { detail: restored }));
}

/** Sends one synced thing changed on this phone. */
function pushState(key) {
  if (!user || !personalReady) return;
  const value = readSaved(key, null);
  if (value === null || lastSent[key] === stableJson(value)) return;
  lastSent[key] = stableJson(value);
  setDoc(doc(db, "backups", user.uid), { state: { [key]: value }, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}

let user = null;
let authAnswered = false;
let unsubscribers = [];
// The memories as Firebase last had them, so a change on the phone is sent as the plans added, changed or deleted
let serverPlans = null;
let personalReady = false;
let sharedMoveTried = false;

export const isSignedIn = () => Boolean(user);
/** The sign-in token of the account on this phone, for the app's own server function (see chat-notify.js). */
export const idToken = () => user?.getIdToken();
/** The email of the account signed in on this phone ("" when none). */
// Until Firebase first answers, the phone's copy of the sign-in says who it is, so the words do not start as hers and change
export const signedInEmail = () => (user?.email ?? (authAnswered ? "" : readSaved(AUTH_KEY, null)?.email) ?? "").toLowerCase();
/** Whether Adam's own account is the one signed in on this phone. */
export const isAdam = () => signedInEmail() === ADAM_EMAIL;
/** Picks the words for whoever is signed in: Nour gets `toHer`, Adam `toHim`. */
export const say = (toHer, toHim) => (isAdam() ? toHim : toHer);
/** The key of this account's own entry in a shared document, and of the other one's. */
export const myRole = () => say("nour", "adam");
export const partnerRole = () => say("adam", "nour");

/**
 * Follows one shared document live for whoever is signed in, and starts again whenever the account changes.
 * `reset` runs on every change of account (signed out too), before the document is followed again; `onData` gets each
 * snapshot. With no access or no internet, what was last seen stays.
 */
export function followSharedDoc(ref, { reset, onData }) {
  let stop = null;
  const listen = () => {
    stop?.();
    stop = null;
    reset?.();
    if (isSignedIn())
      stop = onSnapshot(ref, onData, () => {});
  };
  document.addEventListener("cloud:account", listen);
  listen();
}

/** Writes a value into the phone's storage without it being sent back up (it came from Firebase). */
function putLocal(key, value) {
  const text = JSON.stringify(value);
  try {
    if (localStorage.getItem(key) === text) return false;
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

function removeLocal(key) {
  try {
    if (localStorage.getItem(key) === null) return false;
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const sortPlans = (plans) => plans.sort((a, b) => parseInt(a.id, 36) - parseInt(b.id, 36));
/** The memories, from the shared document: shows on the phone what Firebase has. */
function onShared(snapshot) {
  // Offline before anything was ever read: nothing known yet, so the phone keeps what it has
  if (!snapshot.exists() && snapshot.metadata.fromCache) return;
  const data = snapshot.exists() ? snapshot.data() : {};
  // Documents from before the live version kept everything in one JSON text: move it into the map once
  if (data.items === undefined && typeof data.data === "string") {
    // It happens once per opening at most, so a refused write cannot start it again and again
    if (sharedMoveTried) return;
    sharedMoveTried = true;
    try {
      const old = JSON.parse(data.data);
      const items = Object.fromEntries((Array.isArray(old.plans) ? old.plans : []).filter((plan) => plan?.id).map((plan) => [plan.id, plan]));
      setDoc(snapshot.ref, { items, data: deleteField(), updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    } catch {
      // Unreadable old copy: start from an empty map
    }
    return;
  }
  serverPlans = data.items && typeof data.items === "object" ? data.items : {};
  const plans = sortPlans(Object.values(serverPlans).filter((plan) => plan?.id));
  if (putLocal(PLANS_KEY, plans)) document.dispatchEvent(new Event("cloud:restored"));
}

/** The account's own things: coupons, bricks and whether the gift tab is open. */
function onPersonal(snapshot) {
  if (!snapshot.exists() && snapshot.metadata.fromCache) return;
  const data = snapshot.exists() ? snapshot.data() : {};
  if (data.wallet === undefined && data.bricks === undefined && typeof data.data === "string") {
    try {
      const old = JSON.parse(data.data);
      setDoc(
        snapshot.ref,
        { wallet: Array.isArray(old["coupon-wallet"]) ? old["coupon-wallet"] : [], bricks: Number(old["game-bricks"]) || 0, data: deleteField(), updatedAt: serverTimestamp() },
        { merge: true },
      ).catch(() => {});
    } catch {
      // Unreadable old copy: start empty
    }
    return;
  }
  personalReady = true;
  let changed = putLocal(WALLET_KEY, Array.isArray(data.wallet) ? data.wallet : []);
  changed = putLocal(BRICKS_KEY, Number(data.bricks) || 0) || changed;
  if (changed) document.dispatchEvent(new Event("cloud:restored"));
  joinState(snapshot, data.state && typeof data.state === "object" ? data.state : {});
  const open = data.giftsOpen === true;
  if (readSaved(GIFTS_OPEN_KEY, false) !== open) {
    putLocal(GIFTS_OPEN_KEY, open);
    document.dispatchEvent(new Event("gift:unlocked"));
  }
}

/** Sends the memories changed on this phone: only the plans added, edited or deleted here. */
function pushPlans() {
  if (!user || !serverPlans) return;
  const local = readSaved(PLANS_KEY, []);
  const localById = new Map((Array.isArray(local) ? local : []).filter((plan) => plan?.id).map((plan) => [plan.id, plan]));
  const items = {};
  localById.forEach((plan, id) => {
    if (!serverPlans[id] || !sameData(serverPlans[id], plan)) items[id] = plan;
  });
  Object.keys(serverPlans).forEach((id) => {
    if (!localById.has(id)) items[id] = deleteField();
  });
  if (Object.keys(items).length === 0) return;
  setDoc(doc(db, "shared", "memories"), { items, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}

function pushPersonal() {
  if (!user || !personalReady) return;
  const wallet = readSaved(WALLET_KEY, []);
  setDoc(
    doc(db, "backups", user.uid),
    { wallet: Array.isArray(wallet) ? wallet : [], bricks: Number(readSaved(BRICKS_KEY, 0)) || 0, updatedAt: serverTimestamp() },
    { merge: true },
  ).catch(() => {});
}

/** Starts listening to the account's documents (and stops listening to the previous account's). */
function listen() {
  unsubscribers.forEach((stop) => stop());
  unsubscribers = [];
  serverPlans = null;
  personalReady = false;
  if (!user) return;
  unsubscribers.push(onSnapshot(doc(db, "backups", user.uid), onPersonal, () => {}));
  unsubscribers.push(onSnapshot(doc(db, "shared", "memories"), onShared, () => {}));
}

/** Clears the previous account's things off the phone when a different account signs in. */
function adoptAccount(next) {
  const owner = readSaved(OWNER_KEY, null) ?? readSaved(AUTH_KEY, null)?.uid ?? null;
  if (owner && owner !== next.uid) {
    let changed = false;
    ACCOUNT_KEYS.forEach((key) => {
      changed = removeLocal(key) || changed;
    });
    if (changed) document.dispatchEvent(new Event("cloud:restored"));
  }
  writeSaved(OWNER_KEY, next.uid);
  writeSaved(AUTH_KEY, { uid: next.uid, email: next.email ?? "", sdk: true });
  // The admin has every section open, so the tabs look again at who is signed in
  document.dispatchEvent(new Event("gift:unlocked"));
}

// ---------- The sign-in screen ----------

// The form and the keyboard handling live in login-screen.js; what follows is what depends on who is signed in.
setUpLoginScreen(auth);

/** Puts the sign-in screen back (the kept sign-in is gone or was made before the live version). */
function requireSignIn() {
  const saved = readSaved(AUTH_KEY, null);
  if (saved?.uid && !readSaved(OWNER_KEY, null)) writeSaved(OWNER_KEY, saved.uid);
  localStorage.removeItem(AUTH_KEY);
  document.documentElement.dataset.auth = "needed";
}

onAuthStateChanged(auth, (next) => {
  const before = user?.uid;
  user = next;
  authAnswered = true;
  if (next) {
    if (before !== next.uid) {
      adoptAccount(next);
      listen();
      document.dispatchEvent(new Event("cloud:account"));
    }
  } else {
    listen();
    requireSignIn();
    document.dispatchEvent(new Event("cloud:account"));
  }
});

// Every change on the phone goes up right away (Firestore queues it while offline; see writeSaved in ui.js)
document.addEventListener("store:write", (event) => {
  if (event.detail === PLANS_KEY) pushPlans();
  else if (event.detail === WALLET_KEY || event.detail === BRICKS_KEY) pushPersonal();
  else if (event.detail in SYNCED_STATE) pushState(event.detail);
});
