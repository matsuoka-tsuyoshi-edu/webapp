/* ============================================================
 * KAND dtp-mode.js — 第2弾「PageMaker風ミニDTP」モード
 * 自由配置 / ドラッグ / 4隅リサイズ / 回転 / スナップ・吸着
 * 横書き入力→縦書き配置枠 / SVG飾り文字 / 写真ぼかし切り抜き / 図形
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  const SNAP_GRID = 20;
  const SNAP_THRESHOLD = 8;

  let _app = null;
  let layerEl = null;
  let selectedId = null;
  let activeTool = 'select';
  let snapEnabled = true;
  let showGrid = false;
  let dragState = null;

  KAND.nextZIndex = function (doc) {
    const arr = (doc.objects || []).map((o) => Number(o.zIndex) || 0);
    return arr.length ? Math.max(...arr) + 1 : 1;
  };

  KAND.getSelectedDtpObject = function () {
    if (!_app || !selectedId) return null;
    return (_app.doc.objects || []).find((o) => o.id === selectedId) || null;
  };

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
      btn.textContent = snapEnabled ? '吸着:ON' : '吸着:OFF';
      btn.classList.toggle('is-on', snapEnabled);
    }
  };

  KAND.setGridVisible = function (v) {
    showGrid = !!v;
    document.getElementById('paper').classList.toggle('show-grid', showGrid);
    const btn = document.getElementById('btnGridToggle');
    if (btn) btn.classList.toggle('is-on', showGrid);
  };

  KAND.initDtpMode = function (app) {
    _app = app;
    layerEl = document.getElementById('dtpLayer');
    if (!layerEl) return;

    KAND.setSnapEnabled(true);
    KAND.setGridVisible(false);

    // DTPレイヤーのポインター操作（配置 / 選択解除）
    layerEl.addEventListener('pointerdown', (e) => {
      if (e.target !== layerEl) return;

      const pos = clientToPaper(e.clientX, e.clientY);
      if (activeTool === 'select') {
        KAND.selectDtpObject(null);
        return;
      }
      if (activeTool === 'text-h') {
        createTextObj(pos.x, pos.y, 'horizontal-tb');
      } else if (activeTool === 'text-v') {
        createTextObj(pos.x, pos.y, 'vertical-rl');
      } else if (activeTool === 'wordart') {
        createWordArtObj(pos.x, pos.y);
      } else if (activeTool === 'shape') {
        createShapeObj(pos.x, pos.y, 'rounded');
      } else if (activeTool === 'image') {
        triggerDtpImagePick(pos.x, pos.y);
      }
      // 置いたら選択ツールに戻す（使いやすいPageMaker操作）
      KAND.setDtpTool('select');
    });

    // DTP画像読み込み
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
        _app.toast('しゃしんを置きました');
      } catch (err) {
        _app.toast('しゃしんを開けませんでした');
      }
    });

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
      if (!selectedId) return;
      const obj = KAND.getSelectedDtpObject();
      if (!obj) return;

      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { obj.x -= step; e.preventDefault(); }
      else if (e.key === 'ArrowRight') { obj.x += step; e.preventDefault(); }
      else if (e.key === 'ArrowUp') { obj.y -= step; e.preventDefault(); }
      else if (e.key === 'ArrowDown') { obj.y += step; e.preventDefault(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        KAND.deleteSelectedDtpObject();
        return;
      } else {
        return;
      }
      updateObjDom(obj);
      _app.scheduleAutoSave();
    });
  };

  let pendingImgPos = null;
  function triggerDtpImagePick(x, y) {
    pendingImgPos = (typeof x === 'number') ? { x: Math.round(x - 120), y: Math.round(y - 90) } : null;
    const inputImg = document.getElementById('inputImageDtp');
    inputImg.value = '';
    inputImg.click();
  }
  KAND.triggerDtpImagePick = triggerDtpImagePick;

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

  KAND.selectDtpObject = function (id) {
    selectedId = id;
    if (layerEl) {
      layerEl.querySelectorAll('.dtp-obj').forEach((el) => {
        const isSel = el.dataset.id === id;
        el.classList.toggle('is-selected', isSel);
        el.querySelectorAll('.obj-handle').forEach((h) => h.remove());
        if (isSel) attachHandles(el, id);
      });
    }
    KAND.refreshSubPalette();
  };

  // オブジェクト作成ヘルパー
  function createTextObj(x, y, mode) {
    const p = KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    const isVert = mode === 'vertical-rl';
    const w = isVert ? 190 : 300;
    const h = isVert ? 320 : 140;
    const obj = {
      id: KAND.uid('txt'),
      type: 'text',
      x: Math.max(16, Math.min(p.w - w - 16, Math.round(x - w / 2))),
      y: Math.max(16, Math.min(p.h - h - 16, Math.round(y - h / 2))),
      width: w,
      height: h,
      rotation: 0,
      zIndex: KAND.nextZIndex(_app.doc),
      data: {
        text: isVert ? 'ここに文章を書こう！\nダブルタップで直せます。' : 'ここに文章を書こう！\nダブルタップで直せます。',
        writingMode: mode,
        fontSize: 18,
        lineHeight: 1.7,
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
    const p = KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    createTextObj(p.w / 2, p.h / 2, mode || 'horizontal-tb');
  };

  function createWordArtObj(x, y) {
    const p = KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    const w = 420;
    const h = 100;
    const obj = {
      id: KAND.uid('wa'),
      type: 'wordart',
      x: Math.max(16, Math.min(p.w - w - 16, Math.round(x - w / 2))),
      y: Math.max(16, Math.min(p.h - h - 16, Math.round(y - h / 2))),
      width: w,
      height: h,
      rotation: 0,
      zIndex: KAND.nextZIndex(_app.doc),
      data: {
        text: 'おおみだし！',
        fill: '#0284c7',
        fill2: '#38bdf8',
        useGradient: true,
        stroke: '#ffffff',
        strokeWidth: 7,
        shadow: true,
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
    const p = KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    createWordArtObj(p.w / 2, 180);
  };

  function createShapeObj(x, y, shapeType) {
    const p = KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    const w = shapeType === 'line' ? 280 : 180;
    const h = shapeType === 'line' ? 24 : 130;
    const obj = {
      id: KAND.uid('shp'),
      type: 'shape',
      x: Math.max(16, Math.min(p.w - w - 16, Math.round(x - w / 2))),
      y: Math.max(16, Math.min(p.h - h - 16, Math.round(y - h / 2))),
      width: w,
      height: h,
      rotation: 0,
      zIndex: KAND.nextZIndex(_app.doc),
      data: {
        shape: shapeType || 'rounded',
        fill: shapeType === 'bubble' ? '#fef9c3' : '#e0f2fe',
        stroke: shapeType === 'bubble' ? '#ca8a04' : '#0284c7',
        strokeWidth: 3,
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
    const p = KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    createShapeObj(p.w / 2, p.h / 2, shapeType);
  };

  // 操作系（複製 / 削除 / 重なり順）
  KAND.duplicateSelectedDtpObject = function () {
    const src = KAND.getSelectedDtpObject();
    if (!src) return;
    const copy = JSON.parse(JSON.stringify(src));
    copy.id = KAND.uid(src.type);
    copy.x += 20;
    copy.y += 20;
    copy.zIndex = KAND.nextZIndex(_app.doc);
    _app.doc.objects.push(copy);
    _app.pushHistory();
    _app.scheduleAutoSave();
    _app.updateCounts();
    KAND.renderDtpMode(_app.doc);
    KAND.selectDtpObject(copy.id);
  };

  KAND.deleteSelectedDtpObject = function () {
    if (!selectedId) return;
    _app.doc.objects = (_app.doc.objects || []).filter((o) => o.id !== selectedId);
    selectedId = null;
    _app.pushHistory();
    _app.scheduleAutoSave();
    _app.updateCounts();
    KAND.renderDtpMode(_app.doc);
    KAND.refreshSubPalette();
  };

  KAND.reorderSelectedDtpObject = function (dir) {
    const obj = KAND.getSelectedDtpObject();
    if (!obj) return;
    const zs = _app.doc.objects.map((o) => Number(o.zIndex) || 0);
    if (dir === 'front') {
      obj.zIndex = (zs.length ? Math.max(...zs) : 0) + 1;
    } else {
      obj.zIndex = (zs.length ? Math.min(...zs) : 0) - 1;
    }
    _app.pushHistory();
    _app.scheduleAutoSave();
    KAND.renderDtpMode(_app.doc);
    KAND.selectDtpObject(obj.id);
  };

  KAND.editSelectedDtpObject = function () {
    const obj = KAND.getSelectedDtpObject();
    if (!obj) return;
    if (obj.type === 'text') openTextEditModal(obj);
    else if (obj.type === 'wordart') openWordArtModal(obj);
    else if (obj.type === 'image') openImageEditModal(obj);
  };

  // ============================================================
  // 描画
  // ============================================================
  function formatVerticalTextHtml(text, autoTcy) {
    let html = KAND.escapeHtml(text);
    if (autoTcy) {
      // 2桁の半角数字・!? を縦中横に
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
      const fam = d.fontFamily === 'mincho'
        ? '"Hiragino Mincho ProN","Yu Mincho",serif'
        : '"Hiragino Kaku Gothic ProN","Yu Gothic UI","Meiryo",sans-serif';
      const inner = isVert
        ? formatVerticalTextHtml(d.text || '', d.autoTcy !== false)
        : KAND.escapeHtml(d.text || '');
      content.innerHTML =
        '<div class="dtp-text-box ' + (isVert ? 'is-vertical' : '') + '" ' +
        'style="font-size:' + (Number(d.fontSize) || 16) + 'px;' +
        'line-height:' + (Number(d.lineHeight) || 1.7) + ';' +
        'color:' + (d.color || '#1e293b') + ';' +
        'background:' + (d.bg || 'transparent') + ';' +
        'border:' + (d.border ? '1.5px dashed #64748b' : 'none') + ';' +
        'font-family:' + fam + ';' +
        'font-weight:' + (d.bold ? '700' : '400') + ';' +
        'text-align:' + (d.align || 'left') + ';">' + inner + '</div>';
    } else if (obj.type === 'wordart') {
      content.innerHTML = KAND.buildWordArtSvg(d, obj.id);
    } else if (obj.type === 'image') {
      const clip = KAND.getClipCss(d.clip);
      const mask = KAND.getFeatherCss(d.feather);
      const maskStyle = mask ? '-webkit-mask-image:' + mask + ';mask-image:' + mask + ';' : '';
      content.innerHTML =
        '<div class="dtp-img-wrap">' +
        '<img src="' + (d.src || '') + '" alt="しゃしん" ' +
        'style="clip-path:' + clip + ';' + maskStyle + '">' +
        '</div>';
    } else if (obj.type === 'shape') {
      const fill = d.fill || '#e0f2fe';
      const stroke = d.stroke || '#0284c7';
      const sw = Number(d.strokeWidth) || 0;
      let svgBody = '';
      if (d.shape === 'circle') {
        svgBody = '<ellipse cx="50" cy="50" rx="' + (50 - sw) + '" ry="' + (50 - sw) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" vector-effect="non-scaling-stroke"/>';
      } else if (d.shape === 'line') {
        svgBody = '<line x1="0" y1="50" x2="100" y2="50" stroke="' + stroke + '" stroke-width="' + Math.max(3, sw || 4) + '" vector-effect="non-scaling-stroke"/>';
      } else if (d.shape === 'bubble') {
        svgBody = '<path d="M8,6 H92 Q97,6 97,14 V74 Q97,82 92,82 H42 L26,96 L28,82 H8 Q3,82 3,74 V14 Q3,6 8,6 Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" vector-effect="non-scaling-stroke"/>';
      } else if (d.shape === 'rounded') {
        svgBody = '<rect x="1" y="1" width="98" height="98" rx="12" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" vector-effect="non-scaling-stroke"/>';
      } else {
        svgBody = '<rect x="0" y="0" width="100" height="100" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" vector-effect="non-scaling-stroke"/>';
      }
      content.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%;display:block;">' +
        svgBody + '</svg>' +
        (d.text ? '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:700;color:#0369a1;font-size:16px;pointer-events:none;">' + KAND.escapeHtml(d.text) + '</div>' : '');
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
  }

  function attachHandles(el, id) {
    ['nw', 'ne', 'sw', 'se'].forEach((dir) => {
      const h = document.createElement('div');
      h.className = 'obj-handle obj-handle-' + dir;
      h.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        startDrag(e, id, 'resize-' + dir);
      });
      el.appendChild(h);
    });
    const rot = document.createElement('div');
    rot.className = 'obj-handle obj-handle-rot';
    rot.textContent = '↻';
    rot.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      startDrag(e, id, 'rotate');
    });
    el.appendChild(rot);
  }

  KAND.renderDtpMode = function (doc) {
    if (!layerEl) layerEl = document.getElementById('dtpLayer');
    if (!layerEl) return;
    layerEl.innerHTML = '';

    const sorted = (doc.objects || []).slice().sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    let lastTapTime = 0;
    let lastTapId = null;

    for (const obj of sorted) {
      const el = document.createElement('div');
      el.className = 'dtp-obj' + (obj.id === selectedId ? ' is-selected' : '');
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

      // タッチ・マウス両対応のダブルタップ検出（iPad Safari対策）
      el.addEventListener('pointerdown', (e) => {
        if (e.target.classList.contains('obj-handle')) return;
        e.stopPropagation();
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
        KAND.selectDtpObject(obj.id);
        startDrag(e, obj.id, 'move');
      });

      if (obj.id === selectedId) {
        attachHandles(el, obj.id);
      }
      layerEl.appendChild(el);
    }
  };

  // ============================================================
  // ドラッグ・リサイズ・回転 & スナップ
  // ============================================================
  function startDrag(e, id, mode) {
    const obj = (_app.doc.objects || []).find((o) => o.id === id);
    if (!obj) return;
    const p = clientToPaper(e.clientX, e.clientY);
    dragState = {
      id: id,
      mode: mode,
      startMouse: p,
      origX: obj.x,
      origY: obj.y,
      origW: obj.width,
      origH: obj.height,
      origRot: Number(obj.rotation) || 0,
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
    if (!dragState) return;
    const obj = (_app.doc.objects || []).find((o) => o.id === dragState.id);
    if (!obj) return;

    const p = clientToPaper(e.clientX, e.clientY);
    const dx = p.x - dragState.startMouse.x;
    const dy = p.y - dragState.startMouse.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) dragState.moved = true;

    const paperSize = KAND.PAPER[_app.doc.meta.orientation || 'portrait'];
    let guideX = null;
    let guideY = null;

    if (dragState.mode === 'move') {
      let nx = dragState.origX + dx;
      let ny = dragState.origY + dy;

      if (snapEnabled) {
        // 用紙中央スナップ優先
        const centerX = paperSize.w / 2;
        const centerY = paperSize.h / 2;
        if (Math.abs((nx + obj.width / 2) - centerX) < SNAP_THRESHOLD) {
          nx = centerX - obj.width / 2;
          guideX = centerX;
        } else {
          nx = Math.round(nx / SNAP_GRID) * SNAP_GRID;
        }
        if (Math.abs((ny + obj.height / 2) - centerY) < SNAP_THRESHOLD) {
          ny = centerY - obj.height / 2;
          guideY = centerY;
        } else {
          ny = Math.round(ny / SNAP_GRID) * SNAP_GRID;
        }
      }
      obj.x = Math.round(nx);
      obj.y = Math.round(ny);
    } else if (dragState.mode.startsWith('resize-')) {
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
  // 編集モーダル：テキスト枠（横書き入力→縦書き配置対応）
  // ============================================================
  function openTextEditModal(obj) {
    const d = obj.data;
    const colorOptions = KAND.COLORS.filter((c) => c.hex !== '#ffffff').map((c) =>
      '<option value="' + c.hex + '" ' + (d.color === c.hex ? 'selected' : '') + '>' + c.name + '</option>'
    ).join('');

    _app.openModal({
      title: d.writingMode === 'vertical-rl' ? 'たて書きのぶんを直す' : 'よこ書きのぶんを直す',
      bodyHtml:
        '<p class="sub-hint">ここでは<strong>よこ書き</strong>で楽に入力できます。「ほぞん」を押すと紙の上の向きに反映されます。</p>' +
        '<div class="field"><label for="mtText">文章</label><textarea id="mtText">' + KAND.escapeHtml(d.text || '') + '</textarea></div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="mtMode">むき</label><select id="mtMode">' +
        '<option value="horizontal-tb" ' + (d.writingMode !== 'vertical-rl' ? 'selected' : '') + '>よこ書き</option>' +
        '<option value="vertical-rl" ' + (d.writingMode === 'vertical-rl' ? 'selected' : '') + '>たて書き（新聞）</option>' +
        '</select></div>' +
        '<div class="field"><label for="mtFont">しょたい</label><select id="mtFont">' +
        '<option value="mincho" ' + (d.fontFamily === 'mincho' ? 'selected' : '') + '>みんちょう（新聞）</option>' +
        '<option value="gothic" ' + (d.fontFamily !== 'mincho' ? 'selected' : '') + '>ゴシック（見やすい）</option>' +
        '</select></div>' +
        '<div class="field"><label for="mtSize">もじの大きさ</label><select id="mtSize">' +
        [14, 16, 18, 22, 26, 32].map((s) => '<option value="' + s + '" ' + (Number(d.fontSize) === s ? 'selected' : '') + '>' + s + 'px</option>').join('') +
        '</select></div>' +
        '<div class="field"><label for="mtColor">もじの色</label><select id="mtColor">' + colorOptions + '</select></div>' +
        '</div>' +
        '<div class="field" style="display:flex;gap:14px;flex-wrap:wrap;">' +
        '<label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="mtBorder" ' + (d.border ? 'checked' : '') + '> てんせん枠</label>' +
        '<label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="mtBold" ' + (d.bold ? 'checked' : '') + '> 太字</label>' +
        '<label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="mtTcy" ' + (d.autoTcy !== false ? 'checked' : '') + '> 数字2けたを横ならび</label>' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn" id="mtCancel">キャンセル</button>' +
        '<button type="button" class="btn btn-primary" id="mtSave">ほぞんして反映</button>',
      onMount: (body, footer, close) => {
        footer.querySelector('#mtCancel').addEventListener('click', close);
        footer.querySelector('#mtSave').addEventListener('click', () => {
          d.text = body.querySelector('#mtText').value;
          d.writingMode = body.querySelector('#mtMode').value;
          d.fontFamily = body.querySelector('#mtFont').value;
          d.fontSize = Number(body.querySelector('#mtSize').value) || 18;
          d.color = body.querySelector('#mtColor').value;
          d.border = body.querySelector('#mtBorder').checked;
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
  // 編集モーダル：SVG飾り文字
  // ============================================================
  function openWordArtModal(obj) {
    const d = Object.assign({}, obj.data);

    function colorSel(id, val) {
      return '<select id="' + id + '">' +
        KAND.COLORS.map((c) => '<option value="' + c.hex + '" ' + (val === c.hex ? 'selected' : '') + '>' + c.name + '</option>').join('') +
        '</select>';
    }

    _app.openModal({
      title: 'かざり文字をデザイン',
      bodyHtml:
        '<div id="waPreview" class="wordart-preview"></div>' +
        '<div class="field"><label for="waText">もじ</label><input type="text" id="waText" maxlength="30" value="' + KAND.escapeHtml(d.text || '') + '"></div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="waFill">ぬり色1</label>' + colorSel('waFill', d.fill) + '</div>' +
        '<div class="field"><label for="waFill2">ぬり色2（グラデ）</label>' + colorSel('waFill2', d.fill2 || '#f59e0b') + '</div>' +
        '<div class="field"><label for="waStroke">フチの色</label>' + colorSel('waStroke', d.stroke || '#ffffff') + '</div>' +
        '<div class="field"><label for="waMode">むき</label><select id="waMode">' +
        '<option value="horizontal-tb" ' + (d.writingMode !== 'vertical-rl' ? 'selected' : '') + '>よこ</option>' +
        '<option value="vertical-rl" ' + (d.writingMode === 'vertical-rl' ? 'selected' : '') + '>たて</option>' +
        '</select></div>' +
        '</div>' +
        '<div class="field"><label for="waStrokeW">フチの太さ: <span id="waSwVal">' + (Number(d.strokeWidth) || 0) + '</span></label>' +
        '<input type="range" id="waStrokeW" class="sub-range" min="0" max="14" value="' + (Number(d.strokeWidth) || 0) + '"></div>' +
        '<div class="field" style="display:flex;gap:14px;">' +
        '<label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="waGrad" ' + (d.useGradient ? 'checked' : '') + '> グラデーション</label>' +
        '<label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="waShadow" ' + (d.shadow ? 'checked' : '') + '> かげをつける</label>' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn" id="waCancel">キャンセル</button>' +
        '<button type="button" class="btn btn-primary" id="waSave">ほぞん</button>',
      onMount: (body, footer, close) => {
        const preview = body.querySelector('#waPreview');
        const refresh = () => {
          d.text = body.querySelector('#waText').value || 'かざり文字';
          d.fill = body.querySelector('#waFill').value;
          d.fill2 = body.querySelector('#waFill2').value;
          d.stroke = body.querySelector('#waStroke').value;
          d.strokeWidth = Number(body.querySelector('#waStrokeW').value);
          d.writingMode = body.querySelector('#waMode').value;
          d.useGradient = body.querySelector('#waGrad').checked;
          d.shadow = body.querySelector('#waShadow').checked;
          body.querySelector('#waSwVal').textContent = d.strokeWidth;
          preview.innerHTML = KAND.buildWordArtSvg(d, 'preview');
        };
        body.querySelectorAll('input, select').forEach((el) => {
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
    _app.openModal({
      title: 'しゃしんの切りぬき・ぼかし',
      bodyHtml:
        '<div class="img-preview-box"><img id="imPrev" src="' + (d.src || '') + '" alt=""></div>' +
        '<div class="field"><label for="imClip">切りぬく形</label><select id="imClip">' +
        '<option value="none" ' + (d.clip === 'none' ? 'selected' : '') + '>しかく（そのまま）</option>' +
        '<option value="rounded" ' + (d.clip === 'rounded' ? 'selected' : '') + '>かどまる</option>' +
        '<option value="circle" ' + (d.clip === 'circle' ? 'selected' : '') + '>まる</option>' +
        '<option value="oval" ' + (d.clip === 'oval' ? 'selected' : '') + '>だえん</option>' +
        '<option value="diamond" ' + (d.clip === 'diamond' ? 'selected' : '') + '>ひしがた</option>' +
        '</select></div>' +
        '<div class="field"><label for="imFeather">ふちのぼかし: <span id="imFVal">' + (Number(d.feather) || 0) + '</span>%</label>' +
        '<input type="range" id="imFeather" class="sub-range" min="0" max="100" value="' + (Number(d.feather) || 0) + '"></div>' +
        '<p class="sub-hint">※ 印刷や画像共有のときも、自動でぼかしをきれいに焼きこみます。</p>',
      footerHtml:
        '<button type="button" class="btn" id="imCancel">キャンセル</button>' +
        '<button type="button" class="btn btn-primary" id="imSave">てきよう</button>',
      onMount: (body, footer, close) => {
        const prev = body.querySelector('#imPrev');
        const refresh = () => {
          d.clip = body.querySelector('#imClip').value;
          d.feather = Number(body.querySelector('#imFeather').value) || 0;
          body.querySelector('#imFVal').textContent = d.feather;
          prev.style.clipPath = KAND.getClipCss(d.clip);
          const mask = KAND.getFeatherCss(d.feather);
          prev.style.webkitMaskImage = mask || 'none';
          prev.style.maskImage = mask || 'none';
        };
        body.querySelector('#imClip').addEventListener('change', refresh);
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
