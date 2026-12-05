// SpoilSpecter service worker: caches the app shell so it opens offline once installed.
// Receipt OCR (Tesseract.js from a CDN) still needs a connection the first time.
const CACHE = "spoilspecter-v6";
const SHELL = ["./", "index.html", "styles.css", "icons.js", "data.js", "scan.js", "app.js",
               "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png",
               "photos/iroquois-ridge-hs.jpg", "photos/map-oak-park.png", "photos/map-town-hall.png",
               "photos/map-fare-share.png", "photos/map-churchill.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Same-origin files: network first so edits show up immediately, cache as fallback when offline.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});
