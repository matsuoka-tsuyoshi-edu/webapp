/**
 * まなび表計算 - メインアプリケーションコントローラ
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'manabi_hyoukeisan_workbook_v1';
  const DEFAULT_COL_WIDTH = 96;
  const MAX_UNDO = 40;

  const {
    colToLetter,
    formatCellAddress,
    adjustFormulaReferences,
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
    clipboard: null, // { width, height, cells: [{dc, dr, cell}] }
    undoStack: [],
    redoStack: [],
    chart: {
      open: false,
      type: 'bar',
      title: 'グラフ',
      range: { c1: 0, r1: 0, c2: 1, r2: 5 },
      palette: 'cud',
      showValues: true,
      showLegend: true
    }
  };

  /* =========================================================================
     DOM 参照
     ========================================================================= */
  const els = {};

  function cacheDom() {
    const ids = [
      'app', 'doc-title-input', 'btn-undo', 'btn-redo', 'btn-touch-mode', 'touch-mode-label',
      'btn-cache-refresh', 'btn-ribbon-toggle', 'ribbon-body',
      'cell-addr-badge', 'formula-input', 'btn-formula-ok', 'btn-formula-cancel',
      'math-keypad-bar', 'btn-toggle-keypad', 'btn-autofill-step',
      'sheet-viewport', 'sheet-canvas', 'grid-table', 'grid-head', 'grid-body',
      'selection-overlay', 'fill-handle', 'cell-inline-editor',
      'sheet-tabs', 'btn-add-sheet',
      'chart-drawer', 'btn-chart-refresh-range', 'btn-chart-close',
      'chart-type-select', 'chart-title-input', 'chart-range-input', 'chart-palette-select',
      'chart-show-values', 'chart-show-legend', 'chart-svg-container',
      'btn-chart-save-png', 'btn-chart-share-png', 'btn-chart-panel-toggle', 'btn-chart-png',
      'status-hint', 'status-stats',
      'btn-copy', 'btn-cut', 'btn-paste', 'btn-clear-cells',
      'btn-bold', 'input-text-color', 'input-bg-color', 'btn-bg-clear', 'btn-border',
      'btn-align-left', 'btn-align-center', 'btn-align-right',
      'select-numfmt', 'btn-col-wider', 'btn-col-narrower',
      'btn-sort-asc', 'btn-sort-desc', 'chk-sort-header', 'chk-sort-row-lock',
      'btn-insert-row', 'btn-insert-col', 'btn-delete-row',
      'btn-new-book', 'input-file-open', 'btn-share-xlsx', 'btn-save-xlsx', 'btn-save-csv',
      'btn-open-print', 'print-modal', 'btn-print-modal-close', 'btn-print-cancel', 'btn-print-exec',
      'print-title-input', 'print-orientation', 'print-name-box', 'print-include-grid', 'print-include-chart',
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
  function setupViewportAndTouchGuards() {
    function syncViewportHeight() {
      const vv = global.visualViewport;
      const h = vv ? vv.height : global.innerHeight;
      document.documentElement.style.setProperty('--app-height', `${Math.round(h)}px`);
      if (vv && vv.offsetTop > 0) {
        global.scrollTo(0, 0);
      }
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

    // マルチタッチ（ピンチイン・アウト）禁止
    document.addEventListener('touchstart', (e) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    }, { passive: false });

    // ダブルタップによる拡大防止
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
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
      const allowScrollSelector = '.ribbon-tabs, .ribbon-body, .math-keypad-bar, .sheet-tabs-bar, .modal-body, .chart-svg-container';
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
  function createEmptySheet(name = 'シート1', cols = 20, rows = 40) {
    return {
      name,
      cols,
      rows,
      colWidths: {},
      cells: {}
    };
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
      } catch (_) {
        // 容量不足時は無視
      }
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
          state.activeSheetIdx = Math.min(data.activeSheetIdx || 0, state.sheets.length - 1);
          if (data.chart) Object.assign(state.chart, data.chart);
          els['doc-title-input'].value = state.docTitle;
          recalculateAll();
          return;
        }
      }
    } catch (_) {}

    // 初回起動時は白紙シート
    state.docTitle = '無題のシート';
    state.sheets = [createEmptySheet('シート1')];
    state.activeSheetIdx = 0;
    els['doc-title-input'].value = state.docTitle;
  }

  /* =========================================================================
     セル値の表示フォーマット
     ========================================================================= */
  function formatDisplayValue(cell) {
    if (!cell || cell.raw === '' || cell.raw === undefined || cell.raw === null) return '';
    const val = cell.value !== undefined ? cell.value : cell.raw;
    if (typeof val === 'string') return val;
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val !== 'number' || !Number.isFinite(val)) return String(val ?? '');

    const fmt = cell.style?.numFmt || '';
    if (fmt === 'percent') {
      return `${(val * 100).toFixed(1)}%`;
    }
    if (fmt === 'yen') {
      return `¥${Math.round(val).toLocaleString('ja-JP')}`;
    }
    if (fmt === 'int') {
      return Math.round(val).toLocaleString('ja-JP');
    }
    if (fmt === 'dec1') {
      return val.toLocaleString('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    }
    if (fmt === 'dec2') {
      return val.toLocaleString('ja-JP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    // 標準：長い小数を丸めすぎず見やすく表示
    if (Number.isInteger(val)) return val.toString();
    return Number(val.toFixed(6)).toString();
  }

  /* =========================================================================
     グリッド描画
     ========================================================================= */
  function renderGrid() {
    const sheet = currentSheet();
    const head = els['grid-head'];
    const body = els['grid-body'];

    // ヘッダー行 (A, B, C...)
    const headRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.className = 'grid-corner';
    corner.textContent = '';
    headRow.appendChild(corner);

    for (let c = 0; c < sheet.cols; c++) {
      const th = document.createElement('th');
      th.className = 'col-header';
      th.dataset.col = String(c);
      const w = sheet.colWidths[c] || DEFAULT_COL_WIDTH;
      th.style.width = `${w}px`;
      th.style.minWidth = `${w}px`;
      th.textContent = colToLetter(c);
      headRow.appendChild(th);
    }
    head.replaceChildren(headRow);

    // データ行
    const frag = document.createDocumentFragment();
    for (let r = 0; r < sheet.rows; r++) {
      const tr = document.createElement('tr');
      const rth = document.createElement('th');
      rth.className = 'row-header';
      rth.dataset.row = String(r);
      rth.textContent = String(r + 1);
      tr.appendChild(rth);

      for (let c = 0; c < sheet.cols; c++) {
        const td = document.createElement('td');
        td.className = 'grid-cell';
        td.dataset.col = String(c);
        td.dataset.row = String(r);
        const w = sheet.colWidths[c] || DEFAULT_COL_WIDTH;
        td.style.width = `${w}px`;
        applyCellDomState(td, sheet.cells[`${c},${r}`]);
        tr.appendChild(td);
      }
      frag.appendChild(tr);
    }
    body.replaceChildren(frag);
    updateSelectionVisuals();
  }

  function applyCellDomState(td, cell) {
    td.className = 'grid-cell';
    td.style.fontWeight = '';
    td.style.color = '';
    td.style.backgroundColor = '';
    td.style.textAlign = '';

    if (!cell) {
      td.textContent = '';
      return;
    }

    const disp = formatDisplayValue(cell);
    td.textContent = disp;

    const st = cell.style || {};
    if (st.bold) td.style.fontWeight = '700';
    if (st.color) td.style.color = st.color;
    if (st.bg) td.style.backgroundColor = st.bg;
    if (st.border) td.classList.add('has-border');

    if (st.align) {
      td.style.textAlign = st.align;
    } else if (typeof cell.value === 'number') {
      td.style.textAlign = 'right';
    } else {
      td.style.textAlign = 'left';
    }

    if (typeof cell.value === 'string' && global.FormulaEngine.ERROR_VALUES.has(cell.value)) {
      td.classList.add('is-error');
    }
  }

  function refreshGridValues() {
    const sheet = currentSheet();
    const cells = els['grid-body'].querySelectorAll('td.grid-cell');
    cells.forEach((td) => {
      const c = Number(td.dataset.col);
      const r = Number(td.dataset.row);
      applyCellDomState(td, sheet.cells[`${c},${r}`]);
    });
    updateSelectionVisuals();
  }

  function updateSelectionVisuals() {
    const sheet = currentSheet();
    const norm = getNormSel();

    // アクティブ行列ヘッダーハイライト
    els['grid-head'].querySelectorAll('.col-header').forEach((th) => {
      const c = Number(th.dataset.col);
      th.classList.toggle('active-col', c >= norm.c1 && c <= norm.c2);
    });
    els['grid-body'].querySelectorAll('.row-header').forEach((th) => {
      const r = Number(th.dataset.row);
      th.classList.toggle('active-row', r >= norm.r1 && r <= norm.r2);
    });

    // 範囲ハイライトクラス
    els['grid-body'].querySelectorAll('td.grid-cell').forEach((td) => {
      const c = Number(td.dataset.col);
      const r = Number(td.dataset.row);
      const inSel = c >= norm.c1 && c <= norm.c2 && r >= norm.r1 && r <= norm.r2;
      td.classList.toggle('in-selection', inSel);
    });

    // 選択枠オーバーレイ位置計算
    const tl = getCellElement(norm.c1, norm.r1);
    const br = getCellElement(norm.c2, norm.r2);
    if (tl && br) {
      els['selection-overlay'].classList.remove('hidden');
      els['selection-overlay'].style.left = `${tl.offsetLeft}px`;
      els['selection-overlay'].style.top = `${tl.offsetTop}px`;
      els['selection-overlay'].style.width = `${br.offsetLeft + br.offsetWidth - tl.offsetLeft}px`;
      els['selection-overlay'].style.height = `${br.offsetTop + br.offsetHeight - tl.offsetTop}px`;
    } else {
      els['selection-overlay'].classList.add('hidden');
    }

    // セル番地バッジと数式バー更新
    const addr1 = formatCellAddress(norm.c1, norm.r1);
    const addr2 = formatCellAddress(norm.c2, norm.r2);
    els['cell-addr-badge'].textContent = norm.c1 === norm.c2 && norm.r1 === norm.r2 ? addr1 : `${addr1}:${addr2}`;

    const activeCell = sheet.cells[`${state.sel.anchorCol},${state.sel.anchorRow}`];
    if (!state.editing.active) {
      els['formula-input'].value = activeCell ? String(activeCell.raw ?? '') : '';
    }

    // 太字ボタン等の状態反映
    els['btn-bold'].classList.toggle('active', Boolean(activeCell?.style?.bold));
    els['select-numfmt'].value = activeCell?.style?.numFmt || '';

    // ステータスバーのクイック集計
    updateStatusStats(sheet, norm);
  }

  function updateStatusStats(sheet, norm) {
    const nums = [];
    let countAll = 0;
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
    const cellCount = (norm.c2 - norm.c1 + 1) * (norm.r2 - norm.r1 + 1);
    if (cellCount <= 1 || nums.length === 0) {
      els['status-stats'].textContent = countAll > 1 ? `個数: ${countAll}` : '';
      return;
    }
    const sum = nums.reduce((a, b) => a + b, 0);
    const avg = sum / nums.length;
    els['status-stats'].textContent =
      `選択中 ▶ 合計: ${Number(sum.toFixed(4)).toLocaleString('ja-JP')} / 平均: ${Number(avg.toFixed(2)).toLocaleString('ja-JP')} / 数値: ${nums.length}個`;
  }

  function getCellElement(col, row) {
    return els['grid-body'].querySelector(`td.grid-cell[data-col="${col}"][data-row="${row}"]`);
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
     セル編集（インライン＆数式バー、セル参照タップ挿入対応）
     ========================================================================= */
  function startInlineEdit(col, row, initialOverride = null) {
    const sheet = currentSheet();
    const td = getCellElement(col, row);
    if (!td) return;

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
    ed.style.left = `${td.offsetLeft}px`;
    ed.style.top = `${td.offsetTop}px`;
    ed.style.width = `${Math.max(td.offsetWidth, 110)}px`;
    ed.style.height = `${td.offsetHeight}px`;
    ed.value = currentRaw;
    ed.classList.remove('hidden');
    ed.focus();

    if (initialOverride === null) {
      ed.setSelectionRange(ed.value.length, ed.value.length);
    }
    els['formula-input'].value = currentRaw;
  }

  function commitEditIfActive(moveAfter = false) {
    if (!state.editing.active) return;
    const { col, row, mode } = state.editing;
    const rawValue = mode === 'inline' ? els['cell-inline-editor'].value : els['formula-input'].value;

    els['cell-inline-editor'].classList.add('hidden');
    state.editing.active = false;
    state.editing.mode = null;

    setCellRawValue(col, row, rawValue);

    if (moveAfter) {
      const sheet = currentSheet();
      const nextR = Math.min(sheet.rows - 1, row + 1);
      state.sel = { anchorCol: col, anchorRow: nextR, focusCol: col, focusRow: nextR };
      updateSelectionVisuals();
    }
  }

  function cancelEdit() {
    if (!state.editing.active) return;
    els['cell-inline-editor'].classList.add('hidden');
    state.editing.active = false;
    state.editing.mode = null;
    updateSelectionVisuals();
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

  function insertTextIntoActiveFormula(text) {
    const targetInput = state.editing.mode === 'inline' ? els['cell-inline-editor'] : els['formula-input'];
    if (!state.editing.active) {
      state.editing = {
        active: true,
        mode: 'formula',
        col: state.sel.anchorCol,
        row: state.sel.anchorRow,
        initialText: els['formula-input'].value
      };
    }
    const start = targetInput.selectionStart ?? targetInput.value.length;
    const end = targetInput.selectionEnd ?? targetInput.value.length;
    const val = targetInput.value;
    targetInput.value = val.slice(0, start) + text + val.slice(end);
    const nextPos = start + text.length;
    targetInput.focus();
    targetInput.setSelectionRange(nextPos, nextPos);
    if (state.editing.mode === 'inline') {
      els['formula-input'].value = targetInput.value;
    } else {
      els['cell-inline-editor'].value = targetInput.value;
    }
  }

  function isCurrentlyEditingFormula() {
    if (!state.editing.active) return false;
    const val = state.editing.mode === 'inline' ? els['cell-inline-editor'].value : els['formula-input'].value;
    return val.startsWith('=');
  }

  /* =========================================================================
     ポインター／タッチ選択・フィルハンドル
     ========================================================================= */
  function setupGridInteractions() {
    let draggingSelect = false;
    let draggingFill = false;
    let formulaPickStart = null;
    let lastTapCell = null;
    let lastTapTime = 0;

    function getCellFromPoint(clientX, clientY) {
      const el = document.elementFromPoint(clientX, clientY);
      const td = el && el.closest ? el.closest('td.grid-cell') : null;
      if (!td) return null;
      return { col: Number(td.dataset.col), row: Number(td.dataset.row), td };
    }

    // フィルハンドルドラッグ開始
    els['fill-handle'].addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      commitEditIfActive();
      draggingFill = true;
      els['fill-handle'].setPointerCapture?.(e.pointerId);
    });

    els['grid-body'].addEventListener('pointerdown', (e) => {
      const td = e.target.closest('td.grid-cell');
      if (!td) return;

      // パンモード時は指スクロールを優先（シングルタップは選択）
      const col = Number(td.dataset.col);
      const row = Number(td.dataset.row);

      // 数式編集中（=で始まっている）に他のセルをタップしたらセル番地を挿入！
      if (isCurrentlyEditingFormula() && !(col === state.editing.col && row === state.editing.row)) {
        e.preventDefault();
        formulaPickStart = { col, row };
        insertTextIntoActiveFormula(formatCellAddress(col, row));
        return;
      }

      commitEditIfActive();

      // ダブルタップ／ダブルクリック判定
      const now = Date.now();
      const sameCell = lastTapCell && lastTapCell.col === col && lastTapCell.row === row;
      if (sameCell && now - lastTapTime < 350) {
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

      if (e.pointerType !== 'touch' || state.touchMode === 'select') {
        draggingSelect = true;
      }
    });

    global.addEventListener('pointermove', (e) => {
      if (draggingSelect) {
        const hit = getCellFromPoint(e.clientX, e.clientY);
        if (hit) {
          state.sel.focusCol = hit.col;
          state.sel.focusRow = hit.row;
          updateSelectionVisuals();
        }
      } else if (draggingFill) {
        const hit = getCellFromPoint(e.clientX, e.clientY);
        if (hit) {
          const norm = getNormSel();
          // 下または右へのプレビュー（選択枠を伸ばす視覚フィードバック）
          const endC = Math.max(norm.c2, hit.col);
          const endR = Math.max(norm.r2, hit.row);
          const tl = getCellElement(norm.c1, norm.r1);
          const br = getCellElement(endC, endR);
          if (tl && br) {
            els['selection-overlay'].style.width = `${br.offsetLeft + br.offsetWidth - tl.offsetLeft}px`;
            els['selection-overlay'].style.height = `${br.offsetTop + br.offsetHeight - tl.offsetTop}px`;
          }
          els['fill-handle'].dataset.targetCol = String(hit.col);
          els['fill-handle'].dataset.targetRow = String(hit.row);
        }
      }
    });

    global.addEventListener('pointerup', () => {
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
      draggingSelect = false;
      draggingFill = false;
      formulaPickStart = null;
    });

    // ヘッダータップで列全体・行全体選択
    els['grid-head'].addEventListener('click', (e) => {
      const th = e.target.closest('th.col-header');
      if (!th) return;
      commitEditIfActive();
      const c = Number(th.dataset.col);
      state.sel = { anchorCol: c, anchorRow: 0, focusCol: c, focusRow: currentSheet().rows - 1 };
      updateSelectionVisuals();
    });

    els['grid-body'].addEventListener('click', (e) => {
      const th = e.target.closest('th.row-header');
      if (!th) return;
      commitEditIfActive();
      const r = Number(th.dataset.row);
      state.sel = { anchorCol: 0, anchorRow: r, focusCol: currentSheet().cols - 1, focusRow: r };
      updateSelectionVisuals();
    });

    // インラインエディタのキー操作
    els['cell-inline-editor'].addEventListener('input', () => {
      els['formula-input'].value = els['cell-inline-editor'].value;
    });
    els['cell-inline-editor'].addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitEditIfActive(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelEdit();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const { col, row } = state.editing;
        commitEditIfActive(false);
        const nextC = Math.min(currentSheet().cols - 1, col + (e.shiftKey ? -1 : 1));
        state.sel = { anchorCol: Math.max(0, nextC), anchorRow: row, focusCol: Math.max(0, nextC), focusRow: row };
        updateSelectionVisuals();
      }
    });

    // 数式バーイベント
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
    });
    els['formula-input'].addEventListener('input', () => {
      if (state.editing.mode === 'inline') {
        els['cell-inline-editor'].value = els['formula-input'].value;
      }
    });
    els['formula-input'].addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitEditIfActive(true);
        els['sheet-viewport'].focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelEdit();
        els['sheet-viewport'].focus();
      }
    });
    els['btn-formula-ok'].addEventListener('click', () => commitEditIfActive(false));
    els['btn-formula-cancel'].addEventListener('click', () => cancelEdit());

    // シート全体のキーボード操作（PC向け）
    els['sheet-viewport'].addEventListener('keydown', (e) => {
      if (state.editing.active) return;
      const sheet = currentSheet();
      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        return;
      }
      if (ctrl && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (ctrl && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelection();
        return;
      }
      if (ctrl && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        copySelection(true);
        return;
      }
      if (ctrl && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteSelection();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        clearSelectedCells();
        return;
      }
      if (e.key === 'F2' || e.key === 'Enter') {
        e.preventDefault();
        startInlineEdit(state.sel.anchorCol, state.sel.anchorRow);
        return;
      }

      const moves = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        Tab: [e.shiftKey ? -1 : 1, 0]
      };
      if (moves[e.key]) {
        e.preventDefault();
        const [dc, dr] = moves[e.key];
        const nc = Math.max(0, Math.min(sheet.cols - 1, state.sel.focusCol + dc));
        const nr = Math.max(0, Math.min(sheet.rows - 1, state.sel.focusRow + dr));
        if (e.shiftKey && e.key !== 'Tab') {
          state.sel.focusCol = nc;
          state.sel.focusRow = nr;
        } else {
          state.sel = { anchorCol: nc, anchorRow: nr, focusCol: nc, focusRow: nr };
        }
        updateSelectionVisuals();
        return;
      }

      // 通常文字入力でそのまま編集開始
      if (!ctrl && !e.altKey && e.key.length === 1) {
        e.preventDefault();
        startInlineEdit(state.sel.anchorCol, state.sel.anchorRow, e.key);
      }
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

    // 下方向フィル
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
      // 右方向フィル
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

  function pasteSelection() {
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
      if (!item.cell) {
        delete sheet.cells[`${tc},${tr}`];
      } else {
        const copyCell = JSON.parse(JSON.stringify(item.cell));
        if (typeof copyCell.raw === 'string' && copyCell.raw.startsWith('=')) {
          copyCell.raw = adjustFormulaReferences(copyCell.raw, dCol, dRow);
        }
        sheet.cells[`${tc},${tr}`] = copyCell;
      }
    }

    recalculateAll();
    refreshGridValues();
    if (state.chart.open) renderChartPanel();
    saveToLocalStorage();
    showToast('貼り付けました');
  }

  function clearSelectedCells() {
    pushUndo();
    const sheet = currentSheet();
    const norm = getNormSel();
    for (let r = norm.r1; r <= norm.r2; r++) {
      for (let c = norm.c1; c <= norm.c2; c++) {
        delete sheet.cells[`${c},${r}`];
      }
    }
    recalculateAll();
    refreshGridValues();
    if (state.chart.open) renderChartPanel();
    saveToLocalStorage();
  }

  /* =========================================================================
     スタイル・装飾適用
     ========================================================================= */
  function mutateSelectedStyles(mutator) {
    pushUndo();
    const sheet = currentSheet();
    const norm = getNormSel();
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
        // 上方向の連続数値セルを探す
        let topR = r - 1;
        while (topR >= 0 && !isNumAt(c, topR)) topR--;
        if (topR >= 0) {
          let startR = topR;
          while (startR > 0 && isNumAt(c, startR - 1)) startR--;
          const refRange = `${formatCellAddress(c, startR)}:${formatCellAddress(c, topR)}`;
          setCellRawValue(c, r, `=${fnName}(${refRange})`, true);
          insertedCount = 1;
        } else {
          // 左方向の連続数値セルを探す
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
        // 単一数値セルが選択されている場合、同じ列の数値塊を検出しその下に挿入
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
      // 複数セルが選択されている場合
      const rowSpan = norm.r2 - norm.r1 + 1;
      const colSpan = norm.c2 - norm.c1 + 1;

      if (rowSpan === 1 && colSpan > 1) {
        // 横1行選択 -> 右隣の空きセルに挿入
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
        // 縦複数行選択 -> 各列の下の空き行にそれぞれ挿入！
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
            // 数値が1つも含まれない見出し列はスキップ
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

    // 選択した行自体が集計行でなければ、末尾の集計行（合計・平均・標準偏差など）を除外する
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

    // 1セルだけ選択されている場合は周囲の表範囲を自動検出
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
      if (emptyA) return 1; // 空白は常に末尾
      if (emptyB) return -1;

      const numA = typeof va === 'number' && Number.isFinite(va);
      const numB = typeof vb === 'number' && Number.isFinite(vb);
      let cmp = 0;
      if (numA && numB) {
        cmp = va - vb;
      } else {
        cmp = jaCollator.compare(String(va), String(vb));
      }
      return ascending ? cmp : -cmp;
    });

    // 並び替え結果を書き戻し（数式がある場合は新しい行位置に合わせて調整）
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
     ファイル入出力・AirDrop共有・PDF印刷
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

  async function shareOrDownloadBlob(blob, fileName, title) {
    const file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: title || fileName,
          text: `${fileName}（まなび表計算）`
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
      state.activeSheetIdx = 0;
      state.sel = { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 };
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

  function openPrintModal() {
    commitEditIfActive();
    els['print-title-input'].value = state.docTitle;
    els['print-modal'].classList.remove('hidden');
  }

  function executePrint() {
    const title = els['print-title-input'].value || state.docTitle;
    const orientation = els['print-orientation'].value;
    const showNameBox = els['print-name-box'].value === 'yes';
    const includeGrid = els['print-include-grid'].checked;
    const includeChart = els['print-include-chart'].checked;

    const sheet = currentSheet();
    // 使われている範囲だけを抽出
    let maxC = 0;
    let maxR = 0;
    let hasAny = false;
    for (const [key, cell] of Object.entries(sheet.cells)) {
      if (cell && (cell.raw !== '' || cell.style?.bg || cell.style?.border)) {
        const [c, r] = key.split(',').map(Number);
        maxC = Math.max(maxC, c);
        maxR = Math.max(maxR, r);
        hasAny = true;
      }
    }
    if (!hasAny) {
      maxC = 5;
      maxR = 9;
    }

    // 動的 @page サイズスタイル
    let pageStyleEl = document.getElementById('dynamic-print-page-style');
    if (!pageStyleEl) {
      pageStyleEl = document.createElement('style');
      pageStyleEl.id = 'dynamic-print-page-style';
      document.head.appendChild(pageStyleEl);
    }
    pageStyleEl.textContent = `@media print { @page { size: A4 ${orientation}; margin: 12mm; } }`;

    let html = `<div class="print-header">
      <div class="print-title">${escapeHtml(title)}</div>
      ${showNameBox ? '<div class="print-name-box">年　　組　　番　氏名：＿＿＿＿＿＿＿＿＿＿</div>' : ''}
    </div>`;

    html += `<table class="print-table ${includeGrid ? '' : 'no-grid'}"><tbody>`;
    for (let r = 0; r <= maxR; r++) {
      html += '<tr>';
      for (let c = 0; c <= maxC; c++) {
        const cell = sheet.cells[`${c},${r}`];
        const disp = formatDisplayValue(cell);
        const st = cell?.style || {};
        const styles = [];
        if (st.bold) styles.push('font-weight:700');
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

    if (includeChart && state.chart.open) {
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
    state.activeSheetIdx = 0;
    state.sel = { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 };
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
  function bindUiEvents() {
    // タブ切り替え
    document.querySelectorAll('.ribbon-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        document.querySelectorAll('.ribbon-tab').forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        document.querySelectorAll('.ribbon-pane').forEach((p) => p.classList.remove('active'));
        tabBtn.classList.add('active');
        tabBtn.setAttribute('aria-selected', 'true');
        const targetPane = document.querySelector(`.ribbon-pane[data-pane="${tabBtn.dataset.tab}"]`);
        if (targetPane) targetPane.classList.add('active');
        if (els['ribbon-body'].classList.contains('collapsed')) {
          els['ribbon-body'].classList.remove('collapsed');
          els['btn-ribbon-toggle'].textContent = '▲';
        }
      });
    });

    // リボン折りたたみ
    els['btn-ribbon-toggle'].addEventListener('click', () => {
      const collapsed = els['ribbon-body'].classList.toggle('collapsed');
      els['btn-ribbon-toggle'].textContent = collapsed ? '▼' : '▲';
    });

    // ドキュメント名変更
    els['doc-title-input'].addEventListener('change', () => {
      state.docTitle = els['doc-title-input'].value.trim() || '無題のシート';
      els['doc-title-input'].value = state.docTitle;
      saveToLocalStorage();
    });

    // 元に戻す / やり直し / キャッシュクリア更新
    els['btn-undo'].addEventListener('click', undo);
    els['btn-redo'].addEventListener('click', redo);
    els['btn-cache-refresh'].addEventListener('click', () => {
      showToast('キャッシュを削除して最新版を読み込みます…');
      setTimeout(() => global.CacheGuard.forceClearCacheAndReload(), 200);
    });

    // タッチ操作モード切替
    els['btn-touch-mode'].addEventListener('click', () => {
      state.touchMode = state.touchMode === 'select' ? 'pan' : 'select';
      const isSelect = state.touchMode === 'select';
      els['touch-mode-label'].textContent = isSelect ? '指操作: 範囲選択' : '指操作: 表スクロール';
      els['btn-touch-mode'].classList.toggle('mode-select', isSelect);
      els['btn-touch-mode'].classList.toggle('mode-pan', !isSelect);
      els['sheet-viewport'].classList.toggle('select-touch-mode', isSelect);
    });
    els['sheet-viewport'].classList.add('select-touch-mode');

    // クリップボード
    els['btn-copy'].addEventListener('click', () => copySelection(false));
    els['btn-cut'].addEventListener('click', () => copySelection(true));
    els['btn-paste'].addEventListener('click', pasteSelection);
    els['btn-clear-cells'].addEventListener('click', clearSelectedCells);

    // 装飾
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
        if (val) st.numFmt = val;
        else delete st.numFmt;
      });
    });

    // 列幅調整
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

    // 関数ボタン
    document.querySelectorAll('[data-fn]').forEach((btn) => {
      btn.addEventListener('click', () => applyQuickFunction(btn.dataset.fn));
    });

    // 四則記号バー
    els['btn-toggle-keypad'].addEventListener('click', () => {
      els['math-keypad-bar'].classList.toggle('hidden');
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

    // 並び替え・行列追加
    els['btn-sort-asc'].addEventListener('click', () => sortData(true));
    els['btn-sort-desc'].addEventListener('click', () => sortData(false));
    els['btn-insert-row'].addEventListener('click', () => {
      const sheet = currentSheet();
      if (sheet.rows >= 100) {
        showToast('行は最大100行までです');
        return;
      }
      pushUndo();
      sheet.rows += 5;
      renderGrid();
      saveToLocalStorage();
      showToast('行を5行増やしました');
    });
    els['btn-insert-col'].addEventListener('click', () => {
      const sheet = currentSheet();
      if (sheet.cols >= 26) {
        showToast('列は最大Z列（26列）までです');
        return;
      }
      pushUndo();
      sheet.cols = Math.min(26, sheet.cols + 2);
      renderGrid();
      saveToLocalStorage();
      showToast('列を2列増やしました');
    });
    els['btn-delete-row'].addEventListener('click', clearSelectedCells);

    // シート追加
    els['btn-add-sheet'].addEventListener('click', () => {
      commitEditIfActive();
      pushUndo();
      const nextNum = state.sheets.length + 1;
      state.sheets.push(createEmptySheet(`シート${nextNum}`));
      state.activeSheetIdx = state.sheets.length - 1;
      state.sel = { anchorCol: 0, anchorRow: 0, focusCol: 0, focusRow: 0 };
      renderAll();
      saveToLocalStorage();
    });

    // グラフ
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
    });
    els['btn-chart-close'].addEventListener('click', () => {
      state.chart.open = false;
      els['chart-drawer'].classList.add('hidden');
      saveToLocalStorage();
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

    // ファイル入出力・共有・印刷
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

    els['btn-open-print'].addEventListener('click', openPrintModal);
    els['btn-print-modal-close'].addEventListener('click', () => els['print-modal'].classList.add('hidden'));
    els['btn-print-cancel'].addEventListener('click', () => els['print-modal'].classList.add('hidden'));
    els['btn-print-exec'].addEventListener('click', executePrint);

    // サンプル・ヘルプ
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
    setupViewportAndTouchGuards();
    loadInitialWorkbook();
    bindUiEvents();
    setupGridInteractions();
    renderAll();
    updateUndoRedoButtons();
    if (state.chart.open) {
      els['chart-drawer'].classList.remove('hidden');
      syncChartControlsFromState();
      renderChartPanel();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
