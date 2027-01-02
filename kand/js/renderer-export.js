/* ============================================================
 * KAND renderer-export.js — 高解像度PNG生成・Web Share API共有・印刷マスク焼き込み
 * 外部ライブラリゼロ：HTML5 <canvas> 2D へ忠実レンダリング
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  function loadImg(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function fontSpec(size, weight, familyKey) {
    const info = KAND.getFontInfo ? KAND.getFontInfo(familyKey) : null;
    const fam = info
      ? info.css
      : (familyKey === 'mincho'
        ? '"Hiragino Mincho ProN","Yu Mincho","MS PMincho",serif'
        : '"Hiragino Kaku Gothic ProN","Yu Gothic UI","Meiryo",sans-serif');
    const w = weight || (info && info.weight === '900' ? '900' : 'normal');
    return w + ' ' + size + 'px ' + fam;
  }

  // 角丸矩形パス
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // 切り抜きパス適用
  function applyClipShape(ctx, shape, w, h) {
    if (shape === 'circle') {
      const r = Math.min(w, h) * 0.48;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.clip();
    } else if (shape === 'oval') {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w * 0.48, h * 0.44, 0, 0, Math.PI * 2);
      ctx.clip();
    } else if (shape === 'rounded') {
      roundRectPath(ctx, 0, 0, w, h, 22);
      ctx.clip();
    } else if (shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(w / 2, h * 0.02);
      ctx.lineTo(w * 0.98, h / 2);
      ctx.lineTo(w / 2, h * 0.98);
      ctx.lineTo(w * 0.02, h / 2);
      ctx.closePath();
      ctx.clip();
    }
  }

  // ぼかし切り抜き（フェザー）焼き込みCanvas生成（iPad Safari印刷対策兼用）
  KAND.bakeFeatheredImage = async function (data) {
    const img = await loadImg(data.src);
    if (!img) return data.src;
    const w = Math.max(60, Math.min(1200, img.naturalWidth || 600));
    const h = Math.max(60, Math.min(1200, img.naturalHeight || 450));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.save();
    applyClipShape(ctx, data.clip || 'none', w, h);
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();

    const f = Number(data.feather) || 0;
    if (f > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      const maxR = Math.max(w, h) * 0.52;
      const innerR = maxR * Math.max(0.1, (72 - f * 0.62) / 100);
      ctx.translate(w / 2, h / 2);
      ctx.scale(w / (maxR * 2), h / (maxR * 2));
      const grad = ctx.createRadialGradient(0, 0, innerR, 0, 0, maxR);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, maxR * 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return canvas.toDataURL('image/png');
  };

  // DTPテキスト描画（横書き：字間・行間完全対応）
  function drawHorizontalText(ctx, data, w, h) {
    const fs = Number(data.fontSize) || 16;
    const lh = fs * (Number(data.lineHeight) || 1.6);
    const ls = Number(data.letterSpacing) || 0;
    const pad = 8;
    ctx.font = fontSpec(fs, data.bold ? 'bold' : null, data.fontFamily);
    ctx.fillStyle = data.color || '#1e293b';
    ctx.textBaseline = 'top';

    const measureStr = (s) => {
      if (!s) return 0;
      const chars = Array.from(s);
      let tw = 0;
      for (let i = 0; i < chars.length; i++) {
        tw += ctx.measureText(chars[i]).width + (i < chars.length - 1 ? ls : 0);
      }
      return tw;
    };

    const maxW = Math.max(20, w - pad * 2);
    const lines = [];
    for (const para of String(data.text || '').split('\n')) {
      if (!para) { lines.push(''); continue; }
      let cur = '';
      for (const ch of para) {
        if (measureStr(cur + ch) > maxW && cur.length > 0) {
          lines.push(cur);
          cur = ch;
        } else {
          cur += ch;
        }
      }
      lines.push(cur);
    }

    let y = pad;
    const align = data.align || 'left';
    ctx.textAlign = 'left';
    for (const line of lines) {
      if (y + fs * 0.4 > h) break;
      if (ls === 0) {
        ctx.textAlign = align;
        const x = align === 'center' ? w / 2 : (align === 'right' ? w - pad : pad);
        ctx.fillText(line, x, y);
      } else {
        const lw = measureStr(line);
        let cx = align === 'center' ? (w - lw) / 2 : (align === 'right' ? w - pad - lw : pad);
        ctx.textAlign = 'left';
        for (const ch of Array.from(line)) {
          ctx.fillText(ch, cx, y);
          cx += ctx.measureText(ch).width + ls;
        }
      }
      y += lh;
    }
  }

  // DTPテキスト描画（縦書き：1文字ずつ精密配置・字間・行間完全対応）
  function drawVerticalText(ctx, data, w, h) {
    const fs = Number(data.fontSize) || 16;
    const colStep = fs * (Number(data.lineHeight) || 1.7);
    const ls = Number(data.letterSpacing) || 0;
    const charStep = Math.max(fs * 0.65, fs * 1.04 + ls);
    const pad = 8;
    ctx.font = fontSpec(fs, data.bold ? 'bold' : null, data.fontFamily);
    ctx.fillStyle = data.color || '#1e293b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const rotateChars = new Set(['ー', '−', '―', '…', '（', '）', '「', '」', '『', '』', '【', '】', '〜', '～', '－']);
    const cornerChars = new Set(['、', '。', '，', '．']);

    let x = w - pad - fs / 2;
    let y = pad + fs / 2;

    for (const ch of String(data.text || '')) {
      if (ch === '\n') {
        x -= colStep;
        y = pad + fs / 2;
        if (x < pad) break;
        continue;
      }
      if (y + fs / 2 > h - pad) {
        x -= colStep;
        y = pad + fs / 2;
        if (x < pad) break;
      }
      ctx.save();
      if (rotateChars.has(ch)) {
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(ch, 0, 0);
      } else if (cornerChars.has(ch)) {
        ctx.fillText(ch, x + fs * 0.28, y - fs * 0.28);
      } else {
        ctx.fillText(ch, x, y);
      }
      ctx.restore();
      y += charStep;
    }
  }

  // DTP飾り文字（WordArt SVG文字列）生成（フォント・字間・見切れ防止viewBox対応）
  KAND.buildWordArtSvg = function (data, idSuffix) {
    const text = String(data.text || 'かざり文字');
    const fill = data.fill || '#dc2626';
    const fill2 = data.fill2 || '#f59e0b';
    const useGrad = !!data.useGradient;
    const stroke = data.stroke || '#ffffff';
    const strokeW = Number(data.strokeWidth) || 0;
    const shadow = !!data.shadow;
    const isVert = data.writingMode === 'vertical-rl';
    const ls = Number(data.letterSpacing) || 0;
    const fontInfo = KAND.getFontInfo ? KAND.getFontInfo(data.fontFamily || 'gothic') : null;
    const fontCss = fontInfo ? fontInfo.css : 'Hiragino Kaku Gothic ProN, Yu Gothic UI, Meiryo, sans-serif';
    const fontW = (fontInfo && fontInfo.id === 'kyokasho') ? '600' : '900';

    const gid = 'wa_g_' + (idSuffix || 'x');
    const fid = 'wa_f_' + (idSuffix || 'x');

    const len = Math.max(1, Array.from(text).length);
    const fs = 64;
    const extraSpan = Math.max(0, (len - 1) * ls * 2);
    const vbW = isVert ? Math.max(120, fs * 2) : Math.max(240, len * fs * 1.08 + extraSpan + 64 + strokeW * 4);
    const vbH = isVert ? Math.max(240, len * fs * 1.1 + extraSpan + 64 + strokeW * 4) : Math.max(112, 112 + strokeW * 2);

    const defs =
      '<defs>' +
      (useGrad
        ? '<linearGradient id="' + gid + '" x1="0%" y1="0%" x2="0%" y2="100%">' +
          '<stop offset="0%" stop-color="' + fill + '"/>' +
          '<stop offset="100%" stop-color="' + fill2 + '"/>' +
          '</linearGradient>'
        : '') +
      (shadow
        ? '<filter id="' + fid + '" x="-20%" y="-20%" width="140%" height="140%">' +
          '<feDropShadow dx="3" dy="4" stdDeviation="2.5" flood-color="rgba(15,23,42,0.45)"/>' +
          '</filter>'
        : '') +
      '</defs>';

    const fillAttr = useGrad ? 'url(#' + gid + ')' : fill;
    const filterAttr = shadow ? ' filter="url(#' + fid + ')"' : '';
    const vertStyle = isVert ? 'writing-mode:vertical-rl;text-orientation:upright;' : '';
    const lsStyle = ls !== 0 ? 'letter-spacing:' + (ls * 2) + 'px;' : '';

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vbW + ' ' + vbH +
      '" preserveAspectRatio="xMidYMid meet" class="dtp-wordart-svg">' +
      defs +
      '<text x="' + (vbW / 2) + '" y="' + (vbH / 2) + '" ' +
      'text-anchor="middle" dominant-baseline="central" ' +
      'font-family=\'' + KAND.escapeHtml(fontCss) + '\' ' +
      'font-weight="' + fontW + '" font-size="' + fs + '" ' +
      'fill="' + fillAttr + '" ' +
      (strokeW > 0 ? 'stroke="' + stroke + '" stroke-width="' + (strokeW * 2) + '" stroke-linejoin="round" ' : '') +
      'style="paint-order:stroke fill;' + vertStyle + lsStyle + '"' +
      filterAttr + '>' +
      KAND.escapeHtml(text) +
      '</text></svg>'
    );
  };

  function hexToRgba(hex, alpha) {
    const a = Math.max(0, Math.min(1, Number(alpha)));
    const h = String(hex || '#000000').replace('#', '').trim();
    if (h.length === 3) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
    }
    if (h.length === 6) {
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
    }
    return hex || 'rgba(0,0,0,' + a + ')';
  }

  // 図形フレーム内写真の表示矩形計算（SVG & Canvas 共用：cover + zoom + drag offset）
  KAND.computeCoverImageRect = function (frameW, frameH, imgW, imgH, zoom, offsetX, offsetY) {
    const fw = Math.max(1, Number(frameW) || 100);
    const fh = Math.max(1, Number(frameH) || 100);
    const iw = Math.max(1, Number(imgW) || fw);
    const ih = Math.max(1, Number(imgH) || fh);
    const z = Math.max(1, Math.min(4, Number(zoom) || 1));
    const scale = Math.max(fw / iw, fh / ih) * z;
    const drawW = iw * scale;
    const drawH = ih * scale;
    const maxOx = Math.max(0, (drawW - fw) / 2);
    const maxOy = Math.max(0, (drawH - fh) / 2);
    const ox = Math.max(-maxOx, Math.min(maxOx, Number(offsetX) || 0));
    const oy = Math.max(-maxOy, Math.min(maxOy, Number(offsetY) || 0));
    return {
      x: (fw - drawW) / 2 + ox,
      y: (fh - drawH) / 2 + oy,
      w: drawW,
      h: drawH,
      maxOx: maxOx,
      maxOy: maxOy,
      ox: ox,
      oy: oy
    };
  };

  // DTPオブジェクトをCanvas描画
  async function drawDtpPaperToCanvas(ctx, doc, paperW, paperH) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, paperW, paperH);
    if (KAND.drawCardBgsOnCanvas) {
      KAND.drawCardBgsOnCanvas(ctx, doc);
    }

    const sorted = (doc.objects || []).slice().sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

    for (const obj of sorted) {
      const x = Number(obj.x) || 0;
      const y = Number(obj.y) || 0;
      const w = Number(obj.width) || 100;
      const h = Number(obj.height) || 100;
      const rot = (Number(obj.rotation) || 0) * Math.PI / 180;
      const d = obj.data || {};

      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(rot);
      ctx.translate(-w / 2, -h / 2);

      if (obj.type === 'shape') {
        const sw = Math.max(0, Number(d.strokeWidth !== undefined ? d.strokeWidth : 3));
        const fillOp = Math.max(0, Math.min(100, d.fillOpacity !== undefined ? Number(d.fillOpacity) : 100)) / 100;
        const strokeOp = Math.max(0, Math.min(100, d.strokeOpacity !== undefined ? Number(d.strokeOpacity) : 100)) / 100;
        const doFill = fillOp > 0;
        const doStroke = sw > 0 && strokeOp > 0;

        ctx.fillStyle = hexToRgba(d.fill || '#e0f2fe', fillOp);
        ctx.strokeStyle = hexToRgba(d.stroke || '#0284c7', strokeOp);
        ctx.lineWidth = sw;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        const traceShapePath = () => {
          if (d.shape === 'circle') {
            ctx.beginPath();
            ctx.ellipse(w / 2, h / 2, Math.max(2, w / 2 - sw / 2), Math.max(2, h / 2 - sw / 2), 0, 0, Math.PI * 2);
            return true;
          } else if (d.shape === 'bubble') {
            const sx = w / 100;
            const sy = h / 100;
            ctx.beginPath();
            ctx.moveTo(8 * sx, 6 * sy);
            ctx.lineTo(92 * sx, 6 * sy);
            ctx.quadraticCurveTo(97 * sx, 6 * sy, 97 * sx, 14 * sy);
            ctx.lineTo(97 * sx, 74 * sy);
            ctx.quadraticCurveTo(97 * sx, 82 * sy, 92 * sx, 82 * sy);
            ctx.lineTo(42 * sx, 82 * sy);
            ctx.lineTo(26 * sx, 96 * sy);
            ctx.lineTo(28 * sx, 82 * sy);
            ctx.lineTo(8 * sx, 82 * sy);
            ctx.quadraticCurveTo(3 * sx, 82 * sy, 3 * sx, 74 * sy);
            ctx.lineTo(3 * sx, 14 * sy);
            ctx.quadraticCurveTo(3 * sx, 6 * sy, 8 * sx, 6 * sy);
            ctx.closePath();
            return true;
          } else if (d.shape === 'rounded' || d.shape === 'rect') {
            const rawR = d.radius !== undefined ? Number(d.radius) : (d.shape === 'rounded' ? 18 : 0);
            const r = Math.max(0, Math.min(rawR || 0, Math.min(w, h) / 2 - sw / 2));
            if (r > 0) {
              roundRectPath(ctx, sw / 2, sw / 2, Math.max(4, w - sw), Math.max(4, h - sw), r);
            } else {
              ctx.beginPath();
              ctx.rect(sw / 2, sw / 2, Math.max(1, w - sw), Math.max(1, h - sw));
            }
            return true;
          }
          return false;
        };

        if (d.shape === 'line') {
          if (doStroke) {
            ctx.beginPath();
            ctx.moveTo(0, h / 2);
            ctx.lineTo(w, h / 2);
            ctx.stroke();
          }
        } else if (traceShapePath()) {
          if (doFill) ctx.fill();
          if (d.fillImage) {
            const frameImg = await loadImg(d.fillImage);
            if (frameImg) {
              const imgOp = Math.max(0, Math.min(100, d.fillImageOpacity !== undefined ? Number(d.fillImageOpacity) : 100)) / 100;
              if (imgOp > 0) {
                const rect = KAND.computeCoverImageRect(
                  w, h,
                  d.fillImageW || frameImg.naturalWidth,
                  d.fillImageH || frameImg.naturalHeight,
                  d.fillImageZoom || 1,
                  d.fillImageX || 0,
                  d.fillImageY || 0
                );
                ctx.save();
                traceShapePath();
                ctx.clip();
                ctx.globalAlpha = imgOp;
                ctx.drawImage(frameImg, rect.x, rect.y, rect.w, rect.h);
                ctx.restore();
              }
            }
          }
          if (doStroke) {
            traceShapePath();
            ctx.stroke();
          }
        } else {
          if (doFill) ctx.fillRect(0, 0, w, h);
          if (doStroke) ctx.strokeRect(sw / 2, sw / 2, Math.max(1, w - sw), Math.max(1, h - sw));
        }

        if (d.text) {
          ctx.font = fontSpec(18, 'bold', 'gothic');
          ctx.fillStyle = '#0369a1';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(d.text, w / 2, h / 2);
        }
      } else if (obj.type === 'text') {
        if (d.bg && d.bg !== 'transparent') {
          ctx.fillStyle = d.bg;
          ctx.fillRect(0, 0, w, h);
        }
        const bw = d.borderWidth !== undefined ? Number(d.borderWidth) : (d.border ? 2 : 0);
        if (bw > 0) {
          ctx.strokeStyle = d.borderColor || '#334155';
          ctx.lineWidth = bw;
          if (d.border && d.borderWidth === undefined) ctx.setLineDash([6, 4]);
          ctx.strokeRect(bw / 2, bw / 2, Math.max(1, w - bw), Math.max(1, h - bw));
          ctx.setLineDash([]);
        }
        if (d.writingMode === 'vertical-rl') {
          drawVerticalText(ctx, d, w, h);
        } else {
          drawHorizontalText(ctx, d, w, h);
        }
      } else if (obj.type === 'wordart') {
        const bw = Math.max(0, Number(d.boxBorderWidth) || 0);
        if (bw > 0) {
          ctx.strokeStyle = d.boxBorderColor || '#1e293b';
          ctx.lineWidth = bw;
          ctx.strokeRect(bw / 2, bw / 2, Math.max(1, w - bw), Math.max(1, h - bw));
        }
        const svgStr = KAND.buildWordArtSvg(d, obj.id);
        const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
        const img = await loadImg(svgUrl);
        if (img) {
          const ir = Math.min(w / (img.naturalWidth || w), h / (img.naturalHeight || h));
          const dw = (img.naturalWidth || w) * ir;
          const dh = (img.naturalHeight || h) * ir;
          ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        } else {
          ctx.font = fontSpec(Math.min(h * 0.65, 56), 'bold', 'gothic');
          ctx.fillStyle = d.fill || '#dc2626';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(d.text || '', w / 2, h / 2);
        }
      } else if (obj.type === 'image') {
        const baked = await KAND.bakeFeatheredImage(d);
        const img = await loadImg(baked);
        if (img) {
          // object-fit: cover 相当
          const ir = Math.max(w / img.naturalWidth, h / img.naturalHeight);
          const sw = w / ir;
          const sh = h / ir;
          const sx = (img.naturalWidth - sw) / 2;
          const sy = (img.naturalHeight - sh) / 2;
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        }
      }

      ctx.restore();
    }
    if (KAND.drawCardCutLinesOnCanvas) {
      KAND.drawCardCutLinesOnCanvas(ctx, doc);
    }
  }

  // ワープロ本文をCanvas描画
  async function drawWordPaperToCanvas(ctx, paperW, paperH) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, paperW, paperH);

    const editor = document.getElementById('wordEditor');
    if (!editor) return;

    const padX = 64;
    let y = 56;
    const maxW = paperW - padX * 2;

    const blocks = editor.children.length ? Array.from(editor.children) : [editor];

    async function renderBlock(el) {
      const tag = el.tagName ? el.tagName.toUpperCase() : 'P';
      if (tag === 'TABLE') {
        const rows = Array.from(el.querySelectorAll('tr'));
        if (!rows.length) return;
        const cols = Math.max(...rows.map((r) => r.children.length), 1);
        const cw = maxW / cols;
        ctx.font = fontSpec(15, 'normal', 'gothic');
        for (const row of rows) {
          const rh = 34;
          Array.from(row.children).forEach((cell, ci) => {
            const x = padX + ci * cw;
            const isTh = cell.tagName.toUpperCase() === 'TH';
            if (isTh) {
              ctx.fillStyle = '#e2e8f0';
              ctx.fillRect(x, y, cw, rh);
            }
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, cw, rh);
            ctx.fillStyle = '#111827';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText((cell.textContent || '').trim().slice(0, 22), x + 6, y + rh / 2);
          });
          y += rh;
        }
        y += 12;
        return;
      }

      // 内の画像を先に確認
      const imgs = Array.from(el.querySelectorAll('img'));
      if (imgs.length) {
        for (const imEl of imgs) {
          const img = await loadImg(imEl.src);
          if (img) {
            const reqW = parseFloat(imEl.style.width) || Math.min(maxW, img.naturalWidth);
            const dw = Math.min(maxW, reqW);
            const dh = (img.naturalHeight / img.naturalWidth) * dw;
            if (y + dh > paperH - 40) break;
            ctx.drawImage(img, padX, y, dw, dh);
            y += dh + 10;
          }
        }
      }

      const txt = (el.textContent || '').trim();
      if (!txt) {
        y += 14;
        return;
      }

      if (tag === 'H1') {
        ctx.font = fontSpec(28, 'bold', 'gothic');
        ctx.fillStyle = '#0f172a';
        y = drawWrappedText(ctx, txt, padX, y, maxW, 38, 'left');
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(padX, y + 2);
        ctx.lineTo(padX + maxW, y + 2);
        ctx.stroke();
        y += 16;
      } else if (tag === 'H2') {
        ctx.font = fontSpec(21, 'bold', 'gothic');
        ctx.fillStyle = '#0f172a';
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(padX, y + 2, 5, 24);
        ctx.fillStyle = '#0f172a';
        y = drawWrappedText(ctx, txt, padX + 14, y, maxW - 14, 30, 'left');
        y += 10;
      } else if (tag === 'UL' || tag === 'OL') {
        ctx.font = fontSpec(16, 'normal', 'mincho');
        ctx.fillStyle = '#111827';
        for (const li of el.querySelectorAll('li')) {
          y = drawWrappedText(ctx, '・ ' + (li.textContent || ''), padX + 14, y, maxW - 14, 28, 'left');
        }
        y += 8;
      } else {
        const align = (el.style && el.style.textAlign) || 'left';
        ctx.font = fontSpec(16, 'normal', 'mincho');
        ctx.fillStyle = '#111827';
        y = drawWrappedText(ctx, txt, padX, y, maxW, 29, align);
        y += 8;
      }
    }

    for (const blk of blocks) {
      if (y > paperH - 48) break;
      await renderBlock(blk);
    }
  }

  function drawWrappedText(ctx, text, x, y, maxW, lh, align) {
    ctx.textBaseline = 'top';
    ctx.textAlign = align || 'left';
    const drawX = align === 'center' ? x + maxW / 2 : (align === 'right' ? x + maxW : x);

    const lines = [];
    let cur = '';
    for (const ch of text) {
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) {
        lines.push(cur);
        cur = ch;
      } else {
        cur += ch;
      }
    }
    if (cur) lines.push(cur);

    for (const line of lines) {
      ctx.fillText(line, drawX, y);
      y += lh;
    }
    return y;
  }

  // 高解像度 PNG Blob 生成
  KAND.renderPaperToPngBlob = async function (doc, pixelRatio) {
    pixelRatio = pixelRatio || 2;
    if (doc.meta.mode === 'genkou' && KAND.renderGenkouToPngBlob) {
      return KAND.renderGenkouToPngBlob(doc, pixelRatio);
    }
    const p = KAND.PAPER[doc.meta.orientation || 'portrait'];
    const canvas = document.createElement('canvas');
    canvas.width = p.w * pixelRatio;
    canvas.height = p.h * pixelRatio;
    const ctx = canvas.getContext('2d');
    ctx.scale(pixelRatio, pixelRatio);

    if (doc.meta.mode === 'dtp') {
      await drawDtpPaperToCanvas(ctx, doc, p.w, p.h);
    } else {
      await drawWordPaperToCanvas(ctx, p.w, p.h);
    }

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('画像の変換に失敗しました。'));
      }, 'image/png');
    });
  };

  // 画像共有（Web Share API：ロイロノート / 写真アプリ）→ 非対応時はダウンロード
  KAND.shareOrDownloadImage = async function (doc) {
    const blob = await KAND.renderPaperToPngBlob(doc, 2);
    const filename = KAND.safeFileName(doc.meta.title, 'png');
    const file = new File([blob], filename, { type: 'image/png' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: doc.meta.title || 'KAND さくひん'
        });
        return { method: 'share' };
      } catch (e) {
        if (e && e.name === 'AbortError') return { method: 'cancel' };
      }
    }
    KAND.downloadBlob(blob, filename);
    return { method: 'download' };
  };

  // 印刷実行（ぼかし切り抜き画像を印刷前のみ透過PNGへ一時差し替え）
  KAND.printPaper = async function (doc) {
    const paper = document.getElementById('paper');
    const isLand = doc.meta.mode === 'genkou' || doc.meta.orientation === 'landscape';

    // @page size を動的切替
    let styleEl = document.getElementById('kandDynamicPageStyle');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'kandDynamicPageStyle';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '@media print { @page { size: A4 ' + (isLand ? 'landscape' : 'portrait') + '; margin: 0; } }';

    // DTPぼかし画像の焼き込み差し替え
    const restoreList = [];
    if (doc.meta.mode === 'dtp') {
      const imgEls = paper.querySelectorAll('.dtp-obj[data-type="image"]');
      for (const el of imgEls) {
        const obj = (doc.objects || []).find((o) => o.id === el.dataset.id);
        if (obj && obj.data && (Number(obj.data.feather) > 0 || (obj.data.clip && obj.data.clip !== 'none'))) {
          const im = el.querySelector('img');
          if (im) {
            restoreList.push({
              img: im,
              origSrc: im.src,
              origMask: im.style.webkitMaskImage,
              origMask2: im.style.maskImage,
              origClip: im.style.clipPath
            });
            const baked = await KAND.bakeFeatheredImage(obj.data);
            im.src = baked;
            im.style.webkitMaskImage = 'none';
            im.style.maskImage = 'none';
            im.style.clipPath = 'none';
          }
        }
      }
    }

    const restore = () => {
      for (const r of restoreList) {
        r.img.src = r.origSrc;
        r.img.style.webkitMaskImage = r.origMask;
        r.img.style.maskImage = r.origMask2;
        r.img.style.clipPath = r.origClip;
      }
    };

    window.addEventListener('afterprint', restore, { once: true });
    setTimeout(() => {
      window.print();
      setTimeout(restore, 1500);
    }, 60);
  };
})(window);
