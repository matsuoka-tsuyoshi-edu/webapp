/**
 * だんける (Dunkel) - 厳格キャッシュ無効化 Service Worker
 *
 * - PWAインストール要件（Android等）を満たすためfetchイベントを処理しつつ、
 *   古いキャッシュを残さないよう install / activate 時に全キャッシュを削除し、
 *   すべてのリクエストを cache: 'no-store' でネットワークから最新取得します。
 */

async function purgeAllCaches() {
  const keys = await caches.keys();
  await Promise.all(keys.map((key) => caches.delete(key)));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(purgeAllCaches());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await purgeAllCaches();
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'PURGE_CACHES') {
    event.waitUntil(purgeAllCaches());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req.url, {
      cache: 'no-store',
      credentials: 'same-origin',
    })
  );
});
