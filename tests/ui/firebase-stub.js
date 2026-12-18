// tests/ui/firebase-stub.js
// A stand-in for the Firebase bundle (vendor/firebase-13.5.0.js) used only by the UI tests: the same functions the app
// imports, kept in memory inside the page. Nothing here ever talks to the real Firebase, so the tests can never touch
// your real memories, chat or coupons. Its accounts sign in with the password "pw", and it follows the same rules as
// the real security rules (only the couple read and write the shared data).
// window.__fb lets a test act like the Firebase console: read a document, change it, delete it, or add a chat message.

// The stand-in server keeps its data in window.name, which survives a reload of the same tab, so a reload finds the
// server as it was, just like the real Firebase
const SAVED_PREFIX = "__fbstore:";
const store = new Map(window.name.startsWith(SAVED_PREFIX) ? JSON.parse(window.name.slice(SAVED_PREFIX.length)) : []); // path -> data
const listeners = new Set();
const users = { "adam@example.com": "AI36", "nour@example.com": "Mz5N" };
const COUPLE = ["adam@example.com", "nour@example.com"];
let current = null;
// A signed-in user hands out a sign-in token, as the real one does (the stand-in token only names the account)
const withToken = (user) => user && Object.assign(user, { getIdToken: async () => `token:${user.email}` });
const authListeners = new Set();
let auto = Date.now(); // ids keep counting up across reloads
const DEL = { __del: true };
const TS = { __ts: true };
// Like the real Firestore, maps come back with their keys in sorted order, not the order they were written in
const sortKeys = (v) =>
  Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;
const clone = (v) => sortKeys(JSON.parse(JSON.stringify(v)));
function canRead(path) {
  if (!current) return false;
  if (path.startsWith("backups/")) return path === `backups/${current.uid}`;
  if (path.startsWith("shared/")) return COUPLE.includes(current.email);
  return false;
}
function canWrite(path) {
  if (!current) return false;
  if (path.startsWith("backups/")) return path === `backups/${current.uid}`;
  return COUPLE.includes(current.email);
}
function resolve(v) {
  if (v === TS) return { __time: Date.now() };
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = resolve(x);
    return o;
  }
  return v;
}
function mergeInto(target, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v === DEL) delete target[k];
    else if (v && typeof v === "object" && !Array.isArray(v) && v !== TS && !v.__time) {
      target[k] = target[k] && typeof target[k] === "object" && !Array.isArray(target[k]) ? target[k] : {};
      mergeInto(target[k], v);
    } else target[k] = resolve(v);
  }
}
function wrapTs(v) {
  if (v && v.__time) return { toMillis: () => v.__time };
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = wrapTs(x);
    return o;
  }
  return v;
}
function notify() {
  window.name = SAVED_PREFIX + JSON.stringify([...store.entries()]);
  // Like the real Firestore, listeners hear about a write a moment after it, never inside the write itself
  setTimeout(() => listeners.forEach((l) => l.fire()), 0);
}
// Each named app keeps its own sign-in, like the real one
let cookieName = "stubUser";
export const initializeApp = (c, name) => {
  if (name && name !== "[DEFAULT]") cookieName = `stubUser_${name}`;
  restoreUser();
  return { c };
};
export const initializeAuth = () => ({});
export const getAuth = () => ({});
export const indexedDBLocalPersistence = {};
export const browserLocalPersistence = {};
export function onAuthStateChanged(auth, cb) {
  authListeners.add(cb);
  // A test can make the sign-in answer late (window.__authDelay), like a phone opening the app cold
  setTimeout(() => cb(current), window.__authDelay ?? 10);
  return () => authListeners.delete(cb);
}
export async function signInWithEmailAndPassword(auth, email, password) {
  email = email.toLowerCase();
  if (!users[email] || password !== "pw") throw Object.assign(new Error("x"), { code: "auth/invalid-credential" });
  current = withToken({ uid: users[email], email });
  // Kept in a cookie, which the app never clears: the real Firebase keeps its sign-in apart from localStorage too
  document.cookie = `${cookieName}=${encodeURIComponent(JSON.stringify(current))}; path=/`;
  authListeners.forEach((cb) => cb(current));
  notify();
}
export async function signOut() {
  current = null;
  document.cookie = `${cookieName}=; path=/; max-age=0`;
  authListeners.forEach((cb) => cb(null));
}
function restoreUser() {
  try {
    current = withToken(JSON.parse(decodeURIComponent(document.cookie.match(new RegExp(`(?:^|; )${cookieName}=([^;]*)`))?.[1] ?? "null")));
  } catch {}
}
export const initializeFirestore = () => ({});
export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});
export const doc = (db, ...parts) => ({ path: parts.join("/") });
export const collection = (db, ...parts) => ({ path: parts.join("/"), coll: true });
export const query = (c, ...rest) => ({ ...c, limit: rest.find((part) => part?.limit)?.limit, filters: rest.filter((part) => part?.field) });
export const where = (field, op, value) => ({ field, op, value });
const matches = (data, { field, op, value }) => (op === "==" ? data[field] === value : data[field]?.__time > value.getTime());
export const orderBy = () => null;
export const limitToLast = (limit) => ({ limit });
export const deleteField = () => DEL;
export const serverTimestamp = () => TS;
export async function setDoc(ref, data, opts) {
  if (!canWrite(ref.path)) throw new Error("permission-denied");
  const existing = opts?.merge && store.has(ref.path) ? store.get(ref.path) : {};
  mergeInto(existing, data);
  store.set(ref.path, existing);
  // How many writes each document got, so a test can tell a runaway loop of writes
  window.__stubWrites = window.__stubWrites ?? {};
  window.__stubWrites[ref.path] = (window.__stubWrites[ref.path] ?? 0) + 1;
  notify();
}
export async function addDoc(c, data) {
  if (!canWrite(c.path)) throw new Error("permission-denied");
  const id = `m${++auto}`;
  const d = {};
  mergeInto(d, data);
  store.set(`${c.path}/${id}`, d);
  notify();
}
export function onSnapshot(ref, a, b, c) {
  const opts = typeof a === "object" && a && !a.call ? a : null;
  const next = opts ? b : a;
  const error = opts ? c : b;
  const l = {
    last: undefined,
    fire() {
      if (!canRead(ref.path)) {
        if (l.last !== "denied") {
          l.last = "denied";
          error?.(new Error("permission-denied"));
        }
        return;
      }
      if (ref.coll) {
        const docs = [...store.entries()]
          .filter(([p]) => p.startsWith(ref.path + "/") && !p.slice(ref.path.length + 1).includes("/"))
          .filter(([, d]) => (ref.filters ?? []).every((filter) => matches(d, filter)))
          .map(([p, d]) => ({ id: p.split("/").pop(), data: () => wrapTs(clone(d)), metadata: { hasPendingWrites: false } }))
          .sort((x, y) => x.data().at.toMillis() - y.data().at.toMillis())
          .slice(ref.limit ? -ref.limit : 0);
        const key = JSON.stringify(docs.map((d) => [d.id, d.data()]));
        if (key === l.last) return;
        l.last = key;
        // How many documents were sent, so a test can tell that a photo already on the phone is not asked for again
        window.__stubReads = [...(window.__stubReads ?? []), { path: ref.path, filters: (ref.filters ?? []).map((f) => f.field), ids: docs.map((d) => d.id) }];
        next({ docs, metadata: { fromCache: false } });
      } else {
        const d = store.get(ref.path);
        const key = JSON.stringify(d ?? null);
        if (key === l.last) return;
        l.last = key;
        next({ exists: () => d !== undefined, data: () => wrapTs(clone(d)), ref, metadata: { fromCache: false } });
      }
    },
  };
  listeners.add(l);
  setTimeout(() => l.fire(), 20);
  return () => listeners.delete(l);
}
// Test hooks: act as the console
window.__fb = {
  store,
  get: (p) => clone(store.get(p) ?? null),
  set: (p, d) => {
    store.set(p, d);
    notify();
  },
  del: (p) => {
    store.delete(p);
    notify();
  },
  delField: (p, f) => {
    const d = store.get(p);
    delete d.items[f];
    notify();
  },
  /** Many old messages at once, a minute apart and ending an hour ago, numbered from 1 (the oldest). */
  addMany: (from, count) => {
    const start = Date.now() - 3600000 - count * 60000;
    for (let i = 1; i <= count; i++) store.set(`shared/chat/messages/old${String(i).padStart(5, "0")}`, { from, text: `رسالة ${i}`, at: { __time: start + i * 60000 } });
    notify();
  },
  addMsg: (from, text) => {
    store.set(`shared/chat/messages/x${++auto}`, { from, text, at: { __time: Date.now() } });
    notify();
  },
};
