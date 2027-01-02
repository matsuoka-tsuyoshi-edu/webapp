/* ============================================================
 * KAND app.js — アプリ全体制御
 * ・厳格キャッシュ削除 / Service Worker管理
 * ・縦横自動フィット / 全画面 / PWAインストール (Chrome・iOS)
 * ・誤操作防止（不要なダブルタップ拡大・ピンチ拡大・ジェスチャー防止）
 * ・モーダル / 保存・読込・出力 / 著作権(ⓘ)表示
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  let doc = KAND.loadFromStorage() || KAND.createEmptyDoc();
  const history = new KAND.History(40);
  let zoom = 1;
  let autoFit = true;
  let saveTimer = null;
  let toastTimer = null;
  let deferredPrompt = null;
  let marginGuideVisible = true;
  let marginMm = KAND.getSavedMarginMm ? KAND.getSavedMarginMm() : (KAND.MARGIN_MM || 15);
  let rulerRaf = null;

  const app = {
    get doc() { return doc; },
    set doc(v) { doc = v; },
    getZoom: () => zoom,
    toast: showToast,
    openModal: openModal,
    setMode: setMode,
    fitPaper: fitPaper,
    applyMarginGuide: applyMarginGuide,
    updateCounts: updateCounts,
    scheduleAutoSave: scheduleAutoSave,
    pushHistory: () => {
      history.push(doc);
      updateUndoRedoButtons();
    }
  };

  // ============================================================
  // 厳格キャッシュ削除 & Service Worker 登録
  // ============================================================
  async function purgeAllCaches() {
    if ('caches' in window) {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (e) { /* noop */ }
    }
  }

  function registerStrictSw() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      return;
    }
    navigator.serviceWorker.register('./sw.js?v=' + KAND.APP_VERSION, { updateViaCache: 'none' })
      .then((reg) => {
        if (reg.update) reg.update();
      })
      .catch(() => { /* オフラインやローカルテスト時は無視 */ });
  }

  // PWAインストールイベント捕捉
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });

  // ============================================================
  // 誤操作防止（ピンチ拡大・不要なダブルタップ・ジェスチャー）
  // ============================================================
  function installTouchGuards() {
    // iOS Safari ピンチジェスチャー抑止
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => {
        e.preventDefault();
      }, { passive: false });
    });

    // 2本指ピンチズーム抑止（マルチタッチ）
    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
      }
    }, { passive: false });

    // 入力欄以外でのダブルタップ拡大抑止
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const t = e.target;
      const isInput = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (isInput) return;
      const now = Date.now();
      if (now - lastTouchEnd <= 280) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });

    // ブラウザ標準の右クリックメニューをアプリ全領域で抑止
    // ・入力欄 / ワープロ本文: 「切り取り・コピー・貼り付け・すべて選択」のKAND独自メニュー
    // ・DTP紙面: 編集・整列・グループ・複製・削除のKAND独自メニュー
    document.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const t = e.target;
      const isTextInput = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
      const isWordEd = t && (t.isContentEditable || (t.closest && t.closest('#wordEditor')));
      if (isTextInput || isWordEd) {
        const targetEl = isTextInput ? t : document.getElementById('wordEditor');
        const cellEl = (!isTextInput && t && t.closest) ? t.closest('td, th') : null;
        if (cellEl && KAND.setWordActiveCell) KAND.setWordActiveCell(cellEl);
        openEditContextMenu(e.clientX, e.clientY, targetEl, isTextInput, cellEl);
        return;
      }
      if (doc.meta.mode === 'dtp' && t && t.closest && (t.closest('#dtpLayer') || t.closest('#paper'))) {
        const objEl = t.closest('.dtp-obj');
        if (objEl && objEl.dataset.id) {
          const curIds = KAND.getSelectedDtpIds ? KAND.getSelectedDtpIds() : [];
          if (!curIds.includes(objEl.dataset.id)) {
            KAND.selectDtpObject(objEl.dataset.id);
          }
        }
        openContextMenu(e.clientX, e.clientY);
      } else {
        hideContextMenu();
      }
    });

    // 左クリック・Escapeで独自右クリックメニューを閉じる
    document.addEventListener('pointerdown', (e) => {
      if (e.target && e.target.closest && e.target.closest('#contextMenu')) return;
      hideContextMenu();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hideContextMenu();
    });
    window.addEventListener('resize', hideContextMenu);
  }

  function hideContextMenu() {
    const m = document.getElementById('contextMenu');
    if (m) m.hidden = true;
  }

  function positionContextMenu(menu, clientX, clientY) {
    menu.hidden = false;
    const mr = menu.getBoundingClientRect();
    const x = Math.min(window.innerWidth - mr.width - 8, Math.max(8, clientX));
    const y = Math.min(window.innerHeight - mr.height - 8, Math.max(8, clientY));
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
  }

  // ワープロ本文・入力欄専用の独自右クリックメニュー
  // （切り取り / コピー / 貼り付け / すべて選択 ＋ 書式 ＋ 表行列操作）
  function openEditContextMenu(clientX, clientY, targetEl, isTextInput, cellEl) {
    const menu = document.getElementById('contextMenu');
    if (!menu || !targetEl) return;

    let savedRange = null;
    if (!isTextInput) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) savedRange = sel.getRangeAt(0).cloneRange();
    }

    const getSelText = () => {
      if (isTextInput) {
        const s = targetEl.selectionStart || 0;
        const e = targetEl.selectionEnd || 0;
        return (targetEl.value || '').slice(s, e);
      }
      const sel = window.getSelection();
      return sel ? sel.toString() : '';
    };

    const insertTextAtCursor = (txt) => {
      if (!txt) return;
      targetEl.focus();
      if (isTextInput) {
        const s = targetEl.selectionStart != null ? targetEl.selectionStart : targetEl.value.length;
        const e = targetEl.selectionEnd != null ? targetEl.selectionEnd : s;
        if (typeof targetEl.setRangeText === 'function') {
          targetEl.setRangeText(txt, s, e, 'end');
        } else {
          targetEl.value = targetEl.value.slice(0, s) + txt + targetEl.value.slice(e);
        }
        targetEl.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        document.execCommand('insertText', false, txt);
        targetEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };

    const doCut = async () => {
      const selText = getSelText();
      if (!selText) return;
      targetEl.focus();
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(selText);
          ok = true;
        }
      } catch (e) { /* fallback */ }
      if (ok) {
        if (isTextInput) {
          const s = targetEl.selectionStart || 0;
          const e = targetEl.selectionEnd || 0;
          if (typeof targetEl.setRangeText === 'function') targetEl.setRangeText('', s, e, 'start');
          targetEl.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          document.execCommand('delete');
          targetEl.dispatchEvent(new Event('input', { bubbles: true }));
        }
      } else {
        document.execCommand('cut');
      }
      showToast(KAND.t('toastCut'));
    };

    const doCopy = async () => {
      const selText = getSelText();
      if (!selText) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(selText);
        } else {
          targetEl.focus();
          document.execCommand('copy');
        }
      } catch (e) {
        targetEl.focus();
        document.execCommand('copy');
      }
      showToast(KAND.t('toastCopied'));
    };

    const doPaste = async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const txt = await navigator.clipboard.readText();
          if (txt !== '') {
            insertTextAtCursor(txt);
            return;
          }
        }
      } catch (e) { /* 権限拒否時 */ }
      targetEl.focus();
      const ok = document.execCommand && document.execCommand('paste');
      if (!ok) showToast(KAND.t('toastPasteDenied'));
    };

    const doSelectAll = () => {
      targetEl.focus();
      if (isTextInput && typeof targetEl.select === 'function') {
        targetEl.select();
      } else {
        const range = document.createRange();
        range.selectNodeContents(targetEl);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
    };

    menu.innerHTML = '';
    const title = document.createElement('div');
    title.className = 'ctx-title';
    title.textContent = KAND.t('ctxEditTitle');
    menu.appendChild(title);

    const defs = [
      { label: KAND.t('ctxCut'), fn: doCut },
      { label: KAND.t('ctxCopy'), fn: doCopy },
      { label: KAND.t('ctxPaste'), fn: doPaste },
      { sep: true },
      { label: KAND.t('ctxSelectAll'), fn: doSelectAll }
    ];

    for (const def of defs) {
      if (def.sep) {
        const s = document.createElement('div');
        s.className = 'ctx-sep';
        menu.appendChild(s);
        continue;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ctx-item';
      b.textContent = def.label;
      // 選択範囲・フォーカスが消えないように mousedown/pointerdown で抑止
      b.addEventListener('mousedown', (ev) => ev.preventDefault());
      b.addEventListener('pointerdown', (ev) => ev.preventDefault());
      b.addEventListener('click', () => {
        hideContextMenu();
        def.fn();
      });
      menu.appendChild(b);
    }

    // ワープロ本文上では「書式」セクションを追加
    if (!isTextInput && targetEl.id === 'wordEditor') {
      const sepF = document.createElement('div');
      sepF.className = 'ctx-sep';
      menu.appendChild(sepF);
      const tf = document.createElement('div');
      tf.className = 'ctx-title';
      tf.textContent = KAND.t('ctxFormatTitle');
      menu.appendChild(tf);

      const fmtRow = document.createElement('div');
      fmtRow.className = 'ctx-row';
      [
        { label: 'B', fn: () => { targetEl.focus(); document.execCommand('bold'); targetEl.dispatchEvent(new Event('input', { bubbles: true })); } },
        { label: 'U', fn: () => { targetEl.focus(); document.execCommand('underline'); targetEl.dispatchEvent(new Event('input', { bubbles: true })); } },
        { label: '赤', fn: () => { targetEl.focus(); document.execCommand('foreColor', false, '#dc2626'); targetEl.dispatchEvent(new Event('input', { bubbles: true })); } }
      ].forEach((d) => {
        const mb = document.createElement('button');
        mb.type = 'button';
        mb.className = 'ctx-mini-btn';
        mb.textContent = d.label;
        mb.addEventListener('mousedown', (ev) => ev.preventDefault());
        mb.addEventListener('pointerdown', (ev) => ev.preventDefault());
        mb.addEventListener('click', () => { hideContextMenu(); d.fn(); });
        fmtRow.appendChild(mb);
      });
      menu.appendChild(fmtRow);

      const selBtn = document.createElement('button');
      selBtn.type = 'button';
      selBtn.className = 'ctx-item';
      selBtn.textContent = KAND.t('ctxFmtSel');
      selBtn.addEventListener('mousedown', (ev) => ev.preventDefault());
      selBtn.addEventListener('pointerdown', (ev) => ev.preventDefault());
      selBtn.addEventListener('click', () => {
        hideContextMenu();
        if (KAND.openWordSelectionStyleModal) KAND.openWordSelectionStyleModal(savedRange);
      });
      menu.appendChild(selBtn);
    }

    // 表セル上では「表編集」セクションを追加
    if (cellEl && KAND.wordTableAction) {
      const sepT = document.createElement('div');
      sepT.className = 'ctx-sep';
      menu.appendChild(sepT);
      const tt = document.createElement('div');
      tt.className = 'ctx-title';
      tt.textContent = KAND.t('tblBarTitle');
      menu.appendChild(tt);

      const tActions = [
        { label: KAND.t('tblAddCol'), act: 'addColRight' },
        { label: KAND.t('tblAddRow'), act: 'addRowBelow' },
        { label: KAND.t('tblDelCol'), act: 'delCol', danger: true },
        { label: KAND.t('tblDelRow'), act: 'delRow', danger: true }
      ];
      for (const ta of tActions) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.className = 'ctx-item' + (ta.danger ? ' is-danger' : '');
        tb.textContent = ta.label;
        tb.addEventListener('mousedown', (ev) => ev.preventDefault());
        tb.addEventListener('pointerdown', (ev) => ev.preventDefault());
        tb.addEventListener('click', () => {
          hideContextMenu();
          KAND.wordTableAction(ta.act, cellEl);
        });
        menu.appendChild(tb);
      }
    }

    positionContextMenu(menu, clientX, clientY);
  }

  function openContextMenu(clientX, clientY) {
    const menu = document.getElementById('contextMenu');
    if (!menu) return;
    const objs = KAND.getSelectedDtpObjects ? KAND.getSelectedDtpObjects() : [];
    const items = [];

    const addBtn = (label, fn, isDanger) => {
      items.push({ type: 'btn', label, fn, isDanger });
    };
    const addSep = () => items.push({ type: 'sep' });
    const addTitle = (text) => items.push({ type: 'title', text });
    const addMiniRow = (defs) => items.push({ type: 'row', defs });

    if (objs.length >= 2) {
      addTitle(objs.length + KAND.t('multiCount'));
      addMiniRow([
        { label: KAND.t('alignLeft'), fn: () => KAND.alignSelected('left') },
        { label: KAND.t('alignCenterX'), fn: () => KAND.alignSelected('centerX') },
        { label: KAND.t('alignRight'), fn: () => KAND.alignSelected('right') }
      ]);
      addMiniRow([
        { label: KAND.t('alignTop'), fn: () => KAND.alignSelected('top') },
        { label: KAND.t('alignCenterY'), fn: () => KAND.alignSelected('centerY') },
        { label: KAND.t('alignBottom'), fn: () => KAND.alignSelected('bottom') }
      ]);
      addMiniRow([
        { label: KAND.t('distH'), fn: () => KAND.distributeSelected('horizontal') },
        { label: KAND.t('distV'), fn: () => KAND.distributeSelected('vertical') },
        { label: KAND.t('group'), fn: () => KAND.groupSelected() }
      ]);
      if (objs.some((o) => !!o.groupId)) addBtn(KAND.t('ungroup'), () => KAND.ungroupSelected());
      addSep();
      addBtn(KAND.t('front'), () => KAND.reorderSelectedDtpObject('front'));
      addBtn(KAND.t('back'), () => KAND.reorderSelectedDtpObject('back'));
      addBtn(KAND.t('duplicate'), () => KAND.duplicateSelectedDtpObject());
      addBtn(KAND.t('delete'), () => KAND.deleteSelectedDtpObject(), true);
    } else if (objs.length === 1) {
      const o = objs[0];
      if (o.type === 'text') addBtn(KAND.t('editText'), () => KAND.editSelectedDtpObject());
      else if (o.type === 'wordart') addBtn(KAND.t('editWordArt'), () => KAND.editSelectedDtpObject());
      else if (o.type === 'image') addBtn(KAND.t('editImage'), () => KAND.editSelectedDtpObject());
      else if (o.type === 'shape' && o.data.shape !== 'line') {
        if (o.data.fillImage) {
          addBtn(KAND.t('frameImgEdit'), () => KAND.openShapeImageEditor(o.id));
          addBtn(KAND.t('frameImgRemove'), () => KAND.removeShapeImage(o.id), true);
        } else {
          addBtn(KAND.t('frameImgAdd'), () => KAND.triggerShapeImagePick(o.id));
        }
      }
      if (o.groupId) addBtn(KAND.t('ungroup'), () => KAND.ungroupSelected());
      addSep();
      addBtn(KAND.t('front'), () => KAND.reorderSelectedDtpObject('front'));
      addBtn(KAND.t('back'), () => KAND.reorderSelectedDtpObject('back'));
      addBtn(KAND.t('duplicate'), () => KAND.duplicateSelectedDtpObject());
      addBtn(KAND.t('delete'), () => KAND.deleteSelectedDtpObject(), true);
    } else {
      addTitle(KAND.t('ctxEmpty'));
      addBtn(KAND.t('addH'), () => KAND.addDtpText('horizontal-tb'));
      addBtn(KAND.t('addV'), () => KAND.addDtpText('vertical-rl'));
      addBtn(KAND.t('addWa'), () => KAND.addDtpWordArt());
      addBtn(KAND.t('addImg'), () => KAND.triggerDtpImagePick());
      addSep();
      addBtn(KAND.t('grid') + ':' + (KAND.isGridVisible() ? 'OFF' : 'ON'), () => KAND.setGridVisible(!KAND.isGridVisible()));
      addBtn(KAND.t('marginGuide') + ':' + (KAND.isMarginGuideVisible() ? 'OFF' : 'ON'), () => KAND.setMarginGuideVisible(!KAND.isMarginGuideVisible()));
      if (KAND.getCardFocus && KAND.getCardFocus()) {
        addSep();
        addBtn(KAND.t('cardBackToList'), () => KAND.exitCardFocus());
      } else if (doc.cardLayout && doc.cardLayout.enabled && KAND.hitTestCardCell) {
        const paperRect = document.getElementById('paper').getBoundingClientRect();
        const px = (clientX - paperRect.left) / (zoom || 1);
        const py = (clientY - paperRect.top) / (zoom || 1);
        const hit = KAND.hitTestCardCell(doc, px, py);
        if (hit) {
          addSep();
          addBtn(KAND.t('cardEditSingle') + ' (#' + hit.index + ')', () => KAND.enterCardFocus(hit.r, hit.c));
        }
      }
    }

    menu.innerHTML = '';
    for (const it of items) {
      if (it.type === 'sep') {
        const d = document.createElement('div');
        d.className = 'ctx-sep';
        menu.appendChild(d);
      } else if (it.type === 'title') {
        const d = document.createElement('div');
        d.className = 'ctx-title';
        d.textContent = it.text;
        menu.appendChild(d);
      } else if (it.type === 'row') {
        const r = document.createElement('div');
        r.className = 'ctx-row';
        for (const def of it.defs) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ctx-mini-btn';
          b.textContent = def.label;
          b.onclick = () => { hideContextMenu(); def.fn(); };
          r.appendChild(b);
        }
        menu.appendChild(r);
      } else {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ctx-item' + (it.isDanger ? ' is-danger' : '');
        b.textContent = it.label;
        b.onclick = () => { hideContextMenu(); it.fn(); };
        menu.appendChild(b);
      }
    }

    positionContextMenu(menu, clientX, clientY);
  }

  // ============================================================
  // トースト・モーダル
  // ============================================================
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  function openModal(opts) {
    const overlay = document.getElementById('modalOverlay');
    const titleEl = document.getElementById('modalTitle');
    const bodyEl = document.getElementById('modalBody');
    const footerEl = document.getElementById('modalFooter');
    const closeBtn = document.getElementById('modalClose');

    titleEl.textContent = opts.title || '';
    bodyEl.innerHTML = opts.bodyHtml || '';
    footerEl.innerHTML = opts.footerHtml || '';
    overlay.hidden = false;

    const close = () => { overlay.hidden = true; };
    closeBtn.onclick = close;
    overlay.onclick = (e) => { if (e.target === overlay) close(); };

    if (typeof opts.onMount === 'function') {
      opts.onMount(bodyEl, footerEl, close);
    }
  }

  // ============================================================
  // 表記モード（標準漢字 / かな多め）即時適用
  // ============================================================
  function applyLang() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = KAND.t(el.dataset.i18n);
    });
    const ed = document.getElementById('wordEditor');
    if (ed) ed.setAttribute('data-placeholder', KAND.t('wordPlaceholder'));

    const langBtn = document.getElementById('btnLangToggle');
    if (langBtn) {
      langBtn.textContent = KAND.t('langBtnLabel');
      langBtn.title = KAND.t('langBtnTitle');
    }

    document.getElementById('statusPaper').textContent = KAND.paperLabel(doc.meta.orientation);
    KAND.setSnapEnabled(KAND.isSnapEnabled());
    KAND.refreshSubPalette();
    updateCounts();

    const saveEl = document.getElementById('statusSave');
    if (saveEl) saveEl.textContent = KAND.t('saveOk');
  }

  function toggleLang() {
    KAND.setLang(KAND.getLang() === 'easy' ? 'standard' : 'easy');
    applyLang();
    showToast(KAND.t('toastLangChanged'));
  }

  // ============================================================
  // 自動保存 / Undo / Redo / 文字数
  // ============================================================
  function scheduleAutoSave() {
    const saveEl = document.getElementById('statusSave');
    if (saveEl) saveEl.textContent = KAND.t('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const res = KAND.saveToStorage(doc);
      if (saveEl) {
        saveEl.textContent = res.ok ? KAND.t('saveOk') : KAND.t('saveWarn');
        saveEl.style.color = res.ok ? '#86efac' : '#fca5a5';
      }
    }, 350);
  }

  function updateUndoRedoButtons() {
    document.getElementById('btnUndo').disabled = !history.canUndo();
    document.getElementById('btnRedo').disabled = !history.canRedo();
  }

  function updateCounts() {
    if (doc.meta.mode === 'genkou' && KAND.getGenkouCharCount) {
      const info = KAND.getGenkouCharCount(doc);
      const el = document.getElementById('statusCount');
      if (el) el.textContent = info.chars + KAND.t('unitChar') + '（' + info.pages + KAND.t('unitPage') + '）';
      return;
    }
    const count = doc.meta.mode === 'dtp'
      ? KAND.getDtpCharCount(doc)
      : KAND.getWordCharCount();
    const pages = (count / 400).toFixed(1);
    const el = document.getElementById('statusCount');
    if (el) el.textContent = count + KAND.t('unitChar') + '（' + pages + KAND.t('unitPage') + '）';
  }

  // ============================================================
  // モード / 用紙向き / 拡大率 / ルーラー
  // ============================================================
  function setMode(mode) {
    if (mode !== 'dtp' && KAND.getCardFocus && KAND.getCardFocus()) {
      KAND.exitCardFocus();
    }
    const m = (mode === 'dtp' || mode === 'genkou') ? mode : 'word';
    doc.meta.mode = m;
    const isDtp = m === 'dtp';
    const isGenkou = m === 'genkou';
    const isWord = m === 'word';

    document.body.classList.toggle('mode-dtp', isDtp);
    document.body.classList.toggle('mode-genkou', isGenkou);
    document.getElementById('btnModeWord').classList.toggle('is-active', isWord);
    document.getElementById('btnModeGenkou').classList.toggle('is-active', isGenkou);
    document.getElementById('btnModeDtp').classList.toggle('is-active', isDtp);
    document.getElementById('wordToolbar').hidden = !isWord;
    document.getElementById('wordLayer').hidden = !isWord;
    if (!isWord) {
      document.body.classList.remove('word-draw-mode');
      const wdb = document.getElementById('wordDrawBar');
      if (wdb) wdb.hidden = true;
      const wih = document.getElementById('wordImgHandles');
      if (wih) wih.hidden = true;
      const wtb = document.getElementById('wordTableBar');
      if (wtb) wtb.hidden = true;
    }
    document.getElementById('genkouWorkspace').hidden = !isGenkou;
    document.getElementById('dtpLayer').hidden = !isDtp;
    document.getElementById('mainPalette').hidden = !isDtp;
    document.getElementById('subPalette').hidden = !isDtp;
    document.getElementById('pasteboard').hidden = isGenkou;
    document.querySelectorAll('.dtp-only').forEach((el) => { el.hidden = !isDtp; });
    document.querySelectorAll('.zoom-ctrl').forEach((el) => { el.hidden = isGenkou; });
    applyMarginGuide();

    if (isDtp) {
      KAND.renderDtpMode(doc);
      if (KAND.renderCardOverlay) KAND.renderCardOverlay(doc);
      KAND.refreshSubPalette();
    } else if (isGenkou) {
      if (KAND.renderCardOverlay) KAND.renderCardOverlay(doc);
      KAND.renderGenkouMode(doc);
    } else {
      if (KAND.renderCardOverlay) KAND.renderCardOverlay(doc);
      KAND.renderWordMode(doc);
    }

    if (!isGenkou) {
      fitPaper();
      scheduleRulers();
    }
    updateCounts();
    scheduleAutoSave();
  }

  function applyMarginGuide() {
    const mg = document.getElementById('paperMarginGuide');
    const btn = document.getElementById('btnMarginToggle');
    const inCardFocus = !!(KAND.getCardFocus && KAND.getCardFocus());
    const show = doc.meta.mode === 'dtp' && marginGuideVisible && !inCardFocus;
    if (mg) {
      mg.hidden = !show;
      const mPx = Math.round(marginMm * KAND.PX_PER_MM);
      mg.style.inset = mPx + 'px';
    }
    if (btn) btn.classList.toggle('is-on', marginGuideVisible);
  }

  KAND.getMarginMm = function () {
    return marginMm;
  };

  KAND.setMarginMm = function (mm, silent) {
    marginMm = Math.max(0, Math.min(35, Math.round(Number(mm) || 0)));
    if (!silent && KAND.saveMarginMm) KAND.saveMarginMm(marginMm);
    applyMarginGuide();
  };

  KAND.isMarginGuideVisible = function () {
    return marginGuideVisible;
  };

  KAND.setMarginGuideVisible = function (v) {
    marginGuideVisible = !!v;
    applyMarginGuide();
    KAND.refreshSubPalette();
  };

  function applyPaperOrientation() {
    const ori = doc.meta.orientation === 'landscape' ? 'landscape' : 'portrait';
    const paper = document.getElementById('paper');
    paper.classList.toggle('paper-portrait', ori === 'portrait');
    paper.classList.toggle('paper-landscape', ori === 'landscape');
    paper.dataset.orientation = ori;
    document.getElementById('statusPaper').textContent = KAND.paperLabel(ori);
    fitPaper();
    scheduleRulers();
  }

  function setZoom(z, isAuto) {
    zoom = Math.max(0.25, Math.min(2.5, z));
    autoFit = !!isAuto;
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(doc) : KAND.PAPER[doc.meta.orientation || 'portrait'];
    const paper = document.getElementById('paper');
    const box = document.getElementById('paperScaleBox');
    paper.style.transform = 'scale(' + zoom + ')';
    box.style.width = Math.round(p.w * zoom) + 'px';
    box.style.height = Math.round(p.h * zoom) + 'px';
    document.getElementById('statusZoom').textContent = Math.round(zoom * 100) + '%';
    scheduleRulers();
  }

  function fitPaper() {
    const pb = document.getElementById('pasteboard');
    if (!pb) return;
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(doc) : KAND.PAPER[doc.meta.orientation || 'portrait'];
    const padX = window.innerWidth <= 680 ? 20 : 60;
    const padY = (doc.meta.mode === 'dtp' && window.innerWidth <= 680) ? 170 : (p.isCard ? 110 : 40);
    const availW = Math.max(160, pb.clientWidth - padX);
    const availH = Math.max(160, pb.clientHeight - padY);
    const maxCap = p.isCard ? 1.85 : 1.15;
    const fit = Math.min(availW / p.w, availH / p.h, maxCap);
    setZoom(Math.round(fit * 100) / 100, true);
  }

  function fitWidth() {
    const pb = document.getElementById('pasteboard');
    if (!pb) return;
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(doc) : KAND.PAPER[doc.meta.orientation || 'portrait'];
    const padX = window.innerWidth <= 680 ? 20 : 48;
    const availW = Math.max(160, pb.clientWidth - padX);
    const z = Math.min(2.5, Math.max(0.25, availW / p.w));
    setZoom(Math.round(z * 100) / 100, false);
  }

  function scheduleRulers() {
    if (rulerRaf) cancelAnimationFrame(rulerRaf);
    rulerRaf = requestAnimationFrame(() => {
      rulerRaf = null;
      renderRulers();
    });
  }

  function renderRulers() {
    const rt = document.getElementById('rulerTop');
    const rl = document.getElementById('rulerLeft');
    const paper = document.getElementById('paper');
    if (!rt || !rl || !paper || doc.meta.mode !== 'dtp') return;

    const rtRect = rt.getBoundingClientRect();
    const rlRect = rl.getBoundingClientRect();
    const pRect = paper.getBoundingClientRect();
    if (pRect.width <= 0 || pRect.height <= 0) return;

    const ap = KAND.getActivePaperSize ? KAND.getActivePaperSize(doc) : KAND.PAPER[doc.meta.orientation || 'portrait'];
    const pxPerMmBase = KAND.PX_PER_MM || (794 / 210);
    const wMm = ap.isCard ? Math.round(ap.w / pxPerMmBase) : (doc.meta.orientation === 'landscape' ? 297 : 210);
    const hMm = ap.isCard ? Math.round(ap.h / pxPerMmBase) : (doc.meta.orientation === 'landscape' ? 210 : 297);
    const startX = pRect.left - rtRect.left;
    const startY = pRect.top - rlRect.top;
    const pxPerMmX = pRect.width / wMm;
    const pxPerMmY = pRect.height / hMm;
    const show5mm = pxPerMmX >= 2.6;
    const majorStep = pxPerMmX >= 1.8 ? 50 : 50;

    // 上ルーラー（用紙の左端 0mm 〜 右端 wMm）
    let hHtml = '<div class="ruler-paper-band-h" style="left:' + startX.toFixed(1) +
      'px;width:' + pRect.width.toFixed(1) + 'px;">';
    for (let mm = 0; mm <= wMm; mm += (show5mm ? 5 : 10)) {
      const x = mm * pxPerMmX;
      const isMajor = mm % majorStep === 0;
      const isTen = mm % 10 === 0;
      const tickH = isMajor ? 12 : (isTen ? 7 : 4);
      const label = (isMajor && mm < wMm - 8) ? '<span style="padding-left:2px;">' + mm + '</span>' : '';
      hHtml += '<span class="ruler-tick-h" style="left:' + x.toFixed(1) + 'px;height:' + tickH + 'px;">' + label + '</span>';
    }
    // 終端ラベル（右端の210 / 297）
    hHtml += '<span class="ruler-tick-h" style="left:' + pRect.width.toFixed(1) + 'px;height:12px;border-left:none;"></span>';
    hHtml += '<span style="position:absolute;right:3px;top:1px;font-size:8px;color:#0284c7;font-weight:700;line-height:1;">' + wMm + '</span>';
    hHtml += '</div>';
    rt.innerHTML = hHtml;

    // 左ルーラー（用紙の上端 0mm 〜 下端 hMm）
    let vHtml = '<div class="ruler-paper-band-v" style="top:' + startY.toFixed(1) +
      'px;height:' + pRect.height.toFixed(1) + 'px;">';
    for (let mm = 0; mm <= hMm; mm += (show5mm ? 5 : 10)) {
      const y = mm * pxPerMmY;
      const isMajor = mm % majorStep === 0;
      const isTen = mm % 10 === 0;
      const tickW = isMajor ? 13 : (isTen ? 7 : 4);
      const label = (isMajor && mm < hMm - 10)
        ? '<span style="display:block;padding-top:1px;font-size:7px;">' + mm + '</span>'
        : '';
      vHtml += '<span class="ruler-tick-v" style="top:' + y.toFixed(1) + 'px;width:' + tickW + 'px;">' + label + '</span>';
    }
    vHtml += '<span style="position:absolute;right:1px;bottom:2px;font-size:7px;color:#0284c7;font-weight:700;line-height:1;">' + hMm + '</span>';
    vHtml += '</div>';
    rl.innerHTML = vHtml;
  }

  function renderAllFromDoc() {
    document.getElementById('docTitle').value = doc.meta.title || 'あたらしい文書';
    applyPaperOrientation();
    setMode(doc.meta.mode || 'word');
  }

  // ============================================================
  // モーダル：テンプレート
  // ============================================================
  function openTemplateModal() {
    const cards = KAND.TEMPLATES.map((t) => {
      const nm = KAND.t('tpl_' + t.id + '_name');
      const ds = KAND.t('tpl_' + t.id + '_desc');
      return '<button type="button" class="menu-card" data-tpl="' + t.id + '">' +
        '<strong>' + KAND.escapeHtml(nm) + '</strong>' +
        '<span>' + KAND.escapeHtml(ds) + '</span></button>';
    }).join('');

    openModal({
      title: KAND.t('tplTitle'),
      bodyHtml:
        '<p class="sub-hint">' + KAND.t('tplLead') + '</p>' +
        '<div class="menu-grid">' + cards + '</div>' +
        '<button type="button" class="btn btn-danger" id="btnNewBlank" style="width:100%;">' + KAND.t('tplBlank') + '</button>',
      footerHtml: '<button type="button" class="btn" id="tplClose">' + KAND.t('close') + '</button>',
      onMount: (body, footer, close) => {
        body.querySelectorAll('[data-tpl]').forEach((b) => {
          b.onclick = () => {
            const tpl = KAND.TEMPLATES.find((t) => t.id === b.dataset.tpl);
            if (!tpl) return;
            const nm = KAND.t('tpl_' + tpl.id + '_name');
            doc = {
              meta: {
                title: tpl.title,
                mode: tpl.mode,
                paperSize: 'A4',
                orientation: tpl.orientation,
                version: KAND.APP_VERSION,
                updatedAt: new Date().toISOString()
              },
              wordHtml: tpl.wordHtml,
              objects: JSON.parse(JSON.stringify(tpl.objects))
            };
            history.reset(doc);
            renderAllFromDoc();
            updateUndoRedoButtons();
            scheduleAutoSave();
            showToast('「' + nm + '」' + KAND.t('toastOpened'));
            close();
          };
        });
        body.querySelector('#btnNewBlank').onclick = () => {
          doc = KAND.createEmptyDoc();
          history.reset(doc);
          renderAllFromDoc();
          updateUndoRedoButtons();
          scheduleAutoSave();
          showToast(KAND.t('toastBlank'));
          close();
        };
        footer.querySelector('#tplClose').onclick = close;
      }
    });
  }

  // ============================================================
  // モーダル：保存・読み込み・印刷・共有
  // ============================================================
  function openFileMenuModal() {
    const installCard = deferredPrompt
      ? '<button type="button" class="menu-card" id="fmInstall" style="border-color:#0284c7;background:#e0f2fe;">' +
        '<strong>' + KAND.t('fmInstallTitle') + '</strong><span>' + KAND.t('fmInstallDesc') + '</span></button>'
      : '';

    openModal({
      title: KAND.t('fmTitle'),
      bodyHtml:
        '<div class="menu-grid">' +
        '<button type="button" class="menu-card" id="fmPrint"><strong>' + KAND.t('fmPrintTitle') + '</strong><span>' + KAND.t('fmPrintDesc') + '</span></button>' +
        '<button type="button" class="menu-card" id="fmShare"><strong>' + KAND.t('fmShareTitle') + '</strong><span>' + KAND.t('fmShareDesc') + '</span></button>' +
        '<button type="button" class="menu-card" id="fmDocxOut"><strong>' + KAND.t('fmDocxOutTitle') + '</strong><span>' + KAND.t('fmDocxOutDesc') + '</span></button>' +
        '<button type="button" class="menu-card" id="fmDocxIn"><strong>' + KAND.t('fmDocxInTitle') + '</strong><span>' + KAND.t('fmDocxInDesc') + '</span></button>' +
        '<button type="button" class="menu-card" id="fmJsonOut"><strong>' + KAND.t('fmJsonOutTitle') + '</strong><span>' + KAND.t('fmJsonOutDesc') + '</span></button>' +
        '<button type="button" class="menu-card" id="fmJsonIn"><strong>' + KAND.t('fmJsonInTitle') + '</strong><span>' + KAND.t('fmJsonInDesc') + '</span></button>' +
        '<button type="button" class="menu-card" id="fmTemplate"><strong>' + KAND.t('fmTplTitle') + '</strong><span>' + KAND.t('fmTplDesc') + '</span></button>' +
        '<button type="button" class="menu-card" id="fmLangToggle"><strong>' + KAND.t('fmLangTitle') + '</strong><span>' + KAND.t('fmLangDesc') + '</span></button>' +
        installCard +
        '<button type="button" class="menu-card" id="fmClearCache"><strong>' + KAND.t('fmCacheTitle') + '</strong><span>' + KAND.t('fmCacheDesc') + '</span></button>' +
        '</div>' +
        '<p class="sub-hint">' + KAND.t('fmNote') + '</p>',
      footerHtml: '<button type="button" class="btn" id="fmClose">' + KAND.t('close') + '</button>',
      onMount: (body, footer, close) => {
        footer.querySelector('#fmClose').onclick = close;

        body.querySelector('#fmPrint').onclick = async () => {
          close();
          if (KAND.getCardFocus && KAND.getCardFocus()) KAND.exitCardFocus();
          showToast(KAND.t('toastPrinting'));
          await KAND.printPaper(doc);
        };
        body.querySelector('#fmShare').onclick = async () => {
          close();
          if (KAND.getCardFocus && KAND.getCardFocus()) KAND.exitCardFocus();
          showToast(KAND.t('toastMakingPng'));
          try {
            const res = await KAND.shareOrDownloadImage(doc);
            if (res.method === 'download') showToast(KAND.t('toastPngSaved'));
            else if (res.method === 'share') showToast(KAND.t('toastShared'));
          } catch (e) {
            showToast(KAND.t('toastPngFail'));
          }
        };
        body.querySelector('#fmDocxOut').onclick = () => {
          try {
            const norm = KAND.getNormalizedDoc ? KAND.getNormalizedDoc(doc) : doc;
            const blob = KAND.exportDocx(norm);
            KAND.downloadBlob(blob, KAND.safeFileName(norm.meta.title, 'docx'));
            showToast(KAND.t('toastDocxSaved'));
            close();
          } catch (e) {
            showToast(KAND.t('toastDocxFail'));
          }
        };
        body.querySelector('#fmDocxIn').onclick = () => {
          close();
          const inp = document.getElementById('inputDocx');
          inp.value = '';
          inp.click();
        };
        body.querySelector('#fmJsonOut').onclick = () => {
          const norm = KAND.getNormalizedDoc ? KAND.getNormalizedDoc(doc) : doc;
          KAND.exportJson(norm);
          showToast(KAND.t('toastJsonSaved'));
          close();
        };
        body.querySelector('#fmJsonIn').onclick = () => {
          close();
          const inp = document.getElementById('inputJson');
          inp.value = '';
          inp.click();
        };
        body.querySelector('#fmTemplate').onclick = () => {
          close();
          openTemplateModal();
        };
        body.querySelector('#fmLangToggle').onclick = () => {
          toggleLang();
          close();
        };
        const instBtn = body.querySelector('#fmInstall');
        if (instBtn && deferredPrompt) {
          instBtn.onclick = async () => {
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
            deferredPrompt = null;
            close();
          };
        }
        body.querySelector('#fmClearCache').onclick = async () => {
          await purgeAllCaches();
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.update()));
          }
          const url = new URL(location.href);
          url.searchParams.set('nocache', Date.now().toString());
          location.replace(url.toString());
        };
      }
    });
  }

  // ============================================================
  // モーダル：全画面表示 / iOSホーム画面追加ガイド
  // ============================================================
  function handleFullscreen() {
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (isFs) {
      if (document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      return;
    }
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => openIosFullscreenGuide());
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else {
      openIosFullscreenGuide();
    }
  }

  function openIosFullscreenGuide() {
    openModal({
      title: KAND.t('iosFsTitle'),
      bodyHtml:
        '<p>iPad / iPhone の Safari では、<strong>ホーム画面に追加</strong>すると、アドレスバーが消えて広い全画面で使えます。</p>' +
        '<ol style="padding-left:20px;">' +
        '<li>画面の<strong>共有ボタン（□に↑）</strong>をタップ</li>' +
        '<li><strong>「ホーム画面に追加」</strong>を選択</li>' +
        '<li>右上の<strong>「追加」</strong>をタップ</li>' +
        '</ol>' +
        '<p class="sub-hint">次回からはホーム画面の「KAND」アイコンから全画面で開けます。</p>',
      footerHtml: '<button type="button" class="btn btn-primary" id="iosOk">' + KAND.t('okGotIt') + '</button>',
      onMount: (_, footer, close) => {
        footer.querySelector('#iosOk').onclick = close;
      }
    });
  }

  // ============================================================
  // モーダル：著作権・MITライセンス表示 (ⓘボタン)
  // ============================================================
  function openInfoModal() {
    openModal({
      title: KAND.t('infoTitle'),
      bodyHtml:
        '<p style="margin-top:0;"><strong>' + KAND.APP_NAME + '</strong> — ' + KAND.APP_SUBTITLE +
        '<br>バージョン：<code>v' + KAND.APP_VERSION + '</code>（ビルド：' + KAND.BUILD_DATE + '）</p>' +
        '<p>本アプリは <strong>MITライセンス</strong> のもとで公開されています。</p>' +
        '<p><strong>使用している外部ライブラリ・部品：</strong>なし（100% 独自の HTML5 / CSS3 / Vanilla JavaScript 構成です）。</p>' +
        '<pre class="license-pre">' + KAND.escapeHtml(KAND.LICENSE_TEXT) + '</pre>',
      footerHtml: '<button type="button" class="btn btn-primary" id="infoClose">' + KAND.t('close') + '</button>',
      onMount: (_, footer, close) => {
        footer.querySelector('#infoClose').onclick = close;
      }
    });
  }

  // ============================================================
  // 初期化
  // ============================================================
  function init() {
    purgeAllCaches();
    registerStrictSw();
    installTouchGuards();

    KAND.initWordMode(app);
    KAND.initGenkouMode(app);
    KAND.initDtpMode(app);
    if (KAND.initCardMaker) KAND.initCardMaker(app);
    KAND.initPalettes(app);

    // タイトル変更
    const titleInput = document.getElementById('docTitle');
    titleInput.addEventListener('input', () => {
      doc.meta.title = titleInput.value;
      scheduleAutoSave();
    });

    // モード切替
    document.getElementById('btnModeWord').addEventListener('click', () => setMode('word'));
    document.getElementById('btnModeGenkou').addEventListener('click', () => setMode('genkou'));
    document.getElementById('btnModeDtp').addEventListener('click', () => setMode('dtp'));

    // Undo / Redo
    document.getElementById('btnUndo').addEventListener('click', () => {
      const prev = history.undo();
      if (!prev) return;
      doc = prev;
      renderAllFromDoc();
      updateUndoRedoButtons();
      scheduleAutoSave();
    });
    document.getElementById('btnRedo').addEventListener('click', () => {
      const next = history.redo();
      if (!next) return;
      doc = next;
      renderAllFromDoc();
      updateUndoRedoButtons();
      scheduleAutoSave();
    });

    // ショートカット Undo/Redo
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        if (document.activeElement && document.activeElement.id === 'wordEditor') return;
        e.preventDefault();
        document.getElementById('btnUndo').click();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        if (document.activeElement && document.activeElement.id === 'wordEditor') return;
        e.preventDefault();
        document.getElementById('btnRedo').click();
      }
    });

    // 各ボタン
    document.getElementById('btnTemplate').addEventListener('click', openTemplateModal);
    document.getElementById('btnFileMenu').addEventListener('click', openFileMenuModal);
    document.getElementById('btnFullscreen').addEventListener('click', handleFullscreen);
    document.getElementById('btnLangToggle').addEventListener('click', toggleLang);
    document.getElementById('btnInfo').addEventListener('click', openInfoModal);

    // 紙の向き切替
    document.getElementById('btnRotatePaper').addEventListener('click', () => {
      doc.meta.orientation = doc.meta.orientation === 'landscape' ? 'portrait' : 'landscape';
      applyPaperOrientation();
      if (KAND.renderCardOverlay) KAND.renderCardOverlay(doc);
      history.push(doc);
      updateUndoRedoButtons();
      scheduleAutoSave();
    });

    // ズーム
    document.getElementById('btnZoomOut').addEventListener('click', () => setZoom(zoom - 0.1, false));
    document.getElementById('btnZoomIn').addEventListener('click', () => setZoom(zoom + 0.1, false));
    document.getElementById('btnZoomFit').addEventListener('click', fitPaper);
    document.getElementById('btnZoomWidth').addEventListener('click', fitWidth);
    document.getElementById('btnZoomAll').addEventListener('click', fitPaper);

    // 余白ガイド線トグル
    const btnMargin = document.getElementById('btnMarginToggle');
    if (btnMargin) {
      btnMargin.addEventListener('click', () => {
        KAND.setMarginGuideVisible(!marginGuideVisible);
      });
    }

    // ペーストボードスクロール時にルーラーを用紙端に追従
    const pasteboard = document.getElementById('pasteboard');
    if (pasteboard) {
      pasteboard.addEventListener('scroll', scheduleRulers, { passive: true });
    }

    // .docx 読み込み
    const inputDocx = document.getElementById('inputDocx');
    inputDocx.addEventListener('change', async () => {
      const file = inputDocx.files && inputDocx.files[0];
      if (!file) return;
      try {
        showToast(KAND.t('toastDocxLoading'));
        const html = await KAND.importDocx(file);
        doc.meta.title = file.name.replace(/\.docx$/i, '');
        doc.meta.mode = 'word';
        doc.wordHtml = html;
        history.reset(doc);
        renderAllFromDoc();
        updateUndoRedoButtons();
        scheduleAutoSave();
        showToast(KAND.t('toastDocxLoaded'));
      } catch (err) {
        showToast((err && err.message) || KAND.t('toastJsonFail'));
      }
    });

    // JSON 読み込み
    const inputJson = document.getElementById('inputJson');
    inputJson.addEventListener('change', async () => {
      const file = inputJson.files && inputJson.files[0];
      if (!file) return;
      try {
        const loaded = await KAND.importJson(file);
        doc = loaded;
        history.reset(doc);
        renderAllFromDoc();
        updateUndoRedoButtons();
        scheduleAutoSave();
        showToast(KAND.t('toastJsonLoaded'));
      } catch (err) {
        showToast(KAND.t('toastJsonFail'));
      }
    });

    // 画面リサイズ・向き変更 → 自動フィット
    window.addEventListener('resize', () => {
      if (autoFit) fitPaper();
      else scheduleRulers();
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => { if (autoFit) fitPaper(); else scheduleRulers(); }, 220);
    });

    // 初回描画
    history.reset(doc);
    renderAllFromDoc();
    applyLang();
    updateUndoRedoButtons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
