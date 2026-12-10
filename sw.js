const CACHE_NAME = "vetra-app-v48";
const APP_SHELL = [
  "/app.html",
  "/assets/devices.js?v=3",
  "/assets/devices.css?v=1",
  "/app.js?v=devices-1",
  "/assets/running-planner-ui.js?v=running-flow-7",
  "/styles.css?v=vetra-assistant-1",
  "/assets/vetra-assistant.js?v=6",
  "/assets/vetra-assistant-widget.css?v=4",
  "/assets/login-central.css",
  "/assets/ritmo-cobalto-app.css?v=11",
  "/marketing/assets/fonts.css?v=ritmo-cobalto-1",
  "/marketing/assets/fonte-1.woff2",
  "/marketing/assets/fonte-2.woff2",
  "/marketing/assets/fonte-3.woff2",
  "/marketing/assets/fonte-4.woff2",
  "/marketing/assets/fonte-5.woff2",
  "/marketing/assets/fonte-6.woff2",
  "/assets/workout-files.js?v=workout-files-1",
  "/assets/evolution-report.js?v=zero-display-1",
  "/manifest.webmanifest",
  "/assets/vetra-logo.svg",
  "/assets/vetra-logo-branco.svg",
  "/assets/vetra-pwa.svg",
  "/assets/icon-180.png",
  "/assets/icon-192.png",
  "/assets/icon-512.png",
  "/assets/icon-192-maskable.png",
  "/assets/icon-512-maskable.png",
  "/assets/avatar-neutral.svg",
  "/assets/avatar-feminine.svg",
  "/assets/avatar-masculine.svg",
];
const SHELL_PATHS = new Set(APP_SHELL.map(asset => asset.split("?")[0]));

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

  const shellAsset = SHELL_PATHS.has(url.pathname);
  const appNavigation = request.mode === "navigate" && (url.pathname === "/app.html" || url.pathname === "/app");
  if (!shellAsset && !appNavigation) return;

  event.respondWith(fetch(request).then(async response => {
    if (response.ok && response.type === "basic") {
      const copy = response.clone();
      await caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    return cached || (appNavigation && await cache.match("/app.html")) || Response.error();
  }));
});
