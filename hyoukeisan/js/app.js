/**
 * まなび表計算 - メインアプリケーションコントローラ (v0.3.0)
 * - DOMプール + translate3d による高効率 2D 仮想スクロール（最大 2000行×100列対応）
 * - 1本指セル選択 / 2本指慣性（イナーシャ）スムーズスクロール
 * - セル直接編集中の1本指なぞり範囲指定 (=SUM(B2:B9)等)
 * - リボン見出しダブルタップ収納（iPad Safari対応）/ 左端「ファイル」タブ
 * - ロイロノート等への結果共有（PNG画像 / PDFファイル / 印刷）/ 全画面 / PWA対応
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'manabi_hyoukeisan_workbook_v1';
  const HW_KB_STORAGE_KEY = 'manabi_sheet_hwkb_v1';
  const DEFAULT_COL_WIDTH = 96;
  const ROW_HEIGHT = 32;
  const COL_HEADER_H = 32;
  const ROW_HEADER_W = 48;
  const DEFAULT_COLS = 50;
  const DEFAULT_ROWS = 1000;
  const MAX_COLS = 100;
  const MAX_ROWS = 2000;
  const MAX_UNDO = 40;

  const {
    colToLetter,
    formatCellAddress,
    adjustFormulaReferences,
    shiftFormulaOnInsertDelete,
    isNumericValue,
    toNumber,
    recalculateSheet
  } = global.FormulaEngine;

  /* =========================================================================
     状態管理
     ========================================================================= */
  const state = {
    docTitle: '無題のシート',
    sheets: [],
    activeSheetIdx: 0,
    sel: { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 },
    editing: {
      active: false,
      mode: null, // 'inline' | 'formula'
      col: 0,
      row: 0,
      initialText: ''
    },
    touchMode: 'select', // 'select' | 'pan'
    lastPointerType: 'mouse',
    hwKbMode: 'auto', // 'auto' | 'on' | 'off'
    hwKbDetected: false,
    isImeComposing: false,
    lastCompositionEndAt: 0,
    clipboard: null,
    undoStack: [],
    redoStack: [],
    colOffsets: [ROW_HEADER_W],
    lastWindowKey: '',
    deferredInstallPrompt: null,
    manualPureFocus: false,
    keyboardOpen: false,
    headerBarDismissed: false,
    baselineHeights: { portrait: 0, landscape: 0 },
    chart: {
      open: false,
      type: 'bar',
      title: 'グラフ',
      range: { c1: 0, r1: 0, c2: 1, r2: 5 },
      palette: 'cud',
      fontScale: 1,
      showValues: true,
      showLegend: true
    }
  };

  /* DOM 再利用プール（メモリ節約＆スクロール時のGC・再生成ゼロ化） */
  const domPool = {
    cols: [],
    rows: [],
    cells: [],
    visibleCols: [],
    visibleRows: [],
    visibleCells: []
  };

  /* =========================================================================
     DOM 参照
     ========================================================================= */
  const els = {};

  function cacheDom() {
    const ids = [
      'app', 'doc-title-input', 'btn-undo', 'btn-redo', 'btn-quick-share-card',
      'btn-touch-mode', 'touch-mode-label', 'btn-hw-kb', 'hw-kb-label', 'btn-pure-focus',
      'btn-fullscreen', 'fullscreen-label', 'btn-install-app', 'btn-file-install',
      'kb-floating-bar', 'btn-kb-eq', 'btn-kb-next', 'btn-kb-done',
      'btn-cache-refresh', 'btn-ribbon-toggle', 'ribbon-body',
      'cell-addr-badge', 'formula-input', 'btn-formula-ok', 'btn-formula-cancel',
      'math-keypad-bar', 'btn-toggle-keypad', 'btn-autofill-step',
      'sheet-viewport', 'sheet-canvas', 'col-headers-sticky', 'grid-corner', 'col-headers-layer',
      'row-headers-sticky', 'grid-cells-layer', 'formula-pick-overlay',
      'selection-overlay', 'fill-handle', 'cell-inline-editor',
      'sheet-tabs', 'btn-add-sheet',
      'chart-drawer', 'btn-chart-refresh-range', 'btn-chart-close',
      'chart-type-select', 'chart-title-input', 'chart-range-input', 'chart-palette-select',
      'chart-fontsize-select', 'chart-show-values', 'chart-show-legend', 'chart-svg-container',
      'btn-chart-save-png', 'btn-chart-share-png', 'btn-chart-panel-toggle', 'btn-chart-png',
      'status-hint', 'status-stats',
      'btn-copy', 'btn-cut', 'btn-paste', 'btn-clear-cells',
      'select-font-size', 'opt-custom-fontsize',
      'btn-bold', 'input-text-color', 'input-bg-color', 'btn-bg-clear', 'btn-border',
      'longpress-menu', 'font-size-modal', 'btn-fs-modal-close', 'btn-fs-minus', 'btn-fs-plus',
      'input-custom-fontsize', 'btn-fs-cancel', 'btn-fs-apply',
      'btn-align-left', 'btn-align-center', 'btn-align-right',
      'select-numfmt', 'btn-dec-inc', 'btn-dec-dec', 'select-round-mode',
      'btn-col-wider', 'btn-col-narrower',
      'btn-sort-asc', 'btn-sort-desc', 'chk-sort-header', 'chk-sort-row-lock',
      'btn-rib-insert-row-above', 'btn-rib-insert-col-left', 'btn-rib-delete-rowcol',
      'btn-insert-row', 'btn-insert-col', 'btn-delete-row',
      'header-action-bar', 'header-action-label',
      'btn-ctx-insert-before', 'btn-ctx-insert-after', 'btn-ctx-delete', 'btn-ctx-close',
      'btn-new-book', 'input-file-open', 'btn-share-xlsx', 'btn-save-xlsx', 'btn-save-csv',
      'btn-open-print', 'btn-direct-print', 'print-modal', 'btn-print-modal-close', 'btn-print-cancel',
      'btn-print-exec', 'btn-export-share-png', 'btn-export-share-pdf', 'btn-export-save-png', 'btn-export-save-pdf',
      'print-title-input', 'print-orientation', 'print-name-box',
      'print-include-grid', 'print-include-headers', 'print-include-chart', 'export-preview-wrap',
      'print-area',
      'btn-open-help', 'help-modal', 'btn-help-close', 'btn-help-ok',
      'toast'
    ];
    ids.forEach((id) => {
      els[id] = document.getElementById(id);
    });
  }

  /* =========================================================================
     ビューポート高さ・ピンチ／スクロール禁止ガード（iPad Safari対応）
     ========================================================================= */
  function updateKeyboardFocusMode() {
    const activeEl = document.activeElement;
    const isInlineActive = state.editing.active && state.editing.mode === 'inline';
    const isFormulaActive = (state.editing.active && state.editing.mode === 'formula') || activeEl === els['formula-input'];
    const isEditingCellOrFormula = isInlineActive || isFormulaActive;

    const shouldFocus = state.manualPureFocus || (state.keyboardOpen && isEditingCellOrFormula);
    const wasFocus = els['app'].classList.contains('keyboard-focus-mode');

    els['app'].classList.toggle('keyboard-focus-mode', shouldFocus);
    els['app'].classList.toggle('formula-bar-editing', isFormulaActive && !isInlineActive);
    els['kb-floating-bar'].classList.toggle('hidden', !shouldFocus);

    if (shouldFocus !== wasFocus) {
      scheduleVirtualRender(true);
      if (shouldFocus && state.editing.active) {
        requestAnimationFrame(() => {
          scrollCellIntoView(state.editing.col, state.editing.row);
        });
      }
    }
  }

  function setupViewportAndTouchGuards() {
    function syncViewportHeight() {
      const vv = global.visualViewport;
      const h = vv ? vv.height : global.innerHeight;
      const w = vv ? vv.width : global.innerWidth;
      const orientKey = w >= h ? 'landscape' : 'portrait';

      const activeTag = document.activeElement && document.activeElement.tagName;
      const inputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
      if (!inputFocused || h > state.baselineHeights[orientKey]) {
        state.baselineHeights[orientKey] = h;
      }
      const drop = (state.baselineHeights[orientKey] || h) - h;
      state.keyboardOpen = drop > 140;

      document.documentElement.style.setProperty('--app-height', `${Math.round(h)}px`);
      if (vv && vv.offsetTop > 0) {
        global.scrollTo(0, 0);
        els['app'].style.transform = vv.offsetTop > 1 ? `translate3d(0, ${Math.round(vv.offsetTop)}px, 0)` : '';
      } else {
        els['app'].style.transform = '';
      }
      updateKeyboardFocusMode();
      scheduleVirtualRender(true);
    }

    syncViewportHeight();
    global.addEventListener('resize', syncViewportHeight);
    global.addEventListener('orientationchange', () => setTimeout(syncViewportHeight, 120));
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', syncViewportHeight);
      global.visualViewport.addEventListener('scroll', syncViewportHeight);
    }

    // Safari 固有のピンチジェスチャー禁止
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    });

    // マルチタッチ（ピンチズーム）禁止
    document.addEventListener('touchstart', (e) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    }, { passive: false });

    // ダブルタップによるブラウザ拡大防止（ボタン・リボン見出しは touch-action: manipulation で許可し click を殺さない！）
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const target = e.target;
      if (target && target.closest('button, .ribbon-tab, .rib-btn, .pill-btn, .icon-btn, .mini-btn, a, label, input, select, textarea')) {
        return;
      }
      const now = Date.now();
      if (now - lastTouchEnd <= 280) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });

    // 画面全体のドラッグスクロール禁止（許可された内部スクロール領域のみ通す）
    document.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      const target = e.target;
      const allowScrollSelector = '.ribbon-tabs, .ribbon-body, .math-keypad-bar, .sheet-tabs-bar, .modal-body, .chart-svg-container, .export-preview-wrap';
      if (target && target.closest(allowScrollSelector)) {
        return;
      }
      if (target && target.closest('#sheet-viewport') && state.touchMode === 'pan') {
        return;
      }
      e.preventDefault();
    }, { passive: false });
  }

  /* =========================================================================
     通知（トースト）
     ========================================================================= */
  let toastTimer = null;
  function showToast(msg, duration = 2600) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, duration);
  }

  /* =========================================================================
     ワークブック・シート操作
     ========================================================================= */
  function createEmptySheet(name = 'シート1', cols = DEFAULT_COLS, rows = DEFAULT_ROWS) {
    return {
      name,
      cols,
      rows,
      colWidths: {},
      cells: {}
    };
  }

  function ensureSheetMinSize(sheet) {
    if (!sheet) return;
    sheet.cols = Math.max(DEFAULT_COLS, sheet.cols || DEFAULT_COLS);
    sheet.rows = Math.max(DEFAULT_ROWS, sheet.rows || DEFAULT_ROWS);
    if (!sheet.colWidths) sheet.colWidths = {};
    if (!sheet.cells) sheet.cells = {};
  }

  function currentSheet() {
    return state.sheets[state.activeSheetIdx];
  }

  function getNormSel() {
    const { anchorCol, anchorRow, focusCol, focusRow } = state.sel;
    return {
      c1: Math.min(anchorCol, focusCol),
      r1: Math.min(anchorRow, focusRow),
      c2: Math.max(anchorCol, focusCol),
      r2: Math.max(anchorRow, focusRow)
    };
  }

  function pushUndo() {
    const snap = JSON.stringify({
      docTitle: state.docTitle,
      sheets: state.sheets,
      activeSheetIdx: state.activeSheetIdx
    });
    state.undoStack.push(snap);
    if (state.undoStack.length > MAX_UNDO) state.undoStack.shift();
    state.redoStack = [];
    updateUndoRedoButtons();
  }

  function undo() {
    if (!state.undoStack.length) return;
    const currentSnap = JSON.stringify({
      docTitle: state.docTitle,
      sheets: state.sheets,
      activeSheetIdx: state.activeSheetIdx
    });
    state.redoStack.push(currentSnap);
    const prev = JSON.parse(state.undoStack.pop());
    state.docTitle = prev.docTitle;
    state.sheets = prev.sheets;
    state.sheets.forEach(ensureSheetMinSize);
    state.activeSheetIdx = Math.min(prev.activeSheetIdx, state.sheets.length - 1);
    els['doc-title-input'].value = state.docTitle;
    recalculateAll();
    renderAll();
    saveToLocalStorage();
    updateUndoRedoButtons();
    showToast('ひとつ前の操作に戻しました');
  }

  function redo() {
    if (!state.redoStack.length) return;
    const currentSnap = JSON.stringify({
      docTitle: state.docTitle,
      sheets: state.sheets,
      activeSheetIdx: state.activeSheetIdx
    });
    state.undoStack.push(currentSnap);
    const next = JSON.parse(state.redoStack.pop());
    state.docTitle = next.docTitle;
    state.sheets = next.sheets;
    state.sheets.forEach(ensureSheetMinSize);
    state.activeSheetIdx = Math.min(next.activeSheetIdx, state.sheets.length - 1);
    els['doc-title-input'].value = state.docTitle;
    recalculateAll();
    renderAll();
    saveToLocalStorage();
    updateUndoRedoButtons();
    showToast('やり直しました');
  }

  function updateUndoRedoButtons() {
    els['btn-undo'].disabled = state.undoStack.length === 0;
    els['btn-redo'].disabled = state.redoStack.length === 0;
  }

  function recalculateAll() {
    state.sheets.forEach((s) => recalculateSheet(s));
  }

  let saveTimer = null;
  function saveToLocalStorage() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const payload = {
          docTitle: state.docTitle,
          sheets: state.sheets,
          activeSheetIdx: state.activeSheetIdx,
          chart: state.chart
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (_) {}
    }, 250);
  }

  function loadInitialWorkbook() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        if (Array.isArray(data.sheets) && data.sheets.length > 0) {
          state.docTitle = data.docTitle || '無題のシート';
          state.sheets = data.sheets;
          state.sheets.forEach(ensureSheetMinSize);
          state.activeSheetIdx = Math.min(data.activeSheetIdx || 0, state.sheets.length - 1);
          if (data.chart) Object.assign(state.chart, data.chart);
          els['doc-title-input'].value = state.docTitle;
          recalculateAll();
          return;
        }
      }
    } catch (_) {}

    state.docTitle = '無題のシート';
    state.sheets = [createEmptySheet('シート1')];
    state.activeSheetIdx = 0;
    els['doc-title-input'].value = state.docTitle;
  }

  /* =========================================================================
     座標計算 & DOMプール式 2D仮想スクロール（1画面+1スクロール分のみ描画）
     ========================================================================= */
  function computeColOffsets(sheet) {
    const offsets = new Array(sheet.cols + 1);
    let x = ROW_HEADER_W;
    offsets[0] = x;
    for (let c = 0; c < sheet.cols; c++) {
      x += sheet.colWidths[c] || DEFAULT_COL_WIDTH;
      offsets[c + 1] = x;
    }
    state.colOffsets = offsets;
  }

  function getColWidth(sheet, col) {
    return sheet.colWidths[col] || DEFAULT_COL_WIDTH;
  }

  function getColFromContentX(x) {
    const offsets = state.colOffsets;
    const cols = offsets.length - 1;
    if (x < offsets[0]) return 0;
    if (x >= offsets[cols]) return cols - 1;
    let lo = 0;
    let hi = cols - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (x < offsets[mid]) hi = mid - 1;
      else if (x >= offsets[mid + 1]) lo = mid + 1;
      else return mid;
    }
    return Math.max(0, Math.min(cols - 1, lo));
  }

  function getRowFromContentY(sheet, y) {
    const r = Math.floor((y - COL_HEADER_H) / ROW_HEIGHT);
    return Math.max(0, Math.min(sheet.rows - 1, r));
  }

  function getCellFromClientPoint(clientX, clientY) {
    const sheet = currentSheet();
    const rect = els['sheet-canvas'].getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0) return null;
    const col = getColFromContentX(x);
    const row = getRowFromContentY(sheet, y);
    return { col, row };
  }

  /**
   * 「見えている画面 + 前後半画面〜1スクロール分」をチャンク単位で算出し、頻繁な再描画を抑制
   */
  function getQuantizedWindowRange(sheet) {
    const vp = els['sheet-viewport'];
    const sl = vp.scrollLeft;
    const st = vp.scrollTop;
    const vw = vp.clientWidth || 800;
    const vh = vp.clientHeight || 600;

    const visRows = Math.max(8, Math.ceil(vh / ROW_HEIGHT));
    const visCols = Math.max(4, Math.ceil(vw / DEFAULT_COL_WIDTH));

    const rChunk = 6;
    const cChunk = 3;
    const rBuf = Math.min(18, Math.ceil(visRows * 0.6));
    const cBuf = Math.min(6, Math.ceil(visCols * 0.5));

    const rStartVis = Math.floor(st / ROW_HEIGHT);
    const cStartVis = getColFromContentX(sl + ROW_HEADER_W);
    const cEndVis = getColFromContentX(sl + vw);

    const r1 = Math.max(0, Math.floor((rStartVis - rBuf) / rChunk) * rChunk);
    const r2 = Math.min(sheet.rows - 1, rStartVis + visRows + rBuf);
    const c1 = Math.max(0, Math.floor((cStartVis - cBuf) / cChunk) * cChunk);
    const c2 = Math.min(sheet.cols - 1, cEndVis + cBuf);

    return { c1, c2, r1, r2 };
  }

  function applyRounding(val, decimals, roundMode = 'round') {
    const d = Math.max(0, Math.min(10, decimals));
    const factor = 10 ** d;
    const sign = val < 0 ? -1 : 1;
    const absScaled = Math.abs(val) * factor;
    let res;
    if (roundMode === 'ceil') {
      res = (sign * Math.ceil(absScaled - 1e-11)) / factor;
    } else if (roundMode === 'floor') {
      res = (sign * Math.floor(absScaled + 1e-11)) / factor;
    } else {
      res = (sign * Math.round(absScaled + 1e-11)) / factor;
    }
    return Object.is(res, -0) ? 0 : res;
  }

  function inferCurrentDecimals(cell) {
    const st = cell?.style || {};
    if (typeof st.decimals === 'number') return st.decimals;
    const fmt = st.numFmt || '';
    if (fmt === 'int' || fmt === 'yen') return 0;
    if (fmt === 'dec1' || fmt === 'percent') return 1;
    if (fmt === 'dec2') return 2;
    const val = cell ? (cell.value !== undefined ? cell.value : cell.raw) : '';
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (Number.isInteger(val)) return 0;
      const trimmed = Number(val.toFixed(6)).toString();
      const dotIdx = trimmed.indexOf('.');
      return dotIdx >= 0 ? trimmed.length - dotIdx - 1 : 0;
    }
    return 0;
  }

  function formatDisplayValue(cell) {
    if (!cell || cell.raw === '' || cell.raw === undefined || cell.raw === null) return '';
    const val = cell.value !== undefined ? cell.value : cell.raw;
    if (typeof val === 'string') return val;
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val !== 'number' || !Number.isFinite(val)) return String(val ?? '');

    const st = cell.style || {};
    const fmt = st.numFmt || '';
    const roundMode = st.roundMode || 'round';
    let dec = typeof st.decimals === 'number' ? st.decimals : null;
    if (dec === null) {
      if (fmt === 'int') dec = 0;
      else if (fmt === 'dec1') dec = 1;
      else if (fmt === 'dec2') dec = 2;
      else if (fmt === 'percent') dec = 1;
      else if (fmt === 'yen') dec = 0;
    }

    if (fmt === 'percent') {
      const d = dec !== null ? dec : 1;
      const pctVal = applyRounding(val * 100, d, roundMode);
      return `${pctVal.toFixed(d)}%`;
    }
    if (fmt === 'yen') {
      const d = dec !== null ? dec : 0;
      const yenVal = applyRounding(val, d, roundMode);
      return `¥${yenVal.toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
    }
    if (dec !== null) {
      const rVal = applyRounding(val, dec, roundMode);
      return rVal.toLocaleString('ja-JP', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    }
    if (Number.isInteger(val)) return val.toString();
    return Number(val.toFixed(6)).toString();
  }

  function applyCellDomState(div, cell, col, row, norm) {
    div.className = 'grid-cell';
    div.style.fontWeight = '';
    div.style.fontSize = '';
    div.style.color = '';
    div.style.backgroundColor = '';
    div.style.textAlign = '';

    const inSel = norm && col >= norm.c1 && col <= norm.c2 && row >= norm.r1 && row <= norm.r2;
    if (inSel) div.classList.add('in-selection');

    if (!cell) {
      div.textContent = '';
      return;
    }

    div.textContent = formatDisplayValue(cell);
    const st = cell.style || {};
    if (st.bold) div.style.fontWeight = '700';
    if (st.fontSize) div.style.fontSize = `${st.fontSize}px`;
    if (st.color) div.style.color = st.color;
    if (st.bg) div.style.backgroundColor = st.bg;
    if (st.border) div.classList.add('has-border');

    if (st.align) {
      div.style.textAlign = st.align;
    } else if (typeof cell.value === 'number') {
      div.style.textAlign = 'right';
    } else {
      div.style.textAlign = 'left';
    }

    if (typeof cell.value === 'string' && global.FormulaEngine.ERROR_VALUES.has(cell.value)) {
      div.classList.add('is-error');
    }
  }

  function ensurePoolSlot(poolArr, parentEl, className) {
    const el = document.createElement('div');
    el.className = className;
    parentEl.appendChild(el);
    poolArr.push(el);
    return el;
  }

  function renderVirtualGrid(forceRebuild = true) {
    const sheet = currentSheet();
    computeColOffsets(sheet);

    const totalW = state.colOffsets[sheet.cols];
    const totalRowsH = sheet.rows * ROW_HEIGHT;
    const totalH = COL_HEADER_H + totalRowsH;

    els['sheet-canvas'].style.width = `${totalW}px`;
    els['sheet-canvas'].style.height = `${totalH}px`;
    els['col-headers-sticky'].style.width = `${totalW}px`;
    els['row-headers-sticky'].style.height = `${totalRowsH}px`;

    const win = getQuantizedWindowRange(sheet);
    const winKey = `${state.activeSheetIdx}:${win.c1}:${win.c2}:${win.r1}:${win.r2}:${totalW}:${totalH}`;
    if (!forceRebuild && winKey === state.lastWindowKey) {
      return;
    }
    state.lastWindowKey = winKey;

    const norm = getNormSel();

    // 1. 列ヘッダー（プール再利用 + GPU translate3d）
    let colIdx = 0;
    domPool.visibleCols.length = 0;
    for (let c = win.c1; c <= win.c2; c++) {
      const ch = domPool.cols[colIdx] || ensurePoolSlot(domPool.cols, els['col-headers-layer'], 'col-header');
      ch.style.display = '';
      ch.dataset.col = String(c);
      ch.style.transform = `translate3d(${state.colOffsets[c]}px, 0, 0)`;
      ch.style.width = `${getColWidth(sheet, c)}px`;
      ch.textContent = colToLetter(c);
      ch.classList.toggle('active-col', c >= norm.c1 && c <= norm.c2);
      domPool.visibleCols.push(ch);
      colIdx++;
    }
    for (let i = colIdx; i < domPool.cols.length; i++) {
      domPool.cols[i].style.display = 'none';
    }

    // 2. 行ヘッダー（プール再利用 + GPU translate3d）
    let rowIdx = 0;
    domPool.visibleRows.length = 0;
    for (let r = win.r1; r <= win.r2; r++) {
      const rh = domPool.rows[rowIdx] || ensurePoolSlot(domPool.rows, els['row-headers-sticky'], 'row-header');
      rh.style.display = '';
      rh.dataset.row = String(r);
      rh.style.transform = `translate3d(0, ${r * ROW_HEIGHT}px, 0)`;
      rh.textContent = String(r + 1);
      rh.classList.toggle('active-row', r >= norm.r1 && r <= norm.r2);
      domPool.visibleRows.push(rh);
      rowIdx++;
    }
    for (let i = rowIdx; i < domPool.rows.length; i++) {
      domPool.rows[i].style.display = 'none';
    }

    // 3. セル（プール再利用 + GPU translate3d）
    let cellIdx = 0;
    domPool.visibleCells.length = 0;
    for (let r = win.r1; r <= win.r2; r++) {
      const yPx = r * ROW_HEIGHT;
      for (let c = win.c1; c <= win.c2; c++) {
        const div = domPool.cells[cellIdx] || ensurePoolSlot(domPool.cells, els['grid-cells-layer'], 'grid-cell');
        div.style.display = '';
        div.dataset.col = String(c);
        div.dataset.row = String(r);
        div.style.transform = `translate3d(${state.colOffsets[c]}px, ${yPx}px, 0)`;
        div.style.width = `${getColWidth(sheet, c)}px`;
        applyCellDomState(div, sheet.cells[`${c},${r}`], c, r, norm);
        domPool.visibleCells.push(div);
        cellIdx++;
      }
    }
    for (let i = cellIdx; i < domPool.cells.length; i++) {
      domPool.cells[i].style.display = 'none';
    }

    updateSelectionOverlayAndBar();
  }

  let rafScrollToken = null;
  function scheduleVirtualRender(forceRebuild = false) {
    if (forceRebuild) state.lastWindowKey = '';
    if (rafScrollToken !== null) return;
    rafScrollToken = requestAnimationFrame(() => {
      rafScrollToken = null;
      renderVirtualGrid(false);
    });
  }

  function renderGrid() {
    renderVirtualGrid(true);
  }

  function refreshGridValues() {
    const sheet = currentSheet();
    const norm = getNormSel();
    for (let i = 0; i < domPool.visibleCells.length; i++) {
      const div = domPool.visibleCells[i];
      const c = Number(div.dataset.col);
      const r = Number(div.dataset.row);
      applyCellDomState(div, sheet.cells[`${c},${r}`], c, r, norm);
    }
    updateSelectionOverlayAndBar();
  }

  function updateSelectionVisuals() {
    const norm = getNormSel();
    for (let i = 0; i < domPool.visibleCols.length; i++) {
      const ch = domPool.visibleCols[i];
      const c = Number(ch.dataset.col);
      ch.classList.toggle('active-col', c >= norm.c1 && c <= norm.c2);
    }
    for (let i = 0; i < domPool.visibleRows.length; i++) {
      const rh = domPool.visibleRows[i];
      const r = Number(rh.dataset.row);
      rh.classList.toggle('active-row', r >= norm.r1 && r <= norm.r2);
    }
    for (let i = 0; i < domPool.visibleCells.length; i++) {
      const div = domPool.visibleCells[i];
      const c = Number(div.dataset.col);
      const r = Number(div.dataset.row);
      div.classList.toggle('in-selection', c >= norm.c1 && c <= norm.c2 && r >= norm.r1 && r <= norm.r2);
    }
    updateSelectionOverlayAndBar();
  }

  function updateSelectionOverlayAndBar() {
    const sheet = currentSheet();
    const norm = getNormSel();

    const left = state.colOffsets[norm.c1];
    const right = state.colOffsets[norm.c2 + 1];
    const top = COL_HEADER_H + norm.r1 * ROW_HEIGHT;
    const height = (norm.r2 - norm.r1 + 1) * ROW_HEIGHT;

    els['selection-overlay'].classList.remove('hidden');
    els['selection-overlay'].style.left = `${left}px`;
    els['selection-overlay'].style.top = `${top}px`;
    els['selection-overlay'].style.width = `${right - left}px`;
    els['selection-overlay'].style.height = `${height}px`;

    const addr1 = formatCellAddress(norm.c1, norm.r1);
    const addr2 = formatCellAddress(norm.c2, norm.r2);
    els['cell-addr-badge'].textContent = norm.c1 === norm.c2 && norm.r1 === norm.r2 ? addr1 : `${addr1}:${addr2}`;

    const activeCell = sheet.cells[`${state.sel.anchorCol},${state.sel.anchorRow}`];
    if (!state.editing.active) {
      els['formula-input'].value = activeCell ? String(activeCell.raw ?? '') : '';
    }

    els['btn-bold'].classList.toggle('active', Boolean(activeCell?.style?.bold));
    els['select-numfmt'].value = activeCell?.style?.numFmt || '';
    els['select-round-mode'].value = activeCell?.style?.roundMode || 'round';
    syncFontSizeSelect(activeCell?.style?.fontSize);
    updateStatusStats(sheet, norm);
    updateHeaderActionBar(sheet, norm);
  }

  function syncFontSizeSelect(fs) {
    const sel = els['select-font-size'];
    const optCustom = els['opt-custom-fontsize'];
    if (!sel || !optCustom) return;
    if (!fs || fs === 13) {
      optCustom.hidden = true;
      sel.value = '';
    } else if (fs === 16 || fs === 20) {
      optCustom.hidden = true;
      sel.value = String(fs);
    } else {
      optCustom.value = String(fs);
      optCustom.textContent = `${fs}pt (自由設定)`;
      optCustom.hidden = false;
      sel.value = String(fs);
    }
  }

  function updateHeaderActionBar(sheet, norm) {
    const bar = els['header-action-bar'];
    if (!bar) return;
    const isFullRows = norm.c1 === 0 && norm.c2 === sheet.cols - 1;
    const isFullCols = norm.r1 === 0 && norm.r2 === sheet.rows - 1;

    if (state.headerBarDismissed || (isFullRows && isFullCols) || (!isFullRows && !isFullCols)) {
      bar.classList.add('hidden');
      return;
    }

    bar.classList.remove('hidden');
    if (isFullRows) {
      const count = norm.r2 - norm.r1 + 1;
      els['header-action-label'].textContent = count === 1
        ? `${norm.r1 + 1}行目`
        : `${norm.r1 + 1}〜${norm.r2 + 1}行目 (${count}行)`;
      els['btn-ctx-insert-before'].textContent = `⬆ 上に${count}行挿入`;
      els['btn-ctx-insert-after'].textContent = `⬇ 下に${count}行挿入`;
      els['btn-ctx-delete'].textContent = `🗑 ${count}行を削除`;
      bar.dataset.mode = 'row';
    } else {
      const count = norm.c2 - norm.c1 + 1;
      els['header-action-label'].textContent = count === 1
        ? `${colToLetter(norm.c1)}列`
        : `${colToLetter(norm.c1)}〜${colToLetter(norm.c2)}列 (${count}列)`;
      els['btn-ctx-insert-before'].textContent = `⬅ 左に${count}列挿入`;
      els['btn-ctx-insert-after'].textContent = `➡ 右に${count}列挿入`;
      els['btn-ctx-delete'].textContent = `🗑 ${count}列を削除`;
      bar.dataset.mode = 'col';
    }
  }

  function showFormulaPickOverlay(c1, r1, c2, r2) {
    const minC = Math.min(c1, c2);
    const maxC = Math.max(c1, c2);
    const minR = Math.min(r1, r2);
    const maxR = Math.max(r1, r2);
    const left = state.colOffsets[minC];
    const right = state.colOffsets[maxC + 1];
    const top = COL_HEADER_H + minR * ROW_HEIGHT;
    const height = (maxR - minR + 1) * ROW_HEIGHT;

    els['formula-pick-overlay'].classList.remove('hidden');
    els['formula-pick-overlay'].style.left = `${left}px`;
    els['formula-pick-overlay'].style.top = `${top}px`;
    els['formula-pick-overlay'].style.width = `${right - left}px`;
    els['formula-pick-overlay'].style.height = `${height}px`;
  }

  function hideFormulaPickOverlay() {
    els['formula-pick-overlay'].classList.add('hidden');
  }

  function scrollCellIntoView(col, row) {
    const vp = els['sheet-viewport'];
    const left = state.colOffsets[col];
    const right = state.colOffsets[col + 1];
    const top = COL_HEADER_H + row * ROW_HEIGHT;
    const bottom = top + ROW_HEIGHT;

    if (left < vp.scrollLeft + ROW_HEADER_W) {
      vp.scrollLeft = Math.max(0, left - ROW_HEADER_W);
    } else if (right > vp.scrollLeft + vp.clientWidth) {
      vp.scrollLeft = right - vp.clientWidth;
    }

    if (top < vp.scrollTop + COL_HEADER_H) {
      vp.scrollTop = Math.max(0, top - COL_HEADER_H);
    } else if (bottom > vp.scrollTop + vp.clientHeight) {
      vp.scrollTop = bottom - vp.clientHeight;
    }
  }

  function updateStatusStats(sheet, norm) {
    const nums = [];
    let countAll = 0;
    const totalCells = (norm.c2 - norm.c1 + 1) * (norm.r2 - norm.r1 + 1);
    if (totalCells <= 5000) {
      for (let r = norm.r1; r <= norm.r2; r++) {
        for (let c = norm.c1; c <= norm.c2; c++) {
          const cell = sheet.cells[`${c},${r}`];
          if (cell && cell.raw !== '' && cell.raw !== undefined) {
            countAll++;
            if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
              nums.push(cell.value);
            }
          }
        }
      }
    } else {
      for (const [key, cell] of Object.entries(sheet.cells)) {
        const [c, r] = key.split(',').map(Number);
        if (c >= norm.c1 && c <= norm.c2 && r >= norm.r1 && r <= norm.r2 && cell && cell.raw !== '') {
          countAll++;
          if (typeof cell.value === 'number' && Number.isFinite(cell.value)) {
            nums.push(cell.value);
          }
        }
      }
    }

    if (totalCells <= 1 || nums.length === 0) {
      els['status-stats'].textContent = countAll > 1 ? `個数: ${countAll}` : '';
      return;
    }
    const sum = nums.reduce((a, b) => a + b, 0);
    const avg = sum / nums.length;
    els['status-stats'].textContent =
      `選択中 ▶ 合計: ${Number(sum.toFixed(4)).toLocaleString('ja-JP')} / 平均: ${Number(avg.toFixed(2)).toLocaleString('ja-JP')} / 数値: ${nums.length}個`;
  }

  function renderSheetTabs() {
    const frag = document.createDocumentFragment();
    state.sheets.forEach((sheet, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sheet-tab-btn${idx === state.activeSheetIdx ? ' active' : ''}`;
      btn.textContent = sheet.name;
      btn.addEventListener('click', () => {
        commitEditIfActive();
        state.activeSheetIdx = idx;
        state.sel = { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 };
        els['sheet-viewport'].scrollLeft = 0;
        els['sheet-viewport'].scrollTop = 0;
        renderAll();
        saveToLocalStorage();
      });
      frag.appendChild(btn);
    });
    els['sheet-tabs'].replaceChildren(frag);
  }

  function renderAll() {
    renderSheetTabs();
    renderGrid();
    if (state.chart.open) {
      renderChartPanel();
    }
  }

  /* =========================================================================
     セル編集（インライン＆数式バー、1本指なぞり範囲入力対応）
     ========================================================================= */
  function loadHwKbMode() {
    try {
      const saved = localStorage.getItem(HW_KB_STORAGE_KEY);
      if (saved === 'auto' || saved === 'on' || saved === 'off') {
        state.hwKbMode = saved;
      }
    } catch (_) {}
  }

  function saveHwKbMode() {
    try {
      localStorage.setItem(HW_KB_STORAGE_KEY, state.hwKbMode);
    } catch (_) {}
  }

  function updateHwKbButtonUi() {
    const btn = els['btn-hw-kb'];
    const label = els['hw-kb-label'];
    if (!btn || !label) return;
    btn.classList.remove('hwkb-auto', 'hwkb-on', 'hwkb-off');
    if (state.hwKbMode === 'on') {
      btn.classList.add('hwkb-on');
      label.textContent = '⌨ KB:ON';
    } else if (state.hwKbMode === 'off') {
      btn.classList.add('hwkb-off');
      label.textContent = '⌨ KB:OFF';
    } else if (state.hwKbDetected) {
      btn.classList.add('hwkb-on');
      label.textContent = '⌨ KB:自動(検出)';
    } else {
      btn.classList.add('hwkb-auto');
      label.textContent = '⌨ KB:自動';
    }
  }

  function getStandbyFocusStrategy() {
    if (state.lastPointerType !== 'touch') return 'normal';
    if (state.hwKbMode === 'off') return 'none';
    if (state.hwKbMode === 'on' || state.hwKbDetected) return 'normal';
    return 'inputmode-none';
  }

  function noteHardwareKeyboardActivity(armNow = false) {
    if (!state.hwKbDetected) {
      state.hwKbDetected = true;
      updateHwKbButtonUi();
    }
    if (armNow && !state.editing.active) {
      armStandbyInlineEditor();
    }
  }

  function armStandbyInlineEditor() {
    if (state.editing.active) return;
    const strategy = getStandbyFocusStrategy();
    const ed = els['cell-inline-editor'];
    if (strategy === 'none') {
      ed.classList.add('hidden');
      ed.classList.remove('standby');
      ed.removeAttribute('inputmode');
      if (document.activeElement === ed) {
        ed.blur();
      }
      els['sheet-viewport'].focus({ preventScroll: true });
      return;
    }

    const sheet = currentSheet();
    const col = state.sel.anchorCol;
    const row = state.sel.anchorRow;
    if (strategy === 'inputmode-none') {
      ed.setAttribute('inputmode', 'none');
    } else {
      ed.removeAttribute('inputmode');
    }
    ed.style.left = `${state.colOffsets[col]}px`;
    ed.style.top = `${COL_HEADER_H + row * ROW_HEIGHT}px`;
    ed.style.width = `${Math.max(getColWidth(sheet, col), 60)}px`;
    ed.style.height = `${ROW_HEIGHT}px`;
    ed.value = '';
    ed.classList.add('standby');
    ed.classList.remove('hidden');
    if (document.activeElement !== ed) {
      ed.focus({ preventScroll: true });
    }
  }

  function promoteStandbyToActiveEdit() {
    if (state.editing.active) return;
    const sheet = currentSheet();
    const col = state.sel.anchorCol;
    const row = state.sel.anchorRow;
    const cell = sheet.cells[`${col},${row}`];
    const ed = els['cell-inline-editor'];

    state.editing = {
      active: true,
      mode: 'inline',
      col,
      row,
      initialText: cell ? String(cell.raw ?? '') : ''
    };

    if (!state.isImeComposing) {
      ed.removeAttribute('inputmode');
    }
    ed.classList.remove('standby', 'hidden');
    ed.style.left = `${state.colOffsets[col]}px`;
    ed.style.top = `${COL_HEADER_H + row * ROW_HEIGHT}px`;
    ed.style.width = `${Math.max(getColWidth(sheet, col), 120)}px`;
    ed.style.height = `${ROW_HEIGHT}px`;
    els['formula-input'].value = ed.value;
    updateKeyboardFocusMode();
  }

  function rearmSelectionFocus() {
    if (state.editing.active) return;
    armStandbyInlineEditor();
  }

  function startInlineEdit(col, row, initialOverride = null) {
    const sheet = currentSheet();
    scrollCellIntoView(col, row);
    const cell = sheet.cells[`${col},${row}`];
    const currentRaw = initialOverride !== null ? initialOverride : (cell ? String(cell.raw ?? '') : '');

    state.editing = {
      active: true,
      mode: 'inline',
      col,
      row,
      initialText: cell ? String(cell.raw ?? '') : ''
    };

    const ed = els['cell-inline-editor'];
    ed.removeAttribute('inputmode');
    ed.style.left = `${state.colOffsets[col]}px`;
    ed.style.top = `${COL_HEADER_H + row * ROW_HEIGHT}px`;
    ed.style.width = `${Math.max(getColWidth(sheet, col), 120)}px`;
    ed.style.height = `${ROW_HEIGHT}px`;
    ed.value = currentRaw;
    ed.classList.remove('standby', 'hidden');
    ed.focus();

    if (initialOverride === null) {
      ed.setSelectionRange(ed.value.length, ed.value.length);
    } else {
      ed.setSelectionRange(ed.value.length, ed.value.length);
    }
    els['formula-input'].value = currentRaw;
    updateKeyboardFocusMode();
  }

  function commitEditIfActive(moveAfter = false, restoreSelectionFocus = false) {
    if (!state.editing.active) return;
    const { col, row, mode } = state.editing;
    const rawValue = mode === 'inline' ? els['cell-inline-editor'].value : els['formula-input'].value;

    els['cell-inline-editor'].classList.add('hidden');
    els['cell-inline-editor'].classList.remove('standby');
    els['cell-inline-editor'].removeAttribute('inputmode');
    els['cell-inline-editor'].value = '';
    hideFormulaPickOverlay();
    state.isImeComposing = false;
    state.editing.active = false;
    state.editing.mode = null;

    setCellRawValue(col, row, rawValue);

    if (moveAfter) {
      const sheet = currentSheet();
      const nextR = Math.min(sheet.rows - 1, row + 1);
      state.sel = { anchorCol: col, anchorRow: nextR, focusCol: col, focusRow: nextR };
      scrollCellIntoView(col, nextR);
      updateSelectionVisuals();
    }
    updateKeyboardFocusMode();
    if (restoreSelectionFocus) {
      rearmSelectionFocus();
    }
  }

  function cancelEdit(restoreSelectionFocus = false) {
    if (!state.editing.active) return;
    els['cell-inline-editor'].classList.add('hidden');
    els['cell-inline-editor'].classList.remove('standby');
    els['cell-inline-editor'].removeAttribute('inputmode');
    els['cell-inline-editor'].value = '';
    hideFormulaPickOverlay();
    state.isImeComposing = false;
    state.editing.active = false;
    state.editing.mode = null;
    updateSelectionVisuals();
    updateKeyboardFocusMode();
    if (restoreSelectionFocus) {
      rearmSelectionFocus();
    }
  }

  function setCellRawValue(col, row, rawValue, skipUndo = false) {
    const sheet = currentSheet();
    const key = `${col},${row}`;
    const prev = sheet.cells[key];
    const prevRaw = prev ? String(prev.raw ?? '') : '';
    const nextRaw = String(rawValue ?? '');

    if (prevRaw === nextRaw) return;
    if (!skipUndo) pushUndo();

    if (nextRaw === '' && (!prev || !prev.style || Object.keys(prev.style).length === 0)) {
      delete sheet.cells[key];
    } else {
      sheet.cells[key] = {
        raw: nextRaw,
        isText: nextRaw !== '' && !nextRaw.startsWith('=') && !isNumericValue(nextRaw),
        style: prev?.style ? { ...prev.style } : {}
      };
    }

    recalculateAll();
    refreshGridValues();
    if (state.chart.open) renderChartPanel();
    saveToLocalStorage();
  }

  function getActiveEditorElement() {
    return state.editing.mode === 'inline' ? els['cell-inline-editor'] : els['formula-input'];
  }

  function syncBothEditors(val) {
    els['formula-input'].value = val;
    if (state.editing.mode === 'inline') {
      els['cell-inline-editor'].value = val;
    }
  }

  function insertTextIntoActiveFormula(text) {
    if (!state.editing.active) {
      state.editing = {
        active: true,
        mode: 'formula',
        col: state.sel.anchorCol,
        row: state.sel.anchorRow,
        initialText: els['formula-input'].value
      };
    }
    const targetInput = getActiveEditorElement();
    const start = targetInput.selectionStart ?? targetInput.value.length;
    const end = targetInput.selectionEnd ?? targetInput.value.length;
    const val = targetInput.value;
    targetInput.value = val.slice(0, start) + text + val.slice(end);
    const nextPos = start + text.length;
    if (document.activeElement !== targetInput) {
      targetInput.focus({ preventScroll: true });
    }
    targetInput.setSelectionRange(nextPos, nextPos);
    syncBothEditors(targetInput.value);
    return { insertStart: start, length: text.length };
  }

  function replaceFormulaPickSlice(insertStart, oldLen, newText) {
    const targetInput = getActiveEditorElement();
    const val = targetInput.value;
    targetInput.value = val.slice(0, insertStart) + newText + val.slice(insertStart + oldLen);
    const nextPos = insertStart + newText.length;
    if (document.activeElement === targetInput) {
      targetInput.setSelectionRange(nextPos, nextPos);
    }
    syncBothEditors(targetInput.value);
    return newText.length;
  }

  function isCurrentlyEditingFormula() {
    if (!state.editing.active) return false;
    const val = state.editing.mode === 'inline' ? els['cell-inline-editor'].value : els['formula-input'].value;
    return val.startsWith('=');
  }

  /* =========================================================================
     ポインター／タッチ選択・2本指ヌルヌル慣性スクロール・なぞり範囲入力
     ========================================================================= */
  function setupGridInteractions() {
    let draggingSelect = false;
    let draggingFill = false;
    let headerDrag = null; // { type: 'col' | 'row', anchor: number }
    let formulaPick = null;
    let twoFingerPan = null;
    let inertiaRaf = null;
    let pendingPanDx = 0;
    let pendingPanDy = 0;
    let panApplyRaf = null;
    let lastTapCell = null;
    let lastTapTime = 0;

    function stopInertia() {
      if (inertiaRaf !== null) {
        cancelAnimationFrame(inertiaRaf);
        inertiaRaf = null;
      }
    }

    function startInertia(vxPxPerMs, vyPxPerMs) {
      stopInertia();
      let vx = vxPxPerMs * 16.6667;
      let vy = vyPxPerMs * 16.6667;
      let prevTime = performance.now();
      const vp = els['sheet-viewport'];

      function tick(now) {
        const dt = Math.min(40, Math.max(4, now - prevTime));
        prevTime = now;
        const factor = dt / 16.6667;
        const decay = Math.pow(0.94, factor);

        vp.scrollLeft -= vx * factor;
        vp.scrollTop -= vy * factor;
        vx *= decay;
        vy *= decay;

        if (Math.abs(vx) < 0.2 && Math.abs(vy) < 0.2) {
          inertiaRaf = null;
          return;
        }
        inertiaRaf = requestAnimationFrame(tick);
      }

      if (Math.hypot(vx, vy) > 1.0) {
        inertiaRaf = requestAnimationFrame(tick);
      }
    }

    // 仮想スクロール追従
    els['sheet-viewport'].addEventListener('scroll', () => {
      scheduleVirtualRender(false);
    }, { passive: true });

    // ★ 2本指タッチによるヌルヌル慣性スクロール（ピンチズーム完全抑止）
    els['sheet-viewport'].addEventListener('touchstart', (e) => {
      stopInertia();
      if (e.touches.length === 2) {
        e.preventDefault();
        draggingSelect = false;
        draggingFill = false;
        headerDrag = null;
        formulaPick = null;
        hideFormulaPickOverlay();

        const t0 = e.touches[0];
        const t1 = e.touches[1];
        twoFingerPan = {
          midX: (t0.clientX + t1.clientX) / 2,
          midY: (t0.clientY + t1.clientY) / 2,
          lastTime: performance.now(),
          vx: 0,
          vy: 0
        };
      } else if (e.touches.length > 2) {
        e.preventDefault();
        twoFingerPan = null;
      }
    }, { passive: false });

    els['sheet-viewport'].addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && twoFingerPan) {
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        const now = performance.now();
        const dt = Math.max(4, now - twoFingerPan.lastTime);

        const dx = midX - twoFingerPan.midX;
        const dy = midY - twoFingerPan.midY;

        pendingPanDx += dx;
        pendingPanDy += dy;

        twoFingerPan.vx = twoFingerPan.vx * 0.45 + (dx / dt) * 0.55;
        twoFingerPan.vy = twoFingerPan.vy * 0.45 + (dy / dt) * 0.55;
        twoFingerPan.midX = midX;
        twoFingerPan.midY = midY;
        twoFingerPan.lastTime = now;

        if (panApplyRaf === null) {
          panApplyRaf = requestAnimationFrame(() => {
            panApplyRaf = null;
            if (pendingPanDx !== 0 || pendingPanDy !== 0) {
              els['sheet-viewport'].scrollLeft -= pendingPanDx;
              els['sheet-viewport'].scrollTop -= pendingPanDy;
              pendingPanDx = 0;
              pendingPanDy = 0;
            }
          });
        }
      }
    }, { passive: false });

    els['sheet-viewport'].addEventListener('touchend', (e) => {
      if (twoFingerPan && e.touches.length < 2) {
        const age = performance.now() - twoFingerPan.lastTime;
        const { vx, vy } = twoFingerPan;
        twoFingerPan = null;
        if (age < 120) {
          startInertia(vx, vy);
        }
      }
    }, { passive: true });

    // フィルハンドルドラッグ開始
    els['fill-handle'].addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      commitEditIfActive();
      draggingFill = true;
      els['fill-handle'].setPointerCapture?.(e.pointerId);
    });

    // ★ セルクリック／1本指選択／数式編集中の1本指なぞり範囲指定
    els['grid-cells-layer'].addEventListener('pointerdown', (e) => {
      if (twoFingerPan) return;
      state.lastPointerType = e.pointerType || 'mouse';
      const cellEl = e.target.closest('.grid-cell');
      const hit = cellEl
        ? { col: Number(cellEl.dataset.col), row: Number(cellEl.dataset.row) }
        : getCellFromClientPoint(e.clientX, e.clientY);
      if (!hit) return;

      const { col, row } = hit;

      if (isCurrentlyEditingFormula() && !(col === state.editing.col && row === state.editing.row)) {
        e.preventDefault();
        const addr = formatCellAddress(col, row);
        const inserted = insertTextIntoActiveFormula(addr);
        formulaPick = {
          anchorCol: col,
          anchorRow: row,
          insertStart: inserted.insertStart,
          insertLen: inserted.length
        };
        showFormulaPickOverlay(col, row, col, row);
        return;
      }

      commitEditIfActive();

      if (e.pointerType === 'touch' && state.touchMode === 'pan') {
        state.sel = { anchorCol: col, anchorRow: row, focusCol: col, focusRow: row };
        updateSelectionVisuals();
        return;
      }

      e.preventDefault();
      const now = Date.now();
      const sameCell = lastTapCell && lastTapCell.col === col && lastTapCell.row === row;
      if (sameCell && now - lastTapTime < 360) {
        lastTapTime = 0;
        lastTapCell = null;
        state.sel = { anchorCol: col, anchorRow: row, focusCol: col, focusRow: row };
        updateSelectionVisuals();
        startInlineEdit(col, row);
        return;
      }
      lastTapTime = now;
      lastTapCell = { col, row };

      if (e.shiftKey) {
        state.sel.focusCol = col;
        state.sel.focusRow = row;
      } else {
        state.sel = { anchorCol: col, anchorRow: row, focusCol: col, focusRow: row };
      }
      updateSelectionVisuals();
      draggingSelect = true;
    });

    function autoPanViewportNearEdge(clientX, clientY) {
      const vp = els['sheet-viewport'];
      const r = vp.getBoundingClientRect();
      const margin = 28;
      if (clientX > r.right - margin) vp.scrollLeft += 18;
      else if (clientX < r.left + ROW_HEADER_W + margin) vp.scrollLeft -= 18;
      if (clientY > r.bottom - margin) vp.scrollTop += 18;
      else if (clientY < r.top + COL_HEADER_H + margin) vp.scrollTop -= 18;
    }

    global.addEventListener('pointermove', (e) => {
      if (twoFingerPan) return;

      if (formulaPick) {
        autoPanViewportNearEdge(e.clientX, e.clientY);
        const hit = getCellFromClientPoint(e.clientX, e.clientY);
        if (hit) {
          const minC = Math.min(formulaPick.anchorCol, hit.col);
          const maxC = Math.max(formulaPick.anchorCol, hit.col);
          const minR = Math.min(formulaPick.anchorRow, hit.row);
          const maxR = Math.max(formulaPick.anchorRow, hit.row);
          const rangeText = (minC === maxC && minR === maxR)
            ? formatCellAddress(minC, minR)
            : `${formatCellAddress(minC, minR)}:${formatCellAddress(maxC, maxR)}`;
          formulaPick.insertLen = replaceFormulaPickSlice(formulaPick.insertStart, formulaPick.insertLen, rangeText);
          showFormulaPickOverlay(minC, minR, maxC, maxR);
        }
        return;
      }

      if (headerDrag) {
        autoPanViewportNearEdge(e.clientX, e.clientY);
        const hit = getCellFromClientPoint(e.clientX, e.clientY);
        if (hit) {
          const sheet = currentSheet();
          if (headerDrag.type === 'col') {
            state.sel = { anchorCol: headerDrag.anchor, anchorRow: 0, focusCol: hit.col, focusRow: sheet.rows - 1 };
          } else {
            state.sel = { anchorCol: 0, anchorRow: headerDrag.anchor, focusCol: sheet.cols - 1, focusRow: hit.row };
          }
          updateSelectionVisuals();
        }
        return;
      }

      if (draggingSelect) {
        autoPanViewportNearEdge(e.clientX, e.clientY);
        const hit = getCellFromClientPoint(e.clientX, e.clientY);
        if (hit) {
          state.sel.focusCol = hit.col;
          state.sel.focusRow = hit.row;
          updateSelectionVisuals();
        }
      } else if (draggingFill) {
        autoPanViewportNearEdge(e.clientX, e.clientY);
        const hit = getCellFromClientPoint(e.clientX, e.clientY);
        if (hit) {
          const norm = getNormSel();
          const endC = Math.max(norm.c2, hit.col);
          const endR = Math.max(norm.r2, hit.row);
          const left = state.colOffsets[norm.c1];
          const right = state.colOffsets[endC + 1];
          const height = (endR - norm.r1 + 1) * ROW_HEIGHT;
          els['selection-overlay'].style.width = `${right - left}px`;
          els['selection-overlay'].style.height = `${height}px`;
          els['fill-handle'].dataset.targetCol = String(hit.col);
          els['fill-handle'].dataset.targetRow = String(hit.row);
        }
      }
    });

    global.addEventListener('pointerup', () => {
      if (formulaPick) {
        const targetInput = getActiveEditorElement();
        if (targetInput && document.activeElement !== targetInput) {
          targetInput.focus({ preventScroll: true });
        }
        formulaPick = null;
        setTimeout(hideFormulaPickOverlay, 400);
      }
      if (draggingFill) {
        const tc = els['fill-handle'].dataset.targetCol;
        const tr = els['fill-handle'].dataset.targetRow;
        delete els['fill-handle'].dataset.targetCol;
        delete els['fill-handle'].dataset.targetRow;
        if (tc !== undefined && tr !== undefined) {
          performAutofill(Number(tc), Number(tr));
        }
        updateSelectionVisuals();
      }
      const wasDraggingSelect = draggingSelect;
      draggingSelect = false;
      draggingFill = false;
      headerDrag = null;
      if (wasDraggingSelect && !state.editing.active) {
        rearmSelectionFocus();
      }
    });

    els['grid-corner'].addEventListener('click', () => {
      commitEditIfActive();
      const sheet = currentSheet();
      state.headerBarDismissed = false;
      state.sel = { anchorCol: 0, anchorRow: 0, focusCol: sheet.cols - 1, focusRow: sheet.rows - 1 };
      updateSelectionVisuals();
    });

    // ★ 列見出しのタップ／スワイプで単一列・複数列選択
    els['col-headers-layer'].addEventListener('pointerdown', (e) => {
      if (twoFingerPan) return;
      const ch = e.target.closest('.col-header');
      if (!ch) return;
      e.preventDefault();
      commitEditIfActive();
      const c = Number(ch.dataset.col);
      state.headerBarDismissed = false;
      if (e.shiftKey) {
        state.sel = { anchorCol: state.sel.anchorCol, anchorRow: 0, focusCol: c, focusRow: currentSheet().rows - 1 };
      } else {
        state.sel = { anchorCol: c, anchorRow: 0, focusCol: c, focusRow: currentSheet().rows - 1 };
        headerDrag = { type: 'col', anchor: c };
      }
      updateSelectionVisuals();
    });

    // ★ 行見出しのタップ／スワイプで単一行・複数行選択
    els['row-headers-sticky'].addEventListener('pointerdown', (e) => {
      if (twoFingerPan) return;
      const rh = e.target.closest('.row-header');
      if (!rh) return;
      e.preventDefault();
      commitEditIfActive();
      const r = Number(rh.dataset.row);
      state.headerBarDismissed = false;
      if (e.shiftKey) {
        state.sel = { anchorCol: 0, anchorRow: state.sel.anchorRow, focusCol: currentSheet().cols - 1, focusRow: r };
      } else {
        state.sel = { anchorCol: 0, anchorRow: r, focusCol: currentSheet().cols - 1, focusRow: r };
        headerDrag = { type: 'row', anchor: r };
      }
      updateSelectionVisuals();
    });

    function handleSelectionModeKeydown(e, allowPrintableFallback = false) {
      const sheet = currentSheet();
      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        return true;
      }
      if (ctrl && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return true;
      }
      if (ctrl && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelection(false);
        return true;
      }
      if (ctrl && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        copySelection(true);
        return true;
      }
      if (ctrl && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteSelection('all');
        return true;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        clearSelectedCells('all');
        return true;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        startInlineEdit(state.sel.anchorCol, state.sel.anchorRow);
        return true;
      }

      // 選択モード中の Enter / Arrow / Tab はセル移動のみ行い、編集モードには入らない
      const moves = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        Enter: [0, e.shiftKey ? -1 : 1],
        Tab: [e.shiftKey ? -1 : 1, 0]
      };
      if (moves[e.key]) {
        e.preventDefault();
        const [dc, dr] = moves[e.key];
        const nc = Math.max(0, Math.min(sheet.cols - 1, state.sel.focusCol + dc));
        const nr = Math.max(0, Math.min(sheet.rows - 1, state.sel.focusRow + dr));
        if (e.shiftKey && e.key !== 'Tab' && e.key !== 'Enter') {
          state.sel.focusCol = nc;
          state.sel.focusRow = nr;
        } else {
          state.sel = { anchorCol: nc, anchorRow: nr, focusCol: nc, focusRow: nr };
        }
        scrollCellIntoView(nc, nr);
        updateSelectionVisuals();
        rearmSelectionFocus();
        return true;
      }

      if (allowPrintableFallback && !ctrl && !e.altKey && e.key.length === 1) {
        e.preventDefault();
        startInlineEdit(state.sel.anchorCol, state.sel.anchorRow, e.key);
        return true;
      }
      return false;
    }

    els['cell-inline-editor'].addEventListener('compositionstart', () => {
      state.isImeComposing = true;
      noteHardwareKeyboardActivity(false);
      if (!state.editing.active) {
        promoteStandbyToActiveEdit();
      }
    });
    els['cell-inline-editor'].addEventListener('compositionend', () => {
      state.isImeComposing = false;
      state.lastCompositionEndAt = performance.now();
      els['cell-inline-editor'].removeAttribute('inputmode');
      if (state.editing.active) {
        els['formula-input'].value = els['cell-inline-editor'].value;
      }
    });
    els['cell-inline-editor'].addEventListener('input', () => {
      if (!state.isImeComposing) {
        els['cell-inline-editor'].removeAttribute('inputmode');
      }
      if (!state.editing.active) {
        noteHardwareKeyboardActivity(false);
        promoteStandbyToActiveEdit();
      } else {
        els['formula-input'].value = els['cell-inline-editor'].value;
      }
    });
    els['cell-inline-editor'].addEventListener('keydown', (e) => {
      e.stopPropagation();
      noteHardwareKeyboardActivity(false);
      const isSafariImeConfirmEnter =
        e.key === 'Enter' &&
        state.lastCompositionEndAt > 0 &&
        (performance.now() - state.lastCompositionEndAt) < 35;
      if (state.isImeComposing || e.isComposing || e.keyCode === 229 || isSafariImeConfirmEnter) return;
      if (!state.editing.active) {
        handleSelectionModeKeydown(e, false);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        commitEditIfActive(true, true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelEdit(true);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const { col, row } = state.editing;
        commitEditIfActive(false, false);
        const nextC = Math.max(0, Math.min(currentSheet().cols - 1, col + (e.shiftKey ? -1 : 1)));
        state.sel = { anchorCol: nextC, anchorRow: row, focusCol: nextC, focusRow: row };
        scrollCellIntoView(nextC, row);
        updateSelectionVisuals();
        rearmSelectionFocus();
      }
    });
    els['cell-inline-editor'].addEventListener('blur', () => {
      if (!state.editing.active) {
        els['cell-inline-editor'].classList.add('hidden');
        els['cell-inline-editor'].classList.remove('standby');
        return;
      }
      setTimeout(updateKeyboardFocusMode, 80);
    });

    els['formula-input'].addEventListener('focus', () => {
      if (!state.editing.active) {
        state.editing = {
          active: true,
          mode: 'formula',
          col: state.sel.anchorCol,
          row: state.sel.anchorRow,
          initialText: els['formula-input'].value
        };
      }
      updateKeyboardFocusMode();
    });
    els['formula-input'].addEventListener('blur', () => {
      setTimeout(updateKeyboardFocusMode, 80);
    });
    els['formula-input'].addEventListener('input', () => {
      if (state.editing.mode === 'inline') {
        els['cell-inline-editor'].value = els['formula-input'].value;
      }
    });
    els['formula-input'].addEventListener('compositionstart', () => {
      state.isImeComposing = true;
    });
    els['formula-input'].addEventListener('compositionend', () => {
      state.isImeComposing = false;
      state.lastCompositionEndAt = performance.now();
    });
    els['formula-input'].addEventListener('keydown', (e) => {
      const isSafariImeConfirmEnter =
        e.key === 'Enter' &&
        state.lastCompositionEndAt > 0 &&
        (performance.now() - state.lastCompositionEndAt) < 35;
      if (state.isImeComposing || e.isComposing || e.keyCode === 229 || isSafariImeConfirmEnter) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        commitEditIfActive(true, true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelEdit(true);
      }
    });
    els['btn-formula-ok'].addEventListener('click', () => commitEditIfActive(false, true));
    els['btn-formula-cancel'].addEventListener('click', () => cancelEdit(true));

    const IME_SWITCH_KEYS = new Set([
      'Lang1', 'Lang2', 'KanaMode', 'Hiragana', 'Katakana',
      'HiraganaKatakana', 'Hankaku', 'Zenkaku', 'Process'
    ]);

    els['sheet-viewport'].addEventListener('keydown', (e) => {
      if (state.editing.active) return;
      if (IME_SWITCH_KEYS.has(e.key) || e.keyCode === 229) {
        noteHardwareKeyboardActivity(state.hwKbMode !== 'off');
        return;
      }
      noteHardwareKeyboardActivity(false);
      handleSelectionModeKeydown(e, true);
    });

    // 起動直後やボタン押下後などシート外にフォーカスがある状態でも矢印キー等で即移動可能にする
    document.addEventListener('keydown', (e) => {
      if (state.editing.active) return;
      if (
        e.target === els['cell-inline-editor'] ||
        e.target === els['formula-input'] ||
        els['sheet-viewport'].contains(e.target)
      ) {
        return;
      }
      const hasOpenModal =
        !els['print-modal'].classList.contains('hidden') ||
        !els['help-modal'].classList.contains('hidden') ||
        !els['font-size-modal'].classList.contains('hidden');
      if (hasOpenModal) return;

      const activeEl = document.activeElement;
      const activeTag = activeEl ? activeEl.tagName : '';
      if (
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'SELECT' ||
        (activeEl && activeEl.isContentEditable)
      ) {
        return;
      }

      const isInteractiveBtn = activeTag === 'BUTTON' || activeTag === 'A' || activeTag === 'LABEL';
      if (isInteractiveBtn && !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        return;
      }

      if (IME_SWITCH_KEYS.has(e.key) || e.keyCode === 229) {
        noteHardwareKeyboardActivity(state.hwKbMode !== 'off');
        return;
      }
      noteHardwareKeyboardActivity(false);
      handleSelectionModeKeydown(e, !isInteractiveBtn);
    });
  }

  /* =========================================================================
     オートフィル（連続入力・数式コピー）
     ========================================================================= */
  function performAutofill(targetCol, targetRow) {
    const sheet = currentSheet();
    const norm = getNormSel();
    const srcW = norm.c2 - norm.c1 + 1;
    const srcH = norm.r2 - norm.r1 + 1;

    if (targetRow <= norm.r2 && targetCol <= norm.c2) return;
    pushUndo();

    if (targetRow > norm.r2) {
      for (let c = norm.c1; c <= norm.c2; c++) {
        const lastCell = sheet.cells[`${c},${norm.r2}`];
        const prevCell = srcH >= 2 ? sheet.cells[`${c},${norm.r2 - 1}`] : null;
        const step = (lastCell && prevCell && isNumericValue(lastCell.raw) && isNumericValue(prevCell.raw))
          ? toNumber(lastCell.raw) - toNumber(prevCell.raw)
          : null;

        for (let r = norm.r2 + 1; r <= targetRow; r++) {
          const offset = r - norm.r2;
          const srcRow = norm.r1 + ((offset - 1) % srcH);
          const srcCell = sheet.cells[`${c},${srcRow}`];
          if (!srcCell) continue;
          const rawStr = String(srcCell.raw ?? '');
          let nextRaw = rawStr;
          if (rawStr.startsWith('=')) {
            nextRaw = adjustFormulaReferences(rawStr, 0, r - srcRow);
          } else if (step !== null && isNumericValue(lastCell.raw)) {
            nextRaw = String(toNumber(lastCell.raw) + step * offset);
          } else if (srcH === 1 && isNumericValue(rawStr)) {
            nextRaw = String(toNumber(rawStr) + offset);
          }
          sheet.cells[`${c},${r}`] = {
            raw: nextRaw,
            isText: srcCell.isText,
            style: srcCell.style ? { ...srcCell.style } : {}
          };
        }
      }
      state.sel.focusRow = targetRow;
    } else if (targetCol > norm.c2) {
      for (let r = norm.r1; r <= norm.r2; r++) {
        for (let c = norm.c2 + 1; c <= targetCol; c++) {
          const offset = c - norm.c2;
          const srcCol = norm.c1 + ((offset - 1) % srcW);
          const srcCell = sheet.cells[`${srcCol},${r}`];
          if (!srcCell) continue;
          const rawStr = String(srcCell.raw ?? '');
          const nextRaw = rawStr.startsWith('=') ? adjustFormulaReferences(rawStr, c - srcCol, 0) : rawStr;
          sheet.cells[`${c},${r}`] = {
            raw: nextRaw,
            isText: srcCell.isText,
            style: srcCell.style ? { ...srcCell.style } : {}
          };
        }
      }
      state.sel.focusCol = targetCol;
    }

    recalculateAll();
    refreshGridValues();
    if (state.chart.open) renderChartPanel();
    saveToLocalStorage();
    showToast('連続入力・コピーを行いました');
  }

  /* =========================================================================
     クリップボード（コピー・切り取り・貼り付け・消去）
     ========================================================================= */
  function copySelection(isCut = false) {
    const sheet = currentSheet();
    const norm = getNormSel();
    const items = [];
    for (let r = norm.r1; r <= norm.r2; r++) {
      for (let c = norm.c1; c <= norm.c2; c++) {
        const cell = sheet.cells[`${c},${r}`];
        items.push({
          dc: c - norm.c1,
          dr: r - norm.r1,
          srcCol: c,
          srcRow: r,
          cell: cell ? JSON.parse(JSON.stringify(cell)) : null
        });
      }
    }
    state.clipboard = {
      width: norm.c2 - norm.c1 + 1,
      height: norm.r2 - norm.r1 + 1,
      originCol: norm.c1,
      originRow: norm.r1,
      items
    };
    if (isCut) {
      clearSelectedCells();
      showToast('切り取りました（貼り付け先を選んでください）');
    } else {
      showToast('コピーしました');
    }
  }

  function pasteSelection(mode = 'all') {
    if (!state.clipboard) {
      showToast('先にコピーまたは切り取りをしてください');
      return;
    }
    pushUndo();
    const sheet = currentSheet();
    const destC = state.sel.anchorCol;
    const destR = state.sel.anchorRow;
    const dCol = destC - state.clipboard.originCol;
    const dRow = destR - state.clipboard.originRow;

    for (const item of state.clipboard.items) {
      const tc = destC + item.dc;
      const tr = destR + item.dr;
      if (tc >= sheet.cols || tr >= sheet.rows) continue;
      const key = `${tc},${tr}`;
      const existing = sheet.cells[key];

      if (!item.cell) {
        if (mode === 'all') {
          delete sheet.cells[key];
        } else if (mode === 'formula' || mode === 'values') {
          if (existing) {
            existing.raw = '';
            existing.value = '';
            existing.isText = false;
            if (!existing.style || Object.keys(existing.style).length === 0) delete sheet.cells[key];
          }
        } else if (mode === 'format') {
          if (existing) {
            existing.style = {};
            if (existing.raw === '' || existing.raw === undefined) delete sheet.cells[key];
          }
        }
        continue;
      }

      const src = JSON.parse(JSON.stringify(item.cell));
      if (mode === 'all') {
        if (typeof src.raw === 'string' && src.raw.startsWith('=')) {
          src.raw = adjustFormulaReferences(src.raw, dCol, dRow);
        }
        sheet.cells[key] = src;
      } else if (mode === 'formula') {
        let nextRaw = src.raw;
        if (typeof nextRaw === 'string' && nextRaw.startsWith('=')) {
          nextRaw = adjustFormulaReferences(nextRaw, dCol, dRow);
        }
        sheet.cells[key] = {
          raw: nextRaw,
          isText: src.isText,
          style: existing?.style ? { ...existing.style } : {}
        };
      } else if (mode === 'values') {
        const val = src.value !== undefined && src.value !== '' ? src.value : src.raw;
        const valStr = val === undefined || val === null ? '' : String(val);
        sheet.cells[key] = {
          raw: valStr,
          isText: valStr !== '' && !isNumericValue(valStr),
          style: existing?.style ? { ...existing.style } : {}
        };
      } else if (mode === 'format') {
        const nextStyle = src.style ? { ...src.style } : {};
        if (existing) {
          existing.style = nextStyle;
          if ((existing.raw === '' || existing.raw === undefined) && Object.keys(nextStyle).length === 0) {
            delete sheet.cells[key];
          }
        } else if (Object.keys(nextStyle).length > 0) {
          sheet.cells[key] = { raw: '', isText: false, style: nextStyle };
        }
      }
    }

    recalculateAll();
    refreshGridValues();
    if (state.chart.open) renderChartPanel();
    saveToLocalStorage();
    const labelMap = {
      all: '貼り付けました',
      formula: '値と数式のみ貼り付けました',
      values: '計算結果（値のみ）を貼り付けました',
      format: '書式のみ貼り付けました'
    };
    showToast(labelMap[mode] || '貼り付けました');
  }

  function clearSelectedCells(mode = 'all') {
    pushUndo();
    const sheet = currentSheet();
    const norm = getNormSel();
    const total = (norm.c2 - norm.c1 + 1) * (norm.r2 - norm.r1 + 1);

    function applyClearAt(key) {
      const cell = sheet.cells[key];
      if (!cell) return;
      if (mode === 'all') {
        delete sheet.cells[key];
      } else if (mode === 'values') {
        cell.raw = '';
        cell.value = '';
        cell.isText = false;
        if (!cell.style || Object.keys(cell.style).length === 0) {
          delete sheet.cells[key];
        }
      } else if (mode === 'format') {
        cell.style = {};
        if (cell.raw === '' || cell.raw === undefined) {
          delete sheet.cells[key];
        }
      }
    }

    if (total > 4000) {
      for (const key of Object.keys(sheet.cells)) {
        const [c, r] = key.split(',').map(Number);
        if (c >= norm.c1 && c <= norm.c2 && r >= norm.r1 && r <= norm.r2) {
          applyClearAt(key);
        }
      }
    } else {
      for (let r = norm.r1; r <= norm.r2; r++) {
        for (let c = norm.c1; c <= norm.c2; c++) {
          applyClearAt(`${c},${r}`);
        }
      }
    }
    recalculateAll();
    refreshGridValues();
    if (state.chart.open) renderChartPanel();
    saveToLocalStorage();
    if (mode === 'values') showToast('値と数式のみ消去しました（書式は残しています）');
    else if (mode === 'format') showToast('書式のみ消去しました');
  }

  /* =========================================================================
     スタイル・装飾適用
     ========================================================================= */
  function mutateSelectedStyles(mutator) {
    const norm = getNormSel();
    const total = (norm.c2 - norm.c1 + 1) * (norm.r2 - norm.r1 + 1);
    if (total > 5000) {
      showToast('範囲が広すぎます（装飾したい範囲を選んでください）');
      return;
    }
    pushUndo();
    const sheet = currentSheet();
    for (let r = norm.r1; r <= norm.r2; r++) {
      for (let c = norm.c1; c <= norm.c2; c++) {
        const key = `${c},${r}`;
        if (!sheet.cells[key]) {
          sheet.cells[key] = { raw: '', isText: false, style: {} };
        }
        if (!sheet.cells[key].style) sheet.cells[key].style = {};
        mutator(sheet.cells[key].style, sheet.cells[key]);
      }
    }
    refreshGridValues();
    saveToLocalStorage();
  }

  /* =========================================================================
     ワンクリック統計関数ボタン（式を打たずに合計・平均・標準偏差）
     ========================================================================= */
  function applyQuickFunction(fnName) {
    commitEditIfActive();
    const sheet = currentSheet();
    const norm = getNormSel();

    const labelMap = {
      SUM: '合計',
      AVERAGE: '平均',
      'STDEV.P': '標準偏差(全体)',
      'STDEV.S': '標準偏差(標本)',
      MAX: '最大',
      MIN: '最小',
      MEDIAN: '中央値',
      COUNT: '個数'
    };

    const isSingle = norm.c1 === norm.c2 && norm.r1 === norm.r2;
    const isEmptyAt = (c, r) => {
      const cell = sheet.cells[`${c},${r}`];
      return !cell || cell.raw === '' || cell.raw === undefined;
    };
    const isNumAt = (c, r) => {
      const cell = sheet.cells[`${c},${r}`];
      return cell && typeof cell.value === 'number' && Number.isFinite(cell.value);
    };

    pushUndo();
    let insertedCount = 0;

    if (isSingle) {
      const c = norm.c1;
      const r = norm.r1;
      if (isEmptyAt(c, r)) {
        let topR = r - 1;
        while (topR >= 0 && !isNumAt(c, topR)) topR--;
        if (topR >= 0) {
          let startR = topR;
          while (startR > 0 && isNumAt(c, startR - 1)) startR--;
          const refRange = `${formatCellAddress(c, startR)}:${formatCellAddress(c, topR)}`;
          setCellRawValue(c, r, `=${fnName}(${refRange})`, true);
          insertedCount = 1;
        } else {
          let leftC = c - 1;
          while (leftC >= 0 && !isNumAt(leftC, r)) leftC--;
          if (leftC >= 0) {
            let startC = leftC;
            while (startC > 0 && isNumAt(startC - 1, r)) startC--;
            const refRange = `${formatCellAddress(startC, r)}:${formatCellAddress(leftC, r)}`;
            setCellRawValue(c, r, `=${fnName}(${refRange})`, true);
            insertedCount = 1;
          }
        }
      } else {
        let startR = r;
        while (startR > 0 && isNumAt(c, startR - 1)) startR--;
        let endR = r;
        while (endR + 1 < sheet.rows && isNumAt(c, endR + 1)) endR++;
        const destR = Math.min(sheet.rows - 1, endR + 1);
        const refRange = `${formatCellAddress(c, startR)}:${formatCellAddress(c, endR)}`;
        setCellRawValue(c, destR, `=${fnName}(${refRange})`, true);
        state.sel = { anchorCol: c, anchorRow: destR, focusCol: c, focusRow: destR };
        insertedCount = 1;
      }
    } else {
      const rowSpan = norm.r2 - norm.r1 + 1;
      const colSpan = norm.c2 - norm.c1 + 1;

      if (rowSpan === 1 && colSpan > 1) {
        let destC = norm.c2 + 1;
        while (destC < sheet.cols && !isEmptyAt(destC, norm.r1)) destC++;
        if (destC >= sheet.cols) destC = norm.c2 + 1;
        if (destC < sheet.cols) {
          const refRange = `${formatCellAddress(norm.c1, norm.r1)}:${formatCellAddress(norm.c2, norm.r1)}`;
          setCellRawValue(destC, norm.r1, `=${fnName}(${refRange})`, true);
          state.sel = { anchorCol: destC, anchorRow: norm.r1, focusCol: destC, focusRow: norm.r1 };
          insertedCount = 1;
        }
      } else {
        let destR = norm.r2 + 1;
        while (destR < sheet.rows) {
          let allEmpty = true;
          for (let c = norm.c1; c <= norm.c2; c++) {
            if (!isEmptyAt(c, destR)) {
              allEmpty = false;
              break;
            }
          }
          if (allEmpty) break;
          destR++;
        }
        if (destR < sheet.rows) {
          for (let c = norm.c1; c <= norm.c2; c++) {
            let hasNum = false;
            for (let r = norm.r1; r <= norm.r2; r++) {
              if (isNumAt(c, r)) {
                hasNum = true;
                break;
              }
            }
            if (!hasNum && colSpan > 1) continue;
            const refRange = `${formatCellAddress(c, norm.r1)}:${formatCellAddress(c, norm.r2)}`;
            setCellRawValue(c, destR, `=${fnName}(${refRange})`, true);
            insertedCount++;
          }
          if (insertedCount > 0) {
            state.sel = { anchorCol: norm.c1, anchorRow: destR, focusCol: norm.c2, focusRow: destR };
          }
        }
      }
    }

    if (insertedCount === 0) {
      state.undoStack.pop();
      updateUndoRedoButtons();
      showToast(`計算したい数値のセル範囲を選んでから「${labelMap[fnName] || fnName}」を押してください`);
      return;
    }

    recalculateAll();
    refreshGridValues();
    if (state.chart.open) renderChartPanel();
    saveToLocalStorage();
    showToast(`${labelMap[fnName] || fnName}（=${fnName}(...)）を計算しました`);
  }

  /* =========================================================================
     並び替え（ソート）
     ========================================================================= */
  function isSummaryRow(sheet, row, c1, c2) {
    const aggRe = /^=\s*(SUM|AVERAGE|AVG|STDEV\.P|STDEVP|STDEV\.S|STDEV|VAR\.P|VAR\.S|MAX|MIN|MEDIAN|COUNT|COUNTA)\s*\(/i;
    const labelRe = /^(合計|小計|総計|平均|標準偏差|最大|最小|中央値|個数)/;
    const firstCell = sheet.cells[`${c1},${row}`];
    if (firstCell && typeof firstCell.raw === 'string' && labelRe.test(firstCell.raw.trim())) {
      return true;
    }
    for (let c = c1; c <= c2; c++) {
      const cell = sheet.cells[`${c},${row}`];
      if (cell && typeof cell.raw === 'string' && aggRe.test(cell.raw.trim())) {
        return true;
      }
    }
    return false;
  }

  function detectContiguousTable(sheet, col, row) {
    const hasData = (c, r) => {
      const cell = sheet.cells[`${c},${r}`];
      return cell && cell.raw !== '' && cell.raw !== undefined;
    };
    if (!hasData(col, row)) return null;

    let c1 = col;
    let c2 = col;
    let r1 = row;
    let r2 = row;
    while (c1 > 0 && hasData(c1 - 1, row)) c1--;
    while (c2 + 1 < sheet.cols && hasData(c2 + 1, row)) c2++;
    while (r1 > 0 && hasData(col, r1 - 1)) r1--;
    while (r2 + 1 < sheet.rows && hasData(col, r2 + 1)) r2++;

    if (!isSummaryRow(sheet, row, c1, c2)) {
      while (r2 > r1 && isSummaryRow(sheet, r2, c1, c2)) {
        r2--;
      }
    }

    return { c1, r1, c2, r2 };
  }

  function sortData(ascending) {
    commitEditIfActive();
    const sheet = currentSheet();
    let norm = getNormSel();
    const sortCol = state.sel.anchorCol;

    if (norm.c1 === norm.c2 && norm.r1 === norm.r2) {
      const autoRange = detectContiguousTable(sheet, norm.c1, norm.r1);
      if (!autoRange) {
        showToast('並び替えたい表のセルを選んでください');
        return;
      }
      norm = autoRange;
    }

    const hasHeader = els['chk-sort-header'].checked;
    const rowLock = els['chk-sort-row-lock'].checked;
    const startRow = hasHeader && norm.r2 > norm.r1 ? norm.r1 + 1 : norm.r1;
    const colStart = rowLock ? norm.c1 : sortCol;
    const colEnd = rowLock ? norm.c2 : sortCol;

    if (startRow >= norm.r2) {
      showToast('並び替えるデータ行が2行以上必要です');
      return;
    }

    pushUndo();

    const rowsData = [];
    for (let r = startRow; r <= norm.r2; r++) {
      const rowCells = [];
      for (let c = colStart; c <= colEnd; c++) {
        const cell = sheet.cells[`${c},${r}`];
        rowCells.push(cell ? JSON.parse(JSON.stringify(cell)) : null);
      }
      const keyCell = sheet.cells[`${sortCol},${r}`];
      const keyVal = keyCell ? (keyCell.value !== undefined ? keyCell.value : keyCell.raw) : '';
      rowsData.push({ rowCells, keyVal, origRow: r });
    }

    const jaCollator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });
    rowsData.sort((a, b) => {
      const va = a.keyVal;
      const vb = b.keyVal;
      const emptyA = va === '' || va === null || va === undefined;
      const emptyB = vb === '' || vb === null || vb === undefined;
      if (emptyA && emptyB) return 0;
      if (emptyA) return 1;
      if (emptyB) return -1;

      const numA = typeof va === 'number' && Number.isFinite(va);
      const numB = typeof vb === 'number' && Number.isFinite(vb);
      let cmp = 0;
      if (numA && numB) cmp = va - vb;
      else cmp = jaCollator.compare(String(va), String(vb));
      return ascending ? cmp : -cmp;
    });

    rowsData.forEach((item, idx) => {
      const destRow = startRow + idx;
      const dRow = destRow - item.origRow;
      item.rowCells.forEach((cell, cIdx) => {
        const destCol = colStart + cIdx;
        const key = `${destCol},${destRow}`;
        if (!cell) {
          delete sheet.cells[key];
        } else {
          if (typeof cell.raw === 'string' && cell.raw.startsWith('=') && dRow !== 0) {
            cell.raw = adjustFormulaReferences(cell.raw, 0, dRow);
          }
          sheet.cells[key] = cell;
        }
      });
    });

    recalculateAll();
    refreshGridValues();
    if (state.chart.open) renderChartPanel();
    saveToLocalStorage();
    showToast(`${colToLetter(sortCol)}列を基準に${ascending ? '小さい順（あ→ん）' : '大きい順（ん→あ）'}で並び替えました`);
  }

  /* =========================================================================
     グラフ機能
     ========================================================================= */
  function openChartWithType(chartType) {
    commitEditIfActive();
    const sheet = currentSheet();
    let norm = getNormSel();
    if (norm.c1 === norm.c2 && norm.r1 === norm.r2) {
      const auto = detectContiguousTable(sheet, norm.c1, norm.r1);
      if (auto) norm = auto;
    }

    state.chart.open = true;
    state.chart.type = chartType;
    state.chart.range = norm;
    if (!state.chart.title || state.chart.title === 'グラフ') {
      state.chart.title = `${state.docTitle} のグラフ`;
    }

    els['chart-drawer'].classList.remove('hidden');
    syncChartControlsFromState();
    renderChartPanel();
    saveToLocalStorage();
  }

  function syncChartControlsFromState() {
    els['chart-type-select'].value = state.chart.type;
    els['chart-title-input'].value = state.chart.title;
    const r = state.chart.range;
    els['chart-range-input'].value = `${formatCellAddress(r.c1, r.r1)}:${formatCellAddress(r.c2, r.r2)}`;
    els['chart-palette-select'].value = state.chart.palette;
    els['chart-fontsize-select'].value = String(state.chart.fontScale || 1);
    els['chart-show-values'].checked = state.chart.showValues;
    els['chart-show-legend'].checked = state.chart.showLegend;
  }

  function renderChartPanel() {
    if (!state.chart.open) return;
    const sheet = currentSheet();
    const data = global.ChartEngine.extractChartData(sheet, state.chart.range);
    const svg = global.ChartEngine.renderChartSvg(state.chart, data, 560, 360);
    els['chart-svg-container'].innerHTML = svg;
  }

  async function exportChartPng(shareMode = false) {
    const sheet = currentSheet();
    const data = global.ChartEngine.extractChartData(sheet, state.chart.range);
    const svg = global.ChartEngine.renderChartSvg(state.chart, data, 1000, 640);
    const blob = await global.ChartEngine.svgToPngBlob(svg, 1000, 640);
    const fileName = `${sanitizeFileName(state.chart.title || 'graph')}.png`;
    if (shareMode) {
      await shareOrDownloadBlob(blob, fileName, state.chart.title || 'グラフ画像');
    } else {
      downloadBlob(blob, fileName);
      showToast('グラフをPNG画像として保存しました');
    }
  }

  /* =========================================================================
     全画面モード & PWA アプリインストール
     ========================================================================= */
  function setupFullscreenAndInstall() {
    function updateFullscreenBtn() {
      const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      els['fullscreen-label'].textContent = isFs ? '元に戻す' : '全画面';
    }

    document.addEventListener('fullscreenchange', updateFullscreenBtn);
    document.addEventListener('webkitfullscreenchange', updateFullscreenBtn);

    els['btn-fullscreen'].addEventListener('click', async () => {
      const docEl = document.documentElement;
      const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      try {
        if (!isFs) {
          if (docEl.requestFullscreen) {
            await docEl.requestFullscreen();
          } else if (docEl.webkitRequestFullscreen) {
            docEl.webkitRequestFullscreen();
          } else {
            throw new Error('Fullscreen API unavailable');
          }
        } else {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        }
      } catch (_) {
        const collapsed = els['ribbon-body'].classList.toggle('collapsed');
        els['btn-ribbon-toggle'].textContent = collapsed ? '▼' : '▲';
        scheduleVirtualRender(true);
        showToast('ブラウザの制限時は「共有 → ホーム画面に追加」で全画面アプリ化できます（リボンを切り替えました）', 3600);
      }
    });

    global.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      els['btn-install-app'].classList.remove('hidden');
    });

    global.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      els['btn-install-app'].classList.add('hidden');
      showToast('アプリとしてインストールされました！');
    });

    async function triggerInstall() {
      if (state.deferredInstallPrompt) {
        state.deferredInstallPrompt.prompt();
        const choice = await state.deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          state.deferredInstallPrompt = null;
          els['btn-install-app'].classList.add('hidden');
        }
      } else {
        const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (isIos) {
          showToast('iPadは Safari の「共有(□↑) → ホーム画面に追加」で全画面アプリ化できます', 4000);
        } else {
          showToast('ブラウザのアドレスバー右端またはメニューから「アプリをインストール」を選べます', 4000);
        }
      }
    }

    els['btn-install-app'].addEventListener('click', triggerInstall);
    els['btn-file-install'].addEventListener('click', triggerInstall);
  }

  /* =========================================================================
     ファイル入出力・結果共有カード (ロイロノート / PNG / PDF / 印刷)
     ========================================================================= */
  function sanitizeFileName(name) {
    return (name || 'spreadsheet').replace(/[\\/:*?"<>|]/g, '_').trim() || 'spreadsheet';
  }

  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function shareOrDownloadBlob(blob, fileName) {
    const file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        // ロイロノート等でテキストカードが余分に作られないよう、ファイル単体のみ共有する
        await navigator.share({
          files: [file]
        });
        showToast('共有メニューを開きました');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    downloadBlob(blob, fileName);
    showToast('このブラウザでは共有シートが非対応のためファイルを保存しました');
  }

  async function handleFileOpen(file) {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const lower = file.name.toLowerCase();
      let sheets;
      if (lower.endsWith('.csv')) {
        const txt = global.ZipXlsx.decodeCsvBuffer(buf);
        sheets = global.ZipXlsx.parseCsv(txt);
      } else {
        sheets = await global.ZipXlsx.readXlsx(buf);
      }

      if (!sheets || sheets.length === 0) {
        showToast('シートが見つかりませんでした');
        return;
      }

      pushUndo();
      state.docTitle = file.name.replace(/\.(xlsx|csv)$/i, '');
      state.sheets = sheets;
      state.sheets.forEach(ensureSheetMinSize);
      state.activeSheetIdx = 0;
      state.sel = { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 };
      els['sheet-viewport'].scrollLeft = 0;
      els['sheet-viewport'].scrollTop = 0;
      els['doc-title-input'].value = state.docTitle;
      recalculateAll();
      renderAll();
      saveToLocalStorage();
      showToast(`「${file.name}」を読み込みました`);
    } catch (err) {
      showToast(`読み込みに失敗しました: ${err.message || err}`);
    }
  }

  async function exportXlsx(shareMode = false) {
    commitEditIfActive();
    recalculateAll();
    const blob = await global.ZipXlsx.writeXlsx(state.sheets);
    const fileName = `${sanitizeFileName(state.docTitle)}.xlsx`;
    if (shareMode) {
      await shareOrDownloadBlob(blob, fileName, state.docTitle);
    } else {
      downloadBlob(blob, fileName);
      showToast(`Excelファイル（${fileName}）を保存しました`);
    }
  }

  function exportCsv() {
    commitEditIfActive();
    recalculateAll();
    const blob = global.ZipXlsx.writeCsv(currentSheet());
    const fileName = `${sanitizeFileName(state.docTitle)}.csv`;
    downloadBlob(blob, fileName);
    showToast(`CSVファイル（${fileName}）を保存しました`);
  }

  function getExportOptions() {
    return {
      title: els['print-title-input'].value.trim(),
      orientation: els['print-orientation'].value,
      showNameBox: els['print-name-box'].value === 'yes',
      includeDefaultGrid: els['print-include-grid'].checked,
      includeHeaders: els['print-include-headers'].checked,
      includeChart: els['print-include-chart'].checked
    };
  }

  function getCurrentChartSvgForExport(opts) {
    if (!opts.includeChart || !state.chart.open) return null;
    const sheet = currentSheet();
    const data = global.ChartEngine.extractChartData(sheet, state.chart.range);
    return global.ChartEngine.renderChartSvg(state.chart, data, 600, 380);
  }

  let previewTimer = null;
  function updateExportPreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      if (els['print-modal'].classList.contains('hidden')) return;
      try {
        const opts = getExportOptions();
        const svg = getCurrentChartSvgForExport(opts);
        const canvas = await global.CardExporter.renderResultCanvas(currentSheet(), formatDisplayValue, svg, opts);
        const img = document.createElement('img');
        img.alt = '仕上がりプレビュー';
        img.src = canvas.toDataURL('image/png');
        els['export-preview-wrap'].replaceChildren(img);
      } catch (err) {
        els['export-preview-wrap'].textContent = `プレビュー生成エラー: ${err.message || err}`;
      }
    }, 60);
  }

  function openExportModal() {
    commitEditIfActive();
    recalculateAll();
    els['print-title-input'].value = state.docTitle === '無題のシート' ? '' : state.docTitle;
    els['print-modal'].classList.remove('hidden');
    updateExportPreview();
  }

  async function runCardExport(format, shareMode) {
    try {
      const opts = getExportOptions();
      const svg = getCurrentChartSvgForExport(opts);
      const canvas = await global.CardExporter.renderResultCanvas(currentSheet(), formatDisplayValue, svg, opts);
      const baseName = sanitizeFileName(opts.title || state.docTitle || '表計算結果');

      if (format === 'png') {
        const blob = await global.CardExporter.canvasToPngBlob(canvas);
        const fileName = `${baseName}.png`;
        if (shareMode) {
          await shareOrDownloadBlob(blob, fileName, opts.title || state.docTitle);
        } else {
          downloadBlob(blob, fileName);
          showToast(`PNG画像（${fileName}）を保存しました`);
        }
      } else {
        const blob = global.CardExporter.canvasToPdfBlob(canvas, opts.orientation);
        const fileName = `${baseName}.pdf`;
        if (shareMode) {
          await shareOrDownloadBlob(blob, fileName, opts.title || state.docTitle);
        } else {
          downloadBlob(blob, fileName);
          showToast(`PDF（${fileName}）を保存しました`);
        }
      }
    } catch (err) {
      showToast(`出力に失敗しました: ${err.message || err}`);
    }
  }

  function executePrint() {
    const opts = getExportOptions();
    const sheet = currentSheet();
    const bounds = global.CardExporter.getUsedBounds(sheet);

    let pageStyleEl = document.getElementById('dynamic-print-page-style');
    if (!pageStyleEl) {
      pageStyleEl = document.createElement('style');
      pageStyleEl.id = 'dynamic-print-page-style';
      document.head.appendChild(pageStyleEl);
    }
    pageStyleEl.textContent = `@media print { @page { size: A4 ${opts.orientation}; margin: 12mm; } }`;

    let html = '';
    if (opts.title || opts.showNameBox) {
      html += `<div class="print-header">
        <div class="print-title">${escapeHtml(opts.title)}</div>
        ${opts.showNameBox ? '<div class="print-name-box">年　　組　　番　氏名：＿＿＿＿＿＿＿＿＿＿</div>' : ''}
      </div>`;
    }

    html += `<table class="print-table ${opts.includeDefaultGrid ? '' : 'no-grid'}">`;
    if (opts.includeHeaders) {
      html += '<thead><tr><th style="background:#f1f5f9;"></th>';
      for (let c = 0; c <= bounds.maxC; c++) {
        html += `<th style="background:#f1f5f9;text-align:center;">${colToLetter(c)}</th>`;
      }
      html += '</tr></thead>';
    }
    html += '<tbody>';
    for (let r = 0; r <= bounds.maxR; r++) {
      html += '<tr>';
      if (opts.includeHeaders) {
        html += `<th style="background:#f1f5f9;text-align:center;">${r + 1}</th>`;
      }
      for (let c = 0; c <= bounds.maxC; c++) {
        const cell = sheet.cells[`${c},${r}`];
        const disp = formatDisplayValue(cell);
        const st = cell?.style || {};
        const styles = [];
        if (st.bold) styles.push('font-weight:700');
        if (st.fontSize) styles.push(`font-size:${st.fontSize}px`);
        if (st.color) styles.push(`color:${st.color}`);
        if (st.bg) styles.push(`background-color:${st.bg}`);
        if (st.align) styles.push(`text-align:${st.align}`);
        else if (typeof cell?.value === 'number') styles.push('text-align:right');
        const cls = st.border ? 'has-border' : '';
        html += `<td class="${cls}" style="${styles.join(';')}">${escapeHtml(disp)}</td>`;
      }
      html += '</tr>';
    }
    html += '</tbody></table>';

    if (opts.includeChart && state.chart.open) {
      const data = global.ChartEngine.extractChartData(sheet, state.chart.range);
      const svg = global.ChartEngine.renderChartSvg(state.chart, data, 620, 380);
      html += `<div class="print-chart-box">${svg}</div>`;
    }

    els['print-area'].innerHTML = html;
    els['print-modal'].classList.add('hidden');
    setTimeout(() => global.print(), 80);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* =========================================================================
     サンプル教材の読み込み
     ========================================================================= */
  function loadSampleById(sampleId) {
    const sample = (global.SampleWorkbooks || []).find((s) => s.id === sampleId);
    if (!sample) return;
    commitEditIfActive();
    pushUndo();
    state.docTitle = sample.fileName;
    state.sheets = JSON.parse(JSON.stringify(sample.sheets));
    state.sheets.forEach(ensureSheetMinSize);
    state.activeSheetIdx = 0;
    state.sel = { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 };
    els['sheet-viewport'].scrollLeft = 0;
    els['sheet-viewport'].scrollTop = 0;
    els['doc-title-input'].value = state.docTitle;
    recalculateAll();

    if (sample.recommendedChart) {
      state.chart.open = true;
      state.chart.type = sample.recommendedChart.type;
      state.chart.range = { ...sample.recommendedChart.range };
      state.chart.title = sample.recommendedChart.title;
      state.chart.palette = sample.recommendedChart.palette || 'cud';
      els['chart-drawer'].classList.remove('hidden');
      syncChartControlsFromState();
    }

    renderAll();
    saveToLocalStorage();
    showToast(`おてほん「${sample.title}」を開きました`);
  }

  /* =========================================================================
     リボン・UIイベントバインド
     ========================================================================= */
  function toggleRibbonCollapse() {
    const collapsed = els['ribbon-body'].classList.toggle('collapsed');
    els['btn-ribbon-toggle'].textContent = collapsed ? '▼' : '▲';
    scheduleVirtualRender(true);
  }

  function bindUiEvents() {
    let lastTabClickTime = 0;
    let lastTabEl = null;
    let expandedOnPrevTap = false;

    document.querySelectorAll('.ribbon-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const now = Date.now();
        const isAlreadyActive = tabBtn.classList.contains('active');
        const isCollapsed = els['ribbon-body'].classList.contains('collapsed');
        const isDoubleTap = lastTabEl === tabBtn && (now - lastTabClickTime) < 420;

        if (isDoubleTap) {
          lastTabClickTime = 0;
          if (expandedOnPrevTap) {
            expandedOnPrevTap = false;
            return;
          }
          if (isAlreadyActive) {
            toggleRibbonCollapse();
            return;
          }
        }

        lastTabClickTime = now;
        lastTabEl = tabBtn;
        expandedOnPrevTap = isCollapsed;

        document.querySelectorAll('.ribbon-tab').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        document.querySelectorAll('.ribbon-pane').forEach((p) => p.classList.remove('active'));
        tabBtn.classList.add('active');
        tabBtn.setAttribute('aria-selected', 'true');
        const targetPane = document.querySelector(`.ribbon-pane[data-pane="${tabBtn.dataset.tab}"]`);
        if (targetPane) targetPane.classList.add('active');
        if (isCollapsed) {
          els['ribbon-body'].classList.remove('collapsed');
          els['btn-ribbon-toggle'].textContent = '▲';
          scheduleVirtualRender(true);
        }
      });
    });

    els['btn-ribbon-toggle'].addEventListener('click', toggleRibbonCollapse);

    els['doc-title-input'].addEventListener('change', () => {
      state.docTitle = els['doc-title-input'].value.trim() || '無題のシート';
      els['doc-title-input'].value = state.docTitle;
      saveToLocalStorage();
    });

    els['btn-undo'].addEventListener('click', undo);
    els['btn-redo'].addEventListener('click', redo);
    els['btn-quick-share-card'].addEventListener('click', openExportModal);
    els['btn-pure-focus'].addEventListener('click', () => {
      state.manualPureFocus = !state.manualPureFocus;
      updateKeyboardFocusMode();
      if (state.manualPureFocus) {
        showToast('セル集中モード（右上の「✓ 完了」で元に戻ります）');
      }
    });

    // キーボード集中モード用フローティングバー
    [els['btn-kb-eq'], els['btn-kb-next'], els['btn-kb-done']].forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
    });
    els['btn-kb-eq'].addEventListener('click', () => {
      if (!state.editing.active) {
        startInlineEdit(state.sel.anchorCol, state.sel.anchorRow, '=');
      } else {
        insertTextIntoActiveFormula('=');
      }
    });
    els['btn-kb-next'].addEventListener('click', () => {
      const sheet = currentSheet();
      const curCol = state.editing.active ? state.editing.col : state.sel.anchorCol;
      const curRow = state.editing.active ? state.editing.row : state.sel.anchorRow;
      commitEditIfActive(false);
      const nextR = Math.min(sheet.rows - 1, curRow + 1);
      state.sel = { anchorCol: curCol, anchorRow: nextR, focusCol: curCol, focusRow: nextR };
      updateSelectionVisuals();
      startInlineEdit(curCol, nextR);
    });
    els['btn-kb-done'].addEventListener('click', () => {
      commitEditIfActive(false);
      state.manualPureFocus = false;
      state.keyboardOpen = false;
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
      updateKeyboardFocusMode();
    });
    els['btn-cache-refresh'].addEventListener('click', () => {
      showToast('キャッシュを削除して最新版を読み込みます…');
      setTimeout(() => global.CacheGuard.forceClearCacheAndReload(), 200);
    });

    els['btn-touch-mode'].addEventListener('click', () => {
      state.touchMode = state.touchMode === 'select' ? 'pan' : 'select';
      const isSelect = state.touchMode === 'select';
      els['touch-mode-label'].textContent = isSelect ? '1本指:選択 / 2本指:移動' : '1本指:表移動モード';
      els['btn-touch-mode'].classList.toggle('mode-select', isSelect);
      els['btn-touch-mode'].classList.toggle('mode-pan', !isSelect);
      els['sheet-viewport'].classList.toggle('pan-touch-mode', !isSelect);
    });

    els['btn-hw-kb'].addEventListener('click', () => {
      const order = ['auto', 'on', 'off'];
      const next = order[(order.indexOf(state.hwKbMode) + 1) % order.length];
      state.hwKbMode = next;
      if (next === 'off') {
        state.hwKbDetected = false;
      }
      saveHwKbMode();
      updateHwKbButtonUi();
      if (!state.editing.active) {
        rearmSelectionFocus();
      }
      const messages = {
        auto: '物理KB待機: 自動（かな入力を自動検知します）',
        on: '物理KB待機: 常時ON（タッチ後も1文字目からかな入力可）',
        off: '物理KB待機: OFF（タッチ専用／画面キーボードを抑止）'
      };
      showToast(messages[next]);
    });

    function hideLongPressMenu() {
      els['longpress-menu'].classList.add('hidden');
    }

    function showLongPressMenu(anchorEl, titleText, items) {
      const menu = els['longpress-menu'];
      const frag = document.createDocumentFragment();
      const titleDiv = document.createElement('div');
      titleDiv.className = 'lp-menu-title';
      titleDiv.textContent = titleText;
      frag.appendChild(titleDiv);

      items.forEach((item) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `lp-menu-item${item.danger ? ' danger' : ''}`;
        b.textContent = item.label;
        b.addEventListener('click', () => {
          hideLongPressMenu();
          item.action();
        });
        frag.appendChild(b);
      });

      menu.replaceChildren(frag);
      menu.classList.remove('hidden');

      const rect = anchorEl.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const left = Math.max(8, Math.min(global.innerWidth - menuRect.width - 8, rect.left));
      const top = Math.min(global.innerHeight - menuRect.height - 8, rect.bottom + 6);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    }

    function attachLongPressAction(btn, defaultAction, menuTitle, menuItems) {
      let timer = null;
      let triggered = false;

      btn.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        triggered = false;
        clearTimeout(timer);
        timer = setTimeout(() => {
          triggered = true;
          showLongPressMenu(btn, menuTitle, menuItems);
        }, 420);
      });

      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => {
        btn.addEventListener(ev, () => clearTimeout(timer));
      });

      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        clearTimeout(timer);
        triggered = true;
        showLongPressMenu(btn, menuTitle, menuItems);
      });

      btn.addEventListener('click', (e) => {
        if (triggered) {
          e.preventDefault();
          e.stopImmediatePropagation();
          triggered = false;
          return;
        }
        hideLongPressMenu();
        defaultAction();
      });
    }

    document.addEventListener('pointerdown', (e) => {
      if (!els['longpress-menu'].classList.contains('hidden') && !e.target.closest('#longpress-menu')) {
        hideLongPressMenu();
      }
    });

    els['btn-copy'].addEventListener('click', () => copySelection(false));
    els['btn-cut'].addEventListener('click', () => copySelection(true));

    attachLongPressAction(
      els['btn-paste'],
      () => pasteSelection('all'),
      '貼り付け方法を選択',
      [
        { label: '📌 すべて貼り付け（標準）', action: () => pasteSelection('all') },
        { label: '🔢 値と数式のみ貼り付け', action: () => pasteSelection('formula') },
        { label: '📄 計算結果（値のみ）貼り付け', action: () => pasteSelection('values') },
        { label: '🎨 書式のみ貼り付け', action: () => pasteSelection('format') }
      ]
    );

    attachLongPressAction(
      els['btn-clear-cells'],
      () => clearSelectedCells('all'),
      '消去する内容を選択',
      [
        { label: '🧹 すべてを消去（標準）', action: () => clearSelectedCells('all'), danger: true },
        { label: '📝 値・数式のみ消去（書式は残す）', action: () => clearSelectedCells('values') },
        { label: '🎨 書式のみ消去（文字は残す）', action: () => clearSelectedCells('format') }
      ]
    );

    // 文字の大きさ設定（基本13 / 中16 / 大20 / 自由ポイント）
    function applyFontSizeChoice(px) {
      if (!px || px === 13) {
        mutateSelectedStyles((st) => { delete st.fontSize; });
      } else {
        const clamped = Math.max(8, Math.min(48, Math.round(px)));
        mutateSelectedStyles((st) => { st.fontSize = clamped; });
      }
    }

    function openCustomFontSizeModal() {
      const activeCell = currentSheet().cells[`${state.sel.anchorCol},${state.sel.anchorRow}`];
      els['input-custom-fontsize'].value = String(activeCell?.style?.fontSize || 16);
      els['font-size-modal'].classList.remove('hidden');
      setTimeout(() => els['input-custom-fontsize'].select(), 30);
    }

    els['select-font-size'].addEventListener('change', (e) => {
      const val = e.target.value;
      if (val === '__custom__') {
        const activeCell = currentSheet().cells[`${state.sel.anchorCol},${state.sel.anchorRow}`];
        syncFontSizeSelect(activeCell?.style?.fontSize);
        openCustomFontSizeModal();
      } else if (val === '') {
        applyFontSizeChoice(13);
      } else {
        applyFontSizeChoice(Number(val));
      }
    });

    els['btn-fs-minus'].addEventListener('click', () => {
      const cur = Number(els['input-custom-fontsize'].value) || 16;
      els['input-custom-fontsize'].value = String(Math.max(8, cur - 1));
    });
    els['btn-fs-plus'].addEventListener('click', () => {
      const cur = Number(els['input-custom-fontsize'].value) || 16;
      els['input-custom-fontsize'].value = String(Math.min(48, cur + 1));
    });
    document.querySelectorAll('.fs-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        els['input-custom-fontsize'].value = chip.dataset.fs;
      });
    });
    els['btn-fs-modal-close'].addEventListener('click', () => els['font-size-modal'].classList.add('hidden'));
    els['btn-fs-cancel'].addEventListener('click', () => els['font-size-modal'].classList.add('hidden'));
    els['btn-fs-apply'].addEventListener('click', () => {
      const pt = Number(els['input-custom-fontsize'].value);
      if (Number.isFinite(pt)) {
        applyFontSizeChoice(pt);
      }
      els['font-size-modal'].classList.add('hidden');
    });

    els['btn-bold'].addEventListener('click', () => {
      const activeCell = currentSheet().cells[`${state.sel.anchorCol},${state.sel.anchorRow}`];
      const nextBold = !(activeCell?.style?.bold);
      mutateSelectedStyles((st) => { st.bold = nextBold; });
    });
    els['input-text-color'].addEventListener('input', (e) => {
      mutateSelectedStyles((st) => { st.color = e.target.value; });
    });
    els['input-bg-color'].addEventListener('input', (e) => {
      mutateSelectedStyles((st) => { st.bg = e.target.value; });
    });
    els['btn-bg-clear'].addEventListener('click', () => {
      mutateSelectedStyles((st) => { delete st.bg; });
    });
    els['btn-border'].addEventListener('click', () => {
      const activeCell = currentSheet().cells[`${state.sel.anchorCol},${state.sel.anchorRow}`];
      const nextBorder = !(activeCell?.style?.border);
      mutateSelectedStyles((st) => { st.border = nextBorder; });
    });
    els['btn-align-left'].addEventListener('click', () => mutateSelectedStyles((st) => { st.align = 'left'; }));
    els['btn-align-center'].addEventListener('click', () => mutateSelectedStyles((st) => { st.align = 'center'; }));
    els['btn-align-right'].addEventListener('click', () => mutateSelectedStyles((st) => { st.align = 'right'; }));
    els['select-numfmt'].addEventListener('change', (e) => {
      const val = e.target.value;
      mutateSelectedStyles((st) => {
        if (val) {
          st.numFmt = val;
          if (val === 'int') st.decimals = 0;
          else if (val === 'dec1') st.decimals = 1;
          else if (val === 'dec2') st.decimals = 2;
          else delete st.decimals;
        } else {
          delete st.numFmt;
          delete st.decimals;
        }
      });
    });

    function adjustDecimals(delta) {
      mutateSelectedStyles((st, cell) => {
        const cur = inferCurrentDecimals(cell);
        const next = Math.max(0, Math.min(10, cur + delta));
        st.decimals = next;
        if (st.numFmt !== 'percent' && st.numFmt !== 'yen') {
          if (next === 0) st.numFmt = 'int';
          else if (next === 1) st.numFmt = 'dec1';
          else if (next === 2) st.numFmt = 'dec2';
          else delete st.numFmt;
        }
      });
    }

    els['btn-dec-inc'].addEventListener('click', () => adjustDecimals(1));
    els['btn-dec-dec'].addEventListener('click', () => adjustDecimals(-1));
    els['select-round-mode'].addEventListener('change', (e) => {
      const mode = e.target.value || 'round';
      mutateSelectedStyles((st) => {
        if (mode === 'round') delete st.roundMode;
        else st.roundMode = mode;
      });
      const activeCell = currentSheet().cells[`${state.sel.anchorCol},${state.sel.anchorRow}`];
      const hasExplicitDec = typeof activeCell?.style?.decimals === 'number' ||
        ['int', 'dec1', 'dec2', 'percent', 'yen'].includes(activeCell?.style?.numFmt || '');
      if (!hasExplicitDec) {
        const label = mode === 'ceil' ? '切り上げ' : (mode === 'floor' ? '切り捨て' : '四捨五入');
        showToast(`まるめ方を「${label}」にしました（「小数減 / 小数増」で桁数を変えると反映されます）`);
      }
    });

    els['btn-col-wider'].addEventListener('click', () => {
      const sheet = currentSheet();
      const norm = getNormSel();
      pushUndo();
      for (let c = norm.c1; c <= norm.c2; c++) {
        sheet.colWidths[c] = Math.min(280, (sheet.colWidths[c] || DEFAULT_COL_WIDTH) + 24);
      }
      renderGrid();
      saveToLocalStorage();
    });
    els['btn-col-narrower'].addEventListener('click', () => {
      const sheet = currentSheet();
      const norm = getNormSel();
      pushUndo();
      for (let c = norm.c1; c <= norm.c2; c++) {
        sheet.colWidths[c] = Math.max(54, (sheet.colWidths[c] || DEFAULT_COL_WIDTH) - 24);
      }
      renderGrid();
      saveToLocalStorage();
    });

    document.querySelectorAll('[data-fn]').forEach((btn) => {
      btn.addEventListener('click', () => applyQuickFunction(btn.dataset.fn));
    });

    els['btn-toggle-keypad'].addEventListener('click', () => {
      els['math-keypad-bar'].classList.toggle('hidden');
      scheduleVirtualRender(true);
    });
    document.querySelectorAll('.kp-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('click', () => insertTextIntoActiveFormula(btn.dataset.ins));
    });
    els['btn-autofill-step'].addEventListener('click', () => {
      const norm = getNormSel();
      const nextR = Math.min(currentSheet().rows - 1, norm.r2 + 5);
      performAutofill(norm.c2, nextR);
    });

    els['btn-sort-asc'].addEventListener('click', () => sortData(true));
    els['btn-sort-desc'].addEventListener('click', () => sortData(false));

    function shiftChartRangeOnInsertDelete(axis, index, delta) {
      if (!state.chart.open) return;
      const rng = state.chart.range;
      const isRow = axis === 'row';
      const v1 = isRow ? rng.r1 : rng.c1;
      const v2 = isRow ? rng.r2 : rng.c2;
      let nv1 = v1;
      let nv2 = v2;
      if (delta > 0) {
        if (v1 >= index) nv1 += delta;
        if (v2 >= index) nv2 += delta;
      } else {
        const del = -delta;
        if (v1 >= index + del) nv1 = Math.max(0, v1 - del);
        else if (v1 >= index) nv1 = index;
        if (v2 >= index + del) nv2 = Math.max(nv1, v2 - del);
        else if (v2 >= index) nv2 = Math.max(nv1, index - 1);
      }
      if (isRow) {
        rng.r1 = nv1;
        rng.r2 = nv2;
      } else {
        rng.c1 = nv1;
        rng.c2 = nv2;
      }
      syncChartControlsFromState();
    }

    function insertRowsAt(insertIndex, count = 1) {
      commitEditIfActive();
      const sheet = currentSheet();
      pushUndo();

      let maxRowNeeded = sheet.rows;
      for (const key of Object.keys(sheet.cells)) {
        const [, r] = key.split(',').map(Number);
        if (r >= insertIndex && r + count >= maxRowNeeded) {
          maxRowNeeded = Math.min(MAX_ROWS, r + count + 1);
        }
      }
      sheet.rows = Math.max(sheet.rows, maxRowNeeded);

      const nextCells = {};
      for (const [key, cell] of Object.entries(sheet.cells)) {
        const [c, r] = key.split(',').map(Number);
        const nr = r >= insertIndex ? r + count : r;
        if (nr >= sheet.rows) continue;
        const cloned = {
          ...cell,
          style: cell.style ? { ...cell.style } : {}
        };
        if (typeof cloned.raw === 'string' && cloned.raw.startsWith('=')) {
          cloned.raw = shiftFormulaOnInsertDelete(cloned.raw, 'row', insertIndex, count);
        }
        nextCells[`${c},${nr}`] = cloned;
      }
      sheet.cells = nextCells;
      shiftChartRangeOnInsertDelete('row', insertIndex, count);

      state.sel = {
        anchorCol: 0,
        anchorRow: insertIndex,
        focusCol: sheet.cols - 1,
        focusRow: Math.min(sheet.rows - 1, insertIndex + count - 1)
      };
      recalculateAll();
      renderGrid();
      if (state.chart.open) renderChartPanel();
      saveToLocalStorage();
      showToast(`${insertIndex + 1}行目に ${count} 行を挿入しました`);
    }

    function insertColsAt(insertIndex, count = 1) {
      commitEditIfActive();
      const sheet = currentSheet();
      pushUndo();

      let maxColNeeded = sheet.cols;
      for (const key of Object.keys(sheet.cells)) {
        const [c] = key.split(',').map(Number);
        if (c >= insertIndex && c + count >= maxColNeeded) {
          maxColNeeded = Math.min(MAX_COLS, c + count + 1);
        }
      }
      sheet.cols = Math.max(sheet.cols, maxColNeeded);

      const nextWidths = {};
      for (const [cStr, w] of Object.entries(sheet.colWidths || {})) {
        const c = Number(cStr);
        const nc = c >= insertIndex ? c + count : c;
        if (nc < sheet.cols) nextWidths[nc] = w;
      }
      sheet.colWidths = nextWidths;

      const nextCells = {};
      for (const [key, cell] of Object.entries(sheet.cells)) {
        const [c, r] = key.split(',').map(Number);
        const nc = c >= insertIndex ? c + count : c;
        if (nc >= sheet.cols) continue;
        const cloned = {
          ...cell,
          style: cell.style ? { ...cell.style } : {}
        };
        if (typeof cloned.raw === 'string' && cloned.raw.startsWith('=')) {
          cloned.raw = shiftFormulaOnInsertDelete(cloned.raw, 'col', insertIndex, count);
        }
        nextCells[`${nc},${r}`] = cloned;
      }
      sheet.cells = nextCells;
      shiftChartRangeOnInsertDelete('col', insertIndex, count);

      state.sel = {
        anchorCol: insertIndex,
        anchorRow: 0,
        focusCol: Math.min(sheet.cols - 1, insertIndex + count - 1),
        focusRow: sheet.rows - 1
      };
      recalculateAll();
      renderGrid();
      if (state.chart.open) renderChartPanel();
      saveToLocalStorage();
      showToast(`${colToLetter(insertIndex)}列の位置に ${count} 列を挿入しました`);
    }

    function deleteRowsAt(delIndex, count = 1) {
      commitEditIfActive();
      const sheet = currentSheet();
      if (count >= sheet.rows) {
        showToast('すべての行を削除することはできません');
        return;
      }
      pushUndo();

      const nextCells = {};
      for (const [key, cell] of Object.entries(sheet.cells)) {
        const [c, r] = key.split(',').map(Number);
        if (r >= delIndex && r < delIndex + count) continue;
        const nr = r >= delIndex + count ? r - count : r;
        const cloned = {
          ...cell,
          style: cell.style ? { ...cell.style } : {}
        };
        if (typeof cloned.raw === 'string' && cloned.raw.startsWith('=')) {
          cloned.raw = shiftFormulaOnInsertDelete(cloned.raw, 'row', delIndex, -count);
        }
        nextCells[`${c},${nr}`] = cloned;
      }
      sheet.cells = nextCells;
      shiftChartRangeOnInsertDelete('row', delIndex, -count);

      const focusR = Math.min(sheet.rows - 1, delIndex);
      state.sel = { anchorCol: 0, anchorRow: focusR, focusCol: sheet.cols - 1, focusRow: focusR };
      recalculateAll();
      renderGrid();
      if (state.chart.open) renderChartPanel();
      saveToLocalStorage();
      showToast(`${delIndex + 1}行目から ${count} 行を削除しました`);
    }

    function deleteColsAt(delIndex, count = 1) {
      commitEditIfActive();
      const sheet = currentSheet();
      if (count >= sheet.cols) {
        showToast('すべての列を削除することはできません');
        return;
      }
      pushUndo();

      const nextWidths = {};
      for (const [cStr, w] of Object.entries(sheet.colWidths || {})) {
        const c = Number(cStr);
        if (c >= delIndex && c < delIndex + count) continue;
        const nc = c >= delIndex + count ? c - count : c;
        nextWidths[nc] = w;
      }
      sheet.colWidths = nextWidths;

      const nextCells = {};
      for (const [key, cell] of Object.entries(sheet.cells)) {
        const [c, r] = key.split(',').map(Number);
        if (c >= delIndex && c < delIndex + count) continue;
        const nc = c >= delIndex + count ? c - count : c;
        const cloned = {
          ...cell,
          style: cell.style ? { ...cell.style } : {}
        };
        if (typeof cloned.raw === 'string' && cloned.raw.startsWith('=')) {
          cloned.raw = shiftFormulaOnInsertDelete(cloned.raw, 'col', delIndex, -count);
        }
        nextCells[`${nc},${r}`] = cloned;
      }
      sheet.cells = nextCells;
      shiftChartRangeOnInsertDelete('col', delIndex, -count);

      const focusC = Math.min(sheet.cols - 1, delIndex);
      state.sel = { anchorCol: focusC, anchorRow: 0, focusCol: focusC, focusRow: sheet.rows - 1 };
      recalculateAll();
      renderGrid();
      if (state.chart.open) renderChartPanel();
      saveToLocalStorage();
      showToast(`${colToLetter(delIndex)}列から ${count} 列を削除しました`);
    }

    // 見出し選択フローティングバー操作
    els['btn-ctx-insert-before'].addEventListener('click', () => {
      const norm = getNormSel();
      if (els['header-action-bar'].dataset.mode === 'row') {
        insertRowsAt(norm.r1, norm.r2 - norm.r1 + 1);
      } else {
        insertColsAt(norm.c1, norm.c2 - norm.c1 + 1);
      }
    });
    els['btn-ctx-insert-after'].addEventListener('click', () => {
      const norm = getNormSel();
      if (els['header-action-bar'].dataset.mode === 'row') {
        insertRowsAt(norm.r2 + 1, norm.r2 - norm.r1 + 1);
      } else {
        insertColsAt(norm.c2 + 1, norm.c2 - norm.c1 + 1);
      }
    });
    els['btn-ctx-delete'].addEventListener('click', () => {
      const norm = getNormSel();
      if (els['header-action-bar'].dataset.mode === 'row') {
        deleteRowsAt(norm.r1, norm.r2 - norm.r1 + 1);
      } else {
        deleteColsAt(norm.c1, norm.c2 - norm.c1 + 1);
      }
    });
    els['btn-ctx-close'].addEventListener('click', () => {
      state.headerBarDismissed = true;
      els['header-action-bar'].classList.add('hidden');
    });

    // リボン側の行/列挿入・削除ボタン
    els['btn-rib-insert-row-above'].addEventListener('click', () => {
      const norm = getNormSel();
      insertRowsAt(norm.r1, norm.r2 - norm.r1 + 1);
    });
    els['btn-rib-insert-col-left'].addEventListener('click', () => {
      const norm = getNormSel();
      insertColsAt(norm.c1, norm.c2 - norm.c1 + 1);
    });
    els['btn-rib-delete-rowcol'].addEventListener('click', () => {
      const sheet = currentSheet();
      const norm = getNormSel();
      const isFullRows = norm.c1 === 0 && norm.c2 === sheet.cols - 1;
      const isFullCols = norm.r1 === 0 && norm.r2 === sheet.rows - 1;
      if (isFullRows && !isFullCols) {
        deleteRowsAt(norm.r1, norm.r2 - norm.r1 + 1);
      } else if (isFullCols && !isFullRows) {
        deleteColsAt(norm.c1, norm.c2 - norm.c1 + 1);
      } else {
        showToast('削除したい行見出し（数字）または列見出し（A,B...）を選んでください');
      }
    });

    els['btn-insert-row'].addEventListener('click', () => {
      const sheet = currentSheet();
      if (sheet.rows >= MAX_ROWS) {
        showToast(`行は最大${MAX_ROWS}行までです`);
        return;
      }
      pushUndo();
      sheet.rows = Math.min(MAX_ROWS, sheet.rows + 100);
      renderGrid();
      saveToLocalStorage();
      showToast(`行を増やしました（現在 ${sheet.rows} 行）`);
    });
    els['btn-insert-col'].addEventListener('click', () => {
      const sheet = currentSheet();
      if (sheet.cols >= MAX_COLS) {
        showToast(`列は最大${MAX_COLS}列までです`);
        return;
      }
      pushUndo();
      sheet.cols = Math.min(MAX_COLS, sheet.cols + 5);
      renderGrid();
      saveToLocalStorage();
      showToast(`列を増やしました（現在 ${sheet.cols} 列）`);
    });
    els['btn-delete-row'].addEventListener('click', () => clearSelectedCells('all'));

    els['btn-add-sheet'].addEventListener('click', () => {
      commitEditIfActive();
      pushUndo();
      const nextNum = state.sheets.length + 1;
      state.sheets.push(createEmptySheet(`シート${nextNum}`));
      state.activeSheetIdx = state.sheets.length - 1;
      state.sel = { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 };
      els['sheet-viewport'].scrollLeft = 0;
      els['sheet-viewport'].scrollTop = 0;
      renderAll();
      saveToLocalStorage();
    });

    document.querySelectorAll('[data-chart]').forEach((btn) => {
      btn.addEventListener('click', () => openChartWithType(btn.dataset.chart));
    });
    els['btn-chart-panel-toggle'].addEventListener('click', () => {
      state.chart.open = !state.chart.open;
      els['chart-drawer'].classList.toggle('hidden', !state.chart.open);
      if (state.chart.open) {
        syncChartControlsFromState();
        renderChartPanel();
      }
      scheduleVirtualRender(true);
    });
    els['btn-chart-close'].addEventListener('click', () => {
      state.chart.open = false;
      els['chart-drawer'].classList.add('hidden');
      saveToLocalStorage();
      scheduleVirtualRender(true);
    });
    els['btn-chart-refresh-range'].addEventListener('click', () => {
      const sheet = currentSheet();
      let norm = getNormSel();
      if (norm.c1 === norm.c2 && norm.r1 === norm.r2) {
        const auto = detectContiguousTable(sheet, norm.c1, norm.r1);
        if (auto) norm = auto;
      }
      state.chart.range = norm;
      syncChartControlsFromState();
      renderChartPanel();
      saveToLocalStorage();
      showToast('選択範囲でグラフを更新しました');
    });
    els['chart-type-select'].addEventListener('change', (e) => {
      state.chart.type = e.target.value;
      renderChartPanel();
      saveToLocalStorage();
    });
    els['chart-title-input'].addEventListener('input', (e) => {
      state.chart.title = e.target.value;
      renderChartPanel();
      saveToLocalStorage();
    });
    els['chart-palette-select'].addEventListener('change', (e) => {
      state.chart.palette = e.target.value;
      renderChartPanel();
      saveToLocalStorage();
    });
    els['chart-fontsize-select'].addEventListener('change', (e) => {
      state.chart.fontScale = Number(e.target.value) || 1;
      renderChartPanel();
      saveToLocalStorage();
    });
    els['chart-show-values'].addEventListener('change', (e) => {
      state.chart.showValues = e.target.checked;
      renderChartPanel();
      saveToLocalStorage();
    });
    els['chart-show-legend'].addEventListener('change', (e) => {
      state.chart.showLegend = e.target.checked;
      renderChartPanel();
      saveToLocalStorage();
    });
    els['btn-chart-save-png'].addEventListener('click', () => exportChartPng(false));
    els['btn-chart-png'].addEventListener('click', () => exportChartPng(false));
    els['btn-chart-share-png'].addEventListener('click', () => exportChartPng(true));

    els['btn-new-book'].addEventListener('click', () => {
      if (!confirm('いまの表を消して新しいシートを作りますか？')) return;
      pushUndo();
      state.docTitle = '無題のシート';
      state.sheets = [createEmptySheet('シート1')];
      state.activeSheetIdx = 0;
      state.sel = { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 };
      state.chart.open = false;
      els['chart-drawer'].classList.add('hidden');
      els['doc-title-input'].value = state.docTitle;
      els['sheet-viewport'].scrollLeft = 0;
      els['sheet-viewport'].scrollTop = 0;
      renderAll();
      saveToLocalStorage();
      showToast('新しいシートを作成しました');
    });

    els['input-file-open'].addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handleFileOpen(file);
      e.target.value = '';
    });
    els['btn-save-xlsx'].addEventListener('click', () => exportXlsx(false));
    els['btn-share-xlsx'].addEventListener('click', () => exportXlsx(true));
    els['btn-save-csv'].addEventListener('click', exportCsv);

    // 結果共有・出力モーダル
    els['btn-open-print'].addEventListener('click', openExportModal);
    els['btn-direct-print'].addEventListener('click', executePrint);
    els['btn-print-modal-close'].addEventListener('click', () => els['print-modal'].classList.add('hidden'));
    els['btn-print-cancel'].addEventListener('click', () => els['print-modal'].classList.add('hidden'));
    ['print-title-input', 'print-orientation', 'print-name-box', 'print-include-grid', 'print-include-headers', 'print-include-chart'].forEach((id) => {
      els[id].addEventListener('input', updateExportPreview);
      els[id].addEventListener('change', updateExportPreview);
    });
    els['btn-export-share-png'].addEventListener('click', () => runCardExport('png', true));
    els['btn-export-share-pdf'].addEventListener('click', () => runCardExport('pdf', true));
    els['btn-export-save-png'].addEventListener('click', () => runCardExport('png', false));
    els['btn-export-save-pdf'].addEventListener('click', () => runCardExport('pdf', false));
    els['btn-print-exec'].addEventListener('click', executePrint);

    document.querySelectorAll('[data-sample]').forEach((btn) => {
      btn.addEventListener('click', () => loadSampleById(btn.dataset.sample));
    });
    els['btn-open-help'].addEventListener('click', () => els['help-modal'].classList.remove('hidden'));
    els['btn-help-close'].addEventListener('click', () => els['help-modal'].classList.add('hidden'));
    els['btn-help-ok'].addEventListener('click', () => els['help-modal'].classList.add('hidden'));
  }

  /* =========================================================================
     初期化
     ========================================================================= */
  function init() {
    cacheDom();
    loadHwKbMode();
    updateHwKbButtonUi();
    setupViewportAndTouchGuards();
    loadInitialWorkbook();
    bindUiEvents();
    setupFullscreenAndInstall();
    setupGridInteractions();
    renderAll();
    updateUndoRedoButtons();
    if (state.chart.open) {
      els['chart-drawer'].classList.remove('hidden');
      syncChartControlsFromState();
      renderChartPanel();
    }
    if (!document.activeElement || document.activeElement === document.body) {
      rearmSelectionFocus();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
