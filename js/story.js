// js/story.js
// The Memories Map timeline. Its moments live in Firestore at shared/story (items: a list of
// { id, date: YYYY-MM-DD, title, text, kind }), so every account sees the same timeline live. Any signed-in account
// edits it: the green + in the top corner adds a moment, and a long press on a moment opens a small
// menu to change it or delete it (deleting asks first). A plain tap opens the moment's counter in a popup
// (occasions.js); a scroll opens nothing. The two birthdays are named for whoever reads them:
// on his account his is "يوم ميلادي" and hers "يوم ميلاد نور", on hers the other way round. The test account's
// Reset only wipes its own backup, so the timeline survives it. Until the first edit the document does not exist and
// the four moments below are shown; the first edit writes them all to Firebase, and from then on Firebase is the only
// source. The countdown in the middle of the bar runs to the nearest moment still ahead (countdown.js).

import { createElement, createButton, createField, tapFeedback, hasText } from "./ui.js?v=c0efbc8f";
import { db, isSignedIn, say, followSharedDoc } from "./cloud-sync.js?v=c0efbc8f";
import { doc, serverTimestamp } from "../vendor/firebase-13.5.0.js";
import { setDoc } from "./write-guard.js?v=c0efbc8f";
import { keepMoment } from "./trash-store.js?v=c0efbc8f";
import { openSheet, closeSheet, buildSheetMessage, askInSheet } from "./sheet.js?v=c0efbc8f";
import { buildDateField } from "./date-picker.js?v=c0efbc8f";
import { dateOf, longDate, localDateValue } from "./date-utils.js?v=c0efbc8f";
import { ENGAGEMENT_DATE, WEDDING_DATE } from "./content.js?v=c0efbc8f";
import { TRASH_ICON, buildHeartRing } from "./icons.js?v=c0efbc8f";

const TITLE_MAX_LENGTH = 60;
const TEXT_MAX_LENGTH = 240;
// The calendar lets a moment be far in the future (the wedding, and whatever comes after)
const LATEST_DATE = "2099-12-31";

/** The timeline as it was written in the page, shown until the first edit saves its own copy to Firebase. */
const DEFAULT_MOMENTS = [
  { id: "born-m", date: "1999-03-14", title: "يوم ميلادي", text: "يوم عادي جدًا، بس كان بداية كل حاجة.", kind: "" },
  { id: "born-s", date: "2001-07-21", title: "يوم ميلادك", text: "جت الدنيا في عز الصيف.", kind: "" },
  { id: "engaged", date: localDateValue(ENGAGEMENT_DATE), title: "يوم التخرج", text: "أخيرًا خلصنا، والصور كلها طلعت حلوة.", kind: "engagement" },
  { id: "wedding", date: localDateValue(WEDDING_DATE), title: "السفرية الجاية", text: "التذاكر اتحجزت، فاضل بس نجهز الشنط.", kind: "" },
];

const storyDoc = doc(db, "shared", "story");
const timeline = document.querySelector(".timeline");
const addButton = document.getElementById("story-add");

let moments = DEFAULT_MOMENTS;
let canEdit = false;
// How long a finger rests on a moment before its menu opens, and how far it may drift (a scroll) and still count
const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 10;

/** "20 يونيو 2026", like the rest of the page. */
function formatDate(value) {
  return longDate(dateOf(value));
}

const byDate = (a, b) => a.date.localeCompare(b.date);

/** The two birthdays as each account says them, while they still carry the title they started with. */
const ACCOUNT_TITLES = {
  "born-m": { saved: "يوم ميلادي", title: () => say("يوم ميلاد آدم", "يوم ميلادي") },
  "born-s": { saved: "يوم ميلادك", title: () => say("يوم ميلادي", "يوم ميلاد نور") },
};

/** The title of a moment as this account reads it (a birthday renamed by hand keeps its own name). */
function displayTitle(moment) {
  const own = ACCOUNT_TITLES[moment.id];
  return own && moment.title === own.saved ? own.title() : moment.title;
}

/** A moment by its id, with its title as this account reads it, or null when it is gone. */
export function momentById(id) {
  const moment = moments.find((item) => item.id === id);
  return moment ? { ...moment, title: displayTitle(moment) } : null;
}

/** Draws the moments in date order. A moment still to come gets the dashed ring; the engagement keeps its rose dot. */
function render() {
  if (!timeline) return;
  const today = localDateValue();
  timeline.replaceChildren(
    ...[...moments].sort(byDate).map((moment) => {
      const kind = moment.kind === "engagement" ? " moment--engagement" : moment.date > today ? " moment--next" : "";
      const item = createElement("li", `moment${kind}`);
      item.dataset.id = moment.id;
      const time = createElement("time", "", formatDate(moment.date));
      time.dateTime = moment.date;
      item.append(time, createElement("h3", "", displayTitle(moment)));
      item.tabIndex = 0;
      if (moment.text) item.append(createElement("p", "", moment.text));
      if (canEdit) {
        item.setAttribute("aria-description", "اضغط ضغطة طويلة عشان تعدّل أو تمسح");
      }
      return item;
    }),
  );
  timeline.classList.toggle("can-edit", canEdit);
  document.dispatchEvent(new Event("story:rendered"));
}

/** The nearest moment from today on ({ title, date }), or null when none is ahead. */
export function upcomingMoment() {
  const today = localDateValue();
  const next = [...moments].sort(byDate).find((moment) => moment.date >= today);
  return next ? { ...next, title: displayTitle(next) } : null;
}

/** Writes the whole timeline to Firebase (the phone queues it while offline, and the screen updates at once). */
function save(next) {
  moments = next;
  render();
  // Merged, so the gift switch kept in the same document (gift-switch.js) stays as it is
  setDoc(storyDoc, { items: next, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
}

/** Puts a deleted day back on the timeline (from the trash). */
export function restoreMoment(moment) {
  if (moments.some((entry) => entry.id === moment.id)) return;
  save([...moments, moment]);
}

/** The add/edit sheet: the title, a line about it, and the day on the calendar. */
function buildEditor(moment) {
  const editor = createElement("div", "plan-editor story-editor");
  const title = createField({ tag: "input", className: "note-field story-title-field", placeholder: "اسم اليوم", maxLength: TITLE_MAX_LENGTH, value: moment ? displayTitle(moment) : "" });
  const text = createField({ tag: "input", className: "note-field story-line-field story-text-field", placeholder: "كلمتين عنه (مش لازم)", maxLength: TEXT_MAX_LENGTH, value: moment?.text ?? "" });
  const date = buildDateField({ editor, value: moment?.date ?? localDateValue(), max: LATEST_DATE, className: "story-date-field" });
  const saveButton = createButton(`pill-button plan-save ${moment ? "is-edit" : "is-green"}`, moment ? "احفظ" : "ضيف");
  saveButton.addEventListener("click", () => {
    const day = date.getValue();
    if (!hasText(title)) return;
    if (!day) return;
    tapFeedback();
    // A birthday whose name was left as this account shows it keeps its saved name, so the other account still reads its own
    const typed = title.value.trim();
    const kept = moment && typed === displayTitle(moment) ? moment.title : typed;
    const entry = { id: moment?.id ?? `m${Date.now().toString(36)}`, date: day, title: kept, text: text.value.trim(), kind: moment?.kind ?? "" };
    save(moment ? moments.map((item) => (item.id === moment.id ? entry : item)) : [...moments, entry]);
    closeSheet();
  });

  const actions = createElement("div", "sheet-actions plan-actions");
  actions.append(saveButton);
  editor.append(createElement("h3", "sheet-title", moment ? "تعديل اليوم ده" : "يوم جديد"), title, text, date.field, date.step, actions);
  return editor;
}

function openEditor(moment) {
  if (!canEdit) return;
  tapFeedback();
  openSheet({ content: buildEditor(moment), variant: "sheet--map" });
}

addButton?.addEventListener("click", () => openEditor(null));


/** The menu of a moment, opened by a long press: change it, or delete it (asked first). */
function openMomentMenu(moment) {
  tapFeedback([10, 30, 10]);
  const edit = createButton("pill-button is-edit story-menu-edit", "عدّله");
  const remove = createButton("pill-button is-delete story-menu-delete", "امسحه");
  const actions = createElement("div", "confirm-actions story-menu");
  actions.append(edit, remove);
  // The same sheet stays open and turns into the editor or the question
  edit.addEventListener("click", () => openEditor(moment));
  remove.addEventListener("click", () => confirmDelete(moment));
  const menu = buildSheetMessage({ title: displayTitle(moment), text: formatDate(moment.date), extras: [actions] });
  menu.prepend(buildHeartRing());
  openSheet({ content: menu });
}

// The long press: the moment sinks a little under the finger while it rests there, and its menu opens when the time is up
let press = null;

function endPress() {
  if (!press) return;
  clearTimeout(press.timer);
  press.item.classList.remove("is-pressing");
  press = null;
}

/** Opens a moment's counter in a popup (occasions.js draws it). */
function openMomentPage(id) {
  tapFeedback();
  document.dispatchEvent(new CustomEvent("moment:open", { detail: id }));
}

// When the long press opens the menu, the click that follows the finger lifting must not also open the counter
let longPressAt = 0;
const LONG_PRESS_CLICK_GRACE_MS = 700;
// A press that travelled further than this was a scroll or a drag (a mouse still clicks after one), not a tap. It is
// more forgiving than the long press, so a finger that trembles a little still opens the moment
const TAP_MOVE_PX = 18;
let pressStart = null;
let pressMoved = false;

timeline?.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  const item = event.target.closest(".moment");
  const moment = item && moments.find((entry) => entry.id === item.dataset.id);
  if (!moment) return;
  endPress();
  pressStart = { x: event.clientX, y: event.clientY };
  pressMoved = false;
  item.classList.add("is-pressing");
  press = {
    item,
    x: event.clientX,
    y: event.clientY,
    // Only an account that can edit gets the menu on a long press
    timer: canEdit
      ? setTimeout(() => {
          endPress();
          longPressAt = performance.now();
          openMomentMenu(moment);
        }, LONG_PRESS_MS)
      : 0,
  };
});
timeline?.addEventListener("pointermove", (event) => {
  if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > LONG_PRESS_MOVE_PX) endPress();
  if (pressStart && Math.hypot(event.clientX - pressStart.x, event.clientY - pressStart.y) > TAP_MOVE_PX) pressMoved = true;
});
["pointerup", "pointercancel", "pointerleave"].forEach((type) => timeline?.addEventListener(type, endPress));
// No scroll listener: tapping the last moment, half cut off at the bottom, focuses it and the list scrolls a little by
// itself to show it whole. That scroll is not the finger moving, so it must not cancel the tap (it used to, which is why
// the last moment opened only now and then). A real scroll with the finger ends in pointercancel and sends no click.
// A plain tap opens the moment's counter. It listens for the click, which the phone only sends for a real tap (a scroll
// sends none), so a finger that trembles a little on the last moment, at the bottom edge of the list, still opens it
timeline?.addEventListener("click", (event) => {
  if (pressMoved || performance.now() - longPressAt < LONG_PRESS_CLICK_GRACE_MS) return;
  const item = event.target.closest(".moment");
  if (item && moments.some((entry) => entry.id === item.dataset.id)) openMomentPage(item.dataset.id);
});
// The phone's own long-press menu (copy, select) never opens over a moment
timeline?.addEventListener("contextmenu", (event) => {
  if (canEdit && event.target.closest(".moment")) event.preventDefault();
});

/** Asks in a popup before deleting a moment: Cancel keeps it, Confirm deletes it. */
function confirmDelete(moment) {
  tapFeedback();
  const confirm = createButton("pill-button is-delete story-delete-confirm", "امسح");
  confirm.insertAdjacentHTML("beforeend", TRASH_ICON);
  confirm.addEventListener("click", () => {
    tapFeedback();
    closeSheet();
    keepMoment(moment);
    save(moments.filter((entry) => entry.id !== moment.id));
  });
  askInSheet({
    yes: confirm,
    noWords: "لأ، سيبه",
    noClass: "story-delete-cancel",
    badge: { icon: TRASH_ICON, tone: "delete" },
    title: say(`تمسحي «${displayTitle(moment)}»؟`, `تمسح «${displayTitle(moment)}»؟`),
    text: say("هيروح المحذوفات، وتقدري ترجّعيه خلال 30 يوم", "هيروح المحذوفات، وتقدر ترجّعه خلال 30 يوم"),
  });
}

// On a keyboard, Enter on a moment opens its counter, and the menu key (or Shift+F10) its menu
timeline?.addEventListener("keydown", (event) => {
  if (!event.target.classList.contains("moment")) return;
  const moment = moments.find((entry) => entry.id === event.target.dataset.id);
  if (!moment) return;
  if (event.key === "Enter") openMomentPage(moment.id);
  else if (canEdit && (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) {
    event.preventDefault();
    openMomentMenu(moment);
  }
});

// shared/story, live for whoever is signed in; with no document yet the default moments stay
followSharedDoc(storyDoc, {
  reset: () => {
    canEdit = isSignedIn();
    if (addButton) addButton.hidden = !canEdit;
    render();
  },
  onData: (snapshot) => {
    const items = snapshot.exists() ? snapshot.data().items : null;
    moments = Array.isArray(items) ? items.filter((item) => item && item.id && /^\d{4}-\d{2}-\d{2}$/.test(item.date)) : DEFAULT_MOMENTS;
    render();
  },
});
