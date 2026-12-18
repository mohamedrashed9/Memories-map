// js/wallet.js
// The surprise page shows today's scratch card; the «كوبوناتي» pill under it opens the wallet of every gift scratched
// instead, with how many are still unused on the button.

import { createElement, createButton, tapFeedback } from "./ui.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { loadWallet, couponOf, useCoupon, daysLeft, dropExpired } from "./wallet-store.js?v=c0efbc8f";
import { pushLayer, releaseLayer, dropLayer } from "./sheet.js?v=c0efbc8f";


const walletButton = document.getElementById("wallet-button");
const todayPanel = document.getElementById("wallet-panel-today");
const walletPanel = document.getElementById("wallet-panel-coupons");
const count = document.getElementById("wallet-count");
const list = document.getElementById("wallet-list");

/** Shows the wallet in place of today's card, or today's card again; the button turns into the back arrow in the top-right corner while the wallet is open. */
function showWallet(open, { animate = true } = {}) {
  walletButton.classList.toggle("is-open", open);
  walletButton.setAttribute("aria-expanded", String(open));
  walletButton.setAttribute("aria-label", open ? "رجوع لمفاجأة النهاردة" : "كوبوناتي");
  todayPanel.hidden = open;
  walletPanel.hidden = !open;
  const shown = open ? walletPanel : todayPanel;
  shown.classList.remove("from-left", "from-right");
  if (animate) {
    void shown.offsetWidth;
    shown.classList.add(open ? "from-left" : "from-right");
  }
}

/** The time a coupon still has, in words. */
function timeLeft(days) {
  if (days <= 1) return "آخر يوم ⏳";
  if (days === 2) return "⏳ باقي يومين";
  return `⏳ باقي ${days} ${days <= 10 ? "أيام" : "يوم"}`;
}

/** One coupon of the wallet with how many of it are still unused ("x2"); "use" spends the oldest of them, the one that
 * runs out first, and its time left is the one shown. */
function buildWalletItem({ entry, count: copies }) {
  const coupon = couponOf(entry);
  const item = createElement("article", "wallet-item");
  // The gift's own picture in a round badge, the same as on the scratch card
  const icon = createElement("span", "wallet-item-icon", coupon.icon);
  icon.setAttribute("aria-hidden", "true");
  const info = createElement("div", "wallet-item-info");
  const title = createElement("h3", "", coupon.title);
  if (copies > 1) {
    const times = createElement("b", "wallet-item-times", `x${copies}`);
    times.dir = "ltr";
    title.append(" ", times);
  }
  info.append(title);
  if (coupon.note) info.append(createElement("p", "", coupon.note));
  const left = daysLeft(entry);
  info.append(createElement("span", left <= 3 ? "wallet-item-left is-soon" : "wallet-item-left", timeLeft(left)));
  const use = createButton("pill-button wallet-use", "استخدم");
  use.addEventListener("click", () => {
    tapFeedback();
    useCoupon(entry.id, entry.day);
  });
  item.append(icon, info, use);
  return item;
}

/** Fills the wallet with the coupons still unused, the newest on top, one line for each kind; and the count on its button. */
function renderWallet() {
  dropExpired();
  const open = loadWallet()
    .reverse()
    .filter((entry) => !entry.used);
  const kinds = new Map();
  open.forEach((entry) => {
    const kind = kinds.get(entry.id);
    // Going from the newest to the oldest, so the oldest is the one left in the line
    if (kind) Object.assign(kind, { entry, count: kind.count + 1 });
    else kinds.set(entry.id, { entry, count: 1 });
  });
  count.textContent = open.length > 0 ? String(open.length) : "";
  count.hidden = open.length === 0;
  if (kinds.size === 0) {
    // An empty wallet: a small card in the middle of the page, the news on one line and what to do on the next
    const empty = createElement("div", "wallet-empty");
    empty.append(
      createElement("span", "wallet-empty-icon", "🎁"),
      createElement("p", "wallet-empty-title", "لسه مفيش كوبونات…"),
      createElement("p", "", say("خربشي مفاجأة النهاردة وهتلاقيها هنا", "خربش مفاجأة النهاردة وهتلاقيها هنا")),
    );
    list.replaceChildren(empty);
    list.classList.add("is-empty");
    return;
  }
  list.classList.remove("is-empty");
  list.replaceChildren(...[...kinds.values()].map(buildWalletItem));
}

// The coupons are one step of their own: Back (or the X) from them returns to today's gift on the same page
const isWalletOpen = () => walletButton.classList.contains("is-open");
function closeWalletLayer() {
  if (isWalletOpen()) showWallet(false);
}

walletButton.addEventListener("click", () => {
  tapFeedback();
  if (isWalletOpen()) {
    releaseLayer(closeWalletLayer);
    showWallet(false);
  } else {
    showWallet(true);
    pushLayer(closeWalletLayer);
  }
});
document.addEventListener("wallet:change", renderWallet);
document.addEventListener("cloud:restored", renderWallet);

// Leaving the page closes the wallet, so the page always opens on today's card
document.addEventListener("page:show", (event) => {
  // Coming back after midnight: the days left are counted again
  if (event.detail === "scratch") renderWallet();
  if (event.detail !== "scratch" && isWalletOpen()) {
    dropLayer(closeWalletLayer);
    showWallet(false, { animate: false });
  }
});
// Adam's account has its own gifts and words
document.addEventListener("cloud:account", () => {
  renderWallet();
  showWallet(walletButton.classList.contains("is-open"), { animate: false });
});

showWallet(false, { animate: false });
renderWallet();
