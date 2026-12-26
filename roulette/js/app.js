/**
 * KirariPick Main Controller (v2.0)
 * 左サイド縦インデックスタブ・右結果ボード・重複切替＆リセットボタン・文字色・ポップアップON/OFF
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
    popupOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 12l2.5 2.5L16 9"/></svg>',
    popupOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/></svg>',
    fsEnter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    fsExit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
  };

  /* 独自右パネルを持つモードでは共通結果ボードを自動非表示（ガチャは右に共通結果ボードを表示！） */
  const MODES_WITH_OWN_SIDE_PANEL = new Set(['amidakuji']);

  const el = {
    modeTabs: document.getElementById('kp-mode-tabs'),
    stage: document.getElementById('kp-stage-container'),
    btnPopupToggle: document.getElementById('kp-btn-popup-toggle'),
    btnResultsToggle: document.getElementById('kp-btn-results-toggle'),
    btnSound: document.getElementById('kp-btn-sound'),
    btnQr: document.getElementById('kp-btn-qr'),
    btnFullscreen: document.getElementById('kp-btn-fullscreen'),
    btnSettings: document.getElementById('kp-btn-settings'),
    btnInfo: document.getElementById('kp-btn-info'),
    topBadge: document.getElementById('kp-top-badge'),

    resultsBoard: document.getElementById('kp-results-board'),
    rbCount: document.getElementById('kp-rb-count'),
    rbList: document.getElementById('kp-rb-list'),
    rbToggleBadge: document.getElementById('kp-rb-toggle-badge'),

    resultsModal: document.getElementById('kp-results-modal'),
    rmCount: document.getElementById('kp-rm-count'),
    rmBody: document.getElementById('kp-rm-body'),
    rmRemaining: document.getElementById('kp-rm-remaining'),

    btnRuleToggle: document.getElementById('kp-btn-rule-toggle'),
    btnQuickReset: document.getElementById('kp-btn-quick-reset'),
    remainingPill: document.getElementById('kp-remaining-pill'),
    tabHistCount: document.getElementById('kp-tab-hist-count'),

    drawer: document.getElementById('kp-drawer'),
    drawerBackdrop: document.getElementById('kp-drawer-backdrop'),
    drawerClose: document.getElementById('kp-drawer-close'),
    drawerTabs: Array.from(document.querySelectorAll('.drawer-tab')),

    ruleNoDup: document.getElementById('kp-rule-nodup'),
    ruleDup: document.getElementById('kp-rule-dup'),
    settingPopup: document.getElementById('kp-setting-popup'),
    colorSwatches: document.getElementById('kp-text-color-swatches'),
    colorCustom: document.getElementById('kp-text-color-custom'),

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
    resultAutoLast: document.getElementById('kp-result-autolast'),
    resultMeta: document.getElementById('kp-result-meta'),
    resultNext: document.getElementById('kp-result-next'),

    doneModal: document.getElementById('kp-done-modal'),
    doneReset: document.getElementById('kp-done-reset'),
    doneClose: document.getElementById('kp-done-close'),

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
    toastTimer = global.setTimeout(() => { el.toast.hidden = true; }, ms || 2400);
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /* 誤操作防止（ピンチ・ドラッグ・不要なスクロール防止） */
  function installTouchGuards() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    });

    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      const allowed = e.target && e.target.closest && e.target.closest('.scrollable, .scrollable-xy, textarea, input, .amida-team-chip, .amida-slot, .team-coin');
      if (!allowed) e.preventDefault();
    }, { passive: false });

    document.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    }, { passive: false });

    document.addEventListener('dragstart', (e) => e.preventDefault());

    /* ダブルタップ拡大の徹底防止 */
    document.addEventListener('dblclick', (e) => {
      if (!e.target.closest || !e.target.closest('input, textarea')) {
        e.preventDefault();
      }
    }, { passive: false });
  }

  /* Service Worker 厳格キャッシュ無効化 */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.protocol !== 'http:') return;
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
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
    location.replace(location.href.split('#')[0].split('?')[0] + '?refresh=' + Date.now());
  }

  /* PWA & Fullscreen */
  function isIosSafari() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return isIOS && /WebKit/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  }
  function isStandalone() {
    return (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) || global.navigator.standalone === true;
  }
  function updateInstallHint() {
    if (isStandalone()) el.installHint.textContent = 'インストール済み（全画面起動中）';
    else if (deferredInstallPrompt) el.installHint.textContent = 'ここをタップしてインストールできます';
    else if (isIosSafari()) el.installHint.textContent = '共有ボタン →「ホーム画面に追加」';
    else el.installHint.textContent = 'ブラウザメニューからインストール可能';
  }
  global.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstallPrompt = e; updateInstallHint(); });
  global.addEventListener('appinstalled', () => { deferredInstallPrompt = null; updateInstallHint(); toast('インストールしました！'); });

  function isFullscreenActive() { return Boolean(document.fullscreenElement || document.webkitFullscreenElement); }
  function updateFullscreenIcon() {
    el.btnFullscreen.querySelector('.icon-slot').innerHTML = isFullscreenActive() ? ICONS.fsExit : ICONS.fsEnter;
  }
  function toggleFullscreen() {
    sound.unlock(); sound.click();
    const d = document.documentElement;
    if (!isFullscreenActive()) {
      const req = d.requestFullscreen || d.webkitRequestFullscreen;
      if (req) Promise.resolve(req.call(d)).catch(() => toast('全画面APIが利用できません'));
      else if (isIosSafari()) toast('iOSは共有→「ホーム画面に追加」で全画面になります', 3600);
      else toast('全画面表示に非対応のブラウザです');
    } else {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) Promise.resolve(ex.call(document)).catch(() => {});
    }
  }
  document.addEventListener('fullscreenchange', updateFullscreenIcon);
  document.addEventListener('webkitfullscreenchange', updateFullscreenIcon);

  /* Side Index Mode Tabs（2カテゴリ＋あふれるモードは「その他 ▶」ポップオーバー！） */
  let openPopoverEl = null;

  function closeOverflowPopover() {
    if (openPopoverEl) {
      openPopoverEl.remove();
      openPopoverEl = null;
    }
    document.querySelectorAll('.index-more-btn.is-open').forEach((b) => b.classList.remove('is-open'));
  }

  document.addEventListener('click', (e) => {
    if (openPopoverEl && !e.target.closest('.index-more-btn') && !e.target.closest('.index-overflow-popover')) {
      closeOverflowPopover();
    }
  });

  function syncModeTabActive(modeId) {
    el.modeTabs.querySelectorAll('.index-tab').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mode === modeId);
    });
    el.modeTabs.querySelectorAll('.index-more-btn').forEach((btn) => {
      const ids = (btn.dataset.overflowIds || '').split(',').filter(Boolean);
      const activeInMore = ids.includes(modeId);
      btn.classList.toggle('is-active', activeInMore);
      const lblSpan = btn.querySelector('.more-lbl');
      if (lblSpan) {
        if (activeInMore) {
          const def = registry.get(modeId);
          lblSpan.textContent = def ? def.label : 'その他';
        } else {
          lblSpan.textContent = 'その他';
        }
      }
    });
  }

  function buildModeNav() {
    el.modeTabs.innerHTML = '';
    const groups = [
      { id: 'pick', label: '次は誰かな？', short: '誰かな' },
      { id: 'order', label: '順番ぎめ', short: '順番' }
    ];
    const allModes = registry.getAll();

    groups.forEach((grp) => {
      const members = allModes.filter((m) => (m.category || 'pick') === grp.id);
      if (members.length === 0) return;
      const primary = members.filter((m) => !m.inOverflow);
      const overflow = members.filter((m) => Boolean(m.inOverflow));

      const box = document.createElement('div');
      box.className = `index-group index-group-${grp.id}`;
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', grp.label);

      const caption = document.createElement('div');
      caption.className = 'index-group-label';
      caption.innerHTML = `<span class="lbl-full">${grp.label}</span><span class="lbl-short">${grp.short}</span>`;
      box.appendChild(caption);

      const stack = document.createElement('div');
      stack.className = 'index-group-stack';

      primary.forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'index-tab';
        btn.dataset.mode = m.id;
        btn.innerHTML = `${m.iconSvg}<span>${m.label}</span>`;
        btn.addEventListener('click', () => {
          if (isBusy) { toast('抽選中は切り替えられません'); return; }
          closeOverflowPopover();
          sound.unlock(); sound.click();
          store.setMode(m.id);
        });
        stack.appendChild(btn);
      });

      if (overflow.length > 0) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'index-tab index-more-btn';
        moreBtn.dataset.overflowIds = overflow.map((m) => m.id).join(',');
        moreBtn.setAttribute('aria-haspopup', 'true');
        moreBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><polygon points="17 8 21 12 17 16" fill="currentColor"/></svg><span class="more-lbl">その他</span>`;
        moreBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          sound.unlock(); sound.click();
          if (openPopoverEl && moreBtn.classList.contains('is-open')) {
            closeOverflowPopover();
            return;
          }
          closeOverflowPopover();
          moreBtn.classList.add('is-open');

          const pop = document.createElement('div');
          pop.className = 'index-overflow-popover';
          pop.setAttribute('role', 'menu');
          pop.innerHTML = `<div class="pop-head">${grp.label} のほかの抽選機</div>`;
          overflow.forEach((m) => {
            const itemBtn = document.createElement('button');
            itemBtn.type = 'button';
            itemBtn.className = 'pop-mode-item' + (activeModeId === m.id ? ' is-active' : '');
            itemBtn.innerHTML = `${m.iconSvg}<span>${m.fullLabel || m.label}</span>`;
            itemBtn.addEventListener('click', () => {
              if (isBusy) { toast('抽選中は切り替えられません'); return; }
              closeOverflowPopover();
              sound.unlock(); sound.click();
              store.setMode(m.id);
            });
            pop.appendChild(itemBtn);
          });

          const r = moreBtn.getBoundingClientRect();
          pop.style.left = (r.right + 10) + 'px';
          pop.style.top = Math.max(12, Math.min(global.innerHeight - (overflow.length * 56 + 70), r.top - 12)) + 'px';
          document.body.appendChild(pop);
          openPopoverEl = pop;
        });
        stack.appendChild(moreBtn);
      }

      box.appendChild(stack);
      el.modeTabs.appendChild(box);
    });
  }

  function buildTextColorSwatches() {
    el.colorSwatches.innerHTML = '';
    store.TEXT_COLOR_PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch';
      btn.style.background = p.value;
      btn.title = p.label;
      btn.dataset.color = p.value;
      btn.addEventListener('click', () => {
        sound.click();
        store.setLabelTextColor(p.value);
        syncColorPickerUI();
      });
      el.colorSwatches.appendChild(btn);
    });
  }

  function syncColorPickerUI() {
    const cur = (store.getState().labelTextColor || '#111827').toLowerCase();
    el.colorCustom.value = cur;
    el.colorSwatches.querySelectorAll('.color-swatch').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.color.toLowerCase() === cur);
    });
  }

  function mountMode(modeId) {
    const def = registry.get(modeId);
    if (!def) return;
    if (activeModeInstance && typeof activeModeInstance.destroy === 'function') {
      activeModeInstance.destroy();
    }
    el.stage.innerHTML = '';
    activeModeId = def.id;
    syncModeTabActive(def.id);

    const ctx = {
      getState: () => store.getState(),
      getRemaining: () => store.getRemaining(),
      getAllParticipants: () => store.getAllParticipants(),
      sound,
      toast,
      setBusy(val) { isBusy = Boolean(val); },
      refreshActionButton() {},
      setCardAutoFlip: (auto) => store.setCardAutoFlip(auto),
      onEmpty: () => showAllDoneModal(),
      onWin: (item, mode, extra) => handleWin(item, mode, extra)
    };

    activeModeInstance = def.create(el.stage, ctx);
    syncResultsBoardVisibility();
  }

  function handleWin(item, modeId, extra) {
    const res = store.recordWin(item, modeId, extra);
    const st = store.getState();
    const remainingCount = store.getRemaining().length;
    const rank = res.autoLastEntry ? st.history.length - 1 : st.history.length;
    const inlineOnly = extra && extra.inlineOnly;

    sound.win();
    KP.confetti.burst(inlineOnly ? 55 : 100);

    if (inlineOnly) {
      if (res.autoLastEntry) {
        toast(`★ ${item.label}！ 最後の1組「${res.autoLastEntry.label}」も自動で確定しました！`, 4200);
      } else if (modeId !== 'roulette') {
        toast(`★ ${item.label} に決定！`, 2600);
      }
      return;
    }

    el.resultRank.textContent = `第 ${rank} 回目`;
    el.resultWinner.textContent = item.label;
    el.resultWinner.style.color = '#111827';
    if (res.autoLastEntry) {
      el.resultAutoLast.hidden = false;
      el.resultAutoLast.textContent = `最後の1組「${res.autoLastEntry.label}」も自動で確定しました！`;
      el.resultMeta.textContent = 'これで全員の順番が決まりました！';
    } else {
      el.resultAutoLast.hidden = true;
      if (st.allowDuplicate) el.resultMeta.textContent = '当たった人を外さない：次回も対象に残ります';
      else if (remainingCount === 0) el.resultMeta.textContent = 'これで全員の抽選が完了しました！';
      else el.resultMeta.textContent = `当たった人を外しました（残り ${remainingCount} 件）`;
    }
    el.resultModal.hidden = false;
  }

  function closeResultModal() {
    el.resultModal.hidden = true;
    KP.confetti.clear();
    const remaining = store.getRemaining().length;
    if (remaining === 0 && !store.getState().allowDuplicate && !MODES_WITH_OWN_SIDE_PANEL.has(activeModeId)) {
      showAllDoneModal();
      return;
    }
    if (activeModeInstance && typeof activeModeInstance.render === 'function' && !MODES_WITH_OWN_SIDE_PANEL.has(activeModeId)) {
      activeModeInstance.render();
    }
  }

  function showAllDoneModal() {
    sound.allDone();
    KP.confetti.burst(70);
    el.doneModal.hidden = false;
  }

  const portraitMq = global.matchMedia ? global.matchMedia('(max-width: 760px), (orientation: portrait)') : null;
  function isCompactPortrait() {
    return portraitMq ? portraitMq.matches : (global.innerWidth <= 760 || global.innerHeight > global.innerWidth);
  }

  let lastBoardVisible = null;
  function syncResultsBoardVisibility() {
    const st = store.getState();
    const compact = isCompactPortrait();
    const ownPanel = MODES_WITH_OWN_SIDE_PANEL.has(activeModeId);
    /* 縦向きスマホでは常駐ボードを出さず、全モードで右上の結果ボタン→全画面モーダルに集約！ */
    const shouldShowDocked = !compact && st.resultsPanelOpen && !ownPanel;
    const changed = lastBoardVisible !== shouldShowDocked;
    lastBoardVisible = shouldShowDocked;
    el.resultsBoard.hidden = !shouldShowDocked;
    const shell = document.getElementById('kp-app');
    if (shell) shell.classList.toggle('has-results-board', shouldShowDocked);

    if (compact) {
      el.btnResultsToggle.hidden = false;
      el.btnResultsToggle.classList.remove('is-off');
      el.btnResultsToggle.title = 'ただ今の結果を大きく表示';
    } else {
      el.btnResultsToggle.hidden = ownPanel;
      el.btnResultsToggle.classList.toggle('is-off', !st.resultsPanelOpen);
      el.btnResultsToggle.title = '結果ボード表示 ON/OFF';
      if (el.resultsModal && !el.resultsModal.hidden) el.resultsModal.hidden = true;
    }

    if (changed && activeModeInstance && typeof activeModeInstance.resize === 'function') {
      global.requestAnimationFrame(() => activeModeInstance.resize());
    }
  }

  function renderResultsAndHistory() {
    const st = store.getState();
    const list = st.history;
    const total = st.participants.length;
    const remList = store.getRemaining();
    el.rbCount.textContent = `${list.length}件`;
    el.tabHistCount.textContent = String(list.length);
    if (el.rbToggleBadge) {
      el.rbToggleBadge.textContent = String(list.length);
      el.rbToggleBadge.hidden = list.length === 0;
    }
    if (el.rmCount) {
      el.rmCount.textContent = st.allowDuplicate ? `${list.length}件` : `${list.length} / ${total}件`;
    }
    if (el.rmRemaining) {
      if (st.allowDuplicate) {
        el.rmRemaining.textContent = '当たった人を外さないモード';
      } else if (remList.length === 0) {
        el.rmRemaining.textContent = '🎉 全員の順番が決まりました！';
      } else {
        el.rmRemaining.textContent = `あと ${remList.length} 件（未確定）`;
      }
    }
    el.btnUndo.disabled = list.length === 0;
    el.btnResetHist.disabled = list.length === 0 && remList.length === total;

    if (list.length === 0) {
      el.rbList.innerHTML = '<div class="rb-empty">まだ結果が<br>ありません</div>';
      if (el.rmBody) {
        const remChips = remList.length > 0
          ? `<div class="rm-unpicked-wrap"><div class="rm-unpicked-title">対象（${remList.length}件）</div><div class="rm-unpicked-chips">${remList.map((p) => `<span class="rm-chip" style="background:${p.color || '#FFD166'}">${escapeHtml(p.label)}</span>`).join('')}</div></div>`
          : '';
        el.rmBody.innerHTML = `<div class="rm-empty">まだ結果がありません。<br>抽選をスタートするとここに順番が並びます♪</div>${remChips}`;
      }
      el.historyList.innerHTML = '<div class="history-empty">まだ抽選履歴がありません</div>';
      return;
    }

    /* 順番 → 名前（チーム色付き）のシンプル表示！重複なし時は表示番号も一意に保証 */
    const explicitUsed = new Set();
    list.forEach((e) => { if (typeof e.orderNum === 'number') explicitUsed.add(e.orderNum); });
    const allowDup = Boolean(st.allowDuplicate);
    let fallbackCursor = 1;
    const rbEntries = list.map((entry, idx) => {
      let dispOrder;
      if (typeof entry.orderNum === 'number') {
        dispOrder = entry.orderNum;
      } else if (allowDup) {
        dispOrder = idx + 1;
      } else {
        while (explicitUsed.has(fallbackCursor)) fallbackCursor++;
        dispOrder = fallbackCursor;
        explicitUsed.add(fallbackCursor);
        fallbackCursor++;
      }
      return { entry, dispOrder };
    });
    if (rbEntries.length > 1 && rbEntries.every((x) => typeof x.entry.orderNum === 'number')) {
      rbEntries.sort((a, b) => a.dispOrder - b.dispOrder);
    }

    const itemsHtml = rbEntries.map(({ entry, dispOrder }) => `
      <div class="rb-item">
        <span class="rb-rank">${dispOrder}</span>
        <span class="rb-label" style="background:${entry.color || '#FFD166'}">${escapeHtml(entry.label)}</span>
      </div>
    `).join('');
    el.rbList.innerHTML = itemsHtml;
    el.rbList.scrollTop = el.rbList.scrollHeight;

    if (el.rmBody) {
      const rmItemsHtml = rbEntries.map(({ entry, dispOrder }) => `
        <div class="rm-item">
          <span class="rm-rank">${dispOrder}</span>
          <span class="rm-label" style="background:${entry.color || '#FFD166'}">${escapeHtml(entry.label)}</span>
        </div>
      `).join('');
      const unpickedHtml = (!allowDup && remList.length > 0)
        ? `<div class="rm-unpicked-wrap"><div class="rm-unpicked-title">まだ決まっていない（${remList.length}件）</div><div class="rm-unpicked-chips">${remList.map((p) => `<span class="rm-chip" style="background:${p.color || '#FFD166'}">${escapeHtml(p.label)}</span>`).join('')}</div></div>`
        : '';
      el.rmBody.innerHTML = `<div class="rm-list">${rmItemsHtml}</div>${unpickedHtml}`;
    }

    const modeLabels = {};
    registry.getAll().forEach((m) => { modeLabels[m.id] = m.label; });
    el.historyList.innerHTML = list.slice().reverse().map((entry, idx) => {
      const orderNum = (typeof entry.orderNum === 'number') ? entry.orderNum : (list.length - idx);
      const dt = new Date(entry.timestamp);
      const ts = isNaN(dt.getTime()) ? '' : `${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}:${String(dt.getSeconds()).padStart(2,'0')}`;
      return `
        <div class="history-item">
          <span class="history-order">${orderNum}</span>
          <div class="history-info">
            <span class="history-label-pill" style="background:${entry.color || '#FFD166'}">${escapeHtml(entry.label)}</span>
            <div class="history-meta">${modeLabels[entry.mode] || entry.mode} ・ ${ts}</div>
          </div>
        </div>`;
    }).join('');
  }

  /* QR Modal */
  function getDefaultShareUrl() {
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      return location.href.split('#')[0].split('?')[0];
    }
    return '';
  }
  function drawQr(url) {
    const trimmed = (url || '').trim();
    if (!trimmed) {
      const c = el.qrCanvas.getContext('2d');
      c.fillStyle = '#F4F1EA'; c.fillRect(0, 0, el.qrCanvas.width, el.qrCanvas.height);
      c.fillStyle = '#5C6479'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center';
      c.fillText('URLを入力してください', el.qrCanvas.width / 2, el.qrCanvas.height / 2);
      return;
    }
    const ok = KP.qrcode.renderToCanvas(el.qrCanvas, trimmed, { size: 220, margin: 4 });
    if (!ok) el.qrNote.textContent = 'URLが長すぎるためQRコードを生成できませんでした。';
    else if (location.protocol === 'file:') el.qrNote.textContent = '公開URLを入力するとQRコードが表示されます。';
    else el.qrNote.textContent = 'スマホやタブレットのカメラで読み取ると開けます。';
  }
  function openQrModal() {
    sound.unlock(); sound.click();
    const defUrl = getDefaultShareUrl();
    if (defUrl) el.qrUrlInput.value = defUrl;
    drawQr(el.qrUrlInput.value);
    el.qrModal.hidden = false;
  }

  /* Drawer */
  function openDrawer(tabId) {
    sound.unlock(); sound.click();
    syncFormFromState();
    switchDrawerTab(tabId || 'participants');
    el.drawerBackdrop.hidden = false;
    el.drawer.setAttribute('aria-hidden', 'false');
    global.requestAnimationFrame(() => el.drawer.classList.add('is-open'));
  }
  function closeDrawer() {
    el.drawer.classList.remove('is-open');
    el.drawer.setAttribute('aria-hidden', 'true');
    global.setTimeout(() => { if (!el.drawer.classList.contains('is-open')) el.drawerBackdrop.hidden = true; }, 240);
  }
  function switchDrawerTab(tabId) {
    el.drawerTabs.forEach((t) => {
      const a = t.dataset.tab === tabId;
      t.classList.toggle('is-active', a);
      t.setAttribute('aria-selected', a ? 'true' : 'false');
    });
    document.querySelectorAll('.drawer-panel').forEach((p) => {
      p.classList.toggle('is-active', p.id === 'kp-panel-' + tabId);
    });
  }
  function syncFormFromState() {
    const st = store.getState();
    el.ruleNoDup.classList.toggle('is-active', !st.allowDuplicate);
    el.ruleDup.classList.toggle('is-active', st.allowDuplicate);
    el.settingPopup.classList.toggle('is-on', st.showResultPopup);
    el.settingPopup.textContent = st.showResultPopup ? 'ON' : 'OFF';
    el.settingPopup.setAttribute('aria-checked', st.showResultPopup ? 'true' : 'false');
    syncColorPickerUI();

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

  function confirmToggleRule(targetAllowDup) {
    const st = store.getState();
    if (st.allowDuplicate === targetAllowDup) return;
    const label = targetAllowDup ? '当たった人を外さない' : '当たった人を外す';
    const msg = `「${label}」に切り替えますか？\n（現在の抽選履歴はリセットされます）`;
    if (!global.confirm(msg)) return;
    sound.unlock(); sound.click();
    store.setAllowDuplicate(targetAllowDup, true);
    syncFormFromState();
    toast(`「${label}」に切り替えました（履歴リセット済み）`);
  }

  function syncUI(state, reason) {
    const st = state || store.getState();
    const total = st.participants.length;
    const rem = store.getRemaining().length;

    el.btnSound.classList.toggle('is-off', !st.soundEnabled);
    el.btnSound.querySelector('.icon-slot').innerHTML = st.soundEnabled ? ICONS.soundOn : ICONS.soundOff;

    el.btnPopupToggle.classList.toggle('is-off', !st.showResultPopup);
    el.btnPopupToggle.querySelector('.icon-slot').innerHTML = st.showResultPopup ? ICONS.popupOn : ICONS.popupOff;

    el.btnRuleToggle.textContent = st.allowDuplicate ? '当たった人を外さない' : '当たった人を外す';
    el.btnRuleToggle.classList.toggle('is-dup', st.allowDuplicate);
    el.remainingPill.innerHTML = `残り <strong>${rem}</strong> / ${total}`;
    el.topBadge.textContent = String(rem);

    renderResultsAndHistory();

    if (reason === 'mode' || activeModeId !== st.activeMode) {
      mountMode(st.activeMode);
    } else {
      syncResultsBoardVisibility();
      if (activeModeInstance && typeof activeModeInstance.onStateChange === 'function') {
        activeModeInstance.onStateChange(reason);
      }
    }
  }

  function bindEvents() {
    el.btnSound.addEventListener('click', () => {
      const next = !store.getState().soundEnabled;
      store.setSound(next);
      if (next) { sound.unlock(); sound.click(); }
      toast(next ? '効果音 ON' : '効果音 OFF');
    });

    el.btnPopupToggle.addEventListener('click', () => {
      const next = !store.getState().showResultPopup;
      sound.unlock(); sound.click();
      store.setShowResultPopup(next);
      syncFormFromState();
      toast(next ? '結果ポップアップ ON' : '結果ポップアップ OFF（盤面で強調表示）');
    });

    el.btnResultsToggle.addEventListener('click', () => {
      sound.unlock(); sound.click();
      if (isCompactPortrait()) {
        renderResultsAndHistory();
        if (el.resultsModal) el.resultsModal.hidden = false;
      } else {
        store.setResultsPanelOpen(!store.getState().resultsPanelOpen);
      }
    });

    el.btnRuleToggle.addEventListener('click', () => confirmToggleRule(!store.getState().allowDuplicate));

    el.btnQuickReset.addEventListener('click', () => {
      if (!global.confirm('抽選履歴をリセットして全員を復活させますか？')) return;
      sound.unlock(); sound.click();
      store.resetHistory();
      if (activeModeInstance && typeof activeModeInstance.reset === 'function') activeModeInstance.reset();
      toast('全員を復活させました！');
    });

    el.btnQr.addEventListener('click', openQrModal);
    el.menuQr.addEventListener('click', () => { closeDrawer(); openQrModal(); });
    el.btnFullscreen.addEventListener('click', toggleFullscreen);
    el.menuFullscreen.addEventListener('click', () => { closeDrawer(); toggleFullscreen(); });

    el.btnSettings.addEventListener('click', () => openDrawer('participants'));
    el.drawerClose.addEventListener('click', closeDrawer);
    el.drawerBackdrop.addEventListener('click', closeDrawer);
    el.drawerTabs.forEach((tab) => tab.addEventListener('click', () => { sound.click(); switchDrawerTab(tab.dataset.tab); }));

    el.ruleNoDup.addEventListener('click', () => confirmToggleRule(false));
    el.ruleDup.addEventListener('click', () => confirmToggleRule(true));
    el.settingPopup.addEventListener('click', () => {
      sound.click();
      store.setShowResultPopup(!store.getState().showResultPopup);
      syncFormFromState();
    });
    el.colorCustom.addEventListener('input', () => {
      store.setLabelTextColor(el.colorCustom.value);
      syncColorPickerUI();
    });

    el.inModeRange.addEventListener('click', () => {
      sound.click(); el.inModeRange.classList.add('is-active'); el.inModeText.classList.remove('is-active');
      el.rangeForm.hidden = false; el.textForm.hidden = true;
    });
    el.inModeText.addEventListener('click', () => {
      sound.click(); el.inModeText.classList.add('is-active'); el.inModeRange.classList.remove('is-active');
      el.textForm.hidden = false; el.rangeForm.hidden = true;
    });

    document.querySelectorAll('.mini-chip[data-preset]').forEach((chip) => {
      chip.addEventListener('click', () => {
        sound.click();
        const k = chip.dataset.preset;
        if (k === 'han8') { el.inModeRange.click(); el.rangeStart.value = 1; el.rangeEnd.value = 8; el.rangePrefix.value = ''; el.rangeSuffix.value = '班'; }
        else if (k === 'han12') { el.inModeRange.click(); el.rangeStart.value = 1; el.rangeEnd.value = 12; el.rangePrefix.value = ''; el.rangeSuffix.value = '班'; }
        else if (k === 'num10') { el.inModeRange.click(); el.rangeStart.value = 1; el.rangeEnd.value = 10; el.rangePrefix.value = ''; el.rangeSuffix.value = ''; }
        else if (k === 'num30') { el.inModeRange.click(); el.rangeStart.value = 1; el.rangeEnd.value = 30; el.rangePrefix.value = ''; el.rangeSuffix.value = ''; }
        else if (k === 'lunch') { el.inModeText.click(); el.textInput.value = ['カレーライス', 'ラーメン', 'パスタ', 'ハンバーグ', 'お寿司', 'うどん'].join('\n'); }
      });
    });

    el.applyList.addEventListener('click', () => {
      sound.unlock(); sound.click();
      if (!el.rangeForm.hidden) {
        const cnt = store.applyRange(el.rangeStart.value, el.rangeEnd.value, el.rangePrefix.value, el.rangeSuffix.value);
        toast(`${cnt}件のリストを反映しました`);
        closeDrawer();
      } else {
        const cnt = store.applyText(el.textInput.value);
        if (cnt === 0) { toast('1件以上入力してください'); return; }
        toast(`${cnt}件のリストを反映しました`);
        closeDrawer();
      }
    });

    el.shuffleList.addEventListener('click', () => { sound.shuffle(); store.shuffleParticipants(); toast('並び順をシャッフルしました'); });
    el.btnUndo.addEventListener('click', () => {
      sound.click();
      const u = store.undoLastWin();
      if (u) toast(`「${u.label}」を取り消しました`);
    });
    el.btnResetHist.addEventListener('click', () => {
      if (!global.confirm('抽選履歴をリセットして全員を復活させますか？')) return;
      sound.click(); store.resetHistory(); toast('全員を復活させました！');
    });

    el.menuInstall.addEventListener('click', async () => {
      sound.click();
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice.catch(() => {});
        deferredInstallPrompt = null; updateInstallHint();
      } else if (isIosSafari()) toast('Safari下の「共有」→「ホーム画面に追加」をタップしてください', 3800);
      else if (isStandalone()) toast('すでにインストール済みです');
      else toast('ブラウザ右上のメニューからインストールできます', 3600);
    });

    el.menuCacheClear.addEventListener('click', () => {
      if (!global.confirm('キャッシュを削除して最新バージョンを再読み込みしますか？（参加者リストは残ります）')) return;
      clearCachesAndReload();
    });
    el.menuFactoryReset.addEventListener('click', () => {
      if (!global.confirm('参加者リスト・履歴・設定をすべて初期化しますか？')) return;
      store.clearAllData(); syncFormFromState(); toast('初期状態にリセットしました');
    });

    el.resultNext.addEventListener('click', () => { sound.click(); closeResultModal(); });
    el.doneReset.addEventListener('click', () => {
      sound.click(); el.doneModal.hidden = true; KP.confetti.clear(); store.resetHistory(); toast('全員を復活させました！');
    });
    el.doneClose.addEventListener('click', () => {
      sound.click(); el.doneModal.hidden = true; KP.confetti.clear();
    });

    el.qrUrlInput.addEventListener('input', () => drawQr(el.qrUrlInput.value));
    el.qrCopy.addEventListener('click', () => {
      sound.click();
      const val = el.qrUrlInput.value.trim();
      if (!val) return;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(val).then(() => toast('URLをコピーしました')).catch(() => toast('コピーできませんでした'));
      else { el.qrUrlInput.select(); try { document.execCommand('copy'); toast('URLをコピーしました'); } catch (_) {} }
    });
    el.qrDownload.addEventListener('click', () => {
      sound.click();
      try { const a = document.createElement('a'); a.download = 'kiraripick-qrcode.png'; a.href = el.qrCanvas.toDataURL('image/png'); a.click(); } catch (_) { toast('保存できませんでした'); }
    });

    el.btnInfo.addEventListener('click', () => { sound.unlock(); sound.click(); el.infoModal.hidden = false; });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => { sound.click(); const m = document.getElementById(btn.dataset.closeModal); if (m) m.hidden = true; });
    });
    [el.qrModal, el.infoModal, el.resultsModal].forEach((m) => {
      if (m) m.addEventListener('click', (e) => { if (e.target === m) m.hidden = true; });
    });

    function handleResize() {
      if (resizeTimer) global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(() => {
        syncResultsBoardVisibility();
        if (activeModeInstance && typeof activeModeInstance.resize === 'function') activeModeInstance.resize();
      }, 90);
    }
    global.addEventListener('resize', handleResize, { passive: true });
    global.addEventListener('orientationchange', handleResize, { passive: true });

    document.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        closeOverflowPopover();
        if (el.resultsModal && !el.resultsModal.hidden) el.resultsModal.hidden = true;
        if (!el.qrModal.hidden) el.qrModal.hidden = true;
        if (!el.infoModal.hidden) el.infoModal.hidden = true;
        if (!el.resultModal.hidden) closeResultModal(false);
        if (el.drawer.classList.contains('is-open')) closeDrawer();
      }
    });
  }

  function init() {
    installTouchGuards();
    buildModeNav();
    buildTextColorSwatches();
    updateFullscreenIcon();
    updateInstallHint();
    bindEvents();
    store.subscribe(syncUI);
    syncUI(store.getState(), 'init');
    registerServiceWorker();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
