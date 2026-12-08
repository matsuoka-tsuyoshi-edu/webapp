/* FlashKuku PWA Service Worker (Network-first with resilient offline shell fallback) */
const SW_VERSION = '0.12.1';
const SHELL_CACHE = `flashkuku-shell-v${SW_VERSION}`;
const SHELL_ASSETS = [
  './',
  './index.html',
  `./style.css?v=${SW_VERSION}`,
  `./app.js?v=${SW_VERSION}`,
  './manifest.webmanifest?v=' + SW_VERSION,
  './kuku-pronunciation.json',
  `./kuku-pronunciation-data.js?v=${SW_VERSION}`,
  `./mnist-weights.js?v=${SW_VERSION}`,
  `./mnist.js?v=${SW_VERSION}`,
  `./handwriting.js?v=${SW_VERSION}`,
  `./icons/icon-192.png?v=${SW_VERSION}`,
  `./icons/icon-512.png?v=${SW_VERSION}`,
  `./icons/apple-touch-icon.png?v=${SW_VERSION}`,
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.all(
        SHELL_ASSETS.map((url) =>
          fetch(url, { cache: 'no-cache' })
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      );
    } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k.indexOf('transformers') === -1)
          .map((k) => caches.delete(k))
      );
    } catch (_) {}
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;

  let reqUrl;
  try {
    reqUrl = new URL(req.url);
  } catch (_) {
    return;
  }
  if (reqUrl.origin !== self.location.origin) return;

  // Always hit network without caching version.json itself
  if (reqUrl.pathname.endsWith('/version.json') || reqUrl.pathname === '/version.json') {
    event.respondWith(
      fetch(req).catch(() => new Response('{"version":"0.12.1"}', { headers: { 'Content-Type': 'application/json' } }))
    );
    return;
  }

  event.respondWith((async () => {
    try {
      const networkRes = await fetch(req);
      if (networkRes && networkRes.ok) {
        const cache = await caches.open(SHELL_CACHE);
        cache.put(req, networkRes.clone()).catch(() => {});
      }
      return networkRes;
    } catch (_) {
      const cached = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const fallback = (await caches.match('./index.html')) || (await caches.match('./'));
        if (fallback) return fallback;
      }
      return Response.error();
    }
  })());
});
