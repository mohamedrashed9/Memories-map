// js/sync-merge.js
// How the phone's copy and Firebase's copy of each synced thing are joined (the secret, the letters
// opened, the game's last result and prizes). Pure functions only: no Firebase, no page, so they are easy to test.
// Used by cloud-sync.js, which does the reading and writing.

const dayOf = (record) => (typeof record?.day === "string" ? record.day : "");
/** Of two records with a day, the one from the later day. */
const laterDay = (a, b) => (dayOf(b) > dayOf(a) ? b : a);

/** Every letter opened on either phone, once each, oldest first. */
function joinLogs(a, b) {
  const byKey = new Map();
  [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]
    .filter((entry) => entry?.day && entry?.id)
    .forEach((entry) => byKey.set(`${entry.day}|${entry.id}`, { day: entry.day, id: entry.id }));
  if (byKey.size === 0 && !Array.isArray(a) && !Array.isArray(b)) return null;
  return [...byKey.values()].sort((x, y) => x.day.localeCompare(y.day));
}

/** Every wording read on either phone, by letter. */
function joinDiscovered(a, b) {
  const isMap = (value) => value && typeof value === "object" && !Array.isArray(value);
  if (!isMap(a) && !isMap(b)) return null;
  const joined = {};
  [a, b].filter(isMap).forEach((map) =>
    Object.entries(map).forEach(([id, read]) => {
      const list = joined[id] ?? [];
      (Array.isArray(read) ? read : []).forEach((index) => {
        if (!list.includes(index)) list.push(index);
      });
      joined[id] = list.sort((x, y) => x - y);
    }),
  );
  return joined;
}

// Things kept on the phone that follow the account to its other phone too (the letter opened today, the secret, the
// game's last result), each with how the phone's copy and Firebase's copy are joined
export const SYNCED_STATE = {
  "secret-found": (a, b) => (a === true || b === true ? true : null),
  "game-last-result": (a, b) => (dayOf(a) || dayOf(b) ? laterDay(a, b) : null),
  "open-when-today": (a, b) => (dayOf(a) || dayOf(b) ? laterDay(a, b) : null),
  "open-when-log": joinLogs,
  "open-when-discovered": joinDiscovered,
  // The weeks whose game prize this account already got, so the other phone never gives it twice
  "game-week-prizes": (a, b) => {
    const weeks = [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])].sort();
    return weeks.length ? weeks.slice(-10) : null;
  },
};
