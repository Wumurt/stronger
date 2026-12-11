// Increment with every release that changes the offline shell.
const VERSION = "1.0.0";
const scope = new URL(self.registration.scope);
const prefix = "silnee:" + scope.pathname + ":";
const cacheName = prefix + VERSION;
const assets = [
  "index.html",
  "manifest.webmanifest",
  "assets/css/styles.css",
  "assets/js/app.js",
  "assets/js/charts.js",
  "assets/js/crypto.js",
  "assets/js/model.js",
  "assets/js/nutrition.js",
  "assets/js/pwa.js",
  "assets/js/storage.js",
  "assets/js/timer.js",
  "assets/js/training.js",
  "assets/js/ui.js",
  "assets/js/workouts.js",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable.png",
  "assets/icons/apple-touch-icon.png",
].map((path) => new URL(path, scope).href);
const [index] = assets;
const shell = new Set(assets);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          assets.map((url) => new Request(url, { cache: "reload" })),
        ),
      ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((name) => name.startsWith(prefix) && name !== cacheName)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "APPLY_UPDATE") event.waitUntil(self.skipWaiting());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname))
    return;
  url.search = "";
  const isAppPage =
    request.mode === "navigate" &&
    (url.pathname === scope.pathname || url.href === index);
  const target = isAppPage ? index : url.href;
  if (!shell.has(target)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(target)) ?? fetch(request);
    })(),
  );
});
