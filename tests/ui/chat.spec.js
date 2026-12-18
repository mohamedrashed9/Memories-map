// tests/ui/chat.spec.js
// The chat page: who sent each message is written above it and it sits on the right side, sending works, the test
// account only reads, the ticks and online status, the dot on the tab, the phone notification, and the layout down to the tab bar.

const { test } = require("@playwright/test");
const { ACCOUNTS, start, goTo, box, serverChat, serverDoc, expect } = require("./helpers");

/** A message added straight to Firebase, as if sent from the other phone. */
const addMessage = (page, from, text) => page.evaluate(({ from, text }) => window.__fb.addMsg(from, text), { from: ACCOUNTS[from], text });

/** The bubbles on the screen, in order: [{ name, side }]. */
const bubbles = (page) =>
  page.locator(".chat-bubble").evaluateAll((items) =>
    items.map((item) => ({ name: item.querySelector(".chat-name").firstChild.textContent, side: item.classList.contains("is-mine") ? "right" : "left" })),
  );

test("Nour sees her own messages on the right and Adam's on the left, each with its sender's name", async ({ page }) => {
  await start(page, "nour");
  await addMessage(page, "adam", "ازيك");
  await addMessage(page, "nour", "الحمد لله");
  await goTo(page, "chat");
  await expect(page.locator(".chat-bubble")).toHaveCount(2);
  expect(await bubbles(page)).toEqual([
    { name: "آدم", side: "left" },
    { name: "نور", side: "right" },
  ]);
});

test("a message she writes is sent in her name", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  await page.fill("#chat-field", "إزيك");
  await page.click("#chat-send");
  await expect(page.locator(".chat-bubble.is-mine")).toContainText("إزيك");
  expect(await serverChat(page)).toEqual([{ from: ACCOUNTS.nour, text: "إزيك", via: null }]);
});

test("the send button sits to the right of the field", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  // The button shows once there is text; measured once the page has finished sliding in
  await page.fill("#chat-field", "هاي");
  await page.waitForTimeout(600);
  const field = await box(page, "#chat-field");
  const send = await box(page, "#chat-send");
  expect(send.x + send.width / 2).toBeGreaterThan(field.x + field.width / 2);
  expect(send.x).toBeGreaterThan(field.x + field.width - 4);
});

test("a sent message has one tick, and two coloured ones once the other one has seen it", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  await page.fill("#chat-field", "إزيك");
  await page.click("#chat-send");
  const ticks = page.locator(".chat-bubble.is-mine .chat-ticks");
  await expect(ticks).toHaveCount(1);
  await expect(ticks).not.toHaveClass(/is-seen/);
  await expect(ticks.locator("path")).toHaveCount(1);
  await page.evaluate(() => window.__fb.set("shared/chat-state", { adam: { seenAt: Date.now() + 60000 } }));
  await expect(ticks).toHaveClass(/is-seen/);
  await expect(ticks.locator("path")).toHaveCount(2);
});

test("opening the chat tells the other one their message was seen", async ({ page }) => {
  await start(page, "adam");
  await addMessage(page, "nour", "انت فين");
  await goTo(page, "chat");
  await expect.poll(() => page.evaluate(() => window.__fb.get("shared/chat-state")?.adam?.seenAt ?? 0)).toBeGreaterThan(0);
});

test("the chat says when the other one is online, and when they were last here", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  await expect(page.locator("#chat-status")).toBeHidden();
  await page.evaluate(() => window.__fb.set("shared/chat-state", { adam: { online: true, lastActive: { __time: Date.now() } } }));
  await expect(page.locator("#chat-status")).toHaveText("online");
  await page.evaluate(() => window.__fb.set("shared/chat-state", { adam: { online: false, lastActive: { __time: Date.now() - 3600000 } } }));
  await expect(page.locator("#chat-status")).toContainText("last seen");
});

test("a photo in the chat opens full screen without the share button, and the chat opens on the newest message", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate((from) => {
    window.__fb.addMany(from, 60);
    window.__fb.set("shared/chat/messages/zphoto", { from, text: "", image: "images/photos/002.jpg", at: { __time: Date.now() } });
  }, ACCOUNTS.adam);
  await goTo(page, "chat");
  const list = page.locator("#chat-list");
  await expect.poll(() => list.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(4);
  await page.click(".chat-photo");
  await expect(page.locator("#lightbox-image")).toBeVisible();
  await expect(page.locator("#lightbox-share")).toBeHidden();
});

test("a photo picked from the phone goes at once (the gallery's own ✓ is the only confirmation), with the text in the box as its caption", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  // A 1x1 PNG
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.fill("#chat-field", "دي احنا");
  await page.setInputFiles("#chat-attach-input", { name: "photo.png", mimeType: "image/png", buffer: png });
  await expect.poll(async () => (await serverChat(page))[0]?.text).toBe("دي احنا");
  await expect(page.locator("#chat-field")).toHaveValue("");
  const photo = page.locator(".chat-bubble.is-mine .chat-photo");
  await expect(photo).toHaveCount(1);
  expect((await photo.getAttribute("src")).startsWith("data:image/jpeg;base64,")).toBe(true);
  await page.click(".chat-photo");
  await expect(page.locator("#lightbox-share")).toBeHidden();
  // A second photo with nothing written goes without a caption
  await page.keyboard.press("Escape");
  await page.setInputFiles("#chat-attach-input", { name: "photo.png", mimeType: "image/png", buffer: png });
  await expect.poll(async () => (await serverChat(page)).length).toBe(2);
  expect((await serverChat(page))[1].text).toBe("");
});

test("the send button shows only while there is text to send, and the placeholder is English", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  await expect(page.locator("#chat-field")).toHaveAttribute("placeholder", "Type a message");
  await expect(page.locator("#chat-send")).toBeHidden();
  await page.fill("#chat-field", "هاي");
  await expect(page.locator("#chat-send")).toBeVisible();
  await page.click("#chat-send");
  await expect(page.locator("#chat-send")).toBeHidden();
});

test("the chat has no tab bar, and the box to write in sits at the bottom of the screen", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  await page.waitForTimeout(600);
  await expect(page.locator(".tab-bar")).toBeHidden();
  const compose = await box(page, "#chat-compose");
  const gap = page.viewportSize().height - (compose.y + compose.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(40);
});

test("a new message from the other one puts a dot on the chat tab, which goes once the chat is opened", async ({ page }) => {
  await start(page, "adam");
  await page.waitForTimeout(300);
  await addMessage(page, "nour", "انت فين");
  await expect(page.locator('.tab[data-tab="chat"]')).toHaveClass(/has-new/);
  await goTo(page, "chat");
  await expect(page.locator('.tab[data-tab="chat"]')).not.toHaveClass(/has-new/);
});

test("a message seen before the app's data was cleared stays seen: no dot on the chat tab", async ({ page }) => {
  await start(page, "adam");
  await page.waitForTimeout(300);
  await addMessage(page, "nour", "صباح الخير");
  await expect(page.locator('.tab[data-tab="chat"]')).toHaveClass(/has-new/);
  // He saw it on his phone before (Firebase keeps when), then the phone's own copy was wiped
  await page.evaluate(() => {
    localStorage.removeItem("chat-seen-at");
    window.__fb.set("shared/chat-state", { adam: { seenAt: Date.now() + 60000 } });
  });
  await expect(page.locator('.tab[data-tab="chat"]')).not.toHaveClass(/has-new/);
  expect(await page.evaluate(() => Number(localStorage.getItem("chat-seen-at")))).toBeGreaterThan(0);
});

test("a new message from the other one shows a phone notification, but not while the chat is open", async ({ page }) => {
  await start(page, "adam", {
    // A phone that already allowed notifications; each one shown is kept in window.__notes
    beforeLoad: () => {
      window.__notes = [];
      class FakeNotification {
        static permission = "granted";
        static requestPermission = () => Promise.resolve("granted");
      }
      window.Notification = FakeNotification;
      // The app hands the message to its service worker, which draws it (sw.js)
      const worker = { active: { postMessage: (note) => window.__notes.push(`${note.title}: ${note.body}`) }, getNotifications: () => Promise.resolve([]) };
      Object.defineProperty(navigator, "serviceWorker", {
        value: { ready: Promise.resolve(worker), register: () => Promise.reject(new Error("off")), addEventListener: () => {}, controller: null },
      });
    },
  });
  await page.waitForTimeout(300);
  await addMessage(page, "nour", "إزيك");
  await expect.poll(() => page.evaluate(() => window.__notes)).toEqual(["Nour: إزيك"]);
  await goTo(page, "chat");
  await addMessage(page, "nour", "انت فين");
  await addMessage(page, "adam", "انا هنا");
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__notes)).toEqual(["Nour: إزيك"]);
});

/** A phone whose notification permission starts as `state`; asking turns it into `answer`. */
const fakePermission = (state, answer) => ({
  beforeLoad: ({ state, answer }) => {
    window.__asked = 0;
    class FakeNotification {
      static permission = state;
      static requestPermission = () => {
        window.__asked += 1;
        FakeNotification.permission = answer;
        return Promise.resolve(answer);
      };
    }
    window.Notification = FakeNotification;
  },
  arg: { state, answer },
});

async function startWithPermission(page, who, state, answer) {
  const { beforeLoad, arg } = fakePermission(state, answer);
  await page.addInitScript(beforeLoad, arg);
  await start(page, who);
}

test("notifications are asked for once, with the first tap after signing in", async ({ page }) => {
  await startWithPermission(page, "adam", "default", "granted");
  await page.mouse.click(200, 400);
  await expect.poll(() => page.evaluate(() => window.__asked)).toBe(1);
  await page.mouse.click(200, 400);
  expect(await page.evaluate(() => window.__asked)).toBe(1);
});

test("notifications are never asked for again once Chrome has blocked them", async ({ page }) => {
  await startWithPermission(page, "nour", "denied", "denied");
  await page.mouse.click(200, 400);
  expect(await page.evaluate(() => window.__asked)).toBe(0);
});

test("a long chat shows the latest 200, and scrolling to the top brings the older ones above without moving the chat", async ({ page }) => {
  await start(page, "adam");
  await page.evaluate((from) => window.__fb.addMany(from, 450), ACCOUNTS.nour);
  await goTo(page, "chat");
  const list = page.locator("#chat-list");
  await expect(page.locator(".chat-bubble")).toHaveCount(200);
  await expect(page.locator(".chat-bubble").last()).toContainText("رسالة 450");
  // At the bottom, the newest in view
  expect(await list.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(5);

  // To the top: 200 more come in above, and the message that was at the top stays where it was
  const anchor = page.locator(".chat-text", { hasText: "رسالة 251" });
  const place = () => anchor.evaluate((el) => el.getBoundingClientRect().top - el.closest(".chat-list").getBoundingClientRect().top);
  await list.evaluate((el) => (el.scrollTop = 0));
  const before = await place();
  await expect(page.locator(".chat-bubble")).toHaveCount(400);
  expect(Math.abs((await place()) - before)).toBeLessThan(20);

  // Again: the last 50, and then there is nothing older to bring
  await list.evaluate((el) => (el.scrollTop = 0));
  await expect(page.locator(".chat-bubble")).toHaveCount(450);
  await expect(page.locator(".chat-bubble").first()).toContainText("رسالة 1");
  await list.evaluate((el) => (el.scrollTop = 0));
  await page.waitForTimeout(300);
  await expect(page.locator(".chat-bubble")).toHaveCount(450);
  await expect(page.locator(".chat-older")).toHaveCount(0);
});

test("a new message adds one bubble and leaves the ones already drawn as they are", async ({ page }) => {
  await start(page, "adam");
  await addMessage(page, "nour", "اول");
  await goTo(page, "chat");
  await expect(page.locator(".chat-bubble")).toHaveCount(1);
  await page.locator(".chat-bubble").first().evaluate((el) => (el.dataset.same = "yes"));
  await addMessage(page, "nour", "تاني");
  await expect(page.locator(".chat-bubble")).toHaveCount(2);
  await expect(page.locator(".chat-bubble").first()).toHaveAttribute("data-same", "yes");
});

test("the share button of the photos sends with one tap and opens the chat", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "memories");
  await page.click("#album-share");
  await expect(page.locator("#album-sent")).toHaveClass(/is-shown/);
  await expect.poll(async () => (await serverChat(page)).length).toBe(1);
  expect((await serverChat(page))[0]).toMatchObject({ from: ACCOUNTS.nour, text: "" });
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
});

test("every message of the app keeps its time and tick at the bottom left, like a photo", async ({ page }) => {
  await start(page, "nour");
  await page.evaluate((from) => {
    const texts = ["الكوبون ده بتاعي دلوقتي 😌\nخروجة على حسابك النهاردة 🌹", "اتفقنا ناكل النهاردة 🍽️\nمحشي كرنب · فراخ مشوية · سلطة خضرا", "محتاجاك دلوقتي 🤍", "افتح لما تحتاج تضحك 💌\nصباح الخير أوي", "فتحت الهدية بتاعة النهاردة"];
    texts.forEach((text, index) => window.__fb.set(`shared/chat/messages/zapp${index}`, { from, text, via: "app", at: { __time: Date.now() + index } }));
  }, ACCOUNTS.nour);
  await goTo(page, "chat");
  for (const kind of ["coupon", "food", "need", "letter", "other"]) {
    const bubble = page.locator(`.chat-bubble[data-app="${kind}"]`);
    await expect(bubble).toBeVisible();
    await page.waitForTimeout(400);
    const outer = await bubble.boundingBox();
    const time = await bubble.locator(".chat-time").boundingBox();
    expect(time.x - outer.x, kind).toBeLessThanOrEqual(14);
    expect(outer.x + outer.width - (time.x + time.width), kind).toBeGreaterThan(30);
    // Under the card (a message that is only words has its time under them, inside the words' own box)
    if (kind === "other") continue;
    const card = await bubble.locator(".chat-ticket, .chat-plate, .chat-need, .chat-letter").boundingBox();
    expect(time.y, kind).toBeGreaterThanOrEqual(card.y + card.height - 1);
  }
});

test("the chat opens with its latest messages at once, before Firebase has answered", async ({ page }) => {
  await start(page, "adam");
  await addMessage(page, "nour", "صباح الخير");
  await goTo(page, "chat");
  await expect(page.locator(".chat-text", { hasText: "صباح الخير" })).toBeVisible();
  // Opened again with the sign-in answering only after five seconds
  await page.addInitScript(() => (window.__authDelay = 5000));
  await page.reload();
  await goTo(page, "chat");
  await expect(page.locator(".chat-text", { hasText: "صباح الخير" })).toBeVisible({ timeout: 2000 });
});

/**
 * The Android app's native side as its bridge really is on the live site (Capacitor's native-bridge.js, without
 * @capacitor/core): isNativePlatform, nativePromise and addListener, but no registerPlugin. The push plugin is allowed
 * and hands out a token once registered; its listeners are kept in window.__pushListeners.
 */
const androidBridge = () => ({
  beforeLoad: () => {
    const listeners = {};
    window.__pushListeners = listeners;
    const answers = { checkPermissions: { receive: "granted" }, requestPermissions: { receive: "granted" } };
    window.Capacitor = {
      isNativePlatform: () => true,
      nativePromise: (plugin, method) => {
        if (plugin === "PushNotifications" && method === "register") setTimeout(() => listeners.registration?.({ value: "phone-token" }), 0);
        return Promise.resolve(answers[method] ?? {});
      },
      addListener: (plugin, event, callback) => {
        listeners[event] = callback;
        return { remove: async () => {} };
      },
    };
  },
});

test("inside the Android app the chat shows its messages", async ({ page }) => {
  await start(page, "adam", androidBridge());
  await addMessage(page, "nour", "إزيك");
  await goTo(page, "chat");
  await expect(page.locator(".chat-text", { hasText: "إزيك" })).toBeVisible();
});

test("inside the Android app the phone saves its FCM token for pushes, and a tapped notification opens the chat", async ({ page }) => {
  await start(page, "adam", androidBridge());
  await expect.poll(async () => (await serverDoc(page, "shared/chat-state"))?.adam?.push).toBe(JSON.stringify({ fcm: "phone-token" }));
  await page.evaluate(() => window.__pushListeners.pushNotificationActionPerformed?.({ notification: { data: { id: "m1" } } }));
  await expect(page.locator('.page[data-page="chat"]')).toHaveClass(/is-active/);
});

test("inside the Android app the page keeps clear of the phone's status bar", async ({ page }) => {
  await start(page, "adam", androidBridge());
  await expect(page.locator("html")).toHaveClass(/is-app/);
});
