// sw.js
// Lets the app open and work without internet. Every file of the app (pages, styles, scripts, fonts, pictures) is
// kept in the phone's cache the first time it loads:
// - the page itself (index.html) is fetched fresh when there is a connection, and taken from the cache when there is
//   not, or when the connection is so weak that no answer comes within a few seconds, so an update shows on the next
//   open and a bad signal never leaves the app on a blank screen;
// - everything else is served from the cache at once and refreshed in the background (the scripts and styles carry
//   ?v=<version>, so a new version is a new file anyway).
// Firebase's own requests are not touched: the Firebase SDK keeps its data on the phone and syncs it itself.

const CACHE = "our-story-v4";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

/** Keeps a good same-origin response in the cache. */
async function keep(request, response) {
  if (!response || !response.ok || response.type === "opaque") return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
}

// How long the page waits for the network before it opens from the cache instead
const NETWORK_WAIT_MS = 3500;

/** The saved copy of the page, if there is one. */
const cachedPage = async (request) => (await caches.match(request, { ignoreSearch: true })) || (await caches.match("./"));

async function networkFirst(request, event) {
  const network = fetch(request).then((response) => {
    keep(request, response.clone());
    return response;
  });
  // The fresh page is still kept when it arrives late, so the next open has it
  event.waitUntil(network.catch(() => {}));
  const tooSlow = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS)).then(async () => (await cachedPage(request)) || network);
  try {
    return await Promise.race([network, tooSlow]);
  } catch {
    return (await cachedPage(request)) || Response.error();
  }
}

async function cacheFirst(request, event) {
  const cached = await caches.match(request);
  const refresh = fetch(request)
    .then((response) => {
      keep(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  return (await refresh) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // The server's answers (Pages Functions) change every time: always the network, never kept
  if (url.pathname.startsWith("/api/")) return;
  // The app asking the server whether there is a newer version (app-update.js): always the network, never kept
  if (url.searchParams.has("update-check")) return;
  // Videos and audio are asked for in ranges; the browser handles those itself
  if (request.headers.has("range")) return;
  event.respondWith(request.mode === "navigate" ? networkFirst(request, event) : cacheFirst(request, event));
});

// The page sends the files it loaded before this worker was in charge, so the very first visit is kept too
self.addEventListener("message", (event) => {
  // The running app shows its messages through here too, so they join the same notification (chat-notify.js)
  if (event.data?.type === "chat-notification") return event.waitUntil(showChat(event.data));
  if (event.data?.type !== "cache-urls") return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        event.data.urls.map(async (address) => {
          try {
            const url = new URL(address, self.location.href);
            if (url.origin !== self.location.origin || (await cache.match(url.href))) return;
            const response = await fetch(url.href);
            if (response.ok) await cache.put(url.href, response);
          } catch {
            // Not reachable right now: it is cached the next time it loads
          }
        }),
      );
    })(),
  );
});

// Messages not looked at yet share one notification, listed under each other (newest last), like WhatsApp
const CHAT_TAG = "chat";
const CHAT_LINES = 7;
let chatQueue = Promise.resolve();

/** Adds a message to the chat notification ({ id, title, body, icon }). The same message again adds and rings nothing. */
function showChat(message) {
  const show = async () => {
    const [shown] = await self.registration.getNotifications({ tag: CHAT_TAG });
    const messages = shown?.data?.messages ?? [];
    const isNew = !messages.some(({ id }) => id === message.id);
    if (isNew) messages.push({ id: message.id, body: message.body });
    const latest = messages.slice(-CHAT_LINES);
    await self.registration.showNotification(message.title ?? "Memories Map", {
      body: latest.map(({ body }) => body).join("\n"),
      icon: message.icon ?? "images/site/icon-rounded.png",
      badge: "images/site/badge-heart.png",
      tag: CHAT_TAG,
      renotify: isNew,
      vibrate: [200, 100, 200],
      actions: [{ action: "reply", title: "Reply" }],
      data: { url: "./#chat", messages: latest },
    });
  };
  // One at a time: the push and the running app can both bring a message at once
  chatQueue = chatQueue.then(show, show);
  return chatQueue;
}

/** Whether an app window is in front of them with the chat page open (chat-notify.js answers). */
async function isChatOpen() {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const answers = windows
    .filter((client) => client.visibilityState === "visible")
    .map(
      (client) =>
        new Promise((resolve) => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = (event) => resolve(event.data === true);
          // No answer (the app is still loading): better a notification too many than a missed message
          setTimeout(() => resolve(false), 1000);
          client.postMessage({ type: "is-chat-open" }, [port2]);
        }),
    );
  return (await Promise.all(answers)).includes(true);
}

// A chat message pushed by /api/notify. With the chat itself in front it shows nothing: the message is being read
self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    (async () => {
      if (await isChatOpen()) return;
      await showChat(data);
    })(),
  );
});

// Tapping a chat notification brings the app to the front on the chat page (or opens it there)
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "./", self.location.href).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows[0];
      if (open) {
        await open.focus();
        // The running app turns to the chat page itself (see chat.js), without reloading
        open.postMessage({ type: "open-chat" });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
