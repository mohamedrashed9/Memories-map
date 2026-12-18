// tests/ui/story.spec.js
// The Memories Map timeline: it comes from shared/story in Firebase, the + in the top corner adds a moment, a tap on a
// moment opens its counter, a long press its menu (change or delete), what is saved shows for every account, the bar
// counts down to the nearest day ahead.

const { test } = require("@playwright/test");
const { start, goTo, serverDoc, expect } = require("./helpers");

const titles = (page) => page.locator(".timeline .moment h3").allTextContents();

/** Rests a finger on a moment until its menu opens. */
async function longPress(page, locator) {
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 10);
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.up();
}

/** Picks a day on the open calendar: steps the month until the title matches, then taps the day. */
async function pickDay(page, monthTitle, day) {
  const sheet = page.locator("#sheet");
  for (let step = 0; step < 24; step += 1) {
    if ((await sheet.locator(".date-title").textContent()).trim() === monthTitle) break;
    await sheet.locator(".date-nav").first().click(); // the earlier month (right-to-left)
  }
  await sheet.locator(".date-day", { hasText: new RegExp(`^${day}$`) }).first().click();
}

test("the four moments show before anything is saved, with + floating above the tab bar and the countdown in the middle of the gold bar", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  // Each account reads the birthdays its own way
  expect(await titles(page)).toEqual(["يوم ميلاد آدم", "يوم ميلادي", "يوم التخرج", "السفرية الجاية"]);
  await expect(page.locator(".moment").nth(2)).toHaveClass(/moment--engagement/);
  await expect(page.locator(".moment").nth(3)).toHaveClass(/moment--next/);
  const add = await page.locator("#story-add").boundingBox();
  const bar = await page.locator("#story-bar").boundingBox();
  await expect(page.locator("#story-add")).toBeVisible();
  // The + floats in the middle, just above the tab bar, like the other floating buttons
  expect(add.y).toBeGreaterThan(bar.y + 200);
  // The countdown keeps the middle of the bar (read until the page has settled)
  await expect
    .poll(async () => {
      const [now, around] = [await page.locator("#wedding-countdown").boundingBox(), await page.locator("#story-bar").boundingBox()];
      return Math.abs(now.x + now.width / 2 - (around.x + around.width / 2));
    })
    .toBeLessThan(3);
  await expect(page.locator("#story-delete")).toHaveCount(0);
  await expect(page.locator("#countdown-title")).toHaveText("لحد السفرية الجاية");
  // Right to left: the day's name, then the clock, then the days
  const name = await page.locator("#countdown-title").boundingBox();
  const time = await page.locator(".countdown-clock").boundingBox();
  const days = await page.locator(".countdown-days").boundingBox();
  expect(name.x).toBeGreaterThan(time.x);
  expect(time.x).toBeGreaterThan(days.x);
  expect(page.errors).toEqual([]);
});

test("a moment added with + is saved to Firebase and sits in date order", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await page.click("#story-add");
  await page.fill(".story-title-field", "أول مرة اتقابلنا");
  await page.fill(".story-text-field", "في الكافيه");
  await page.click(".story-date-field");
  await pickDay(page, "مارس 2025", 14);
  await page.click(".date-done");
  await page.locator("#sheet .plan-save").click();
  expect(await titles(page)).toEqual(["يوم ميلاد آدم", "يوم ميلادي", "أول مرة اتقابلنا", "يوم التخرج", "السفرية الجاية"]);
  const saved = await serverDoc(page, "shared/story");
  expect(saved.items).toHaveLength(5);
  expect(saved.items.find((item) => item.title === "أول مرة اتقابلنا")).toMatchObject({ date: "2025-03-14", text: "في الكافيه" });
});

test("a tap on a moment opens its counter: a day gone counts up, a day ahead counts down", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await page.locator(".moment", { hasText: "يوم ميلاد آدم" }).click();
  const counter = page.locator("#sheet .moment-counter");
  await expect(counter.locator(".moment-caption")).toHaveText("عدّى على يوم ميلاد آدم");
  // Six boxes, right to left: seconds, minutes, hours, days, months, years; the seconds in rose
  const cells = counter.locator(".moment-cell");
  await expect(cells.locator("small")).toHaveText(["ثواني", "دقايق", "ساعات", "أيام", "شهور", "سنين"]);
  await expect(cells.nth(5).locator("b")).toHaveText(/^2\d$/);
  await expect(cells.nth(0)).toHaveClass(/is-seconds/);
  const first = await cells.nth(0).boundingBox();
  const last = await cells.nth(5).boundingBox();
  expect(first.x).toBeGreaterThan(last.x);
  // A heart in a ring, then a thin line and the date alone
  await expect(counter.locator(".moment-heart")).toBeVisible();
  await expect(counter.locator(".moment-date")).toHaveText("14 مارس 1999");
  // It ticks every second
  const seconds = await cells.nth(0).locator("b").textContent();
  await expect(cells.nth(0).locator("b")).not.toHaveText(seconds, { timeout: 2500 });
  await page.click("#sheet-close");
  await expect(page.locator("#sheet")).not.toHaveAttribute("open", "");
  await page.locator(".moment", { hasText: "السفرية الجاية" }).click();
  await expect(counter.locator(".moment-caption")).toHaveText("فاضل على السفرية الجاية");
  expect(page.errors).toEqual([]);
});

test("a tap on the last moment opens it, even when the list scrolls a little by itself to show it whole", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  // A short screen: the list scrolls and the last moment is cut off at the bottom
  await page.setViewportSize({ width: 412, height: 560 });
  const timeline = page.locator(".timeline");
  await expect.poll(() => timeline.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  // Scrolled so that only the top of the last moment shows above the bottom edge of the list
  await timeline.evaluate((el) => {
    const last = el.lastElementChild;
    el.scrollTop = last.offsetTop - el.offsetTop - el.clientHeight + 40;
  });
  await page.waitForTimeout(200);
  // Whatever moves the list between the finger going down and lifting (the phone showing the focused moment whole)
  await timeline.evaluate((el) => el.addEventListener("pointerdown", () => setTimeout(() => (el.scrollTop += 30), 0)));
  const last = page.locator(".moment").last();
  const box = await last.boundingBox();
  // A real finger rests a moment before it lifts, long enough for that scroll to happen in between
  const cdp = await page.context().newCDPSession(page);
  // On its words (the right side), clear of the + in the middle and the trash bottle on the left
  const point = { x: box.x + box.width - 40, y: box.y + 12 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await page.waitForTimeout(150);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.locator("#sheet .moment-counter")).toBeVisible();
});

test("a long press on a moment opens its menu, and Change opens it to change", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "story");
  const born = page.locator(".moment", { hasText: "يوم ميلاد نور" });
  await longPress(page, born);
  await expect(page.locator("#sheet .sheet-title")).toHaveText("يوم ميلاد نور");
  await page.locator("#sheet .story-menu-edit").click();
  await expect(page.locator(".story-title-field")).toHaveValue("يوم ميلاد نور");
  await page.fill(".story-title-field", "عيد ميلاد نور");
  await page.locator("#sheet .plan-save").click();
  expect(await titles(page)).toContain("عيد ميلاد نور");
  expect((await serverDoc(page, "shared/story")).items.find((item) => item.id === "born-s").title).toBe("عيد ميلاد نور");
});

test("a moment's menu shows a heart in a ring, its name and date, and two even buttons: عدّله and امسحه", async ({ page }) => {
  await start(page, "adam");
  await goTo(page, "story");
  await longPress(page, page.locator(".moment", { hasText: "يوم ميلاد نور" }));
  const sheet = page.locator("#sheet");
  await expect(sheet.locator(".moment-heart")).toBeVisible();
  await expect(sheet.locator(".sheet-title")).toHaveText("يوم ميلاد نور");
  await expect(sheet.locator(".sheet-text")).toHaveText("21 يوليو 2001");
  const edit = sheet.locator(".story-menu-edit");
  const remove = sheet.locator(".story-menu-delete");
  await expect(edit).toHaveText("عدّله");
  await expect(remove).toHaveText("امسحه");
  const [a, b] = [await edit.boundingBox(), await remove.boundingBox()];
  expect(Math.abs(a.width - b.width)).toBeLessThan(1);
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
  // The words of what it does, on the right
  expect(a.x).toBeGreaterThan(b.x);
});

test("Delete in a moment's menu asks first: Cancel keeps it, Confirm deletes it", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  const born = page.locator(".moment", { hasText: "يوم ميلادي" });
  await longPress(page, born);
  await page.locator("#sheet .story-menu-delete").click();
  await expect(page.locator("#sheet .sheet-title")).toHaveText("تمسحي «يوم ميلادي»؟");
  await expect(page.locator("#sheet .sheet-text")).toContainText("المحذوفات");
  await page.locator("#sheet .story-delete-cancel").click();
  await expect(page.locator("#sheet")).not.toHaveAttribute("open", "");
  expect(await titles(page)).toContain("يوم ميلادي");

  await longPress(page, born);
  await page.locator("#sheet .story-menu-delete").click();
  await page.locator("#sheet .story-delete-confirm").click();
  await expect(page.locator(".timeline .moment h3")).toHaveText(["يوم ميلاد آدم", "يوم التخرج", "السفرية الجاية"]);
  expect((await serverDoc(page, "shared/story")).items.map((item) => item.id)).toEqual(["born-m", "engaged", "wedding"]);
});

test("a press that moves (a scroll) never opens the menu", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  const box = await page.locator(".moment").first().boundingBox();
  await page.mouse.move(box.x + 20, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, box.y + 60, { steps: 4 });
  await page.waitForTimeout(600);
  await page.mouse.up();
  await expect(page.locator("#sheet")).not.toHaveAttribute("open", "");
});

test("the bar counts down to the nearest day ahead, and says so when none is left", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await page.evaluate(() =>
    window.__fb.set("shared/story", {
      items: [
        { id: "a", date: "2030-05-01", title: "يوم بعيد", text: "", kind: "" },
        { id: "b", date: "2028-02-03", title: "سفرنا", text: "", kind: "" },
        { id: "c", date: "2020-01-01", title: "يوم فات", text: "", kind: "" },
      ],
    }),
  );
  await expect(page.locator("#countdown-title")).toHaveText("لحد سفرنا");
  await page.evaluate(() => window.__fb.set("shared/story", { items: [{ id: "c", date: "2020-01-01", title: "يوم فات", text: "", kind: "" }] }));
  await expect(page.locator("#wedding-countdown")).toHaveClass(/is-empty/);
  await expect(page.locator("#countdown-done")).toHaveText("مفيش أيام جاية لسه");
});

test("what the admin saved shows live on Nour's timeline", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await page.evaluate(() =>
    window.__fb.set("shared/story", {
      items: [
        { id: "a", date: "2024-01-02", title: "يوم أول رسالة", text: "", kind: "" },
        { id: "engaged", date: "2026-06-20", title: "يوم التخرج", text: "", kind: "engagement" },
      ],
    }),
  );
  await expect(page.locator(".timeline .moment h3")).toHaveText(["يوم أول رسالة", "يوم التخرج"]);
});

test("changing the wedding moment's date moves the countdown with it", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  const daysTo = (value) => Math.floor((new Date(`${value}T00:00:00`) - Date.now()) / 86400000);
  await expect(page.locator("#countdown-days")).toHaveText(String(daysTo("2027-03-15")));
  await page.evaluate(() =>
    window.__fb.set("shared/story", { items: [{ id: "wedding", date: "2027-10-15", title: "السفرية الجاية", text: "", kind: "" }] }),
  );
  await expect(page.locator("#countdown-days")).toHaveText(String(daysTo("2027-10-15")));
});

test("a deleted day waits in the trash; deleting it for good takes it out for both of them", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await page.evaluate(() => {
    const item = { kind: "moment", id: "x1", data: { id: "x1", date: "2025-03-14", title: "يوم اتمسح", text: "", kind: "" }, at: Date.now() };
    window.__fb.set("shared/trash", { items: { moment_x1: item } });
  });
  await page.click('[data-trash="moment"]');
  await expect(page.locator(".trash-item")).toContainText("يوم اتمسح");
  await page.locator(".trash-item .trash-action--delete").click();
  await page.locator(".confirm-actions .is-delete").click();
  await expect(page.locator(".trash-empty")).toBeVisible();
  expect((await serverDoc(page, "shared/trash")).items.moment_x1).toBeUndefined();
});

test("the counter's figures are all one colour (white in the dark, the words' colour in the light), but the seconds in rose", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  const titles = await page.locator(".timeline [data-id]").evaluateAll((items) => items.map((item) => item.dataset.id));
  for (const id of titles) {
    for (const theme of ["dark", "light"]) {
      await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
      await page.locator(`.timeline [data-id="${id}"]`).first().click();
      await expect(page.locator(".moment-cell")).toHaveCount(6);
      const colours = await page.locator(".moment-cell:not(.is-seconds) b").evaluateAll((parts) => parts.map((part) => getComputedStyle(part).color));
      const [text, rose] = await page.evaluate(() =>
        ["var(--text)", "var(--rose)"].map((value) => {
          const probe = document.createElement("i");
          probe.style.color = value;
          document.body.append(probe);
          const colour = getComputedStyle(probe).color;
          probe.remove();
          return colour;
        }),
      );
      expect([...new Set(colours)]).toEqual([theme === "dark" ? "rgb(255, 255, 255)" : text]);
      expect(await page.locator(".moment-cell.is-seconds b").evaluate((part) => getComputedStyle(part).color)).toBe(rose);
      await page.click("#sheet-close");
      await expect(page.locator(".moment-cells")).toBeHidden();
    }
  }
});

test("the calendar names the days of the week with English letters, Sunday first", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await page.click("#story-add");
  await page.click(".story-date-field");
  await expect(page.locator(".date-weekday")).toHaveText(["S", "M", "T", "W", "T", "F", "S"]);
});

const trashOfTwoDays = (page) =>
  page.evaluate(() => {
    const items = {};
    ["x1", "x2"].forEach((id, index) => {
      items[`moment_${id}`] = { kind: "moment", id, data: { id, date: "2025-03-14", title: `يوم ${id}`, text: "", kind: "" }, at: Date.now() - index };
    });
    window.__fb.set("shared/trash", { items });
  });

test("choose all in a trash ticks every row, and the two buttons under them act on all of them", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await trashOfTwoDays(page);
  await page.click('[data-trash="moment"]');
  await expect(page.locator(".trash-item")).toHaveCount(2);
  await expect(page.locator(".trash-bar")).toBeHidden();
  await page.click(".trash-all");
  await expect(page.locator(".trash-item.is-picked")).toHaveCount(2);
  await expect(page.locator(".trash-picked")).toHaveText("2 محددين");
  await expect(page.locator(".trash-bar .trash-action--restore")).toContainText("2");
  // The rows' own buttons step aside while several are chosen
  await expect(page.locator(".trash-item .trash-action").first()).toBeHidden();
  await page.click(".trash-all");
  await expect(page.locator(".trash-item.is-picked")).toHaveCount(0);
  await expect(page.locator(".trash-bar")).toBeHidden();
  await page.click(".trash-all");
  await page.click(".trash-bar .trash-action--restore");
  await expect(page.locator(".trash-empty")).toBeVisible();
  await expect(page.locator(".trash-all")).toBeHidden();
  await expect.poll(async () => Object.keys((await serverDoc(page, "shared/trash")).items).length).toBe(0);
  expect(page.errors).toEqual([]);
});

test("choose all, then delete for good, asks once and empties this trash", async ({ page }) => {
  await start(page, "nour");
  await goTo(page, "story");
  await trashOfTwoDays(page);
  await page.click('[data-trash="moment"]');
  await page.click(".trash-all");
  await page.click(".trash-bar .trash-action--delete");
  await page.locator(".confirm-actions .is-delete").click();
  await expect(page.locator(".trash-empty")).toBeVisible();
  expect(Object.keys((await serverDoc(page, "shared/trash")).items)).toEqual([]);
});
