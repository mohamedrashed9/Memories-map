// tests/dates.test.js
// Run with npm test. Checks the midnight day boundary that every daily pick (letter, gift, scratch card) depends on.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { pathToFileURL } = require("node:url");

/** Imports a module from js/ by file name. */
const load = (file) => import(pathToFileURL(path.join(__dirname, "..", "js", file)).href);

const at = (text) => new Date(text);

test("a day runs from midnight to midnight, like the clock", async () => {
  const { dayKey } = await load("date-utils.js");
  assert.equal(dayKey(at("2026-12-09T00:00:00")), "2026-12-09");
  assert.equal(dayKey(at("2026-12-09T05:59:00")), "2026-12-09");
  assert.equal(dayKey(at("2026-12-09T23:59:00")), "2026-12-09");
  assert.equal(dayKey(at("2026-12-10T00:00:00")), "2026-12-10");
});

test("the last minute of a year and the first of the next get different keys", async () => {
  const { dayKey } = await load("date-utils.js");
  assert.equal(dayKey(at("2026-12-31T23:59:00")), "2026-12-31");
  assert.equal(dayKey(at("2027-01-01T00:00:00")), "2027-01-01");
});
