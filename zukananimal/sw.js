/**
 * sw.js — 厳格なキャッシュ無効化つき PWA Service Worker
 *
 * 目的:
 *   1. Androidタブレット / Chrome での PWA インストール要件を満たす
 *   2. 授業・配布更新時に古いHTML/JS/CSSが残らないよう、常に network-only (no-store) で最新を取得する
 */

const SW_VERSION = '20261219.7';

self.addEventListener('install', (event) => {
  // 待機せず即座に新しいSWへ切り替え
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // 過去のすべてのCacheStorageを完全に削除
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'PURGE_ALL_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.map((key) => caches.delete(key)))
      ).then(() => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ done: true, version: SW_VERSION });
        }
      })
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // 常にサーバーから最新を取得（ブラウザHTTPキャッシュもバイパス）
  event.respondWith(
    fetch(new Request(req.url, {
      method: req.method,
      headers: req.headers,
      mode: req.mode === 'navigate' ? 'same-origin' : req.mode,
      credentials: req.credentials,
      cache: 'no-store',
    })).catch(() => {
      // オフライン時の最低限フォールバック
      return new Response(
        '<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#0d1226;color:#fff;font-family:sans-serif;text-align:center;padding:40px;"><h1>つうしん が できません</h1><p>インターネットに つないで もういちど ひらいてね。</p></body></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    })
  );
});
