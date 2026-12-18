// js/date-utils.js
// Date helpers shared across the app: the midnight day boundary, local date keys, Arabic month names and time spans.

// The hour of her local clock at which a new day of gifts and letters begins
const DAY_START_HOUR = 0;

export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60 * MS_PER_SECOND;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;
export const MS_PER_DAY = 24 * MS_PER_HOUR;

export const ARABIC_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** A number written with at least two digits ("6" becomes "06"). */
export const pad2 = (value) => String(value).padStart(2, "0");

/** A date as local YYYY-MM-DD, the form plans are saved in and date inputs use; defaults to today. */
export function localDateValue(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** A "YYYY-MM-DD" key as a local date, at noon unless asked (noon keeps clock changes from moving it to another day). */
export function dateOf(key, hour = 12) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, hour);
}

/** A date written out in Arabic: 20 يونيو 2026. */
export const longDate = (date) => `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}`;

/** The day's key as local YYYY-MM-DD, where a day runs from midnight to midnight, like the clock. */
export function dayKey(date = new Date()) {
  return localDateValue(new Date(date.getTime() - DAY_START_HOUR * MS_PER_HOUR));
}
