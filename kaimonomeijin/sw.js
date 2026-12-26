/**
 * お買い物名人 Service Worker
 * 方針: PWAインストール要件を満たしつつ、キャッシュを厳格に無効化・削除する。
 */
const SW_VERSION = '2026.12.25-16';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 常にネットワークから最新を取得し、HTTPキャッシュもSWキャッシュも使わない
  event.respondWith(
    fetch(req, { cache: 'no-store' }).catch(() => {
      return new Response(
        '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>オフライン</title></head><body style="font-family:sans-serif;text-align:center;padding:2rem;background:#fff8e8;color:#333;"><h1>通信できませんでした</h1><p>このアプリはつねに最新データを使うため、インターネットにつないでもう一度開いてください。</p><button onclick="location.reload()" style="padding:12px 24px;font-size:16px;border-radius:12px;border:none;background:#ff7b3b;color:#fff;font-weight:bold;">再読み込み</button></body></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
      );
    })
  );
});
