/**
 * cache-guard.js — 厳格・強力なキャッシュ削除＆バージョン自動更新ガード
 *
 * - 起動時およびタブ復帰時に version.json を no-store で取得
 * - 新しいバージョンがあれば CacheStorage 全削除 ＋ ServiceWorker 更新 ＋ 強制リロード
 * - セーブデータ（zukan_save_v1）は保持したままアプリコードのみ最新化
 */

export const CURRENT_APP_VERSION = '20261219.1';
const VER_STORAGE_KEY = 'zukan_loaded_version';

export async function purgeBrowserCaches() {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (_) {}

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        if (reg.active) {
          reg.active.postMessage({ type: 'PURGE_ALL_CACHES' });
        }
        await reg.update().catch(() => {});
      }
    }
  } catch (_) {}
}

export async function forceClearCacheAndReload() {
  await purgeBrowserCaches();
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    }
  } catch (_) {}
  try {
    sessionStorage.clear();
  } catch (_) {}
  // URLにタイムスタンプを付与してブラウザキャッシュを完全回避
  const url = new URL(window.location.href);
  url.searchParams.set('v', CURRENT_APP_VERSION);
  url.searchParams.set('nc', String(Date.now()));
  window.location.replace(url.toString());
}

export async function checkForUpdatesAndGuard() {
  // file:// での閲覧時はスキップ
  if (location.protocol === 'file:') return;

  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
      },
    });
    if (!res.ok) return;
    const data = await res.json();
    const serverVer = String(data.version || '');
    if (!serverVer) return;

    const prevVer = localStorage.getItem(VER_STORAGE_KEY);
    if (prevVer && prevVer !== serverVer) {
      localStorage.setItem(VER_STORAGE_KEY, serverVer);
      await purgeBrowserCaches();
      const url = new URL(window.location.href);
      if (url.searchParams.get('nc_ver') !== serverVer) {
        url.searchParams.set('nc_ver', serverVer);
        url.searchParams.set('nc', String(Date.now()));
        window.location.replace(url.toString());
        return;
      }
    }
    localStorage.setItem(VER_STORAGE_KEY, serverVer);
  } catch (_) {
    // オフラインやローカルサーバー未応答時は静かに続行
  }
}

export function registerPWAAndCacheGuard() {
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register(`./sw.js?v=${CURRENT_APP_VERSION}`, { updateViaCache: 'none' })
          .then((reg) => {
            reg.update().catch(() => {});
          })
          .catch(() => {});
      });
    }
    checkForUpdatesAndGuard();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdatesAndGuard();
      }
    });
    window.addEventListener('pageshow', (e) => {
      // bfcache復帰時は強制リロードして古い状態を防ぐ
      if (e.persisted) {
        window.location.reload();
      }
    });
  }
}
