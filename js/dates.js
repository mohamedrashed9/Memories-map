// js/dates.js
// Writes the engagement and wedding dates wherever the page shows them (data-engagement and data-wedding, as
// "20 يونيو 2026"), so content.js is the only place to change them.

import { ENGAGEMENT_DATE, WEDDING_DATE } from "./content.js?v=c0efbc8f";
import { longDate } from "./date-utils.js?v=c0efbc8f";

/** Fills every element carrying this data attribute with the date. */
function writeDate(attribute, date) {
  document.querySelectorAll(`[data-${attribute}]`).forEach((element) => {
    element.textContent = longDate(date);
  });
}

writeDate("engagement", ENGAGEMENT_DATE);
writeDate("wedding", WEDDING_DATE);
