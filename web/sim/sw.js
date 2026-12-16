/* Cho phép mở CAVS Mô phỏng 3D khi mất mạng: luôn lấy bản mới từ mạng, mất mạng thì dùng bản đã lưu. */
const CACHE = 'sim-v4';
const SHELL = ["./","index.html","app.js","decor.js","desk.js","engine.js","fonts.js","lab.js","lib/be-vietnam-pro-latin-400-normal.woff2","lib/be-vietnam-pro-latin-500-normal.woff2","lib/be-vietnam-pro-latin-600-normal.woff2","lib/be-vietnam-pro-latin-700-normal.woff2","lib/be-vietnam-pro-vietnamese-400-normal.woff2","lib/be-vietnam-pro-vietnamese-500-normal.woff2","lib/be-vietnam-pro-vietnamese-600-normal.woff2","lib/be-vietnam-pro-vietnamese-700-normal.woff2","lib/font.css","lib/jspdf.umd.min.js","lib/three.min.js","manifest.webmanifest","measure.js","media.js","report.js","rooms.js","scene.js","util.js"];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sim-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith('http')) return;
  e.respondWith(fetch(r).then(res => { if (res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
