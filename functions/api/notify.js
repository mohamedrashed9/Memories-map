// functions/api/notify.js
// Cloudflare Pages Function, POST /api/notify: sends a notification of a chat message to the other one's phone, so it
// arrives even when their app is closed. A phone in the browser gets a Web Push (secret VAPID_PRIVATE_KEY, see
// make-push-keys.js); a phone with the Android app gets it through Firebase Cloud Messaging (secret
// FCM_SERVICE_ACCOUNT: the whole JSON key of the project's firebase-adminsdk service account).
// Who may call it is decided by Firestore: the caller's sign-in token has to be able to read shared/chat-state, which
// the security rules give to the two accounts only. The other one's push subscription is kept there too.

import { FIREBASE_PROJECT_ID, ADAM_EMAIL } from "../../js/firebase-config.js";
import { VAPID_PUBLIC_KEY } from "../../js/push-config.js";

const encoder = new TextEncoder();
const fromBase64Url = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
const toBase64Url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** One part of a JWT: a JSON object in base64url. */
const jwtPart = (value) => toBase64Url(encoder.encode(JSON.stringify(value)));
const join = (...parts) => {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  parts.forEach((part) => {
    all.set(part, offset);
    offset += part.length;
  });
  return all;
};

async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

/** Encrypts the notification for one phone (RFC 8291, aes128gcm). */
export async function encrypt(subscription, text) {
  const phoneKey = fromBase64Url(subscription.keys.p256dh);
  const authSecret = fromBase64Url(subscription.keys.auth);
  const ours = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const ourKey = new Uint8Array(await crypto.subtle.exportKey("raw", ours.publicKey));
  const theirs = await crypto.subtle.importKey("raw", phoneKey, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: theirs }, ours.privateKey, 256));
  const secret = await hkdf(authSecret, shared, join(encoder.encode("WebPush: info\0"), phoneKey, ourKey), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const contentKey = await hkdf(salt, secret, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, secret, encoder.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", contentKey, "AES-GCM", false, ["encrypt"]);
  // The 2 marks the last (and only) record
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, join(encoder.encode(text), new Uint8Array([2])));
  return join(salt, new Uint8Array([0, 0, 16, 0, ourKey.length]), ourKey, new Uint8Array(sealed));
}

/** The header that tells the push service the notification comes from this app (RFC 8292). */
export async function vapidHeader(endpoint, privateKey) {
  const point = fromBase64Url(VAPID_PUBLIC_KEY);
  const jwk = { kty: "EC", crv: "P-256", x: toBase64Url(point.slice(1, 33)), y: toBase64Url(point.slice(33, 65)), d: privateKey.trim() };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60, sub: `mailto:${ADAM_EMAIL}` };
  const unsigned = `${jwtPart({ typ: "JWT", alg: "ES256" })}.${jwtPart(claims)}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(unsigned));
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${VAPID_PUBLIC_KEY}`;
}

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

/** Signs in to Google as the service account (a JWT signed with its key) and returns an access token for FCM. */
async function googleAccessToken(serviceAccount) {
  const { client_email: email, private_key: pem } = JSON.parse(serviceAccount);
  const der = fromBase64Url(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: GOOGLE_TOKEN_URL, iat: now, exp: now + 3600 };
  const unsigned = `${jwtPart({ alg: "RS256", typ: "JWT" })}.${jwtPart(claims)}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(unsigned));
  const reply = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${toBase64Url(signature)}` }),
  });
  return (await reply.json()).access_token;
}

/** Sends the notification to the Android app on the other phone through FCM; resolves to the HTTP answer. */
async function sendFcm({ fcmToken, note, serviceAccount }) {
  const access = await googleAccessToken(serviceAccount);
  return fetch(`https://fcm.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/messages:send`, {
    method: "POST",
    headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
    body: JSON.stringify({
      message: {
        token: fcmToken,
        notification: { title: note.title, body: note.body },
        data: { id: note.id },
        // The app's own drawing of a white heart (android/app/src/main/res/drawable), tinted rose like the app
        android: { priority: "high", notification: { icon: "ic_notification_heart", color: "#E0506A" } },
      },
    }),
  });
}

/** Sends the notification to a browser's push subscription (Web Push, encrypted for that phone). */
async function sendWebPush({ subscription, note, privateKey }) {
  return fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      authorization: await vapidHeader(subscription.endpoint, privateKey),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: "86400",
      urgency: "high",
    },
    body: await encrypt(subscription, JSON.stringify({ ...note, icon: "images/site/notify-photo-full.png" })),
  });
}

const answer = (status, message) => new Response(JSON.stringify({ message }), { status, headers: { "content-type": "application/json" } });

export async function onRequestPost({ request, env }) {
  let token, id, body;
  try {
    ({ token, id, body } = await request.json());
  } catch {
    return answer(400, "bad request");
  }
  if (typeof token !== "string" || typeof id !== "string") return answer(400, "bad request");

  const read = await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/shared/chat-state`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!read.ok) return answer(403, "not allowed");
  const state = (await read.json()).fields ?? {};
  // Firestore has just accepted the token, so what it says can be trusted
  const email = String(JSON.parse(new TextDecoder().decode(fromBase64Url(token.split(".")[1]))).email ?? "").toLowerCase();
  const other = email === ADAM_EMAIL ? "nour" : "adam";
  const saved = state[other]?.mapValue?.fields?.push?.stringValue;
  if (!saved) return answer(200, "the other phone has no notifications yet");

  const address = JSON.parse(saved);
  // The sender's name, like a messaging app
  const note = { id, title: other === "nour" ? "Adam" : "Nour", body: String(body ?? "").slice(0, 300) };
  let sent;
  if (typeof address.fcm === "string") {
    if (!env.FCM_SERVICE_ACCOUNT) return answer(500, "FCM_SERVICE_ACCOUNT is not set");
    sent = await sendFcm({ fcmToken: address.fcm, note, serviceAccount: env.FCM_SERVICE_ACCOUNT });
  } else {
    if (!env.VAPID_PRIVATE_KEY) return answer(500, "VAPID_PRIVATE_KEY is not set");
    if (!address.endpoint?.startsWith("https://")) return answer(400, "bad subscription");
    sent = await sendWebPush({ subscription: address, note, privateKey: env.VAPID_PRIVATE_KEY });
  }
  if (sent.ok) return answer(200, "sent");
  // The push service's own words (no keys in them) land in the Pages Functions log, so a refusal can be read there
  const reason = (await sent.text()).slice(0, 500);
  console.warn(`[notify] the push service answered ${sent.status}: ${reason}`);
  return answer(502, `push service answered ${sent.status}`);
}
