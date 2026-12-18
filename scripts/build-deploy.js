// scripts/build-deploy.js
//
// Gathers only the files the site needs into a fresh deploy/ folder, ready to drag into Cloudflare Pages (which takes
// at most 1000 files by drag and drop). Everything for development stays out: .git, node_modules, tests, scripts,
// package files and the Playwright setup. Run it with:
//   npm run deploy
// (that stamps the versions first, then builds deploy/), or on its own:
//   node scripts/build-deploy.js

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "deploy");
// What the site is made of: the page, its service worker and manifest, and the folders they load from
const SITE = ["index.html", "sw.js", "manifest.webmanifest", "_headers", "robots.txt", "css", "js", "fonts", "images", "vendor"];
// Left out even inside those folders: notes and helpers that are not part of the site
const SKIP = new Set(["package.json", ".DS_Store", "Thumbs.db", "desktop.ini"]);
const CLOUDFLARE_FILE_LIMIT = 1000;

let files = 0;
let bytes = 0;

/** Copies a file or a whole folder into deploy/, keeping its place, and counts what was copied. */
function copy(relative) {
  const from = path.join(ROOT, relative);
  const to = path.join(OUT, relative);
  const stat = fs.statSync(from);
  if (stat.isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    fs.readdirSync(from).forEach((name) => {
      if (!SKIP.has(name)) copy(path.join(relative, name));
    });
    return;
  }
  fs.copyFileSync(from, to);
  files += 1;
  bytes += stat.size;
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
SITE.forEach((item) => {
  if (fs.existsSync(path.join(ROOT, item))) copy(item);
  else console.warn(`Missing, skipped: ${item}`);
});

console.log(`deploy/ is ready: ${files} files, ${(bytes / 1e6).toFixed(1)} MB.`);
if (files > CLOUDFLARE_FILE_LIMIT) {
  console.warn(`That is more than the ${CLOUDFLARE_FILE_LIMIT} files Cloudflare takes by drag and drop.`);
} else {
  console.log("Drag the deploy folder into Cloudflare Pages.");
}
