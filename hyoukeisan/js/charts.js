/**
 * 純JS SVGグラフ描画・PNG書き出しエンジン
 * - 縦棒グラフ / 横棒グラフ / 折れ線グラフ / 円グラフ
 * - カラーユニバーサルデザイン（CUD）配慮パレット
 * - PDF印刷でも高精細なSVG出力＋PNG画像書き出し対応
 */
(function (global) {
  'use strict';

  const PALETTES = {
    cud: {
      name: '見やすい色（CUD）',
      colors: ['#0072B2', '#E69F00', '#009E73', '#D55E00', '#CC79A7', '#56B4E9', '#F0E442', '#332288']
    },
    vivid: {
      name: 'あざやか',
      colors: ['#2563EB', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#06B6D4', '#EC4899', '#84CC16']
    },
    pastel: {
      name: 'やわらか',
      colors: ['#60A5FA', '#FBBF24', '#34D399', '#F87171', '#A78BFA', '#2DD4BF', '#F472B6', '#A3E635']
    }
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatChartNumber(num) {
    if (!Number.isFinite(num)) return '0';
    if (Math.abs(num) >= 1000) {
      return Number(num.toFixed(1)).toLocaleString('ja-JP');
    }
    return Number(num.toFixed(2)).toString();
  }

  /**
   * 選択範囲からグラフ用データ（項目ラベル＋系列データ）を自動抽出する
   */
  function extractChartData(sheet, range) {
    const minC = Math.min(range.c1, range.c2);
    const maxC = Math.max(range.c1, range.c2);
    const minR = Math.min(range.r1, range.r2);
    const maxR = Math.max(range.r1, range.r2);

    const getVal = (c, r) => {
      const cell = sheet.cells[`${c},${r}`];
      if (!cell || cell.raw === '' || cell.raw === undefined) return '';
      return cell.value !== undefined && cell.value !== '' ? cell.value : cell.raw;
    };

    const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

    const rowCount = maxR - minR + 1;
    const colCount = maxC - minC + 1;

    // 1行目がすべて文字列（または数値でない見出し）ならヘッダー行とみなす
    let hasHeaderRow = false;
    if (rowCount >= 2) {
      let nonNumCount = 0;
      let nonEmptyCount = 0;
      for (let c = minC; c <= maxC; c++) {
        const v = getVal(c, minR);
        if (v !== '') {
          nonEmptyCount++;
          if (!isNum(v)) nonNumCount++;
        }
      }
      if (nonEmptyCount > 0 && nonNumCount === nonEmptyCount) {
        hasHeaderRow = true;
      } else if (colCount >= 2 && !isNum(getVal(minC + 1, minR))) {
        hasHeaderRow = true;
      }
    }

    // 1列目が文字列中心ならカテゴリ列とみなす
    let hasLabelCol = false;
    const dataStartRow = hasHeaderRow ? minR + 1 : minR;
    if (colCount >= 2) {
      let labelNonNum = 0;
      let totalRows = 0;
      for (let r = dataStartRow; r <= maxR; r++) {
        const v = getVal(minC, r);
        if (v !== '') {
          totalRows++;
          if (!isNum(v)) labelNonNum++;
        }
      }
      if (totalRows > 0 && labelNonNum >= Math.ceil(totalRows / 2)) {
        hasLabelCol = true;
      }
    }

    const dataStartCol = hasLabelCol ? minC + 1 : minC;
    const labels = [];
    for (let r = dataStartRow; r <= maxR; r++) {
      if (hasLabelCol) {
        const lbl = getVal(minC, r);
        labels.push(lbl !== '' ? String(lbl) : `項目${r - dataStartRow + 1}`);
      } else {
        labels.push(`${r - dataStartRow + 1}`);
      }
    }

    const series = [];
    for (let c = dataStartCol; c <= maxC; c++) {
      const name = hasHeaderRow
        ? String(getVal(c, minR) || `データ${c - dataStartCol + 1}`)
        : `${global.FormulaEngine.colToLetter(c)}列`;
      const values = [];
      for (let r = dataStartRow; r <= maxR; r++) {
        const v = getVal(c, r);
        values.push(isNum(v) ? v : 0);
      }
      series.push({ name, values });
    }

    return { labels, series };
  }

  /**
   * きれいな目盛り間隔を計算する
   */
  function calcNiceScale(minVal, maxVal, tickCount = 5) {
    let min = Math.min(0, minVal);
    let max = Math.max(0, maxVal);
    if (min === max) {
      max = min + 10;
    }
    const range = max - min;
    const roughStep = range / tickCount;
    const pow10 = 10 ** Math.floor(Math.log10(roughStep));
    const norm = roughStep / pow10;
    let niceNorm = 10;
    if (norm <= 1) niceNorm = 1;
    else if (norm <= 2) niceNorm = 2;
    else if (norm <= 5) niceNorm = 5;
    const step = niceNorm * pow10;
    const niceMin = Math.floor(min / step) * step;
    const niceMax = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
      ticks.push(Number(v.toPrecision(10)));
    }
    return { min: niceMin, max: niceMax, step, ticks };
  }

  /**
   * グラフ設定から SVG 文字列を生成する
   */
  function renderChartSvg(config, data, width = 600, height = 380) {
    const palette = (PALETTES[config.palette] || PALETTES.cud).colors;
    const title = config.title || 'グラフ';
    const showValues = config.showValues !== false;
    const showLegend = config.showLegend !== false;
    const fScale = Math.max(0.8, Math.min(2.0, Number(config.fontScale) || 1));
    const titleFs = Math.round(16 * fScale);

    const svgParts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%" style="font-family: 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif; background: #ffffff;">`
    ];

    // タイトル
    svgParts.push(
      `<text x="${width / 2}" y="${Math.round(16 + titleFs * 0.9)}" text-anchor="middle" font-size="${titleFs}" font-weight="700" fill="#1e293b">${esc(title)}</text>`
    );

    if (!data.labels.length || !data.series.length) {
      svgParts.push(
        `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" font-size="14" fill="#64748b">グラフにする数値範囲を選んでください</text>`
      );
      svgParts.push('</svg>');
      return svgParts.join('');
    }

    if (config.type === 'pie') {
      renderPie(svgParts, config, data, palette, width, height, showValues, showLegend, fScale);
    } else if (config.type === 'hbar') {
      renderHorizontalBar(svgParts, config, data, palette, width, height, showValues, showLegend, fScale);
    } else if (config.type === 'line') {
      renderCartesian(svgParts, config, data, palette, width, height, showValues, showLegend, 'line', fScale);
    } else {
      renderCartesian(svgParts, config, data, palette, width, height, showValues, showLegend, 'bar', fScale);
    }

    svgParts.push('</svg>');
    return svgParts.join('');
  }

  function renderCartesian(svgParts, config, data, palette, width, height, showValues, showLegend, mode, fScale = 1) {
    const axisFs = Math.round(11 * fScale);
    const valFs = Math.round(10 * fScale);
    const legendFs = Math.round(11 * fScale);
    const legendHeight = showLegend && data.series.length > 1 ? Math.round(20 + legendFs * 0.9) : 8;
    const padLeft = Math.round(48 + axisFs * 1.6);
    const padRight = 24;
    const padTop = Math.round(34 + 16 * fScale);
    const padBottom = Math.round(38 + axisFs * 1.8) + legendHeight;
    const plotW = width - padLeft - padRight;
    const plotH = Math.max(80, height - padTop - padBottom);

    let minV = 0;
    let maxV = 0;
    for (const s of data.series) {
      for (const v of s.values) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
    const scale = calcNiceScale(minV, maxV, 5);
    const valSpan = scale.max - scale.min || 1;
    const yFor = (val) => padTop + plotH - ((val - scale.min) / valSpan) * plotH;
    const zeroY = yFor(0);

    // Y軸グリッドと目盛り
    for (const t of scale.ticks) {
      const y = yFor(t);
      const isZero = Math.abs(t) < 1e-9;
      svgParts.push(
        `<line x1="${padLeft}" y1="${y}" x2="${padLeft + plotW}" y2="${y}" stroke="${isZero ? '#64748b' : '#e2e8f0'}" stroke-width="${isZero ? 1.5 : 1}"/>`
      );
      svgParts.push(
        `<text x="${padLeft - 8}" y="${y + Math.round(axisFs * 0.36)}" text-anchor="end" font-size="${axisFs}" fill="#475569">${esc(formatChartNumber(t))}</text>`
      );
    }

    // Y軸線
    svgParts.push(`<line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + plotH}" stroke="#94a3b8" stroke-width="1.2"/>`);

    // 軸ラベル
    if (config.yLabel) {
      svgParts.push(
        `<text x="16" y="${padTop + plotH / 2}" text-anchor="middle" font-size="${axisFs}" fill="#475569" transform="rotate(-90 16 ${padTop + plotH / 2})">${esc(config.yLabel)}</text>`
      );
    }
    if (config.xLabel) {
      svgParts.push(
        `<text x="${padLeft + plotW / 2}" y="${height - legendHeight - 6}" text-anchor="middle" font-size="${axisFs}" fill="#475569">${esc(config.xLabel)}</text>`
      );
    }

    const nCat = data.labels.length;
    const nSer = data.series.length;
    const groupW = plotW / nCat;

    // X軸ラベル
    const rotateLabels = nCat > 7 || data.labels.some((l) => l.length > 6) || (fScale >= 1.4 && nCat > 5);
    data.labels.forEach((lbl, i) => {
      const cx = padLeft + groupW * i + groupW / 2;
      const shortLbl = lbl.length > 10 ? lbl.slice(0, 9) + '…' : lbl;
      if (rotateLabels) {
        svgParts.push(
          `<text x="${cx}" y="${padTop + plotH + Math.round(10 + axisFs * 0.4)}" text-anchor="end" font-size="${axisFs}" fill="#334155" transform="rotate(-30 ${cx} ${padTop + plotH + Math.round(10 + axisFs * 0.4)})">${esc(shortLbl)}</text>`
        );
      } else {
        svgParts.push(
          `<text x="${cx}" y="${padTop + plotH + Math.round(10 + axisFs * 0.85)}" text-anchor="middle" font-size="${axisFs}" fill="#334155">${esc(shortLbl)}</text>`
        );
      }
    });

    if (mode === 'bar') {
      const innerPad = Math.min(16, groupW * 0.2);
      const availW = Math.max(8, groupW - innerPad * 2);
      const barW = Math.max(4, Math.min(48, (availW - (nSer - 1) * 3) / nSer));
      const totalBarsW = nSer * barW + (nSer - 1) * 3;

      data.series.forEach((ser, sIdx) => {
        const color = palette[sIdx % palette.length];
        ser.values.forEach((val, cIdx) => {
          const groupStart = padLeft + groupW * cIdx + (groupW - totalBarsW) / 2;
          const x = groupStart + sIdx * (barW + 3);
          const yVal = yFor(val);
          const barTop = Math.min(yVal, zeroY);
          const barH = Math.max(1, Math.abs(zeroY - yVal));
          svgParts.push(
            `<rect x="${x}" y="${barTop}" width="${barW}" height="${barH}" rx="3" fill="${color}" opacity="0.92"/>`
          );
          if (showValues) {
            const labelY = val >= 0 ? barTop - 4 : barTop + barH + valFs + 2;
            svgParts.push(
              `<text x="${x + barW / 2}" y="${labelY}" text-anchor="middle" font-size="${valFs}" font-weight="600" fill="#1e293b">${esc(formatChartNumber(val))}</text>`
            );
          }
        });
      });
    } else {
      // 折れ線グラフ
      data.series.forEach((ser, sIdx) => {
        const color = palette[sIdx % palette.length];
        const pts = ser.values.map((val, cIdx) => {
          const x = padLeft + groupW * cIdx + groupW / 2;
          const y = yFor(val);
          return { x, y, val };
        });
        if (pts.length > 1) {
          const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');
          svgParts.push(
            `<polyline fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" points="${poly}"/>`
          );
        }
        pts.forEach((p) => {
          svgParts.push(`<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#ffffff" stroke="${color}" stroke-width="2.5"/>`);
          if (showValues) {
            svgParts.push(
              `<text x="${p.x}" y="${p.y - 9}" text-anchor="middle" font-size="${valFs}" font-weight="600" fill="#1e293b">${esc(formatChartNumber(p.val))}</text>`
            );
          }
        });
      });
    }

    // 凡例
    if (showLegend && data.series.length > 1) {
      let lx = padLeft;
      const ly = height - Math.round(10 + legendFs * 0.4);
      const boxS = Math.round(10 * fScale);
      data.series.forEach((ser, sIdx) => {
        const color = palette[sIdx % palette.length];
        svgParts.push(`<rect x="${lx}" y="${ly - boxS + 1}" width="${boxS}" height="${boxS}" rx="2" fill="${color}"/>`);
        svgParts.push(`<text x="${lx + boxS + 5}" y="${ly}" font-size="${legendFs}" fill="#334155">${esc(ser.name)}</text>`);
        lx += boxS + 18 + ser.name.length * legendFs;
      });
    }
  }

  function renderHorizontalBar(svgParts, config, data, palette, width, height, showValues, showLegend, fScale = 1) {
    const axisFs = Math.round(11 * fScale);
    const valFs = Math.round(10 * fScale);
    const legendFs = Math.round(11 * fScale);
    const legendHeight = showLegend && data.series.length > 1 ? Math.round(18 + legendFs * 0.9) : 8;
    const padLeft = Math.round(80 + axisFs * 2.2);
    const padRight = Math.round(32 + valFs * 1.8);
    const padTop = Math.round(30 + 16 * fScale);
    const padBottom = Math.round(24 + axisFs) + legendHeight;
    const plotW = width - padLeft - padRight;
    const plotH = Math.max(80, height - padTop - padBottom);

    let minV = 0;
    let maxV = 0;
    for (const s of data.series) {
      for (const v of s.values) {
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }
    const scale = calcNiceScale(minV, maxV, 5);
    const valSpan = scale.max - scale.min || 1;
    const xFor = (val) => padLeft + ((val - scale.min) / valSpan) * plotW;
    const zeroX = xFor(0);

    for (const t of scale.ticks) {
      const x = xFor(t);
      const isZero = Math.abs(t) < 1e-9;
      svgParts.push(
        `<line x1="${x}" y1="${padTop}" x2="${x}" y2="${padTop + plotH}" stroke="${isZero ? '#64748b' : '#e2e8f0'}" stroke-width="${isZero ? 1.5 : 1}"/>`
      );
      svgParts.push(
        `<text x="${x}" y="${padTop + plotH + Math.round(8 + axisFs * 0.8)}" text-anchor="middle" font-size="${axisFs}" fill="#475569">${esc(formatChartNumber(t))}</text>`
      );
    }

    const nCat = data.labels.length;
    const nSer = data.series.length;
    const groupH = plotH / nCat;
    const innerPad = Math.min(10, groupH * 0.2);
    const availH = Math.max(6, groupH - innerPad * 2);
    const barH = Math.max(4, Math.min(34, (availH - (nSer - 1) * 2) / nSer));
    const totalBarsH = nSer * barH + (nSer - 1) * 2;

    data.labels.forEach((lbl, cIdx) => {
      const cy = padTop + groupH * cIdx + groupH / 2;
      const shortLbl = lbl.length > 8 ? lbl.slice(0, 7) + '…' : lbl;
      svgParts.push(
        `<text x="${padLeft - 8}" y="${cy + Math.round(axisFs * 0.36)}" text-anchor="end" font-size="${axisFs}" fill="#334155">${esc(shortLbl)}</text>`
      );
    });

    data.series.forEach((ser, sIdx) => {
      const color = palette[sIdx % palette.length];
      ser.values.forEach((val, cIdx) => {
        const groupStart = padTop + groupH * cIdx + (groupH - totalBarsH) / 2;
        const y = groupStart + sIdx * (barH + 2);
        const xVal = xFor(val);
        const barLeft = Math.min(xVal, zeroX);
        const barW = Math.max(1, Math.abs(xVal - zeroX));
        svgParts.push(
          `<rect x="${barLeft}" y="${y}" width="${barW}" height="${barH}" rx="3" fill="${color}" opacity="0.92"/>`
        );
        if (showValues) {
          const lx = val >= 0 ? barLeft + barW + 5 : barLeft - 5;
          const anchor = val >= 0 ? 'start' : 'end';
          svgParts.push(
            `<text x="${lx}" y="${y + barH / 2 + Math.round(valFs * 0.36)}" text-anchor="${anchor}" font-size="${valFs}" font-weight="600" fill="#1e293b">${esc(formatChartNumber(val))}</text>`
          );
        }
      });
    });

    if (showLegend && data.series.length > 1) {
      let lx = padLeft;
      const ly = height - Math.round(8 + legendFs * 0.4);
      const boxS = Math.round(10 * fScale);
      data.series.forEach((ser, sIdx) => {
        const color = palette[sIdx % palette.length];
        svgParts.push(`<rect x="${lx}" y="${ly - boxS + 1}" width="${boxS}" height="${boxS}" rx="2" fill="${color}"/>`);
        svgParts.push(`<text x="${lx + boxS + 5}" y="${ly}" font-size="${legendFs}" fill="#334155">${esc(ser.name)}</text>`);
        lx += boxS + 18 + ser.name.length * legendFs;
      });
    }
  }

  function renderPie(svgParts, config, data, palette, width, height, showValues, showLegend, fScale = 1) {
    const valFs = Math.round(11 * fScale);
    const legendFs = Math.round(11 * fScale);
    const values = data.series[0].values.map((v) => Math.max(0, v));
    const total = values.reduce((a, b) => a + b, 0);
    if (total <= 0) {
      svgParts.push(
        `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" font-size="13" fill="#64748b">円グラフにする正の数値がありません</text>`
      );
      return;
    }

    const cx = showLegend ? width * 0.35 : width * 0.5;
    const cy = height * 0.56;
    const radius = Math.min(showLegend ? width * 0.27 : width * 0.34, height * 0.34);

    let startAngle = -Math.PI / 2;
    values.forEach((val, idx) => {
      if (val <= 0) return;
      const sliceAngle = (val / total) * Math.PI * 2;
      const endAngle = startAngle + sliceAngle;
      const color = palette[idx % palette.length];

      if (sliceAngle >= Math.PI * 1.9999) {
        svgParts.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${color}" stroke="#ffffff" stroke-width="2"/>`);
      } else {
        const x1 = cx + radius * Math.cos(startAngle);
        const y1 = cy + radius * Math.sin(startAngle);
        const x2 = cx + radius * Math.cos(endAngle);
        const y2 = cy + radius * Math.sin(endAngle);
        const largeArc = sliceAngle > Math.PI ? 1 : 0;
        const d = `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
        svgParts.push(`<path d="${d}" fill="${color}" stroke="#ffffff" stroke-width="2"/>`);
      }

      const pct = (val / total) * 100;
      if (showValues && pct >= 4) {
        const midAngle = startAngle + sliceAngle / 2;
        const lx = cx + radius * 0.65 * Math.cos(midAngle);
        const ly = cy + radius * 0.65 * Math.sin(midAngle);
        svgParts.push(
          `<text x="${lx}" y="${ly + Math.round(valFs * 0.36)}" text-anchor="middle" font-size="${valFs}" font-weight="700" fill="#ffffff" style="text-shadow: 0 1px 2px rgba(0,0,0,0.45);">${pct.toFixed(1)}%</text>`
        );
      }

      startAngle = endAngle;
    });

    if (showLegend) {
      const lx = width * 0.65;
      const stepY = Math.round(12 + legendFs * 0.95);
      let ly = Math.round(56 + 14 * fScale);
      const boxS = Math.round(10 * fScale);
      data.labels.forEach((lbl, idx) => {
        if (ly > height - 16) return;
        const color = palette[idx % palette.length];
        const val = values[idx] || 0;
        const pct = ((val / total) * 100).toFixed(1);
        const shortLbl = lbl.length > 8 ? lbl.slice(0, 7) + '…' : lbl;
        svgParts.push(`<rect x="${lx}" y="${ly - boxS + 1}" width="${boxS}" height="${boxS}" rx="2" fill="${color}"/>`);
        svgParts.push(
          `<text x="${lx + boxS + 6}" y="${ly}" font-size="${legendFs}" fill="#1e293b">${esc(shortLbl)} (${pct}%)</text>`
        );
        ly += stepY;
      });
    }
  }

  /**
   * SVG 文字列を PNG Blob に変換（保存・AirDrop共有用）
   */
  function svgToPngBlob(svgString, width = 1200, height = 760) {
    return new Promise((resolve, reject) => {
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          URL.revokeObjectURL(url);
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('PNG生成に失敗しました'));
          }, 'image/png');
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  }

  global.ChartEngine = {
    PALETTES,
    extractChartData,
    renderChartSvg,
    svgToPngBlob
  };
})(window);
