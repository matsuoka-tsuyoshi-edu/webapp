/**
 * KirariPick Mode: Roulette (ルーレット)
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  function truncateLabel(text, maxChars) {
    const s = String(text || '');
    if (s.length <= maxChars) return s;
    return s.slice(0, Math.max(1, maxChars - 1)) + '…';
  }

  function createRoulette(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-roulette';
    wrap.innerHTML = `
      <div class="roulette-stage">
        <div class="roulette-glow" aria-hidden="true"></div>
        <canvas class="roulette-canvas" role="img" aria-label="ルーレット盤"></canvas>
        <div class="roulette-pointer" aria-hidden="true">
          <svg viewBox="0 0 48 56" width="44" height="52">
            <defs>
              <linearGradient id="kpPtrGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#FFE680"/>
                <stop offset="55%" stop-color="#FFB830"/>
                <stop offset="100%" stop-color="#F59E0B"/>
              </linearGradient>
            </defs>
            <path d="M24 52 L5 10 Q24 2 43 10 Z" fill="url(#kpPtrGrad)" stroke="#1F2437" stroke-width="3.5" stroke-linejoin="round"/>
            <circle cx="24" cy="14" r="5" fill="#FFFFFF" stroke="#1F2437" stroke-width="2.5"/>
          </svg>
        </div>
        <button type="button" class="roulette-center-btn" aria-label="ルーレットを回す">
          <span class="center-star" aria-hidden="true">✦</span>
          <span class="center-text">SPIN</span>
        </button>
      </div>
    `;
    container.appendChild(wrap);

    const stage = wrap.querySelector('.roulette-stage');
    const canvas = wrap.querySelector('.roulette-canvas');
    const pointer = wrap.querySelector('.roulette-pointer');
    const centerBtn = wrap.querySelector('.roulette-center-btn');
    const g = canvas.getContext('2d');

    let items = [];
    let angle = 0; // radians, 0 = default slice 0 starts at -90deg (top)
    let spinning = false;
    let highlightIndex = -1;
    let rafId = null;
    let lastPegIndex = -1;
    let pointerKick = 0;
    let sizePx = 320;
    let spinTimeout = null;

    function syncItems() {
      items = ctx.getRemaining();
      highlightIndex = -1;
      draw();
    }

    function resize() {
      const rect = container.getBoundingClientRect();
      const pad = Math.min(rect.width, rect.height) < 340 ? 12 : 20;
      const maxDim = Math.min(rect.width - pad * 2, rect.height - pad * 2, 580);
      sizePx = Math.max(180, Math.floor(maxDim));
      stage.style.width = sizePx + 'px';
      stage.style.height = sizePx + 'px';

      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(sizePx * dpr);
      canvas.height = Math.floor(sizePx * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      const centerSize = Math.max(54, Math.min(82, Math.floor(sizePx * 0.21)));
      centerBtn.style.width = centerSize + 'px';
      centerBtn.style.height = centerSize + 'px';
      centerBtn.style.fontSize = Math.max(11, Math.floor(centerSize * 0.2)) + 'px';

      draw();
    }

    function draw() {
      const w = sizePx;
      const cx = w / 2;
      const cy = w / 2;
      const outerR = Math.max(60, w / 2 - 12);
      const wheelR = outerR - 8;

      g.clearRect(0, 0, w, w);

      /* Outer soft bezel */
      g.save();
      g.shadowColor = 'rgba(31, 36, 55, 0.18)';
      g.shadowBlur = 22;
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
        g.font = '700 ' + Math.max(14, Math.floor(w * 0.055)) + 'px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('対象がありません', cx, cy);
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
          g.save();
          g.fillStyle = 'rgba(255, 255, 255, 0.34)';
          g.fill();
          g.strokeStyle = '#FFE47A';
          g.lineWidth = 4;
          g.stroke();
          g.restore();
        } else {
          g.strokeStyle = 'rgba(255,255,255,0.92)';
          g.lineWidth = n > 30 ? 1 : 2.2;
          g.stroke();
        }

        /* Label */
        const showLabel = n <= 48 || i % Math.ceil(n / 24) === 0 || isHi;
        if (showLabel) {
          const mid = a0 + slice / 2;
          const fontSize = Math.max(
            9,
            Math.min(
              n <= 8 ? 22 : n <= 16 ? 17 : n <= 24 ? 13 : 11,
              Math.floor((wheelR * slice) * 0.56),
              Math.floor(wheelR * 0.145)
            )
          );
          const maxChars = n <= 10 ? 9 : n <= 20 ? 7 : 5;
          const text = truncateLabel(item.label, maxChars);

          g.save();
          g.translate(cx, cy);
          g.rotate(mid);
          g.textAlign = 'right';
          g.textBaseline = 'middle';
          g.font = '800 ' + fontSize + 'px "Hiragino Maru Gothic ProN", "Hiragino Sans", "Yu Gothic UI", system-ui, sans-serif';
          g.fillStyle = '#FFFFFF';
          g.shadowColor = 'rgba(20, 24, 42, 0.38)';
          g.shadowBlur = 3;
          g.shadowOffsetY = 1;
          g.fillText(text, wheelR - Math.max(14, wheelR * 0.095), 0);
          g.restore();
        }
      }

      /* Rim dots (pegs) */
      const pegCount = Math.min(n, 48);
      for (let i = 0; i < pegCount; i++) {
        const a = startBase + (i / pegCount) * Math.PI * 2;
        const px = cx + Math.cos(a) * (wheelR + 3.5);
        const py = cy + Math.sin(a) * (wheelR + 3.5);
        g.beginPath();
        g.arc(px, py, n > 30 ? 2 : 3.2, 0, Math.PI * 2);
        g.fillStyle = i % 2 === 0 ? '#FFB830' : '#1F2437';
        g.fill();
      }

      /* Crisp inner rim stroke */
      g.beginPath();
      g.arc(cx, cy, wheelR, 0, Math.PI * 2);
      g.strokeStyle = '#1F2437';
      g.lineWidth = 2.5;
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

      /* Target angle so the pointer (-PI/2) lands safely inside slice winIndex */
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
      const duration = 3600 + Math.random() * 900;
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
          pointerKick = -24 + Math.random() * -4;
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
          draw();
          spinTimeout = global.setTimeout(() => {
            spinning = false;
            ctx.setBusy(false);
            ctx.onWin(winner, 'roulette');
          }, 420);
        }
      }

      rafId = global.requestAnimationFrame(frame);
    }

    function onWheelClick(e) {
      e.preventDefault();
      if (!spinning) start();
    }

    centerBtn.addEventListener('click', onWheelClick);
    canvas.addEventListener('click', onWheelClick);

    syncItems();
    resize();

    return {
      render: syncItems,
      start,
      reset() {
        if (rafId) global.cancelAnimationFrame(rafId);
        if (spinTimeout) global.clearTimeout(spinTimeout);
        spinning = false;
        angle = 0;
        pointerKick = 0;
        updatePointer();
        highlightIndex = -1;
        ctx.setBusy(false);
        syncItems();
      },
      resize,
      onStateChange() {
        if (!spinning) {
          syncItems();
        }
      },
      getActionState() {
        return {
          label: spinning ? '回転中…' : 'まわす！',
          disabled: spinning,
          isStop: false
        };
      },
      destroy() {
        if (rafId) global.cancelAnimationFrame(rafId);
        if (spinTimeout) global.clearTimeout(spinTimeout);
        centerBtn.removeEventListener('click', onWheelClick);
        canvas.removeEventListener('click', onWheelClick);
      }
    };
  }

  KP.registry.register({
    id: 'roulette',
    label: 'ルーレット',
    fullLabel: 'ルーレット抽選',
    order: 1,
    actionLabel: 'まわす！',
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>',
    create: createRoulette
  });
})(window);
