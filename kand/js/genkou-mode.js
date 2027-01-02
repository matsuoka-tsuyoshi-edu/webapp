/* ============================================================
 * KAND genkou-mode.js — 原稿用紙編集モード (v0.3.0)
 * 400字詰め（20×20・中央魚尾付き）/ 200字詰め（10×20）
 * 入力は横書き → 表示は縦書き原稿用紙（禁則ぶら下げ・題名3マス下げ・名前下揃え）
 * SVGレンダリング（画面 & A4横ベクター印刷）＋ Canvas PNG出力
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  const ROWS = 20;
  const GRID_COLORS = {
    green: { stroke: '#15803d', soft: '#86efac', bg: '#ffffff' },
    brown: { stroke: '#9a3412', soft: '#fdba74', bg: '#fffaf5' },
    gray:  { stroke: '#475569', soft: '#cbd5e1', bg: '#ffffff' }
  };

  // 禁則（行頭禁則 → 前のマスにぶら下げ）
  const NO_START = new Set([
    '、', '。', '，', '．', '！', '？', '!', '?', '」', '』', '）', '】', '〉', '》', '］',
    'っ', 'ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'ゎ',
    'ッ', 'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ', 'ヮ', 'ー', '…', '・'
  ]);
  const PUNCT_CORNER = new Set(['、', '。', '，', '．']);
  const SMALL_KANA = new Set([
    'っ', 'ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'ゎ',
    'ッ', 'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ', 'ヮ'
  ]);
  const ROTATE_CHARS = new Set([
    'ー', '−', '―', '…', '（', '）', '「', '」', '『', '』', '【', '】',
    '〈', '〉', '《', '》', '［', '］', '〜', '～', '－', '-', '='
  ]);

  let _app = null;
  let lastPageCount = 1;
  let inputTimer = null;

  function ensureGenkouData(doc) {
    if (!doc.genkou) {
      doc.genkou = KAND.createDefaultGenkou();
    }
    return doc.genkou;
  }

  // 文字列を原稿用紙ページ配列へレイアウト（col=0..cols-1, row=0..ROWS-1）
  // 返り値: Array<Array<{ ch, col, row, hang }>>
  function layoutGenkou(gk) {
    const colsPerPage = Number(gk.size) === 200 ? 10 : 20;
    const pages = [[]];
    let pageIdx = 0;
    let col = 0;
    let row = 0;

    const pushChar = (ch, c, r, hang) => {
      if (!pages[pageIdx]) pages[pageIdx] = [];
      pages[pageIdx].push({ ch: ch, col: c, row: r, hang: !!hang });
    };

    const nextCol = () => {
      row = 0;
      col += 1;
      if (col >= colsPerPage) {
        col = 0;
        pageIdx += 1;
        pages.push([]);
      }
    };

    // 題名・名前の自動配置
    if (gk.autoHeader) {
      const titleChars = Array.from(String(gk.title || '').trim());
      if (titleChars.length > 0) {
        let r = 3; // 題名は3マス下げ
        for (const ch of titleChars) {
          if (r >= ROWS) break;
          pushChar(ch, col, r, false);
          r += 1;
        }
        nextCol();
      }
      const authorChars = Array.from(String(gk.author || '').trim());
      if (authorChars.length > 0) {
        // 下から1マス空けて下揃え
        const startR = Math.max(0, ROWS - 1 - authorChars.length);
        let r = startR;
        for (const ch of authorChars) {
          if (r >= ROWS) break;
          pushChar(ch, col, r, false);
          r += 1;
        }
        nextCol();
      }
    }

    // 本文流し込み
    const paras = String(gk.body || '').replace(/\r\n/g, '\n').split('\n');
    paras.forEach((para, pi) => {
      const chars = Array.from(para);
      if (chars.length === 0) {
        if (pi < paras.length - 1) nextCol();
        return;
      }
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (row === 0 && gk.kinsoku !== false && NO_START.has(ch) && i > 0) {
          // 前の列の最終マスにぶら下げ（または句読点は前マスの右下隅）
          const prevCol = col > 0 ? col - 1 : colsPerPage - 1;
          const prevPage = col > 0 ? pageIdx : Math.max(0, pageIdx - 1);
          if (!pages[prevPage]) pages[prevPage] = [];
          pages[prevPage].push({ ch: ch, col: prevCol, row: ROWS - 1, hang: true });
          continue;
        }
        pushChar(ch, col, row, false);
        row += 1;
        if (row >= ROWS) {
          nextCol();
        }
      }
      if (pi < paras.length - 1) nextCol();
    });

    // 末尾の完全空ページが2枚目以降なら除去
    while (pages.length > 1 && pages[pages.length - 1].length === 0) {
      pages.pop();
    }
    return { pages, colsPerPage };
  }

  // 原稿用紙1ページの幾何計算（A4横 297×210mm を 1123×794 px 基準）
  function getSheetGeometry(colsPerPage) {
    const W = 1123;
    const H = 794;
    const padX = colsPerPage === 20 ? 52 : 120;
    const padY = 58;
    const centerGap = colsPerPage === 20 ? 46 : 0; // 400字は中央に折り目（魚尾）スペース
    const availW = W - padX * 2 - centerGap;
    const availH = H - padY * 2;
    const cellH = availH / ROWS;
    const cellW = Math.min(availW / colsPerPage, cellH * 1.12);
    const gridTotalW = cellW * colsPerPage + centerGap;
    const startX = (W - gridTotalW) / 2;
    const startY = (H - cellH * ROWS) / 2;

    // 右から左へ列番号 c (0..colsPerPage-1) を X座標に変換
    const colToX = (c) => {
      const rightEdge = startX + gridTotalW;
      if (colsPerPage === 20 && c >= 10) {
        return rightEdge - (c + 1) * cellW - centerGap;
      }
      return rightEdge - (c + 1) * cellW;
    };

    return { W, H, cellW, cellH, startX, startY, gridTotalW, centerGap, colToX };
  }

  // SVG 1ページ生成
  function buildGenkouPageSvg(gk, cells, colsPerPage, pageNum, totalPages) {
    const pal = GRID_COLORS[gk.gridColor] || GRID_COLORS.green;
    const g = getSheetGeometry(colsPerPage);
    const fi = KAND.getFontInfo ? KAND.getFontInfo(gk.fontFamily || 'mincho') : null;
    const fontCss = fi ? fi.css : '"Hiragino Mincho ProN","Yu Mincho",serif';
    const showGrid = gk.printGrid !== false;

    let gridSvg = '';
    if (showGrid) {
      // 外枠
      gridSvg += '<rect x="' + (g.startX - 8) + '" y="' + (g.startY - 8) + '" width="' + (g.gridTotalW + 16) +
        '" height="' + (g.cellH * ROWS + 16) + '" fill="none" stroke="' + pal.stroke + '" stroke-width="2"/>';

      // 各マス
      for (let c = 0; c < colsPerPage; c++) {
        const cx = g.colToX(c);
        for (let r = 0; r < ROWS; r++) {
          const cy = g.startY + r * g.cellH;
          gridSvg += '<rect x="' + cx.toFixed(1) + '" y="' + cy.toFixed(1) +
            '" width="' + g.cellW.toFixed(1) + '" height="' + g.cellH.toFixed(1) +
            '" fill="none" stroke="' + pal.stroke + '" stroke-width="0.9"/>';
        }
      }

      // 400字の中央「魚尾（ぎょび）」装飾
      if (colsPerPage === 20) {
        const midX = g.startX + 10 * g.cellW + g.centerGap / 2;
        const topY = g.startY + 4;
        const botY = g.startY + g.cellH * ROWS - 4;
        const centerY = g.startY + g.cellH * 10;
        gridSvg +=
          '<line x1="' + midX + '" y1="' + g.startY + '" x2="' + midX + '" y2="' + (g.startY + g.cellH * ROWS) +
          '" stroke="' + pal.soft + '" stroke-width="1"/>' +
          '<path d="M' + (midX - 9) + ',' + (topY + 14) + ' L' + (midX + 9) + ',' + (topY + 14) +
          ' L' + (midX + 9) + ',' + (topY + 42) + ' L' + midX + ',' + (topY + 30) + ' L' + (midX - 9) + ',' + (topY + 42) + ' Z" fill="' + pal.stroke + '" opacity="0.85"/>' +
          '<path d="M' + (midX - 9) + ',' + (botY - 14) + ' L' + (midX + 9) + ',' + (botY - 14) +
          ' L' + (midX + 9) + ',' + (botY - 42) + ' L' + midX + ',' + (botY - 30) + ' L' + (midX - 9) + ',' + (botY - 42) + ' Z" fill="' + pal.stroke + '" opacity="0.85"/>' +
          '<rect x="' + (midX - 6) + '" y="' + (centerY - 22) + '" width="12" height="44" fill="' + pal.bg + '" stroke="' + pal.stroke + '" stroke-width="1"/>';
      }

      // 下部ページ番号・仕様表記
      gridSvg += '<text x="' + g.startX + '" y="' + (g.H - 18) + '" font-size="12" fill="' + pal.stroke +
        '" font-family="sans-serif" opacity="0.85">KAND 原稿用紙 ' + (colsPerPage * ROWS) + '字詰め（' + colsPerPage + '×' + ROWS + '）</text>' +
        '<text x="' + (g.startX + g.gridTotalW) + '" y="' + (g.H - 18) + '" text-anchor="end" font-size="12" fill="' + pal.stroke +
        '" font-family="sans-serif" opacity="0.85">' + pageNum + ' / ' + totalPages + '</text>';
    }

    // 文字描画
    const baseFs = Math.min(g.cellW, g.cellH) * 0.72;
    let textSvg = '';
    for (const item of cells) {
      const ch = item.ch;
      if (ch === ' ' || ch === '　') continue;
      const cx = g.colToX(item.col) + g.cellW / 2;
      const cy = g.startY + item.row * g.cellH + g.cellH / 2;
      let x = cx;
      let y = cy;
      let fs = baseFs;
      let transform = '';

      if (item.hang) {
        fs = baseFs * 0.62;
        x = cx + g.cellW * 0.28;
        y = cy + g.cellH * 0.42;
      } else if (PUNCT_CORNER.has(ch)) {
        x = cx + g.cellW * 0.26;
        y = cy - g.cellH * 0.26;
      } else if (SMALL_KANA.has(ch)) {
        fs = baseFs * 0.8;
        x = cx + g.cellW * 0.1;
        y = cy - g.cellH * 0.08;
      }
      if (ROTATE_CHARS.has(ch)) {
        transform = ' transform="rotate(90 ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"';
      }

      textSvg += '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + fs.toFixed(1) +
        '" font-family=\'' + KAND.escapeHtml(fontCss) + '\' fill="#111827" text-anchor="middle" dominant-baseline="central"' +
        transform + '>' + KAND.escapeHtml(ch) + '</text>';
    }

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + g.W + ' ' + g.H + '">' +
      '<rect width="' + g.W + '" height="' + g.H + '" fill="' + (showGrid ? pal.bg : '#ffffff') + '"/>' +
      gridSvg + textSvg + '</svg>';
  }

  // Canvas 2D 高解像度PNG出力（1枚目を共有）
  KAND.renderGenkouToPngBlob = async function (doc, pixelRatio) {
    pixelRatio = pixelRatio || 2;
    const gk = ensureGenkouData(doc);
    const { pages, colsPerPage } = layoutGenkou(gk);
    const svgStr = buildGenkouPageSvg(gk, pages[0] || [], colsPerPage, 1, pages.length);
    const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 1123 * pixelRatio;
        canvas.height = 794 * pixelRatio;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('PNG変換に失敗しました'));
        }, 'image/png');
      };
      img.onerror = () => reject(new Error('原稿用紙SVGの描画に失敗しました'));
      img.src = svgUrl;
    });
  };

  KAND.renderGenkouMode = function (doc) {
    const gk = ensureGenkouData(doc);
    const container = document.getElementById('genkouPages');
    if (!container) return;

    // 入力欄同期
    const setVal = (id, v) => { const el = document.getElementById(id); if (el && el.value !== String(v)) el.value = v; };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
    setVal('gkTitle', gk.title || '');
    setVal('gkAuthor', gk.author || '');
    setVal('gkBody', gk.body || '');
    setVal('gkSize', String(gk.size || 400));
    setVal('gkColor', gk.gridColor || 'green');
    setVal('gkFont', gk.fontFamily || 'mincho');
    setChk('gkKinsoku', gk.kinsoku !== false);
    setChk('gkAutoHeader', gk.autoHeader !== false);
    setChk('gkPrintGrid', gk.printGrid !== false);

    const { pages, colsPerPage } = layoutGenkou(gk);
    lastPageCount = pages.length;

    let html = '';
    pages.forEach((cells, idx) => {
      const pNum = idx + 1;
      html +=
        '<div class="genkou-sheet-wrap">' +
        '<div class="genkou-sheet-label">' + pNum + KAND.t('genkouPageUnit') + ' / 全' + pages.length + '枚</div>' +
        '<div class="genkou-sheet">' + buildGenkouPageSvg(gk, cells, colsPerPage, pNum, pages.length) + '</div>' +
        '</div>';
    });
    container.innerHTML = html;
  };

  KAND.getGenkouCharCount = function (doc) {
    const gk = ensureGenkouData(doc);
    const body = String(gk.body || '').replace(/[\s\u3000\r\n]/g, '').length;
    return { chars: body, pages: lastPageCount };
  };

  KAND.initGenkouMode = function (app) {
    _app = app;
    const ws = document.getElementById('genkouWorkspace');
    if (!ws) return;
    ws.dataset.gtab = 'edit';

    // スマホ用 入力 / 原稿用紙 タブ
    ws.querySelectorAll('.genkou-mtab[data-gtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.gtab;
        ws.dataset.gtab = t;
        ws.querySelectorAll('.genkou-mtab').forEach((b) => b.classList.toggle('is-active', b.dataset.gtab === t));
      });
    });

    const sync = (pushHist) => {
      const gk = ensureGenkouData(_app.doc);
      gk.title = document.getElementById('gkTitle').value;
      gk.author = document.getElementById('gkAuthor').value;
      gk.body = document.getElementById('gkBody').value;
      gk.size = Number(document.getElementById('gkSize').value) === 200 ? 200 : 400;
      gk.gridColor = document.getElementById('gkColor').value || 'green';
      gk.fontFamily = document.getElementById('gkFont').value || 'mincho';
      gk.kinsoku = document.getElementById('gkKinsoku').checked;
      gk.autoHeader = document.getElementById('gkAutoHeader').checked;
      gk.printGrid = document.getElementById('gkPrintGrid').checked;
      KAND.renderGenkouMode(_app.doc);
      _app.updateCounts();
      _app.scheduleAutoSave();
      if (pushHist) {
        _app.pushHistory();
      } else {
        clearTimeout(inputTimer);
        inputTimer = setTimeout(() => _app.pushHistory(), 600);
      }
    };

    ['gkTitle', 'gkAuthor', 'gkBody'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => sync(false));
    });
    ['gkSize', 'gkColor', 'gkFont', 'gkKinsoku', 'gkAutoHeader', 'gkPrintGrid'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => sync(true));
    });

    // ワープロから取り込み
    const btnFromWord = document.getElementById('btnGkFromWord');
    if (btnFromWord) {
      btnFromWord.addEventListener('click', () => {
        const ed = document.getElementById('wordEditor');
        const txt = ed ? (ed.innerText || '').trim() : '';
        if (!txt) {
          _app.toast(KAND.t('toastNeedText'));
          return;
        }
        const gk = ensureGenkouData(_app.doc);
        if (_app.doc.meta && _app.doc.meta.title) gk.title = _app.doc.meta.title;
        gk.body = txt;
        KAND.renderGenkouMode(_app.doc);
        _app.updateCounts();
        _app.scheduleAutoSave();
        _app.pushHistory();
        _app.toast(KAND.getLang() === 'easy' ? 'ワープロからとりこみました' : 'ワープロから取り込みました');
      });
    }
  };
})(window);
