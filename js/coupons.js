// js/coupons.js
// Builds the ticket shown for a gift under the scratch card.
// A real gift goes into the wallet, and can be sent to the other one in the app's chat to be used, from here or from the wallet.

import { BETTER_LUCK_COUPON } from "./content.js?v=c0efbc8f";
import { createElement, createButton } from "./ui.js?v=c0efbc8f";
import { findEntry, useCoupon } from "./wallet-store.js?v=c0efbc8f";
import { say } from "./cloud-sync.js?v=c0efbc8f";

/** The quiet label shown once a gift was sent to the other one. */
const buildSentLabel = () => createElement("span", "coupon-sent", say("اتبعت لآدم", "اتبعت لنور"));

/** The label of a coupon the other one cancelled with a veto. */
const buildCancelledLabel = () => createElement("span", "coupon-sent is-cancelled", "اتلغى 🚫");

/** The label under a used coupon: sent, or cancelled. */
const buildUsedLabel = (entry) => (entry?.cancelled ? buildCancelledLabel() : buildSentLabel());

/** Builds the line under a gift: a button that sends it to Adam, or the "sent" label once it was used. */
function buildCouponUse(coupon, day) {
  const use = createElement("div", "coupon-use");
  if (findEntry(coupon.id, day)?.used) {
    use.append(buildUsedLabel(findEntry(coupon.id, day)));
    return use;
  }
  // Words only, no send icon next to them
  const button = createButton("pill-button", "استخدم الكوبون");
  button.addEventListener("click", () => {
    if (useCoupon(coupon.id, day)) use.replaceChildren(buildSentLabel());
  });
  use.append(button);
  return use;
}

/** Builds the ticket element (icon, title, note and use button) for the gift scratched on `day`. */
export function buildTicket(coupon, day) {
  const ticket = createElement("article", "coupon");
  const info = createElement("div", "coupon-info");
  info.append(createElement("h3", "coupon-title", coupon.title));
  if (coupon.note) info.append(createElement("p", "coupon-note", coupon.note));
  ticket.append(createElement("span", "coupon-icon", coupon.icon), info);
  // The joke ticket has nothing to use
  if (coupon.id !== BETTER_LUCK_COUPON.id) ticket.append(buildCouponUse(coupon, day));
  return ticket;
}
