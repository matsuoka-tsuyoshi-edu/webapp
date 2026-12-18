// sw.js - WebAnimationKit PWA Service Worker (厳格キャッシュ無効化・常時最新取得モード)
const APP_VERSION = '2.4.1-20261218';

self.addEventListener('install', (event) => {
  // 即座に新バージョンへ切り替え
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // 古いキャッシュを含め、すべてのCacheStorageを厳格に削除
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  // キャッシュを一切保存・返却せず、常にネットワークから最新を取得 (cache: 'no-store')
  event.respondWith(
    fetch(event.request, { cache: 'no-store' }).catch(() => fetch(event.request))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'PURGE_ALL_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});
