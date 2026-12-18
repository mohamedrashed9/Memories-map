// js/jar.js
// The love jar page. Closed (most of the month): a jar full of coloured papers that never shows how many there are,
// how many papers this account wrote this month, the days left until it opens, a nudge when nothing was written today,
// and a + to drop a new paper. Open (the month's last day and the two after it): every paper of that month with its
// writer's name and its date. Papers live in jar-store.js.

import { countOf, createButton, createElement, createField, createLabelled, tapFeedback, hasText } from "./ui.js?v=c0efbc8f";
import { openSheet, closeSheet } from "./sheet.js?v=c0efbc8f";
import { PLUS_ICON } from "./icons.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { ARABIC_MONTHS } from "./date-utils.js?v=c0efbc8f";
import { addPaper, daysUntilOpen, jarOpenMonth, monthKeyOf, myPapersOf, papersOf, wroteToday } from "./jar-store.js?v=c0efbc8f";

const NAMES = { nour: "نور", adam: "آدم" };
// How many paper colours the jar and the opened cards cycle through (jar.css: --paper-1 … --paper-6)
const PAPER_TONES = 6;
// The papers drawn in the jar: [x, y, turn, colour]. Always the same ones, so the jar never tells how many are inside
const JAR_PAPERS = [
  [50, 94, 35, 1], [66, 108, 35, 1], [32, 124, 12, 2], [62, 128, -8, 2], [118, 98, -28, 4], [122, 116, -22, 5],
  [100, 134, -10, 3], [116, 148, -6, 4], [28, 150, 16, 6], [80, 160, 0, 6], [126, 176, -14, 6], [28, 204, 22, 1],
  [56, 198, 32, 5], [100, 206, 32, 3], [132, 206, -2, 4],
];

const body = document.getElementById("jar-body");
const page = body.closest(".page");

/** "16 يوم", "يومين", "3 أيام". */
const daysCount = (days) => countOf(days, { one: "يوم واحد", two: "يومين", few: "أيام", many: "يوم" });

/** The jar drawing: the lid, the glass, its shine, and the papers inside clipped to the glass. */
function buildJarDrawing() {
  const glass = "M62 36v10C34 56 24 72 24 100v100a30 30 0 0 0 30 30h92a30 30 0 0 0 30-30V100c0-28-10-44-38-54V36Z";
  const papers = JAR_PAPERS.map(
    ([x, y, turn, tone]) =>
      `<g class="jar-paper-shape jar-tone-${tone}" transform="translate(${x} ${y}) rotate(${turn})"><rect width="38" height="25" rx="4" /><path d="M7 9h22M7 16h16" /></g>`,
  ).join("");
  const drawing = createElement("div", "jar-drawing");
  drawing.innerHTML = `<svg viewBox="0 0 200 236" aria-hidden="true">
    <defs><clipPath id="jar-glass"><path d="${glass}" /></clipPath></defs>
    <path class="jar-glass" d="${glass}" />
    <g clip-path="url(#jar-glass)">${papers}</g>
    <path class="jar-shine" d="M38 100v68" />
    <rect class="jar-lid" x="54" y="8" width="92" height="28" rx="9" />
  </svg>`;
  return drawing;
}

/** The closed jar: the drawing, how many papers this account wrote this month, the days left and today's nudge. */
function renderClosed() {
  const now = new Date();
  const mine = myPapersOf(monthKeyOf(now)).length;
  const closed = createElement("div", "jar-closed");
  const mineLine = mine
    ? `${say("إنتي كتبتي", "إنت كتبت")} ${countOf(mine, { one: "ورقة واحدة", two: "ورقتين", few: "ورقات", many: "ورقة" })} الشهر ده`
    : say("لسه ما كتبتيش ورق الشهر ده", "لسه ما كتبتش ورق الشهر ده");
  const today = createElement("p", "jar-today", say("لسه ما كتبتيش النهاردة", "لسه ما كتبتش النهاردة"));
  today.hidden = wroteToday();
  closed.append(
    buildJarDrawing(),
    createElement("p", "jar-mine", mineLine),
    createElement("p", "jar-secret", `الورق سر لحد آخر الشهر · باقي ${daysCount(daysUntilOpen(now))}`),
    today,
  );
  return closed;
}

/** The open jar: its month, how many sweet things there were, and every paper with its writer and date. */
function renderOpened(month) {
  const papers = papersOf(month);
  const monthIndex = Number(month.slice(5)) - 1;
  const opened = createElement("div", "jar-opened");
  const count = papers.length
    ? `${countOf(papers.length, { one: "حاجة حلوة واحدة", two: "حاجتين حلوين", few: "حاجات حلوة", many: "حاجة حلوة" })} ${papers.length === 2 ? "عملتوهم" : "عملتوها"} لبعض`
    : "البرطمان كان فاضي الشهر ده";
  const list = createElement("div", "jar-papers");
  papers.forEach((paper, index) => {
    const card = createElement("article", `jar-paper jar-tone-${(index % PAPER_TONES) + 1}`);
    const head = createElement("div", "jar-paper-head");
    const date = new Date(paper.at);
    head.append(createElement("span", "jar-paper-by", NAMES[paper.by] ?? ""), createElement("span", "jar-paper-date", `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]}`));
    card.append(head, createElement("p", "jar-paper-text", paper.text));
    list.append(card);
  });
  opened.append(createElement("h3", "jar-opened-title", `اتفتح برطمان ${ARABIC_MONTHS[monthIndex]} 🎉`), createElement("p", "jar-opened-count", count), list);
  return opened;
}

/** Draws the page for today: the closed jar, or the month's papers once it opened. */
function renderJar() {
  const openMonth = jarOpenMonth();
  body.replaceChildren(openMonth ? renderOpened(openMonth) : renderClosed());
  add.hidden = Boolean(openMonth);
}

/** The popup that drops a new paper into the jar. */
function openAdd() {
  tapFeedback();
  const field = createField({ className: "note-field jar-field", maxLength: 160, placeholder: "النهاردة…", rows: 4 });
  const save = () => {
    if (!hasText(field)) return;
    addPaper(field.value.trim());
    closeSheet();
  };
  const drop = createButton("pill-button is-green", "حطها");
  drop.addEventListener("click", save);
  const cancel = createButton("pill-button pill-button--quiet", "إلغاء");
  cancel.addEventListener("click", closeSheet);
  const actions = createElement("div", "sheet-actions");
  actions.append(drop, cancel);
  const form = createElement("div", "sheet-form jar-editor");
  form.append(
    createElement("h3", "sheet-title", "ورقة جديدة"),
    createLabelled(say("اكتبي حاجة حلوة آدم عملها", "اكتب حاجة حلوة نور عملتها"), field),
    createElement("p", "sheet-form-note", "محدش هيشوفها غير آخر الشهر 🤍"),
    actions,
  );
  openSheet({ content: form });
  requestAnimationFrame(() => field.focus());
}

const add = createButton("float-add jar-add");
add.insertAdjacentHTML("afterbegin", PLUS_ICON);
add.setAttribute("aria-label", "ضيف ورقة");
add.addEventListener("click", openAdd);
page.append(add);
renderJar();

document.addEventListener("jar:notes", renderJar);
document.addEventListener("cloud:account", renderJar);
// The day may have changed since the page was drawn (the jar opens and closes by the date)
document.addEventListener("page:show", (event) => event.detail === "jar" && renderJar());
