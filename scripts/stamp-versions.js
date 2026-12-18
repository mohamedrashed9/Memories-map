// scripts/stamp-versions.js
//
// Browsers cache css/ and js/ files, so every link to them carries ?v=<version>. Run it after editing any
// css/ or js/ file:
//   node scripts/stamp-versions.js
//
// - Each css/ file and js/theme.js (a plain script that runs in the head) get a short hash of their own content.
// - The other scripts are ES modules that import one another, and an import cannot know when the file it names
//   changed. So all of them share one version, a hash of all their code, written into index.html and into every
//   import line. Any change to a module therefore makes the browser fetch every module again.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const INDEX_FILE = path.join(ROOT, "index.html");
const JS_DIR = path.join(ROOT, "js");
const CLASSIC_SCRIPTS = new Set(["theme.js"]);
const VERSIONED_LINK = /((?:css|js)\/[\w.-]+\.(?:css|js))\?v=[\w-]+/g;
const MODULE_ENTRY = "js/main.js";
// `from "./ui.js"` and `import "./ui.js"`, with or without a version already on them
const IMPORT_SPECIFIER = /((?:from|import)\s+"\.\/[\w.-]+\.js)(?:\?v=[\w-]+)?"/g;

/** A short hash of some text, so a version changes exactly when the content does. */
const shortHash = (content) => crypto.createHash("md5").update(content).digest("hex").slice(0, 8);

/** The module files of js/, in a fixed order. */
const moduleFiles = fs
  .readdirSync(JS_DIR)
  .filter((name) => name.endsWith(".js") && !CLASSIC_SCRIPTS.has(name))
  .sort();

/** A module's code with the versions taken off its imports, so the hash never depends on the last stamp. */
const unversioned = (name) => fs.readFileSync(path.join(JS_DIR, name), "utf8").replace(IMPORT_SPECIFIER, '$1"');

const moduleVersion = shortHash(moduleFiles.map((name) => name + unversioned(name)).join("\n"));

moduleFiles.forEach((name) => {
  const file = path.join(JS_DIR, name);
  const stamped = unversioned(name).replace(IMPORT_SPECIFIER, `$1?v=${moduleVersion}"`);
  if (stamped !== fs.readFileSync(file, "utf8")) fs.writeFileSync(file, stamped);
});

const fileHash = (relativePath) => shortHash(fs.readFileSync(path.join(ROOT, relativePath)));

let count = 0;
const html = fs.readFileSync(INDEX_FILE, "utf8").replace(VERSIONED_LINK, (_, file) => {
  count++;
  return `${file}?v=${file === MODULE_ENTRY ? moduleVersion : fileHash(file)}`;
});

fs.writeFileSync(INDEX_FILE, html);
console.log(`index.html: ${count} links stamped; ${moduleFiles.length} modules at version ${moduleVersion}`);
