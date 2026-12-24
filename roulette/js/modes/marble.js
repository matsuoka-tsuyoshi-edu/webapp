/**
 * KirariPick Mode: Marble Run Race (ビー玉レース — 順番ぎめ)
 * 木製コースのピンとスロープをビー玉がコロコロ転がって順番が決まる！
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  function createMarbleRace(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-marble';
    wrap.innerHTML = `
      <div class="marble-toolbar">
        <button type="button" class="stage-pill-btn primary marble-start-btn">スタート！</button>
        <button type="button" class="stage-pill-btn marble-course-btn">コース変更</button>
        <span class="marble-info"></span>
      </div>
      <div class="marble-board">
        <canvas class="marble-canvas" aria-label="ビー玉レースコース"></canvas>
      </div>
    `;
    container.appendChild(wrap);

    const boardEl = wrap.querySelector('.marble-board');
    const canvas = wrap.querySelector('.marble-canvas');
    const g = canvas.getContext('2d');
    const startBtn = wrap.querySelector('.marble-start-btn');
    const courseBtn = wrap.querySelector('.marble-course-btn');
    const infoEl = wrap.querySelector('.marble-info');

    let items = [];
    let marbles = [];
    let pegs = [];
    let ramps = [];
    let state = 'idle'; // 'idle' | 'running' | 'finished'
    let rafId = null;
    let cw = 720, ch = 520;
    let finishCount = 0;
    let lastClinkTime = 0;
    let gateOpen = false;

    function buildCourse() {
      pegs = [];
      ramps = [];
      /* ジグザグ木製スロープ（すべての谷間にビー玉がスイスイ落ちる広い穴を確保！） */
      const gapTop = 0.085 + Math.random() * 0.03;
      const gapMid = 0.095 + Math.random() * 0.03;
      ramps.push({ x1: 0.02, y1: 0.23, x2: 0.50 - gapTop, y2: 0.34 });
      ramps.push({ x1: 0.98, y1: 0.23, x2: 0.50 + gapTop, y2: 0.34 });
      ramps.push({ x1: 0.14, y1: 0.50, x2: 0.50 - gapMid, y2: 0.61 });
      ramps.push({ x1: 0.86, y1: 0.50, x2: 0.50 + gapMid, y2: 0.61 });
      /* 上段＆中段の振り分けピン（スロープ下と干渉しない高さ） */
      const pinBands = [
        { y: 0.16, cols: 7, span: 0.72 },
        { y: 0.42, cols: 6, span: 0.66 },
        { y: 0.71, cols: 8, span: 0.78 },
        { y: 0.80, cols: 7, span: 0.70 }
      ];
      pinBands.forEach((band) => {
        for (let c = 0; c < band.cols; c++) {
          const x = (0.5 - band.span / 2) + (c / Math.max(1, band.cols - 1)) * band.span;
          pegs.push({
            x: x + (Math.random() - 0.5) * 0.028,
            y: band.y + (Math.random() - 0.5) * 0.02,
            r: 0.013
          });
        }
      });
    }

    function setupMarbles() {
      if (rafId) { global.cancelAnimationFrame(rafId); rafId = null; }
      state = 'idle';
      gateOpen = false;
      finishCount = 0;
      startBtn.disabled = false;
      courseBtn.disabled = false;
      ctx.setBusy(false);

      items = ctx.getRemaining();
      const n = items.length;
      const rad = n <= 8 ? 19 : n <= 16 ? 15 : n <= 24 ? 12.5 : 10.5;
      marbles = items.map((it, i) => {
        const span = Math.min(0.84, Math.max(0.28, n * 0.07));
        const startX = n === 1 ? 0.5 : (0.5 - span / 2) + (i / (n - 1)) * span;
        return {
          item: it,
          x: startX * cw + (Math.random() - 0.5) * 4,
          y: ch * 0.065,
          vx: (Math.random() - 0.5) * 0.6,
          vy: 0,
          r: rad,
          finished: false,
          rank: 0,
          stuckFrames: 0
        };
      });
      infoEl.textContent = n === 0 ? '出場者がありません' : `${n}個のビー玉が転がります！`;
      draw();
    }

    function resize() {
      const rect = boardEl.getBoundingClientRect();
      cw = Math.max(280, Math.floor(rect.width - 10));
      ch = Math.max(260, Math.floor(rect.height - 10));
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      canvas.style.width = cw + 'px';
      canvas.style.height = ch + 'px';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (state === 'idle') setupMarbles();
      else draw();
    }

    function collideSegment(m, x1, y1, x2, y2) {
      const dx = x2 - x1, dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) return;
      const t = Math.max(0, Math.min(1, ((m.x - x1) * dx + (m.y - y1) * dy) / lenSq));
      const cx = x1 + t * dx;
      const cy = y1 + t * dy;
      const distX = m.x - cx, distY = m.y - cy;
      const dist = Math.hypot(distX, distY);
      const minD = m.r + 5;
      if (dist > 0.001 && dist < minD) {
        const nx = distX / dist, ny = distY / dist;
        m.x = cx + nx * minD;
        m.y = cy + ny * minD;
        const vn = m.vx * nx + m.vy * ny;
        if (vn < 0) {
          m.vx -= 1.38 * vn * nx;
          m.vy -= 1.38 * vn * ny;
        }
      }
    }

    function stepPhysics() {
      const gravity = 0.24;
      const finishY = ch * 0.90;
      let allDone = true;

      for (let i = 0; i < marbles.length; i++) {
        const m = marbles[i];
        if (m.finished) continue;
        allDone = false;

        m.vy += gravity;
        m.vx *= 0.996;
        m.vy *= 0.996;

        /* 過度な加速防止 */
        const spd = Math.hypot(m.vx, m.vy);
        if (spd > 9.5) { m.vx *= 9.5 / spd; m.vy *= 9.5 / spd; }

        m.x += m.vx;
        m.y += m.vy;

        /* 左右の壁 */
        if (m.x < m.r + 10) { m.x = m.r + 10; m.vx = Math.abs(m.vx) * 0.72 + 0.3; }
        if (m.x > cw - m.r - 10) { m.x = cw - m.r - 10; m.vx = -Math.abs(m.vx) * 0.72 - 0.3; }

        /* スロープとの衝突 */
        for (let r = 0; r < ramps.length; r++) {
          const rp = ramps[r];
          collideSegment(m, rp.x1 * cw, rp.y1 * ch, rp.x2 * cw, rp.y2 * ch);
        }

        /* 真鍮ピンとの衝突 */
        for (let p = 0; p < pegs.length; p++) {
          const pg = pegs[p];
          const px = pg.x * cw, py = pg.y * ch;
          const pr = pg.r * Math.min(cw, ch);
          const dx = m.x - px, dy = m.y - py;
          const d = Math.hypot(dx, dy);
          const minD = m.r + pr;
          if (d > 0.001 && d < minD) {
            const nx = dx / d, ny = dy / d;
            m.x = px + nx * minD;
            m.y = py + ny * minD;
            const vn = m.vx * nx + m.vy * ny;
            if (vn < 0) {
              m.vx -= 1.55 * vn * nx + (Math.random() - 0.5) * 0.8;
              m.vy -= 1.55 * vn * ny;
              const now = performance.now();
              if (now - lastClinkTime > 90) {
                lastClinkTime = now;
                ctx.sound.marbleClink();
              }
            }
          }
        }

        /* 詰まり防止（万が一止まったら中央方向へそっと押して必ずゴール！） */
        if (Math.hypot(m.vx, m.vy) < 0.45) {
          m.stuckFrames++;
          if (m.stuckFrames > 10) {
            const towardCenter = m.x < cw * 0.5 ? 1 : -1;
            m.vx += towardCenter * 1.8;
            m.vy += 0.9;
            m.stuckFrames = 0;
          }
        } else {
          m.stuckFrames = 0;
        }

        /* ゴールライン通過！ */
        if (m.y >= finishY) {
          m.finished = true;
          m.y = finishY + 14;
          finishCount++;
          m.rank = finishCount;
          ctx.sound.slotStop((m.rank - 1) % 3);
          ctx.onWin(m.item, 'marble', {
            inlineOnly: true,
            skipAutoLast: true,
            orderNum: m.rank,
            note: `ビー玉:${m.rank}着`
          });
          infoEl.textContent = `${finishCount} / ${marbles.length} ゴール！`;
        }
      }

      /* ビー玉同士の衝突 */
      for (let i = 0; i < marbles.length; i++) {
        const a = marbles[i];
        if (a.finished) continue;
        for (let j = i + 1; j < marbles.length; j++) {
          const b = marbles[j];
          if (b.finished) continue;
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          const minD = a.r + b.r;
          if (d > 0.001 && d < minD) {
            const nx = dx / d, ny = dy / d;
            const ov = (minD - d) * 0.5;
            a.x -= nx * ov; a.y -= ny * ov;
            b.x += nx * ov; b.y += ny * ov;
            const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const imp = -0.82 * vn;
              a.vx -= imp * nx; a.vy -= imp * ny;
              b.vx += imp * nx; b.vy += imp * ny;
            }
          }
        }
      }

      if (allDone && marbles.length > 0) {
        rafId = null;
        state = 'finished';
        startBtn.disabled = false;
        courseBtn.disabled = false;
        ctx.setBusy(false);
        ctx.sound.allDone();
        ctx.toast('🔮 すべてのビー玉がゴールしました！', 3400);
      }
    }

    function draw() {
      /* 温かみのある木製ボード背景 */
      const bg = g.createLinearGradient(0, 0, 0, ch);
      bg.addColorStop(0, '#FFFBEB');
      bg.addColorStop(1, '#FDE68A');
      g.fillStyle = bg;
      g.fillRect(0, 0, cw, ch);

      /* 左右フレーム */
      g.fillStyle = '#92400E';
      g.fillRect(0, 0, 10, ch);
      g.fillRect(cw - 10, 0, 10, ch);

      /* スタートゲート */
      if (!gateOpen) {
        g.strokeStyle = '#DC2626';
        g.lineWidth = 6;
        g.setLineDash([12, 8]);
        g.beginPath(); g.moveTo(12, ch * 0.11); g.lineTo(cw - 12, ch * 0.11); g.stroke();
        g.setLineDash([]);
      }

      /* 木製スロープ */
      g.strokeStyle = '#78350F';
      g.lineWidth = 10;
      g.lineCap = 'round';
      ramps.forEach((rp) => {
        g.beginPath();
        g.moveTo(rp.x1 * cw, rp.y1 * ch);
        g.lineTo(rp.x2 * cw, rp.y2 * ch);
        g.stroke();
      });

      /* 真鍮ピン */
      pegs.forEach((pg) => {
        const px = pg.x * cw, py = pg.y * ch;
        const pr = pg.r * Math.min(cw, ch);
        g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2);
        g.fillStyle = '#D97706';
        g.fill();
        g.strokeStyle = '#451A03';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.65)';
        g.beginPath(); g.arc(px - pr * 0.3, py - pr * 0.3, pr * 0.32, 0, Math.PI * 2); g.fill();
      });

      /* チェッカー・ゴールライン */
      const fy = ch * 0.90;
      const sq = 16;
      for (let x = 10; x < cw - 10; x += sq) {
        const idx = Math.floor(x / sq);
        g.fillStyle = idx % 2 === 0 ? '#1F2437' : '#FFFFFF';
        g.fillRect(x, fy, Math.min(sq, cw - 10 - x), 10);
      }

      /* ビー玉たち */
      marbles.forEach((m) => {
        g.save();
        g.translate(m.x, m.y);
        const grd = g.createRadialGradient(-m.r * 0.32, -m.r * 0.32, m.r * 0.1, 0, 0, m.r);
        grd.addColorStop(0, '#FFFFFF');
        grd.addColorStop(0.32, m.item.color || '#74C0FC');
        grd.addColorStop(1, m.item.color || '#1D4ED8');
        g.beginPath(); g.arc(0, 0, m.r, 0, Math.PI * 2);
        g.fillStyle = grd;
        g.fill();
        g.strokeStyle = '#1F2437';
        g.lineWidth = 2;
        g.stroke();

        /* ラベル（短く見やすく） */
        const txt = String(m.item.label || '').slice(0, m.r >= 16 ? 3 : 2);
        const fs = Math.max(8, Math.floor(m.r * 0.72));
        g.font = `900 ${fs}px sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 2.5;
        g.strokeText(txt, 0, 0.5);
        g.fillStyle = '#111827';
        g.fillText(txt, 0, 0.5);
        g.restore();
      });
    }

    function loop() {
      stepPhysics();
      draw();
      if (state === 'running') {
        rafId = global.requestAnimationFrame(loop);
      }
    }

    function startRace() {
      if (state === 'running') return;
      if (state === 'finished') {
        setupMarbles();
      }
      if (marbles.length === 0) { ctx.onEmpty(); return; }
      gateOpen = true;
      state = 'running';
      startBtn.disabled = true;
      courseBtn.disabled = true;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.countdownBeep(true);
      infoEl.textContent = 'コロコロ… 誰が1着かな？';
      marbles.forEach((m) => {
        m.vx = (Math.random() - 0.5) * 2.2;
        m.vy = 0.6 + Math.random() * 1.1;
      });
      rafId = global.requestAnimationFrame(loop);
    }

    startBtn.addEventListener('click', startRace);
    courseBtn.addEventListener('click', () => {
      if (state === 'running') return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      buildCourse();
      setupMarbles();
    });
    canvas.addEventListener('click', () => {
      if (state === 'idle') startRace();
    });

    buildCourse();
    resize();

    return {
      render: setupMarbles,
      start: startRace,
      reset() { buildCourse(); setupMarbles(); },
      resize,
      onStateChange(reason) {
        if (reason === 'win' || reason === 'resultsPanel' || reason === 'popupOption' || reason === 'sound' || reason === 'textColor') return;
        if (state === 'idle') setupMarbles();
      },
      destroy() { if (rafId) global.cancelAnimationFrame(rafId); }
    };
  }

  KP.registry.register({
    id: 'marble',
    label: 'ビー玉',
    fullLabel: 'ビー玉レース',
    category: 'order',
    inOverflow: true,
    order: 9,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="10" r="4.5"/><circle cx="16.5" cy="14.5" r="4"/><path d="M7.5 8.5a2 2 0 0 1 2-1"/><path d="M15 13a1.5 1.5 0 0 1 1.5-1"/></svg>',
    create: createMarbleRace
  });
})(window);
