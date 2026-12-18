// js/main.js
// The only script the page loads: it pulls in every section that starts itself; the helpers they share are loaded through their imports.

import { isAndroidApp } from "./ui.js?v=c0efbc8f";
import "./scroll-fade.js?v=c0efbc8f";
import "./rubber.js?v=c0efbc8f";
import "./keyboard.js?v=c0efbc8f";
import "./app-update.js?v=c0efbc8f";
import "./dates.js?v=c0efbc8f";
import "./countdown.js?v=c0efbc8f";
import "./occasions.js?v=c0efbc8f";
import "./ambient.js?v=c0efbc8f";
import "./sound-toggle.js?v=c0efbc8f";
import "./segmented-slide.js?v=c0efbc8f";
import "./album-store.js?v=c0efbc8f";
import "./album.js?v=c0efbc8f";
import "./open-when.js?v=c0efbc8f";
import "./plan-map.js?v=c0efbc8f";
import "./sea-trash.js?v=c0efbc8f";
import "./menu.js?v=c0efbc8f";
import "./story.js?v=c0efbc8f";
import "./gift-switch.js?v=c0efbc8f";
import "./secret.js?v=c0efbc8f";
import "./heart-game.js?v=c0efbc8f";
import "./scratch.js?v=c0efbc8f";
import "./wallet.js?v=c0efbc8f";
import "./chat.js?v=c0efbc8f";
import "./ribbon.js?v=c0efbc8f";
import "./cloud-sync.js?v=c0efbc8f";
import "./menu-sync.js?v=c0efbc8f";
import "./games.js?v=c0efbc8f";
import "./recipes-view.js?v=c0efbc8f";
import "./year.js?v=c0efbc8f";
import "./jar.js?v=c0efbc8f";
import "./tabs.js?v=c0efbc8f";
import "./intro.js?v=c0efbc8f";

// Works without internet: the service worker keeps the app's files on the phone (see sw.js)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("sw.js");
      await navigator.serviceWorker.ready;
      // The files loaded before the worker was in charge: the page, the styles, the scripts, the fonts, the pictures
      const urls = [location.href.split("#")[0], ...performance.getEntriesByType("resource").map((entry) => entry.name)];
      (registration.active ?? navigator.serviceWorker.controller)?.postMessage({ type: "cache-urls", urls });
    } catch {
      // No service worker (an old browser, or a page opened from a file): the app still works online
    }
  });
}
import "./trash.js?v=c0efbc8f";

// Inside the Android app the page runs under the phone's status bar: base.css keeps it clear (html.is-app)
document.documentElement.classList.toggle("is-app", isAndroidApp());
