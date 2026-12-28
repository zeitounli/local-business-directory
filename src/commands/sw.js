// Service Worker — PWA offline support
const CACHE_NAME = "lbd-v1";
const STATIC_ASSETS = [
  "/local-business-directory/",
  "/local-business-directory/index.html",
  "/local-business-directory/business.html",
  "/local-business-directory/css/style.css",
  "/local-business-directory/js/i18n.js",
  "/local-business-directory/js/seo.js",
  "/local-business-directory/js/smart-search.js",
  "/local-business-directory/favicon.svg",
  "/local-business-directory/manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  // Skip API requests (they go to the Cloudflare Worker)
  if (req.url.includes("/api/")) return;
  if (req.url.includes("local-business-api.zeitounli.workers.dev")) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return response;
      }).catch(() => caches.match("/local-business-directory/index.html"));
    })
  );
});
