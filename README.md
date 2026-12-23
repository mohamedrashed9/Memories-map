# Memories Map

A private, invite-only memories app for a small group (a trip, friends, family): a map of places and plans, a timeline with a countdown, live chat with voice
notes, a shared photo album and a year-in-review. Arabic first (RTL), light and dark themes, works offline, and
ships to Android as a Capacitor app.

> This repository is a showcase only. The source code is private and is not published here.
> The screenshots run on made-up demo data. No real names or messages are shown; the album photos are free
> landscape photos from Unsplash.

![Memories Map: the map, chat and photo album screens](docs/cover.jpg)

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

- **Plain HTML, CSS and ES modules**: no framework and no bundler.
- **Firebase**: Authentication (invite-only accounts) and Firestore with live listeners and offline cache,
  protected by security rules.
- **PWA**: service worker, web manifest, update banner, offline fallback.
- **Push notifications**: Web Push (VAPID) in the browser and FCM inside the Android app, sent from a
  Cloudflare Pages Function.
- **Android**: Capacitor wrapper.
- **Tests**: unit tests for the pure logic and 200+ Playwright UI tests on a phone-sized Chromium.

## Highlights

- Live chat: replies, pins, reactions, voice messages, photo sending with client-side compression, seen ticks
  and online status.
- A pannable map of places and plans, one month at a time, with a months strip and a cloud transition between months.
- Shared trash for every kind of item, kept 30 days, restorable by any account.
- An admin account can lock or open each section for the other accounts.
- Hand-made motion everywhere: page transitions, segmented pills that slide like the tab bar, rubber-band
  scrolling, soft fades on scrolling edges.

## Copyright

Copyright (c) 2026 Mohamed Rashed. **All rights reserved.**

The screenshots, design and text in this repository may not be copied, reproduced, modified or published
without prior written permission. No license is granted. See [LICENSE](LICENSE).
