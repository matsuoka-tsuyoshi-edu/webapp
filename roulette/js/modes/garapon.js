/**
 * KirariPick Mode: Garapon (商店街のガラポン抽選器 v2.2)
 * ・左寄せ＆今の約1.7倍で画面いっぱいにドーンと大きく表示！
 * ・中央ボタンの文字は「タップ」（ドラッグせずワンタップでOK）
 * ・内部のボールに本格的な重力・衝突・攪拌物理シミュレーションを実装！
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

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
        <button type="button" class="garapon-spin-hotspot" aria-label="ガラポンをタップして回す">
          <span>タップ</span>
        </button>
        <div class="garapon-dish-ball" hidden>
          <span class="gdb-gloss"></span>
          <span class="gdb-label"></span>
        </div>
        <div class="garapon-hint">ドラムか「タップ」を押すとカラコロ回ります♪</div>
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
    let angVel = 0;
    let spinning = false;
    let balls = []; // { x, y, vx, vy, r, color, label }
    let physicsRaf = null;
    let spinRaf = null;
    let timers = [];
    let cw = 720;
    let ch = 600;
    let lastRattleStep = -1;

    function clearAll() {
      if (spinRaf) { global.cancelAnimationFrame(spinRaf); spinRaf = null; }
      if (physicsRaf) { global.cancelAnimationFrame(physicsRaf); physicsRaf = null; }
      timers.forEach((id) => global.clearTimeout(id));
      timers = [];
    }

    function initBalls() {
      balls = [];
      const count = Math.min(items.length, 24);
      for (let i = 0; i < count; i++) {
        const it = items[i];
        const col = it ? it.color : KP.store.PALETTE[i % KP.store.PALETTE.length];
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * 0.45;
        balls.push({
          itemId: it ? it.id : null,
          x: Math.cos(a) * d,
          y: 0.15 + Math.sin(a) * d * 0.6,
          vx: (Math.random() - 0.5) * 0.015,
          vy: 0,
          r: count <= 10 ? 0.175 : count <= 18 ? 0.155 : 0.135,
          color: col
        });
      }
    }

    function removeBallForItem(itemId) {
      const idx = balls.findIndex((b) => b.itemId === itemId);
      if (idx >= 0) balls.splice(idx, 1);
      else if (balls.length > 0) balls.pop();
    }

    let settling = false;
    let settleStart = 0;

    /* 重力＋ドラム回転による攪拌物理ステップ（速度上限＆停止後1秒以内の確実な減衰停止） */
    function stepBallPhysics() {
      const gravity = settling ? 0.0046 : 0.0028;
      const boundary = 0.96;
      const drag = settling ? 0.84 : 0.965;
      const maxSpeed = settling ? 0.042 : 0.052;
      const isDrumSpinning = Math.abs(angVel) > 0.003 && !settling;

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        b.vy += gravity;

        /* 回転中のみドラム内壁がボールを持ち上げてかき混ぜる */
        if (isDrumSpinning) {
          const dist = Math.hypot(b.x, b.y);
          if (dist > 0.32) {
            const tx = -b.y / Math.max(0.01, dist);
            const ty = b.x / Math.max(0.01, dist);
            const push = angVel * (0.14 + dist * 0.18);
            b.vx += tx * push;
            b.vy += ty * push;
          }
          if (b.y > 0.25 && Math.random() < 0.06) {
            b.vy -= Math.abs(angVel) * 0.16;
          }
        }

        b.vx *= drag;
        b.vy *= drag;

        /* 過度な慣性で暴走しないよう速度上限を適用 */
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > maxSpeed) {
          const k = maxSpeed / spd;
          b.vx *= k;
          b.vy *= k;
        }

        b.x += b.vx;
        b.y += b.vy;

        /* 円形窓の壁との衝突＋摩擦 */
        const maxDist = boundary - b.r;
        const d = Math.hypot(b.x, b.y);
        if (d > maxDist) {
          const nx = b.x / d;
          const ny = b.y / d;
          b.x = nx * maxDist;
          b.y = ny * maxDist;
          const dot = b.vx * nx + b.vy * ny;
          if (dot > 0) {
            const bounce = settling ? 1.18 : 1.38;
            b.vx -= bounce * dot * nx;
            b.vy -= bounce * dot * ny;
          }
          if (isDrumSpinning) {
            b.vx += -ny * angVel * 0.22;
            b.vy += nx * angVel * 0.22;
          }
        }
      }

      /* ボール同士の弾性衝突 */
      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i];
          const b = balls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minD = a.r + b.r;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.0001 && dist < minD) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minD - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const imp = (settling ? -0.35 : -0.58) * velAlongNormal;
              a.vx -= imp * nx;
              a.vy -= imp * ny;
              b.vx += imp * nx;
              b.vy += imp * ny;
            }
          }
        }
      }

      /* 停止後フェーズで全ボールが十分静かになったら完全停止 */
      if (settling) {
        const elapsed = performance.now() - settleStart;
        if (elapsed >= 900) {
          for (let i = 0; i < balls.length; i++) {
            balls[i].vx = 0;
            balls[i].vy = 0;
          }
        }
      }
    }

    function allBallsStopped() {
      for (let i = 0; i < balls.length; i++) {
        if (Math.hypot(balls[i].vx, balls[i].vy) > 0.004) return false;
      }
      return true;
    }

    function startPhysicsLoop() {
      if (physicsRaf) return;
      function loop() {
        stepBallPhysics();
        draw();
        physicsRaf = global.requestAnimationFrame(loop);
      }
      physicsRaf = global.requestAnimationFrame(loop);
    }

    function syncItems() {
      items = ctx.getRemaining();
      initBalls();
      draw();
      hintEl.textContent = items.length === 0
        ? '全員決定しました！'
        : 'ドラムか「タップ」を押すとカラコロ回ります♪';
    }

    function resize() {
      const rect = container.getBoundingClientRect();
      /* 画面いっぱいに超大きく表示（約1.7倍サイズ感） */
      cw = Math.max(300, Math.floor(rect.width - 8));
      ch = Math.max(300, Math.floor(rect.height - 20));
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
      /* 左寄りの巨大ガラポン */
      const scale = Math.min(cw / 600, ch / 470) * 1.12;
      const drumR = Math.min(182 * scale, ch * 0.37, cw * 0.31);
      const cx = Math.max(drumR + 24, cw * 0.38);
      const cy = ch * 0.44;
      const baseLineY = Math.min(ch * 0.87, cy + drumR * 1.28);
      const dishX = Math.min(cw - Math.max(76, drumR * 0.48), cx + drumR * 1.48);
      const dishY = baseLineY - 12;

      /* Base shadow */
      g.save();
      g.fillStyle = 'rgba(31, 36, 55, 0.14)';
      g.beginPath();
      g.ellipse(cx + drumR * 0.12, baseLineY + 24, drumR * 1.35, 18, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();

      /* Wooden A-frame stand */
      g.save();
      g.strokeStyle = '#5C3A1D';
      g.fillStyle = '#8B5A2B';
      g.lineWidth = 4.5;
      g.lineJoin = 'round';
      g.beginPath();
      g.roundRect(cx - drumR * 1.15, baseLineY - 8, drumR * 2.25, 28, 9);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(cx - 12, cy);
      g.lineTo(cx - drumR * 0.88, baseLineY - 4);
      g.lineTo(cx - drumR * 0.62, baseLineY - 4);
      g.lineTo(cx + 18, cy);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(cx + 12, cy);
      g.lineTo(cx + drumR * 0.82, baseLineY - 4);
      g.lineTo(cx + drumR * 0.56, baseLineY - 4);
      g.lineTo(cx - 18, cy);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();

      /* Chute pointing toward porcelain dish */
      g.save();
      g.strokeStyle = '#5C3A1D';
      g.fillStyle = '#A97142';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(cx + drumR * 0.66, cy + drumR * 0.56);
      g.lineTo(dishX - 24, dishY - 26);
      g.lineTo(dishX - 30, dishY - 6);
      g.lineTo(cx + drumR * 0.52, cy + drumR * 0.72);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();

      /* Rotating wooden octagonal drum */
      g.save();
      g.translate(cx, cy);
      g.rotate(angle);

      g.save();
      g.shadowColor = 'rgba(31, 36, 55, 0.25)';
      g.shadowBlur = 22;
      g.shadowOffsetY = 8;
      drawOctagon(0, 0, drumR, 0);
      const woodGrad = g.createLinearGradient(-drumR, -drumR, drumR, drumR);
      woodGrad.addColorStop(0, '#E8B878');
      woodGrad.addColorStop(0.5, '#C88E4B');
      woodGrad.addColorStop(1, '#9E6B32');
      g.fillStyle = woodGrad;
      g.fill();
      g.restore();

      drawOctagon(0, 0, drumR, 0);
      g.strokeStyle = '#5C3A1D';
      g.lineWidth = 7;
      g.stroke();

      drawOctagon(0, 0, drumR * 0.84, 0);
      g.fillStyle = '#7F5127';
      g.fill();
      g.strokeStyle = '#FFD166';
      g.lineWidth = 4;
      g.stroke();

      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        g.beginPath();
        g.arc(Math.cos(a) * drumR * 0.92, Math.sin(a) * drumR * 0.92, 6, 0, Math.PI * 2);
        g.fillStyle = '#FFE47A';
        g.fill();
        g.strokeStyle = '#5C3A1D';
        g.lineWidth = 1.6;
        g.stroke();
      }
      g.restore();

      /* Transparent circular window with REAL GRAVITY TUMBLING BALLS! */
      const winR = drumR * 0.64;
      g.save();
      g.beginPath();
      g.arc(cx, cy, winR, 0, Math.PI * 2);
      g.fillStyle = '#332215';
      g.fill();
      g.clip();

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const bx = cx + b.x * winR;
        const by = cy + b.y * winR;
        const br = b.r * winR;
        const bgGrad = g.createRadialGradient(bx - br * 0.3, by - br * 0.32, br * 0.1, bx, by, br);
        bgGrad.addColorStop(0, '#FFFFFF');
        bgGrad.addColorStop(0.28, b.color);
        bgGrad.addColorStop(1, b.color);
        g.beginPath();
        g.arc(bx, by, br, 0, Math.PI * 2);
        g.fillStyle = bgGrad;
        g.fill();
        g.strokeStyle = 'rgba(31, 36, 55, 0.35)';
        g.lineWidth = 1.6;
        g.stroke();
      }

      /* Glass shine overlay */
      const shine = g.createRadialGradient(cx - winR * 0.35, cy - winR * 0.35, winR * 0.05, cx, cy, winR);
      shine.addColorStop(0, 'rgba(255,255,255,0.22)');
      shine.addColorStop(0.5, 'rgba(255,255,255,0.03)');
      shine.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = shine;
      g.fillRect(cx - winR, cy - winR, winR * 2, winR * 2);
      g.restore();

      g.beginPath();
      g.arc(cx, cy, winR, 0, Math.PI * 2);
      g.strokeStyle = '#FFD166';
      g.lineWidth = 4;
      g.stroke();

      /* Rotating brass crank handle on top */
      g.save();
      g.translate(cx, cy);
      g.rotate(angle);
      g.strokeStyle = '#5C3A1D';
      g.lineWidth = 15;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(drumR * 0.72, 0);
      g.stroke();
      g.strokeStyle = '#FFD166';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(drumR * 0.72, 0);
      g.stroke();
      g.beginPath();
      g.arc(drumR * 0.72, 0, 19, 0, Math.PI * 2);
      g.fillStyle = '#FF5C5C';
      g.fill();
      g.strokeStyle = '#FFFFFF';
      g.lineWidth = 3;
      g.stroke();
      g.restore();

      /* White porcelain receiving dish */
      const dishRx = Math.max(66, Math.min(104, drumR * 0.56));
      g.save();
      g.fillStyle = 'rgba(31, 36, 55, 0.16)';
      g.beginPath();
      g.ellipse(dishX, dishY + 12, dishRx + 6, 22, 0, 0, Math.PI * 2);
      g.fill();
      const dGrad = g.createLinearGradient(dishX, dishY - 22, dishX, dishY + 22);
      dGrad.addColorStop(0, '#FFFFFF');
      dGrad.addColorStop(1, '#E2E8F0');
      g.fillStyle = dGrad;
      g.strokeStyle = '#FF5C5C';
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(dishX, dishY, dishRx, 26, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#F8FAFC';
      g.beginPath();
      g.ellipse(dishX, dishY - 2, dishRx * 0.76, 16, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();

      /* Center hotspot button */
      hotspot.style.left = cx + 'px';
      hotspot.style.top = cy + 'px';
      hotspot.style.width = Math.max(82, drumR * 0.55) + 'px';
      hotspot.style.height = Math.max(82, drumR * 0.55) + 'px';

      /* Dish ball anchor */
      const ballSize = Math.max(84, Math.min(142, dishRx * 1.38));
      dishBall.style.width = ballSize + 'px';
      dishBall.style.height = ballSize + 'px';
      dishBall.style.left = (dishX - ballSize / 2) + 'px';
      dishBall.style.top = (dishY - ballSize * 0.86) + 'px';
    }

    function start() {
      if (spinning) return;
      items = ctx.getRemaining();
      if (items.length === 0) { ctx.onEmpty(); return; }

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
      const duration = 2650;
      const t0 = performance.now();
      let prevAngle = angle;
      lastRattleStep = -1;

      function frame(now) {
        const t = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        angle = startAngle + (targetAngle - startAngle) * eased;
        angVel = angle - prevAngle;
        prevAngle = angle;

        const rattleStep = Math.floor(angle / (Math.PI / 4));
        if (rattleStep !== lastRattleStep) {
          lastRattleStep = rattleStep;
          ctx.sound.garaponRattle(rattleStep);
        }

        if (t < 1) {
          spinRaf = global.requestAnimationFrame(frame);
        } else {
          spinRaf = null;
          angVel = 0;
          /* ドラム停止 → 中のボールを1秒以内にピタッと静止させてから玉を出す！ */
          settling = true;
          settleStart = performance.now();
          hintEl.textContent = 'ボールが止まっています…';

          function waitSettle() {
            const elapsed = performance.now() - settleStart;
            if (elapsed < 950 && !allBallsStopped()) {
              spinRaf = global.requestAnimationFrame(waitSettle);
              return;
            }
            spinRaf = null;
            for (let i = 0; i < balls.length; i++) {
              balls[i].vx = 0;
              balls[i].vy = 0;
            }
            settling = false;

            /* 重複なしモード：ボールがお皿に出た瞬間にドラムの中から消す！ */
            if (!ctx.getState().allowDuplicate) {
              removeBallForItem(winner.id);
              draw();
            }

            const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';
            const bg = winner.color || '#FFD166';
            dishBall.style.background = `radial-gradient(circle at 32% 28%, #FFFFFF 0%, ${bg} 34%, ${bg} 100%)`;
            dishBallLabel.style.color = textColor;
            dishBallLabel.textContent = winner.label;
            dishBallLabel.style.textShadow = isDarkColor(textColor)
              ? '0 1px 2px rgba(255,255,255,0.65)'
              : '0 2px 4px rgba(17,24,39,0.5)';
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
            }, showPopup ? 780 : 240));
          }
          spinRaf = global.requestAnimationFrame(waitSettle);
        }
      }

      spinRaf = global.requestAnimationFrame(frame);
    }

    hotspot.addEventListener('click', start);
    canvas.addEventListener('click', start);

    syncItems();
    resize();
    startPhysicsLoop();

    return {
      render() {
        dishBall.hidden = true;
        syncItems();
      },
      start,
      reset() {
        clearAll();
        spinning = false;
        settling = false;
        angVel = 0;
        hotspot.disabled = false;
        dishBall.hidden = true;
        ctx.setBusy(false);
        syncItems();
        startPhysicsLoop();
      },
      resize,
      onStateChange(reason) {
        if (reason === 'textColor') {
          dishBallLabel.style.color = ctx.getState().labelTextColor || '#111827';
          return;
        }
        if (reason === 'win' || reason === 'resultsPanel' || reason === 'popupOption' || reason === 'sound') {
          return;
        }
        if (!spinning) syncItems();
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
    category: 'pick',
    order: 4,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 18 6 20 12 17 17 11 18 6 14 5 8 8 4"/><circle cx="12.5" cy="10.5" r="2"/><path d="M5 21h14M9 17l-2 4M16 17l2 4"/></svg>',
    create: createGarapon
  });
})(window);
