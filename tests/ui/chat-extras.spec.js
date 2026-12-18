// tests/ui/chat-extras.spec.js
// What the chat does beyond words: the record button in the send button's place, a double tap that puts a heart on a
// message, a sideways swipe on a message to answer it, a pinned message at the top, a voice message, and the album's
// photos picked full screen, several at a time.

const { test } = require("@playwright/test");
const { ACCOUNTS, start, goTo, serverDoc, expect } = require("./helpers");

const addMessage = (page, from, text) => page.evaluate(({ from, text }) => window.__fb.addMsg(from, text), { from: ACCOUNTS[from], text });

/** Every chat message the stand-in Firebase holds, with all its fields. */
const serverMessages = (page) =>
  page.evaluate(() => [...window.__fb.store.entries()].filter(([key]) => key.startsWith("shared/chat/messages/")).map(([, data]) => data));

/** A real finger swipe (touch events) from one point to another. */
async function touchSwipe(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
  for (let i = 1; i <= 8; i++) {
    await page.waitForTimeout(20);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("the record button stands where send is; typing turns it into a red send, and after sending it is back", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  const record = page.locator("#chat-record");
  const send = page.locator("#chat-send");
  await expect(record).toBeVisible();
  await expect(send).toBeHidden();
  const field = await page.locator("#chat-field").boundingBox();
  expect((await record.boundingBox()).x).toBeGreaterThan(field.x + field.width / 2);
  await page.fill("#chat-field", "إزيك");
  await expect(send).toBeVisible();
  await expect(record).toBeHidden();
  const red = await send.evaluate((button) => getComputedStyle(button).backgroundColor);
  expect(red).toBe(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--rose").trim()).then((hex) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
  }));
  await send.click();
  await expect(record).toBeVisible();
  await expect(send).toBeHidden();
});

test("a double tap on a message puts a heart on it, for both phones", async ({ page }) => {
  await start(page, "nour");
  await addMessage(page, "adam", "تمام");
  await goTo(page, "chat");
  const bubble = page.locator(".chat-bubble", { hasText: "تمام" });
  await bubble.dblclick();
  await expect(bubble.locator(".chat-heart")).toBeVisible();
  await expect.poll(async () => Object.values((await serverDoc(page, "shared/chat-state"))?.nour?.hearts ?? {})).toEqual([true]);
  // Twice more takes it off
  await bubble.dblclick();
  await expect(bubble.locator(".chat-heart")).toHaveCount(0);
});

test("swiping a message sideways answers it: the quote shows above the box and goes with the answer", async ({ page }) => {
  await start(page, "nour");
  await addMessage(page, "adam", "هنتغدى إيه؟");
  await goTo(page, "chat");
  // Measured once the page has finished sliding in
  await page.waitForTimeout(500);
  const rect = await page.locator(".chat-bubble", { hasText: "هنتغدى إيه؟" }).boundingBox();
  const y = rect.y + rect.height / 2;
  await touchSwipe(page, { x: rect.x + 20, y }, { x: rect.x + 120, y });
  await expect(page.locator(".chat-reply-bar")).toContainText("هنتغدى إيه؟");
  await page.fill("#chat-field", "كشري");
  await page.click("#chat-send");
  await expect(page.locator(".chat-reply-bar")).toBeHidden();
  const answer = page.locator(".chat-bubble", { hasText: "كشري" });
  await expect(answer.locator(".chat-quote")).toContainText("هنتغدى إيه؟");
  const sent = (await serverMessages(page)).find((message) => message.text === "كشري");
  expect(sent.replyTo.text).toBe("هنتغدى إيه؟");
});

test("a message can be pinned at the top, and a tap on the pinned bar goes to it", async ({ page }) => {
  await start(page, "nour");
  await addMessage(page, "adam", "ميعادنا الساعة 8");
  for (let i = 0; i < 30; i++) await addMessage(page, "nour", `رسالة ${i}`);
  await goTo(page, "chat");
  const target = page.locator(".chat-bubble", { hasText: "ميعادنا الساعة 8" });
  await target.scrollIntoViewIfNeeded();
  await target.click({ delay: 700 });
  await page.locator("#sheet .pill-button", { hasText: "ثبّتها" }).click();
  const bar = page.locator(".chat-pinned");
  await expect(bar).toContainText("ميعادنا الساعة 8");
  await expect.poll(async () => (await serverDoc(page, "shared/chat-state"))?.pinned?.text).toBe("ميعادنا الساعة 8");
  await page.locator("#chat-list").evaluate((list) => (list.scrollTop = list.scrollHeight));
  await bar.click();
  await expect(target).toBeInViewport();
});

test("a voice message is recorded with the record button and sent with its length", async ({ page }) => {
  await start(page, "nour", {
    beforeLoad: () => {
      // A stand-in microphone: a recorder that hands over a few bytes of sound when stopped
      navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
      window.MediaRecorder = class {
        constructor() {
          this.state = "inactive";
          this.mimeType = "audio/webm";
        }
        start() {
          this.state = "recording";
        }
        stop() {
          this.state = "inactive";
          this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/webm" }) });
          setTimeout(() => this.onstop?.(), 0);
        }
      };
      window.MediaRecorder.isTypeSupported = () => true;
    },
  });
  await goTo(page, "chat");
  await page.click("#chat-record");
  await expect(page.locator(".chat-recording")).toBeVisible();
  await page.waitForTimeout(1200);
  await page.locator(".chat-recording-send").click();
  await expect(page.locator(".chat-bubble .chat-voice")).toBeVisible();
  const [voice] = await serverMessages(page);
  expect(voice.audio.startsWith("data:audio/")).toBe(true);
  expect(voice.duration).toBeGreaterThanOrEqual(1);
});

test("photos from the album are picked on a full screen: a tap shows one big, the boxes pick several to send", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "chat");
  await page.click("#chat-attach");
  await page.locator("#sheet .attach-choice", { hasText: "من ألبوم الصور" }).click();
  const picker = page.locator(".chat-album-picker");
  await expect(picker).toBeVisible();
  const viewport = page.viewportSize();
  const rect = await picker.boundingBox();
  expect(Math.round(rect.height)).toBeGreaterThan(viewport.height * 0.9);
  const tiles = picker.locator(".album-tile");
  await tiles.first().click();
  await expect(page.locator("#lightbox")).toBeVisible();
  await page.click("#lightbox-close");
  await tiles.nth(0).locator(".album-check").click();
  await tiles.nth(1).locator(".album-check").click();
  await expect(picker.locator(".chat-album-count")).toContainText("2");
  await picker.locator(".chat-album-send").click();
  await expect(page.locator(".chat-bubble.has-photo")).toHaveCount(2);
});
