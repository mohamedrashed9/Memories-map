// js/trash.js
// The trash button of the home map, the timeline and the photos, and the full page it opens: what was deleted from that
// page in the last 30 days, each with "bring it back" (green) and "delete for good" (red, asked first).

import { canEditHome, sayLocked, HOME_LOCKED_MESSAGE } from "./gift-unlock.js?v=c0efbc8f";
import { playSound } from "./sounds.js?v=c0efbc8f";
import { openSheet, buildBadge } from "./sheet.js?v=c0efbc8f";
import { createElement, createButton, tapFeedback } from "./ui.js?v=c0efbc8f";
import { say, isSignedIn } from "./cloud-sync.js?v=c0efbc8f";
import { longDate, dateOf } from "./date-utils.js?v=c0efbc8f";
import { trashed, onTrashChange, deleteForever, restorePlan, forget, daysLeft, TRASH_DAYS } from "./trash-store.js?v=c0efbc8f";
import { trashedPhotos, onTrashedPhotos, restorePhoto, deletePhotoForever } from "./album-store.js?v=c0efbc8f";
import { restoreMoment } from "./story.js?v=c0efbc8f";
import { playRise } from "./sea-trash.js?v=c0efbc8f";
import { BIN_ICON, CALENDAR_ICON } from "./icons.js?v=c0efbc8f";

const RESTORE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4 12l5 5" /><path d="M4 12h10a6 6 0 0 1 6 6" /></svg>';

const dayLine = (date) => (date ? longDate(dateOf(date)) : "من غير تاريخ");

// The empty trash of the map and of the photos shows a bottle on the water, like the one on the map; the story's an empty
// bin. Only what is above the wave shows: the clip follows the wave, so nothing of the bottle is seen under the water
const EMPTY_ART = '<svg class="trash-art" viewBox="0 0 190 150" aria-hidden="true"><defs><clipPath id="trash-above"><path d="M-30 -60H220V120H180C164 112 150 112 136 120C122 128 108 128 94 120C80 112 66 112 52 120C38 128 24 128 10 120H-30Z" /></clipPath></defs><ellipse class="trash-art-glow" cx="95" cy="118" rx="78" ry="12" /><g clip-path="url(#trash-above)"><g class="sea-rise"><g class="sea-float"><g transform="rotate(32 95 74)"><path class="sea-glass" d="M84 24h22v20c0 7 16 11 16 27v48a11 11 0 0 1-11 11H79a11 11 0 0 1-11-11V71c0-16 16-20 16-27Z" /><rect class="sea-cork" x="86" y="12" width="18" height="14" rx="4" /><rect class="sea-paper" x="82" y="66" width="26" height="44" rx="5" /><path class="sea-ink" d="M88 79h14M88 89h14M88 99h8" /></g></g></g></g><ellipse class="sea-ripple" cx="95" cy="120" rx="58" ry="13" /><path class="trash-art-wave" d="M10 120c14 8 28 8 42 0s28-8 42 0 28 8 42 0 28-8 44 0" /></svg>';
// How much bigger this bottle is than the map's
const ART_GROW = 2.4;

const BIN_ART = '<svg class="trash-bin-art" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9.500 7V4.500h5V7M6 7l1 13h10l1-13" /><path d="M10 11v5M14 11v5" /></svg>';

// The second line under an empty trash's words, the same for the map and the story
const backAnyTime = () => say("وتقدري ترجّعيها في أي وقت", "وتقدر ترجّعها في أي وقت");

// What each page's trash shows. The photos' one is drawn like a page of the app (a title card, the bottle when empty)
const KINDS = {
  plan: {
    title: "المحذوفات من الخريطة",
    empty: () => [say("أي ذكرى تمسحيها هتستناكي هنا", "أي ذكرى تمسحها هتستناك هنا"), backAnyTime()],
    items: () => trashed("plan").map((entry) => ({ entry, name: entry.data.text, detail: dayLine(entry.data.date) })),
    restore: restorePlan,
    remove: deleteForever,
  },
  moment: {
    title: "المحذوفات من حكايتنا",
    empty: () => [say("أي يوم تمسحيه هيستناكي هنا", "أي يوم تمسحه هيستناك هنا"), backAnyTime()],
    items: () => trashed("moment").map((entry) => ({ entry, name: entry.data.title, detail: dayLine(entry.data.date) })),
    restore: (entry) => {
      restoreMoment(entry.data);
      forget(entry);
    },
    remove: deleteForever,
  },
  photo: {
    title: "Deleted",
    card: true,
    note: `الصور بتفضل هنا ${TRASH_DAYS} يوم قبل ما تتمسح نهائي`,
    emptyTitle: "لسه مفيش صور محذوفة",
    empty: () => [
      say(
        `أي صورة تمسحيها هتستنى هنا ${TRASH_DAYS} يوم قبل ما تتمسح نهائي، وتقدري ترجّعيها في أي وقت`,
        `أي صورة تمسحها هتستنى هنا ${TRASH_DAYS} يوم قبل ما تتمسح نهائي، وتقدر ترجّعها في أي وقت`,
      ),
    ],
    items: () => trashedPhotos().map((photo) => ({ entry: photo, name: "صورة", detail: "", image: photo.src })),
    restore: (photo) => restorePhoto(photo.id),
    remove: deletePhotoForever,
  },
};

// The picture of a row that has none of its own: a pin for the map, a calendar for a day of the story
const ROW_ICONS = {
  plan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></svg>',
  moment: CALENDAR_ICON,
};

// The kind whose trash is on screen (null when there is none)
let open = null;

function actionButton(className, icon, label, onClick) {
  const button = createButton(`trash-action ${className}`);
  // The words on the right, the icon on the left
  button.innerHTML = icon;
  button.prepend(createElement("span", "", label));
  button.addEventListener("click", () => {
    tapFeedback();
    onClick();
  });
  return button;
}

const LEAVE_MS = 180;
const CLOSE_GAP_MS = 190;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

// ---------- Choosing several: the photos' grid and the rows of the other two ----------

// What is ticked (ids); with none ticked the two buttons under the photos act on all of them
const picked = new Set();
const daysWord = (left) => `${left} ${left >= 3 && left <= 10 ? "أيام" : "يوم"}`;
const entries = () => (open ? KINDS[open].items().map((item) => item.entry) : []);
const chosen = () => {
  const all = entries();
  const some = all.filter((entry) => picked.has(entry.id));
  return some.length ? some : all;
};

function toggle(id) {
  tapFeedback();
  if (!picked.delete(id)) picked.add(id);
  syncBar();
}

/** One square: the picture, the days it has left, and a box that is ticked once it is chosen. */
function buildTile(photo) {
  const item = createElement("li", "trash-item trash-tile");
  item.dataset.id = photo.id;
  const button = createButton("trash-tile-button");
  button.setAttribute("aria-label", "صورة");
  const image = createElement("img");
  image.src = photo.src;
  image.alt = "";
  button.append(image, createElement("span", "trash-check"), createElement("span", "trash-tile-days", `باقي ${daysWord(daysLeft(photo))}`));
  button.addEventListener("click", () => toggle(photo.id));
  item.append(button);
  return item;
}

/** Marks what is ticked, and names the two buttons after what they will act on: the ticked ones, or all of them. */
function syncBar() {
  const page = document.querySelector(".trash-page");
  if (!page) return;
  const all = entries();
  [...picked].forEach((id) => all.some((entry) => entry.id === id) || picked.delete(id));
  const count = picked.size;
  page.classList.toggle("is-picking", count > 0);
  page.querySelectorAll(".trash-item").forEach((item) => {
    const on = picked.has(item.dataset.id);
    item.classList.toggle("is-picked", on);
    item.querySelector("[aria-pressed]")?.setAttribute("aria-pressed", String(on));
  });
  page.querySelector(".trash-tools").hidden = all.length === 0;
  page.querySelector(".trash-picked").textContent = count === 0 ? "" : count === 1 ? "واحدة محددة" : `${count} ${count === 2 ? "محددين" : "محددة"}`;
  const bar = page.querySelector(".trash-bar");
  // The rows have their own buttons, so theirs show only once something is ticked
  bar.hidden = all.length === 0 || (open !== "photo" && count === 0);
  // The photos' pills keep their words (how many are ticked shows above the grid)
  const photos = open === "photo";
  bar.querySelector(".trash-action--restore span").textContent = photos ? "رجّعها" : count ? `رجّع (${count})` : "رجّع الكل";
  bar.querySelector(".trash-action--delete span").textContent = photos ? "امسحها نهائي" : count ? `امسح (${count})` : "فضّي السلة";
}

/** Above the list: choose all (again takes them all off), and how many are chosen. */
function buildTools() {
  const tools = createElement("div", "trash-tools");
  const all = createButton("trash-all", "حدد الكل");
  all.addEventListener("click", () => {
    tapFeedback();
    const ids = entries().map((entry) => entry.id);
    if (ids.every((id) => picked.has(id))) picked.clear();
    else ids.forEach((id) => picked.add(id));
    syncBar();
  });
  tools.append(all, createElement("span", "trash-picked"));
  return tools;
}

/** Sends those off the screen, then does what was asked with each. */
async function leaveChosen(list, then) {
  const items = list.map((entry) => document.querySelector(`.trash-item[data-id="${CSS.escape(entry.id)}"]`)).filter(Boolean);
  await Promise.all(
    items.map((item) => {
      item.style.pointerEvents = "none";
      return item.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.8)" }], { duration: LEAVE_MS, easing: "ease-out", fill: "forwards" }).finished;
    }),
  );
  list.forEach(then);
  picked.clear();
  refresh();
}

function buildBar(kind) {
  const bar = createElement("div", "trash-actions trash-bar");
  bar.append(
    actionButton("trash-action--restore", RESTORE_ICON, "", () => leaveChosen(chosen(), KINDS[kind].restore)),
    actionButton("trash-action--delete", BIN_ICON, "", () => {
      const list = chosen();
      const many = list.length > 1;
      const what = many ? `${list.length} حاجات مش هترجع تاني` : "الحاجة دي مش هترجع تاني";
      confirmDelete(what, () => leaveChosen(list, KINDS[kind].remove), many);
    }),
  );
  return bar;
}

/** Sends a row off (back home to the right, or shrinking away), closes the room it leaves so the rows under it glide up,
 * then does what was asked. */
async function leave(row, className, then) {
  row.classList.add(className);
  const away = className === "is-restoring" ? "translateX(48%)" : "scale(0.9)";
  await row.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: away }], { duration: LEAVE_MS, easing: "ease-out", fill: "forwards" }).finished;
  const gap = parseFloat(getComputedStyle(row.parentElement ?? row).rowGap) || 0;
  row.style.overflow = "hidden";
  await row.animate(
    [
      { height: `${row.offsetHeight}px`, marginBottom: "0px" },
      { height: "0px", paddingTop: "0px", paddingBottom: "0px", borderWidth: "0px", marginBottom: `${-gap}px` },
    ],
    { duration: CLOSE_GAP_MS, easing: EASE, fill: "forwards" },
  ).finished;
  then();
}

function buildRow(kind, { entry, name, detail, image }) {
  const row = createElement("li", "trash-item");
  row.dataset.id = entry.id;
  if (image) {
    const thumb = createElement("img", "trash-thumb");
    thumb.src = image;
    thumb.alt = "";
    row.append(thumb);
  } else {
    const icon = createElement("span", "trash-thumb trash-thumb--icon");
    icon.innerHTML = ROW_ICONS[kind];
    row.append(icon);
  }
  const info = createElement("div", "trash-info");
  const left = daysLeft(entry);
  info.append(createElement("b", "", name));
  if (detail) info.append(createElement("span", "", detail));
  info.append(createElement("span", "trash-left", `فاضل ${left} ${left >= 3 && left <= 10 ? "أيام" : "يوم"}`));
  const top = createElement("div", "trash-row");
  const leftChip = info.querySelector(".trash-left");
  const check = createButton("trash-check");
  check.setAttribute("aria-label", `حدد ${name}`);
  top.append(check, row.firstChild, info, leftChip);
  // A tap anywhere on the row's top ticks it
  top.addEventListener("click", () => toggle(entry.id));
  const actions = createElement("div", "trash-actions");
  row.append(top, actions);
  actions.append(
    actionButton("trash-action--restore", RESTORE_ICON, "رجّعها", () =>
      leave(row, "is-restoring", () => {
        KINDS[kind].restore(entry);
        refresh();
      }),
    ),
    actionButton("trash-action--delete", BIN_ICON, "امسحها خالص", () =>
      confirmDelete(`${name} مش هترجع تاني`, () =>
        leave(row, "is-removing", () => {
          KINDS[kind].remove(entry);
          refresh();
        }),
      ),
    ),
  );
  return row;
}

function buildList(kind) {
  const list = createElement("ul", "trash-list");
  const items = KINDS[kind].items();
  if (items.length === 0) {
    const empty = createElement("li", "trash-empty");
    const bottle = kind !== "moment";
    empty.innerHTML = bottle ? EMPTY_ART : BIN_ART;
    if (bottle) {
      const part = (name) => empty.querySelector(`.sea-${name}`);
      playRise({ rise: part("rise"), float: part("float"), ripple: part("ripple") }, ART_GROW);
    }
    empty.append(createElement("b", "", KINDS[kind].emptyTitle ?? "السلة فاضية"), ...KINDS[kind].empty().map((line) => createElement("p", "", line)));
    list.append(empty);
  }
  else if (kind === "photo") {
    list.classList.add("trash-grid");
    list.append(...trashedPhotos().map(buildTile));
  } else list.append(...items.map((item) => buildRow(kind, item)));
  return list;
}

/** The theme button of every screen, on the left as everywhere (the app's own one is under the full page). */
function buildThemeButton() {
  const real = document.getElementById("theme-toggle");
  const button = createButton("theme-toggle trash-theme");
  button.setAttribute("aria-label", "تبديل الوضع");
  button.innerHTML = real.innerHTML;
  button.addEventListener("click", () => real.click());
  return button;
}

/** The trash of one page, as a page of its own over the app. */
function showList(kind) {
  const { title, card, note } = KINDS[kind];
  const page = createElement("div", card ? "trash-page has-card" : "trash-page");
  let head = createElement("h3", "trash-title", title);
  if (card) {
    head = createElement("div", "page-head trash-head");
    head.append(createElement("h2", "", title));
  }
  page.append(
    head,
    createElement("p", "trash-note", note ?? `كل حاجة بتتمسح لوحدها بعد ${TRASH_DAYS} يوم`),
    buildTools(),
    buildList(kind),
    buildBar(kind),
    buildThemeButton(),
  );
  picked.clear();
  openSheet({ content: page, variant: "sheet--page", onClose: () => (open = null) });
  open = kind;
  syncBar();
}

/** Asks once more, in a small card over the trash page. */
function confirmDelete(what, remove, many = false) {
  const layer = createElement("div", "trash-confirm");
  const yes = createButton("pill-button is-delete", many ? "امسحهم خالص" : "امسحها خالص");
  yes.insertAdjacentHTML("beforeend", BIN_ICON);
  const no = createButton("pill-button pill-button--quiet", many ? "لأ، سيبهم" : "لأ، سيبها");
  // The card fades out quickly while the row is already leaving
  const shut = () => {
    layer.style.pointerEvents = "none";
    layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" }).finished.then(() => layer.remove());
  };
  yes.addEventListener("click", () => {
    tapFeedback();
    shut();
    remove();
  });
  no.addEventListener("click", () => {
    tapFeedback();
    shut();
  });
  const actions = createElement("div", "confirm-actions");
  actions.append(yes, no);
  const card = createElement("div", "trash-confirm-card");
  card.append(
    buildBadge({ icon: BIN_ICON, tone: "delete" }),
    createElement("h3", "sheet-box-title", many ? say("تمسحيهم خالص؟", "تمسحهم خالص؟") : say("تمسحيها خالص؟", "تمسحها خالص؟")),
    createElement("p", "trash-note", what),
    actions,
  );
  layer.append(card);
  document.querySelector(".trash-page")?.append(layer);
}

const buttons = [...document.querySelectorAll("[data-trash]")];
buttons.forEach((button) =>
  button.addEventListener("click", () => {
    tapFeedback();
    // Bringing a memory back or deleting it for good changes the home page too
    if (button.dataset.trash === "plan" && !canEditHome()) return sayLocked(button, HOME_LOCKED_MESSAGE);
    playSound("page");
    showList(button.dataset.trash);
  }),
);

// Something changed while the list is up (the other phone, or Firebase answering): it is drawn again
function refresh() {
  if (!open) return;
  const list = document.querySelector(".trash-list");
  if (list) list.replaceWith(buildList(open));
  syncBar();
}
onTrashChange(refresh);
onTrashedPhotos(refresh);

// The photos' trash button says how many wait in it
function syncCount() {
  const count = trashedPhotos().length;
  const badge = document.querySelector(".trash-count");
  if (badge) badge.textContent = count ? String(count) : "";
}
onTrashedPhotos(syncCount);
syncCount();

const syncButtons = () => buttons.forEach((button) => (button.hidden = !isSignedIn()));
document.addEventListener("cloud:account", syncButtons);
syncButtons();
