/**
 * KirariPick Mode: Garapon (商店街のガラポン抽選器)
 * クルクル回して、コロリン♪とお皿の上に番号ボールが出てくる！
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function isDarkColor(hex) {
    const h = String(hex || '#111827').replace('#', '');
    if (h.length !== 6) return true;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (r * 0.299 + g * 0.587 + b * 0.114) < 140;
  }

  function createGarapon(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-garapon';
    wrap.innerHTML = `
      <div class="garapon-stage">
        <canvas class="garapon-canvas" aria-label="ガラポン抽選器"></canvas>
        <button type="button" class="garapon-spin-hotspot" aria-label="ガラポンのハンドルを回す">
          <span>回す！</span>
        </button>
        <div class="garapon-dish-ball" hidden>
          <span class="gdb-gloss"></span>
          <span class="gdb-label"></span>
        </div>
        <div class="garapon-hint">ドラムかハンドルをタップして回してね！</div>
      </div>
    `;
    container.appendChild(wrap);

    const stage = wrap.querySelector('.garapon-stage');
    const canvas = wrap.querySelector('.garapon-canvas');
    const g = canvas.getContext('2d');
    const hotspot = wrap.querySelector('.garapon-spin-hotspot');
    const dishBall = wrap.querySelector('.garapon-dish-ball');
    const dishBallLabel = wrap.querySelector('.gdb-label');
    const hintEl = wrap.querySelector('.garapon-hint');

    let items = [];
    let angle = 0;
    let spinning = false;
    let rafId = null;
    let timers = [];
    let cw = 540;
    let ch = 460;
    let lastRattleStep = -1;

    function clearAll() {
      if (rafId) { global.cancelAnimationFrame(rafId); rafId = null; }
      timers.forEach((id) => global.clearTimeout(id));
      timers = [];
    }

    function syncItems() {
      items = ctx.getRemaining();
      draw();
      if (items.length === 0) {
        hintEl.textContent = '全員決定しました！';
      } else {
        hintEl.textContent = 'ドラムかハンドルをタップして回してね！';
      }
    }

    function resize() {
      const rect = container.getBoundingClientRect();
      cw = Math.max(260, Math.min(rect.width - 12, 680));
      ch = Math.max(260, Math.min(rect.height - 28, 560));
      stage.style.width = cw + 'px';
      stage.style.height = ch + 'px';

      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function drawOctagon(cx, cy, r, rot) {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = rot + (i * Math.PI) / 4;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    }

    function draw() {
      g.clearRect(0, 0, cw, ch);
      const scale = Math.min(cw / 560, ch / 460);
      const cx = cw * 0.45;
      const cy = ch * 0.44;
      const drumR = 148 * scale;

      /* Wooden base shadow */
      g.save();
      g.fillStyle = 'rgba(31, 36, 55, 0.14)';
      g.beginPath();
      g.ellipse(cw * 0.50, ch * 0.89, 215 * scale, 18 * scale, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();

      /* Wooden A-frame stand */
      g.save();
      g.strokeStyle = '#6E4726';
      g.fillStyle = '#8B5A2B';
      g.lineWidth = 4 * scale;
      g.lineJoin = 'round';
      // Back base plank
      g.beginPath();
      g.roundRect(cx - 175 * scale, ch * 0.81, 340 * scale, 26 * scale, 8 * scale);
      g.fill();
      g.stroke();
      // Left leg
      g.beginPath();
      g.moveTo(cx - 10 * scale, cy);
      g.lineTo(cx - 135 * scale, ch * 0.82);
      g.lineTo(cx - 98 * scale, ch * 0.82);
      g.lineTo(cx + 18 * scale, cy);
      g.closePath();
      g.fill();
      g.stroke();
      // Right leg
      g.beginPath();
      g.moveTo(cx + 10 * scale, cy);
      g.lineTo(cx + 128 * scale, ch * 0.82);
      g.lineTo(cx + 90 * scale, ch * 0.82);
      g.lineTo(cx - 18 * scale, cy);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();

      /* Side wooden chute pointing right toward the dish */
      const dishX = cw * 0.78;
      const dishY = ch * 0.80;
      g.save();
      g.strokeStyle = '#5C3A1D';
      g.fillStyle = '#A97142';
      g.lineWidth = 3.5 * scale;
      g.beginPath();
      g.moveTo(cx + drumR * 0.65, cy + drumR * 0.56);
      g.lineTo(dishX - 18 * scale, dishY - 22 * scale);
      g.lineTo(dishX - 24 * scale, dishY - 6 * scale);
      g.lineTo(cx + drumR * 0.52, cy + drumR * 0.70);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();

      /* Hexagonal / Octagonal rotating wooden drum */
      g.save();
      g.translate(cx, cy);
      g.rotate(angle);

      // Outer shadow
      g.save();
      g.shadowColor = 'rgba(31, 36, 55, 0.24)';
      g.shadowBlur = 18 * scale;
      g.shadowOffsetY = 8 * scale;
      drawOctagon(0, 0, drumR, 0);
      const woodGrad = g.createLinearGradient(-drumR, -drumR, drumR, drumR);
      woodGrad.addColorStop(0, '#E8B878');
      woodGrad.addColorStop(0.5, '#C88E4B');
      woodGrad.addColorStop(1, '#9E6B32');
      g.fillStyle = woodGrad;
      g.fill();
      g.restore();

      // Wood grain bands on each edge
      drawOctagon(0, 0, drumR, 0);
      g.strokeStyle = '#5C3A1D';
      g.lineWidth = 6 * scale;
      g.stroke();

      // Inner decorative brass rim
      drawOctagon(0, 0, drumR * 0.82, 0);
      g.fillStyle = '#7F5127';
      g.fill();
      g.strokeStyle = '#FFD166';
      g.lineWidth = 3.5 * scale;
      g.stroke();

      // Corner brass rivets
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        g.beginPath();
        g.arc(Math.cos(a) * drumR * 0.91, Math.sin(a) * drumR * 0.91, 5.5 * scale, 0, Math.PI * 2);
        g.fillStyle = '#FFE47A';
        g.fill();
        g.strokeStyle = '#5C3A1D';
        g.lineWidth = 1.5;
        g.stroke();
      }

      // Colorful balls peeking through drum center window
      g.save();
      g.beginPath();
      g.arc(0, 0, drumR * 0.56, 0, Math.PI * 2);
      g.fillStyle = '#3B2818';
      g.fill();
      g.clip();
      const showBalls = Math.min(items.length || 8, 12);
      for (let i = 0; i < showBalls; i++) {
        const ba = (i / Math.max(1, showBalls)) * Math.PI * 2 + 0.3;
        const br = (i % 2 === 0 ? 0.28 : 0.42) * drumR;
        const bx = Math.cos(ba) * br;
        const by = Math.sin(ba) * br;
        const col = items[i] ? items[i].color : KP.store.PALETTE[i % KP.store.PALETTE.length];
        g.beginPath();
        g.arc(bx, by, 18 * scale, 0, Math.PI * 2);
        g.fillStyle = col;
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.beginPath();
        g.arc(bx - 5 * scale, by - 5 * scale, 5 * scale, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();

      // Center axle & brass crank handle
      g.beginPath();
      g.arc(0, 0, 22 * scale, 0, Math.PI * 2);
      g.fillStyle = '#FFB830';
      g.fill();
      g.strokeStyle = '#5C3A1D';
      g.lineWidth = 3 * scale;
      g.stroke();

      // Crank arm
      g.strokeStyle = '#5C3A1D';
      g.lineWidth = 14 * scale;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(drumR * 0.72, 0);
      g.stroke();
      g.strokeStyle = '#FFD166';
      g.lineWidth = 8 * scale;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(drumR * 0.72, 0);
      g.stroke();

      // Crank wooden knob
      g.beginPath();
      g.arc(drumR * 0.72, 0, 18 * scale, 0, Math.PI * 2);
      g.fillStyle = '#FF5C5C';
      g.fill();
      g.strokeStyle = '#FFFFFF';
      g.lineWidth = 3 * scale;
      g.stroke();

      g.restore();

      /* White porcelain receiving dish (お皿) */
      g.save();
      g.fillStyle = 'rgba(31, 36, 55, 0.16)';
      g.beginPath();
      g.ellipse(dishX, dishY + 12 * scale, 78 * scale, 22 * scale, 0, 0, Math.PI * 2);
      g.fill();

      const dishGrad = g.createLinearGradient(dishX, dishY - 22 * scale, dishX, dishY + 20 * scale);
      dishGrad.addColorStop(0, '#FFFFFF');
      dishGrad.addColorStop(1, '#E2E8F0');
      g.fillStyle = dishGrad;
      g.strokeStyle = '#FF5C5C';
      g.lineWidth = 5 * scale;
      g.beginPath();
      g.ellipse(dishX, dishY, 74 * scale, 25 * scale, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      g.fillStyle = '#F8FAFC';
      g.beginPath();
      g.ellipse(dishX, dishY - 2 * scale, 56 * scale, 16 * scale, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();

      /* Position hotspot button nicely near center/handle */
      hotspot.style.left = (cx) + 'px';
      hotspot.style.top = (cy) + 'px';
      hotspot.style.width = Math.max(76, drumR * 0.85) + 'px';
      hotspot.style.height = Math.max(76, drumR * 0.85) + 'px';

      /* Keep dish ball anchored on dish if visible */
      const ballSize = Math.max(74, Math.min(118, 108 * scale));
      dishBall.style.width = ballSize + 'px';
      dishBall.style.height = ballSize + 'px';
      dishBall.style.left = (dishX - ballSize / 2) + 'px';
      dishBall.style.top = (dishY - ballSize * 0.88) + 'px';
    }

    function start() {
      if (spinning) return;
      items = ctx.getRemaining();
      if (items.length === 0) {
        ctx.onEmpty();
        return;
      }

      spinning = true;
      dishBall.hidden = true;
      dishBall.classList.remove('is-dropping');
      hotspot.disabled = true;
      hintEl.textContent = 'カラコロ… カラコロ…！';
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.click();

      const winner = items[Math.floor(Math.random() * items.length)];
      const startAngle = angle;
      const targetAngle = angle + Math.PI * 2 * (4.5 + Math.random() * 1.5);
      const duration = 2600;
      const t0 = performance.now();
      lastRattleStep = -1;

      function frame(now) {
        const t = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        angle = startAngle + (targetAngle - startAngle) * eased;

        const rattleStep = Math.floor(angle / (Math.PI / 4));
        if (rattleStep !== lastRattleStep) {
          lastRattleStep = rattleStep;
          ctx.sound.garaponRattle(rattleStep);
        }

        draw();

        if (t < 1) {
          rafId = global.requestAnimationFrame(frame);
        } else {
          rafId = null;
          /* お皿にコロリン♪と玉が出る！ */
          const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';
          const bg = winner.color || '#FFD166';
          dishBall.style.background = `radial-gradient(circle at 32% 28%, #FFFFFF 0%, ${bg} 34%, ${bg} 100%)`;
          dishBallLabel.style.color = textColor;
          dishBallLabel.textContent = winner.label;
          if (!isDarkColor(textColor)) {
            dishBallLabel.style.textShadow = '0 2px 4px rgba(17,24,39,0.5)';
          } else {
            dishBallLabel.style.textShadow = '0 1px 2px rgba(255,255,255,0.65)';
          }
          dishBall.hidden = false;
          void dishBall.offsetWidth;
          dishBall.classList.add('is-dropping');
          ctx.sound.ballDrop();
          hintEl.textContent = `コロリン♪「${winner.label}」が出ました！`;

          const showPopup = ctx.getState().showResultPopup;
          timers.push(global.setTimeout(() => {
            spinning = false;
            hotspot.disabled = false;
            ctx.setBusy(false);
            ctx.onWin(winner, 'garapon', { inlineOnly: !showPopup });
          }, showPopup ? 780 : 280));
        }
      }

      rafId = global.requestAnimationFrame(frame);
    }

    hotspot.addEventListener('click', start);
    canvas.addEventListener('click', start);

    syncItems();
    resize();

    return {
      render() {
        dishBall.hidden = true;
        syncItems();
      },
      start,
      reset() {
        clearAll();
        spinning = false;
        hotspot.disabled = false;
        dishBall.hidden = true;
        ctx.setBusy(false);
        syncItems();
      },
      resize,
      onStateChange(reason) {
        if (reason === 'textColor') {
          dishBallLabel.style.color = ctx.getState().labelTextColor || '#111827';
          return;
        }
        if (reason === 'win' && !ctx.getState().showResultPopup) return;
        if (!spinning && reason !== 'resultsPanel' && reason !== 'popupOption' && reason !== 'sound') {
          syncItems();
        }
      },
      destroy() {
        clearAll();
        hotspot.removeEventListener('click', start);
        canvas.removeEventListener('click', start);
      }
    };
  }

  KP.registry.register({
    id: 'garapon',
    label: 'ガラポン',
    fullLabel: '商店街のガラポン抽選',
    order: 5,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 18 6 20 12 17 17 11 18 6 14 5 8 8 4"/><circle cx="12.5" cy="10.5" r="2"/><path d="M5 21h14M9 17l-2 4M16 17l2 4"/></svg>',
    create: createGarapon
  });
})(window);
