// scripts/make-push-keys.js
// Makes the pair of keys for push notifications, once. The public one goes into js/push-config.js (part of the site);
// the private one into push-private-key.txt (never committed), to be put in Cloudflare Pages as the secret
// VAPID_PRIVATE_KEY. Does nothing when the public key is already there.

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const CONFIG = path.join(ROOT, "js", "push-config.js");

if (fs.existsSync(CONFIG) && /VAPID_PUBLIC_KEY = "[\w-]+"/.test(fs.readFileSync(CONFIG, "utf8"))) process.exit(0);

const pair = crypto.createECDH("prime256v1");
pair.generateKeys();
const text = (buffer) => buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const privateKey = Buffer.alloc(32);
pair.getPrivateKey().copy(privateKey, 32 - pair.getPrivateKey().length);

fs.writeFileSync(path.join(ROOT, "push-private-key.txt"), `${text(privateKey)}\n`);
fs.writeFileSync(
  CONFIG,
  `// js/push-config.js\n// The public half of the push notification keys (not a secret). Made by scripts/make-push-keys.js.\n\nexport const VAPID_PUBLIC_KEY = "${text(pair.getPublicKey())}";\n`,
);
console.log("New push keys: put the content of push-private-key.txt in Cloudflare as VAPID_PRIVATE_KEY.");
