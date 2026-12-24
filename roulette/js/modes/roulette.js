/**
 * KirariPick Mode: Roulette (ルーレット v2)
 * 大画面フルフィット・黒文字デフォルト（文字色自由変更）・約2倍のビッグ文字・直接SPIN操作
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  function truncateLabel(text, maxChars) {
    const s = String(text || '');
    if (s.length <= maxChars) return s;
    return s.slice(0, Math.max(1, maxChars - 1)) + '…';
  }

  function isDarkColor(hex) {
    const h = String(hex || '#111827').replace('#', '');
    if (h.length !== 6) return true;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (r * 0.299 + g * 0.587 + b * 0.114) < 140;
  }

  function createRoulette(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-roulette';
    wrap.innerHTML = `
      <div class="roulette-stage">
        <div class="roulette-glow" aria-hidden="true"></div>
        <canvas class="roulette-canvas" role="img" aria-label="ルーレット盤"></canvas>
        <div class="roulette-pointer" aria-hidden="true">
          <svg viewBox="0 0 64 116" width="56" height="102">
            <defs>
              <linearGradient id="kpPtrRed" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#FF5C5C"/>
                <stop offset="55%" stop-color="#E02424"/>
                <stop offset="100%" stop-color="#991B1B"/>
              </linearGradient>
            </defs>
            <path d="M32 110 L7 14 Q32 4 57 14 Z" fill="url(#kpPtrRed)" stroke="#FFFFFF" stroke-width="5" stroke-linejoin="round"/>
            <path d="M32 110 L7 14 Q32 4 57 14 Z" fill="none" stroke="#1F2437" stroke-width="2.5" stroke-linejoin="round"/>
            <circle cx="32" cy="20" r="6.5" fill="#FFE47A" stroke="#1F2437" stroke-width="2.5"/>
          </svg>
        </div>
        <button type="button" class="roulette-center-btn" aria-label="ルーレットを回す">
          <span class="center-star" aria-hidden="true">✦</span>
          <span class="center-text">SPIN</span>
        </button>
        <div class="inline-winner-banner" hidden></div>
      </div>
    `;
    container.appendChild(wrap);

    const stage = wrap.querySelector('.roulette-stage');
    const canvas = wrap.querySelector('.roulette-canvas');
    const pointer = wrap.querySelector('.roulette-pointer');
    const centerBtn = wrap.querySelector('.roulette-center-btn');
    const banner = wrap.querySelector('.inline-winner-banner');
    const g = canvas.getContext('2d');

    let items = [];
    let angle = 0;
    let spinning = false;
    let awaitingRefresh = false; // 当選表示中 → どこでもタップで新ルーレットを「ポンッ♪」生成
    let highlightIndex = -1;
    let rafId = null;
    let lastPegIndex = -1;
    let pointerKick = 0;
    let sizePx = 420;
    let spinTimeout = null;
    let pulseRaf = null;
    let pulsePhase = 0;

    function syncItems() {
      items = ctx.getRemaining();
      highlightIndex = -1;
      awaitingRefresh = false;
      banner.hidden = true;
      stopPulse();
      draw();
    }

    function playNewWheelPop() {
      awaitingRefresh = false;
      banner.hidden = true;
      stopPulse();
      items = ctx.getRemaining();
      highlightIndex = -1;
      angle = 0;
      if (items.length === 0) {
        draw();
        ctx.onEmpty();
        return;
      }
      ctx.sound.unlock();
      if (typeof ctx.sound.capsulePop === 'function') ctx.sound.capsulePop();
      else ctx.sound.click();

      /* 「ポンッ♪」と新しいルーレットが生まれる弾み演出 */
      stage.classList.remove('is-wheel-pop');
      void stage.offsetWidth;
      stage.classList.add('is-wheel-pop');
      draw();
      ctx.toast('✨ あたらしいルーレットができました！タップでスタート♪', 2200);
    }

    function stopPulse() {
      if (pulseRaf) {
        global.cancelAnimationFrame(pulseRaf);
        pulseRaf = null;
      }
    }

    function startPulse() {
      stopPulse();
      pulsePhase = 0;
      function pLoop() {
        pulsePhase += 0.12;
        draw();
        pulseRaf = global.requestAnimationFrame(pLoop);
      }
      pulseRaf = global.requestAnimationFrame(pLoop);
    }

    function resize() {
      const rect = container.getBoundingClientRect();
      /* 画面いっぱいに大きく表示（上下左右の最小余白のみ） */
      const maxDim = Math.min(rect.width - 12, rect.height - 12, 820);
      sizePx = Math.max(200, Math.floor(maxDim));
      stage.style.width = sizePx + 'px';
      stage.style.height = sizePx + 'px';

      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(sizePx * dpr);
      canvas.height = Math.floor(sizePx * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      const centerSize = Math.max(60, Math.min(106, Math.floor(sizePx * 0.19)));
      centerBtn.style.width = centerSize + 'px';
      centerBtn.style.height = centerSize + 'px';
      centerBtn.style.fontSize = Math.max(12, Math.floor(centerSize * 0.22)) + 'px';

      draw();
    }

    function draw() {
      const w = sizePx;
      const cx = w / 2;
      const cy = w / 2;
      const outerR = Math.max(65, w / 2 - 10);
      const wheelR = outerR - 8;
      const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';
      const darkText = isDarkColor(textColor);

      g.clearRect(0, 0, w, w);

      /* Outer soft bezel */
      g.save();
      g.shadowColor = 'rgba(31, 36, 55, 0.20)';
      g.shadowBlur = 24;
      g.shadowOffsetY = 8;
      g.beginPath();
      g.arc(cx, cy, outerR, 0, Math.PI * 2);
      g.fillStyle = '#FFFFFF';
      g.fill();
      g.restore();

      if (!items || items.length === 0) {
        g.beginPath();
        g.arc(cx, cy, wheelR, 0, Math.PI * 2);
        g.fillStyle = '#EFECE5';
        g.fill();
        g.fillStyle = '#6B7280';
        g.font = '800 ' + Math.max(16, Math.floor(w * 0.055)) + 'px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('全員決定しました！', cx, cy);
        return;
      }

      const n = items.length;
      const slice = (Math.PI * 2) / n;
      const startBase = -Math.PI / 2 + angle;

      /* Slices */
      for (let i = 0; i < n; i++) {
        const a0 = startBase + i * slice;
        const a1 = a0 + slice;
        const item = items[i];
        const isHi = i === highlightIndex;

        g.beginPath();
        g.moveTo(cx, cy);
        g.arc(cx, cy, wheelR, a0, a1);
        g.closePath();
        g.fillStyle = item.color || KP.store.PALETTE[i % KP.store.PALETTE.length];
        g.fill();

        if (isHi) {
          const glowAlpha = 0.22 + 0.20 * (0.5 + 0.5 * Math.sin(pulsePhase));
          g.save();
          g.fillStyle = `rgba(255, 255, 255, ${glowAlpha})`;
          g.fill();
          /* ピカピカに目立つ赤の太枠！ */
          g.strokeStyle = '#FFFFFF';
          g.lineWidth = 15;
          g.lineJoin = 'round';
          g.stroke();
          g.strokeStyle = Math.sin(pulsePhase * 1.4) > 0 ? '#EF4444' : '#FF2D55';
          g.lineWidth = 10;
          g.lineJoin = 'round';
          g.stroke();
          g.restore();
        } else {
          g.strokeStyle = 'rgba(255,255,255,0.92)';
          g.lineWidth = n > 30 ? 1.2 : 2.8;
          g.stroke();
        }

        /* 大きくくっきり＆長い名前（例: りゅうのすけ）も2行折り返し・自動縮小で絶対に切れない！ */
        const showLabel = n <= 48 || i % Math.ceil(n / 24) === 0 || isHi;
        if (showLabel) {
          const mid = a0 + slice / 2;
          const centerR = Math.max(30, Math.min(54, sizePx * 0.095)) + 8;
          const outerPad = Math.max(12, wheelR * 0.055);
          const availW = Math.max(40, wheelR - outerPad - centerR);
          const availH = Math.max(14, (wheelR * 0.62) * slice);
          const desired = n <= 6 ? 52 : n <= 8 ? 44 : n <= 12 ? 34 : n <= 16 ? 26 : n <= 24 ? 20 : 15;
          const rawText = String(item.label || '');
          const fontFam = '"Hiragino Maru Gothic ProN", "Hiragino Sans", "Yu Gothic UI", system-ui, sans-serif';

          function calcFit(lines, maxSingleH) {
            let fs = Math.min(desired, Math.floor(maxSingleH));
            fs = Math.max(9, fs);
            while (fs > 9) {
              g.font = `900 ${fs}px ${fontFam}`;
              const maxLineW = lines.reduce((acc, ln) => Math.max(acc, g.measureText(ln).width), 0);
              if (maxLineW <= availW) break;
              fs -= 1;
            }
            return fs;
          }

          /* 1行案 */
          const fs1 = calcFit([rawText], availH * 0.88);
          let bestLines = [rawText];
          let bestFs = fs1;

          /* 4文字以上なら2行案も試して、より大きく読める方を採用！ */
          if (rawText.length >= 4 && availH >= 24 && n <= 18) {
            const midChar = Math.ceil(rawText.length / 2);
            const twoLines = [rawText.slice(0, midChar), rawText.slice(midChar)];
            const fs2 = calcFit(twoLines, (availH * 0.90) / 2.15);
            if (fs2 > fs1) {
              bestLines = twoLines;
              bestFs = fs2;
            }
          }

          g.save();
          g.translate(cx, cy);
          g.rotate(mid);
          g.textAlign = 'right';
          g.textBaseline = 'middle';
          g.font = `900 ${bestFs}px ${fontFam}`;
          g.lineJoin = 'round';
          g.strokeStyle = darkText ? 'rgba(255, 255, 255, 0.78)' : 'rgba(17, 24, 39, 0.52)';
          g.lineWidth = Math.max(2, bestFs * 0.14);
          g.fillStyle = textColor;

          const xRight = wheelR - outerPad;
          if (bestLines.length === 1) {
            g.strokeText(bestLines[0], xRight, 0);
            g.fillText(bestLines[0], xRight, 0);
          } else {
            const lineStep = bestFs * 1.08;
            const y0 = -lineStep / 2;
            const y1 = lineStep / 2;
            g.strokeText(bestLines[0], xRight, y0);
            g.fillText(bestLines[0], xRight, y0);
            g.strokeText(bestLines[1], xRight, y1);
            g.fillText(bestLines[1], xRight, y1);
          }
          g.restore();
        }
      }

      /* Rim pegs */
      const pegCount = Math.min(n, 48);
      for (let i = 0; i < pegCount; i++) {
        const a = startBase + (i / pegCount) * Math.PI * 2;
        const px = cx + Math.cos(a) * (wheelR + 4);
        const py = cy + Math.sin(a) * (wheelR + 4);
        g.beginPath();
        g.arc(px, py, n > 30 ? 2.2 : 3.8, 0, Math.PI * 2);
        g.fillStyle = i % 2 === 0 ? '#FFB830' : '#1F2437';
        g.fill();
      }

      g.beginPath();
      g.arc(cx, cy, wheelR, 0, Math.PI * 2);
      g.strokeStyle = '#1F2437';
      g.lineWidth = 3;
      g.stroke();
    }

    function updatePointer() {
      pointer.style.transform = `translateX(-50%) rotate(${pointerKick}deg)`;
      pointerKick *= 0.78;
      if (Math.abs(pointerKick) < 0.2) pointerKick = 0;
    }

    function currentTopIndex(curAngle) {
      if (items.length === 0) return -1;
      const slice = (Math.PI * 2) / items.length;
      const norm = ((-curAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      return Math.floor(norm / slice) % items.length;
    }

    function easeOutQuart(t) {
      return 1 - Math.pow(1 - t, 4);
    }

    function start() {
      if (spinning) return;
      if (awaitingRefresh) {
        playNewWheelPop();
        return;
      }
      stopPulse();
      banner.hidden = true;
      items = ctx.getRemaining();
      if (items.length === 0) {
        ctx.onEmpty();
        return;
      }

      spinning = true;
      highlightIndex = -1;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.click();

      const n = items.length;
      const winIndex = Math.floor(Math.random() * n);
      const winner = items[winIndex];
      const slice = (Math.PI * 2) / n;

      const margin = 0.22;
      const offsetInSlice = (margin + Math.random() * (1 - margin * 2)) * slice;
      const desiredNorm = winIndex * slice + offsetInSlice;
      const desiredMod = ((-desiredNorm) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const currentMod = (angle % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      let delta = desiredMod - currentMod;
      if (delta <= 0) delta += Math.PI * 2;

      const extraSpins = 6 + Math.floor(Math.random() * 3);
      const startAngle = angle;
      const targetAngle = startAngle + extraSpins * Math.PI * 2 + delta;
      const duration = 3500 + Math.random() * 800;
      const startTime = performance.now();
      lastPegIndex = currentTopIndex(angle);

      function frame(now) {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        const eased = easeOutQuart(t);
        angle = startAngle + (targetAngle - startAngle) * eased;

        const pegNow = currentTopIndex(angle);
        if (pegNow !== lastPegIndex) {
          lastPegIndex = pegNow;
          pointerKick = -26 + Math.random() * -4;
          const speedRatio = 1 - t;
          ctx.sound.tick(0.85 + speedRatio * 0.4);
        }
        updatePointer();
        draw();

        if (t < 1) {
          rafId = global.requestAnimationFrame(frame);
        } else {
          rafId = null;
          pointerKick = 0;
          updatePointer();
          highlightIndex = winIndex;
          startPulse();
          const showPopup = ctx.getState().showResultPopup;
          if (!showPopup) {
            banner.innerHTML = `<div class="iwb-main"><span class="iwb-star">★</span> ${escapeHtml(winner.label)}</div><div class="iwb-tap">タップしてね ♪</div>`;
            banner.style.borderColor = winner.color || '#FFB830';
            banner.hidden = false;
          }
          spinTimeout = global.setTimeout(() => {
            spinning = false;
            ctx.setBusy(false);
            if (!showPopup) {
              awaitingRefresh = true;
            }
            ctx.onWin(winner, 'roulette', { inlineOnly: !showPopup });
          }, showPopup ? 420 : 120);
        }
      }

      rafId = global.requestAnimationFrame(frame);
    }

    function escapeHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function onWheelClick(e) {
      e.preventDefault();
      e.stopPropagation();
      if (spinning) return;
      if (awaitingRefresh) playNewWheelPop();
      else start();
    }

    centerBtn.addEventListener('click', onWheelClick);
    canvas.addEventListener('click', onWheelClick);
    banner.addEventListener('click', onWheelClick);
    /* 当選後はステージのどこをタップしても次の新ルーレットへ！ */
    wrap.addEventListener('click', (e) => {
      if (awaitingRefresh && !spinning) {
        e.preventDefault();
        playNewWheelPop();
      }
    });

    syncItems();
    resize();

    return {
      render: syncItems,
      start,
      reset() {
        if (rafId) global.cancelAnimationFrame(rafId);
        if (spinTimeout) global.clearTimeout(spinTimeout);
        stopPulse();
        spinning = false;
        angle = 0;
        pointerKick = 0;
        updatePointer();
        highlightIndex = -1;
        banner.hidden = true;
        ctx.setBusy(false);
        syncItems();
      },
      resize,
      onStateChange(reason) {
        if (reason === 'textColor') {
          draw();
          return;
        }
        if (reason === 'win' && !ctx.getState().showResultPopup) {
          /* ポップアップOFF時は強調表示を残す */
          return;
        }
        if (!spinning && reason !== 'resultsPanel' && reason !== 'popupOption' && reason !== 'sound') {
          syncItems();
        }
      },
      destroy() {
        if (rafId) global.cancelAnimationFrame(rafId);
        if (spinTimeout) global.clearTimeout(spinTimeout);
        stopPulse();
        centerBtn.removeEventListener('click', onWheelClick);
        canvas.removeEventListener('click', onWheelClick);
      }
    };
  }

  KP.registry.register({
    id: 'roulette',
    label: 'ルーレット',
    fullLabel: 'ルーレット抽選',
    category: 'pick',
    order: 1,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>',
    create: createRoulette
  });
})(window);
