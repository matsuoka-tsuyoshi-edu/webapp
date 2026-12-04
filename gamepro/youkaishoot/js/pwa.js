/**
 * pwa.js
 * PWA管理・厳格なキャッシュ削除/無効化・全画面表示・ピンチ/スクロール抑止・縦向き警告・アドレスバー高さ追従
 */
window.YoukaiApp = window.YoukaiApp || {};

window.YoukaiApp.initPWA = function (options) {
  const { onInstallAvailable, onStatusChange, onViewportResize } = options || {};
  let deferredInstallPrompt = null;

  // 0. iPad Safari / Android ブラウザのアドレスバー・タブバー高さを考慮した実表示高さ(--app-h)同期
  function syncViewportHeight() {
    const h = (window.visualViewport && window.visualViewport.height)
      ? Math.round(window.visualViewport.height)
      : window.innerHeight;
    document.documentElement.style.setProperty('--app-h', h + 'px');
    if (onViewportResize) onViewportResize();
  }
  syncViewportHeight();
  window.addEventListener('resize', syncViewportHeight);
  window.addEventListener('orientationchange', () => setTimeout(syncViewportHeight, 120));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncViewportHeight);
    window.visualViewport.addEventListener('scroll', () => {
      // Safariでキーボード等によりスクロールがずれた場合に戻す
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
      syncViewportHeight();
    });
  }

  // 1. タブレット・スマホ誤操作防止（ピンチイン/アウト・ダブルタップズーム・ドラッグスクロール抑止）
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false });

  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 280) {
      const inBlockly = e.target && e.target.closest && e.target.closest('#blocklyDiv');
      const isInput = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
      const inPad = e.target && e.target.closest && e.target.closest('.game-pad');
      if (!inBlockly && !isInput && !inPad) {
        e.preventDefault();
      }
    }
    lastTouchEnd = now;
  }, { passive: false });

  // マルチタッチズームおよびページ全体のドラッグスクロールを抑止
  // ※ .game-pad 上のマルチタッチ（左手で移動ボタン押下＋右手で発射ボタンタップ）は許可しつつピンチは防ぐ
  document.addEventListener('touchmove', (e) => {
    const inPad = e.target && e.target.closest && e.target.closest('.game-pad');
    if (e.touches && e.touches.length > 1) {
      if (!inPad) {
        e.preventDefault();
        return;
      }
    }
    const scrollableModal = e.target && e.target.closest && e.target.closest('.modal-body');
    const inBlockly = e.target && e.target.closest && e.target.closest('#blocklyDiv');
    const inStepNav = e.target && e.target.closest && e.target.closest('.step-nav');
    const isInput = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT');
    if (!scrollableModal && !inBlockly && !inStepNav && !isInput) {
      e.preventDefault();
    }
  }, { passive: false });

  // Ctrl + ホイールでのPCブラウザ拡大縮小抑止
  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey) {
      e.preventDefault();
    }
  }, { passive: false });

  // コンテキストメニュー長押し防止（入力欄以外）
  document.addEventListener('contextmenu', (e) => {
    const inBlockly = e.target && e.target.closest && e.target.closest('#blocklyDiv');
    const isInput = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (!inBlockly && !isInput) {
      e.preventDefault();
    }
  });

  // 2. 横向き強制チェック（縦向き時は画面をグレーアウトして横向き使用を指示）
  const overlay = document.getElementById('orientation-overlay');
  function checkOrientation() {
    if (!overlay) return;
    const activeTag = document.activeElement && document.activeElement.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
      overlay.style.display = 'none';
      return;
    }
    const isPortrait = window.innerHeight > window.innerWidth;
    overlay.style.display = isPortrait ? 'flex' : 'none';
  }
  window.addEventListener('resize', checkOrientation);
  window.addEventListener('orientationchange', checkOrientation);
  checkOrientation();

  // 3. Service Worker 登録（常にupdateViaCache:'none'で更新確認）
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      if (reg && reg.update) {
        reg.update().catch(() => {});
      }
      if (onStatusChange) onStatusChange();
    }).catch(() => {});
  }

  // 4. PWA インストールイベント捕捉
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (onInstallAvailable) onInstallAvailable(true);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (onInstallAvailable) onInstallAvailable(false);
  });

  window.addEventListener('online', () => onStatusChange && onStatusChange());
  window.addEventListener('offline', () => onStatusChange && onStatusChange());

  async function triggerInstall() {
    if (!deferredInstallPrompt) return false;
    deferredInstallPrompt.prompt();
    const res = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (onInstallAvailable) onInstallAvailable(false);
    return res && res.outcome === 'accepted';
  }

  // 5. 全画面切り替え（iOS Safari / Android Chrome / PC対応）
  async function toggleFullscreen() {
    const docEl = document.documentElement;
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);

    try {
      if (!isFs) {
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(() => {});
          }
          setTimeout(syncViewportHeight, 120);
          return { supported: true, active: true };
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
          setTimeout(syncViewportHeight, 120);
          return { supported: true, active: true };
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
          setTimeout(syncViewportHeight, 120);
          return { supported: true, active: false };
        } else if (document.webkitExitFullscreen) {
          await document.webkitExitFullscreen();
          setTimeout(syncViewportHeight, 120);
          return { supported: true, active: false };
        }
      }
    } catch (e) {
      // iOS Safari等でFullScreen APIが未許可の場合
    }

    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    return { supported: false, standalone: isStandalone };
  }

  // 6. 厳格・強力なキャッシュ削除＆強制最新取得リロード
  async function clearCacheAndReload() {
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHE' });
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      // sessionStorage は作業中の一時キャッシュがあればクリア（localStorageの学習記録・自作画像は保持）
      try { sessionStorage.clear(); } catch (e) {}
    } catch (e) {
      // 失敗時も強制再読み込みを続行
    }
    const base = location.href.split('?')[0].split('#')[0];
    location.replace(base + '?nocache=' + Date.now());
  }

  return {
    toggleFullscreen,
    triggerInstall,
    canInstall: () => !!deferredInstallPrompt,
    clearCacheAndReload,
    syncViewportHeight
  };
};
