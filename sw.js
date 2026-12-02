const CACHE_NAME = "vetra-app-v4";
const APP_SHELL = [
  "/app.html",
  "/app.js",
  "/styles.css",
  "/manifest.webmanifest",
  "/assets/vetra-logo.svg",
  "/assets/vetra-logo-branco.svg",
  "/assets/vetra-pwa-192.png",
  "/assets/vetra-pwa-512.png",
  "/assets/avatar-neutral.svg",
  "/assets/avatar-feminine.svg",
  "/assets/avatar-masculine.svg",
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("vetra-app-") && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  const shellAsset = APP_SHELL.includes(url.pathname);
  const appNavigation = request.mode === "navigate" && (url.pathname === "/app.html" || url.pathname === "/app");
  if (!shellAsset && !appNavigation) return;

  event.respondWith(fetch(request).then(async response => {
    if (response.ok && response.type === "basic") {
      const copy = response.clone();
      await caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    return cached || (appNavigation ? caches.match("/app.html") : Response.error());
  }));
});
