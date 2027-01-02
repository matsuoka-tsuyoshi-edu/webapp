/* ============================================================
 * KAND word-mode.js — 「やさしいWebワープロ」モード (v0.4.0)
 * ・写真の4隅ハンドルリサイズ＋前面/背面ドラッグ移動＋4配置（前面・一行・埋め込み・背面）
 * ・○×○ 表挿入モーダル（見出し行ON/OFF・ミニプレビュー付き）
 * ・罫線／枠描画モード（ドラッグ or クリック始点+矢印キー+Enter／斜めOFFで直線or四角枠）
 * ・「DTPへ送る」確認ダイアログ（文字のみ送信を事前案内）
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  let _app = null;
  let editorEl = null;
  let layerEl = null;
  let drawSvg = null;
  let handleBox = null;
  let selectedImg = null;
  let inputTimer = null;
  let drawMode = false;
  let drawDraft = null; // { x1, y1, x2, y2, dragging, keyMode }
  let imgDrag = null;
  let activeCell = null;
  let tableBarEl = null;

  KAND.initWordMode = function (app) {
    _app = app;
    editorEl = document.getElementById('wordEditor');
    layerEl = document.getElementById('wordLayer');
    drawSvg = document.getElementById('wordDrawLayer');
    handleBox = document.getElementById('wordImgHandles');
    tableBarEl = document.getElementById('wordTableBar');
    if (!editorEl || !layerEl) return;

    // 表編集フローティングバーの操作
    if (tableBarEl) {
      tableBarEl.querySelectorAll('button[data-tact]').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => e.preventDefault());
        btn.addEventListener('click', () => {
          KAND.wordTableAction(btn.dataset.tact);
        });
      });
    }

    // 入力変更 → 自動保存・文字数・履歴
    editorEl.addEventListener('input', () => {
      app.doc.wordHtml = editorEl.innerHTML;
      app.updateCounts();
      app.scheduleAutoSave();
      clearTimeout(inputTimer);
      inputTimer = setTimeout(() => app.pushHistory(), 600);
      if (selectedImg) positionImgHandles();
    });

    // 写真クリック選択 / 表セル選択
    editorEl.addEventListener('click', (e) => {
      if (drawMode) return;
      const target = e.target;
      if (target && target.tagName === 'IMG') {
        e.stopPropagation();
        setActiveCell(null);
        selectWordImage(target);
        return;
      }
      selectWordImage(null);
      const cell = target && target.closest ? target.closest('td, th') : null;
      setActiveCell(cell && editorEl.contains(cell) ? cell : null);
    });

    // 前面・背面写真のドラッグ移動
    editorEl.addEventListener('pointerdown', (e) => {
      if (drawMode) return;
      const t = e.target;
      if (t && t.tagName === 'IMG' && (t.dataset.wm === 'front' || t.dataset.wm === 'back')) {
        selectWordImage(t);
        const scale = app.getZoom() || 1;
        const left = parseFloat(t.style.left) || 0;
        const top = parseFloat(t.style.top) || 0;
        imgDrag = {
          mode: 'move',
          img: t,
          sx: e.clientX,
          sy: e.clientY,
          origL: left,
          origT: top,
          scale: scale
        };
        e.preventDefault();
      }
    });

    window.addEventListener('pointermove', onWordPointerMove);
    window.addEventListener('pointerup', onWordPointerUp);
    window.addEventListener('pointercancel', onWordPointerUp);

    // 書式コマンドボタン
    document.querySelectorAll('#wordToolbar .fmt-btn[data-cmd]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        editorEl.focus();
        document.execCommand(btn.dataset.cmd, false, null);
        syncFromDom(app);
      });
    });

    // 段落スタイル
    const wfBlock = document.getElementById('wfBlock');
    wfBlock.addEventListener('change', () => {
      editorEl.focus();
      document.execCommand('formatBlock', false, wfBlock.value);
      syncFromDom(app);
    });

    // 文字サイズ
    const wfSize = document.getElementById('wfSize');
    wfSize.addEventListener('change', () => {
      applyInlineFontSize(wfSize.value + 'px');
      syncFromDom(app);
    });

    // 文字色スウォッチ
    document.querySelectorAll('#wordToolbar .swatch[data-color]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        editorEl.focus();
        document.execCommand('foreColor', false, btn.dataset.color);
        syncFromDom(app);
      });
    });

    // 文字色 自由ピッカー
    const wfPicker = document.getElementById('wfColorPicker');
    if (wfPicker) {
      wfPicker.addEventListener('input', () => {
        editorEl.focus();
        document.execCommand('foreColor', false, wfPicker.value);
        app.doc.wordHtml = editorEl.innerHTML;
        app.scheduleAutoSave();
      });
      wfPicker.addEventListener('change', () => syncFromDom(app));
    }

    // 画像挿入（デフォルト: 一行＝インライン）
    const inputImg = document.getElementById('inputImageWord');
    document.getElementById('btnWordInsertImg').addEventListener('click', () => {
      inputImg.value = '';
      inputImg.click();
    });
    inputImg.addEventListener('change', async () => {
      const file = inputImg.files && inputImg.files[0];
      if (!file) return;
      try {
        const res = await KAND.readImageAsDataUrl(file, 1000);
        editorEl.focus();
        const imgHtml = '<img src="' + res.dataUrl + '" class="wm-inline" data-wm="inline" style="width:260px;" alt="写真">';
        document.execCommand('insertHTML', false, imgHtml);
        syncFromDom(app);
        const imgs = editorEl.querySelectorAll('img');
        if (imgs.length) selectWordImage(imgs[imgs.length - 1]);
        app.toast(KAND.t('toastImgAdded'));
      } catch (err) {
        app.toast(KAND.t('toastImgFail'));
      }
    });

    // ○×○ 表挿入モーダル
    document.getElementById('btnWordInsertTable').addEventListener('click', () => {
      openTableInsertModal(app);
    });

    // 文書全体の書式モーダル
    const btnDocStyle = document.getElementById('btnWordDocStyle');
    if (btnDocStyle) {
      btnDocStyle.addEventListener('click', () => openWordDocStyleModal(app));
    }

    // 罫線描画モード
    initWordDrawMode(app);

    // 「DTPへ送る」確認モーダル
    document.getElementById('btnWordToDtp').addEventListener('click', () => {
      const text = (editorEl.innerText || '').trim();
      if (!text) {
        app.toast(KAND.t('toastNeedText'));
        return;
      }
      app.openModal({
        title: KAND.t('dtpConfirmTitle'),
        bodyHtml: '<p style="margin:4px 0;">' + KAND.t('dtpConfirmBody') + '</p>',
        footerHtml:
          '<button type="button" class="btn" id="dtpCfmCancel">' + KAND.t('cancel') + '</button>' +
          '<button type="button" class="btn btn-primary" id="dtpCfmOk">' + KAND.t('dtpConfirmOk') + '</button>',
        onMount: (_, footer, close) => {
          footer.querySelector('#dtpCfmCancel').onclick = close;
          footer.querySelector('#dtpCfmOk').onclick = () => {
            close();
            const p = KAND.PAPER[app.doc.meta.orientation || 'portrait'];
            const obj = {
              id: KAND.uid('txt'),
              type: 'text',
              x: 48,
              y: 60,
              width: Math.min(p.w - 96, 520),
              height: Math.min(p.h - 140, 420),
              rotation: 0,
              zIndex: KAND.nextZIndex(app.doc),
              data: {
                text: text,
                writingMode: 'horizontal-tb',
                fontSize: 18,
                lineHeight: 1.7,
                letterSpacing: 0,
                color: '#1e293b',
                bg: 'transparent',
                border: false,
                fontFamily: 'mincho',
                align: 'left',
                autoTcy: true
              }
            };
            app.doc.objects.push(obj);
            app.pushHistory();
            app.setMode('dtp');
            KAND.selectDtpObject(obj.id);
            app.toast(KAND.t('toastSentDtp'));
          };
        }
      });
    });

    // ペーストボード・レイヤースクロール時にハンドル位置を再計算
    layerEl.addEventListener('scroll', () => {
      if (selectedImg) positionImgHandles();
    }, { passive: true });
    window.addEventListener('resize', () => {
      if (selectedImg) positionImgHandles();
    });
  };

  // ============================================================
  // 写真選択・4隅ハンドルリサイズ・4種配置（前面/一行/埋め込み/背面）
  // ============================================================
  function selectWordImage(imgEl) {
    if (selectedImg && selectedImg !== imgEl) {
      selectedImg.classList.remove('is-img-selected');
    }
    selectedImg = imgEl || null;
    if (!selectedImg || !handleBox) {
      if (handleBox) handleBox.hidden = true;
      return;
    }
    selectedImg.classList.add('is-img-selected');
    renderImgHandles();
    positionImgHandles();
  }

  function renderImgHandles() {
    if (!handleBox || !selectedImg) return;
    const mode = selectedImg.dataset.wm || 'inline';
    handleBox.innerHTML =
      '<div class="word-img-bar">' +
      '<button type="button" data-wm="front" class="' + (mode === 'front' ? 'is-active' : '') + '">' + KAND.t('imgPosFront') + '</button>' +
      '<button type="button" data-wm="inline" class="' + (mode === 'inline' ? 'is-active' : '') + '">' + KAND.t('imgPosInline') + '</button>' +
      '<button type="button" data-wm="embed" class="' + (mode === 'embed' ? 'is-active' : '') + '">' + KAND.t('imgPosEmbed') + '</button>' +
      '<button type="button" data-wm="back" class="' + (mode === 'back' ? 'is-active' : '') + '">' + KAND.t('imgPosBack') + '</button>' +
      '<button type="button" data-wm="del" class="is-del">' + KAND.t('delete') + '</button>' +
      '</div>' +
      '<div class="word-img-handle nw" data-dir="nw"></div>' +
      '<div class="word-img-handle ne" data-dir="ne"></div>' +
      '<div class="word-img-handle sw" data-dir="sw"></div>' +
      '<div class="word-img-handle se" data-dir="se"></div>';

    handleBox.querySelectorAll('.word-img-bar button').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.wm;
        if (act === 'del') {
          selectedImg.remove();
          selectWordImage(null);
          syncFromDom(_app);
          return;
        }
        applyImgPlacement(selectedImg, act);
        renderImgHandles();
        positionImgHandles();
        syncFromDom(_app);
      });
    });

    handleBox.querySelectorAll('.word-img-handle').forEach((h) => {
      h.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const scale = _app.getZoom() || 1;
        const rect = selectedImg.getBoundingClientRect();
        imgDrag = {
          mode: 'resize',
          dir: h.dataset.dir,
          img: selectedImg,
          sx: e.clientX,
          sy: e.clientY,
          origW: rect.width / scale,
          origH: rect.height / scale,
          origL: parseFloat(selectedImg.style.left) || 0,
          origT: parseFloat(selectedImg.style.top) || 0,
          scale: scale
        };
      });
    });
  }

  function applyImgPlacement(img, mode) {
    img.classList.remove('wm-inline', 'wm-float', 'wm-front', 'wm-back');
    img.dataset.wm = mode;
    if (mode === 'front' || mode === 'back') {
      img.classList.add(mode === 'front' ? 'wm-front' : 'wm-back');
      if (!img.style.left) img.style.left = '80px';
      if (!img.style.top) img.style.top = '120px';
      img.style.float = '';
    } else if (mode === 'embed') {
      img.classList.add('wm-float');
      img.style.left = '';
      img.style.top = '';
    } else {
      img.classList.add('wm-inline');
      img.style.left = '';
      img.style.top = '';
      img.style.float = '';
    }
  }

  function positionImgHandles() {
    if (!handleBox || !selectedImg || !layerEl) return;
    if (!editorEl.contains(selectedImg)) {
      handleBox.hidden = true;
      selectedImg = null;
      return;
    }
    const scale = _app.getZoom() || 1;
    const lr = layerEl.getBoundingClientRect();
    const ir = selectedImg.getBoundingClientRect();
    handleBox.hidden = false;
    handleBox.style.left = ((ir.left - lr.left) / scale + layerEl.scrollLeft) + 'px';
    handleBox.style.top = ((ir.top - lr.top) / scale + layerEl.scrollTop) + 'px';
    handleBox.style.width = (ir.width / scale) + 'px';
    handleBox.style.height = (ir.height / scale) + 'px';
  }

  function onWordPointerMove(e) {
    if (imgDrag) {
      const dx = (e.clientX - imgDrag.sx) / imgDrag.scale;
      const dy = (e.clientY - imgDrag.sy) / imgDrag.scale;
      const im = imgDrag.img;
      if (imgDrag.mode === 'move') {
        im.style.left = Math.round(imgDrag.origL + dx) + 'px';
        im.style.top = Math.round(imgDrag.origT + dy) + 'px';
      } else if (imgDrag.mode === 'resize') {
        let nw = imgDrag.origW + (imgDrag.dir.includes('e') ? dx : -dx);
        nw = Math.max(48, Math.min(680, nw));
        im.style.width = Math.round(nw) + 'px';
        im.style.height = 'auto';
        if ((im.dataset.wm === 'front' || im.dataset.wm === 'back') && imgDrag.dir.includes('w')) {
          im.style.left = Math.round(imgDrag.origL + (imgDrag.origW - nw)) + 'px';
        }
      }
      positionImgHandles();
      return;
    }
    if (drawMode && drawDraft && drawDraft.dragging) {
      const p = clientToLayer(e.clientX, e.clientY);
      drawDraft.x2 = p.x;
      drawDraft.y2 = p.y;
      renderWordDrawings();
    }
  }

  function onWordPointerUp() {
    if (imgDrag) {
      imgDrag = null;
      syncFromDom(_app);
      return;
    }
    if (drawMode && drawDraft && drawDraft.dragging) {
      drawDraft.dragging = false;
      const moved = Math.hypot(drawDraft.x2 - drawDraft.x1, drawDraft.y2 - drawDraft.y1);
      if (moved >= 8) {
        commitDrawDraft();
      } else {
        // 短いクリック/タップ → 始点確定して矢印キー待機モードに！
        drawDraft.keyMode = true;
        renderWordDrawings();
      }
    }
  }

  // ============================================================
  // ○×○ 表挿入モーダル
  // ============================================================
  function openTableInsertModal(app) {
    let rows = 3;
    let cols = 2;
    let useHead = true;

    app.openModal({
      title: KAND.t('tblModalTitle'),
      bodyHtml:
        '<div class="field-grid-2">' +
        '<div class="field"><label for="tblR">' + KAND.t('tblRows') + '</label>' +
        '<input type="number" id="tblR" min="1" max="10" value="' + rows + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '<div class="field"><label for="tblC">' + KAND.t('tblCols') + '</label>' +
        '<input type="number" id="tblC" min="1" max="8" value="' + cols + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '</div>' +
        '<label style="display:flex;align-items:center;gap:6px;font-weight:700;"><input type="checkbox" id="tblH" checked> ' + KAND.t('tblHeader') + '</label>' +
        '<div id="tblPrev" class="tbl-preview-grid"></div>',
      footerHtml:
        '<button type="button" class="btn" id="tblCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="tblOk">' + KAND.t('tblInsert') + '</button>',
      onMount: (body, footer, close) => {
        const rEl = body.querySelector('#tblR');
        const cEl = body.querySelector('#tblC');
        const hEl = body.querySelector('#tblH');
        const prev = body.querySelector('#tblPrev');

        const refresh = () => {
          rows = Math.max(1, Math.min(10, parseInt(rEl.value, 10) || 1));
          cols = Math.max(1, Math.min(8, parseInt(cEl.value, 10) || 1));
          useHead = hEl.checked;
          prev.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
          let pHtml = '';
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              pHtml += '<div class="tbl-preview-cell' + (useHead && r === 0 ? ' is-head' : '') + '"></div>';
            }
          }
          prev.innerHTML = pHtml;
        };
        rEl.addEventListener('input', refresh);
        cEl.addEventListener('input', refresh);
        hEl.addEventListener('change', refresh);
        refresh();

        footer.querySelector('#tblCancel').onclick = close;
        footer.querySelector('#tblOk').onclick = () => {
          let html = '<table>';
          for (let r = 0; r < rows; r++) {
            html += '<tr>';
            const tag = (useHead && r === 0) ? 'th' : 'td';
            for (let c = 0; c < cols; c++) {
              html += '<' + tag + '>' + (useHead && r === 0 ? '見出し' + (c + 1) : '<br>') + '</' + tag + '>';
            }
            html += '</tr>';
          }
          html += '</table><p><br></p>';
          editorEl.focus();
          document.execCommand('insertHTML', false, html);
          syncFromDom(app);
          close();
          app.toast(KAND.t('toastTableAdded'));
        };
      }
    });
  }

  // ============================================================
  // 罫線／枠描画モード（斜めOFFで水平/垂直線 or 四角枠、斜めONで斜め線）
  // ============================================================
  function ensureWordDrawings(doc) {
    if (!Array.isArray(doc.wordDrawings)) doc.wordDrawings = [];
    return doc.wordDrawings;
  }

  function clientToLayer(cx, cy) {
    const rect = drawSvg.getBoundingClientRect();
    const vb = drawSvg.viewBox.baseVal;
    return {
      x: Math.round(((cx - rect.left) / Math.max(1, rect.width)) * vb.width),
      y: Math.round(((cy - rect.top) / Math.max(1, rect.height)) * vb.height)
    };
  }

  function classifyDraft(dr, diagOn) {
    const dx = Math.abs(dr.x2 - dr.x1);
    const dy = Math.abs(dr.y2 - dr.y1);
    if (diagOn) return { type: 'line', x1: dr.x1, y1: dr.y1, x2: dr.x2, y2: dr.y2 };
    if (dx >= 12 && dy >= 12) {
      return {
        type: 'rect',
        x: Math.min(dr.x1, dr.x2),
        y: Math.min(dr.y1, dr.y2),
        w: dx,
        h: dy
      };
    }
    if (dx >= dy) return { type: 'line', x1: dr.x1, y1: dr.y1, x2: dr.x2, y2: dr.y1 };
    return { type: 'line', x1: dr.x1, y1: dr.y1, x2: dr.x1, y2: dr.y2 };
  }

  function commitDrawDraft() {
    if (!drawDraft) return;
    const diag = document.getElementById('wdDiagonal').checked;
    const width = Number(document.getElementById('wdWidth').value) || 2;
    const color = document.getElementById('wdColor').value || '#1e293b';
    const shape = classifyDraft(drawDraft, diag);
    shape.stroke = color;
    shape.strokeWidth = width;
    ensureWordDrawings(_app.doc).push(shape);
    drawDraft = null;
    renderWordDrawings();
    _app.pushHistory();
    _app.scheduleAutoSave();
  }

  function renderWordDrawings() {
    if (!drawSvg || !_app) return;
    const isLand = _app.doc.meta.orientation === 'landscape';
    drawSvg.setAttribute('viewBox', isLand ? '0 0 1123 794' : '0 0 794 1123');
    const items = ensureWordDrawings(_app.doc);
    let html = '';

    const shapeToSvg = (s, dashed) => {
      const dash = dashed ? ' stroke-dasharray="5,4"' : '';
      if (s.type === 'rect') {
        return '<rect x="' + s.x + '" y="' + s.y + '" width="' + s.w + '" height="' + s.h +
          '" fill="none" stroke="' + s.stroke + '" stroke-width="' + s.strokeWidth + '"' + dash + '/>';
      }
      return '<line x1="' + s.x1 + '" y1="' + s.y1 + '" x2="' + s.x2 + '" y2="' + s.y2 +
        '" stroke="' + s.stroke + '" stroke-width="' + s.strokeWidth + '" stroke-linecap="round"' + dash + '/>';
    };

    for (const it of items) html += shapeToSvg(it, false);
    if (drawDraft) {
      const diag = document.getElementById('wdDiagonal').checked;
      const prev = classifyDraft(drawDraft, diag);
      prev.stroke = document.getElementById('wdColor').value || '#0284c7';
      prev.strokeWidth = Number(document.getElementById('wdWidth').value) || 2;
      html += shapeToSvg(prev, true);
      html += '<circle cx="' + drawDraft.x1 + '" cy="' + drawDraft.y1 + '" r="4" fill="#0284c7"/>';
    }
    drawSvg.innerHTML = html;
  }

  function setDrawMode(on) {
    drawMode = !!on;
    document.body.classList.toggle('word-draw-mode', drawMode);
    document.getElementById('wordDrawBar').hidden = !drawMode;
    document.getElementById('btnWordDrawLine').classList.toggle('fmt-accent', drawMode);
    if (drawMode) {
      selectWordImage(null);
      drawDraft = null;
      renderWordDrawings();
    } else {
      drawDraft = null;
      renderWordDrawings();
    }
  }

  function initWordDrawMode(app) {
    document.getElementById('btnWordDrawLine').addEventListener('click', () => {
      setDrawMode(!drawMode);
    });
    document.getElementById('wdDone').addEventListener('click', () => setDrawMode(false));
    document.getElementById('wdUndo').addEventListener('click', () => {
      const arr = ensureWordDrawings(app.doc);
      if (arr.length) {
        arr.pop();
        renderWordDrawings();
        app.pushHistory();
        app.scheduleAutoSave();
      }
    });

    if (drawSvg) {
      drawSvg.addEventListener('pointerdown', (e) => {
        if (!drawMode) return;
        e.preventDefault();
        const p = clientToLayer(e.clientX, e.clientY);
        drawDraft = { x1: p.x, y1: p.y, x2: p.x, y2: p.y, dragging: true, keyMode: false };
        renderWordDrawings();
      });
    }

    // 矢印キーで罫線を伸ばす＆Enter確定・Esc終了
    window.addEventListener('keydown', (e) => {
      if (!drawMode || app.doc.meta.mode !== 'word') return;
      const step = e.shiftKey ? 24 : 8;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (drawDraft) { drawDraft = null; renderWordDrawings(); }
        else setDrawMode(false);
        return;
      }
      if (e.key === 'Enter' && drawDraft) {
        e.preventDefault();
        commitDrawDraft();
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        if (!drawDraft) {
          drawDraft = { x1: 64, y1: 120, x2: 64, y2: 120, dragging: false, keyMode: true };
        }
        if (e.key === 'ArrowLeft') drawDraft.x2 -= step;
        if (e.key === 'ArrowRight') drawDraft.x2 += step;
        if (e.key === 'ArrowUp') drawDraft.y2 -= step;
        if (e.key === 'ArrowDown') drawDraft.y2 += step;
        renderWordDrawings();
      }
    });
  }

  function applyInlineFontSize(pxStr) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    if (sel.isCollapsed) {
      editorEl.style.fontSize = pxStr;
      return;
    }
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.style.fontSize = pxStr;
    try {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    } catch (e) {
      document.execCommand('fontSize', false, '4');
    }
  }

  function syncFromDom(app) {
    app.doc.wordHtml = editorEl.innerHTML;
    app.updateCounts();
    app.scheduleAutoSave();
    app.pushHistory();
  }

  // ============================================================
  // 表セル選択・行/列の挿入・削除・表削除（右クリック＋サブバー共通）
  // ============================================================
  function setActiveCell(cell) {
    if (activeCell && activeCell !== cell) {
      activeCell.classList.remove('is-cell-active');
    }
    activeCell = cell || null;
    if (activeCell) {
      activeCell.classList.add('is-cell-active');
      if (tableBarEl) tableBarEl.hidden = false;
    } else {
      if (tableBarEl) tableBarEl.hidden = true;
    }
  }

  KAND.setWordActiveCell = setActiveCell;
  KAND.getWordActiveCell = function () { return activeCell; };

  KAND.wordTableAction = function (action, cellOverride) {
    const cell = cellOverride || activeCell;
    if (!cell || !editorEl || !editorEl.contains(cell)) return;
    const row = cell.closest('tr');
    const table = cell.closest('table');
    if (!row || !table) return;

    const colIdx = cell.cellIndex;
    const rowIdx = row.rowIndex;

    if (action === 'addColRight') {
      Array.from(table.rows).forEach((tr) => {
        const ref = tr.cells[colIdx] || tr.cells[tr.cells.length - 1];
        const tag = ref && ref.tagName === 'TH' ? 'th' : 'td';
        const nc = document.createElement(tag);
        nc.innerHTML = '<br>';
        if (ref && ref.nextSibling) tr.insertBefore(nc, ref.nextSibling);
        else tr.appendChild(nc);
      });
    } else if (action === 'addRowBelow') {
      const colCount = row.cells.length;
      const nr = table.insertRow(rowIdx + 1);
      for (let i = 0; i < colCount; i++) {
        const td = nr.insertCell(i);
        td.innerHTML = '<br>';
      }
    } else if (action === 'delCol') {
      const maxCols = Math.max(...Array.from(table.rows).map((tr) => tr.cells.length));
      if (maxCols <= 1) {
        table.remove();
        setActiveCell(null);
      } else {
        Array.from(table.rows).forEach((tr) => {
          if (tr.cells[colIdx]) tr.deleteCell(colIdx);
        });
        const nextRow = table.rows[rowIdx] || table.rows[0];
        setActiveCell(nextRow ? (nextRow.cells[Math.min(colIdx, nextRow.cells.length - 1)] || null) : null);
      }
    } else if (action === 'delRow') {
      if (table.rows.length <= 1) {
        table.remove();
        setActiveCell(null);
      } else {
        table.deleteRow(rowIdx);
        const nr = table.rows[Math.min(rowIdx, table.rows.length - 1)];
        setActiveCell(nr ? (nr.cells[Math.min(colIdx, nr.cells.length - 1)] || null) : null);
      }
    } else if (action === 'delTable') {
      table.remove();
      setActiveCell(null);
    }

    syncFromDom(_app);
  };

  // ============================================================
  // 文書全体の書式モーダル & 選択範囲の書式モーダル
  // ============================================================
  function ensureWordStyle(doc) {
    if (!doc.wordStyle) doc.wordStyle = KAND.createDefaultWordStyle();
    return doc.wordStyle;
  }

  function applyWordStyleToDom(doc) {
    if (!editorEl) return;
    const ws = ensureWordStyle(doc);
    const fi = KAND.getFontInfo ? KAND.getFontInfo(ws.fontFamily) : null;
    editorEl.style.fontFamily = fi ? fi.css : '"Hiragino Mincho ProN","Yu Mincho",serif';
    editorEl.style.fontSize = (Number(ws.fontSize) || 16) + 'px';
    editorEl.style.lineHeight = String(Number(ws.lineHeight) || 1.8);
    editorEl.style.letterSpacing = (Number(ws.letterSpacing) || 0) + 'px';
  }

  function openWordDocStyleModal(app) {
    const ws = ensureWordStyle(app.doc);
    const fontOpts = (KAND.FONTS || []).slice(0, 4).map((f) =>
      '<option value="' + f.id + '" ' + (ws.fontFamily === f.id ? 'selected' : '') + '>' + KAND.fontName(f) + '</option>'
    ).join('');

    app.openModal({
      title: KAND.t('wordDocStyleTitle'),
      bodyHtml:
        '<div id="wdStylePrev" class="text-preview-box" style="height:82px;"><div id="wdStylePrevIn" class="text-preview-inner">ここに文書全体の文字の大きさ・行間・字間が見えます。\n次の行との間隔も確認できます。</div></div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="wsFont">' + KAND.t('fontLabel') + '</label><select id="wsFont">' + fontOpts + '</select></div>' +
        '<div class="field"><label for="wsSize">' + KAND.t('fontSizeLabel') + '</label><select id="wsSize">' +
        [14, 15, 16, 18, 20, 22, 24].map((s) => '<option value="' + s + '" ' + (Number(ws.fontSize) === s ? 'selected' : '') + '>' + s + 'px</option>').join('') +
        '</select></div>' +
        '</div>' +
        '<div class="field"><label for="wsLh">' + KAND.t('lineHeightLabel') + ': <span id="wsLhVal">' + Number(ws.lineHeight).toFixed(1) + '</span></label>' +
        '<input type="range" id="wsLh" class="sub-range" min="1.0" max="2.8" step="0.1" value="' + Number(ws.lineHeight).toFixed(1) + '"></div>' +
        '<div class="field" style="margin-bottom:0;"><label for="wsLs">' + KAND.t('letterSpacingLabel') + ': <span id="wsLsVal">' + Number(ws.letterSpacing) + '</span>px</label>' +
        '<input type="range" id="wsLs" class="sub-range" min="-2" max="12" step="0.5" value="' + Number(ws.letterSpacing) + '"></div>',
      footerHtml:
        '<button type="button" class="btn" id="wsCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="wsSave">' + KAND.t('apply') + '</button>',
      onMount: (body, footer, close) => {
        const prev = body.querySelector('#wdStylePrevIn');
        const refresh = () => {
          const fi = KAND.getFontInfo(body.querySelector('#wsFont').value);
          const sz = Number(body.querySelector('#wsSize').value) || 16;
          const lh = Number(body.querySelector('#wsLh').value) || 1.8;
          const ls = Number(body.querySelector('#wsLs').value) || 0;
          body.querySelector('#wsLhVal').textContent = lh.toFixed(1);
          body.querySelector('#wsLsVal').textContent = ls;
          prev.style.fontFamily = fi.css;
          prev.style.fontSize = sz + 'px';
          prev.style.lineHeight = String(lh);
          prev.style.letterSpacing = ls + 'px';
        };
        body.querySelectorAll('select, input').forEach((el) => {
          el.addEventListener('input', refresh);
          el.addEventListener('change', refresh);
        });
        refresh();

        footer.querySelector('#wsCancel').onclick = close;
        footer.querySelector('#wsSave').onclick = () => {
          ws.fontFamily = body.querySelector('#wsFont').value;
          ws.fontSize = Number(body.querySelector('#wsSize').value) || 16;
          ws.lineHeight = Number(body.querySelector('#wsLh').value) || 1.8;
          ws.letterSpacing = Number(body.querySelector('#wsLs').value) || 0;
          applyWordStyleToDom(app.doc);
          app.pushHistory();
          app.scheduleAutoSave();
          close();
        };
      }
    });
  }

  // 選択範囲に含まれる（または親となる）ブロック要素を収集
  function getBlocksInRange(range) {
    const blockTags = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'LI', 'TD', 'TH', 'BLOCKQUOTE']);
    const findBlock = (node) => {
      let cur = node && node.nodeType === 1 ? node : (node ? node.parentElement : null);
      while (cur && cur !== editorEl) {
        if (blockTags.has(cur.tagName)) return cur;
        cur = cur.parentElement;
      }
      return null;
    };

    const result = new Set();
    const startBlk = findBlock(range.startContainer);
    const endBlk = findBlock(range.endContainer);
    if (startBlk) result.add(startBlk);
    if (endBlk) result.add(endBlk);

    if (result.size === 0) {
      return [editorEl];
    }

    // 複数ブロックをまたぐ場合、中間のブロック要素もすべて含める
    const allBlocks = Array.from(editorEl.querySelectorAll('p, div, h1, h2, h3, li, td, th, blockquote'));
    for (const blk of allBlocks) {
      try {
        if (range.intersectsNode(blk)) result.add(blk);
      } catch (e) { /* noop */ }
    }
    return Array.from(result);
  }

  // 右クリック等から呼ぶ「選択範囲の文字・字間・行間・色設定」モーダル
  KAND.openWordSelectionStyleModal = function (savedRange) {
    if (!_app || !savedRange || savedRange.collapsed) {
      _app.toast(KAND.getLang() === 'easy' ? '先に文字をえらんでね' : '先に文字を選択してください');
      return;
    }
    const fontOpts = (KAND.FONTS || []).slice(0, 4).map((f) =>
      '<option value="' + f.id + '">' + KAND.fontName(f) + '</option>'
    ).join('');

    const targetBlocks = getBlocksInRange(savedRange);
    const baseLh = parseFloat(targetBlocks[0] && targetBlocks[0].style.lineHeight) ||
      Number((_app.doc.wordStyle && _app.doc.wordStyle.lineHeight) || 1.8);
    const initLh = Math.max(1.0, Math.min(3.0, baseLh)).toFixed(1);

    _app.openModal({
      title: KAND.t('selStyleTitle'),
      bodyHtml:
        '<div class="field-grid-2">' +
        '<div class="field"><label for="ssFont">' + KAND.t('fontLabel') + '</label><select id="ssFont"><option value="">そのまま</option>' + fontOpts + '</select></div>' +
        '<div class="field"><label for="ssSize">' + KAND.t('fontSizeLabel') + '</label><select id="ssSize"><option value="">そのまま</option>' +
        [14, 16, 18, 22, 26, 32].map((s) => '<option value="' + s + '">' + s + 'px</option>').join('') +
        '</select></div>' +
        '</div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="ssLs">' + KAND.t('letterSpacingLabel') + ': <span id="ssLsVal">0</span>px</label>' +
        '<input type="range" id="ssLs" class="sub-range" min="-2" max="12" step="0.5" value="0"></div>' +
        '<div class="field"><label for="ssLh">' + KAND.t('lineHeightLabel') + ': <span id="ssLhVal">' + initLh + '</span></label>' +
        '<input type="range" id="ssLh" class="sub-range" min="1.0" max="3.0" step="0.1" value="' + initLh + '"></div>' +
        '</div>' +
        '<div class="field" style="display:flex;align-items:center;gap:10px;margin-bottom:0;">' +
        '<label style="display:flex;align-items:center;gap:6px;margin:0;"><input type="checkbox" id="ssUseCol"> ' + KAND.t('fontColorLabel') + 'も変更</label>' +
        '<input type="color" id="ssCol" value="#dc2626" style="width:44px;height:30px;border:1px solid #94a3b8;border-radius:4px;padding:2px;">' +
        '</div>',
      footerHtml:
        '<button type="button" class="btn" id="ssCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="ssSave">' + KAND.t('apply') + '</button>',
      onMount: (body, footer, close) => {
        const lsEl = body.querySelector('#ssLs');
        const lhEl = body.querySelector('#ssLh');
        const useColEl = body.querySelector('#ssUseCol');
        lsEl.addEventListener('input', () => { body.querySelector('#ssLsVal').textContent = lsEl.value; });
        lhEl.addEventListener('input', () => { body.querySelector('#ssLhVal').textContent = Number(lhEl.value).toFixed(1); });

        footer.querySelector('#ssCancel').onclick = close;
        footer.querySelector('#ssSave').onclick = () => {
          const fId = body.querySelector('#ssFont').value;
          const sz = body.querySelector('#ssSize').value;
          const ls = Number(lsEl.value);
          const lh = Number(lhEl.value);
          const useCol = useColEl.checked;
          const colVal = body.querySelector('#ssCol').value;

          // 行間はブロック要素へ直接適用（span では親の line-height に負けるため）
          for (const blk of targetBlocks) {
            blk.style.lineHeight = String(lh);
          }

          // 書体・サイズ・字間・色はいずれかが指定されている場合のみ span で適用
          if (fId || sz || ls !== 0 || useCol) {
            const span = document.createElement('span');
            if (fId) span.style.fontFamily = KAND.getFontInfo(fId).css;
            if (sz) span.style.fontSize = sz + 'px';
            if (ls !== 0) span.style.letterSpacing = ls + 'px';
            if (useCol) span.style.color = colVal;
            try {
              span.appendChild(savedRange.extractContents());
              savedRange.insertNode(span);
            } catch (e) { /* noop */ }
          }

          syncFromDom(_app);
          close();
        };
      }
    });
  };

  KAND.renderWordMode = function (doc) {
    if (!editorEl) editorEl = document.getElementById('wordEditor');
    if (editorEl && editorEl.innerHTML !== (doc.wordHtml || '')) {
      editorEl.innerHTML = doc.wordHtml || '';
    }
    applyWordStyleToDom(doc);
    renderWordDrawings();
    if (selectedImg && !editorEl.contains(selectedImg)) selectWordImage(null);
    if (activeCell && !editorEl.contains(activeCell)) setActiveCell(null);
  };

  KAND.getWordCharCount = function () {
    if (!editorEl) return 0;
    const raw = editorEl.innerText || '';
    return raw.replace(/[\s\u3000\r\n]/g, '').length;
  };
})(window);
