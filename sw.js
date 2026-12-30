const CACHE = "vocab-pwa-v36";
const ASSETS = ["./", "./index.html", "./data.json", "./manifest.webmanifest",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  // ランキングAPI等の関数呼び出しとPOSTはキャッシュしない (古い順位や登録失敗を防ぐ)
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/.netlify/") || url.hostname.endsWith(".netlify.app")) return;
  e.respondWith(fetch(e.request).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request, {ignoreSearch: true})));
});
