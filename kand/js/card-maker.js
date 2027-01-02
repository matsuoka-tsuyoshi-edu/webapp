/* ============================================================
 * KAND card-maker.js — DTP内「ラベル・カード作成（○×○面付け）」機能 (v0.6.0)
 * ・プリセット（名刺10面 / カード8面 / シール12面 / はがき4面）＋ ○×○ 自由指定
 * ・切り取り線ガイド（SVG表示・印刷ON/OFF切替・PNG出力対応）
 * ・カード枠ダブルクリック／ダブルタップで「1枚だけ拡大・単体編集」画面へ遷移
 * ・サブメニュー／上部バナー「一覧に戻る」で元のA4一覧画面へ安全に復帰
 * ・左上の1枚目をデザイン → 「右へコピー」「下へコピー」「全部へコピー」
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  const PRESETS = [
    { id: 'card10', label: '名刺 (2×5)', cols: 2, rows: 5, gapMm: 4, marginMm: 10 },
    { id: 'card8',  label: 'カード (2×4)', cols: 2, rows: 4, gapMm: 5, marginMm: 10 },
    { id: 'label12', label: 'シール (3×4)', cols: 3, rows: 4, gapMm: 4, marginMm: 10 },
    { id: 'post4',  label: 'はがき風 (2×2)', cols: 2, rows: 2, gapMm: 6, marginMm: 10 }
  ];

  let _app = null;
  let focusState = null; // { r, c, x, y, w, h, hiddenIds: Set }

  function ensureLayout(doc) {
    if (!doc.cardLayout) doc.cardLayout = KAND.createDefaultCardLayout();
    return doc.cardLayout;
  }

  // カード1枚あたりの矩形（A4用紙px座標系）を返す
  KAND.getCardCellMetrics = function (doc) {
    const cl = ensureLayout(doc);
    const p = KAND.PAPER[doc.meta.orientation || 'portrait'];
    const pxPerMm = KAND.PX_PER_MM || (794 / 210);
    const cols = Math.max(1, Math.min(5, Number(cl.cols) || 2));
    const rows = Math.max(1, Math.min(6, Number(cl.rows) || 5));
    const mPx = Math.max(0, Number(cl.marginMm) || 0) * pxPerMm;
    const gPx = Math.max(0, Number(cl.gapMm) || 0) * pxPerMm;
    const cellW = (p.w - mPx * 2 - gPx * (cols - 1)) / cols;
    const cellH = (p.h - mPx * 2 - gPx * (rows - 1)) / rows;
    return { p, cols, rows, mPx, gPx, cellW, cellH };
  };

  // 現在アクティブな用紙サイズ（単体編集中はカード1枚の実寸、通常時はA4）
  KAND.getActivePaperSize = function (doc) {
    if (focusState) {
      return { w: Math.round(focusState.w), h: Math.round(focusState.h), isCard: true };
    }
    const p = KAND.PAPER[(doc && doc.meta && doc.meta.orientation) || 'portrait'];
    return { w: p.w, h: p.h, isCard: false };
  };

  KAND.getCardFocus = function () {
    return focusState;
  };

  KAND.isObjectHiddenByCardFocus = function (obj) {
    return !!(focusState && focusState.hiddenIds && focusState.hiddenIds.has(obj.id));
  };

  // 座標 (x, y) がどのカード枠 (r, c) に当たるかを判定
  KAND.hitTestCardCell = function (doc, x, y) {
    const cl = ensureLayout(doc);
    if (!cl.enabled || focusState) return null;
    const m = KAND.getCardCellMetrics(doc);
    for (let r = 0; r < m.rows; r++) {
      for (let c = 0; c < m.cols; c++) {
        const cx = m.mPx + c * (m.cellW + m.gPx);
        const cy = m.mPx + r * (m.cellH + m.gPx);
        if (x >= cx && x <= cx + m.cellW && y >= cy && y <= cy + m.cellH) {
          return { r, c, x: cx, y: cy, w: m.cellW, h: m.cellH, index: r * m.cols + c + 1 };
        }
      }
    }
    return null;
  };

  // 単体編集モードへ入る
  KAND.enterCardFocus = function (r, c) {
    if (!_app || focusState) return;
    const doc = _app.doc;
    const cl = ensureLayout(doc);
    if (!cl.enabled || doc.meta.mode !== 'dtp') return;

    const m = KAND.getCardCellMetrics(doc);
    const cr = Math.max(0, Math.min(m.rows - 1, Number(r) || 0));
    const cc = Math.max(0, Math.min(m.cols - 1, Number(c) || 0));
    const cx = m.mPx + cc * (m.cellW + m.gPx);
    const cy = m.mPx + cr * (m.cellH + m.gPx);
    const cw = m.cellW;
    const ch = m.cellH;
    const index = cr * m.cols + cc + 1;

    const hiddenIds = new Set();
    for (const o of (doc.objects || [])) {
      const ox = o.x + o.width / 2;
      const oy = o.y + o.height / 2;
      const inThisCell = (ox >= cx - 2 && ox <= cx + cw + 2 && oy >= cy - 2 && oy <= cy + ch + 2);
      if (inThisCell) {
        o.x = Math.round(o.x - cx);
        o.y = Math.round(o.y - cy);
        o.cardSlot = cr + '_' + cc;
      } else {
        hiddenIds.add(o.id);
      }
    }

    focusState = { r: cr, c: cc, x: cx, y: cy, w: cw, h: ch, index: index, hiddenIds: hiddenIds };
    document.body.classList.add('card-focus-mode');

    const banner = document.getElementById('cardFocusBanner');
    const label = document.getElementById('cardFocusLabel');
    if (banner) banner.hidden = false;
    if (label) label.textContent = 'カード #' + index + ' を編集中（' + (cr + 1) + '行 ' + (cc + 1) + '列）';

    const paper = document.getElementById('paper');
    if (paper) {
      paper.style.width = Math.round(cw) + 'px';
      paper.style.height = Math.round(ch) + 'px';
    }
    const mg = document.getElementById('paperMarginGuide');
    if (mg) mg.hidden = true;

    KAND.renderCardOverlay(doc);
    KAND.selectDtpObject(null);
    KAND.renderDtpMode(doc);
    KAND.refreshSubPalette();
    if (_app.fitPaper) _app.fitPaper();
  };

  // 単体編集モードから元のA4一覧画面へ戻る
  KAND.exitCardFocus = function () {
    if (!_app || !focusState) return;
    const doc = _app.doc;
    const fs = focusState;

    for (const o of (doc.objects || [])) {
      if (!fs.hiddenIds.has(o.id)) {
        o.x = Math.round(o.x + fs.x);
        o.y = Math.round(o.y + fs.y);
        o.cardSlot = fs.r + '_' + fs.c;
      }
    }

    focusState = null;
    document.body.classList.remove('card-focus-mode');
    const banner = document.getElementById('cardFocusBanner');
    if (banner) banner.hidden = true;

    const paper = document.getElementById('paper');
    if (paper) {
      paper.style.width = '';
      paper.style.height = '';
    }

    KAND.selectDtpObject(null);
    KAND.renderDtpMode(doc);
    KAND.renderCardOverlay(doc);
    KAND.refreshSubPalette();
    if (_app.applyMarginGuide) _app.applyMarginGuide();
    if (_app.fitPaper) _app.fitPaper();
    _app.pushHistory();
    _app.scheduleAutoSave();
  };

  // 保存・JSON・印刷・PNG用に常に正規A4座標へ戻したドキュメントコピーを返す
  KAND.getNormalizedDoc = function (doc) {
    if (!focusState) return doc;
    const clone = JSON.parse(JSON.stringify(doc));
    const fs = focusState;
    for (const o of (clone.objects || [])) {
      if (!fs.hiddenIds.has(o.id)) {
        o.x = Math.round(o.x + fs.x);
        o.y = Math.round(o.y + fs.y);
        o.cardSlot = fs.r + '_' + fs.c;
      }
    }
    return clone;
  };

  // 切り取り線オーバーレイ（SVG）描画
  KAND.renderCardOverlay = function (doc) {
    const svg = document.getElementById('cardGridOverlay');
    if (!svg) return;
    const cl = ensureLayout(doc);
    const isDtp = doc.meta.mode === 'dtp';
    if (!isDtp || !cl.enabled || focusState) {
      svg.setAttribute('hidden', '');
      return;
    }

    const m = KAND.getCardCellMetrics(doc);
    svg.removeAttribute('hidden');
    svg.setAttribute('viewBox', '0 0 ' + m.p.w + ' ' + m.p.h);
    svg.classList.toggle('no-print', cl.printCutLines === false);

    let html = '';
    for (let r = 0; r < m.rows; r++) {
      for (let c = 0; c < m.cols; c++) {
        const x = m.mPx + c * (m.cellW + m.gPx);
        const y = m.mPx + r * (m.cellH + m.gPx);
        const isMaster = r === 0 && c === 0;
        const idx = r * m.cols + c + 1;
        html +=
          '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
          '" width="' + m.cellW.toFixed(1) + '" height="' + m.cellH.toFixed(1) +
          '" fill="' + (isMaster ? 'rgba(2,132,199,0.04)' : 'none') +
          '" stroke="' + (isMaster ? '#0284c7' : '#94a3b8') +
          '" stroke-width="' + (isMaster ? '1.8' : '1.1') +
          '" stroke-dasharray="' + (isMaster ? '6,3' : '5,4') + '"/>';
        html += '<text x="' + (x + 6).toFixed(1) + '" y="' + (y + 15).toFixed(1) +
          '" font-size="11" font-weight="700" fill="' + (isMaster ? '#0284c7' : '#64748b') +
          '" opacity="0.85">' + (isMaster ? '① もとになる1枚（ダブルタップで編集）' : ('#' + idx)) + '</text>';
      }
    }
    svg.innerHTML = html;
  };

  // Canvas PNG出力用 切り取り線描画
  KAND.drawCardCutLinesOnCanvas = function (ctx, doc) {
    const cl = ensureLayout(doc);
    if (!cl.enabled || cl.printCutLines === false) return;
    const m = KAND.getCardCellMetrics(doc);
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    for (let r = 0; r < m.rows; r++) {
      for (let c = 0; c < m.cols; c++) {
        const x = m.mPx + c * (m.cellW + m.gPx);
        const y = m.mPx + r * (m.cellH + m.gPx);
        ctx.strokeRect(x, y, m.cellW, m.cellH);
      }
    }
    ctx.restore();
  };

  // 左上マス(0,0)に中心があるパーツを収集
  function getMasterObjects(doc) {
    const m = KAND.getCardCellMetrics(doc);
    const maxX = m.mPx + m.cellW + m.gPx * 0.4;
    const maxY = m.mPx + m.cellH + m.gPx * 0.4;
    return (doc.objects || []).filter((o) => {
      const cx = o.x + o.width / 2;
      const cy = o.y + o.height / 2;
      return cx >= 0 && cx <= maxX && cy >= 0 && cy <= maxY;
    });
  }

  function cloneMasterToCell(doc, masters, r, c) {
    const m = KAND.getCardCellMetrics(doc);
    const dx = c * (m.cellW + m.gPx);
    const dy = r * (m.cellH + m.gPx);
    const grpMap = {};
    let z = KAND.nextZIndex(doc);

    for (const src of masters) {
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = KAND.uid(src.type);
      copy.x = Math.round(src.x + dx);
      copy.y = Math.round(src.y + dy);
      copy.zIndex = z++;
      copy.cardSlot = r + '_' + c;
      if (src.groupId) {
        if (!grpMap[src.groupId]) grpMap[src.groupId] = KAND.uid('grp');
        copy.groupId = grpMap[src.groupId];
      }
      doc.objects.push(copy);
    }
  }

  KAND.copyCardMaster = function (mode) {
    if (!_app) return;
    if (focusState) KAND.exitCardFocus();
    const doc = _app.doc;
    const cl = ensureLayout(doc);
    if (!cl.enabled) return;
    const m = KAND.getCardCellMetrics(doc);
    const masters = getMasterObjects(doc);
    if (!masters.length) {
      _app.toast(KAND.getLang() === 'easy'
        ? 'まず①のワクの中にパーツを置いてね'
        : 'まず①の枠の中にパーツを配置してください');
      return;
    }

    if (mode === 'right') {
      if (m.cols < 2) return;
      for (let c = 1; c < m.cols; c++) {
        doc.objects = doc.objects.filter((o) => o.cardSlot !== ('0_' + c));
        cloneMasterToCell(doc, masters, 0, c);
      }
      _app.toast('1行目を右へコピーしました');
    } else if (mode === 'down') {
      if (m.rows < 2) return;
      for (let r = 1; r < m.rows; r++) {
        doc.objects = doc.objects.filter((o) => o.cardSlot !== (r + '_0'));
        cloneMasterToCell(doc, masters, r, 0);
      }
      _app.toast('1列目を下へコピーしました');
    } else {
      doc.objects = doc.objects.filter((o) => !o.cardSlot || o.cardSlot === '0_0');
      for (let r = 0; r < m.rows; r++) {
        for (let c = 0; c < m.cols; c++) {
          if (r === 0 && c === 0) continue;
          cloneMasterToCell(doc, masters, r, c);
        }
      }
      _app.toast((m.cols * m.rows) + '枚すべてにコピーしました！');
    }

    _app.pushHistory();
    _app.scheduleAutoSave();
    _app.updateCounts();
    KAND.renderDtpMode(doc);
    KAND.renderCardOverlay(doc);
  };

  KAND.closeCardLayout = function () {
    if (!_app) return;
    if (focusState) KAND.exitCardFocus();
    const cl = ensureLayout(_app.doc);
    cl.enabled = false;
    KAND.renderCardOverlay(_app.doc);
    KAND.refreshSubPalette();
    _app.scheduleAutoSave();
  };

  KAND.openCardMakerModal = function () {
    if (!_app) return;
    if (focusState) KAND.exitCardFocus();
    const doc = _app.doc;
    const cl = ensureLayout(doc);

    const presetBtns = PRESETS.map((pr) =>
      '<button type="button" class="sub-btn" data-cpre="' + pr.id + '">' + pr.label + '</button>'
    ).join('');

    _app.openModal({
      title: KAND.t('cardMakerTitle'),
      bodyHtml:
        '<p class="sub-hint" style="margin-top:0;">枠を作ったら、<strong>編集したいカードをダブルクリック（ダブルタップ）</strong>すると1枚だけ大きく開いて編集できます。</p>' +
        '<div class="field"><label>プリセット</label><div class="sub-row">' + presetBtns + '</div></div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="cmCols">横の数（列）</label><input type="number" id="cmCols" min="1" max="5" value="' + cl.cols + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '<div class="field"><label for="cmRows">縦の数（行）</label><input type="number" id="cmRows" min="1" max="6" value="' + cl.rows + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '<div class="field"><label for="cmGap">すき間 (mm)</label><input type="number" id="cmGap" min="0" max="20" value="' + cl.gapMm + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '<div class="field"><label for="cmMargin">外余白 (mm)</label><input type="number" id="cmMargin" min="0" max="30" value="' + cl.marginMm + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '</div>' +
        '<label style="display:flex;align-items:center;gap:6px;font-weight:700;"><input type="checkbox" id="cmPrint" ' + (cl.printCutLines !== false ? 'checked' : '') + '> 印刷・画像出力にも切り取り線を入れる</label>' +
        '<div id="cmPrev" class="tbl-preview-grid" style="margin-top:10px;"></div>',
      footerHtml:
        (cl.enabled ? '<button type="button" class="btn btn-danger" id="cmOff">' + KAND.t('cardClose') + '</button>' : '') +
        '<button type="button" class="btn" id="cmCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="cmApply">枠を作成</button>',
      onMount: (body, footer, close) => {
        const colsEl = body.querySelector('#cmCols');
        const rowsEl = body.querySelector('#cmRows');
        const gapEl = body.querySelector('#cmGap');
        const marginEl = body.querySelector('#cmMargin');
        const printEl = body.querySelector('#cmPrint');
        const prev = body.querySelector('#cmPrev');

        const refreshPrev = () => {
          const c = Math.max(1, Math.min(5, parseInt(colsEl.value, 10) || 1));
          const r = Math.max(1, Math.min(6, parseInt(rowsEl.value, 10) || 1));
          prev.style.gridTemplateColumns = 'repeat(' + c + ', 1fr)';
          let h = '';
          for (let i = 0; i < r * c; i++) {
            h += '<div class="tbl-preview-cell' + (i === 0 ? ' is-head' : '') + '" style="height:22px;"></div>';
          }
          prev.innerHTML = h;
        };

        body.querySelectorAll('[data-cpre]').forEach((b) => {
          b.onclick = () => {
            const pr = PRESETS.find((x) => x.id === b.dataset.cpre);
            if (!pr) return;
            colsEl.value = pr.cols;
            rowsEl.value = pr.rows;
            gapEl.value = pr.gapMm;
            marginEl.value = pr.marginMm;
            refreshPrev();
          };
        });
        [colsEl, rowsEl].forEach((el) => el.addEventListener('input', refreshPrev));
        refreshPrev();

        const offBtn = footer.querySelector('#cmOff');
        if (offBtn) offBtn.onclick = () => { KAND.closeCardLayout(); close(); };
        footer.querySelector('#cmCancel').onclick = close;
        footer.querySelector('#cmApply').onclick = () => {
          cl.enabled = true;
          cl.cols = Math.max(1, Math.min(5, parseInt(colsEl.value, 10) || 2));
          cl.rows = Math.max(1, Math.min(6, parseInt(rowsEl.value, 10) || 5));
          cl.gapMm = Math.max(0, Math.min(20, parseInt(gapEl.value, 10) || 0));
          cl.marginMm = Math.max(0, Math.min(30, parseInt(marginEl.value, 10) || 0));
          cl.printCutLines = printEl.checked;
          if (doc.meta.mode !== 'dtp') _app.setMode('dtp');
          KAND.renderCardOverlay(doc);
          KAND.refreshSubPalette();
          _app.scheduleAutoSave();
          _app.toast(cl.cols + '×' + cl.rows + ' のカード枠を作りました！ダブルタップで1枚を編集できます');
          close();
        };
      }
    });
  };

  KAND.initCardMaker = function (app) {
    _app = app;
    const backBtn = document.getElementById('btnCardBackToList');
    if (backBtn) {
      backBtn.addEventListener('click', () => KAND.exitCardFocus());
    }
  };
})(window);
