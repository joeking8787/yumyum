// YumYum service worker: cache-first app shell. The build fills in the bundle names.
const CACHE_NAME = 'yumyum-v1-__BUILD__';
const SHELL = [
  './', './index.html', './manifest.webmanifest',
  './icons/apple-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  /*__ASSETS__*/
];

self.addEventListener('install', (e) => {
  // cache:'reload' skips the HTTP cache, so an update never precaches stale files.
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('yumyum-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE_NAME).then((c) =>
      c.match(req, { ignoreSearch: true, ignoreVary: true })
        .then((hit) => hit || (req.mode === 'navigate' ? c.match('./index.html') : undefined))
        .then((hit) => hit || fetch(req))),
  );
});
