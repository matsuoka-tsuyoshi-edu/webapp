/**
 * まなび表計算 - 非キャッシュ・パススルー Service Worker
 * - Android / PC Chrome の PWA アプリインストール要件を満たすために最小限の fetch ハンドラを提供
 * - 教育現場でのキャッシュ残留を防ぐため、CacheStorage への保存は一切行わず常にネットワーク(no-store)から取得
 */
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // 常にキャッシュを使わず最新をネットワークから取得する
  event.respondWith(
    fetch(event.request, { cache: 'no-store' }).catch(() => fetch(event.request))
  );
});
