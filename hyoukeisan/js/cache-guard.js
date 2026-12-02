/**
 * 厳格なキャッシュ削除・無効化モジュール
 * - Service Worker の強制解除
 * - Cache Storage の全削除
 * - version.json とのバージョン照合（no-storeフェッチ）による自動更新
 * - 手動キャッシュクリア＆リロード機能
 */
(function (global) {
  'use strict';

  const APP_VERSION = '0.1.0';
  const APP_BUILD = '20261202-01';
  const RELOAD_GUARD_KEY = 'manabi_cache_reload_guard';

  global.__MANABI_VERSION__ = {
    version: APP_VERSION,
    build: APP_BUILD
  };

  /**
   * 登録済み Service Worker と Cache Storage をすべて削除する
   */
  async function purgeBrowserCaches() {
    const tasks = [];

    if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
      tasks.push(
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          return Promise.all(registrations.map((reg) => reg.unregister()));
        }).catch(() => {})
      );
    }

    if ('caches' in global && global.caches && global.caches.keys) {
      tasks.push(
        global.caches.keys().then((keys) => {
          return Promise.all(keys.map((key) => global.caches.delete(key)));
        }).catch(() => {})
      );
    }

    await Promise.all(tasks);
  }

  /**
   * サーバー側の最新 version.json をキャッシュバイパスで取得して確認する
   */
  async function checkServerVersion() {
    // file:// プロトコルで開いた場合はスキップ
    if (global.location.protocol === 'file:') {
      return { upToDate: true, skipped: true };
    }

    try {
      const url = `version.json?_nocache=${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      if (!res.ok) return { upToDate: true, error: res.status };
      const remote = await res.json();
      const mismatch =
        (remote.version && remote.version !== APP_VERSION) ||
        (remote.build && remote.build !== APP_BUILD);

      if (mismatch) {
        const guardVal = `${remote.version}:${remote.build}`;
        const prevGuard = sessionStorage.getItem(RELOAD_GUARD_KEY);
        if (prevGuard !== guardVal) {
          sessionStorage.setItem(RELOAD_GUARD_KEY, guardVal);
          await purgeBrowserCaches();
          hardReloadWithBust();
          return { upToDate: false, reloading: true };
        }
      }
      return { upToDate: !mismatch, remote };
    } catch (err) {
      return { upToDate: true, offline: true, error: String(err) };
    }
  }

  /**
   * キャッシュバスト用クエリを付与して強制再読み込みする
   */
  function hardReloadWithBust() {
    const url = new URL(global.location.href);
    url.searchParams.set('_v', `${APP_BUILD}_${Date.now()}`);
    global.location.replace(url.toString());
  }

  /**
   * ユーザー操作からの強制キャッシュ削除＋再読み込み
   * （作業中のシートデータは localStorage に保持したままコードキャッシュのみ破棄する）
   */
  async function forceClearCacheAndReload() {
    try {
      sessionStorage.removeItem(RELOAD_GUARD_KEY);
      await purgeBrowserCaches();
    } finally {
      hardReloadWithBust();
    }
  }

  // 起動時にキャッシュパージとバージョン確認を実行
  purgeBrowserCaches().then(() => {
    checkServerVersion();
  });

  // bfcache（Safari/Chromeの戻る・進むキャッシュ）からの復元時にもリロードまたは再チェック
  global.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      purgeBrowserCaches().then(() => hardReloadWithBust());
    }
  });

  global.CacheGuard = {
    version: APP_VERSION,
    build: APP_BUILD,
    purgeBrowserCaches,
    checkServerVersion,
    forceClearCacheAndReload
  };
})(window);
