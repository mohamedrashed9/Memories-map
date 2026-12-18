// js/chat-notify.js
// Phone notifications for the chat: a new message from the other one shows as a notification while the chat is not in
// front of them. There is no server behind this, so it only works while the app is still running (open or in the
// background). For a closed app, the sender's phone also asks /api/notify to push it (functions/api/notify.js; the
// push itself is shown by sw.js). Inside the Android app (Capacitor) the phone gets its pushes through Firebase Cloud
// Messaging instead: its FCM token is saved in place of the browser's address. Started by chat.js: setUpNotifications.

import { db, isSignedIn, idToken, myRole } from "./cloud-sync.js?v=c0efbc8f";
import { doc } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { ADAM_EMAIL } from "./firebase-config.js?v=c0efbc8f";
import { VAPID_PUBLIC_KEY } from "./push-config.js?v=c0efbc8f";
import { isAndroidApp } from "./ui.js?v=c0efbc8f";

/** What chat.js hands over: whether the chat page is in front, and the name to write above a message. */
let host = null;

/** Moves to the chat page through the app's own navigation (tabs.js), so Back from it works like from its tab. */
export const openChatPage = () => {
  if (!host.isOpen()) document.dispatchEvent(new CustomEvent("app:open", { detail: "chat" }));
};

const canNotify = () => "Notification" in window && "serviceWorker" in navigator;

/** The push plugin of the Android app, or null in a browser. */
/** The push plugin of the Android app, or null in a browser. The live site has only Capacitor's native bridge (no
 * @capacitor/core, so no registerPlugin): the plugin is reached through the bridge's nativePromise and addListener. */
function appPush() {
  if (!isAndroidApp()) return null;
  const bridge = window.Capacitor;
  const call = (method) => () => bridge.nativePromise("PushNotifications", method, {});
  return {
    checkPermissions: call("checkPermissions"),
    requestPermissions: call("requestPermissions"),
    register: call("register"),
    addListener: (event, callback) => bridge.addListener("PushNotifications", event, callback),
  };
}

/** Saves where this phone's pushes go (a browser's subscription or the app's FCM token) in shared/chat-state. */
const savePushAddress = (address) => setDoc(doc(db, "shared", "chat-state"), { [myRole()]: { push: JSON.stringify(address) } }, { merge: true });

/** Inside the Android app: asks for notifications once, registers with FCM, saves the token, and opens the chat when a
 * notification is tapped. */
async function setUpAppPush(push) {
  push.addListener("registration", ({ value }) => {
    if (isSignedIn()) savePushAddress({ fcm: value }).catch((error) => console.warn("[push] the token was not saved:", error));
  });
  push.addListener("pushNotificationActionPerformed", openChatPage);
  const register = async () => {
    if (!isSignedIn()) return;
    let { receive } = await push.checkPermissions();
    if (receive === "prompt" || receive === "prompt-with-rationale") ({ receive } = await push.requestPermissions());
    if (receive === "granted") await push.register();
  };
  // The token is saved again at every sign-in, as it can change
  document.addEventListener("cloud:account", () => register().catch(() => {}));
  await register().catch((error) => console.warn("[push] the app could not register:", error));
}

/**
 * Asks for notifications as soon as the app is opened, while they are off and were never answered. Chrome hides (or
 * blocks for good) a request that pops up by itself, so it goes with the first tap in the app, which it trusts.
 */
async function askForNotifications() {
  if (!canNotify() || Notification.permission !== "default") {
    document.removeEventListener("pointerup", askForNotifications, true);
    return;
  }
  // Signed out (the tap was on the sign-in screen): wait for the next tap
  if (!isSignedIn()) return;
  document.removeEventListener("pointerup", askForNotifications, true);
  try {
    await Notification.requestPermission();
    await subscribeToPush();
  } catch {
    // An old browser without the promise form: nothing more to do
  }
}

/** What a notification says for a message. */
const bodyOf = (message) => (message.image ? `${message.text ? `${message.text} · ` : ""}صورة 📷` : message.byApp ? `${message.text} ✨` : message.text);

/** Keeps this phone's push address in shared/chat-state, where the other one's messages are sent from. */
async function subscribeToPush() {
  if (!canNotify() || !("PushManager" in window) || Notification.permission !== "granted") return;
  if (!VAPID_PUBLIC_KEY || !isSignedIn()) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_PUBLIC_KEY }));
    await savePushAddress(subscription);
  } catch (error) {
    console.warn("[push] this phone could not subscribe:", error);
  }
}

/** Pushes a message just sent to the other one's phone, so it reaches them with the app closed. */
export async function sendPush(message) {
  try {
    await fetch("/api/notify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: await idToken(), id: message.id, body: bodyOf(message) }),
      keepalive: true,
    });
  } catch {
    // No connection to the function: the message itself is already sent
  }
}

export async function notify(message) {
  if (!canNotify() || Notification.permission !== "granted") return;
  if (host.isOpen() && !document.hidden) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const sender = message.from === ADAM_EMAIL ? "Adam" : "Nour";
    // sw.js draws it, adding to the messages already waiting there
    registration.active?.postMessage({
      type: "chat-notification",
      id: message.id,
      title: sender,
      body: bodyOf(message),
      icon: "images/site/notify-photo-full.png",
    });
  } catch {
    // No notifications on this phone: the dot on the chat tab still shows the new message
  }
}

/** The messages are being read in the chat: their notification is done with, and the next one starts afresh. */
export async function clearNotifications() {
  if (!canNotify()) return;
  const registration = await navigator.serviceWorker.ready;
  (await registration.getNotifications({ tag: "chat" })).forEach((notification) => notification.close());
}

/** Starts the permission request and the tap-on-notification listener. Called once by chat.js. */
export function setUpNotifications(chatHost) {
  host = chatHost;
  const push = appPush();
  if (push) {
    setUpAppPush(push).catch((error) => console.warn("[push] the app push could not start:", error));
    return;
  }
  document.addEventListener("pointerup", askForNotifications, true);
  document.addEventListener("story:open", askForNotifications, { once: true });
  // Already allowed before: the address is saved again at every sign-in, as it can change
  document.addEventListener("cloud:account", subscribeToPush);
  subscribeToPush();

  // The notification was tapped while the app was still running: show the chat
  navigator.serviceWorker?.addEventListener("message", (event) => {
    if (event.data?.type === "open-chat") openChatPage();
    // sw.js asks before showing a pushed message
    if (event.data?.type === "is-chat-open") event.ports[0]?.postMessage(host.isOpen() && !document.hidden);
  });
}
