/* ============================================================
 * KAND palettes.js — PageMaker風フローティングパレット & コンテキスト式サブパレット
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};
  let _app = null;
  let shapeTab = 'fill'; // 'fill' | 'stroke'

  KAND.initPalettes = function (app) {
    _app = app;

    // メインツール選択
    document.querySelectorAll('#mainPalette .tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.tool;
        if (tool === 'image') {
          KAND.triggerDtpImagePick();
          KAND.setDtpTool('select');
          return;
        }
        KAND.setDtpTool(tool);
      });
    });

    // 折りたたみボタン
    document.querySelectorAll('.palette-min').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pal = document.getElementById(btn.dataset.collapse);
        if (!pal) return;
        const collapsed = pal.classList.toggle('is-collapsed');
        btn.textContent = collapsed ? '＋' : '−';
      });
    });

    // パレットドラッグ移動（画面外クランプ付き）
    document.querySelectorAll('[data-drag-handle]').forEach((head) => {
      let drag = null;
      const pal = document.getElementById(head.dataset.dragHandle);
      if (!pal) return;

      head.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        if (window.innerWidth <= 680) return; // スマホ縦は下部ドック固定
        const rect = pal.getBoundingClientRect();
        drag = {
          ox: e.clientX - rect.left,
          oy: e.clientY - rect.top
        };
        head.setPointerCapture(e.pointerId);
      });

      head.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const rect = pal.getBoundingClientRect();
        const maxX = Math.max(0, window.innerWidth - rect.width);
        const maxY = Math.max(0, window.innerHeight - rect.height);
        const nx = Math.max(0, Math.min(maxX, e.clientX - drag.ox));
        const ny = Math.max(48, Math.min(maxY, e.clientY - drag.oy));
        pal.style.left = nx + 'px';
        pal.style.top = ny + 'px';
        pal.style.right = 'auto';
      });

      head.addEventListener('pointerup', () => { drag = null; });
      head.addEventListener('pointercancel', () => { drag = null; });
    });

    window.addEventListener('resize', clampAllPalettes);
    KAND.refreshSubPalette();
  };

  function clampAllPalettes() {
    if (window.innerWidth <= 680) return;
    document.querySelectorAll('.floating-palette').forEach((pal) => {
      if (pal.hidden) return;
      const rect = pal.getBoundingClientRect();
      if (rect.right > window.innerWidth) {
        pal.style.left = Math.max(0, window.innerWidth - rect.width - 8) + 'px';
        pal.style.right = 'auto';
      }
      if (rect.bottom > window.innerHeight) {
        pal.style.top = Math.max(48, window.innerHeight - rect.height - 8) + 'px';
      }
    });
  }

  KAND.refreshSubPalette = function () {
    const titleEl = document.getElementById('subPaletteTitle');
    const bodyEl = document.getElementById('subPaletteBody');
    if (!titleEl || !bodyEl || !_app) return;

    const obj = KAND.getSelectedDtpObject();
    const tool = KAND.getActiveDtpTool();

    if (obj) {
      renderSelectedInspector(obj, titleEl, bodyEl);
    } else {
      renderToolHelper(tool, titleEl, bodyEl);
    }
  };

  function renderToolHelper(tool, titleEl, bodyEl) {
    titleEl.textContent = KAND.t('paletteSubHint');
    if (tool === 'text-h') {
      bodyEl.innerHTML =
        '<p class="sub-hint">' + KAND.t('hintTextH') + '</p>' +
        '<button type="button" class="sub-btn sub-btn-primary" id="spQuickAdd">' + KAND.t('placeCenter') + '</button>';
      bodyEl.querySelector('#spQuickAdd').onclick = () => { KAND.addDtpText('horizontal-tb'); KAND.setDtpTool('select'); };
    } else if (tool === 'text-v') {
      bodyEl.innerHTML =
        '<p class="sub-hint">' + KAND.t('hintTextV') + '</p>' +
        '<button type="button" class="sub-btn sub-btn-primary" id="spQuickAdd">' + KAND.t('placeCenter') + '</button>';
      bodyEl.querySelector('#spQuickAdd').onclick = () => { KAND.addDtpText('vertical-rl'); KAND.setDtpTool('select'); };
    } else if (tool === 'wordart') {
      bodyEl.innerHTML =
        '<p class="sub-hint">' + KAND.t('hintWordArt') + '</p>' +
        '<button type="button" class="sub-btn sub-btn-primary" id="spQuickAdd">' + KAND.t('placeCenter') + '</button>';
      bodyEl.querySelector('#spQuickAdd').onclick = () => { KAND.addDtpWordArt(); KAND.setDtpTool('select'); };
    } else if (tool === 'shape') {
      bodyEl.innerHTML =
        '<span class="sub-label">' + KAND.t('hintShape') + '</span>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" data-shp="rounded">' + KAND.t('shpRounded') + '</button>' +
        '<button type="button" class="sub-btn" data-shp="rect">' + KAND.t('shpRect') + '</button>' +
        '<button type="button" class="sub-btn" data-shp="circle">' + KAND.t('shpCircle') + '</button>' +
        '<button type="button" class="sub-btn" data-shp="bubble">' + KAND.t('shpBubble') + '</button>' +
        '<button type="button" class="sub-btn" data-shp="line">' + KAND.t('shpLine') + '</button>' +
        '</div>';
      bodyEl.querySelectorAll('[data-shp]').forEach((b) => {
        b.onclick = () => { KAND.addDtpShape(b.dataset.shp); KAND.setDtpTool('select'); };
      });
    } else {
      bodyEl.innerHTML =
        '<p class="sub-hint">' + KAND.t('hintDefault') + '</p>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" id="spAddH">' + KAND.t('addH') + '</button>' +
        '<button type="button" class="sub-btn" id="spAddV">' + KAND.t('addV') + '</button>' +
        '</div>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" id="spAddWa">' + KAND.t('addWa') + '</button>' +
        '<button type="button" class="sub-btn" id="spAddImg">' + KAND.t('addImg') + '</button>' +
        '</div>';
      bodyEl.querySelector('#spAddH').onclick = () => KAND.addDtpText('horizontal-tb');
      bodyEl.querySelector('#spAddV').onclick = () => KAND.addDtpText('vertical-rl');
      bodyEl.querySelector('#spAddWa').onclick = () => KAND.addDtpWordArt();
      bodyEl.querySelector('#spAddImg').onclick = () => KAND.triggerDtpImagePick();
    }
  }

  function renderSelectedInspector(obj, titleEl, bodyEl) {
    const names = {
      text: KAND.t('objText'),
      wordart: KAND.t('objWordArt'),
      image: KAND.t('objImage'),
      shape: KAND.t('objShape')
    };
    titleEl.textContent = names[obj.type] || KAND.t('paletteSub');

    let specificHtml = '';
    if (obj.type === 'text') {
      specificHtml = '<button type="button" class="sub-btn sub-btn-primary" id="spEdit">' + KAND.t('editText') + '</button>';
    } else if (obj.type === 'wordart') {
      specificHtml = '<button type="button" class="sub-btn sub-btn-primary" id="spEdit">' + KAND.t('editWordArt') + '</button>';
    } else if (obj.type === 'image') {
      specificHtml =
        '<button type="button" class="sub-btn sub-btn-primary" id="spEdit">' + KAND.t('editImage') + '</button>' +
        '<div><span class="sub-label">' + KAND.t('featherLabel') + ': <span id="spFVal">' + (Number(obj.data.feather) || 0) + '</span>%</span>' +
        '<input type="range" id="spFeather" class="sub-range" min="0" max="100" value="' + (Number(obj.data.feather) || 0) + '"></div>';
    } else if (obj.type === 'shape') {
      const isLine = obj.data.shape === 'line';
      const activeTab = isLine ? 'stroke' : shapeTab;
      const curColor = activeTab === 'stroke' ? (obj.data.stroke || '#0284c7') : (obj.data.fill || '#e0f2fe');
      const curOp = activeTab === 'stroke'
        ? (obj.data.strokeOpacity !== undefined ? Number(obj.data.strokeOpacity) : 100)
        : (obj.data.fillOpacity !== undefined ? Number(obj.data.fillOpacity) : 100);
      const curSw = obj.data.strokeWidth !== undefined ? Number(obj.data.strokeWidth) : 3;

      const swatches = KAND.SAMPLE_COLORS.map((c) => {
        const isAct = curColor.toLowerCase() === c.hex.toLowerCase() ? ' is-active' : '';
        return '<button type="button" class="swatch' + isAct + '" data-scolor="' + c.hex + '" style="background:' + c.hex + '" title="' + KAND.colorName(c) + '"></button>';
      }).join('');

      let radiusHtml = '';
      if (obj.data.shape === 'rounded' || obj.data.shape === 'rect') {
        const curR = obj.data.radius !== undefined
          ? Number(obj.data.radius)
          : (obj.data.shape === 'rounded' ? 18 : 0);
        const maxR = Math.max(20, Math.min(120, Math.floor(Math.min(obj.width, obj.height) / 2)));
        radiusHtml =
          '<div><span class="sub-label">' + KAND.t('cornerRadius') + ': <span id="spRVal">' + Math.round(curR) + '</span>px</span>' +
          '<input type="range" id="spRadius" class="sub-range" min="0" max="' + maxR + '" value="' + Math.min(Math.round(curR), maxR) + '"></div>';
      }

      const swHtml =
        '<div><span class="sub-label">' + KAND.t('strokeWidthLabel') + ': <span id="spSwVal">' + Math.round(curSw) + '</span>px</span>' +
        '<input type="range" id="spStrokeW" class="sub-range" min="' + (isLine ? 1 : 0) + '" max="20" value="' + Math.round(curSw) + '"></div>';

      const tabHtml = isLine
        ? ''
        : '<div class="sub-tabs">' +
          '<button type="button" class="sub-tab' + (activeTab === 'fill' ? ' is-active' : '') + '" data-stab="fill">' + KAND.t('tabFill') + '</button>' +
          '<button type="button" class="sub-tab' + (activeTab === 'stroke' ? ' is-active' : '') + '" data-stab="stroke">' + KAND.t('tabStroke') + '</button>' +
          '</div>';

      const pickerVal = /^#[0-9a-fA-F]{6}$/.test(curColor) ? curColor : '#0284c7';
      const colorSection =
        '<div>' +
        '<span class="sub-label">' + KAND.t('colorLabel') + '（' + (activeTab === 'stroke' ? KAND.t('tabStroke') : KAND.t('tabFill')) + '）</span>' +
        '<div class="sub-swatch-grid">' +
        swatches +
        '<label class="color-picker-btn" title="' + KAND.t('customColorTitle') + '">' +
        '<input type="color" id="spColorPicker" value="' + pickerVal + '" aria-label="' + KAND.t('customColorTitle') + '">' +
        '</label>' +
        '</div>' +
        '</div>' +
        '<div>' +
        '<span class="sub-label">' + KAND.t('opacityLabel') + ': <span id="spOpVal">' + Math.round(curOp) + '</span>%</span>' +
        '<input type="range" id="spOpacity" class="sub-range" min="0" max="100" value="' + Math.round(curOp) + '">' +
        '</div>';

      specificHtml = radiusHtml + swHtml + tabHtml + colorSection;
    }

    bodyEl.innerHTML =
      specificHtml +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn" id="spFront">' + KAND.t('front') + '</button>' +
      '<button type="button" class="sub-btn" id="spBack">' + KAND.t('back') + '</button>' +
      '</div>' +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn" id="spDup">' + KAND.t('duplicate') + '</button>' +
      '<button type="button" class="sub-btn sub-btn-danger" id="spDel">' + KAND.t('delete') + '</button>' +
      '</div>';

    const editBtn = bodyEl.querySelector('#spEdit');
    if (editBtn) editBtn.onclick = () => KAND.editSelectedDtpObject();

    const spFeather = bodyEl.querySelector('#spFeather');
    if (spFeather) {
      spFeather.addEventListener('input', () => {
        obj.data.feather = Number(spFeather.value) || 0;
        bodyEl.querySelector('#spFVal').textContent = obj.data.feather;
        const img = document.querySelector('.dtp-obj[data-id="' + obj.id + '"] img');
        if (img) {
          const m = KAND.getFeatherCss(obj.data.feather);
          img.style.webkitMaskImage = m || 'none';
          img.style.maskImage = m || 'none';
        }
      });
      spFeather.addEventListener('change', () => {
        _app.pushHistory();
        _app.scheduleAutoSave();
      });
    }

    const spRadius = bodyEl.querySelector('#spRadius');
    if (spRadius) {
      spRadius.addEventListener('input', () => {
        const val = Number(spRadius.value) || 0;
        obj.data.radius = val;
        if (val > 0 && obj.data.shape === 'rect') obj.data.shape = 'rounded';
        bodyEl.querySelector('#spRVal').textContent = val;
        KAND.refreshObjectContent(obj.id);
      });
      spRadius.addEventListener('change', () => {
        _app.pushHistory();
        _app.scheduleAutoSave();
      });
    }

    const spStrokeW = bodyEl.querySelector('#spStrokeW');
    if (spStrokeW) {
      spStrokeW.addEventListener('input', () => {
        const val = Number(spStrokeW.value) || 0;
        obj.data.strokeWidth = val;
        bodyEl.querySelector('#spSwVal').textContent = val;
        KAND.refreshObjectContent(obj.id);
      });
      spStrokeW.addEventListener('change', () => {
        _app.pushHistory();
        _app.scheduleAutoSave();
      });
    }

    bodyEl.querySelectorAll('[data-stab]').forEach((b) => {
      b.onclick = () => {
        shapeTab = b.dataset.stab === 'stroke' ? 'stroke' : 'fill';
        KAND.refreshSubPalette();
      };
    });

    const applyShapeColor = (hex, saveHistory) => {
      const targetTab = obj.data.shape === 'line' ? 'stroke' : shapeTab;
      if (targetTab === 'stroke') obj.data.stroke = hex;
      else obj.data.fill = hex;
      bodyEl.querySelectorAll('[data-scolor]').forEach((sw) => {
        sw.classList.toggle('is-active', sw.dataset.scolor.toLowerCase() === hex.toLowerCase());
      });
      const pk = bodyEl.querySelector('#spColorPicker');
      if (pk && /^#[0-9a-fA-F]{6}$/.test(hex)) pk.value = hex;
      KAND.refreshObjectContent(obj.id);
      if (saveHistory) {
        _app.pushHistory();
        _app.scheduleAutoSave();
      }
    };

    bodyEl.querySelectorAll('[data-scolor]').forEach((b) => {
      b.onclick = () => applyShapeColor(b.dataset.scolor, true);
    });

    const spColorPicker = bodyEl.querySelector('#spColorPicker');
    if (spColorPicker) {
      spColorPicker.addEventListener('input', () => applyShapeColor(spColorPicker.value, false));
      spColorPicker.addEventListener('change', () => {
        _app.pushHistory();
        _app.scheduleAutoSave();
      });
    }

    const spOpacity = bodyEl.querySelector('#spOpacity');
    if (spOpacity) {
      spOpacity.addEventListener('input', () => {
        const val = Number(spOpacity.value);
        const targetTab = obj.data.shape === 'line' ? 'stroke' : shapeTab;
        if (targetTab === 'stroke') obj.data.strokeOpacity = val;
        else obj.data.fillOpacity = val;
        bodyEl.querySelector('#spOpVal').textContent = val;
        KAND.refreshObjectContent(obj.id);
      });
      spOpacity.addEventListener('change', () => {
        _app.pushHistory();
        _app.scheduleAutoSave();
      });
    }

    bodyEl.querySelector('#spFront').onclick = () => KAND.reorderSelectedDtpObject('front');
    bodyEl.querySelector('#spBack').onclick = () => KAND.reorderSelectedDtpObject('back');
    bodyEl.querySelector('#spDup').onclick = () => KAND.duplicateSelectedDtpObject();
    bodyEl.querySelector('#spDel').onclick = () => KAND.deleteSelectedDtpObject();
  };
})(window);
