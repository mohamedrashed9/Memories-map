// playwright.config.js
// The UI tests (tests/ui/*.spec.js): a real Chromium opens the app on a phone-sized screen and uses it the way she
// does, against a stand-in for Firebase (tests/ui/firebase-stub.js). Run with:  npm run test:ui
// The first time only:  npm install  then  npx playwright install chromium

const { defineConfig, devices } = require("@playwright/test");

const PORT = 5599;

module.exports = defineConfig({
  testDir: "tests/ui",
  testMatch: "*.spec.js",
  // Every test gets a fresh browser profile, so tests never share saved data
  fullyParallel: true,
  timeout: 30_000,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Pixel 7"],
    // The phone profile above uses Chromium; the service worker is off so every test loads the files fresh
    serviceWorkers: "block",
    locale: "ar-EG",
    timezoneId: "Africa/Cairo",
    // A picture of the screen is kept only when a test fails, to show what went wrong
    screenshot: "only-on-failure",
    // Where a Chromium is already installed and cannot be downloaded, its path can be given here
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: `node scripts/serve.js ${PORT}`,
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: true,
  },
});
