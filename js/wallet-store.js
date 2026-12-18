// js/wallet-store.js
// The coupon wallet (one per account): every gift scratched is kept here until she uses it. Using one sends it to Adam in the app's chat
// and marks it as sent, so the wallet shows what is still hers to use and what she already asked for.

import { LOVE_COUPONS, COUPON_USE_TEXT, VETO_COUPON_ID, VETO_USE_TEXT } from "./content.js?v=c0efbc8f";
import { LOVE_COUPONS_HIM } from "./content-him.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";
import { readSaved, writeSaved } from "./ui.js?v=c0efbc8f";
import { dayKey, MS_PER_DAY } from "./date-utils.js?v=c0efbc8f";
import { openSheet, buildSheetMessage } from "./sheet.js?v=c0efbc8f";
import { shareUsed, partnerLastUsed, cancelPartnerLast, myLastUsed } from "./coupon-share.js?v=c0efbc8f";
import { sendAppMessage } from "./chat-send.js?v=c0efbc8f";

const WALLET_KEY = "coupon-wallet";

// A coupon lasts this many days; one not used by then is deleted
const COUPON_DAYS = 30;
// The day the timer came in: coupons that were already in the wallet count their days from it, so none vanished at once
const TIMER_FROM = "2026-12-13";

/** How many days an unused coupon still has, today included (0 or less: its time is over). */
export function daysLeft(entry, today = dayKey()) {
  const from = entry.day > TIMER_FROM ? entry.day : TIMER_FROM;
  return COUPON_DAYS - Math.round((Date.parse(today) - Date.parse(from)) / MS_PER_DAY);
}

const isExpired = (entry) => !entry.used && daysLeft(entry) <= 0;

/** Every coupon in the wallet, oldest first: { id, day, used }, where `used` is the day it was sent, or "" while it is still hers.
 * One whose time is over is not there any more. */
export function loadWallet() {
  const saved = readSaved(WALLET_KEY, []);
  return Array.isArray(saved) ? saved.filter((entry) => getCoupon(entry.id) && !isExpired(entry)) : [];
}

/** Deletes the coupons whose time is over from the phone (and so from its backup). */
export function dropExpired() {
  const saved = readSaved(WALLET_KEY, []);
  if (Array.isArray(saved) && saved.some(isExpired)) saveWallet(loadWallet());
}

/** The gifts of the account signed in: Nour's, or the same gifts in Adam's words on his own account. */
export const loveCoupons = () => say(LOVE_COUPONS, LOVE_COUPONS_HIM);

/** The other one's gifts (the ones shown in the line about the other one's gift of the day). */
export const partnerCoupons = () => say(LOVE_COUPONS_HIM, LOVE_COUPONS);

/** The gift with this id, if there is one. */
const getCoupon = (couponId) => loveCoupons().find((coupon) => coupon.id === couponId);

/** The gift behind a wallet entry. */
export const couponOf = (entry) => getCoupon(entry.id);

/** Tells the wallet list and the tab count to show the change. */
function saveWallet(entries) {
  writeSaved(WALLET_KEY, entries);
  document.dispatchEvent(new Event("wallet:change"));
}

/** Keeps the gift scratched on `day` in the wallet; doing it again for the same day changes nothing. */
export function addToWallet(couponId, day = dayKey()) {
  if (!getCoupon(couponId)) return;
  const entries = loadWallet();
  if (entries.some((entry) => entry.id === couponId && entry.day === day)) return;
  saveWallet([...entries, { id: couponId, day, used: "" }]);
}

/** The wallet entry of the gift scratched on `day`, if it is in the wallet. */
export const findEntry = (couponId, day) => loadWallet().find((entry) => entry.id === couponId && entry.day === day);

/**
 * Sends the gift to Adam in the app's chat (marked as sent by the app) and marks it as used, but only once the
 * message could really be sent, so a coupon is never spent without Adam being told. Returns whether it was used.
 */
export function useCoupon(couponId, day) {
  const coupon = getCoupon(couponId);
  if (!coupon) return false;
  if (couponId === VETO_COUPON_ID) return useVeto(coupon, day);
  const sent = sendAppMessage(COUPON_USE_TEXT.replace("{title}", coupon.title).replace("{icon}", coupon.icon));
  if (!sent) return false;
  markUsed(couponId, day);
  shareUsed(coupon, day);
  return true;
}

function markUsed(couponId, day) {
  saveWallet(loadWallet().map((entry) => (entry.id === couponId && entry.day === day ? { ...entry, used: dayKey() } : entry)));
}

/**
 * The veto coupon cancels the other one's last coupon (never another veto, and never one already cancelled). With
 * nothing to cancel it stays in the wallet and says so.
 */
function useVeto(coupon, day) {
  const target = partnerLastUsed();
  if (!target || target.cancelled || target.id === VETO_COUPON_ID) {
    openSheet({
      content: buildSheetMessage({
        icon: coupon.icon,
        title: "مفيش كوبون تلغيه دلوقتي",
        text: say("لما آدم يستخدم كوبون، تقدري تلغيه بالكوبون ده", "لما نور تستخدم كوبون، تقدر تلغيه بالكوبون ده"),
      }),
    });
    return false;
  }
  const sent = sendAppMessage(VETO_USE_TEXT.replace("{title}", target.title).replace("{icon}", target.icon));
  if (!sent) return false;
  cancelPartnerLast();
  markUsed(coupon.id, day);
  shareUsed(coupon, day);
  return true;
}

// The other one vetoed this account's last coupon: it shows as cancelled in the wallet
document.addEventListener("coupons:shared", () => {
  const mine = myLastUsed();
  if (!mine?.cancelled) return;
  const entries = loadWallet();
  if (!entries.some((entry) => entry.id === mine.id && entry.day === mine.day && entry.used && !entry.cancelled)) return;
  saveWallet(entries.map((entry) => (entry.id === mine.id && entry.day === mine.day ? { ...entry, cancelled: true } : entry)));
});
