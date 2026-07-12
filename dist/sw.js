/* معضال — service worker: offline-first app shell */
const CACHE = "medaal-v1";
const BUILD_ASSETS = ["/assets/index-DFxBPDY-.js","/assets/index-DvIvkR8d.css","/fonts/TheYearofHandicrafts-Black.otf","/fonts/TheYearofHandicrafts-Medium.otf","/fonts/TheYearofHandicrafts-Regular.otf","/fonts/TheYearofHandicrafts-SemiBold.otf"]; // injected at build time (hashed js/css + fonts)
const PRECACHE = ["/", "/index.html", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", ...BUILD_ASSETS];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;

  // hashed build assets + fonts + icons: cache-first (immutable)
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(e.request).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
            return res;
          })
      )
    );
    return;
  }

  // navigations + the rest: network-first with cache fallback (offline support)
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() =>
        caches.match(e.request).then((hit) => hit || (e.request.mode === "navigate" ? caches.match("/index.html") : undefined))
      )
  );
});
