/* Service worker — Trạm KV9 PWA
   Chiến lược: network-first cho điều hướng/tài nguyên (luôn lấy bản mới khi có mạng),
   tự động lưu cache để xem được khi offline. */
const CACHE = 'kv9-cache-v35';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-maskable.svg',
  './img/art1.jpg',
  './news.json',
  './prices.json',
  './khcn.json',
  './vanban.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Ảnh, trang của báo bên ngoài: để trình duyệt tự xử lý, không đưa vào bộ nhớ đệm (tránh phình dung lượng)
  if (url.origin !== self.location.origin) return;
  // Dữ liệu JSON được gọi kèm ?t=… — lưu theo đường dẫn gốc để dùng lại khi mất mạng
  const key = url.pathname.endsWith('.json') ? new Request(url.origin + url.pathname) : req;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(key, { ignoreSearch: true })
          .then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
      )
  );
});
