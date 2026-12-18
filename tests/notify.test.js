// tests/notify.test.js
// Run with npm test. The push function (functions/api/notify.js) reaches a phone with the Android app through Firebase
// Cloud Messaging: it signs in to Google with the service account, then sends the message to the app's FCM token.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { generateKeyPairSync } = require("node:crypto");
const { pathToFileURL } = require("node:url");

const load = () => import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "notify.js")).href);

/** A made-up sign-in token of Adam's (its middle part is all the function reads after Firestore accepted it). */
const tokenOf = (email) => `x.${Buffer.from(JSON.stringify({ email })).toString("base64url")}.y`;

/** Stands in for Firestore, Google's sign-in and FCM, and keeps every call made. */
function fakeGoogle(push) {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).startsWith("https://firestore.googleapis.com/")) {
      return Response.json({ fields: { nour: { mapValue: { fields: { push: { stringValue: push } } } } } });
    }
    if (String(url) === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "google-access" });
    return new Response("{}", { status: 200 });
  };
  return calls;
}

const serviceAccount = () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return JSON.stringify({ client_email: "fcm@example.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
};

test("a message for a phone with the Android app goes to FCM with its token, title and words", async () => {
  const { onRequestPost } = await load();
  const calls = fakeGoogle(JSON.stringify({ fcm: "nour-phone" }));
  const request = new Request("https://x/api/notify", { method: "POST", body: JSON.stringify({ token: tokenOf("adam@example.com"), id: "m1", body: "صباح الخير" }) });
  const response = await onRequestPost({ request, env: { FCM_SERVICE_ACCOUNT: serviceAccount() } });
  assert.equal(response.status, 200);
  const signIn = calls.find((call) => call.url === "https://oauth2.googleapis.com/token");
  assert.ok(signIn, "it signs in to Google first");
  const sent = calls.find((call) => call.url === "https://fcm.googleapis.com/v1/projects/your-firebase-project/messages:send");
  assert.ok(sent, "it sends through FCM");
  assert.equal(sent.options.headers.authorization, "Bearer google-access");
  const { message } = JSON.parse(sent.options.body);
  assert.equal(message.token, "nour-phone");
  assert.equal(message.notification.title, "Adam");
  assert.equal(message.notification.body, "صباح الخير");
  assert.equal(message.data.id, "m1");
});

test("the message asks the phone to draw it with the app's heart, in its rose colour", async () => {
  const { onRequestPost } = await load();
  const calls = fakeGoogle(JSON.stringify({ fcm: "nour-phone" }));
  const request = new Request("https://x/api/notify", { method: "POST", body: JSON.stringify({ token: tokenOf("adam@example.com"), id: "m1", body: "hi" }) });
  await onRequestPost({ request, env: { FCM_SERVICE_ACCOUNT: serviceAccount() } });
  const sent = calls.find((call) => call.url.includes("fcm.googleapis.com"));
  const { message } = JSON.parse(sent.options.body);
  assert.equal(message.android.notification.icon, "ic_notification_heart");
  assert.equal(message.android.notification.color, "#E0506A");
});

test("without the service account secret an Android phone is not tried, and says why", async () => {
  const { onRequestPost } = await load();
  const calls = fakeGoogle(JSON.stringify({ fcm: "nour-phone" }));
  const request = new Request("https://x/api/notify", { method: "POST", body: JSON.stringify({ token: tokenOf("adam@example.com"), id: "m1", body: "hi" }) });
  const response = await onRequestPost({ request, env: {} });
  assert.equal(response.status, 500);
  assert.match((await response.json()).message, /FCM_SERVICE_ACCOUNT/);
  assert.ok(!calls.some((call) => call.url.includes("fcm.googleapis.com")));
});

test("when FCM refuses a message, the function's log says FCM's own reason", async () => {
  const { onRequestPost } = await load();
  fakeGoogle(JSON.stringify({ fcm: "nour-phone" }));
  const google = globalThis.fetch;
  globalThis.fetch = async (url, options) =>
    String(url).includes("fcm.googleapis.com")
      ? Response.json({ error: { status: "PERMISSION_DENIED", message: "SenderId mismatch" } }, { status: 403 })
      : google(url, options);
  const logged = [];
  const warn = console.warn;
  console.warn = (...parts) => logged.push(parts.join(" "));
  try {
    const request = new Request("https://x/api/notify", { method: "POST", body: JSON.stringify({ token: tokenOf("adam@example.com"), id: "m1", body: "hi" }) });
    const response = await onRequestPost({ request, env: { FCM_SERVICE_ACCOUNT: serviceAccount() } });
    assert.equal(response.status, 502);
  } finally {
    console.warn = warn;
  }
  assert.ok(logged.some((line) => line.includes("SenderId mismatch")), `logged: ${logged.join(" | ")}`);
});
