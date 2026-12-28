/**
 * ロイロノート連携（考えるボードの高画質PNG同期生成 ＋ Webカード共有）
 * 外部ライブラリ不使用 / iOS Safari の同期ジェスチャー要件に対応
 */
(function (global) {
  'use strict';

  function num(n) {
    return Math.round(n).toLocaleString('ja-JP');
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function getCleanAppUrl() {
    return location.href.split('#')[0].split('?')[0];
  }

  /**
   * 考えるボードの内容＋手書きメモCanvasを同期的にPNG化
   */
  function createBoardImageSync(rulerState, memoCanvas, titleText) {
    const panels = rulerState.panels || [];
    const count = Math.max(1, panels.length);
    const W = 1280;
    const H = 720;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // 方眼ノート背景
    ctx.fillStyle = '#fbf7ed';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(186,170,140,0.28)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // ヘッダ帯
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    roundRect(ctx, 28, 22, W - 56, 60, 16);
    ctx.fill();
    ctx.strokeStyle = '#e0cfaf';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#d9531e';
    ctx.font = 'bold 26px "Hiragino Sans", "Yu Gothic UI", "BIZ UDPGothic", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('お買い物名人 考えるボード', 52, 52);

    ctx.fillStyle = '#263238';
    ctx.font = 'bold 20px "Hiragino Sans", "Yu Gothic UI", "BIZ UDPGothic", sans-serif';
    const modeLbl = rulerState.tab === 'tape' ? '【テープ図】' : '【2本の数直線】';
    ctx.fillText(modeLbl + (titleText ? ' ' + titleText : ''), 420, 52);

    const d = new Date();
    ctx.fillStyle = '#64748b';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`, W - 48, 52);
    ctx.textAlign = 'left';

    // 各店舗カード描画
    const padX = 28;
    const gap = 20;
    const cardW = (W - padX * 2 - gap * (count - 1)) / count;
    const cardY = 104;
    const cardH = H - cardY - 34;

    panels.forEach((ps, idx) => {
      const cx = padX + idx * (cardW + gap);
      const st = ps.stages[ps.stageIdx] || null;
      ctx.fillStyle = 'rgba(255,253,248,0.97)';
      roundRect(ctx, cx, cardY, cardW, cardH, 20);
      ctx.fill();
      ctx.strokeStyle = (st ? (ps.tapePhase >= 4 || ps.nlPhase >= 2) : true) ? '#2a9d8f' : '#e0cfaf';
      ctx.lineWidth = 3;
      ctx.stroke();

      // 店名・商売文句
      ctx.fillStyle = '#263238';
      ctx.font = 'bold 22px "Hiragino Sans", "Yu Gothic UI", sans-serif';
      ctx.fillText(ps.item.label || '', cx + 22, cardY + 34);
      ctx.fillStyle = '#c1121f';
      ctx.font = 'bold 23px "Hiragino Sans", "Yu Gothic UI", sans-serif';
      ctx.fillText(ps.item.pitch || ps.item.displayTag || '', cx + 22, cardY + 68);

      // 仕切り点線
      ctx.strokeStyle = '#dfd0b8';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx + 18, cardY + 88); ctx.lineTo(cx + cardW - 18, cardY + 88); ctx.stroke();
      ctx.setLineDash([]);

      const bx = cx + 26;
      const bw = cardW - 52;
      const isSecondStage = ps.stageIdx > 0 && ps.stages.length > 1;
      const arcPrefix = isSecondStage ? 'わり引き後' : '定価';
      const basePrice = st ? st.basePrice : ps.item.basePrice;
      const baseKnown = !st || (rulerState.tab === 'numberline') || ps.tapePhase >= 1 || ps.tapeConfirmed;

      // 円弧と基準金額ラベル
      const arcY = cardY + 128;
      ctx.strokeStyle = '#b5651d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx, arcY + 16);
      ctx.quadraticCurveTo(bx, arcY, bx + 28, arcY);
      ctx.lineTo(bx + bw / 2 - 76, arcY);
      ctx.moveTo(bx + bw, arcY + 16);
      ctx.quadraticCurveTo(bx + bw, arcY, bx + bw - 28, arcY);
      ctx.lineTo(bx + bw / 2 + 76, arcY);
      ctx.stroke();

      ctx.fillStyle = '#fff3b0';
      roundRect(ctx, bx + bw / 2 - 76, arcY - 16, 152, 32, 16);
      ctx.fill();
      ctx.strokeStyle = '#e09f3e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#7f4f24';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${arcPrefix} ${baseKnown ? num(basePrice) : '？'}`, bx + bw / 2, arcY);
      ctx.textAlign = 'left';

      if (rulerState.tab === 'tape') {
        const ty = cardY + 168;
        const th = 92;
        if (!st) {
          ctx.fillStyle = '#2a6f97';
          roundRect(ctx, bx, ty, bw, th, 14);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 30px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(num(basePrice), bx + bw / 2, ty + th / 2);
          ctx.textAlign = 'left';
        } else {
          const keepW = ps.tapePhase >= 2 ? (bw * ps.dragKeepPct) / 100 : bw;
          const cutW = bw - keepW;
          const offKnown = ps.tapePhase >= 3 || (ps.tapePhase === 2 && ps.tapeConfirmed);
          // 青（のこり）
          ctx.fillStyle = ps.tapePhase >= 3 ? '#2a9d8f' : '#2a6f97';
          roundRect(ctx, bx, ty, keepW, th, cutW > 0 ? 12 : 14);
          ctx.fill();
          // ピンク（割引）
          if (cutW > 0) {
            ctx.fillStyle = '#ffccd5';
            roundRect(ctx, bx + keepW, ty, cutW, th, 10);
            ctx.fill();
            ctx.strokeStyle = '#d90429';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath(); ctx.moveTo(bx + keepW, ty); ctx.lineTo(bx + keepW, ty + th); ctx.stroke();
            ctx.setLineDash([]);
            if (offKnown) {
              ctx.fillStyle = '#9d0208';
              ctx.textAlign = 'center';
              ctx.font = 'bold 18px sans-serif';
              ctx.fillText(st.step.label, bx + keepW + cutW / 2, ty + 32);
              ctx.font = 'bold 26px sans-serif';
              ctx.fillText(num(st.offAmt), bx + keepW + cutW / 2, ty + 64);
              ctx.textAlign = 'left';
            }
          }
          // 10等分線
          if (ps.tapePhase >= 1) {
            ctx.strokeStyle = 'rgba(255,255,255,0.7)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            for (let i = 1; i < 10; i++) {
              const lx = bx + (bw * i) / 10;
              ctx.beginPath(); ctx.moveTo(lx, ty); ctx.lineTo(lx, ty + th); ctx.stroke();
            }
            ctx.setLineDash([]);
          }
          // 青の中央テキスト
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'center';
          if (ps.tapePhase >= 4) {
            ctx.font = 'bold 30px sans-serif';
            ctx.fillText(num(st.finalPrice), bx + keepW / 2, ty + th / 2);
          } else if (ps.tapePhase === 3) {
            const liveEq = (global.GameVisuals && typeof global.GameVisuals.formatLiveTapeFormula === 'function')
              ? global.GameVisuals.formatLiveTapeFormula(ps)
              : '';
            if (liveEq) {
              ctx.font = 'bold 24px sans-serif';
              ctx.fillText(liveEq, bx + keepW / 2, ty + th / 2);
            }
          } else if (ps.tapePhase === 0 && ps.tapeConfirmed) {
            ctx.font = 'bold 28px sans-serif';
            ctx.fillText(num(st.basePrice), bx + bw / 2, ty + th / 2);
          }
          ctx.textAlign = 'left';

          // 入力途中の式表示
          const eqY = ty + 146;
          ctx.fillStyle = '#334155';
          ctx.font = 'bold 22px sans-serif';
          const s1 = ps.inputs.eqBase ? num(ps.inputs.eqBase) : '　';
          const s2 = ps.inputs.eqOff ? num(ps.inputs.eqOff) : '　';
          const s3 = ps.inputs.eqAns ? num(ps.inputs.eqAns) : '　';
          if (ps.tapePhase >= 3) {
            ctx.fillText(`式: ${s1} − ${s2} ＝ ${s3}`, bx, eqY);
          } else if (ps.inputs.ten) {
            ctx.fillText(`10%分 ＝ ${num(ps.inputs.ten)}`, bx, eqY);
          }
        }
      } else {
        // 2本の数直線（0と0%の重なりなし・金額は円の数直線の上・0〜10%の間に四角枠）
        const yYen = rulerState.percentOnTop ? cardY + 292 : cardY + 206;
        const yPct = rulerState.percentOnTop ? cardY + 206 : cardY + 292;
        const yMid = (yYen + yPct) / 2;
        const lx0 = bx + 26;
        const lx1 = bx + bw - 20;
        const lw = lx1 - lx0;
        const tenShown = st && (ps.nlPhase >= 1 || ps.nlConfirmed);

        ctx.font = 'bold 20px sans-serif';
        ctx.fillStyle = '#1d3557'; ctx.fillText('円', bx - 4, yYen);
        ctx.strokeStyle = '#1d3557'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(lx0, yYen); ctx.lineTo(lx1 + 14, yYen); ctx.stroke();

        ctx.fillStyle = '#2a9d8f'; ctx.fillText('％', bx - 4, yPct);
        ctx.strokeStyle = '#2a9d8f'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(lx0, yPct); ctx.lineTo(lx1 + 14, yPct); ctx.stroke();

        // 円の0（上の軸に1つだけ！）
        ctx.fillStyle = '#334155'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('0', lx0, yYen - 16);
        ctx.textAlign = 'left';

        for (let i = 0; i <= 10; i++) {
          const tx = lx0 + (lw * i) / 10;
          ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(tx, Math.min(yYen, yPct) - 10); ctx.lineTo(tx, Math.max(yYen, yPct) + 10); ctx.stroke();
          ctx.setLineDash([]);
          if (i % 2 === 0 || i === 5) {
            ctx.fillStyle = '#334155'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(i * 10 + '%', tx, yPct + (rulerState.percentOnTop ? -18 : 24));
            ctx.textAlign = 'left';
          }
        }
        // 円と％の間の10マス（①入力前は0〜10%強調、①確定後は残り薄く敷き詰め、②以降は全10マス薄く＋0〜◯%強調！）
        const cellW = lw / 10;
        const bandY = Math.min(yYen, yPct) + 6;
        const bandH = Math.abs(yPct - yYen) - 12;
        if (st && !tenShown) {
          const mid0 = lx0 + cellW / 2;
          ctx.fillStyle = 'rgba(255,224,130,0.55)';
          roundRect(ctx, lx0 + 2, bandY, cellW - 4, bandH, 8);
          ctx.fill();
          ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#92400e'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('10%分', mid0, yMid - 8);
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText('ここ！', mid0, yMid + 12);
          ctx.textAlign = 'left';
        } else if (tenShown) {
          const highlightFirst = ps.nlConfirmed && ps.nlPhase === 0;
          for (let i = 0; i < 10; i++) {
            const cx0 = lx0 + cellW * i;
            const mid = cx0 + cellW / 2;
            ctx.save();
            if (i === 0 && highlightFirst) {
              ctx.fillStyle = '#fff8db';
              roundRect(ctx, cx0 + 2, bandY, cellW - 4, bandH, 8);
              ctx.fill();
              ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2.5; ctx.stroke();
              ctx.fillStyle = '#b45309'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
              ctx.fillText('10%分', mid, yMid - 8);
              ctx.fillStyle = '#92400e'; ctx.font = 'bold 15px sans-serif';
              ctx.fillText(num(st.tenPctAmt), mid, yMid + 12);
            } else {
              ctx.globalAlpha = ps.nlPhase >= 1 ? 0.30 : 0.36;
              ctx.fillStyle = '#fef3c7';
              roundRect(ctx, cx0 + 1, bandY, cellW - 2, bandH, 6);
              ctx.fill();
              ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1; ctx.stroke();
              ctx.fillStyle = '#78350f'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
              ctx.fillText('10%', mid, yMid - 7);
              ctx.font = 'bold 12px sans-serif';
              ctx.fillText(num(st.tenPctAmt), mid, yMid + 11);
            }
            ctx.restore();
          }
          ctx.textAlign = 'left';
        }
        if (st && ps.nlPhase >= 1) {
          const targetX = lx0 + (lw * st.keepPct) / 100;
          ctx.fillStyle = ps.nlPhase >= 2 ? 'rgba(42,157,143,0.20)' : 'rgba(255,107,43,0.14)';
          roundRect(ctx, lx0, bandY, Math.max(0, targetX - lx0), bandH, 8);
          ctx.fill();
          ctx.strokeStyle = ps.nlPhase >= 2 ? '#2a9d8f' : '#ff6b2b';
          ctx.lineWidth = 2.5;
          if (ps.nlPhase === 1) ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          if (ps.nlPhase === 1) {
            const pw = 88;
            const px = Math.max(lx0 + 6, Math.min(lx1 - pw - 6, targetX - pw - 8));
            const py = bandY + bandH - 28;
            ctx.fillStyle = '#ffffff';
            roundRect(ctx, px, py, pw, 22, 11);
            ctx.fill();
            ctx.strokeStyle = '#ff6b2b'; ctx.lineWidth = 2; ctx.stroke();
            ctx.fillStyle = '#c94812'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(`${st.keepPct}% ここ！`, px + pw / 2, py + 11);
            ctx.textAlign = 'left';
          }
        }
        if (st) {
          const mp = ps.nlMoved ? st.keepPct : 100;
          const mx = lx0 + (lw * mp) / 100;
          const boxY = yYen - 58;
          ctx.strokeStyle = ps.nlPhase >= 2 ? '#2a9d8f' : '#ff6b2b'; ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(mx, Math.min(yPct - 12, boxY + 34));
          ctx.lineTo(mx, Math.max(yPct + 12, yYen + 12));
          ctx.stroke();
          ctx.fillStyle = ps.nlPhase >= 2 ? '#2a9d8f' : '#ffffff';
          roundRect(ctx, mx - 38, boxY, 76, 36, 10);
          ctx.fill();
          ctx.strokeStyle = ps.nlPhase >= 2 ? '#1d6f65' : '#ff6b2b'; ctx.lineWidth = 3; ctx.stroke();
          ctx.fillStyle = ps.nlPhase >= 2 ? '#fff' : '#c94812';
          ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(ps.nlPhase >= 2 ? num(st.finalPrice) : (ps.nlInputAns ? num(ps.nlInputAns) : (ps.nlMoved ? '' : num(st.basePrice))), mx, boxY + 18);
          ctx.textAlign = 'left';
        }
      }
    });

    // 手書きメモCanvasをそのまま上に合成！
    if (memoCanvas && memoCanvas.width > 0 && memoCanvas.height > 0) {
      ctx.drawImage(memoCanvas, 0, cardY, W, cardH);
    }

    const dataUrl = c.toDataURL('image/png');
    let file = null;
    try {
      const bin = atob(dataUrl.split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const blob = new Blob([arr], { type: 'image/png' });
      const ts = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
      file = new File([blob], `kaimono_board_${ts}.png`, { type: 'image/png' });
    } catch (_) {}

    return { dataUrl, file, filename: file ? file.name : 'kaimono_board.png' };
  }

  function shareBoardToLoilo(rulerState, memoCanvas, titleText) {
    const { dataUrl, file, filename } = createBoardImageSync(rulerState, memoCanvas, titleText);
    const imgModal = document.getElementById('modalLoiloImg');
    const preview = document.getElementById('loiloPreviewImg');
    const shareBtn = document.getElementById('btnLoiloImgShare');
    const dlBtn = document.getElementById('btnLoiloImgDownload');

    if (preview) preview.src = dataUrl;
    let canShareFile = false;
    if (file && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
      try { canShareFile = navigator.canShare({ files: [file] }); } catch (_) {}
    }

    if (dlBtn) {
      dlBtn.onclick = () => {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
    }
    if (shareBtn) {
      shareBtn.style.display = canShareFile ? 'inline-flex' : 'none';
      shareBtn.onclick = () => {
        if (!file) return;
        navigator.share({ files: [file] }).catch(() => {});
      };
    }

    if (canShareFile) {
      // 画像カード1枚のみを送るため files のみ指定（seikatsu方式）
      navigator.share({ files: [file] })
        .catch((err) => {
          if (err && err.name === 'AbortError') return;
          if (imgModal) imgModal.classList.remove('hidden');
        });
      return;
    }

    if (imgModal) imgModal.classList.remove('hidden');
  }

  function openWebCardModal() {
    const url = getCleanAppUrl();
    const modal = document.getElementById('modalLoiloWeb');
    const urlEl = document.getElementById('loiloWebUrlText');
    const shareBtn = document.getElementById('btnLoiloWebShare');
    const copyBtn = document.getElementById('btnLoiloWebCopy');

    if (urlEl) urlEl.textContent = url;
    if (copyBtn) {
      copyBtn.onclick = () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => { copyBtn.textContent = 'コピーしました！'; }).catch(() => {});
        }
      };
      copyBtn.textContent = 'URLをコピー';
    }
    if (shareBtn) {
      const canShare = typeof navigator.share === 'function';
      shareBtn.style.display = canShare ? 'inline-flex' : 'none';
      shareBtn.onclick = () => {
        navigator.share({ url }).catch(() => {});
      };
    }
    if (modal) modal.classList.remove('hidden');
  }

  global.BoardShare = {
    getCleanAppUrl,
    createBoardImageSync,
    shareBoardToLoilo,
    openWebCardModal
  };
})(window);
