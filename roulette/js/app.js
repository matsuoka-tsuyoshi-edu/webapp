/**
 * KirariPick Main Controller (Vanilla JS)
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});
  const store = KP.store;
  const registry = KP.registry;
  const sound = KP.sound;

  const ICONS = {
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9.5 9.5 0 0 1 0 14"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
    fsEnter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    fsExit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
  };

  /* DOM refs */
  const el = {
    modeNavTop: document.getElementById('kp-mode-nav-top'),
    modeNavSub: document.getElementById('kp-mode-nav-sub'),
    stage: document.getElementById('kp-stage-container'),
    btnSound: document.getElementById('kp-btn-sound'),
    btnQr: document.getElementById('kp-btn-qr'),
    btnFullscreen: document.getElementById('kp-btn-fullscreen'),
    btnSettings: document.getElementById('kp-btn-settings'),
    btnHistoryQuick: document.getElementById('kp-btn-history-quick'),
    btnAction: document.getElementById('kp-btn-action'),
    actionLabel: document.getElementById('kp-action-label'),
    btnInfo: document.getElementById('kp-btn-info'),
    topBadge: document.getElementById('kp-top-badge'),
    rulePill: document.getElementById('kp-rule-pill'),
    remainingPill: document.getElementById('kp-remaining-pill'),
    historyCount: document.getElementById('kp-history-count'),
    tabHistCount: document.getElementById('kp-tab-hist-count'),

    drawer: document.getElementById('kp-drawer'),
    drawerBackdrop: document.getElementById('kp-drawer-backdrop'),
    drawerClose: document.getElementById('kp-drawer-close'),
    drawerTabs: Array.from(document.querySelectorAll('.drawer-tab')),

    ruleNoDup: document.getElementById('kp-rule-nodup'),
    ruleDup: document.getElementById('kp-rule-dup'),
    inModeRange: document.getElementById('kp-inmode-range'),
    inModeText: document.getElementById('kp-inmode-text'),
    rangeForm: document.getElementById('kp-range-form'),
    textForm: document.getElementById('kp-text-form'),
    rangeStart: document.getElementById('kp-range-start'),
    rangeEnd: document.getElementById('kp-range-end'),
    rangePrefix: document.getElementById('kp-range-prefix'),
    rangeSuffix: document.getElementById('kp-range-suffix'),
    textInput: document.getElementById('kp-text-input'),
    applyList: document.getElementById('kp-apply-list'),
    shuffleList: document.getElementById('kp-shuffle-list'),

    historyList: document.getElementById('kp-history-list'),
    btnUndo: document.getElementById('kp-btn-undo'),
    btnResetHist: document.getElementById('kp-btn-reset-hist'),

    menuQr: document.getElementById('kp-menu-qr'),
    menuFullscreen: document.getElementById('kp-menu-fullscreen'),
    menuInstall: document.getElementById('kp-menu-install'),
    installHint: document.getElementById('kp-install-hint'),
    menuCacheClear: document.getElementById('kp-menu-cache-clear'),
    menuFactoryReset: document.getElementById('kp-menu-factory-reset'),

    resultModal: document.getElementById('kp-result-modal'),
    resultRank: document.getElementById('kp-result-rank'),
    resultWinner: document.getElementById('kp-result-winner'),
    resultMeta: document.getElementById('kp-result-meta'),
    resultNext: document.getElementById('kp-result-next'),
    resultAgain: document.getElementById('kp-result-again'),

    doneModal: document.getElementById('kp-done-modal'),
    doneReset: document.getElementById('kp-done-reset'),
    doneHistory: document.getElementById('kp-done-history'),

    qrModal: document.getElementById('kp-qr-modal'),
    qrCanvas: document.getElementById('kp-qr-canvas'),
    qrUrlInput: document.getElementById('kp-qr-url-input'),
    qrNote: document.getElementById('kp-qr-note'),
    qrCopy: document.getElementById('kp-qr-copy'),
    qrDownload: document.getElementById('kp-qr-download'),

    infoModal: document.getElementById('kp-info-modal'),
    toast: document.getElementById('kp-toast')
  };

  let activeModeInstance = null;
  let activeModeId = null;
  let isBusy = false;
  let deferredInstallPrompt = null;
  let toastTimer = null;
  let resizeTimer = null;

  function toast(msg, ms) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.hidden = false;
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(() => {
      el.toast.hidden = true;
    }, ms || 2400);
  }

  /* --------------------------------------------------------------------------
   * 誤操作防止（ピンチイン・ピンチアウト・ドラッグ・意図しないスクロール防止）
   * -------------------------------------------------------------------------- */
  function installTouchGuards() {
    /* iOS Safari ピンチジェスチャー防止 */
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    });

    /* マルチタッチによるズーム防止 */
    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      const scrollable = e.target && e.target.closest && e.target.closest('.scrollable, textarea, input');
      if (!scrollable) {
        e.preventDefault();
      }
    }, { passive: false });

    /* PC Chrome Ctrl+Wheel ズーム防止 */
    document.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    }, { passive: false });

    /* 画像・要素ドラッグ防止 */
    document.addEventListener('dragstart', (e) => {
      e.preventDefault();
    });
  }

  /* --------------------------------------------------------------------------
   * Service Worker（厳格キャッシュ無効化 / オンライン時は常に最新取得）
   * -------------------------------------------------------------------------- */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.protocol !== 'http:') return;

    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
  }

  async function clearCachesAndReload() {
    try {
      if ('caches' in global) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (_) {}
    const cleanUrl = location.href.split('#')[0].split('?')[0];
    location.replace(cleanUrl + '?refresh=' + Date.now());
  }

  /* --------------------------------------------------------------------------
   * PWA Install & Fullscreen
   * -------------------------------------------------------------------------- */
  function isIosSafari() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isWebkit = /WebKit/.test(ua);
    const isNotOther = !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
    return isIOS && isWebkit && isNotOther;
  }

  function isStandalone() {
    return (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) ||
      global.navigator.standalone === true;
  }

  function updateInstallHint() {
    if (isStandalone()) {
      el.installHint.textContent = 'インストール済み（全画面起動中）';
    } else if (deferredInstallPrompt) {
      el.installHint.textContent = 'ここをタップしてインストールできます';
    } else if (isIosSafari()) {
      el.installHint.textContent = '共有ボタン →「ホーム画面に追加」';
    } else {
      el.installHint.textContent = 'ブラウザメニューからインストール可能';
    }
  }

  global.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallHint();
  });

  global.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallHint();
    toast('KirariPickをインストールしました！');
  });

  function isFullscreenActive() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function updateFullscreenIcon() {
    const active = isFullscreenActive();
    el.btnFullscreen.querySelector('.icon-slot').innerHTML = active ? ICONS.fsExit : ICONS.fsEnter;
  }

  function toggleFullscreen() {
    sound.unlock();
    sound.click();
    const docEl = document.documentElement;
    if (!isFullscreenActive()) {
      const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(docEl)).catch(() => {
          toast('この環境では全画面APIが利用できません');
        });
      } else if (isIosSafari()) {
        toast('iOSは共有→「ホーム画面に追加」で全画面になります', 3600);
      } else {
        toast('全画面表示に非対応のブラウザです');
      }
    } else {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) Promise.resolve(ex.call(document)).catch(() => {});
    }
  }

  document.addEventListener('fullscreenchange', updateFullscreenIcon);
  document.addEventListener('webkitfullscreenchange', updateFullscreenIcon);

  /* --------------------------------------------------------------------------
   * Mode Nav & Mounting
   * -------------------------------------------------------------------------- */
  function buildModeNavs() {
    const allModes = registry.getAll();
    [el.modeNavTop, el.modeNavSub].forEach((nav) => {
      nav.innerHTML = '';
      allModes.forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mode-pill';
        btn.dataset.mode = m.id;
        btn.innerHTML = `${m.iconSvg}<span>${m.label}</span>`;
        btn.addEventListener('click', () => {
          if (isBusy) {
            toast('抽選中はモードを切り替えられません');
            return;
          }
          sound.unlock();
          sound.click();
          store.setMode(m.id);
        });
        nav.appendChild(btn);
      });
    });
  }

  function syncModeNavActive(modeId) {
    document.querySelectorAll('.mode-pill').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === modeId);
    });
  }

  function refreshActionButton() {
    const def = registry.get(activeModeId);
    if (!activeModeInstance || !def) return;
    const st = typeof activeModeInstance.getActionState === 'function'
      ? activeModeInstance.getActionState()
      : { label: def.actionLabel || 'スタート！', disabled: isBusy, isStop: false };
    el.actionLabel.textContent = st.label;
    el.btnAction.disabled = Boolean(st.disabled);
    el.btnAction.classList.toggle('is-stop', Boolean(st.isStop));
  }

  function mountMode(modeId) {
    const def = registry.get(modeId);
    if (!def) return;
    if (activeModeInstance && typeof activeModeInstance.destroy === 'function') {
      activeModeInstance.destroy();
    }
    el.stage.innerHTML = '';
    activeModeId = def.id;
    syncModeNavActive(def.id);

    const ctx = {
      getState: () => store.getState(),
      getRemaining: () => store.getRemaining(),
      sound,
      toast,
      setBusy(val) {
        isBusy = Boolean(val);
        refreshActionButton();
      },
      refreshActionButton,
      setCardAutoFlip: (auto) => store.setCardAutoFlip(auto),
      onEmpty: () => showAllDoneModal(),
      onWin: (item, mode) => handleWin(item, mode)
    };

    activeModeInstance = def.create(el.stage, ctx);
    refreshActionButton();
  }

  /* --------------------------------------------------------------------------
   * Win Handling & Modals
   * -------------------------------------------------------------------------- */
  function handleWin(item, modeId) {
    const entry = store.recordWin(item, modeId);
    const st = store.getState();
    const remainingCount = store.getRemaining().length;
    const rank = st.history.length;

    sound.win();
    KP.confetti.burst(100);

    el.resultRank.textContent = `第 ${rank} 回目`;
    el.resultWinner.textContent = item.label;
    el.resultWinner.style.color = item.color || '#1F2437';
    if (st.allowDuplicate) {
      el.resultMeta.textContent = '重複ありモード：次回も対象に残ります';
    } else if (remainingCount === 0) {
      el.resultMeta.textContent = 'これで全員の抽選が完了しました！';
    } else {
      el.resultMeta.textContent = `対象から除外しました（残り ${remainingCount} 件）`;
    }
    el.resultModal.hidden = false;
  }

  function closeResultModal(spinAgain) {
    el.resultModal.hidden = true;
    KP.confetti.clear();
    const remaining = store.getRemaining().length;
    if (remaining === 0 && !store.getState().allowDuplicate) {
      showAllDoneModal();
      return;
    }
    if (activeModeInstance && typeof activeModeInstance.render === 'function') {
      activeModeInstance.render();
    }
    if (spinAgain && activeModeInstance && typeof activeModeInstance.start === 'function') {
      global.setTimeout(() => activeModeInstance.start(), 180);
    }
  }

  function showAllDoneModal() {
    sound.allDone();
    KP.confetti.burst(70);
    el.doneModal.hidden = false;
  }

  /* --------------------------------------------------------------------------
   * QR Code Modal
   * -------------------------------------------------------------------------- */
  function getDefaultShareUrl() {
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      return location.href.split('#')[0].split('?')[0];
    }
    return '';
  }

  function drawQr(url) {
    const trimmed = (url || '').trim();
    if (!trimmed) {
      const ctx = el.qrCanvas.getContext('2d');
      ctx.fillStyle = '#F4F1EA';
      ctx.fillRect(0, 0, el.qrCanvas.width, el.qrCanvas.height);
      ctx.fillStyle = '#5C6479';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('URLを入力してください', el.qrCanvas.width / 2, el.qrCanvas.height / 2);
      return;
    }
    const ok = KP.qrcode.renderToCanvas(el.qrCanvas, trimmed, { size: 220, margin: 4 });
    if (!ok) {
      el.qrNote.textContent = 'URLが長すぎるためQRコードを生成できませんでした。';
    } else if (location.protocol === 'file:') {
      el.qrNote.textContent = 'ローカル起動中のため、公開URLを入力するとQRコードが表示されます。';
    } else {
      el.qrNote.textContent = 'スマホやタブレットのカメラで読み取ると開けます。';
    }
  }

  function openQrModal() {
    sound.unlock();
    sound.click();
    const defUrl = getDefaultShareUrl();
    el.qrUrlInput.value = el.qrUrlInput.value || defUrl;
    if (defUrl && location.protocol !== 'file:') {
      el.qrUrlInput.value = defUrl;
    }
    drawQr(el.qrUrlInput.value);
    el.qrModal.hidden = false;
  }

  /* --------------------------------------------------------------------------
   * Drawer & Forms
   * -------------------------------------------------------------------------- */
  function openDrawer(tabId) {
    sound.unlock();
    sound.click();
    syncFormFromState();
    switchDrawerTab(tabId || 'participants');
    el.drawerBackdrop.hidden = false;
    el.drawer.setAttribute('aria-hidden', 'false');
    global.requestAnimationFrame(() => el.drawer.classList.add('is-open'));
  }

  function closeDrawer() {
    el.drawer.classList.remove('is-open');
    el.drawer.setAttribute('aria-hidden', 'true');
    global.setTimeout(() => {
      if (!el.drawer.classList.contains('is-open')) {
        el.drawerBackdrop.hidden = true;
      }
    }, 240);
  }

  function switchDrawerTab(tabId) {
    el.drawerTabs.forEach((t) => {
      const act = t.dataset.tab === tabId;
      t.classList.toggle('is-active', act);
      t.setAttribute('aria-selected', act ? 'true' : 'false');
    });
    document.querySelectorAll('.drawer-panel').forEach((p) => {
      p.classList.toggle('is-active', p.id === 'kp-panel-' + tabId);
    });
  }

  function syncFormFromState() {
    const st = store.getState();
    el.ruleNoDup.classList.toggle('is-active', !st.allowDuplicate);
    el.ruleDup.classList.toggle('is-active', st.allowDuplicate);

    const isRange = st.inputMode === 'range';
    el.inModeRange.classList.toggle('is-active', isRange);
    el.inModeText.classList.toggle('is-active', !isRange);
    el.rangeForm.hidden = !isRange;
    el.textForm.hidden = isRange;

    el.rangeStart.value = st.rangeStart;
    el.rangeEnd.value = st.rangeEnd;
    el.rangePrefix.value = st.rangePrefix || '';
    el.rangeSuffix.value = st.rangeSuffix || '';
    el.textInput.value = st.textInput || '';
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderHistory() {
    const st = store.getState();
    const list = st.history;
    el.historyCount.textContent = String(list.length);
    el.tabHistCount.textContent = String(list.length);
    el.btnUndo.disabled = list.length === 0;
    el.btnResetHist.disabled = list.length === 0 && store.getRemaining().length === st.participants.length;

    if (list.length === 0) {
      el.historyList.innerHTML = '<div class="history-empty">まだ抽選履歴がありません</div>';
      return;
    }

    const modeLabels = {};
    registry.getAll().forEach((m) => { modeLabels[m.id] = m.label; });

    const html = list
      .slice()
      .reverse()
      .map((entry, idx) => {
        const orderNum = list.length - idx;
        const dt = new Date(entry.timestamp);
        const timeStr = isNaN(dt.getTime())
          ? ''
          : `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}:${String(dt.getSeconds()).padStart(2, '0')}`;
        const mLabel = modeLabels[entry.mode] || entry.mode;
        return `
          <div class="history-item">
            <span class="history-order" style="background:${entry.color || '#1F2437'}">${orderNum}</span>
            <div class="history-info">
              <div class="history-label">${escapeHtml(entry.label)}</div>
              <div class="history-meta">${mLabel} ・ ${timeStr}${entry.excluded ? '' : '（重複あり）'}</div>
            </div>
          </div>
        `;
      })
      .join('');
    el.historyList.innerHTML = html;
  }

  function syncUI(reason) {
    const st = store.getState();
    const total = st.participants.length;
    const rem = store.getRemaining().length;

    el.btnSound.classList.toggle('is-off', !st.soundEnabled);
    el.btnSound.querySelector('.icon-slot').innerHTML = st.soundEnabled ? ICONS.soundOn : ICONS.soundOff;

    el.rulePill.textContent = st.allowDuplicate ? '重複あり' : '重複なし';
    el.rulePill.classList.toggle('is-dup', st.allowDuplicate);
    el.remainingPill.innerHTML = `残り <strong>${rem}</strong> / ${total}`;
    el.topBadge.textContent = String(rem);

    renderHistory();

    if (reason === 'mode' || activeModeId !== st.activeMode) {
      mountMode(st.activeMode);
    } else if (activeModeInstance && typeof activeModeInstance.onStateChange === 'function') {
      activeModeInstance.onStateChange(reason);
    }
    refreshActionButton();
  }

  /* --------------------------------------------------------------------------
   * Event Wiring
   * -------------------------------------------------------------------------- */
  function bindEvents() {
    el.btnAction.addEventListener('click', () => {
      sound.unlock();
      if (!activeModeInstance) return;
      activeModeInstance.start();
    });

    el.btnSound.addEventListener('click', () => {
      const next = !store.getState().soundEnabled;
      store.setSound(next);
      if (next) {
        sound.unlock();
        sound.click();
      }
      toast(next ? '効果音 ON' : '効果音 OFF');
    });

    el.btnQr.addEventListener('click', openQrModal);
    el.menuQr.addEventListener('click', () => { closeDrawer(); openQrModal(); });

    el.btnFullscreen.addEventListener('click', toggleFullscreen);
    el.menuFullscreen.addEventListener('click', () => { closeDrawer(); toggleFullscreen(); });

    el.btnSettings.addEventListener('click', () => openDrawer('participants'));
    el.btnHistoryQuick.addEventListener('click', () => openDrawer('history'));
    el.drawerClose.addEventListener('click', closeDrawer);
    el.drawerBackdrop.addEventListener('click', closeDrawer);

    el.drawerTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        sound.click();
        switchDrawerTab(tab.dataset.tab);
      });
    });

    el.ruleNoDup.addEventListener('click', () => {
      sound.click();
      store.setAllowDuplicate(false);
      syncFormFromState();
      toast('重複なしモード（除外する）');
    });
    el.ruleDup.addEventListener('click', () => {
      sound.click();
      store.setAllowDuplicate(true);
      syncFormFromState();
      toast('重複ありモード（そのまま残す）');
    });

    el.inModeRange.addEventListener('click', () => {
      sound.click();
      el.inModeRange.classList.add('is-active');
      el.inModeText.classList.remove('is-active');
      el.rangeForm.hidden = false;
      el.textForm.hidden = true;
    });
    el.inModeText.addEventListener('click', () => {
      sound.click();
      el.inModeText.classList.add('is-active');
      el.inModeRange.classList.remove('is-active');
      el.textForm.hidden = false;
      el.rangeForm.hidden = true;
    });

    document.querySelectorAll('.mini-chip[data-preset]').forEach((chip) => {
      chip.addEventListener('click', () => {
        sound.click();
        const key = chip.dataset.preset;
        if (key === 'num10') {
          el.rangeStart.value = 1; el.rangeEnd.value = 10; el.rangePrefix.value = ''; el.rangeSuffix.value = '';
        } else if (key === 'num30') {
          el.rangeStart.value = 1; el.rangeEnd.value = 30; el.rangePrefix.value = ''; el.rangeSuffix.value = '';
        } else if (key === 'num40') {
          el.rangeStart.value = 1; el.rangeEnd.value = 40; el.rangePrefix.value = ''; el.rangeSuffix.value = '';
        } else if (key === 'team') {
          el.inModeText.click();
          el.textInput.value = ['りんごチーム', 'みかんチーム', 'ぶどうチーム', 'めろんチーム', 'ももチーム', 'いちごチーム', 'れもんチーム', 'さくらチーム'].join('\n');
        } else if (key === 'order') {
          el.inModeText.click();
          el.textInput.value = ['A班', 'B班', 'C班', 'D班', 'E班', 'F班'].join('\n');
        } else if (key === 'lunch') {
          el.inModeText.click();
          el.textInput.value = ['カレーライス', 'ラーメン', 'パスタ', 'ハンバーグ', 'お寿司', 'うどん'].join('\n');
        }
      });
    });

    el.applyList.addEventListener('click', () => {
      sound.unlock();
      sound.click();
      const usingRange = !el.rangeForm.hidden;
      if (usingRange) {
        const count = store.applyRange(
          el.rangeStart.value,
          el.rangeEnd.value,
          el.rangePrefix.value,
          el.rangeSuffix.value
        );
        toast(`${count}件の番号リストを反映しました`);
        closeDrawer();
      } else {
        const count = store.applyText(el.textInput.value);
        if (count === 0) {
          toast('1件以上の項目を入力してください');
          return;
        }
        toast(`${count}件のリストを反映しました`);
        closeDrawer();
      }
    });

    el.shuffleList.addEventListener('click', () => {
      sound.shuffle();
      store.shuffleParticipants();
      toast('並び順をシャッフルしました');
    });

    el.btnUndo.addEventListener('click', () => {
      sound.click();
      const undone = store.undoLastWin();
      if (undone) toast(`「${undone.label}」を取り消しました`);
    });

    el.btnResetHist.addEventListener('click', () => {
      if (!global.confirm('抽選履歴をリセットして全員を復活させますか？')) return;
      sound.click();
      store.resetHistory();
      toast('全員を復活させました！');
    });

    el.menuInstall.addEventListener('click', async () => {
      sound.click();
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice.catch(() => {});
        deferredInstallPrompt = null;
        updateInstallHint();
      } else if (isIosSafari()) {
        toast('Safari下の「共有」→「ホーム画面に追加」をタップしてください', 3800);
      } else if (isStandalone()) {
        toast('すでにインストール済みです');
      } else {
        toast('ブラウザ右上のメニューから「アプリをインストール」できます', 3600);
      }
    });

    el.menuCacheClear.addEventListener('click', () => {
      if (!global.confirm('キャッシュを削除して最新バージョンを再読み込みしますか？（参加者リストは残ります）')) return;
      clearCachesAndReload();
    });

    el.menuFactoryReset.addEventListener('click', () => {
      if (!global.confirm('参加者リスト・履歴・設定をすべて初期化しますか？')) return;
      store.clearAllData();
      syncFormFromState();
      toast('初期状態にリセットしました');
    });

    /* Result / Done modals */
    el.resultNext.addEventListener('click', () => { sound.click(); closeResultModal(false); });
    el.resultAgain.addEventListener('click', () => { sound.click(); closeResultModal(true); });
    el.doneReset.addEventListener('click', () => {
      sound.click();
      el.doneModal.hidden = true;
      KP.confetti.clear();
      store.resetHistory();
      toast('全員を復活させました！');
    });
    el.doneHistory.addEventListener('click', () => {
      sound.click();
      el.doneModal.hidden = true;
      KP.confetti.clear();
      openDrawer('history');
    });

    /* QR modal */
    el.qrUrlInput.addEventListener('input', () => drawQr(el.qrUrlInput.value));
    el.qrCopy.addEventListener('click', () => {
      sound.click();
      const val = el.qrUrlInput.value.trim();
      if (!val) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(() => toast('URLをコピーしました')).catch(() => toast('コピーできませんでした'));
      } else {
        el.qrUrlInput.select();
        try { document.execCommand('copy'); toast('URLをコピーしました'); } catch (_) {}
      }
    });
    el.qrDownload.addEventListener('click', () => {
      sound.click();
      try {
        const a = document.createElement('a');
        a.download = 'kiraripick-qrcode.png';
        a.href = el.qrCanvas.toDataURL('image/png');
        a.click();
      } catch (_) {
        toast('保存できませんでした');
      }
    });

    /* Copyright modal */
    el.btnInfo.addEventListener('click', () => {
      sound.unlock();
      sound.click();
      el.infoModal.hidden = false;
    });

    /* Close buttons & backdrop click */
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.click();
        const id = btn.dataset.closeModal;
        const modal = document.getElementById(id);
        if (modal) modal.hidden = true;
      });
    });

    [el.qrModal, el.infoModal].forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.hidden = true;
      });
    });

    /* Resize & orientationchange */
    function handleResize() {
      if (resizeTimer) global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(() => {
        if (activeModeInstance && typeof activeModeInstance.resize === 'function') {
          activeModeInstance.resize();
        }
      }, 90);
    }
    global.addEventListener('resize', handleResize, { passive: true });
    global.addEventListener('orientationchange', handleResize, { passive: true });

    /* Spacebar shortcut on PC */
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !e.target.closest('input, textarea, button, a')) {
        if (!el.resultModal.hidden) {
          e.preventDefault();
          closeResultModal(false);
        } else if (el.drawer.classList.contains('is-open')) {
          return;
        } else if (el.qrModal.hidden && el.infoModal.hidden && el.doneModal.hidden) {
          e.preventDefault();
          if (activeModeInstance) activeModeInstance.start();
        }
      } else if (e.code === 'Escape') {
        if (!el.qrModal.hidden) el.qrModal.hidden = true;
        if (!el.infoModal.hidden) el.infoModal.hidden = true;
        if (el.drawer.classList.contains('is-open')) closeDrawer();
      }
    });
  }

  function init() {
    installTouchGuards();
    buildModeNavs();
    updateFullscreenIcon();
    updateInstallHint();
    bindEvents();
    store.subscribe(syncUI);
    syncUI('init');
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
