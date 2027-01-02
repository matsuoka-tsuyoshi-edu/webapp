/* ============================================================
 * KAND dtp-mode.js — 第2弾「PageMaker風ミニDTP」モード (v0.2.0)
 * 複数選択（Shift / まとめ選択ボタン / 囲み選択）/ グループ化・解除
 * 整列・等間隔配列 / ドラッグ・4隅リサイズ・回転 / スナップ・余白吸着
 * 図形フレーム写真（SVG clipPath + ドラッグ構図・拡大・透過調整）
 * 横書き入力→縦書き配置枠 / 見本フォント・字間・行間 / SVG飾り文字
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  const SNAP_GRID = 20;
  const SNAP_THRESHOLD = 8;

  let _app = null;
  let layerEl = null;
  let selectedIds = new Set();
  let activeTool = 'select';
  let multiSelectMode = false;
  let snapEnabled = true;
  let showGrid = false;
  let dragState = null;
  let marqueeState = null;
  let pendingImgPos = null;
  let pendingFrameTargetId = null;

  KAND.nextZIndex = function (doc) {
    const arr = (doc.objects || []).map((o) => Number(o.zIndex) || 0);
    return arr.length ? Math.max(...arr) + 1 : 1;
  };

  // 選択取得ヘルパー
  KAND.getSelectedDtpIds = function () {
    return Array.from(selectedIds);
  };

  KAND.getSelectedDtpObjects = function () {
    if (!_app || selectedIds.size === 0) return [];
    return (_app.doc.objects || []).filter((o) => selectedIds.has(o.id));
  };

  KAND.getSelectedDtpObject = function () {
    const list = KAND.getSelectedDtpObjects();
    return list.length === 1 ? list[0] : (list[0] || null);
  };

  KAND.getSelectedDtpCount = function () {
    return selectedIds.size;
  };

  KAND.isMultiSelectMode = function () {
    return multiSelectMode;
  };

  KAND.setMultiSelectMode = function (v) {
    multiSelectMode = !!v;
    KAND.refreshSubPalette();
  };

  // グループ仲間を展開してID配列を返す
  function expandGroupIds(id) {
    if (!_app) return [id];
    const obj = (_app.doc.objects || []).find((o) => o.id === id);
    if (!obj) return [];
    if (!obj.groupId) return [id];
    return (_app.doc.objects || [])
      .filter((o) => o.groupId === obj.groupId)
      .map((o) => o.id);
  }

  KAND.getActiveDtpTool = function () {
    return activeTool;
  };

  KAND.isSnapEnabled = function () {
    return snapEnabled;
  };

  KAND.setSnapEnabled = function (v) {
    snapEnabled = !!v;
    const btn = document.getElementById('btnSnapToggle');
    if (btn) {
      btn.textContent = snapEnabled ? KAND.t('snapOn') : KAND.t('snapOff');
      btn.classList.toggle('is-on', snapEnabled);
    }
  };

  KAND.setGridVisible = function (v) {
    showGrid = !!v;
    document.getElementById('paper').classList.toggle('show-grid', showGrid);
    const btn = document.getElementById('btnGridToggle');
    if (btn) btn.classList.toggle('is-on', showGrid);
    if (typeof KAND.refreshSubPalette === 'function') KAND.refreshSubPalette();
  };

  KAND.isGridVisible = function () {
    return showGrid;
  };

  // ============================================================
  // 初期化
  // ============================================================
  KAND.initDtpMode = function (app) {
    _app = app;
    layerEl = document.getElementById('dtpLayer');
    if (!layerEl) return;

    KAND.setSnapEnabled(true);
    KAND.setGridVisible(false);

    // DTPレイヤーのポインター操作（配置 / 囲み選択 / カード枠ダブルタップで単体編集）
    let lastBgTapTime = 0;
    let lastBgTapCell = null;
    layerEl.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return; // 右クリックは独自メニュー側
      if (e.target !== layerEl) return;

      const pos = clientToPaper(e.clientX, e.clientY);
      if (activeTool === 'select') {
        if (KAND.hitTestCardCell) {
          const hit = KAND.hitTestCardCell(_app.doc, pos.x, pos.y);
          const now = Date.now();
          if (hit && lastBgTapCell && lastBgTapCell.r === hit.r && lastBgTapCell.c === hit.c && now - lastBgTapTime < 360) {
            lastBgTapTime = 0;
            lastBgTapCell = null;
            KAND.enterCardFocus(hit.r, hit.c);
            return;
          }
          lastBgTapTime = hit ? now : 0;
          lastBgTapCell = hit;
        }
        if (!e.shiftKey && !multiSelectMode) {
          KAND.selectDtpObject(null);
        }
        // 囲み選択（ラバーバンド）開始
        marqueeState = {
          startX: pos.x,
          startY: pos.y,
          curX: pos.x,
          curY: pos.y,
          additive: !!(e.shiftKey || multiSelectMode),
          baseIds: new Set(selectedIds),
          active: false
        };
        return;
      }
      if (activeTool === 'text-h') createTextObj(pos.x, pos.y, 'horizontal-tb');
      else if (activeTool === 'text-v') createTextObj(pos.x, pos.y, 'vertical-rl');
      else if (activeTool === 'wordart') createWordArtObj(pos.x, pos.y);
      else if (activeTool === 'shape') createShapeObj(pos.x, pos.y, 'rounded');
      else if (activeTool === 'image') triggerDtpImagePick(pos.x, pos.y);
      KAND.setDtpTool('select');
    });

    // 通常写真の読み込み
    const inputImg = document.getElementById('inputImageDtp');
    inputImg.addEventListener('change', async () => {
      const file = inputImg.files && inputImg.files[0];
      if (!file) return;
      try {
        const res = await KAND.readImageAsDataUrl(file, 1200);
        const p = KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
        const maxW = Math.min(340, p.w * 0.45);
        const ratio = res.height / Math.max(1, res.width);
        const w = Math.round(maxW);
        const h = Math.round(Math.max(80, Math.min(420, w * ratio)));
        const pos = pendingImgPos || { x: Math.round((p.w - w) / 2), y: 180 };
        pendingImgPos = null;

        const obj = {
          id: KAND.uid('img'),
          type: 'image',
          x: Math.max(10, Math.min(p.w - w - 10, pos.x)),
          y: Math.max(10, Math.min(p.h - h - 10, pos.y)),
          width: w,
          height: h,
          rotation: 0,
          zIndex: KAND.nextZIndex(_app.doc),
          data: {
            src: res.dataUrl,
            clip: 'none',
            feather: 0
          }
        };
        _app.doc.objects.push(obj);
        _app.pushHistory();
        _app.scheduleAutoSave();
        KAND.renderDtpMode(_app.doc);
        KAND.selectDtpObject(obj.id);
        _app.toast(KAND.t('toastImgAdded'));
      } catch (err) {
        _app.toast(KAND.t('toastImgFail'));
      }
    });

    // 図形フレーム内写真の読み込み
    const inputFrame = document.getElementById('inputImageFrame');
    if (inputFrame) {
      inputFrame.addEventListener('change', async () => {
        const file = inputFrame.files && inputFrame.files[0];
        const targetId = pendingFrameTargetId;
        pendingFrameTargetId = null;
        if (!file || !targetId) return;
        const obj = (_app.doc.objects || []).find((o) => o.id === targetId && o.type === 'shape');
        if (!obj) return;
        try {
          const res = await KAND.readImageAsDataUrl(file, 1400);
          obj.data.fillImage = res.dataUrl;
          obj.data.fillImageW = res.width;
          obj.data.fillImageH = res.height;
          obj.data.fillImageX = 0;
          obj.data.fillImageY = 0;
          obj.data.fillImageZoom = 1;
          obj.data.fillImageOpacity = obj.data.fillImageOpacity !== undefined ? obj.data.fillImageOpacity : 100;
          _app.pushHistory();
          _app.scheduleAutoSave();
          KAND.refreshObjectContent(obj.id);
          KAND.refreshSubPalette();
          openShapeImageModal(obj);
        } catch (err) {
          _app.toast(KAND.t('toastImgFail'));
        }
      });
    }

    // グローバル pointermove / pointerup
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    // 吸着・グリッドボタン
    document.getElementById('btnSnapToggle').addEventListener('click', () => {
      KAND.setSnapEnabled(!snapEnabled);
    });
    document.getElementById('btnGridToggle').addEventListener('click', () => {
      KAND.setGridVisible(!showGrid);
    });

    // キーボード微調整・削除
    window.addEventListener('keydown', (e) => {
      if (_app.doc.meta.mode !== 'dtp') return;
      if (isEditingInput(e.target)) return;
      const targets = KAND.getSelectedDtpObjects();
      if (!targets.length) return;

      const step = e.shiftKey ? 10 : 2;
      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        KAND.deleteSelectedDtpObject();
        return;
      } else {
        return;
      }
      e.preventDefault();
      for (const obj of targets) {
        obj.x += dx;
        obj.y += dy;
        updateObjDom(obj);
      }
      _app.scheduleAutoSave();
    });
  };

  function triggerDtpImagePick(x, y) {
    pendingImgPos = (typeof x === 'number') ? { x: Math.round(x - 120), y: Math.round(y - 90) } : null;
    const inputImg = document.getElementById('inputImageDtp');
    inputImg.value = '';
    inputImg.click();
  }
  KAND.triggerDtpImagePick = triggerDtpImagePick;

  KAND.triggerShapeImagePick = function (objId) {
    pendingFrameTargetId = objId;
    const inp = document.getElementById('inputImageFrame');
    if (inp) {
      inp.value = '';
      inp.click();
    }
  };

  KAND.removeShapeImage = function (objId) {
    const obj = (_app.doc.objects || []).find((o) => o.id === objId && o.type === 'shape');
    if (!obj) return;
    delete obj.data.fillImage;
    delete obj.data.fillImageW;
    delete obj.data.fillImageH;
    delete obj.data.fillImageX;
    delete obj.data.fillImageY;
    delete obj.data.fillImageZoom;
    _app.pushHistory();
    _app.scheduleAutoSave();
    KAND.refreshObjectContent(obj.id);
    KAND.refreshSubPalette();
  };

  function isEditingInput(el) {
    if (!el) return false;
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function clientToPaper(cx, cy) {
    const paper = document.getElementById('paper');
    const rect = paper.getBoundingClientRect();
    const scale = _app.getZoom() || 1;
    return {
      x: Math.round((cx - rect.left) / scale),
      y: Math.round((cy - rect.top) / scale)
    };
  }

  KAND.setDtpTool = function (tool) {
    activeTool = tool;
    document.querySelectorAll('#mainPalette .tool-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.tool === tool);
    });
    if (layerEl) {
      layerEl.style.cursor = tool === 'select' ? 'default' : 'crosshair';
    }
    KAND.refreshSubPalette();
  };

  function syncSelectionDom() {
    if (!layerEl) return;
    const singleId = selectedIds.size === 1 ? Array.from(selectedIds)[0] : null;
    layerEl.querySelectorAll('.dtp-obj').forEach((el) => {
      const id = el.dataset.id;
      const isSel = selectedIds.has(id);
      el.classList.toggle('is-selected', isSel);
      el.querySelectorAll('.obj-handle').forEach((h) => h.remove());
      if (isSel && singleId === id) {
        attachHandles(el, id);
      }
    });
  }

  KAND.selectDtpObject = function (id) {
    selectedIds.clear();
    if (id) {
      for (const gid of expandGroupIds(id)) selectedIds.add(gid);
    }
    syncSelectionDom();
    KAND.refreshSubPalette();
  };

  KAND.toggleSelectDtpObject = function (id) {
    const groupIds = expandGroupIds(id);
    if (!groupIds.length) return;
    const allSelected = groupIds.every((gid) => selectedIds.has(gid));
    if (allSelected) {
      for (const gid of groupIds) selectedIds.delete(gid);
    } else {
      for (const gid of groupIds) selectedIds.add(gid);
    }
    syncSelectionDom();
    KAND.refreshSubPalette();
  };

  // ============================================================
  // 整列・等間隔配列・グループ化・解除
  // ============================================================
  KAND.alignSelected = function (mode) {
    const objs = KAND.getSelectedDtpObjects();
    if (objs.length < 2) return;

    const minX = Math.min(...objs.map((o) => o.x));
    const maxX = Math.max(...objs.map((o) => o.x + o.width));
    const minY = Math.min(...objs.map((o) => o.y));
    const maxY = Math.max(...objs.map((o) => o.y + o.height));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    for (const o of objs) {
      if (mode === 'left') o.x = Math.round(minX);
      else if (mode === 'centerX') o.x = Math.round(midX - o.width / 2);
      else if (mode === 'right') o.x = Math.round(maxX - o.width);
      else if (mode === 'top') o.y = Math.round(minY);
      else if (mode === 'centerY') o.y = Math.round(midY - o.height / 2);
      else if (mode === 'bottom') o.y = Math.round(maxY - o.height);
      updateObjDom(o);
    }
    _app.pushHistory();
    _app.scheduleAutoSave();
  };

  KAND.distributeSelected = function (axis) {
    const objs = KAND.getSelectedDtpObjects();
    if (objs.length < 3) {
      _app.toast(KAND.getLang() === 'easy' ? '3つ以上えらんでね' : '3個以上選択してください');
      return;
    }

    if (axis === 'horizontal') {
      const sorted = objs.slice().sort((a, b) => a.x - b.x);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const span = (last.x + last.width) - first.x;
      const sumW = sorted.reduce((acc, o) => acc + o.width, 0);
      const gap = (span - sumW) / (sorted.length - 1);
      let cursor = first.x + first.width + gap;
      for (let i = 1; i < sorted.length - 1; i++) {
        sorted[i].x = Math.round(cursor);
        cursor += sorted[i].width + gap;
        updateObjDom(sorted[i]);
      }
    } else {
      const sorted = objs.slice().sort((a, b) => a.y - b.y);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const span = (last.y + last.height) - first.y;
      const sumH = sorted.reduce((acc, o) => acc + o.height, 0);
      const gap = (span - sumH) / (sorted.length - 1);
      let cursor = first.y + first.height + gap;
      for (let i = 1; i < sorted.length - 1; i++) {
        sorted[i].y = Math.round(cursor);
        cursor += sorted[i].height + gap;
        updateObjDom(sorted[i]);
      }
    }
    _app.pushHistory();
    _app.scheduleAutoSave();
  };

  KAND.groupSelected = function () {
    const objs = KAND.getSelectedDtpObjects();
    if (objs.length < 2) return;
    const gid = KAND.uid('grp');
    for (const o of objs) o.groupId = gid;
    _app.pushHistory();
    _app.scheduleAutoSave();
    KAND.renderDtpMode(_app.doc);
    KAND.refreshSubPalette();
  };

  KAND.ungroupSelected = function () {
    const objs = KAND.getSelectedDtpObjects();
    if (!objs.length) return;
    let changed = false;
    for (const o of objs) {
      if (o.groupId) {
        delete o.groupId;
        changed = true;
      }
    }
    if (!changed) return;
    _app.pushHistory();
    _app.scheduleAutoSave();
    KAND.renderDtpMode(_app.doc);
    KAND.refreshSubPalette();
  };

  // ============================================================
  // オブジェクト作成ヘルパー
  // ============================================================
  function createTextObj(x, y, mode) {
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(_app.doc) : KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    const isVert = mode === 'vertical-rl';
    const w = Math.min(isVert ? 190 : 300, Math.max(80, p.w - 24));
    const h = Math.min(isVert ? 320 : 140, Math.max(60, p.h - 24));
    const obj = {
      id: KAND.uid('txt'),
      type: 'text',
      x: Math.max(8, Math.min(p.w - w - 8, Math.round(x - w / 2))),
      y: Math.max(8, Math.min(p.h - h - 8, Math.round(y - h / 2))),
      width: w,
      height: h,
      rotation: 0,
      zIndex: KAND.nextZIndex(_app.doc),
      data: {
        text: 'ここに文章を入力してください。\nダブルタップで編集できます。',
        writingMode: mode,
        fontSize: 18,
        lineHeight: 1.7,
        letterSpacing: 0,
        color: '#1e293b',
        bg: 'transparent',
        border: true,
        fontFamily: isVert ? 'mincho' : 'gothic',
        align: 'left',
        autoTcy: true
      }
    };
    _app.doc.objects.push(obj);
    _app.pushHistory();
    _app.scheduleAutoSave();
    _app.updateCounts();
    KAND.renderDtpMode(_app.doc);
    KAND.selectDtpObject(obj.id);
    openTextEditModal(obj);
  }
  KAND.addDtpText = function (mode) {
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(_app.doc) : KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    createTextObj(p.w / 2, p.h / 2, mode || 'horizontal-tb');
  };

  function createWordArtObj(x, y) {
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(_app.doc) : KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    const w = Math.min(420, Math.max(100, p.w - 24));
    const h = Math.min(100, Math.max(50, p.h - 24));
    const obj = {
      id: KAND.uid('wa'),
      type: 'wordart',
      x: Math.max(8, Math.min(p.w - w - 8, Math.round(x - w / 2))),
      y: Math.max(8, Math.min(p.h - h - 8, Math.round(y - h / 2))),
      width: w,
      height: h,
      rotation: 0,
      zIndex: KAND.nextZIndex(_app.doc),
      data: {
        text: '大見出し！',
        fill: '#0284c7',
        fill2: '#38bdf8',
        useGradient: true,
        stroke: '#ffffff',
        strokeWidth: 7,
        shadow: true,
        fontFamily: 'gothic',
        letterSpacing: 0,
        writingMode: 'horizontal-tb'
      }
    };
    _app.doc.objects.push(obj);
    _app.pushHistory();
    _app.scheduleAutoSave();
    _app.updateCounts();
    KAND.renderDtpMode(_app.doc);
    KAND.selectDtpObject(obj.id);
    openWordArtModal(obj);
  }
  KAND.addDtpWordArt = function () {
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(_app.doc) : KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    createWordArtObj(p.w / 2, Math.min(180, p.h / 2));
  };

  function createShapeObj(x, y, shapeType) {
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(_app.doc) : KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    const w = Math.min(shapeType === 'line' ? 280 : 180, Math.max(60, p.w - 24));
    const h = Math.min(shapeType === 'line' ? 24 : 130, Math.max(20, p.h - 24));
    const obj = {
      id: KAND.uid('shp'),
      type: 'shape',
      x: Math.max(8, Math.min(p.w - w - 8, Math.round(x - w / 2))),
      y: Math.max(8, Math.min(p.h - h - 8, Math.round(y - h / 2))),
      width: w,
      height: h,
      rotation: 0,
      zIndex: KAND.nextZIndex(_app.doc),
      data: {
        shape: shapeType || 'rounded',
        fill: shapeType === 'bubble' ? '#fef9c3' : '#e0f2fe',
        fillOpacity: 100,
        stroke: shapeType === 'bubble' ? '#ca8a04' : '#0284c7',
        strokeOpacity: 100,
        strokeWidth: 3,
        radius: shapeType === 'rounded' ? 18 : 0,
        text: ''
      }
    };
    _app.doc.objects.push(obj);
    _app.pushHistory();
    _app.scheduleAutoSave();
    KAND.renderDtpMode(_app.doc);
    KAND.selectDtpObject(obj.id);
  }
  KAND.addDtpShape = function (shapeType) {
    const p = KAND.getActivePaperSize ? KAND.getActivePaperSize(_app.doc) : KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    createShapeObj(p.w / 2, p.h / 2, shapeType);
  };

  // 操作系（複数選択対応の複製 / 削除 / 重なり順）
  KAND.duplicateSelectedDtpObject = function () {
    const srcs = KAND.getSelectedDtpObjects();
    if (!srcs.length) return;
    const grpMap = {};
    const newIds = [];
    let z = KAND.nextZIndex(_app.doc);
    for (const src of srcs) {
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = KAND.uid(src.type);
      copy.x += 20;
      copy.y += 20;
      copy.zIndex = z++;
      if (src.groupId) {
        if (!grpMap[src.groupId]) grpMap[src.groupId] = KAND.uid('grp');
        copy.groupId = grpMap[src.groupId];
      }
      _app.doc.objects.push(copy);
      newIds.push(copy.id);
    }
    selectedIds = new Set(newIds);
    _app.pushHistory();
    _app.scheduleAutoSave();
    _app.updateCounts();
    KAND.renderDtpMode(_app.doc);
    KAND.refreshSubPalette();
  };

  KAND.deleteSelectedDtpObject = function () {
    if (selectedIds.size === 0) return;
    _app.doc.objects = (_app.doc.objects || []).filter((o) => !selectedIds.has(o.id));
    selectedIds.clear();
    _app.pushHistory();
    _app.scheduleAutoSave();
    _app.updateCounts();
    KAND.renderDtpMode(_app.doc);
    KAND.refreshSubPalette();
  };

  KAND.reorderSelectedDtpObject = function (dir) {
    const objs = KAND.getSelectedDtpObjects();
    if (!objs.length) return;
    const zs = _app.doc.objects.map((o) => Number(o.zIndex) || 0);
    if (dir === 'front') {
      let z = (zs.length ? Math.max(...zs) : 0) + 1;
      for (const o of objs.slice().sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))) {
        o.zIndex = z++;
      }
    } else {
      let z = (zs.length ? Math.min(...zs) : 0) - objs.length;
      for (const o of objs.slice().sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))) {
        o.zIndex = z++;
      }
    }
    _app.pushHistory();
    _app.scheduleAutoSave();
    KAND.renderDtpMode(_app.doc);
    KAND.refreshSubPalette();
  };

  KAND.editSelectedDtpObject = function () {
    if (selectedIds.size !== 1) return;
    const obj = KAND.getSelectedDtpObject();
    if (!obj) return;
    if (obj.type === 'text') openTextEditModal(obj);
    else if (obj.type === 'wordart') openWordArtModal(obj);
    else if (obj.type === 'image') openImageEditModal(obj);
    else if (obj.type === 'shape' && obj.data && obj.data.fillImage) openShapeImageModal(obj);
  };

  KAND.openShapeImageEditor = function (objId) {
    const obj = (_app.doc.objects || []).find((o) => o.id === objId && o.type === 'shape');
    if (obj && obj.data && obj.data.fillImage) openShapeImageModal(obj);
  };

  // ============================================================
  // SVG図形（フレーム写真対応）生成ヘルパー
  // ============================================================
  function buildShapeSvgHtml(obj, dOverride, clipSuffix) {
    const d = dOverride || obj.data || {};
    const fill = d.fill || '#e0f2fe';
    const stroke = d.stroke || '#0284c7';
    const fillOp = Math.max(0, Math.min(100, d.fillOpacity !== undefined ? Number(d.fillOpacity) : 100)) / 100;
    const strokeOp = Math.max(0, Math.min(100, d.strokeOpacity !== undefined ? Number(d.strokeOpacity) : 100)) / 100;
    const sw = Math.max(0, Number(d.strokeWidth !== undefined ? d.strokeWidth : 3));
    const w = Math.max(10, Number(obj.width) || 100);
    const h = Math.max(10, Number(obj.height) || 100);

    if (d.shape === 'line') {
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%;display:block;">' +
        '<line x1="0" y1="50" x2="100" y2="50" stroke="' + stroke + '" stroke-opacity="' + strokeOp +
        '" stroke-width="' + Math.max(1, sw) + '" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
    }

    // 図形の幾何要素（実寸 w x h 座標系）
    let geom = '';
    if (d.shape === 'rounded' || d.shape === 'rect') {
      const rawR = d.radius !== undefined ? Number(d.radius) : (d.shape === 'rounded' ? 18 : 0);
      const r = Math.max(0, Math.min(rawR || 0, Math.min(w, h) / 2 - sw / 2));
      const half = sw / 2;
      geom = '<rect x="' + half + '" y="' + half + '" width="' + Math.max(1, w - sw) +
        '" height="' + Math.max(1, h - sw) + '" rx="' + r + '" ry="' + r + '"';
    } else if (d.shape === 'circle') {
      geom = '<ellipse cx="' + (w / 2) + '" cy="' + (h / 2) + '" rx="' + Math.max(1, w / 2 - sw / 2) +
        '" ry="' + Math.max(1, h / 2 - sw / 2) + '"';
    } else if (d.shape === 'bubble') {
      const sx = w / 100;
      const sy = h / 100;
      const pathD =
        'M' + (8 * sx) + ',' + (6 * sy) +
        ' H' + (92 * sx) +
        ' Q' + (97 * sx) + ',' + (6 * sy) + ' ' + (97 * sx) + ',' + (14 * sy) +
        ' V' + (74 * sy) +
        ' Q' + (97 * sx) + ',' + (82 * sy) + ' ' + (92 * sx) + ',' + (82 * sy) +
        ' H' + (42 * sx) +
        ' L' + (26 * sx) + ',' + (96 * sy) +
        ' L' + (28 * sx) + ',' + (82 * sy) +
        ' H' + (8 * sx) +
        ' Q' + (3 * sx) + ',' + (82 * sy) + ' ' + (3 * sx) + ',' + (74 * sy) +
        ' V' + (14 * sy) +
        ' Q' + (3 * sx) + ',' + (6 * sy) + ' ' + (8 * sx) + ',' + (6 * sy) + ' Z';
      geom = '<path d="' + pathD + '"';
    } else {
      geom = '<rect x="0" y="0" width="' + w + '" height="' + h + '"';
    }

    let imgLayer = '';
    let defs = '';
    if (d.fillImage) {
      const cid = 'shclip_' + obj.id + (clipSuffix || '');
      const imgOp = Math.max(0, Math.min(100, d.fillImageOpacity !== undefined ? Number(d.fillImageOpacity) : 100)) / 100;
      const rct = KAND.computeCoverImageRect(
        w, h,
        d.fillImageW || w,
        d.fillImageH || h,
        d.fillImageZoom || 1,
        d.fillImageX || 0,
        d.fillImageY || 0
      );
      defs = '<defs><clipPath id="' + cid + '">' + geom + '/></clipPath></defs>';
      imgLayer = '<image href="' + d.fillImage + '" x="' + rct.x.toFixed(1) + '" y="' + rct.y.toFixed(1) +
        '" width="' + rct.w.toFixed(1) + '" height="' + rct.h.toFixed(1) +
        '" preserveAspectRatio="none" opacity="' + imgOp + '" clip-path="url(#' + cid + ')"/>';
    }

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:100%;display:block;">' +
      defs +
      geom + ' fill="' + fill + '" fill-opacity="' + fillOp + '" stroke="none"/>' +
      imgLayer +
      (sw > 0 ? geom + ' fill="none" stroke="' + stroke + '" stroke-opacity="' + strokeOp + '" stroke-width="' + sw + '" stroke-linejoin="round"/>' : '') +
      '</svg>'
    );
  }

  // ============================================================
  // 描画
  // ============================================================
  function formatVerticalTextHtml(text, autoTcy) {
    let html = KAND.escapeHtml(text);
    if (autoTcy) {
      html = html.replace(/(^|[^0-9])([0-9]{2})(?![0-9])/g, '$1<span class="tcy">$2</span>');
      html = html.replace(/([!?！？]{2})/g, '<span class="tcy">$1</span>');
    }
    return html;
  }

  function renderObjectContent(el, obj) {
    const content = el.querySelector('.obj-content');
    const d = obj.data || {};
    if (obj.type === 'text') {
      const isVert = d.writingMode === 'vertical-rl';
      const fontInfo = KAND.getFontInfo ? KAND.getFontInfo(d.fontFamily) : null;
      const fam = fontInfo
        ? fontInfo.css
        : '"Hiragino Kaku Gothic ProN","Yu Gothic UI","Meiryo",sans-serif';
      const ls = Number(d.letterSpacing) || 0;
      const baseWeight = (fontInfo && fontInfo.weight === '900') ? '900' : '400';
      const inner = isVert
        ? formatVerticalTextHtml(d.text || '', d.autoTcy !== false)
        : KAND.escapeHtml(d.text || '');
      const bw = d.borderWidth !== undefined ? Math.max(0, Number(d.borderWidth)) : (d.border ? 1.5 : 0);
      const bStyle = bw > 0
        ? (bw + 'px ' + (d.border && d.borderWidth === undefined ? 'dashed ' : 'solid ') + (d.borderColor || '#334155'))
        : 'none';
      const bgCss = (d.bg && d.bg !== 'none') ? d.bg : 'transparent';
      content.innerHTML =
        '<div class="dtp-text-box ' + (isVert ? 'is-vertical' : '') + '" ' +
        'style="font-size:' + (Number(d.fontSize) || 16) + 'px;' +
        'line-height:' + (Number(d.lineHeight) || 1.7) + ';' +
        'letter-spacing:' + ls + 'px;' +
        'color:' + (d.color || '#1e293b') + ';' +
        'background:' + bgCss + ';' +
        'border:' + bStyle + ';' +
        'font-family:' + KAND.escapeHtml(fam) + ';' +
        'font-weight:' + (d.bold ? '700' : baseWeight) + ';' +
        'text-align:' + (d.align || 'left') + ';">' + inner + '</div>';
    } else if (obj.type === 'wordart') {
      const bw = Math.max(0, Number(d.boxBorderWidth) || 0);
      const boxCss = bw > 0
        ? 'border:' + bw + 'px solid ' + (d.boxBorderColor || '#1e293b') + ';box-sizing:border-box;'
        : '';
      content.innerHTML =
        '<div style="width:100%;height:100%;' + boxCss + '">' +
        KAND.buildWordArtSvg(d, obj.id) +
        '</div>';
    } else if (obj.type === 'image') {
      const clip = KAND.getClipCss(d.clip);
      const mask = KAND.getFeatherCss(d.feather);
      const maskStyle = mask ? '-webkit-mask-image:' + mask + ';mask-image:' + mask + ';' : '';
      content.innerHTML =
        '<div class="dtp-img-wrap">' +
        '<img src="' + (d.src || '') + '" alt="写真" ' +
        'style="clip-path:' + clip + ';' + maskStyle + '">' +
        '</div>';
    } else if (obj.type === 'shape') {
      content.innerHTML =
        buildShapeSvgHtml(obj, d, '') +
        ((d.text && !d.fillImage) ? '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:700;color:#0369a1;font-size:16px;pointer-events:none;">' + KAND.escapeHtml(d.text) + '</div>' : '');
    }
  }

  function updateObjDom(obj) {
    if (!layerEl) return;
    const el = layerEl.querySelector('.dtp-obj[data-id="' + obj.id + '"]');
    if (!el) return;
    el.style.left = obj.x + 'px';
    el.style.top = obj.y + 'px';
    el.style.width = obj.width + 'px';
    el.style.height = obj.height + 'px';
    el.style.zIndex = obj.zIndex || 1;
    el.style.transform = 'rotate(' + (Number(obj.rotation) || 0) + 'deg)';
    if (obj.type === 'shape') {
      renderObjectContent(el, obj);
    }
  }

  KAND.refreshObjectContent = function (id) {
    if (!layerEl || !_app) return;
    const obj = (_app.doc.objects || []).find((o) => o.id === id);
    const el = layerEl.querySelector('.dtp-obj[data-id="' + id + '"]');
    if (obj && el) renderObjectContent(el, obj);
  };

  function attachHandles(el, id) {
    ['nw', 'ne', 'sw', 'se'].forEach((dir) => {
      const h = document.createElement('div');
      h.className = 'obj-handle obj-handle-' + dir;
      h.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        e.stopPropagation();
        startDrag(e, id, 'resize-' + dir);
      });
      el.appendChild(h);
    });
    const rot = document.createElement('div');
    rot.className = 'obj-handle obj-handle-rot';
    rot.textContent = '↻';
    rot.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      e.stopPropagation();
      startDrag(e, id, 'rotate');
    });
    el.appendChild(rot);
  }

  KAND.renderDtpMode = function (doc) {
    if (!layerEl) layerEl = document.getElementById('dtpLayer');
    if (!layerEl) return;
    layerEl.innerHTML = '';

    // 存在しないIDを掃除
    const validIds = new Set((doc.objects || []).map((o) => o.id));
    for (const id of Array.from(selectedIds)) {
      if (!validIds.has(id)) selectedIds.delete(id);
    }

    const sorted = (doc.objects || [])
      .filter((o) => !(KAND.isObjectHiddenByCardFocus && KAND.isObjectHiddenByCardFocus(o)))
      .slice()
      .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const singleId = selectedIds.size === 1 ? Array.from(selectedIds)[0] : null;
    let lastTapTime = 0;
    let lastTapId = null;

    for (const obj of sorted) {
      const el = document.createElement('div');
      el.className = 'dtp-obj' +
        (selectedIds.has(obj.id) ? ' is-selected' : '') +
        (obj.groupId ? ' is-grouped' : '');
      el.dataset.id = obj.id;
      el.dataset.type = obj.type;
      el.style.left = obj.x + 'px';
      el.style.top = obj.y + 'px';
      el.style.width = obj.width + 'px';
      el.style.height = obj.height + 'px';
      el.style.zIndex = obj.zIndex || 1;
      el.style.transform = 'rotate(' + (Number(obj.rotation) || 0) + 'deg)';

      const content = document.createElement('div');
      content.className = 'obj-content';
      el.appendChild(content);
      renderObjectContent(el, obj);

      el.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return; // 右クリック時は別処理
        if (e.target.classList.contains('obj-handle')) return;
        e.stopPropagation();

        // Shift+クリック または まとめ選択モード中は追加・解除
        if (e.shiftKey || multiSelectMode) {
          KAND.toggleSelectDtpObject(obj.id);
          return;
        }

        const now = Date.now();
        if (lastTapId === obj.id && now - lastTapTime < 320) {
          lastTapTime = 0;
          lastTapId = null;
          KAND.selectDtpObject(obj.id);
          KAND.editSelectedDtpObject();
          return;
        }
        lastTapTime = now;
        lastTapId = obj.id;

        // 既に複数選択に含まれているパーツを押した場合は選択集合を維持したまま移動
        if (!selectedIds.has(obj.id)) {
          KAND.selectDtpObject(obj.id);
        }
        startDrag(e, obj.id, 'move');
      });

      if (singleId === obj.id) {
        attachHandles(el, obj.id);
      }
      layerEl.appendChild(el);
    }
  };

  // ============================================================
  // ドラッグ（複数選択対応）・リサイズ・回転 & 囲み選択
  // ============================================================
  function startDrag(e, id, mode) {
    const primary = (_app.doc.objects || []).find((o) => o.id === id);
    if (!primary) return;
    const p = clientToPaper(e.clientX, e.clientY);
    const items = mode === 'move'
      ? KAND.getSelectedDtpObjects().map((o) => ({ id: o.id, origX: o.x, origY: o.y }))
      : [{ id: primary.id, origX: primary.x, origY: primary.y }];

    dragState = {
      id: id,
      mode: mode,
      startMouse: p,
      origX: primary.x,
      origY: primary.y,
      origW: primary.width,
      origH: primary.height,
      origRot: Number(primary.rotation) || 0,
      items: items,
      moved: false
    };
  }

  function showGuides(vx, hy) {
    const gv = document.getElementById('guideV');
    const gh = document.getElementById('guideH');
    if (gv) {
      if (vx !== null) { gv.hidden = false; gv.style.left = vx + 'px'; }
      else gv.hidden = true;
    }
    if (gh) {
      if (hy !== null) { gh.hidden = false; gh.style.top = hy + 'px'; }
      else gh.hidden = true;
    }
  }

  function onPointerMove(e) {
    // 囲み選択（ラバーバンド）更新
    if (marqueeState) {
      const p = clientToPaper(e.clientX, e.clientY);
      marqueeState.curX = p.x;
      marqueeState.curY = p.y;
      const dx = Math.abs(p.x - marqueeState.startX);
      const dy = Math.abs(p.y - marqueeState.startY);
      if (dx > 4 || dy > 4) marqueeState.active = true;

      const box = document.getElementById('marqueeBox');
      if (box && marqueeState.active) {
        const left = Math.min(marqueeState.startX, p.x);
        const top = Math.min(marqueeState.startY, p.y);
        const width = Math.abs(p.x - marqueeState.startX);
        const height = Math.abs(p.y - marqueeState.startY);
        box.hidden = false;
        box.style.left = left + 'px';
        box.style.top = top + 'px';
        box.style.width = width + 'px';
        box.style.height = height + 'px';

        const nextSel = marqueeState.additive ? new Set(marqueeState.baseIds) : new Set();
        for (const o of (_app.doc.objects || [])) {
          const hit = !(o.x + o.width < left || o.x > left + width || o.y + o.height < top || o.y > top + height);
          if (hit) {
            for (const gid of expandGroupIds(o.id)) nextSel.add(gid);
          }
        }
        selectedIds = nextSel;
        syncSelectionDom();
      }
      return;
    }

    if (!dragState) return;
    const obj = (_app.doc.objects || []).find((o) => o.id === dragState.id);
    if (!obj) return;

    const p = clientToPaper(e.clientX, e.clientY);
    const dx = p.x - dragState.startMouse.x;
    const dy = p.y - dragState.startMouse.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) dragState.moved = true;

    const paperSize = KAND.getActivePaperSize ? KAND.getActivePaperSize(_app.doc) : KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    let guideX = null;
    let guideY = null;

    if (dragState.mode === 'move') {
      let sdx = dx;
      let sdy = dy;

      if (snapEnabled && dragState.items.length === 1) {
        let nx = dragState.origX + dx;
        let ny = dragState.origY + dy;
        const mMm = KAND.getMarginMm ? KAND.getMarginMm() : (KAND.MARGIN_MM || 15);
        const mPx = Math.round(mMm * (KAND.PX_PER_MM || 3.781));
        const useMargin = KAND.isMarginGuideVisible && KAND.isMarginGuideVisible();
        const centerX = paperSize.w / 2;
        const centerY = paperSize.h / 2;

        if (useMargin && Math.abs(nx - mPx) < SNAP_THRESHOLD) { nx = mPx; guideX = mPx; }
        else if (useMargin && Math.abs((nx + obj.width) - (paperSize.w - mPx)) < SNAP_THRESHOLD) {
          nx = paperSize.w - mPx - obj.width; guideX = paperSize.w - mPx;
        } else if (Math.abs((nx + obj.width / 2) - centerX) < SNAP_THRESHOLD) {
          nx = centerX - obj.width / 2; guideX = centerX;
        } else {
          nx = Math.round(nx / SNAP_GRID) * SNAP_GRID;
        }

        if (useMargin && Math.abs(ny - mPx) < SNAP_THRESHOLD) { ny = mPx; guideY = mPx; }
        else if (useMargin && Math.abs((ny + obj.height) - (paperSize.h - mPx)) < SNAP_THRESHOLD) {
          ny = paperSize.h - mPx - obj.height; guideY = paperSize.h - mPx;
        } else if (Math.abs((ny + obj.height / 2) - centerY) < SNAP_THRESHOLD) {
          ny = centerY - obj.height / 2; guideY = centerY;
        } else {
          ny = Math.round(ny / SNAP_GRID) * SNAP_GRID;
        }
        sdx = Math.round(nx - dragState.origX);
        sdy = Math.round(ny - dragState.origY);
      } else if (snapEnabled) {
        sdx = Math.round(dx / 10) * 10;
        sdy = Math.round(dy / 10) * 10;
      }

      for (const it of dragState.items) {
        const target = (_app.doc.objects || []).find((o) => o.id === it.id);
        if (!target) continue;
        target.x = Math.round(it.origX + sdx);
        target.y = Math.round(it.origY + sdy);
        updateObjDom(target);
      }
      showGuides(guideX, guideY);
      return;
    }

    if (dragState.mode.startsWith('resize-')) {
      const dir = dragState.mode.slice(7);
      let nx = dragState.origX;
      let ny = dragState.origY;
      let nw = dragState.origW;
      let nh = dragState.origH;

      if (dir.includes('e')) nw = dragState.origW + dx;
      if (dir.includes('s')) nh = dragState.origH + dy;
      if (dir.includes('w')) { nw = dragState.origW - dx; nx = dragState.origX + dx; }
      if (dir.includes('n')) { nh = dragState.origH - dy; ny = dragState.origY + dy; }

      if (snapEnabled) {
        nw = Math.round(nw / 10) * 10;
        nh = Math.round(nh / 10) * 10;
      }
      if (nw < 36) { if (dir.includes('w')) nx -= (36 - nw); nw = 36; }
      if (nh < 28) { if (dir.includes('n')) ny -= (28 - nh); nh = 28; }

      obj.x = Math.round(nx);
      obj.y = Math.round(ny);
      obj.width = Math.round(nw);
      obj.height = Math.round(nh);
    } else if (dragState.mode === 'rotate') {
      const cx = obj.x + obj.width / 2;
      const cy = obj.y + obj.height / 2;
      const deg = Math.round(Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI + 90);
      obj.rotation = snapEnabled && Math.abs(deg % 15) <= 3 ? Math.round(deg / 15) * 15 : deg;
    }

    showGuides(guideX, guideY);
    updateObjDom(obj);
  }

  function onPointerUp() {
    if (marqueeState) {
      const box = document.getElementById('marqueeBox');
      if (box) box.hidden = true;
      marqueeState = null;
      KAND.refreshSubPalette();
      return;
    }
    if (!dragState) return;
    const moved = dragState.moved;
    dragState = null;
    showGuides(null, null);
    if (moved) {
      _app.pushHistory();
      _app.scheduleAutoSave();
      KAND.refreshSubPalette();
    }
  }

  // ============================================================
  // 共通ビジュアルピッカー（色［なし対応］ / フォント / モーダルタブ）
  // ============================================================
  function buildColorPickerHtml(id, currentHex, includeWhite, includeNone) {
    const isNone = currentHex === '' || currentHex === 'none' || currentHex === 'transparent';
    const cur = isNone ? 'none' : String(currentHex || '#1e293b').toLowerCase();
    const list = includeWhite ? KAND.COLORS : KAND.SAMPLE_COLORS;
    const noneBtn = includeNone
      ? '<button type="button" class="swatch-none' + (isNone ? ' is-active' : '') + '" data-pcolor="none">' + KAND.t('colorNone') + '</button>'
      : '';
    const swatches = list.map((c) => {
      const isAct = !isNone && cur === c.hex.toLowerCase() ? ' is-active' : '';
      return '<button type="button" class="swatch' + isAct + '" data-pcolor="' + c.hex +
        '" style="background:' + c.hex + ';" title="' + KAND.colorName(c) + '"></button>';
    }).join('');
    const pkVal = (!isNone && /^#[0-9a-f]{6}$/i.test(currentHex || '')) ? currentHex : '#1e293b';
    return (
      '<div class="modal-color-row" id="' + id + '" data-val="' + KAND.escapeHtml(isNone ? 'none' : pkVal) + '">' +
      noneBtn +
      swatches +
      '<label class="color-picker-btn" title="' + KAND.t('customColorTitle') + '">' +
      '<input type="color" class="modal-color-native" value="' + KAND.escapeHtml(pkVal) + '" aria-label="' + KAND.t('customColorTitle') + '">' +
      '</label>' +
      '</div>'
    );
  }

  function bindColorPicker(rootEl, id, onChange) {
    const wrap = rootEl.querySelector('#' + id);
    if (!wrap) return { getValue: () => '#1e293b', setValue: () => {} };
    const nativeInput = wrap.querySelector('.modal-color-native');
    const setVal = (val, silent) => {
      const isNone = val === '' || val === 'none' || val === 'transparent';
      wrap.dataset.val = isNone ? 'none' : val;
      if (!isNone && nativeInput && /^#[0-9a-f]{6}$/i.test(val)) nativeInput.value = val;
      wrap.querySelectorAll('[data-pcolor]').forEach((sw) => {
        const sc = sw.dataset.pcolor.toLowerCase();
        sw.classList.toggle('is-active', isNone ? sc === 'none' : sc === String(val).toLowerCase());
      });
      if (!silent && typeof onChange === 'function') onChange(wrap.dataset.val);
    };
    wrap.querySelectorAll('[data-pcolor]').forEach((btn) => {
      btn.addEventListener('click', () => setVal(btn.dataset.pcolor, false));
    });
    if (nativeInput) {
      nativeInput.addEventListener('input', () => setVal(nativeInput.value, false));
    }
    return {
      getValue: () => wrap.dataset.val || '#1e293b',
      setValue: (v, silent) => setVal(v, !!silent)
    };
  }

  function bindModalTabs(rootEl) {
    const tabs = rootEl.querySelectorAll('.modal-tab[data-mtab]');
    const panels = rootEl.querySelectorAll('.modal-tab-panel[data-mpanel]');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const key = tab.dataset.mtab;
        tabs.forEach((t) => t.classList.toggle('is-active', t.dataset.mtab === key));
        panels.forEach((p) => { p.hidden = p.dataset.mpanel !== key; });
      });
    });
  }

  function buildFontPickerHtml(id, currentId) {
    const cur = currentId || 'gothic';
    const btns = KAND.FONTS.map((f) => {
      const active = f.id === cur ? ' is-active' : '';
      return '<button type="button" class="font-pick-btn' + active + '" data-pfont="' + f.id + '">' +
        '<span class="font-pick-sample" style="font-family:' + KAND.escapeHtml(f.css) + ';font-weight:' + f.weight + ';">' +
        KAND.escapeHtml(f.sample) + '</span>' +
        '<span class="font-pick-name">' + KAND.escapeHtml(KAND.fontName(f)) + '</span>' +
        '</button>';
    }).join('');
    return '<div class="font-pick-grid" id="' + id + '" data-val="' + KAND.escapeHtml(cur) + '">' + btns + '</div>';
  }

  function bindFontPicker(rootEl, id, onChange) {
    const wrap = rootEl.querySelector('#' + id);
    if (!wrap) return { getValue: () => 'gothic' };
    wrap.querySelectorAll('[data-pfont]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.pfont;
        wrap.dataset.val = val;
        wrap.querySelectorAll('[data-pfont]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.pfont === val);
        });
        if (typeof onChange === 'function') onChange(val);
      });
    });
    return { getValue: () => wrap.dataset.val || 'gothic' };
  }

  // ============================================================
  // 編集モーダル：図形内の写真（ドラッグ構図・拡大・透過調整）
  // ============================================================
  function openShapeImageModal(obj) {
    const d = Object.assign({}, obj.data);
    if (!d.fillImage) return;
    let ox = Number(d.fillImageX) || 0;
    let oy = Number(d.fillImageY) || 0;
    let zm = Math.max(1, Math.min(3, Number(d.fillImageZoom) || 1));
    let op = d.fillImageOpacity !== undefined ? Number(d.fillImageOpacity) : 100;

    _app.openModal({
      title: KAND.t('frameModalTitle'),
      bodyHtml:
        '<p class="sub-hint">' + KAND.t('frameModalHint') + '</p>' +
        '<div id="frameDragStage" class="frame-drag-stage"></div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="frZoom">' + KAND.t('frameZoomLabel') + ': <span id="frZVal">' + Math.round(zm * 100) + '</span>%</label>' +
        '<input type="range" id="frZoom" class="sub-range" min="100" max="300" step="5" value="' + Math.round(zm * 100) + '"></div>' +
        '<div class="field"><label for="frOp">' + KAND.t('frameOpLabel') + ': <span id="frOpVal">' + Math.round(op) + '</span>%</label>' +
        '<input type="range" id="frOp" class="sub-range" min="10" max="100" step="5" value="' + Math.round(op) + '"></div>' +
        '</div>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" id="frReset">' + KAND.t('frameReset') + '</button>' +
        '<button type="button" class="sub-btn" id="frChange">' + KAND.t('frameChange') + '</button>' +
        '<button type="button" class="sub-btn sub-btn-danger" id="frRemove">' + KAND.t('frameImgRemove') + '</button>' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn" id="frCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="frApply">' + KAND.t('apply') + '</button>',
      onMount: (body, footer, close) => {
        const stage = body.querySelector('#frameDragStage');
        const zoomEl = body.querySelector('#frZoom');
        const opEl = body.querySelector('#frOp');

        const refresh = () => {
          const rct = KAND.computeCoverImageRect(obj.width, obj.height, d.fillImageW || obj.width, d.fillImageH || obj.height, zm, ox, oy);
          ox = rct.ox;
          oy = rct.oy;
          d.fillImageX = ox;
          d.fillImageY = oy;
          d.fillImageZoom = zm;
          d.fillImageOpacity = op;
          stage.innerHTML = buildShapeSvgHtml(obj, d, '_modalprev');
          body.querySelector('#frZVal').textContent = Math.round(zm * 100);
          body.querySelector('#frOpVal').textContent = Math.round(op);
        };

        // ステージ上ドラッグで写真位置を調整
        let pDrag = null;
        stage.addEventListener('pointerdown', (e) => {
          const svg = stage.querySelector('svg');
          const sr = svg ? svg.getBoundingClientRect() : stage.getBoundingClientRect();
          const scaleX = obj.width / Math.max(1, sr.width);
          const scaleY = obj.height / Math.max(1, sr.height);
          pDrag = { sx: e.clientX, sy: e.clientY, origOx: ox, origOy: oy, scaleX: scaleX, scaleY: scaleY };
          stage.setPointerCapture(e.pointerId);
        });
        stage.addEventListener('pointermove', (e) => {
          if (!pDrag) return;
          ox = pDrag.origOx + (e.clientX - pDrag.sx) * pDrag.scaleX;
          oy = pDrag.origOy + (e.clientY - pDrag.sy) * pDrag.scaleY;
          refresh();
        });
        stage.addEventListener('pointerup', () => { pDrag = null; });
        stage.addEventListener('pointercancel', () => { pDrag = null; });

        zoomEl.addEventListener('input', () => {
          zm = Number(zoomEl.value) / 100;
          refresh();
        });
        opEl.addEventListener('input', () => {
          op = Number(opEl.value);
          refresh();
        });
        body.querySelector('#frReset').addEventListener('click', () => {
          ox = 0; oy = 0; zm = 1; op = 100;
          zoomEl.value = 100; opEl.value = 100;
          refresh();
        });
        body.querySelector('#frChange').addEventListener('click', () => {
          close();
          KAND.triggerShapeImagePick(obj.id);
        });
        body.querySelector('#frRemove').addEventListener('click', () => {
          KAND.removeShapeImage(obj.id);
          close();
        });

        refresh();
        footer.querySelector('#frCancel').addEventListener('click', close);
        footer.querySelector('#frApply').addEventListener('click', () => {
          obj.data.fillImageX = Math.round(ox);
          obj.data.fillImageY = Math.round(oy);
          obj.data.fillImageZoom = Number(zm.toFixed(2));
          obj.data.fillImageOpacity = Math.round(op);
          _app.pushHistory();
          _app.scheduleAutoSave();
          KAND.refreshObjectContent(obj.id);
          KAND.refreshSubPalette();
          close();
        });
      }
    });
  }

  // ============================================================
  // 編集モーダル：テキスト枠（＜文字＞／＜色・枠＞ タブ化＋プレビュー＋サイズ修正）
  // ============================================================
  function openTextEditModal(obj) {
    const d = obj.data;
    const curSize = Math.max(10, Math.round(Number(d.fontSize) || 18));
    const curLs = Number(d.letterSpacing) || 0;
    const curLh = Number(d.lineHeight) || 1.7;
    const curBg = (!d.bg || d.bg === 'transparent') ? 'none' : d.bg;
    const curBw = d.borderWidth !== undefined ? Number(d.borderWidth) : (d.border ? 2 : 0);

    // 現在値を必ず含めたサイズ一覧を生成（14px誤表示バグを完全に解消）
    const baseSizes = [12, 14, 16, 17, 18, 20, 22, 24, 26, 28, 32, 36, 42, 48];
    if (!baseSizes.includes(curSize)) baseSizes.push(curSize);
    baseSizes.sort((a, b) => a - b);

    _app.openModal({
      title: d.writingMode === 'vertical-rl' ? KAND.t('textModalTitleV') : KAND.t('textModalTitleH'),
      bodyHtml:
        '<div id="mtPreviewBox" class="text-preview-box"><div id="mtPreviewInner" class="text-preview-inner"></div></div>' +
        '<div class="modal-tabs">' +
        '<button type="button" class="modal-tab is-active" data-mtab="text">' + KAND.t('tabText') + '</button>' +
        '<button type="button" class="modal-tab" data-mtab="color">' + KAND.t('tabColorBorder') + '</button>' +
        '</div>' +
        '<div class="modal-tab-panel" data-mpanel="text">' +
        '<div class="field"><label for="mtText">' + KAND.t('textLabel') + '</label><textarea id="mtText" style="min-height:80px;">' + KAND.escapeHtml(d.text || '') + '</textarea></div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="mtMode">' + KAND.t('dirLabel') + '</label><select id="mtMode">' +
        '<option value="horizontal-tb" ' + (d.writingMode !== 'vertical-rl' ? 'selected' : '') + '>' + KAND.t('dirH') + '</option>' +
        '<option value="vertical-rl" ' + (d.writingMode === 'vertical-rl' ? 'selected' : '') + '>' + KAND.t('dirV') + '</option>' +
        '</select></div>' +
        '<div class="field"><label for="mtSize">' + KAND.t('fontSizeLabel') + '</label><select id="mtSize">' +
        baseSizes.map((s) => '<option value="' + s + '" ' + (curSize === s ? 'selected' : '') + '>' + s + 'px</option>').join('') +
        '</select></div>' +
        '</div>' +
        '<div class="field"><label>' + KAND.t('fontLabel') + '</label>' + buildFontPickerHtml('mtFontPick', d.fontFamily || 'gothic') + '</div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="mtLs">' + KAND.t('letterSpacingLabel') + ': <span id="mtLsVal">' + curLs + '</span>px</label>' +
        '<input type="range" id="mtLs" class="sub-range" min="-2" max="16" step="0.5" value="' + curLs + '"></div>' +
        '<div class="field"><label for="mtLh">' + KAND.t('lineHeightLabel') + ': <span id="mtLhVal">' + curLh.toFixed(1) + '</span></label>' +
        '<input type="range" id="mtLh" class="sub-range" min="1.0" max="2.8" step="0.1" value="' + curLh.toFixed(1) + '"></div>' +
        '</div>' +
        '<div class="field" style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:0;">' +
        '<label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="mtBold" ' + (d.bold ? 'checked' : '') + '> ' + KAND.t('boldCheck') + '</label>' +
        '<label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="mtTcy" ' + (d.autoTcy !== false ? 'checked' : '') + '> ' + KAND.t('tcyCheck') + '</label>' +
        '</div>' +
        '</div>' +
        '<div class="modal-tab-panel" data-mpanel="color" hidden>' +
        '<div class="field"><label>' + KAND.t('fontColorLabel') + '</label>' + buildColorPickerHtml('mtColorPick', d.color || '#1e293b', true, false) + '</div>' +
        '<div class="field"><label>' + KAND.t('bgColorLabel') + '</label>' + buildColorPickerHtml('mtBgPick', curBg, true, true) + '</div>' +
        '<div class="field"><label for="mtBorderW">' + KAND.t('boxBorderWLabel') + ': <span id="mtBwVal">' + Math.round(curBw) + '</span>px</label>' +
        '<input type="range" id="mtBorderW" class="sub-range" min="0" max="12" step="1" value="' + Math.round(curBw) + '"></div>' +
        '<div class="field" style="margin-bottom:0;"><label>' + KAND.t('boxBorderCLabel') + '</label>' + buildColorPickerHtml('mtBorderCPick', d.borderColor || '#334155', true, false) + '</div>' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn" id="mtCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="mtSave">' + KAND.t('saveAndApply') + '</button>',
      onMount: (body, footer, close) => {
        bindModalTabs(body);
        const prevInner = body.querySelector('#mtPreviewInner');
        const lsInput = body.querySelector('#mtLs');
        const lhInput = body.querySelector('#mtLh');
        const bwInput = body.querySelector('#mtBorderW');

        const refreshPreview = () => {
          const mode = body.querySelector('#mtMode').value;
          const isVert = mode === 'vertical-rl';
          const fi = KAND.getFontInfo(fontPicker.getValue());
          const sz = Number(body.querySelector('#mtSize').value) || 18;
          const ls = Number(lsInput.value) || 0;
          const lh = Number(lhInput.value) || 1.7;
          const bw = Number(bwInput.value) || 0;
          const bc = borderCPicker.getValue();
          const bg = bgPicker.getValue();
          const bold = body.querySelector('#mtBold').checked;
          const col = colorPicker.getValue();

          body.querySelector('#mtLsVal').textContent = ls;
          body.querySelector('#mtLhVal').textContent = lh.toFixed(1);
          body.querySelector('#mtBwVal').textContent = bw;

          prevInner.className = 'text-preview-inner' + (isVert ? ' is-vertical' : '');
          prevInner.textContent = (body.querySelector('#mtText').value || 'サンプル文章').slice(0, 80);
          prevInner.style.fontFamily = fi.css;
          prevInner.style.fontSize = Math.min(sz, 28) + 'px';
          prevInner.style.fontWeight = bold ? '700' : (fi.weight === '900' ? '900' : '400');
          prevInner.style.letterSpacing = ls + 'px';
          prevInner.style.lineHeight = String(lh);
          prevInner.style.color = col;
          prevInner.style.background = bg === 'none' ? 'transparent' : bg;
          prevInner.style.border = bw > 0 ? bw + 'px solid ' + bc : '1px dashed #94a3b8';
        };

        const fontPicker = bindFontPicker(body, 'mtFontPick', refreshPreview);
        const colorPicker = bindColorPicker(body, 'mtColorPick', refreshPreview);
        const bgPicker = bindColorPicker(body, 'mtBgPick', refreshPreview);
        const borderCPicker = bindColorPicker(body, 'mtBorderCPick', refreshPreview);

        body.querySelectorAll('#mtText, #mtMode, #mtSize, #mtLs, #mtLh, #mtBorderW, #mtBold, #mtTcy').forEach((el) => {
          el.addEventListener('input', refreshPreview);
          el.addEventListener('change', refreshPreview);
        });
        refreshPreview();

        footer.querySelector('#mtCancel').addEventListener('click', close);
        footer.querySelector('#mtSave').addEventListener('click', () => {
          d.text = body.querySelector('#mtText').value;
          d.writingMode = body.querySelector('#mtMode').value;
          d.fontFamily = fontPicker.getValue();
          d.fontSize = Number(body.querySelector('#mtSize').value) || curSize;
          d.letterSpacing = Number(lsInput.value) || 0;
          d.lineHeight = Number(lhInput.value) || 1.7;
          d.color = colorPicker.getValue();
          const bgVal = bgPicker.getValue();
          d.bg = bgVal === 'none' ? 'transparent' : bgVal;
          const bwVal = Number(bwInput.value) || 0;
          d.borderWidth = bwVal;
          d.border = bwVal > 0;
          d.borderColor = borderCPicker.getValue();
          d.bold = body.querySelector('#mtBold').checked;
          d.autoTcy = body.querySelector('#mtTcy').checked;
          _app.pushHistory();
          _app.scheduleAutoSave();
          _app.updateCounts();
          KAND.renderDtpMode(_app.doc);
          KAND.selectDtpObject(obj.id);
          close();
        });
      }
    });
  }

  // ============================================================
  // 編集モーダル：SVG飾り文字（＜文字＞／＜色＞ タブ化＋塗り2「なし」連動＋外枠）
  // ============================================================
  function openWordArtModal(obj) {
    const d = Object.assign({}, obj.data);
    const curLs = Number(d.letterSpacing) || 0;
    const curBoxBw = Math.max(0, Number(d.boxBorderWidth) || 0);
    const curBoxBc = d.boxBorderColor || '#1e293b';
    let lastFill2 = (d.fill2 && d.fill2 !== 'none') ? d.fill2 : '#f59e0b';
    const initialFill2 = d.useGradient ? lastFill2 : 'none';

    _app.openModal({
      title: KAND.t('waTitle'),
      bodyHtml:
        '<div id="waPreview" class="wordart-preview"></div>' +
        '<div class="modal-tabs">' +
        '<button type="button" class="modal-tab is-active" data-mtab="text">' + KAND.t('tabText') + '</button>' +
        '<button type="button" class="modal-tab" data-mtab="color">' + KAND.t('tabColor') + '</button>' +
        '</div>' +
        '<div class="modal-tab-panel" data-mpanel="text">' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="waText">' + KAND.t('waText') + '</label><input type="text" id="waText" maxlength="30" value="' + KAND.escapeHtml(d.text || '') + '"></div>' +
        '<div class="field"><label for="waMode">' + KAND.t('dirLabel') + '</label><select id="waMode">' +
        '<option value="horizontal-tb" ' + (d.writingMode !== 'vertical-rl' ? 'selected' : '') + '>' + KAND.t('waDirH') + '</option>' +
        '<option value="vertical-rl" ' + (d.writingMode === 'vertical-rl' ? 'selected' : '') + '>' + KAND.t('waDirV') + '</option>' +
        '</select></div>' +
        '</div>' +
        '<div class="field"><label>' + KAND.t('fontLabel') + '</label>' + buildFontPickerHtml('waFontPick', d.fontFamily || 'gothic') +
        '<p class="sub-hint" style="margin:4px 0 0;">' + KAND.t('fontNote') + '</p></div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="waLs">' + KAND.t('letterSpacingLabel') + ': <span id="waLsVal">' + curLs + '</span>px</label>' +
        '<input type="range" id="waLs" class="sub-range" min="-4" max="24" step="1" value="' + curLs + '"></div>' +
        '<div class="field"><label for="waStrokeW">' + KAND.t('waStrokeW') + ': <span id="waSwVal">' + (Number(d.strokeWidth) || 0) + '</span></label>' +
        '<input type="range" id="waStrokeW" class="sub-range" min="0" max="14" value="' + (Number(d.strokeWidth) || 0) + '"></div>' +
        '</div>' +
        '<div class="field" style="display:flex;gap:14px;margin-bottom:0;">' +
        '<label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="waShadow" ' + (d.shadow ? 'checked' : '') + '> ' + KAND.t('waShadow') + '</label>' +
        '</div>' +
        '</div>' +
        '<div class="modal-tab-panel" data-mpanel="color" hidden>' +
        '<div class="field"><label>' + KAND.t('waFill1') + '</label>' + buildColorPickerHtml('waFillPick', d.fill || '#dc2626', true, false) + '</div>' +
        '<div class="field" id="waFill2Field">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
        '<label style="margin:0;">' + KAND.t('waFill2') + '</label>' +
        '<label style="display:flex;align-items:center;gap:4px;font-size:12px;font-weight:700;margin:0;"><input type="checkbox" id="waGrad" ' + (d.useGradient ? 'checked' : '') + '> ' + KAND.t('waGrad') + '</label>' +
        '</div>' +
        buildColorPickerHtml('waFill2Pick', initialFill2, true, true) +
        '</div>' +
        '<div class="field"><label>' + KAND.t('waStroke') + '</label>' + buildColorPickerHtml('waStrokePick', d.stroke || '#ffffff', true, false) + '</div>' +
        '<div class="field"><label for="waBoxBw">' + KAND.t('boxBorderWLabel') + ': <span id="waBoxBwVal">' + curBoxBw + '</span>px</label>' +
        '<input type="range" id="waBoxBw" class="sub-range" min="0" max="16" step="1" value="' + curBoxBw + '"></div>' +
        '<div class="field" style="margin-bottom:0;"><label>' + KAND.t('boxBorderCLabel') + '</label>' + buildColorPickerHtml('waBoxBcPick', curBoxBc, true, false) + '</div>' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn" id="waCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="waSave">' + KAND.t('save') + '</button>',
      onMount: (body, footer, close) => {
        bindModalTabs(body);
        const preview = body.querySelector('#waPreview');
        const gradCb = body.querySelector('#waGrad');
        const fontPick = bindFontPicker(body, 'waFontPick', (val) => { d.fontFamily = val; refresh(); });
        const fillPick = bindColorPicker(body, 'waFillPick', (hex) => { d.fill = hex; refresh(); });
        const fill2Pick = bindColorPicker(body, 'waFill2Pick', (val) => {
          if (val === 'none') {
            gradCb.checked = false;
            d.useGradient = false;
          } else {
            lastFill2 = val;
            d.fill2 = val;
            gradCb.checked = true;
            d.useGradient = true;
          }
          refresh();
        });
        const strokePick = bindColorPicker(body, 'waStrokePick', (hex) => { d.stroke = hex; refresh(); });
        const boxBcPick = bindColorPicker(body, 'waBoxBcPick', (hex) => { d.boxBorderColor = hex; refresh(); });

        gradCb.addEventListener('change', () => {
          if (gradCb.checked) {
            d.useGradient = true;
            fill2Pick.setValue(lastFill2, true);
          } else {
            d.useGradient = false;
            fill2Pick.setValue('none', true);
          }
          refresh();
        });

        const refresh = () => {
          d.text = body.querySelector('#waText').value || 'かざり文字';
          d.fontFamily = fontPick.getValue();
          d.letterSpacing = Number(body.querySelector('#waLs').value) || 0;
          d.fill = fillPick.getValue();
          const f2 = fill2Pick.getValue();
          d.useGradient = gradCb.checked && f2 !== 'none';
          if (f2 !== 'none') d.fill2 = f2;
          d.stroke = strokePick.getValue();
          d.strokeWidth = Number(body.querySelector('#waStrokeW').value);
          d.writingMode = body.querySelector('#waMode').value;
          d.shadow = body.querySelector('#waShadow').checked;
          d.boxBorderWidth = Number(body.querySelector('#waBoxBw').value) || 0;
          d.boxBorderColor = boxBcPick.getValue();
          body.querySelector('#waLsVal').textContent = d.letterSpacing;
          body.querySelector('#waSwVal').textContent = d.strokeWidth;
          body.querySelector('#waBoxBwVal').textContent = d.boxBorderWidth;
          preview.style.border = d.boxBorderWidth > 0
            ? d.boxBorderWidth + 'px solid ' + d.boxBorderColor
            : '1px dashed #94a3b8';
          preview.innerHTML = KAND.buildWordArtSvg(d, 'preview');
        };
        body.querySelectorAll('#waText, #waLs, #waStrokeW, #waMode, #waShadow, #waBoxBw').forEach((el) => {
          el.addEventListener('input', refresh);
          el.addEventListener('change', refresh);
        });
        refresh();

        footer.querySelector('#waCancel').addEventListener('click', close);
        footer.querySelector('#waSave').addEventListener('click', () => {
          const prevVert = obj.data.writingMode === 'vertical-rl';
          const nextVert = d.writingMode === 'vertical-rl';
          obj.data = Object.assign({}, d);
          if (prevVert !== nextVert) {
            const tmp = obj.width;
            obj.width = Math.max(80, obj.height);
            obj.height = Math.max(80, tmp);
          }
          _app.pushHistory();
          _app.scheduleAutoSave();
          _app.updateCounts();
          KAND.renderDtpMode(_app.doc);
          KAND.selectDtpObject(obj.id);
          close();
        });
      }
    });
  }

  // ============================================================
  // 編集モーダル：写真の切り抜き・ぼかし
  // ============================================================
  function openImageEditModal(obj) {
    const d = Object.assign({}, obj.data);
    const shapes = [
      { key: 'none', shortStd: '四角', shortEasy: 'しかく', svg: '<rect x="3" y="3" width="24" height="20" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>' },
      { key: 'rounded', shortStd: '角丸', shortEasy: 'かどまる', svg: '<rect x="3" y="3" width="24" height="20" rx="6" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>' },
      { key: 'circle', shortStd: '丸', shortEasy: 'まる', svg: '<circle cx="15" cy="13" r="10.5" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>' },
      { key: 'oval', shortStd: '楕円', shortEasy: 'だえん', svg: '<ellipse cx="15" cy="13" rx="12.5" ry="9" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>' },
      { key: 'diamond', shortStd: 'ひし形', shortEasy: 'ひしがた', svg: '<polygon points="15,2 27,13 15,24 3,13" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>' }
    ];
    const shapeButtons = shapes.map((s) => {
      const active = (d.clip || 'none') === s.key ? ' is-active' : '';
      const lbl = KAND.getLang() === 'easy' ? s.shortEasy : s.shortStd;
      return '<button type="button" class="shape-pick-btn' + active + '" data-clip="' + s.key + '">' +
        '<svg viewBox="0 0 30 26" aria-hidden="true">' + s.svg + '</svg>' +
        '<span>' + lbl + '</span></button>';
    }).join('');

    _app.openModal({
      title: KAND.t('imTitle'),
      bodyHtml:
        '<div class="img-preview-box"><img id="imPrev" src="' + (d.src || '') + '" alt=""></div>' +
        '<div class="field"><label>' + KAND.t('imClipLabel') + '</label>' +
        '<div class="shape-pick-grid" id="imClipGrid">' + shapeButtons + '</div></div>' +
        '<div class="field"><label for="imFeather">' + KAND.t('imFeatherLabel') + ': <span id="imFVal">' + (Number(d.feather) || 0) + '</span>%</label>' +
        '<input type="range" id="imFeather" class="sub-range" min="0" max="100" value="' + (Number(d.feather) || 0) + '"></div>' +
        '<p class="sub-hint">' + KAND.t('imNote') + '</p>',
      footerHtml:
        '<button type="button" class="btn" id="imCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="imSave">' + KAND.t('apply') + '</button>',
      onMount: (body, footer, close) => {
        const prev = body.querySelector('#imPrev');
        const refresh = () => {
          d.feather = Number(body.querySelector('#imFeather').value) || 0;
          body.querySelector('#imFVal').textContent = d.feather;
          prev.style.clipPath = KAND.getClipCss(d.clip);
          const mask = KAND.getFeatherCss(d.feather);
          prev.style.webkitMaskImage = mask || 'none';
          prev.style.maskImage = mask || 'none';
          body.querySelectorAll('#imClipGrid .shape-pick-btn').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.clip === (d.clip || 'none'));
          });
        };
        body.querySelectorAll('#imClipGrid .shape-pick-btn').forEach((btn) => {
          btn.addEventListener('click', () => { d.clip = btn.dataset.clip; refresh(); });
        });
        body.querySelector('#imFeather').addEventListener('input', refresh);
        refresh();

        footer.querySelector('#imCancel').addEventListener('click', close);
        footer.querySelector('#imSave').addEventListener('click', () => {
          obj.data.clip = d.clip;
          obj.data.feather = d.feather;
          _app.pushHistory();
          _app.scheduleAutoSave();
          KAND.renderDtpMode(_app.doc);
          KAND.selectDtpObject(obj.id);
          close();
        });
      }
    });
  }

  KAND.getDtpCharCount = function (doc) {
    let total = 0;
    for (const o of (doc.objects || [])) {
      if ((o.type === 'text' || o.type === 'wordart') && o.data && o.data.text) {
        total += String(o.data.text).replace(/[\s\u3000\r\n]/g, '').length;
      }
    }
    return total;
  };
})(window);
