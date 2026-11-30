/**
 * cache-guard.js
 * iPad Safari 向けの厳格なキャッシュ無効化・削除、
 * 画面高さ(--app-height)追従、ピンチ/スクロール無効化、縦向きブロック制御を行う。
 */
(function () {
  "use strict";

  var RELOAD_GUARD_KEY = "robo_app_reloaded_build";

  /**
   * Service Worker と CacheStorage を可能な限り削除する
   */
  function purgeBrowserCaches() {
    var tasks = [];

    if ("serviceWorker" in navigator && navigator.serviceWorker.getRegistrations) {
      tasks.push(
        navigator.serviceWorker.getRegistrations().then(function (regs) {
          return Promise.all(
            regs.map(function (reg) {
              return reg.unregister();
            })
          );
        }).catch(function () {})
      );
    }

    if ("caches" in window && window.caches && window.caches.keys) {
      tasks.push(
        window.caches.keys().then(function (keys) {
          return Promise.all(
            keys.map(function (key) {
              return window.caches.delete(key);
            })
          );
        }).catch(function () {})
      );
    }

    return Promise.all(tasks);
  }

  /**
   * サーバー上の最新 version.json を no-store で確認し、
   * 古いビルドが開かれていた場合は強制リロードする
   */
  function checkLatestBuild() {
    var currentBuild = window.__APP_BUILD_ID__ || "";
    if (!currentBuild || currentBuild === "__BUILD_ID__") {
      return;
    }
    if (window.location.protocol === "file:") {
      return;
    }

    var url = "version.json?_ts=" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache",
        "Expires": "0"
      }
    })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.buildId) return;
        if (data.buildId !== currentBuild) {
          var alreadyReloadedFor = "";
          try {
            alreadyReloadedFor = sessionStorage.getItem(RELOAD_GUARD_KEY) || "";
          } catch (e) {}

          if (alreadyReloadedFor === data.buildId) {
            return;
          }

          try {
            sessionStorage.setItem(RELOAD_GUARD_KEY, data.buildId);
          } catch (e) {}

          purgeBrowserCaches().then(function () {
            var base = window.location.href.split("?")[0].split("#")[0];
            window.location.replace(base + "?_v=" + encodeURIComponent(data.buildId) + "&_t=" + Date.now());
          });
        }
      })
      .catch(function () {
        // オフラインやローカル環境では無視
      });
  }

  /**
   * iPad Safari のアドレスバー・タブバー高さを考慮して --app-height を更新し、
   * 縦向きの場合はグレーアウト画面を表示する
   */
  function updateViewportAndOrientation() {
    var vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    var vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    if (!vh || vh <= 0) vh = window.innerHeight;
    if (!vw || vw <= 0) vw = window.innerWidth;

    document.documentElement.style.setProperty("--app-height", Math.floor(vh) + "px");
    document.documentElement.style.setProperty("--app-width", Math.floor(vw) + "px");

    var isPortrait = vh > vw;
    var lockEl = document.getElementById("portrait-lock");
    if (lockEl) {
      if (isPortrait) {
        lockEl.classList.add("is-visible");
        lockEl.setAttribute("aria-hidden", "false");
      } else {
        lockEl.classList.remove("is-visible");
        lockEl.setAttribute("aria-hidden", "true");
      }
    }
    window.scrollTo(0, 0);
  }

  /**
   * iPad Safari のピンチイン・アウト、ダブルタップズーム、画面スクロールを抑制する
   */
  function lockTouchGestures() {
    // iOS Safari 固有のピンチジェスチャ抑制
    ["gesturestart", "gesturechange", "gestureend"].forEach(function (evtName) {
      document.addEventListener(
        evtName,
        function (e) {
          e.preventDefault();
        },
        { passive: false }
      );
    });

    // マルチタッチ(ピンチ)や画面全体のドラッグスクロールを防止
    // ただしモーダル内リスト(.problem-list / .hint-content)のみ縦スクロール許可
    document.addEventListener(
      "touchmove",
      function (e) {
        if (e.touches && e.touches.length > 1) {
          e.preventDefault();
          return;
        }
        var target = e.target;
        var scrollable = target && target.closest ? target.closest(".allow-scroll") : null;
        if (!scrollable) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    // ダブルタップによる拡大を抑制（ボタン・カード・枠の連続タップは阻害しない）
    var lastTouchEnd = 0;
    document.addEventListener(
      "touchend",
      function (e) {
        var now = Date.now();
        var target = e.target;
        var isControl = target && target.closest && target.closest("button, .flow-slot, .word-card");
        if (!isControl && now - lastTouchEnd <= 300) {
          e.preventDefault();
        }
        lastTouchEnd = now;
      },
      { passive: false }
    );

    // ホイールズーム(Ctrl+Wheel)防止
    document.addEventListener(
      "wheel",
      function (e) {
        if (e.ctrlKey) {
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }

  // 初期化
  purgeBrowserCaches();
  checkLatestBuild();
  lockTouchGestures();

  // バックグラウンド復帰時にも最新バージョンを確認
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      purgeBrowserCaches();
      checkLatestBuild();
      updateViewportAndOrientation();
    }
  });

  window.addEventListener("resize", updateViewportAndOrientation);
  window.addEventListener("orientationchange", function () {
    setTimeout(updateViewportAndOrientation, 80);
    setTimeout(updateViewportAndOrientation, 260);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", updateViewportAndOrientation);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", updateViewportAndOrientation);
  } else {
    updateViewportAndOrientation();
  }
})();
