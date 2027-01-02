/* ============================================================
 * KAND card-maker.js — DTP内「ラベル・カード作成（○×○面付け）」機能 (v0.6.3)
 * ・プリセット（名刺10面 / カード8面 / シール12面 / はがき4面）＋ 列・行 自由指定
 * ・すき間デフォルト 0mm（切り取り線が二重にならない単線描画対応）
 * ・切り取り線ガイド（SVG表示・印刷ON/OFF切替・PNG出力対応）
 * ・印刷・PDF時は青い案内文字・選択色・#番号を自動非表示
 * ・カード背景模様（案B：全体デフォルト＋1枚ごとの個別変更・コピー連動）
 *   水玉/縦線/横線/斜め/チェック/方眼/罫線/飾り枠/無地（SVG + Canvas完全一致）
 * ・カード枠ダブルクリック／ダブルタップで「1枚だけ拡大・単体編集」画面へ遷移
 * ・サブメニュー／上部バナー「一覧に戻る」で元のA4一覧画面へ安全に復帰
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  const PRESETS = [
    { id: 'card10', label: '名刺 (2×5)', cols: 2, rows: 5, gapMm: 0, marginMm: 10 },
    { id: 'card8',  label: 'カード (2×4)', cols: 2, rows: 4, gapMm: 0, marginMm: 10 },
    { id: 'label12', label: 'シール (3×4)', cols: 3, rows: 4, gapMm: 0, marginMm: 10 },
    { id: 'post4',  label: 'はがき風 (2×2)', cols: 2, rows: 2, gapMm: 0, marginMm: 10 }
  ];

  const BG_PATTERNS = [
    { id: 'none',     label: 'なし' },
    { id: 'solid',    label: '無地' },
    { id: 'dots',     label: '水玉' },
    { id: 'stripe-v', label: '縦線' },
    { id: 'stripe-h', label: '横線' },
    { id: 'stripe-d', label: '斜め' },
    { id: 'check',    label: 'チェック' },
    { id: 'grid',     label: '方眼' },
    { id: 'rule',     label: '罫線' },
    { id: 'frame',    label: '飾り枠' }
  ];

  const DEFAULT_BG = { type: 'none', color: '#0284c7', opacity: 18, scale: 'md' };

  let _app = null;
  let focusState = null; // { r, c, x, y, w, h, index, hiddenIds: Set }

  function cloneBg(bg) {
    const src = bg && typeof bg === 'object' ? bg : DEFAULT_BG;
    const validType = BG_PATTERNS.some((p) => p.id === src.type) ? src.type : 'none';
    const validScale = (src.scale === 'sm' || src.scale === 'lg') ? src.scale : 'md';
    return {
      type: validType,
      color: /^#[0-9a-fA-F]{6}$/.test(src.color || '') ? src.color : '#0284c7',
      opacity: Math.max(5, Math.min(80, Math.round(Number(src.opacity !== undefined ? src.opacity : 18)))),
      scale: validScale
    };
  }

  function ensureLayout(doc) {
    if (!doc.cardLayout) doc.cardLayout = KAND.createDefaultCardLayout();
    if (!doc.cardLayout.bgPattern) doc.cardLayout.bgPattern = cloneBg(DEFAULT_BG);
    if (!doc.cardLayout.cellBgs || typeof doc.cardLayout.cellBgs !== 'object') {
      doc.cardLayout.cellBgs = {};
    }
    return doc.cardLayout;
  }

  function scalePx(scale) {
    return scale === 'sm' ? 12 : (scale === 'lg' ? 28 : 20);
  }

  function hexToRgba(hex, alpha) {
    const a = Math.max(0, Math.min(1, Number(alpha)));
    const h = String(hex || '#0284c7').replace('#', '');
    if (h.length !== 6) return 'rgba(2,132,199,' + a + ')';
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  KAND.getCardBgPatterns = function () {
    return BG_PATTERNS.slice();
  };

  KAND.getEffectiveCardBg = function (doc, r, c) {
    const cl = ensureLayout(doc);
    const key = r + '_' + c;
    if (cl.cellBgs[key]) return cloneBg(cl.cellBgs[key]);
    return cloneBg(cl.bgPattern);
  };

  KAND.hasCustomCardBg = function (doc, r, c) {
    const cl = ensureLayout(doc);
    return !!cl.cellBgs[r + '_' + c];
  };

  KAND.setCellCardBg = function (r, c, partial, skipHistory) {
    if (!_app) return;
    const cl = ensureLayout(_app.doc);
    const key = r + '_' + c;
    const cur = KAND.getEffectiveCardBg(_app.doc, r, c);
    cl.cellBgs[key] = cloneBg(Object.assign({}, cur, partial || {}));
    KAND.renderCardOverlay(_app.doc, !!skipHistory);
    if (!skipHistory) {
      _app.pushHistory();
      _app.scheduleAutoSave();
    }
  };

  KAND.resetCellCardBg = function (r, c) {
    if (!_app) return;
    const cl = ensureLayout(_app.doc);
    delete cl.cellBgs[r + '_' + c];
    KAND.renderCardOverlay(_app.doc);
    _app.pushHistory();
    _app.scheduleAutoSave();
  };

  // SVG <pattern> 定義文字列
  function buildSvgPatternDef(id, bg) {
    const s = scalePx(bg.scale);
    const rgba = hexToRgba(bg.color, bg.opacity / 100);
    const rgbaSoft = hexToRgba(bg.color, (bg.opacity / 100) * 0.55);
    let body = '';
    if (bg.type === 'dots') {
      const r = Math.max(1.8, s * 0.14);
      body =
        '<circle cx="' + (s * 0.25).toFixed(2) + '" cy="' + (s * 0.25).toFixed(2) + '" r="' + r.toFixed(2) + '" fill="' + rgba + '"/>' +
        '<circle cx="' + (s * 0.75).toFixed(2) + '" cy="' + (s * 0.75).toFixed(2) + '" r="' + r.toFixed(2) + '" fill="' + rgba + '"/>';
    } else if (bg.type === 'stripe-v') {
      body = '<rect x="0" y="0" width="' + (s * 0.42).toFixed(2) + '" height="' + s + '" fill="' + rgba + '"/>';
    } else if (bg.type === 'stripe-h') {
      body = '<rect x="0" y="0" width="' + s + '" height="' + (s * 0.42).toFixed(2) + '" fill="' + rgba + '"/>';
    } else if (bg.type === 'stripe-d') {
      const lw = Math.max(2, s * 0.28);
      body =
        '<line x1="0" y1="' + s + '" x2="' + s + '" y2="0" stroke="' + rgba + '" stroke-width="' + lw.toFixed(2) + '"/>' +
        '<line x1="' + (-s * 0.5).toFixed(2) + '" y1="' + (s * 0.5).toFixed(2) + '" x2="' + (s * 0.5).toFixed(2) + '" y2="' + (-s * 0.5).toFixed(2) + '" stroke="' + rgba + '" stroke-width="' + lw.toFixed(2) + '"/>' +
        '<line x1="' + (s * 0.5).toFixed(2) + '" y1="' + (s * 1.5).toFixed(2) + '" x2="' + (s * 1.5).toFixed(2) + '" y2="' + (s * 0.5).toFixed(2) + '" stroke="' + rgba + '" stroke-width="' + lw.toFixed(2) + '"/>';
    } else if (bg.type === 'check') {
      body =
        '<rect x="0" y="0" width="' + (s * 0.5).toFixed(2) + '" height="' + s + '" fill="' + rgbaSoft + '"/>' +
        '<rect x="0" y="0" width="' + s + '" height="' + (s * 0.5).toFixed(2) + '" fill="' + rgbaSoft + '"/>';
    } else if (bg.type === 'grid') {
      body =
        '<path d="M ' + s + ' 0 L 0 0 0 ' + s + '" fill="none" stroke="' + rgba + '" stroke-width="1"/>';
    } else if (bg.type === 'rule') {
      body = '<line x1="0" y1="' + (s - 0.5).toFixed(2) + '" x2="' + s + '" y2="' + (s - 0.5).toFixed(2) + '" stroke="' + rgba + '" stroke-width="1.2"/>';
    } else {
      return '';
    }
    return '<pattern id="' + id + '" width="' + s + '" height="' + s + '" patternUnits="userSpaceOnUse">' + body + '</pattern>';
  }

  // カード1枚分のSVG背景要素
  function buildSvgCellBg(x, y, w, h, bg, pid, defsOut) {
    if (!bg || bg.type === 'none') return '';
    const rgba = hexToRgba(bg.color, bg.opacity / 100);
    if (bg.type === 'solid') {
      return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
        '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) +
        '" fill="' + rgba + '"/>';
    }
    if (bg.type === 'frame') {
      const m1 = 7;
      const m2 = 12;
      const cLen = Math.min(18, Math.min(w, h) * 0.16);
      const sw1 = Math.max(1.5, Math.min(4, bg.scale === 'sm' ? 1.5 : (bg.scale === 'lg' ? 3.5 : 2.5)));
      const stroke = hexToRgba(bg.color, Math.min(0.95, (bg.opacity / 100) * 1.8));
      const fillTint = hexToRgba(bg.color, (bg.opacity / 100) * 0.18);
      const x1 = x + m1, y1 = y + m1, w1 = Math.max(4, w - m1 * 2), h1 = Math.max(4, h - m1 * 2);
      const x2 = x + m2, y2 = y + m2, w2 = Math.max(4, w - m2 * 2), h2 = Math.max(4, h - m2 * 2);
      return (
        '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + fillTint + '"/>' +
        '<rect x="' + x1.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + w1.toFixed(1) + '" height="' + h1.toFixed(1) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw1 + '"/>' +
        '<rect x="' + x2.toFixed(1) + '" y="' + y2.toFixed(1) + '" width="' + w2.toFixed(1) + '" height="' + h2.toFixed(1) + '" fill="none" stroke="' + stroke + '" stroke-width="1"/>' +
        '<path d="M ' + (x1 + cLen).toFixed(1) + ' ' + y1.toFixed(1) + ' L ' + x1.toFixed(1) + ' ' + (y1 + cLen).toFixed(1) +
        ' M ' + (x1 + w1 - cLen).toFixed(1) + ' ' + y1.toFixed(1) + ' L ' + (x1 + w1).toFixed(1) + ' ' + (y1 + cLen).toFixed(1) +
        ' M ' + x1.toFixed(1) + ' ' + (y1 + h1 - cLen).toFixed(1) + ' L ' + (x1 + cLen).toFixed(1) + ' ' + (y1 + h1).toFixed(1) +
        ' M ' + (x1 + w1).toFixed(1) + ' ' + (y1 + h1 - cLen).toFixed(1) + ' L ' + (x1 + w1 - cLen).toFixed(1) + ' ' + (y1 + h1).toFixed(1) +
        '" stroke="' + stroke + '" stroke-width="' + sw1 + '" fill="none"/>'
      );
    }
    const def = buildSvgPatternDef(pid, bg);
    if (!def) return '';
    defsOut.push(def);
    return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
      '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) +
      '" fill="url(#' + pid + ')"/>';
  }

  // サムネイル用ミニSVG（見本タイル用）
  function buildBgSwatchSvg(type, color) {
    const col = color || '#0284c7';
    if (type === 'none') {
      return '<svg viewBox="0 0 36 24" aria-hidden="true"><rect width="36" height="24" fill="#fff"/><line x1="2" y1="22" x2="34" y2="2" stroke="#cbd5e1" stroke-width="1.5"/></svg>';
    }
    if (type === 'solid') {
      return '<svg viewBox="0 0 36 24" aria-hidden="true"><rect width="36" height="24" fill="' + hexToRgba(col, 0.25) + '"/></svg>';
    }
    if (type === 'frame') {
      return '<svg viewBox="0 0 36 24" aria-hidden="true"><rect width="36" height="24" fill="' + hexToRgba(col, 0.08) + '"/>' +
        '<rect x="3" y="3" width="30" height="18" fill="none" stroke="' + col + '" stroke-width="1.5"/>' +
        '<rect x="5.5" y="5.5" width="25" height="13" fill="none" stroke="' + col + '" stroke-width="0.7"/></svg>';
    }
    const uid = 'sw_' + type + '_' + col.slice(1);
    const def = buildSvgPatternDef(uid, { type: type, color: col, opacity: 45, scale: 'sm' });
    return '<svg viewBox="0 0 36 24" aria-hidden="true"><rect width="36" height="24" fill="#fff"/>' +
      '<defs>' + def + '</defs><rect width="36" height="24" fill="url(#' + uid + ')"/></svg>';
  }

  // 共通の背景模様コントロールHTML生成（モーダル & 単体編集サブパレット両対応）
  KAND.buildCardBgControlsHtml = function (prefix, bg, opts) {
    opts = opts || {};
    const compact = !!opts.compact;
    const cur = cloneBg(bg);
    const tiles = BG_PATTERNS.map((p) =>
      '<button type="button" class="cpat-btn' + (cur.type === p.id ? ' is-active' : '') +
      '" data-' + prefix + '-pat="' + p.id + '" title="' + p.label + '">' +
      buildBgSwatchSvg(p.id, cur.color) +
      '<span>' + p.label + '</span></button>'
    ).join('');

    const swatches = KAND.SAMPLE_COLORS.map((c) => {
      const act = cur.color.toLowerCase() === c.hex.toLowerCase() ? ' is-active' : '';
      return '<button type="button" class="swatch' + act + '" data-' + prefix + '-col="' + c.hex +
        '" style="background:' + c.hex + '" title="' + KAND.colorName(c) + '"></button>';
    }).join('');

    const scales = [
      { id: 'sm', label: '小' },
      { id: 'md', label: '中' },
      { id: 'lg', label: '大' }
    ].map((sc) =>
      '<button type="button" class="sub-btn' + (cur.scale === sc.id ? ' sub-btn-primary' : '') +
      '" data-' + prefix + '-scale="' + sc.id + '">' + sc.label + '</button>'
    ).join('');

    return (
      '<div class="cpat-wrap' + (compact ? ' is-compact' : '') + '">' +
      '<div class="cpat-grid">' + tiles + '</div>' +
      '<div class="cpat-row">' +
      '<span class="sub-label">色</span>' +
      '<div class="' + (compact ? 'sub-swatch-grid' : 'modal-color-row') + '">' + swatches +
      '<label class="color-picker-btn" title="' + KAND.t('customColorTitle') + '">' +
      '<input type="color" id="' + prefix + 'ColPicker" value="' + cur.color + '" aria-label="背景模様の色">' +
      '</label></div></div>' +
      '<div class="cpat-row">' +
      '<span class="sub-label">薄さ（こさ）: <span id="' + prefix + 'OpVal">' + cur.opacity + '</span>%</span>' +
      '<input type="range" id="' + prefix + 'OpRange" class="sub-range" min="5" max="80" step="1" value="' + cur.opacity + '">' +
      '</div>' +
      '<div class="cpat-row">' +
      '<span class="sub-label">大きさ</span>' +
      '<div class="sub-row-3">' + scales + '</div>' +
      '</div></div>'
    );
  };

  // 背景模様コントロールへイベント結線
  KAND.bindCardBgControls = function (root, prefix, state, onChange) {
    const refreshActive = () => {
      root.querySelectorAll('[data-' + prefix + '-pat]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-' + prefix + '-pat') === state.type);
        const svgSlot = b.querySelector('svg');
        if (svgSlot) {
          svgSlot.outerHTML = buildBgSwatchSvg(b.getAttribute('data-' + prefix + '-pat'), state.color);
        }
      });
      root.querySelectorAll('[data-' + prefix + '-col]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-' + prefix + '-col').toLowerCase() === state.color.toLowerCase());
      });
      root.querySelectorAll('[data-' + prefix + '-scale]').forEach((b) => {
        b.classList.toggle('sub-btn-primary', b.getAttribute('data-' + prefix + '-scale') === state.scale);
      });
      const opVal = root.querySelector('#' + prefix + 'OpVal');
      if (opVal) opVal.textContent = state.opacity;
      const pk = root.querySelector('#' + prefix + 'ColPicker');
      if (pk) pk.value = state.color;
    };

    root.querySelectorAll('[data-' + prefix + '-pat]').forEach((b) => {
      b.onclick = () => {
        state.type = b.getAttribute('data-' + prefix + '-pat');
        refreshActive();
        onChange(cloneBg(state), false);
      };
    });
    root.querySelectorAll('[data-' + prefix + '-col]').forEach((b) => {
      b.onclick = () => {
        state.color = b.getAttribute('data-' + prefix + '-col');
        if (state.type === 'none') state.type = 'dots';
        refreshActive();
        onChange(cloneBg(state), false);
      };
    });
    const pk = root.querySelector('#' + prefix + 'ColPicker');
    if (pk) {
      pk.addEventListener('input', () => {
        state.color = pk.value;
        if (state.type === 'none') state.type = 'dots';
        refreshActive();
        onChange(cloneBg(state), true);
      });
      pk.addEventListener('change', () => onChange(cloneBg(state), false));
    }
    const op = root.querySelector('#' + prefix + 'OpRange');
    if (op) {
      op.addEventListener('input', () => {
        state.opacity = Number(op.value);
        const opVal = root.querySelector('#' + prefix + 'OpVal');
        if (opVal) opVal.textContent = state.opacity;
        onChange(cloneBg(state), true);
      });
      op.addEventListener('change', () => onChange(cloneBg(state), false));
    }
    root.querySelectorAll('[data-' + prefix + '-scale]').forEach((b) => {
      b.onclick = () => {
        state.scale = b.getAttribute('data-' + prefix + '-scale');
        refreshActive();
        onChange(cloneBg(state), false);
      };
    });
  };

  // 単一カードの背景模様をCanvasへ描画（PNG出力・画面/PDF用<img>焼き込み共通）
  function drawSingleCardBgOnCanvas(ctx, x, y, w, h, bg) {
    if (!bg || bg.type === 'none') return;
    const rgba = hexToRgba(bg.color, bg.opacity / 100);
    const rgbaSoft = hexToRgba(bg.color, (bg.opacity / 100) * 0.55);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    if (bg.type === 'solid') {
      ctx.fillStyle = rgba;
      ctx.fillRect(x, y, w, h);
    } else if (bg.type === 'frame') {
      const m1 = 7, m2 = 12;
      const cLen = Math.min(18, Math.min(w, h) * 0.16);
      const sw1 = Math.max(1.5, Math.min(4, bg.scale === 'sm' ? 1.5 : (bg.scale === 'lg' ? 3.5 : 2.5)));
      const stroke = hexToRgba(bg.color, Math.min(0.95, (bg.opacity / 100) * 1.8));
      const fillTint = hexToRgba(bg.color, (bg.opacity / 100) * 0.18);
      ctx.fillStyle = fillTint;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = sw1;
      ctx.strokeRect(x + m1, y + m1, Math.max(4, w - m1 * 2), Math.max(4, h - m1 * 2));
      ctx.lineWidth = 1;
      ctx.strokeRect(x + m2, y + m2, Math.max(4, w - m2 * 2), Math.max(4, h - m2 * 2));
      ctx.lineWidth = sw1;
      const x1 = x + m1, y1 = y + m1, w1 = w - m1 * 2, h1 = h - m1 * 2;
      ctx.beginPath();
      ctx.moveTo(x1 + cLen, y1); ctx.lineTo(x1, y1 + cLen);
      ctx.moveTo(x1 + w1 - cLen, y1); ctx.lineTo(x1 + w1, y1 + cLen);
      ctx.moveTo(x1, y1 + h1 - cLen); ctx.lineTo(x1 + cLen, y1 + h1);
      ctx.moveTo(x1 + w1, y1 + h1 - cLen); ctx.lineTo(x1 + w1 - cLen, y1 + h1);
      ctx.stroke();
    } else {
      const s = scalePx(bg.scale);
      const tile = document.createElement('canvas');
      tile.width = s;
      tile.height = s;
      const tctx = tile.getContext('2d');
      if (bg.type === 'dots') {
        const rad = Math.max(1.8, s * 0.14);
        tctx.fillStyle = rgba;
        tctx.beginPath(); tctx.arc(s * 0.25, s * 0.25, rad, 0, Math.PI * 2); tctx.fill();
        tctx.beginPath(); tctx.arc(s * 0.75, s * 0.75, rad, 0, Math.PI * 2); tctx.fill();
      } else if (bg.type === 'stripe-v') {
        tctx.fillStyle = rgba;
        tctx.fillRect(0, 0, s * 0.42, s);
      } else if (bg.type === 'stripe-h') {
        tctx.fillStyle = rgba;
        tctx.fillRect(0, 0, s, s * 0.42);
      } else if (bg.type === 'stripe-d') {
        const lw = Math.max(2, s * 0.28);
        tctx.strokeStyle = rgba;
        tctx.lineWidth = lw;
        tctx.beginPath();
        tctx.moveTo(0, s); tctx.lineTo(s, 0);
        tctx.moveTo(-s * 0.5, s * 0.5); tctx.lineTo(s * 0.5, -s * 0.5);
        tctx.moveTo(s * 0.5, s * 1.5); tctx.lineTo(s * 1.5, s * 0.5);
        tctx.stroke();
      } else if (bg.type === 'check') {
        tctx.fillStyle = rgbaSoft;
        tctx.fillRect(0, 0, s * 0.5, s);
        tctx.fillRect(0, 0, s, s * 0.5);
      } else if (bg.type === 'grid') {
        tctx.strokeStyle = rgba;
        tctx.lineWidth = 1;
        tctx.beginPath();
        tctx.moveTo(s, 0); tctx.lineTo(0, 0); tctx.lineTo(0, s);
        tctx.stroke();
      } else if (bg.type === 'rule') {
        tctx.strokeStyle = rgba;
        tctx.lineWidth = 1.2;
        tctx.beginPath();
        tctx.moveTo(0, s - 0.5); tctx.lineTo(s, s - 0.5);
        tctx.stroke();
      }
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.translate(x, y);
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, w, h);
      }
    }
    ctx.restore();
  }

  // Canvas PNG出力用 背景模様描画（オブジェクトの下に描く）
  KAND.drawCardBgsOnCanvas = function (ctx, doc) {
    const cl = ensureLayout(doc);
    if (!cl.enabled) return;
    const m = KAND.getCardCellMetrics(doc);
    for (let r = 0; r < m.rows; r++) {
      for (let c = 0; c < m.cols; c++) {
        const bg = KAND.getEffectiveCardBg(doc, r, c);
        if (!bg || bg.type === 'none') continue;
        const x = m.mPx + c * (m.cellW + m.gPx);
        const y = m.mPx + r * (m.cellH + m.gPx);
        drawSingleCardBgOnCanvas(ctx, x, y, m.cellW, m.cellH, bg);
      }
    }
  };

  // 背景模様を<img>用PNG data URLとして焼き込み（PDFプリンタ・Ctrl+P完全対策）
  function updateCardBgImage(doc, fastPreview) {
    const imgEl = document.getElementById('cardBgImg');
    if (!imgEl) return;
    const cl = ensureLayout(doc);
    if (doc.meta.mode !== 'dtp' || !cl.enabled) {
      imgEl.hidden = true;
      imgEl.removeAttribute('src');
      return;
    }

    const ratio = fastPreview ? 1 : 2;
    if (focusState) {
      const bg = KAND.getEffectiveCardBg(doc, focusState.r, focusState.c);
      if (!bg || bg.type === 'none') {
        imgEl.hidden = true;
        imgEl.removeAttribute('src');
        return;
      }
      const cw = Math.max(10, Math.round(focusState.w));
      const ch = Math.max(10, Math.round(focusState.h));
      const canvas = document.createElement('canvas');
      canvas.width = cw * ratio;
      canvas.height = ch * ratio;
      const ctx = canvas.getContext('2d');
      ctx.scale(ratio, ratio);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
      drawSingleCardBgOnCanvas(ctx, 0, 0, cw, ch, bg);
      imgEl.src = canvas.toDataURL('image/png');
      imgEl.hidden = false;
      return;
    }

    const m = KAND.getCardCellMetrics(doc);
    let anyBg = false;
    for (let r = 0; r < m.rows && !anyBg; r++) {
      for (let c = 0; c < m.cols; c++) {
        if (KAND.getEffectiveCardBg(doc, r, c).type !== 'none') {
          anyBg = true;
          break;
        }
      }
    }
    if (!anyBg) {
      imgEl.hidden = true;
      imgEl.removeAttribute('src');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(m.p.w * ratio);
    canvas.height = Math.round(m.p.h * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, m.p.w, m.p.h);
    KAND.drawCardBgsOnCanvas(ctx, doc);
    imgEl.src = canvas.toDataURL('image/png');
    imgEl.hidden = false;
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

  // 背景模様（PNG <img>焼き込み）＋切り取り線オーバーレイ（SVG）描画
  // ※ 背景模様をSVG <pattern> ではなく高解像度<img>にすることで、
  //    Chrome/SafariのPDFプリンタで飾り文字影の枠内にしか出ない不具合を完全に解消
  KAND.renderCardOverlay = function (doc, fastPreview) {
    updateCardBgImage(doc, !!fastPreview);

    const svg = document.getElementById('cardGridOverlay');
    if (!svg) return;
    const cl = ensureLayout(doc);
    const isDtp = doc.meta.mode === 'dtp';
    if (!isDtp || !cl.enabled || focusState) {
      svg.setAttribute('hidden', '');
      svg.innerHTML = '';
      return;
    }

    const m = KAND.getCardCellMetrics(doc);
    svg.removeAttribute('hidden');
    svg.setAttribute('viewBox', '0 0 ' + m.p.w + ' ' + m.p.h);

    // 1) 印刷・画面共通の切り取り線（グレー点線のみ／隙間0は線が二重にならないよう単線描画）
    let cutHtml = '';
    if (m.gPx === 0) {
      const totalW = m.cellW * m.cols;
      const totalH = m.cellH * m.rows;
      cutHtml += '<rect class="card-cut-line" x="' + m.mPx.toFixed(1) + '" y="' + m.mPx.toFixed(1) +
        '" width="' + totalW.toFixed(1) + '" height="' + totalH.toFixed(1) +
        '" fill="none" stroke="#94a3b8" stroke-width="1" stroke-dasharray="5,4"/>';
      for (let c = 1; c < m.cols; c++) {
        const lx = m.mPx + c * m.cellW;
        cutHtml += '<line class="card-cut-line" x1="' + lx.toFixed(1) + '" y1="' + m.mPx.toFixed(1) +
          '" x2="' + lx.toFixed(1) + '" y2="' + (m.mPx + totalH).toFixed(1) +
          '" stroke="#94a3b8" stroke-width="1" stroke-dasharray="5,4"/>';
      }
      for (let r = 1; r < m.rows; r++) {
        const ly = m.mPx + r * m.cellH;
        cutHtml += '<line class="card-cut-line" x1="' + m.mPx.toFixed(1) + '" y1="' + ly.toFixed(1) +
          '" x2="' + (m.mPx + totalW).toFixed(1) + '" y2="' + ly.toFixed(1) +
          '" stroke="#94a3b8" stroke-width="1" stroke-dasharray="5,4"/>';
      }
    } else {
      for (let r = 0; r < m.rows; r++) {
        for (let c = 0; c < m.cols; c++) {
          const x = m.mPx + c * (m.cellW + m.gPx);
          const y = m.mPx + r * (m.cellH + m.gPx);
          cutHtml +=
            '<rect class="card-cut-line" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
            '" width="' + m.cellW.toFixed(1) + '" height="' + m.cellH.toFixed(1) +
            '" fill="none" stroke="#94a3b8" stroke-width="1" stroke-dasharray="5,4"/>';
        }
      }
    }

    // 2) 画面編集専用ガイド（印刷・PDFには一切出力しない）
    let uiHtml = '';
    for (let r = 0; r < m.rows; r++) {
      for (let c = 0; c < m.cols; c++) {
        const x = m.mPx + c * (m.cellW + m.gPx);
        const y = m.mPx + r * (m.cellH + m.gPx);
        const isMaster = r === 0 && c === 0;
        const idx = r * m.cols + c + 1;
        if (isMaster) {
          uiHtml +=
            '<rect class="card-ui-only" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
            '" width="' + m.cellW.toFixed(1) + '" height="' + m.cellH.toFixed(1) +
            '" fill="rgba(2,132,199,0.04)" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="6,3"/>';
        }
        uiHtml += '<text class="card-ui-only" x="' + (x + 6).toFixed(1) + '" y="' + (y + 15).toFixed(1) +
          '" font-size="11" font-weight="700" fill="' + (isMaster ? '#0284c7' : '#64748b') +
          '" opacity="0.85">' + (isMaster ? '① もとになる1枚（ダブルタップで編集）' : ('#' + idx)) + '</text>';
      }
    }

    svg.innerHTML =
      '<g class="card-cut-lines' + (cl.printCutLines === false ? ' no-print' : '') + '">' + cutHtml + '</g>' +
      '<g class="card-ui-only">' + uiHtml + '</g>';
  };

  // Canvas PNG出力用 切り取り線描画（隙間0は単線描画）
  KAND.drawCardCutLinesOnCanvas = function (ctx, doc) {
    const cl = ensureLayout(doc);
    if (!cl.enabled || cl.printCutLines === false) return;
    const m = KAND.getCardCellMetrics(doc);
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    if (m.gPx === 0) {
      const totalW = m.cellW * m.cols;
      const totalH = m.cellH * m.rows;
      ctx.strokeRect(m.mPx, m.mPx, totalW, totalH);
      for (let c = 1; c < m.cols; c++) {
        const lx = m.mPx + c * m.cellW;
        ctx.beginPath();
        ctx.moveTo(lx, m.mPx);
        ctx.lineTo(lx, m.mPx + totalH);
        ctx.stroke();
      }
      for (let r = 1; r < m.rows; r++) {
        const ly = m.mPx + r * m.cellH;
        ctx.beginPath();
        ctx.moveTo(m.mPx, ly);
        ctx.lineTo(m.mPx + totalW, ly);
        ctx.stroke();
      }
    } else {
      for (let r = 0; r < m.rows; r++) {
        for (let c = 0; c < m.cols; c++) {
          const x = m.mPx + c * (m.cellW + m.gPx);
          const y = m.mPx + r * (m.cellH + m.gPx);
          ctx.strokeRect(x, y, m.cellW, m.cellH);
        }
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
    const cl = ensureLayout(doc);
    const m = KAND.getCardCellMetrics(doc);
    const dx = c * (m.cellW + m.gPx);
    const dy = r * (m.cellH + m.gPx);
    const grpMap = {};
    let z = KAND.nextZIndex(doc);

    // ① の背景模様もそのままコピー
    if (cl.cellBgs['0_0']) {
      cl.cellBgs[r + '_' + c] = cloneBg(cl.cellBgs['0_0']);
    } else {
      delete cl.cellBgs[r + '_' + c];
    }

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
    const hasBg = KAND.getEffectiveCardBg(doc, 0, 0).type !== 'none';
    if (!masters.length && !hasBg) {
      _app.toast(KAND.getLang() === 'easy'
        ? 'まず①のワクの中にパーツか背景模様を入れてね'
        : 'まず①の枠の中にパーツか背景模様を設定してください');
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
    const bgDraft = cloneBg(cl.bgPattern);

    const presetBtns = PRESETS.map((pr) =>
      '<button type="button" class="sub-btn" data-cpre="' + pr.id + '">' + pr.label + '</button>'
    ).join('');

    _app.openModal({
      title: KAND.t('cardMakerTitle'),
      bodyHtml:
        '<div class="modal-tabs">' +
        '<button type="button" class="modal-tab is-active" data-cmtab="grid">枠の設定</button>' +
        '<button type="button" class="modal-tab" data-cmtab="bg">背景模様</button>' +
        '</div>' +
        '<div class="modal-tab-panel" data-cmpanel="grid">' +
        '<p class="sub-hint" style="margin-top:0;">枠を作ったら、<strong>編集したいカードをダブルクリック（ダブルタップ）</strong>すると1枚だけ大きく開いて編集できます。</p>' +
        '<div class="field"><label>プリセット</label><div class="sub-row">' + presetBtns + '</div></div>' +
        '<div class="field-grid-2">' +
        '<div class="field"><label for="cmCols">列</label><input type="number" id="cmCols" min="1" max="5" value="' + cl.cols + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '<div class="field"><label for="cmRows">行</label><input type="number" id="cmRows" min="1" max="6" value="' + cl.rows + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '<div class="field"><label for="cmGap">すき間 (mm)</label><input type="number" id="cmGap" min="0" max="20" value="' + cl.gapMm + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '<div class="field"><label for="cmMargin">外余白 (mm)</label><input type="number" id="cmMargin" min="0" max="30" value="' + cl.marginMm + '" style="width:100%;height:38px;padding:0 10px;border:1px solid #94a3b8;border-radius:5px;font-size:16px;"></div>' +
        '</div>' +
        '<label style="display:flex;align-items:center;gap:6px;font-weight:700;"><input type="checkbox" id="cmPrint" ' + (cl.printCutLines !== false ? 'checked' : '') + '> 印刷・画像出力にも切り取り線を入れる</label>' +
        '<div id="cmPrev" class="tbl-preview-grid" style="margin-top:10px;"></div>' +
        '</div>' +
        '<div class="modal-tab-panel" data-cmpanel="bg" hidden>' +
        '<div id="cmBgPreview" class="cpat-preview-card"><span>カードの背景見本</span></div>' +
        KAND.buildCardBgControlsHtml('cmBg', bgDraft, { compact: false }) +
        '<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;margin-top:10px;"><input type="checkbox" id="cmResetCells"> 個別に設定済みのカードにも上書きする</label>' +
        '<p class="sub-hint" style="margin:6px 0 0;">※ 1枚ごとの背景模様は、カードをダブルタップして開いた画面の右パネルから個別に変更できます。</p>' +
        '</div>',
      footerHtml:
        (cl.enabled ? '<button type="button" class="btn btn-danger" id="cmOff">' + KAND.t('cardClose') + '</button>' : '') +
        '<button type="button" class="btn" id="cmCancel">' + KAND.t('cancel') + '</button>' +
        '<button type="button" class="btn btn-primary" id="cmApply">保存して反映</button>',
      onMount: (body, footer, close) => {
        const colsEl = body.querySelector('#cmCols');
        const rowsEl = body.querySelector('#cmRows');
        const gapEl = body.querySelector('#cmGap');
        const marginEl = body.querySelector('#cmMargin');
        const printEl = body.querySelector('#cmPrint');
        const prev = body.querySelector('#cmPrev');
        const bgPrev = body.querySelector('#cmBgPreview');
        const resetCellsEl = body.querySelector('#cmResetCells');

        // タブ切替
        body.querySelectorAll('[data-cmtab]').forEach((t) => {
          t.onclick = () => {
            const target = t.getAttribute('data-cmtab');
            body.querySelectorAll('[data-cmtab]').forEach((x) => x.classList.toggle('is-active', x === t));
            body.querySelectorAll('[data-cmpanel]').forEach((p) => {
              p.hidden = p.getAttribute('data-cmpanel') !== target;
            });
          };
        });

        const refreshBgPreview = () => {
          if (!bgPrev) return;
          if (bgDraft.type === 'none') {
            bgPrev.innerHTML = '<span>カードの背景見本（なし）</span>';
            bgPrev.style.background = '#fff';
            return;
          }
          const defs = [];
          const inner = buildSvgCellBg(0, 0, 280, 90, bgDraft, 'cm_prev_pat', defs);
          bgPrev.innerHTML =
            '<svg viewBox="0 0 280 90" preserveAspectRatio="none" class="cpat-prev-svg">' +
            (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + inner +
            '</svg><span>カードの背景見本</span>';
        };

        KAND.bindCardBgControls(body, 'cmBg', bgDraft, () => refreshBgPreview());
        refreshBgPreview();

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
          cl.bgPattern = cloneBg(bgDraft);
          if (resetCellsEl && resetCellsEl.checked) {
            cl.cellBgs = {};
          }
          if (doc.meta.mode !== 'dtp') _app.setMode('dtp');
          KAND.renderCardOverlay(doc);
          KAND.refreshSubPalette();
          _app.pushHistory();
          _app.scheduleAutoSave();
          _app.toast(cl.cols + '×' + cl.rows + ' のカード設定を反映しました！');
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
