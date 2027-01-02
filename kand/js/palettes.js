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

    const selObjs = KAND.getSelectedDtpObjects ? KAND.getSelectedDtpObjects() : [];
    const tool = KAND.getActiveDtpTool();

    if (selObjs.length >= 2) {
      renderMultiInspector(selObjs, titleEl, bodyEl);
    } else if (selObjs.length === 1) {
      renderSelectedInspector(selObjs[0], titleEl, bodyEl);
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
      const gridOn = KAND.isGridVisible && KAND.isGridVisible();
      const marginOn = KAND.isMarginGuideVisible && KAND.isMarginGuideVisible();
      const marginMm = KAND.getMarginMm ? KAND.getMarginMm() : (KAND.MARGIN_MM || 15);
      const multiOn = KAND.isMultiSelectMode && KAND.isMultiSelectMode();
      const cardOn = !!(_app.doc.cardLayout && _app.doc.cardLayout.enabled);
      const cardFocus = KAND.getCardFocus ? KAND.getCardFocus() : null;
      const curCardBg = (cardFocus && KAND.getEffectiveCardBg)
        ? KAND.getEffectiveCardBg(_app.doc, cardFocus.r, cardFocus.c)
        : null;
      const hasCustomBg = (cardFocus && KAND.hasCustomCardBg)
        ? KAND.hasCustomCardBg(_app.doc, cardFocus.r, cardFocus.c)
        : false;
      const cardHtml = cardFocus
        ? '<div style="border-top:1px solid #cbd5e1;padding-top:6px;margin-top:2px;">' +
          '<span class="sub-label">カード #' + cardFocus.index + ' 編集中</span>' +
          '<div class="sub-row">' +
          '<button type="button" class="sub-btn sub-btn-primary" id="spCardBack">' + KAND.t('cardBackToList') + '</button>' +
          '</div>' +
          '<div style="border-top:1px solid #e2e8f0;padding-top:6px;margin-top:6px;">' +
          '<span class="sub-label">このカードの背景模様' + (hasCustomBg ? '（個別）' : '（全体）') + '</span>' +
          (KAND.buildCardBgControlsHtml ? KAND.buildCardBgControlsHtml('spCbg', curCardBg, { compact: true }) : '') +
          (hasCustomBg ? '<button type="button" class="sub-btn" id="spCbgReset" style="margin-top:6px;">全体設定に戻す</button>' : '') +
          '</div></div>'
        : (cardOn
          ? '<div style="border-top:1px solid #cbd5e1;padding-top:6px;margin-top:2px;">' +
            '<span class="sub-label">' + KAND.t('cardMakerBtn') + ' (' + _app.doc.cardLayout.cols + '×' + _app.doc.cardLayout.rows + ')</span>' +
            '<div class="sub-row">' +
            '<button type="button" class="sub-btn sub-btn-primary" id="spCardFocus1">' + KAND.t('cardEditSingle') + ' ①</button>' +
            '</div>' +
            '<div class="sub-row" style="margin-top:4px;">' +
            '<button type="button" class="sub-btn" id="spCardRight">' + KAND.t('cardCopyRight') + '</button>' +
            '<button type="button" class="sub-btn" id="spCardDown">' + KAND.t('cardCopyDown') + '</button>' +
            '</div>' +
            '<div class="sub-row" style="margin-top:4px;">' +
            '<button type="button" class="sub-btn sub-btn-primary" id="spCardAll">' + KAND.t('cardCopyAll') + '</button>' +
            '</div>' +
            '<div class="sub-row" style="margin-top:4px;">' +
            '<button type="button" class="sub-btn" id="spCardCfg">' + KAND.t('cardSettings') + '</button>' +
            '<button type="button" class="sub-btn sub-btn-danger" id="spCardOff">' + KAND.t('cardClose') + '</button>' +
            '</div></div>'
          : '<div class="sub-row"><button type="button" class="sub-btn" id="spCardOpen">' + KAND.t('cardMakerBtn') + '</button></div>');

      bodyEl.innerHTML =
        '<p class="sub-hint">' + KAND.t('hintDefault') + '</p>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn' + (multiOn ? ' sub-btn-primary' : '') + '" id="spToggleMulti">' + KAND.t('multiSelect') + ':' + (multiOn ? 'ON' : 'OFF') + '</button>' +
        '</div>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" id="spAddH">' + KAND.t('addH') + '</button>' +
        '<button type="button" class="sub-btn" id="spAddV">' + KAND.t('addV') + '</button>' +
        '</div>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" id="spAddWa">' + KAND.t('addWa') + '</button>' +
        '<button type="button" class="sub-btn" id="spAddImg">' + KAND.t('addImg') + '</button>' +
        '</div>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn' + (gridOn ? ' sub-btn-primary' : '') + '" id="spToggleGrid">' + KAND.t('grid') + ':' + (gridOn ? 'ON' : 'OFF') + '</button>' +
        '<button type="button" class="sub-btn' + (marginOn ? ' sub-btn-primary' : '') + '" id="spToggleMargin">' + KAND.t('marginGuide') + ':' + (marginOn ? 'ON' : 'OFF') + '</button>' +
        '</div>' +
        (marginOn
          ? '<div><span class="sub-label">' + KAND.t('marginWidthLabel') + ': <span id="spMmVal">' + marginMm + '</span>mm</span>' +
            '<input type="range" id="spMarginMm" class="sub-range" min="0" max="35" step="1" value="' + marginMm + '"></div>'
          : '') +
        cardHtml;
      bodyEl.querySelector('#spToggleMulti').onclick = () => KAND.setMultiSelectMode(!multiOn);
      bodyEl.querySelector('#spAddH').onclick = () => KAND.addDtpText('horizontal-tb');
      bodyEl.querySelector('#spAddV').onclick = () => KAND.addDtpText('vertical-rl');
      bodyEl.querySelector('#spAddWa').onclick = () => KAND.addDtpWordArt();
      bodyEl.querySelector('#spAddImg').onclick = () => KAND.triggerDtpImagePick();
      bodyEl.querySelector('#spToggleGrid').onclick = () => KAND.setGridVisible(!gridOn);
      bodyEl.querySelector('#spToggleMargin').onclick = () => KAND.setMarginGuideVisible(!marginOn);
      const spMm = bodyEl.querySelector('#spMarginMm');
      if (spMm) {
        spMm.addEventListener('input', () => {
          const val = Number(spMm.value);
          bodyEl.querySelector('#spMmVal').textContent = val;
          if (KAND.setMarginMm) KAND.setMarginMm(val, true);
        });
        spMm.addEventListener('change', () => {
          if (KAND.setMarginMm) KAND.setMarginMm(Number(spMm.value), false);
        });
      }
      const cBack = bodyEl.querySelector('#spCardBack');
      if (cBack) cBack.onclick = () => KAND.exitCardFocus();
      if (cardFocus && curCardBg && KAND.bindCardBgControls) {
        KAND.bindCardBgControls(bodyEl, 'spCbg', curCardBg, (nextBg, skipHistory) => {
          KAND.setCellCardBg(cardFocus.r, cardFocus.c, nextBg, skipHistory);
          if (!skipHistory) KAND.refreshSubPalette();
        });
        const cbgReset = bodyEl.querySelector('#spCbgReset');
        if (cbgReset) cbgReset.onclick = () => {
          KAND.resetCellCardBg(cardFocus.r, cardFocus.c);
          KAND.refreshSubPalette();
        };
      }
      const cFocus1 = bodyEl.querySelector('#spCardFocus1');
      if (cFocus1) cFocus1.onclick = () => KAND.enterCardFocus(0, 0);
      const cOpen = bodyEl.querySelector('#spCardOpen');
      if (cOpen) cOpen.onclick = () => KAND.openCardMakerModal && KAND.openCardMakerModal();
      const cRight = bodyEl.querySelector('#spCardRight');
      if (cRight) cRight.onclick = () => KAND.copyCardMaster('right');
      const cDown = bodyEl.querySelector('#spCardDown');
      if (cDown) cDown.onclick = () => KAND.copyCardMaster('down');
      const cAll = bodyEl.querySelector('#spCardAll');
      if (cAll) cAll.onclick = () => KAND.copyCardMaster('all');
      const cCfg = bodyEl.querySelector('#spCardCfg');
      if (cCfg) cCfg.onclick = () => KAND.openCardMakerModal();
      const cOff = bodyEl.querySelector('#spCardOff');
      if (cOff) cOff.onclick = () => KAND.closeCardLayout();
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

      const frameBtnHtml = isLine
        ? ''
        : (obj.data.fillImage
          ? '<div class="sub-row">' +
            '<button type="button" class="sub-btn sub-btn-primary" id="spFrameEdit">' + KAND.t('frameImgEdit') + '</button>' +
            '<button type="button" class="sub-btn sub-btn-danger" id="spFrameDel">' + KAND.t('frameImgRemove') + '</button>' +
            '</div>'
          : '<button type="button" class="sub-btn sub-btn-primary" id="spFrameAdd">' + KAND.t('frameImgAdd') + '</button>');

      specificHtml = frameBtnHtml + radiusHtml + swHtml + tabHtml + colorSection;
    }

    const multiOn = KAND.isMultiSelectMode && KAND.isMultiSelectMode();
    bodyEl.innerHTML =
      specificHtml +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn' + (multiOn ? ' sub-btn-primary' : '') + '" id="spToggleMultiSel">' + KAND.t('multiSelect') + ':' + (multiOn ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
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

    const spFrameAdd = bodyEl.querySelector('#spFrameAdd');
    if (spFrameAdd) spFrameAdd.onclick = () => KAND.triggerShapeImagePick(obj.id);
    const spFrameEdit = bodyEl.querySelector('#spFrameEdit');
    if (spFrameEdit) spFrameEdit.onclick = () => KAND.openShapeImageEditor(obj.id);
    const spFrameDel = bodyEl.querySelector('#spFrameDel');
    if (spFrameDel) spFrameDel.onclick = () => KAND.removeShapeImage(obj.id);

    const spMultiSel = bodyEl.querySelector('#spToggleMultiSel');
    if (spMultiSel) spMultiSel.onclick = () => KAND.setMultiSelectMode(!multiOn);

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
  }

  function renderMultiInspector(objs, titleEl, bodyEl) {
    titleEl.textContent = objs.length + KAND.t('multiCount');
    const hasGroup = objs.some((o) => !!o.groupId);
    const multiOn = KAND.isMultiSelectMode && KAND.isMultiSelectMode();

    bodyEl.innerHTML =
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn' + (multiOn ? ' sub-btn-primary' : '') + '" id="spMultiMode">' + KAND.t('multiSelect') + ':' + (multiOn ? 'ON' : 'OFF') + '</button>' +
      '</div>' +
      '<div><span class="sub-label">' + KAND.t('alignLabel') + '</span>' +
      '<div class="sub-grid-3">' +
      '<button type="button" class="sub-btn" data-align="left">' + KAND.t('alignLeft') + '</button>' +
      '<button type="button" class="sub-btn" data-align="centerX">' + KAND.t('alignCenterX') + '</button>' +
      '<button type="button" class="sub-btn" data-align="right">' + KAND.t('alignRight') + '</button>' +
      '<button type="button" class="sub-btn" data-align="top">' + KAND.t('alignTop') + '</button>' +
      '<button type="button" class="sub-btn" data-align="centerY">' + KAND.t('alignCenterY') + '</button>' +
      '<button type="button" class="sub-btn" data-align="bottom">' + KAND.t('alignBottom') + '</button>' +
      '</div></div>' +
      '<div><span class="sub-label">' + KAND.t('distLabel') + '</span>' +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn" data-dist="horizontal">' + KAND.t('distH') + '</button>' +
      '<button type="button" class="sub-btn" data-dist="vertical">' + KAND.t('distV') + '</button>' +
      '</div></div>' +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn sub-btn-primary" id="spGroup">' + KAND.t('group') + '</button>' +
      (hasGroup ? '<button type="button" class="sub-btn" id="spUngroup">' + KAND.t('ungroup') + '</button>' : '') +
      '</div>' +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn" id="spFront">' + KAND.t('front') + '</button>' +
      '<button type="button" class="sub-btn" id="spBack">' + KAND.t('back') + '</button>' +
      '</div>' +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn" id="spDup">' + KAND.t('duplicate') + '</button>' +
      '<button type="button" class="sub-btn sub-btn-danger" id="spDel">' + KAND.t('delete') + '</button>' +
      '</div>';

    bodyEl.querySelector('#spMultiMode').onclick = () => KAND.setMultiSelectMode(!multiOn);
    bodyEl.querySelectorAll('[data-align]').forEach((b) => {
      b.onclick = () => KAND.alignSelected(b.dataset.align);
    });
    bodyEl.querySelectorAll('[data-dist]').forEach((b) => {
      b.onclick = () => KAND.distributeSelected(b.dataset.dist);
    });
    bodyEl.querySelector('#spGroup').onclick = () => KAND.groupSelected();
    const ug = bodyEl.querySelector('#spUngroup');
    if (ug) ug.onclick = () => KAND.ungroupSelected();
    bodyEl.querySelector('#spFront').onclick = () => KAND.reorderSelectedDtpObject('front');
    bodyEl.querySelector('#spBack').onclick = () => KAND.reorderSelectedDtpObject('back');
    bodyEl.querySelector('#spDup').onclick = () => KAND.duplicateSelectedDtpObject();
    bodyEl.querySelector('#spDel').onclick = () => KAND.deleteSelectedDtpObject();
  };
})(window);
