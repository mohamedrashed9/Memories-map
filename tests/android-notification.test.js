// tests/android-notification.test.js
// Run with npm test. A chat notification on an Android phone with the app shows only a heart, in the app's wine colour,
// instead of the app's photo icon: FCM reads both from the app's manifest.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const res = path.join(__dirname, "..", "android", "app", "src", "main", "res");
const manifest = fs.readFileSync(path.join(__dirname, "..", "android", "app", "src", "main", "AndroidManifest.xml"), "utf8");

/** The resource a manifest meta-data entry of the given name points to ("" when there is none). */
const metaResource = (name) => manifest.match(new RegExp(`android:name="${name.replace(/\./g, "\\.")}"\\s+android:resource="@([^"]+)"`))?.[1] ?? "";

test("the app's notifications carry a heart as their small icon", () => {
  const icon = metaResource("com.google.firebase.messaging.default_notification_icon");
  assert.equal(icon, "drawable/ic_notification_heart");
  const drawing = fs.readFileSync(path.join(res, "drawable", "ic_notification_heart.xml"), "utf8");
  assert.match(drawing, /<vector/);
  // Android draws a notification icon from its shape alone, so it must be one plain white shape
  assert.match(drawing, /android:fillColor="#FFFFFFFF"/);
});

test("the heart of a notification is tinted with the app's wine colour", () => {
  assert.equal(metaResource("com.google.firebase.messaging.default_notification_color"), "color/notification_heart");
  const colors = fs.readdirSync(path.join(res, "values")).map((file) => fs.readFileSync(path.join(res, "values", file), "utf8")).join("");
  assert.match(colors, /<color name="notification_heart">#[0-9A-Fa-f]{6}<\/color>/);
});
