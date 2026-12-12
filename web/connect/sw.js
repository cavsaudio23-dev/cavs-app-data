/* Cho phép mở CAVS Connect khi mất mạng: luôn lấy bản mới từ mạng, mất mạng thì dùng bản đã lưu. */
const CACHE = 'connect-v9';
/* Thông báo đẩy (Firebase): khi có khóa Web Push, Firebase tự hiện thông báo lúc trang đang đóng */
try {
  importScripts('push-config.js');
  const F = self.CAVS_FIREBASE;
  if (F && F.vapidKey) {
    importScripts(F.sdk + 'firebase-app-compat.js', F.sdk + 'firebase-messaging-compat.js');
    firebase.initializeApp(F.config); firebase.messaging();
  }
} catch (_) {}
const SHELL = ["./", "index.html", "app.js", "server.js", "news.js", "push-config.js", "dealer.js", "cauhinh.js", "dot1.js", "../search.js", "tim.js", "../swguide.js", "../assets/connect-192.png", "../assets/cavs-logo-white.png", "../assets/cavs-logo-black.png"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('connect-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith('http')) return;
  if (r.url.includes('/functions/v1/') || r.url.endsWith('/server.json')) return;   // máy chủ CAVS: không lưu bản sao (dữ liệu riêng đại lý)
  e.respondWith(fetch(r).then(res => { if (res.ok && (res.type === 'basic' || res.type === 'cors')) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
