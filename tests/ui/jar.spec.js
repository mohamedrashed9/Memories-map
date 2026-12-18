// tests/ui/jar.spec.js
// The love jar: each of the two drops a paper with something sweet the other one did. The papers stay covered until
// the last day of the month, and nobody sees how many there are (only how many they wrote themselves). On the last
// day of the month (and the two days after it) the jar opens: every paper with its writer's name and its date.
const { test } = require("@playwright/test");
const { start, goTo, serverDoc, expect } = require("./helpers");

const DAY = 24 * 60 * 60 * 1000;
// 2026-12-15 in the afternoon: 16 days before the jar opens on the 31st
const MID_MONTH = new Date(2026, 11, 15, 14, 0).getTime();

/** A paper written by `by` on the given day of December 2026. */
const paper = (id, by, day, text) => ({ id, by, text, at: new Date(2026, 11, day, 20, 0).getTime(), month: "2026-12" });

/** Opens the jar at a fixed time, with the given papers already in it. */
async function openJar(page, who, { now = MID_MONTH, notes = {} } = {}) {
  await page.clock.setFixedTime(now);
  await start(page, who);
  await page.evaluate((data) => window.__fb.set("shared/jar", { notes: data }), notes);
  await goTo(page, "jar");
}

test("the closed jar keeps the papers secret: only how many I wrote this month, and the days left", async ({ page }) => {
  await openJar(page, "adam", {
    notes: {
      a: paper("a", "adam", 3, "جابتلي القهوة"),
      b: paper("b", "adam", 15, "ضحكتني"),
      c: paper("c", "nour", 5, "سرّ نور"),
      d: paper("d", "nour", 9, "سرّ تاني"),
      e: paper("e", "nour", 12, "وتالت"),
    },
  });
  const jar = page.locator(".jar-closed");
  await expect(jar).toBeVisible();
  await expect(page.locator(".jar-mine")).toHaveText("إنت كتبت ورقتين الشهر ده");
  await expect(page.locator(".jar-secret")).toHaveText("الورق سر لحد آخر الشهر · باقي 16 يوم");
  // Nothing of what is inside shows: no text, no total
  await expect(page.locator('.page[data-page="jar"]')).not.toContainText("سرّ نور");
  await expect(page.locator('.page[data-page="jar"]')).not.toContainText("5");
  // He already wrote today
  await expect(page.locator(".jar-today")).toBeHidden();
});

test("a new paper goes into the jar in my name, and the jar reminds me when I have not written today", async ({ page }) => {
  await openJar(page, "nour");
  await expect(page.locator(".jar-mine")).toHaveText("لسه ما كتبتيش ورق الشهر ده");
  await expect(page.locator(".jar-today")).toHaveText("لسه ما كتبتيش النهاردة");
  await page.click(".jar-add");
  const sheet = page.locator(".jar-editor");
  await expect(sheet.locator(".sheet-title")).toHaveText("ورقة جديدة");
  await expect(sheet).toContainText("اكتبي حاجة حلوة آدم عملها");
  await expect(sheet).toContainText("محدش هيشوفها غير آخر الشهر");
  await sheet.locator(".jar-field").fill("استناني ساعة وماتكلمش");
  await sheet.getByRole("button", { name: "حطها" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator(".jar-mine")).toHaveText("إنتي كتبتي ورقة واحدة الشهر ده");
  await expect(page.locator(".jar-today")).toBeHidden();
  const saved = Object.values((await serverDoc(page, "shared/jar")).notes);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ by: "nour", text: "استناني ساعة وماتكلمش", month: "2026-12" });
});

test("on the last day of the month the jar opens: every paper with its writer and its date, oldest first", async ({ page }) => {
  await openJar(page, "nour", {
    now: new Date(2026, 11, 31, 10, 0).getTime(),
    notes: {
      b: paper("b", "adam", 5, "ضحكتني وأنا متضايق"),
      a: paper("a", "nour", 3, "جابلي القهوة من غير ما أطلب"),
      old: { ...paper("old", "nour", 20, "من الشهر اللي فات"), month: "2026-11", at: new Date(2026, 10, 20).getTime() },
    },
  });
  await expect(page.locator(".jar-closed")).toBeHidden();
  await expect(page.locator(".jar-opened-title")).toHaveText("اتفتح برطمان ديسمبر 🎉");
  await expect(page.locator(".jar-opened-count")).toHaveText("حاجتين حلوين عملتوهم لبعض");
  const papers = page.locator(".jar-paper");
  await expect(papers).toHaveCount(2);
  await expect(papers.nth(0)).toContainText("نور");
  await expect(papers.nth(0)).toContainText("3 ديسمبر");
  await expect(papers.nth(0)).toContainText("جابلي القهوة من غير ما أطلب");
  await expect(papers.nth(1)).toContainText("آدم");
  await expect(papers.nth(1)).toContainText("ضحكتني وأنا متضايق");
});

test("two days into the new month the last month's jar is still open, then a new closed jar starts", async ({ page }) => {
  const notes = { a: paper("a", "nour", 3, "جابلي القهوة") };
  await openJar(page, "adam", { now: new Date(2027, 0, 2, 10, 0).getTime(), notes });
  await expect(page.locator(".jar-opened-title")).toHaveText("اتفتح برطمان ديسمبر 🎉");
  await page.clock.setFixedTime(new Date(2027, 0, 3, 10, 0).getTime() + DAY);
  await goTo(page, "scratch");
  await goTo(page, "jar");
  await expect(page.locator(".jar-closed")).toBeVisible();
});

