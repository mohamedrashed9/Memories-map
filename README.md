# Memories Map

A private, invite-only web app: a map of places and plans, a timeline with a countdown, live chat with voice
notes, a shared photo album and a year-in-review. Arabic first (RTL), light and dark themes, works offline, and
ships to Android as a Capacitor app.

> The screenshots run on made-up demo data. No real names, photos or messages are in this repo.

## Screens

<table>
  <tr>
    <td align="center"><img src="docs/screens/home-light.png" width="240" alt="Memories map"><br><sub>Memories map</sub></td>
    <td align="center"><img src="docs/screens/story-light.png" width="240" alt="Timeline + countdown"><br><sub>Timeline + countdown</sub></td>
    <td align="center"><img src="docs/screens/year-light.png" width="240" alt="Year in numbers"><br><sub>Year in numbers</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/chat-light.png" width="240" alt="Live chat"><br><sub>Live chat</sub></td>
    <td align="center"><img src="docs/screens/photos-pile-light.png" width="240" alt="Photo pile"><br><sub>Photo pile</sub></td>
    <td align="center"><img src="docs/screens/photos-album-light.png" width="240" alt="Album"><br><sub>Album</sub></td>
  </tr>
</table>

<details>
<summary>Dark theme</summary>

<table>
  <tr>
    <td align="center"><img src="docs/screens/home-dark.png" width="240" alt="Memories map"><br><sub>Memories map</sub></td>
    <td align="center"><img src="docs/screens/story-dark.png" width="240" alt="Timeline + countdown"><br><sub>Timeline + countdown</sub></td>
    <td align="center"><img src="docs/screens/year-dark.png" width="240" alt="Year in numbers"><br><sub>Year in numbers</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/chat-dark.png" width="240" alt="Live chat"><br><sub>Live chat</sub></td>
    <td align="center"><img src="docs/screens/photos-pile-dark.png" width="240" alt="Photo pile"><br><sub>Photo pile</sub></td>
    <td align="center"><img src="docs/screens/photos-album-dark.png" width="240" alt="Album"><br><sub>Album</sub></td>
  </tr>
</table>

</details>

## Built with

- **Plain HTML, CSS and ES modules**: no framework and no bundler; a small script stamps cache-busting versions.
- **Firebase**: Authentication (invite-only accounts) and Firestore with live listeners and offline cache;
  access is enforced by `firestore.rules`.
- **PWA**: service worker (`sw.js`), web manifest, update banner, offline fallback.
- **Push notifications**: Web Push (VAPID) in the browser and FCM inside the Android app, sent from a
  Cloudflare Pages Function (`functions/api/notify.js`).
- **Android**: Capacitor wrapper (`android/`).
- **Tests**: `node --test` for the pure logic and 200+ Playwright UI tests on a phone-sized Chromium,
  against an in-memory stand-in for Firebase (`tests/ui/firebase-stub.js`).

## Highlights

- Live chat: replies, pins, reactions, voice messages, photo sending with client-side compression, seen ticks
  and online status.
- A pannable map of places and plans, one month at a time, with a months strip and a cloud transition between months.
- Shared trash for every kind of item, kept 30 days, restorable by any account.
- An admin account can lock or open each section for the other accounts.
- Hand-made motion everywhere: page transitions, segmented pills that slide like the tab bar, rubber-band
  scrolling, soft fades on scrolling edges.

## Run it locally

```bash
npm install
npx playwright install chromium   # once, for the UI tests
npm run serve                     # http://localhost:5510
npm test                          # logic tests
npm run test:ui                   # UI tests
```

To use a real backend, create a Firebase project, fill `js/firebase-config.js`, publish `firestore.rules`
and add the accounts in Firebase Authentication.
