/**
 * KirariPick Mode: Fishing (魚釣り — 次は誰かな？)
 * 桟橋の上の釣り人をタップすると、海で泳いでいる魚を釣り上げる！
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

  function createFishing(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-fishing';
    wrap.innerHTML = `
      <div class="fish-stage">
        <canvas class="fish-canvas" aria-label="魚つりの海"></canvas>
        <button type="button" class="fish-cast-btn" aria-label="釣り人をタップして魚をつる">
          <span>🎣 タップでつる！</span>
        </button>
        <div class="inline-winner-banner fish-caught-banner" hidden></div>
      </div>
    `;
    container.appendChild(wrap);

    const stage = wrap.querySelector('.fish-stage');
    const canvas = wrap.querySelector('.fish-canvas');
    const g = canvas.getContext('2d');
    const castBtn = wrap.querySelector('.fish-cast-btn');
    const banner = wrap.querySelector('.fish-caught-banner');

    let items = [];
    let fishes = [];
    let bubbles = [];
    let splashes = [];
    let rafId = null;
    let cw = 720, ch = 560;
    let phase = 'idle'; // 'idle' | 'casting' | 'biting' | 'reeling' | 'caught'
    let phaseStart = 0;
    let lineTipX = 0, lineTipY = 0;
    let targetFish = null;
    let t = 0;
    let castX = 0;
    let rodBend = 0;

    function initBubbles() {
      bubbles = [];
      for (let i = 0; i < 16; i++) {
        bubbles.push({
          x: Math.random(),
          y: 0.44 + Math.random() * 0.54,
          r: 2 + Math.random() * 5,
          spd: 0.0008 + Math.random() * 0.0014
        });
      }
    }

    function syncFishes() {
      items = ctx.getRemaining();
      fishes = [];
      const n = items.length;
      for (let i = 0; i < n; i++) {
        const it = items[i];
        const dir = Math.random() < 0.5 ? 1 : -1;
        const depthMin = 0.50;
        const depthMax = 0.87;
        const row = n <= 1 ? 0.68 : depthMin + ((i % Math.min(n, 8)) / Math.max(1, Math.min(n, 8) - 1)) * (depthMax - depthMin);
        fishes.push({
          item: it,
          x: 0.1 + Math.random() * 0.8,
          y: Math.max(depthMin, Math.min(depthMax, row + (Math.random() - 0.5) * 0.05)),
          vx: dir * (0.0009 + Math.random() * 0.0012),
          dir,
          wagOffset: Math.random() * Math.PI * 2,
          scale: n <= 8 ? 1.1 : n <= 16 ? 0.92 : 0.78
        });
      }
    }

    function spawnSplash(x, y, count) {
      for (let i = 0; i < count; i++) {
        const ang = -Math.PI * (0.15 + Math.random() * 0.7);
        const spd = 2.5 + Math.random() * 5.2;
        splashes.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 3 + Math.random() * 4,
          alpha: 1
        });
      }
    }

    function resize() {
      const rect = container.getBoundingClientRect();
      cw = Math.max(280, Math.floor(rect.width - 8));
      ch = Math.max(280, Math.floor(rect.height - 16));
      stage.style.width = cw + 'px';
      stage.style.height = ch + 'px';
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFish(fx, fy, color, label, dir, wag, sc, isCaught) {
      const size = Math.max(18, Math.min(34, cw * 0.042)) * sc;
      g.save();
      g.translate(fx, fy);
      if (isCaught) g.rotate(-Math.PI / 2);
      else if (dir < 0) g.scale(-1, 1);

      /* 尻尾 */
      const tailWag = Math.sin(wag) * (size * 0.25);
      g.beginPath();
      g.moveTo(-size * 0.75, 0);
      g.lineTo(-size * 1.48, -size * 0.62 + tailWag);
      g.lineTo(-size * 1.48, size * 0.62 + tailWag);
      g.closePath();
      g.fillStyle = color;
      g.fill();
      g.strokeStyle = '#1F2437';
      g.lineWidth = 2.5;
      g.lineJoin = 'round';
      g.stroke();

      /* 胴体 */
      g.beginPath();
      g.ellipse(0, 0, size * 1.08, size * 0.68, 0, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
      g.strokeStyle = '#1F2437';
      g.lineWidth = 2.6;
      g.stroke();

      /* 背びれ */
      g.beginPath();
      g.moveTo(-size * 0.35, -size * 0.6);
      g.quadraticCurveTo(0, -size * 1.05, size * 0.35, -size * 0.58);
      g.fillStyle = '#FFFFFF';
      g.globalAlpha = 0.55;
      g.fill();
      g.globalAlpha = 1;

      /* 目 */
      g.beginPath();
      g.arc(size * 0.58, -size * 0.14, size * 0.18, 0, Math.PI * 2);
      g.fillStyle = '#FFFFFF';
      g.fill();
      g.beginPath();
      g.arc(size * 0.63, -size * 0.14, size * 0.09, 0, Math.PI * 2);
      g.fillStyle = '#1F2437';
      g.fill();

      /* 名前タグ（反転しないように補正） */
      g.restore();
      g.save();
      g.translate(fx, fy);
      const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';
      const fontSize = Math.max(12, Math.min(20, size * 0.64));
      g.font = `900 ${fontSize}px "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const offY = isCaught ? 0 : 2;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(255,255,255,0.88)';
      g.lineWidth = 4;
      g.strokeText(label, 0, offY);
      g.fillStyle = textColor;
      g.fillText(label, 0, offY);
      g.restore();
    }

    function drawScene() {
      t += 1;
      const seaY = ch * 0.38;

      /* 空 */
      const sky = g.createLinearGradient(0, 0, 0, seaY);
      sky.addColorStop(0, '#7DD3FC');
      sky.addColorStop(1, '#E0F2FE');
      g.fillStyle = sky;
      g.fillRect(0, 0, cw, seaY + 12);

      /* お日さま */
      const sunX = cw * 0.84, sunY = ch * 0.14;
      g.fillStyle = 'rgba(255, 228, 122, 0.38)';
      g.beginPath(); g.arc(sunX, sunY, 46, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FFE066';
      g.beginPath(); g.arc(sunX, sunY, 30, 0, Math.PI * 2); g.fill();

      /* ふわふわ雲 */
      g.fillStyle = 'rgba(255,255,255,0.9)';
      const cloudX = ((t * 0.18) % (cw + 160)) - 80;
      g.beginPath();
      g.arc(cloudX, ch * 0.15, 20, 0, Math.PI * 2);
      g.arc(cloudX + 22, ch * 0.13, 25, 0, Math.PI * 2);
      g.arc(cloudX + 46, ch * 0.15, 18, 0, Math.PI * 2);
      g.fill();

      /* 海 */
      const sea = g.createLinearGradient(0, seaY, 0, ch);
      sea.addColorStop(0, '#38BDF8');
      sea.addColorStop(0.55, '#0284C7');
      sea.addColorStop(1, '#0C4A6E');
      g.fillStyle = sea;
      g.fillRect(0, seaY, cw, ch - seaY);

      /* 砂浜＆海藻 */
      g.fillStyle = '#FDE68A';
      g.fillRect(0, ch - 26, cw, 26);
      g.strokeStyle = '#16A34A';
      g.lineWidth = 7;
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const sx = cw * (0.12 + i * 0.15);
        const sway = Math.sin(t * 0.04 + i) * 10;
        g.beginPath();
        g.moveTo(sx, ch - 18);
        g.quadraticCurveTo(sx + sway, ch - 60, sx - sway * 0.5, ch - 95);
        g.stroke();
      }

      /* 泡 */
      bubbles.forEach((b) => {
        b.y -= b.spd;
        if (b.y < 0.40) { b.y = 0.94; b.x = Math.random(); }
        g.fillStyle = 'rgba(255,255,255,0.38)';
        g.beginPath();
        g.arc(b.x * cw, b.y * ch, b.r, 0, Math.PI * 2);
        g.fill();
      });

      /* 魚たちの泳ぎ更新＆描画 */
      for (let i = 0; i < fishes.length; i++) {
        const f = fishes[i];
        if (f === targetFish && (phase === 'reeling' || phase === 'caught')) continue;
        if (phase === 'biting' && f === targetFish) {
          const tx = lineTipX / cw;
          const ty = lineTipY / ch;
          f.x += (tx - f.x) * 0.14;
          f.y += (ty - f.y) * 0.14;
          f.dir = tx >= f.x ? 1 : -1;
        } else {
          f.x += f.vx;
          if (f.x < 0.08) { f.x = 0.08; f.vx = Math.abs(f.vx); f.dir = 1; }
          if (f.x > 0.92) { f.x = 0.92; f.vx = -Math.abs(f.vx); f.dir = -1; }
        }
        drawFish(f.x * cw, f.y * ch, f.item.color || '#FFD166', f.item.label, f.dir, t * 0.14 + f.wagOffset, f.scale, false);
      }

      /* 白い波の縁 */
      g.beginPath();
      g.moveTo(0, seaY + 24);
      for (let x = 0; x <= cw; x += 24) {
        g.lineTo(x, seaY + Math.sin(x * 0.025 + t * 0.05) * 6);
      }
      g.lineTo(cw, seaY + 24);
      g.closePath();
      g.fillStyle = 'rgba(255,255,255,0.28)';
      g.fill();

      /* 木の桟橋（左側） */
      const pierW = Math.min(200, cw * 0.30);
      const pierY = seaY - 12;
      g.fillStyle = '#78350F';
      g.fillRect(pierW * 0.25, pierY + 12, 16, 80);
      g.fillRect(pierW * 0.78, pierY + 12, 16, 80);
      g.fillStyle = '#B45309';
      g.strokeStyle = '#451A03';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(0, pierY, pierW, 20, 6);
      g.fill();
      g.stroke();

      /* 可愛い釣り人 */
      const fx = pierW * 0.72;
      const fy = pierY;
      // 麦わら帽子
      g.fillStyle = '#FCD34D';
      g.strokeStyle = '#451A03';
      g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(fx, fy - 78, 28, 7, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(fx, fy - 80, 15, Math.PI, 0); g.fill(); g.stroke();
      // 顔
      g.fillStyle = '#FFEDD5';
      g.beginPath(); g.arc(fx, fy - 62, 14, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#1F2437';
      g.beginPath(); g.arc(fx + 5, fy - 64, 2.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(fx + 6, fy - 56, 3.5, 0.1, Math.PI * 0.85); g.stroke();
      // 服
      g.fillStyle = '#EF4444';
      g.beginPath(); g.roundRect(fx - 13, fy - 46, 26, 32, 8); g.fill(); g.stroke();
      // 脚
      g.fillStyle = '#1E3A8A';
      g.fillRect(fx - 10, fy - 14, 8, 16);
      g.fillRect(fx + 2, fy - 14, 8, 16);

      /* 釣り竿 */
      const rodStartX = fx + 10;
      const rodStartY = fy - 34;
      const rodEndX = fx + Math.min(180, cw * 0.28);
      const rodEndY = fy - 96 + rodBend;
      g.strokeStyle = '#78350F';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(rodStartX, rodStartY);
      g.quadraticCurveTo(rodStartX + 70, rodEndY - 22, rodEndX, rodEndY);
      g.stroke();

      /* 釣り糸＆ウキ＆釣れた魚 */
      if (phase === 'idle') {
        const idleY = seaY + Math.sin(t * 0.06) * 5;
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(rodEndX, rodEndY);
        g.lineTo(rodEndX, idleY);
        g.stroke();
        // 赤白ウキ
        g.fillStyle = '#EF4444';
        g.beginPath(); g.arc(rodEndX, idleY, 7, Math.PI, 0); g.fill();
        g.fillStyle = '#FFFFFF';
        g.beginPath(); g.arc(rodEndX, idleY, 7, 0, Math.PI); g.fill();
        g.strokeStyle = '#1F2437'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(rodEndX, idleY, 7, 0, Math.PI * 2); g.stroke();
        rodBend *= 0.85;
      } else {
        g.strokeStyle = '#FFFFFF';
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(rodEndX, rodEndY);
        g.lineTo(lineTipX, lineTipY);
        g.stroke();

        if (phase === 'casting' || phase === 'biting') {
          g.fillStyle = '#EF4444';
          g.beginPath(); g.arc(lineTipX, Math.min(seaY + 4, lineTipY), 8, Math.PI, 0); g.fill();
          g.fillStyle = '#FFFFFF';
          g.beginPath(); g.arc(lineTipX, Math.min(seaY + 4, lineTipY), 8, 0, Math.PI); g.fill();
        }
        if ((phase === 'reeling' || phase === 'caught') && targetFish) {
          drawFish(lineTipX, lineTipY + 26, targetFish.item.color || '#FFD166', targetFish.item.label, 1, t * 0.45, 1.45, true);
        }
      }

      /* 水しぶきパーティクル */
      for (let i = splashes.length - 1; i >= 0; i--) {
        const sp = splashes[i];
        sp.vy += 0.24;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.alpha -= 0.028;
        if (sp.alpha <= 0) { splashes.splice(i, 1); continue; }
        g.save();
        g.globalAlpha = sp.alpha;
        g.fillStyle = '#E0F2FE';
        g.beginPath(); g.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); g.fill();
        g.restore();
      }

      /* ボタンを釣り人のそばに配置 */
      castBtn.style.left = Math.max(12, fx - 54) + 'px';
      castBtn.style.top = Math.max(12, fy - 144) + 'px';
    }

    function updatePhase(now) {
      const seaY = ch * 0.38;
      if (phase === 'casting') {
        const p = Math.min(1, (now - phaseStart) / 480);
        lineTipX = castX;
        lineTipY = seaY + p * (ch * 0.26);
        rodBend = 14 * Math.sin(p * Math.PI);
        if (p >= 1) {
          phase = 'biting';
          phaseStart = now;
          ctx.sound.splash();
          spawnSplash(lineTipX, seaY, 14);
        }
      } else if (phase === 'biting') {
        const p = Math.min(1, (now - phaseStart) / 1150);
        lineTipY = seaY + ch * 0.26 + Math.sin(now * 0.04) * 10;
        rodBend = 26 + Math.sin(now * 0.05) * 12;
        if (p >= 1) {
          phase = 'reeling';
          phaseStart = now;
          ctx.sound.reelUp();
          spawnSplash(lineTipX, seaY, 20);
        }
      } else if (phase === 'reeling') {
        const p = Math.min(1, (now - phaseStart) / 680);
        const startY = seaY + ch * 0.26;
        const endY = ch * 0.22;
        lineTipY = startY + (endY - startY) * (1 - Math.pow(1 - p, 3));
        lineTipX = castX + (cw * 0.44 - castX) * p;
        rodBend = 34 * (1 - p);
        if (p >= 1) {
          phase = 'caught';
          const caught = targetFish.item;
          const showPopup = ctx.getState().showResultPopup;
          if (!showPopup) {
            banner.innerHTML = `<div class="iwb-main"><span class="iwb-star">🎣</span> ${escapeHtml(caught.label)} をつりあげた！</div><div class="iwb-tap">タップしてつぎへ ♪</div>`;
            banner.style.borderColor = caught.color || '#FFB830';
            banner.hidden = false;
          }
          ctx.setBusy(false);
          ctx.onWin(caught, 'fishing', { inlineOnly: !showPopup });
          castBtn.disabled = false;
        }
      }
    }

    function loop(now) {
      updatePhase(now);
      drawScene();
      rafId = global.requestAnimationFrame(loop);
    }

    function startCast() {
      if (phase === 'casting' || phase === 'biting' || phase === 'reeling') return;
      if (phase === 'caught') {
        /* バナーを閉じて海を更新 */
        phase = 'idle';
        targetFish = null;
        banner.hidden = true;
        syncFishes();
        if (items.length === 0) { ctx.onEmpty(); return; }
        ctx.sound.click();
        return;
      }

      syncFishes();
      if (fishes.length === 0) { ctx.onEmpty(); return; }

      targetFish = fishes[Math.floor(Math.random() * fishes.length)];
      castX = Math.max(cw * 0.36, Math.min(cw * 0.78, targetFish.x * cw));
      phase = 'casting';
      phaseStart = performance.now();
      castBtn.disabled = true;
      banner.hidden = true;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.click();
    }

    castBtn.addEventListener('click', startCast);
    canvas.addEventListener('click', startCast);
    banner.addEventListener('click', startCast);

    initBubbles();
    syncFishes();
    resize();
    rafId = global.requestAnimationFrame(loop);

    return {
      render() {
        phase = 'idle';
        targetFish = null;
        banner.hidden = true;
        castBtn.disabled = false;
        syncFishes();
      },
      start: startCast,
      reset() {
        phase = 'idle';
        targetFish = null;
        banner.hidden = true;
        castBtn.disabled = false;
        ctx.setBusy(false);
        syncFishes();
      },
      resize,
      onStateChange(reason) {
        if (reason === 'win' || reason === 'resultsPanel' || reason === 'popupOption' || reason === 'sound' || reason === 'textColor') {
          return;
        }
        if (phase === 'idle') syncFishes();
      },
      destroy() {
        if (rafId) global.cancelAnimationFrame(rafId);
      }
    };
  }

  KP.registry.register({
    id: 'fishing',
    label: '魚釣り',
    fullLabel: '魚釣り抽選',
    category: 'pick',
    inOverflow: true,
    order: 7,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 3v6a4 4 0 0 1-4 4H9"/><path d="M3 16c2.5-3 6.5-3 9 0s6.5 3 9 0"/><circle cx="15" cy="16" r="1" fill="currentColor"/><path d="M18 3l-3 1"/></svg>',
    create: createFishing
  });
})(window);
