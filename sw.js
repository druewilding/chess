// Chess variants — service worker
// Makes the app installable, keeps it working offline, and shows push notifications.

// --- Offline ---
//
// Network first: online, every page and file comes fresh from the network (so a
// new release shows straight away) and is saved for later. Offline, the saved
// copy is used. Firebase isn't touched, so playing a friend still needs the
// network, but the home page and bot games work offline.
//
// These files are saved when the service worker installs, so the app works
// offline even before every page has been visited. tests/sw.test.js checks that
// every file the site serves is listed.

const CACHE = "chess";

const PRECACHE = [
  "./",
  "index.html",
  "game.html",
  "past-games.html",
  "manifest.json",
  "css/style.css",
  "js/chess-engine.js",
  "js/chess-ui.js",
  "js/confirm.js",
  "js/firebase-config.js",
  "js/game-manager.js",
  "js/past-games.js",
  "js/replay.js",
  "js/theme.js",
  "js/variants.js",
  "assets/favicon.svg",
  "assets/icon-notification.svg",
  "assets/images/angry-chess.webp",
  "assets/images/chess-960.webp",
  "assets/images/damage-chess.webp",
  "assets/images/dark-chess.webp",
  "assets/images/gladiator-chess.webp",
  "assets/images/greedy-chess.webp",
  "assets/images/guilty-chess.webp",
  "assets/images/ice-skate-chess.webp",
  "assets/images/level-up-chess.webp",
  "assets/images/og-image.jpg",
  "assets/images/pawn-storm-chess.webp",
  "assets/images/risky-chess.webp",
  "assets/images/superchess.webp",
  "assets/images/icons/angry.webp",
  "assets/images/icons/damage.webp",
  "assets/images/icons/dark.webp",
  "assets/images/icons/gladiator.webp",
  "assets/images/icons/greedy.webp",
  "assets/images/icons/guilty.webp",
  "assets/images/icons/iceskate.webp",
  "assets/images/icons/levelup.webp",
  "assets/images/icons/pawnstorm.webp",
  "assets/images/icons/risky.webp",
  "assets/images/icons/superchess.webp",
  "assets/pieces/black/amazon.webp",
  "assets/pieces/black/bishop.webp",
  "assets/pieces/black/king.webp",
  "assets/pieces/black/knight.webp",
  "assets/pieces/black/pawn.webp",
  "assets/pieces/black/queen.webp",
  "assets/pieces/black/rook.webp",
  "assets/pieces/white/amazon.webp",
  "assets/pieces/white/bishop.webp",
  "assets/pieces/white/king.webp",
  "assets/pieces/white/knight.webp",
  "assets/pieces/white/pawn.webp",
  "assets/pieces/white/queen.webp",
  "assets/pieces/white/rook.webp",
  "https://cdn.jsdelivr.net/npm/klods-css@2/dist/klods.min.css",
];

// Other sites whose files are saved too: the klods stylesheet, and the Firebase
// SDK (a fixed version) for when a friend game was opened while online
const CACHED_HOSTS = ["cdn.jsdelivr.net", "www.gstatic.com"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // One by one, so a file that fails to load doesn't stop the service worker
  // installing (push notifications need it too)
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE.map(async (path) => {
          const response = await fetch(path);
          if (response.ok) await cache.put(path, await plain(response));
        })
      )
    )
  );
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const ours = request.url.startsWith(self.registration.scope);
  if (!ours && !CACHED_HOSTS.includes(url.host)) return; // Firebase and the rest: straight to the network
  event.respondWith(networkFirst(request));
});

/**
 * A response that came through a redirect can't be used to load a page, so
 * keep a plain copy (the local server redirects index.html to /index).
 */
async function plain(response) {
  if (!response.redirected) return response;
  const { status, statusText, headers } = response;
  return new Response(await response.blob(), { status, statusText, headers });
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    // (A stylesheet from another site comes back "opaque": fine to keep)
    if (response.ok || response.type === "opaque") cache.put(request, await plain(response.clone()));
    return response;
  } catch (error) {
    // Offline: the saved copy, ignoring ?variant=… and the like, or the saved
    // .html page for a link without it (/past-games), or the home page for a
    // page that was never saved
    const navigate = request.mode === "navigate";
    const saved =
      (await cache.match(request, { ignoreSearch: true })) ??
      (navigate ? await cache.match(`${new URL(request.url).pathname}.html`) : undefined) ??
      (navigate ? await cache.match("index.html") : undefined);
    if (saved) return saved;
    throw error;
  }
}

// --- Push: triggered by a Firebase Cloud Function ---
self.addEventListener("push", (event) => {
  const payload = event.data?.json() ?? {};
  const data = payload.data ?? payload;
  const title = data.title ?? "Chess";
  const options = {
    body: data.body ?? "It's your turn!",
    tag: data.tag ?? "your-turn",
    renotify: true,
    icon: data.icon ?? "assets/icon-notification.svg",
    vibrate: [200, 100, 200],
    data: { url: data.url || "/" },
  };

  // Only show the notification if the user isn't already looking at the game.
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      const gameIsVisible = windowClients.some((c) => c.visibilityState === "visible" && c.url === (data.url || "/"));
      if (gameIsVisible) return;
      return self.registration.showNotification(title, options);
    })
  );
});

// --- Notification click: focus or open the game tab ---
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url ?? "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url === targetUrl && "focus" in client) {
          return client.focus();
        }
      }
      return clients.openWindow(targetUrl);
    })
  );
});
