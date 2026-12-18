// The owner's rule: what a button says is the user talking to the app, and the app is masculine — so a button's words
// are the same for both accounts, never a feminine command.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "js");

test("no button's words differ by who is signed in", () => {
  const BUTTON = /(createButton|createIconButton|actionButton|roundAction|span"\)\.textContent)/;
  const found = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".js"))
    .flatMap((file) =>
      fs
        .readFileSync(path.join(dir, file), "utf8")
        .split("\n")
        .map((line, index) => ({ line, at: `${file}:${index + 1}` }))
        .filter(({ line }) => BUTTON.test(line) && /\bsay\(/.test(line))
        .map(({ at }) => at),
    );
  assert.deepStrictEqual(found, []);
});
