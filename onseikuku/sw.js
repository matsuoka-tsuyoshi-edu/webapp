/* OnseiKuku PWA Service Worker (Redirect-safe Network-first with offline shell fallback) */
const SW_VERSION = '0.18.0';
const SHELL_CACHE = `onseikuku-shell-v${SW_VERSION}`;
const SHELL_ASSETS = [
  './',
  './index.html',
  `./style.css?v=${SW_VERSION}`,
  `./app.js?v=${SW_VERSION}`,
  './manifest.json',
  './kuku-pronunciation.json',
  './data/learned-phrases.json',
  `./kuku-pronunciation-data.js?v=${SW_VERSION}`,
  `./mnist-weights.js?v=${SW_VERSION}`,
  `./mnist.js?v=${SW_VERSION}`,
  `./handwriting.js?v=${SW_VERSION}`,
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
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

async function cleanRedirectedResponse(res) {
  if (!res || !res.redirected) return res;
  const body = await res.arrayBuffer();
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
}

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

  // Never serve stale version.json
  if (reqUrl.pathname.endsWith('/version.json') || reqUrl.pathname === '/version.json') {
    event.respondWith(
      fetch(req).catch(() => new Response(`{"version":"${SW_VERSION}"}`, { headers: { 'Content-Type': 'application/json' } }))
    );
    return;
  }

  event.respondWith((async () => {
    try {
      const rawRes = await fetch(req);
      const networkRes = req.mode === 'navigate' ? await cleanRedirectedResponse(rawRes) : rawRes;
      if (networkRes && networkRes.ok && !networkRes.redirected) {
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
