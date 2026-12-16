const CACHE_NAME = "vetra-app-v108-publish";
const APP_SHELL = [
  "/app.html", "/assets/sport.js?v=2", "/assets/sport.css?v=1", "/assets/qrcode.js",
  "/assets/electric.css?v=compact-1", "/assets/discovery.js?v=compact-1", "/assets/vito-chat.svg",
  "/assets/coach-day.css?v=1", "/assets/coach-day.js?v=cf1",
  "/assets/athlete-performance.css?v=performance-1", "/assets/athlete-performance.js?v=performance-2",
  "/assets/apple-watch.js?v=1", "/assets/devices.js?v=14",
  "/assets/devices.css?v=4",
  "/assets/consent.css?v=1", "/assets/consent.js?v=1", "/app.js?v=publish-108",

  "/assets/runner-loading.gif",
  "/assets/runner-loading-static.png",
  "/assets/running-planner-ui.js?v=running-flow-7",
  "/styles.css?v=dark-layout-v1",
  "/assets/vetra-assistant.js?v=coach-101-r1",
  "/assets/vito-coach-101.mjs", "/assets/vera-markdown.mjs", "/assets/vito-conversation.mjs?v=105", "/assets/vito-training-help.mjs",
  "/assets/vetra-assistant-widget.css?v=team-101",
  "/assets/login-central.css",
  "/assets/ritmo-cobalto-app.css?v=dark-contrast-v1",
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

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch {}
  const title = String(payload.title || "Atualização na Vetra").slice(0, 80);
  const body = String(payload.body || "Abra o app para consultar.").slice(0, 140);
  let url = "/app.html";
  try {
    const candidate = new URL(payload.url || "/app.html", self.location.origin);
    if (candidate.origin === self.location.origin) url = candidate.pathname + candidate.search + candidate.hash;
  } catch {}
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/assets/icon-192.png",
    badge: "/assets/icon-192.png",
    tag: "vetra-" + (payload.tag || title.toLowerCase().replace(/[^a-z0-9]+/g, "-")),
    data: { url },
    renotify: false,
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data?.url || "/app.html";
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      if ("navigate" in client) await client.navigate(target);
      return client.focus();
    }
    return self.clients.openWindow(target);
  })());
});
