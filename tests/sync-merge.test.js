// tests/sync-merge.test.js — the join rules for synced state (run: node --test)
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const load = () => import(pathToFileURL(path.join(__dirname, "..", "js", "sync-merge.js")).href);

test("secret and prizes", async () => {
  const { SYNCED_STATE } = await load();
  assert.equal(SYNCED_STATE["secret-found"](true, null), true);
  assert.equal(SYNCED_STATE["secret-found"](null, null), null);
  assert.deepEqual(SYNCED_STATE["game-week-prizes"](["a"], ["b", "a"]), ["a", "b"]);
});

test("letters log and discovered wordings are merged without duplicates", async () => {
  const { SYNCED_STATE } = await load();
  const log = SYNCED_STATE["open-when-log"]([{ day: "2026-12-02", id: "x" }], [{ day: "2026-12-01", id: "y" }, { day: "2026-12-02", id: "x" }]);
  assert.deepEqual(log, [{ day: "2026-12-01", id: "y" }, { day: "2026-12-02", id: "x" }]);
  assert.deepEqual(SYNCED_STATE["open-when-discovered"]({ a: [2, 0] }, { a: [1, 0], b: [3] }), { a: [0, 1, 2], b: [3] });
});
