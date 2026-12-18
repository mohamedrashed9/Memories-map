// js/icons.js
// The line icons (24×24, drawn with the current colour): the wrapper every section uses, and the icons more than one
// section draws.

/** An icon from the shapes inside it. */
export const lineIcon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

/** A filled heart in a thin ring: the mark of a day of Memories Map (its counter and its menu). */
export function buildHeartRing() {
  const ring = document.createElement("span");
  ring.className = "moment-heart";
  ring.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20Z" /></svg>';
  return ring;
}

export const PLUS_ICON = lineIcon('<path d="M12 5v14M5 12h14" />');
export const CLOSE_ICON = lineIcon('<path d="M6 6l12 12M18 6L6 18" />');
export const PENCIL_ICON = lineIcon('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" />');
export const TRASH_ICON = lineIcon('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />');
export const BIN_ICON = lineIcon('<path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l1 12.5h9l1-12.5M9.5 7V4.5h5V7" />');
export const CALENDAR_ICON = lineIcon('<rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8.5 3v4M15.5 3v4" />');
