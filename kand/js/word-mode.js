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

  KAND.initWordMode = function (app) {
    _app = app;
    editorEl = document.getElementById('wordEditor');
    layerEl = document.getElementById('wordLayer');
    drawSvg = document.getElementById('wordDrawLayer');
    handleBox = document.getElementById('wordImgHandles');
    if (!editorEl || !layerEl) return;

    // 入力変更 → 自動保存・文字数・履歴
    editorEl.addEventListener('input', () => {
      app.doc.wordHtml = editorEl.innerHTML;
      app.updateCounts();
      app.scheduleAutoSave();
      clearTimeout(inputTimer);
      inputTimer = setTimeout(() => app.pushHistory(), 600);
      if (selectedImg) positionImgHandles();
    });

    // 写真クリック選択 → 4隅ハンドル＋4配置フローティングバー
    editorEl.addEventListener('click', (e) => {
      if (drawMode) return;
      const target = e.target;
      if (target && target.tagName === 'IMG') {
        e.stopPropagation();
        selectWordImage(target);
      } else {
        selectWordImage(null);
      }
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

  KAND.renderWordMode = function (doc) {
    if (!editorEl) editorEl = document.getElementById('wordEditor');
    if (editorEl && editorEl.innerHTML !== (doc.wordHtml || '')) {
      editorEl.innerHTML = doc.wordHtml || '';
    }
    renderWordDrawings();
    if (selectedImg && !editorEl.contains(selectedImg)) selectWordImage(null);
  };

  KAND.getWordCharCount = function () {
    if (!editorEl) return 0;
    const raw = editorEl.innerText || '';
    return raw.replace(/[\s\u3000\r\n]/g, '').length;
  };
})(window);
