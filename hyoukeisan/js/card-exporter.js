/**
 * 発表カード・提出物出力モジュール（PNG画像 / PDFファイル / プレビュー生成）
 * - ロイロノート・AirDrop・ファイル保存向けの画像(PNG)およびPDF直接書き出しに対応
 * - ゼロ依存 Pure JS で高解像度 Canvas 描画 + PDF 1.4 (/DCTDecode) 生成
 */
(function (global) {
  'use strict';

  const { colToLetter } = global.FormulaEngine;

  /**
   * シートの使用済み範囲（値または背景/枠線がある最大列・最大行）を算出
   */
  function getUsedBounds(sheet) {
    let maxC = 0;
    let maxR = 0;
    let hasAny = false;
    for (const [key, cell] of Object.entries(sheet.cells || {})) {
      if (!cell) continue;
      const hasVal = cell.raw !== '' && cell.raw !== undefined && cell.raw !== null;
      const hasStyle = Boolean(cell.style?.bg || cell.style?.border);
      if (hasVal || hasStyle) {
        const [c, r] = key.split(',').map(Number);
        maxC = Math.max(maxC, c);
        maxR = Math.max(maxR, r);
        hasAny = true;
      }
    }
    if (!hasAny) {
      return { maxC: 4, maxR: 7, hasAny: false };
    }
    return { maxC: Math.min(maxC, 49), maxR: Math.min(maxR, 200), hasAny: true };
  }

  function loadImageFromSvg(svgString) {
    return new Promise((resolve, reject) => {
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  }

  /**
   * 表とグラフを1枚の高解像度 Canvas に描画する
   */
  async function renderResultCanvas(sheet, formatDisplayFn, chartSvgString, options = {}) {
    const {
      title = '',
      showNameBox = false,
      includeDefaultGrid = true,
      includeHeaders = false,
      includeChart = true,
      orientation = 'portrait'
    } = options;

    const bounds = getUsedBounds(sheet);
    const padX = 36;
    const padY = 32;
    const baseRowH = 30;
    const headerRowH = 28;
    const rowHeaderW = includeHeaders ? 42 : 0;

    const colWidths = [];
    let tableNaturalW = rowHeaderW;
    for (let c = 0; c <= bounds.maxC; c++) {
      const w = (sheet.colWidths && sheet.colWidths[c]) || 96;
      colWidths.push(w);
      tableNaturalW += w;
    }

    const rowHeights = [];
    const rowOffsets = [0];
    for (let r = 0; r <= bounds.maxR; r++) {
      let maxFs = 13;
      for (let c = 0; c <= bounds.maxC; c++) {
        const fs = sheet.cells[`${c},${r}`]?.style?.fontSize;
        if (fs && fs > maxFs) maxFs = fs;
      }
      const rh = Math.max(baseRowH, maxFs + 12);
      rowHeights.push(rh);
      rowOffsets.push(rowOffsets[r] + rh);
    }

    const tableNaturalH = (includeHeaders ? headerRowH : 0) + rowOffsets[bounds.maxR + 1];

    // 基準幅（縦向きは900px以上、横向きは1200px以上をベースに表が収まるよう調整）
    const baseMinW = orientation === 'landscape' ? 1120 : 820;
    const contentW = Math.max(baseMinW, tableNaturalW);
    const canvasW = contentW + padX * 2;

    const hasHeaderBlock = Boolean((title && title.trim() !== '') || showNameBox);
    const headerBlockH = hasHeaderBlock ? 56 : 0;

    let chartImg = null;
    let chartDrawW = 0;
    let chartDrawH = 0;
    if (includeChart && chartSvgString) {
      try {
        chartImg = await loadImageFromSvg(chartSvgString);
        chartDrawW = Math.min(contentW, 760);
        chartDrawH = Math.round(chartDrawW * (380 / 600));
      } catch (_) {
        chartImg = null;
      }
    }

    const chartGap = chartImg ? 26 : 0;
    const canvasH = padY * 2 + headerBlockH + tableNaturalH + chartGap + chartDrawH;

    const dpr = 2; // Retina高精細出力
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(canvasW * dpr);
    canvas.height = Math.round(canvasH * dpr);

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // 白背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    let curY = padY;
    const fontFamily = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", sans-serif';

    // タイトル・氏名ヘッダー
    if (hasHeaderBlock) {
      if (title && title.trim() !== '') {
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 22px ${fontFamily}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(title.trim(), padX, curY + 18);
      }
      if (showNameBox) {
        ctx.fillStyle = '#334155';
        ctx.font = `600 14px ${fontFamily}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('年　　組　　番　氏名：＿＿＿＿＿＿＿＿＿＿', canvasW - padX, curY + 20);
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, curY + 42);
      ctx.lineTo(canvasW - padX, curY + 42);
      ctx.stroke();
      curY += headerBlockH;
    }

    // テーブル領域描画
    const tableX = padX;
    const tableY = curY;

    // 列・行見出し (A, B... / 1, 2...)
    if (includeHeaders) {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(tableX, tableY, tableNaturalW, headerRowH);
      ctx.fillRect(tableX, tableY, rowHeaderW, tableNaturalH);

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.strokeRect(tableX + 0.5, tableY + 0.5, rowHeaderW, headerRowH);

      let cx = tableX + rowHeaderW;
      ctx.font = `700 13px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let c = 0; c <= bounds.maxC; c++) {
        const w = colWidths[c];
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(cx, tableY, w, headerRowH);
        ctx.strokeStyle = '#94a3b8';
        ctx.strokeRect(cx + 0.5, tableY + 0.5, w, headerRowH);
        ctx.fillStyle = '#334155';
        ctx.fillText(colToLetter(c), cx + w / 2, tableY + headerRowH / 2);
        cx += w;
      }

      for (let r = 0; r <= bounds.maxR; r++) {
        const rh = rowHeights[r];
        const ry = tableY + headerRowH + rowOffsets[r];
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(tableX, ry, rowHeaderW, rh);
        ctx.strokeStyle = '#94a3b8';
        ctx.strokeRect(tableX + 0.5, ry + 0.5, rowHeaderW, rh);
        ctx.fillStyle = '#334155';
        ctx.fillText(String(r + 1), tableX + rowHeaderW / 2, ry + rh / 2);
      }
    }

    const cellsOriginX = tableX + rowHeaderW;
    const cellsOriginY = tableY + (includeHeaders ? headerRowH : 0);

    // 1) 背景色とデフォルト格子線
    for (let r = 0; r <= bounds.maxR; r++) {
      let cx = cellsOriginX;
      const rh = rowHeights[r];
      const ry = cellsOriginY + rowOffsets[r];
      for (let c = 0; c <= bounds.maxC; c++) {
        const w = colWidths[c];
        const cell = sheet.cells[`${c},${r}`];
        if (cell?.style?.bg) {
          ctx.fillStyle = cell.style.bg;
          ctx.fillRect(cx, ry, w, rh);
        }
        if (includeDefaultGrid) {
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx + 0.5, ry + 0.5, w, rh);
        }
        cx += w;
      }
    }

    // 2) セルの文字データ
    for (let r = 0; r <= bounds.maxR; r++) {
      let cx = cellsOriginX;
      const rh = rowHeights[r];
      const ry = cellsOriginY + rowOffsets[r];
      for (let c = 0; c <= bounds.maxC; c++) {
        const w = colWidths[c];
        const cell = sheet.cells[`${c},${r}`];
        if (cell) {
          const text = formatDisplayFn(cell);
          if (text !== '') {
            const st = cell.style || {};
            const fs = st.fontSize || 13;
            const align = st.align || (typeof cell.value === 'number' ? 'right' : 'left');
            ctx.save();
            ctx.beginPath();
            ctx.rect(cx + 2, ry + 1, w - 4, rh - 2);
            ctx.clip();
            ctx.fillStyle = st.color || '#0f172a';
            ctx.font = `${st.bold ? '700' : '400'} ${fs}px ${fontFamily}`;
            ctx.textBaseline = 'middle';
            let tx = cx + 6;
            if (align === 'center') {
              ctx.textAlign = 'center';
              tx = cx + w / 2;
            } else if (align === 'right') {
              ctx.textAlign = 'right';
              tx = cx + w - 6;
            } else {
              ctx.textAlign = 'left';
            }
            ctx.fillText(text, tx, ry + rh / 2);
            ctx.restore();
          }
        }
        cx += w;
      }
    }

    // 3) ユーザー指定の枠線（隙間ゼロで最後に上から描画）
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.4;
    for (let r = 0; r <= bounds.maxR; r++) {
      let cx = cellsOriginX;
      const rh = rowHeights[r];
      const ry = cellsOriginY + rowOffsets[r];
      for (let c = 0; c <= bounds.maxC; c++) {
        const w = colWidths[c];
        const cell = sheet.cells[`${c},${r}`];
        if (cell?.style?.border) {
          ctx.strokeRect(cx + 0.5, ry + 0.5, w, rh);
        }
        cx += w;
      }
    }

    curY += tableNaturalH;

    // グラフ描画
    if (chartImg) {
      curY += chartGap;
      const chartX = padX + (contentW - chartDrawW) / 2;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.strokeRect(chartX - 4, curY - 4, chartDrawW + 8, chartDrawH + 8);
      ctx.drawImage(chartImg, chartX, curY, chartDrawW, chartDrawH);
    }

    return canvas;
  }

  function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG画像の生成に失敗しました'));
      }, 'image/png');
    });
  }

  /**
   * Canvas から標準 PDF 1.4 (A4縦/横) の Blob をゼロ依存で構築する
   */
  function canvasToPdfBlob(canvas, orientation = 'portrait') {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    const base64 = dataUrl.split(',')[1];
    const binStr = atob(base64);
    const jpegBytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      jpegBytes[i] = binStr.charCodeAt(i);
    }

    const pageW = orientation === 'landscape' ? 841.89 : 595.28;
    const pageH = orientation === 'landscape' ? 595.28 : 841.89;
    const margin = 24;
    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;

    const scale = Math.min(availW / canvas.width, availH / canvas.height);
    const drawW = (canvas.width * scale).toFixed(2);
    const drawH = (canvas.height * scale).toFixed(2);
    const drawX = ((pageW - Number(drawW)) / 2).toFixed(2);
    const drawY = (pageH - margin - Number(drawH)).toFixed(2);

    const enc = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let byteLen = 0;

    function pushBytes(u8) {
      parts.push(u8);
      byteLen += u8.length;
    }

    function pushStr(s) {
      pushBytes(enc.encode(s));
    }

    function startObj(id) {
      offsets[id] = byteLen;
      pushStr(`${id} 0 obj\n`);
    }

    pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    startObj(1);
    pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    startObj(2);
    pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    startObj(3);
    pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

    startObj(4);
    pushStr(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const contentStream = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
    startObj(5);
    pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

    const xrefPos = byteLen;
    pushStr(`xref\n0 6\n0000000000 65535 f \n`);
    for (let i = 1; i <= 5; i++) {
      pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

    return new Blob(parts, { type: 'application/pdf' });
  }

  global.CardExporter = {
    getUsedBounds,
    renderResultCanvas,
    canvasToPngBlob,
    canvasToPdfBlob
  };
})(window);
