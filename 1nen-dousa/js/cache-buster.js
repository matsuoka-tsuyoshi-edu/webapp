(function (global) {
  'use strict';

  var APP_VERSION = '1.0.1-20261130-02';
  var STORAGE_VERSION_KEY = '1nen_dousa_app_version';

  function clearBrowserCaches() {
    var tasks = [];
    try {
      if ('caches' in global && global.caches && typeof global.caches.keys === 'function') {
        tasks.push(
          global.caches.keys().then(function (keys) {
            return Promise.all(
              keys.map(function (key) {
                return global.caches.delete(key);
              })
            );
          }).catch(function () {})
        );
      }
    } catch (e) {}

    try {
      if (global.navigator && global.navigator.serviceWorker && typeof global.navigator.serviceWorker.getRegistrations === 'function') {
        tasks.push(
          global.navigator.serviceWorker.getRegistrations().then(function (regs) {
            return Promise.all(
              regs.map(function (reg) {
                return reg.unregister();
              })
            );
          }).catch(function () {})
        );
      }
    } catch (e) {}

    return Promise.all(tasks);
  }

  function buildCacheBustedUrl(versionTag) {
    try {
      var url = new URL(global.location.href);
      url.searchParams.set('_v', versionTag || APP_VERSION);
      url.searchParams.set('_t', String(Date.now()));
      return url.toString();
    } catch (e) {
      var base = global.location.href.split('?')[0];
      return base + '?_v=' + encodeURIComponent(versionTag || APP_VERSION) + '&_t=' + Date.now();
    }
  }

  function forceHardRefresh(versionTag) {
    clearBrowserCaches().finally(function () {
      try {
        global.sessionStorage.setItem(STORAGE_VERSION_KEY, versionTag || APP_VERSION);
      } catch (e) {}
      global.location.replace(buildCacheBustedUrl(versionTag || APP_VERSION));
    });
  }

  // Defeat iPad Safari Back-Forward Cache (bfcache)
  global.addEventListener('pageshow', function (event) {
    if (event.persisted) {
      forceHardRefresh(APP_VERSION);
    }
  });

  // Always clean up any stray CacheStorage / Service Workers on boot
  clearBrowserCaches();

  // Track version in storage and check server version.json without caching
  try {
    var prevVersion = global.localStorage.getItem(STORAGE_VERSION_KEY);
    if (prevVersion && prevVersion !== APP_VERSION) {
      global.localStorage.setItem(STORAGE_VERSION_KEY, APP_VERSION);
    } else if (!prevVersion) {
      global.localStorage.setItem(STORAGE_VERSION_KEY, APP_VERSION);
    }
  } catch (e) {}

  function checkServerVersion() {
    if (!global.location || !/^https?:$/.test(global.location.protocol)) {
      return;
    }
    var checkUrl = 'version.json?_t=' + Date.now() + '&_r=' + Math.random().toString(36).slice(2);
    fetch(checkUrl, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      }
    })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json();
      })
      .then(function (data) {
        if (data && data.version && data.version !== APP_VERSION) {
          var currentParams = new URLSearchParams(global.location.search);
          if (currentParams.get('_v') !== data.version) {
            forceHardRefresh(data.version);
          }
        }
      })
      .catch(function () {
        // Ignore network errors (e.g., offline)
      });
  }

  checkServerVersion();

  global.AppCache = {
    version: APP_VERSION,
    clearBrowserCaches: clearBrowserCaches,
    forceHardRefresh: forceHardRefresh,
    checkServerVersion: checkServerVersion
  };
})(window);
