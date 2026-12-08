/* SPI問題集のオフライン用サービスワーカー
   - ページ本体はネットにつながるときは最新を取りに行き、つながらないときは保存版を使う
   - アイコンなどは保存版を優先、フォントは使いながら保存する */
const VERSION = "spi-v4";
const CORE = ["./", "index.html", "guide.html", "practice.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)); }

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // ページ本体：ネット優先（4秒で諦めて保存版）
  if (req.mode === "navigate" || (url.origin === location.origin && /\.html$/.test(url.pathname))) {
    e.respondWith(
      Promise.race([fetch(req), timeout(4000)])
        .then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; })
        .catch(() => caches.match(req, {ignoreSearch: true}).then(r => r || caches.match(url.pathname.endsWith("guide.html") ? "guide.html" : "index.html")))
    );
    return;
  }

  // フォント：保存版があれば使い、裏で更新
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.open(VERSION + "-fonts").then(c => c.match(req).then(hit => {
        const net = fetch(req).then(res => { c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      }))
    );
    return;
  }

  // それ以外の同じサイト内のファイル：保存版優先
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
  }
});
