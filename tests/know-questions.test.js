// tests/know-questions.test.js
// Run with npm test. The "how well do you know me" game asks five questions a day: the same five for both of them,
// different from one day to the next, not coming back for weeks, each with three choices.

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { pathToFileURL } = require("node:url");

/** Imports a module from js/ by file name. */
const load = (file) => import(pathToFileURL(path.join(__dirname, "..", "js", file)).href);

/** The day key of the day `offset` days after 2026-12-15. */
const day = (offset) => {
  const date = new Date(2026, 11, 15 + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

test("a day has five questions, each with three different choices", async () => {
  const { questionsOf } = await load("know-questions.js");
  const questions = questionsOf(day(0));
  assert.equal(questions.length, 5);
  questions.forEach((question) => {
    assert.equal(typeof question.text, "string");
    assert.ok(question.text.length > 4);
    assert.equal(question.options.length, 3);
    assert.equal(new Set(question.options).size, 3);
  });
});

test("the same day gives the same questions (both phones agree), another day gives others", async () => {
  const { questionsOf } = await load("know-questions.js");
  assert.deepEqual(questionsOf(day(0)), questionsOf(day(0)));
  assert.notDeepEqual(questionsOf(day(0)).map((q) => q.text), questionsOf(day(1)).map((q) => q.text));
});

test("no question comes back within two weeks", async () => {
  const { questionsOf } = await load("know-questions.js");
  for (let start = 0; start < 60; start += 7) {
    const seen = new Set();
    for (let offset = start; offset < start + 14; offset += 1) {
      questionsOf(day(offset)).forEach((question) => {
        assert.ok(!seen.has(question.text), `"${question.text}" came back within two weeks (day ${offset})`);
        seen.add(question.text);
      });
    }
  }
});

test("no day repeats a question inside itself", async () => {
  const { questionsOf } = await load("know-questions.js");
  for (let offset = 0; offset < 200; offset += 1) {
    const texts = questionsOf(day(offset)).map((question) => question.text);
    assert.equal(new Set(texts).size, 5);
  }
});
