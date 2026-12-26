/**
 * KirariPick Mode: Fishing (魚釣り v3.5 — 次は誰かな？)
 * ・食いつき中は魚たちがエサの周りに集まり＋謎のシルエット「？」で誰か分からない！
 * ・ランダムでワクワクのサプライズ演出（通常 / 横取り / 2〜3匹同時ヒット→落下 / 逃げるフェイント）
 * ・実況テロップ＆水しぶき＆効果音で授業が盛り上がる！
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

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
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
        <div class="fish-announce" hidden aria-live="polite"></div>
        <div class="inline-winner-banner fish-caught-banner" hidden></div>
      </div>
    `;
    container.appendChild(wrap);

    const stage = wrap.querySelector('.fish-stage');
    const canvas = wrap.querySelector('.fish-canvas');
    const g = canvas.getContext('2d');
    const castBtn = wrap.querySelector('.fish-cast-btn');
    const announceEl = wrap.querySelector('.fish-announce');
    const banner = wrap.querySelector('.fish-caught-banner');

    let items = [];
    let fishes = [];
    let bubbles = [];
    let splashes = [];
    let fallingFishes = [];
    let rafId = null;
    let cw = 720, ch = 560;
    let phase = 'idle'; // 'idle' | 'casting' | 'biting' | 'reeling' | 'steal_event' | 'multi_drop' | 'escape_pause' | 'caught'
    let phaseStart = 0;
    let lineTipX = 0, lineTipY = 0;
    let t = 0;
    let castX = 0;
    let rodBend = 0;

    /* 演出シナリオ状態 */
    let scenario = 'normal'; // 'normal' | 'steal' | 'multi' | 'escape'
    let hookedFishes = []; // 針にかかっている魚オブジェクトの配列（最後は必ず1匹）
    let stolenByFish = null;
    let stealStage = 0; // 0:A浮上 1:B横取り完了
    let multiDropTimers = []; // [{ atMs, fish }]
    let multiDropIndex = 0;
    let multiRevealShown = false;
    let escapeDone = false;
    let targetFish = null;
    let announceTimer = null;

    function showAnnounce(text, tone, durationMs) {
      if (!announceEl) return;
      announceEl.textContent = text;
      announceEl.className = 'fish-announce is-' + (tone || 'info');
      announceEl.hidden = false;
      /* アニメ再トリガ */
      void announceEl.offsetWidth;
      announceEl.classList.add('is-pop');
      if (announceTimer) {
        global.clearTimeout(announceTimer);
        announceTimer = null;
      }
      if (durationMs && durationMs > 0) {
        announceTimer = global.setTimeout(() => {
          announceEl.hidden = true;
          announceTimer = null;
        }, durationMs);
      }
    }

    function hideAnnounce() {
      if (announceTimer) {
        global.clearTimeout(announceTimer);
        announceTimer = null;
      }
      if (announceEl) announceEl.hidden = true;
    }

    function initBubbles() {
      bubbles = [];
      for (let i = 0; i < 18; i++) {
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
        const ang = -Math.PI * (0.12 + Math.random() * 0.76);
        const spd = 2.6 + Math.random() * 5.8;
        splashes.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 3 + Math.random() * 4.5,
          alpha: 1
        });
      }
    }

    function spawnFallingFish(fishObj, x, y, vx, vy) {
      if (!fishObj) return;
      fallingFishes.push({
        item: fishObj.item,
        x, y,
        vx: vx || ((Math.random() - 0.5) * 4.2),
        vy: vy || -2.8,
        rot: -Math.PI / 2,
        vrot: (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.12),
        scale: 1.25,
        splashed: false
      });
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

    function drawFish(fx, fy, color, label, dir, wag, sc, isCaught, customRot) {
      const size = Math.max(18, Math.min(34, cw * 0.042)) * sc;
      g.save();
      g.translate(fx, fy);
      if (typeof customRot === 'number') g.rotate(customRot);
      else if (isCaught) g.rotate(-Math.PI / 2);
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
      if (label === null) return;
      g.save();
      g.translate(fx, fy);
      const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';
      const fontSize = Math.max(12, Math.min(20, size * 0.64));
      g.font = `900 ${fontSize}px "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const offY = isCaught ? 0 : 2;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 4.2;
      g.strokeText(label, 0, offY);
      g.fillStyle = textColor;
      g.fillText(label, 0, offY);
      g.restore();
    }

    function drawMysteryShadow(fx, fy, wag, pulse) {
      const size = Math.max(24, Math.min(40, cw * 0.052)) * (1 + Math.sin(pulse) * 0.08);
      g.save();
      g.translate(fx, fy);
      g.rotate(-Math.PI / 2 + Math.sin(wag * 0.8) * 0.18);

      const tailWag = Math.sin(wag) * (size * 0.32);
      g.beginPath();
      g.moveTo(-size * 0.72, 0);
      g.lineTo(-size * 1.45, -size * 0.65 + tailWag);
      g.lineTo(-size * 1.45, size * 0.65 + tailWag);
      g.closePath();
      g.fillStyle = 'rgba(15, 23, 42, 0.72)';
      g.fill();

      g.beginPath();
      g.ellipse(0, 0, size * 1.12, size * 0.74, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(15, 23, 42, 0.82)';
      g.fill();
      g.strokeStyle = '#FFE066';
      g.lineWidth = 3;
      g.stroke();
      g.restore();

      /* 浮かび上がる「？」 */
      g.save();
      g.translate(fx, fy);
      const qSize = Math.max(20, size * 0.92);
      g.font = `900 ${qSize}px "Hiragino Maru Gothic ProN", sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#FFE066';
      g.strokeStyle = '#1F2437';
      g.lineWidth = 3.5;
      g.strokeText('?', 0, 1);
      g.fillText('?', 0, 1);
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

      /* 針にかかっている魚（水中から出たあとだけ表示！） */
      const revealedAbove = (phase === 'reeling' && lineTipY < seaY + 12) ||
        phase === 'steal_event' || phase === 'multi_drop' || phase === 'caught';
      const hookedSet = new Set(revealedAbove ? hookedFishes : []);

      /* 魚たちの泳ぎ更新＆描画 */
      const frenzy = (phase === 'biting');
      const hookNormX = lineTipX / cw;
      const hookNormY = lineTipY / ch;

      for (let i = 0; i < fishes.length; i++) {
        const f = fishes[i];
        if (hookedSet.has(f)) continue;
        if (phase === 'steal_event' && f === stolenByFish && stealStage >= 1) continue;

        if (frenzy) {
          /* 食いつき中は全魚がエサ付近にワーッと寄るので消去法で誰かバレない！ */
          const orbitAng = t * 0.07 + i * 2.1;
          const tx = Math.max(0.14, Math.min(0.88, hookNormX + Math.cos(orbitAng) * 0.09));
          const ty = Math.max(0.46, Math.min(0.86, hookNormY + Math.sin(orbitAng) * 0.07));
          const dx = tx - f.x;
          f.x += dx * 0.045;
          f.y += (ty - f.y) * 0.045;
          f.dir = dx >= 0 ? 1 : -1;
          /* ざわつき時は名前を隠すか薄めに表示してミステリー感UP */
          drawFish(f.x * cw, f.y * ch, f.item.color || '#FFD166', null, f.dir, t * 0.34 + f.wagOffset, f.scale * 0.96, false);
        } else {
          f.x += f.vx;
          if (f.x < 0.08) { f.x = 0.08; f.vx = Math.abs(f.vx); f.dir = 1; }
          if (f.x > 0.92) { f.x = 0.92; f.vx = -Math.abs(f.vx); f.dir = -1; }
          drawFish(f.x * cw, f.y * ch, f.item.color || '#FFD166', f.item.label, f.dir, t * 0.14 + f.wagOffset, f.scale, false);
        }
      }

      /* 落ちた魚のアニメーション（空中から海へポチャン！） */
      for (let i = fallingFishes.length - 1; i >= 0; i--) {
        const ff = fallingFishes[i];
        ff.vy += 0.28;
        ff.x += ff.vx;
        ff.y += ff.vy;
        ff.rot += ff.vrot;
        if (!ff.splashed && ff.y >= seaY) {
          ff.splashed = true;
          spawnSplash(ff.x, seaY, 18);
          ctx.sound.splash();
        }
        if (ff.y > ch + 50) {
          fallingFishes.splice(i, 1);
          continue;
        }
        drawFish(ff.x, ff.y, ff.item.color || '#FFD166', ff.item.label, 1, t * 0.5, ff.scale, false, ff.rot);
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
      g.fillStyle = '#FCD34D';
      g.strokeStyle = '#451A03';
      g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(fx, fy - 78, 28, 7, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(fx, fy - 80, 15, Math.PI, 0); g.fill(); g.stroke();
      g.fillStyle = '#FFEDD5';
      g.beginPath(); g.arc(fx, fy - 62, 14, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#1F2437';
      g.beginPath(); g.arc(fx + 5, fy - 64, 2.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(fx + 6, fy - 56, 3.5, 0.1, Math.PI * 0.85); g.stroke();
      g.fillStyle = '#EF4444';
      g.beginPath(); g.roundRect(fx - 13, fy - 46, 26, 32, 8); g.fill(); g.stroke();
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

        if (phase === 'casting' || phase === 'biting' || phase === 'escape_pause') {
          const bobY = Math.min(seaY + 6, lineTipY) + (phase === 'biting' ? Math.sin(t * 0.5) * 4 : 0);
          g.fillStyle = '#EF4444';
          g.beginPath(); g.arc(lineTipX, bobY, 8.5, Math.PI, 0); g.fill();
          g.fillStyle = '#FFFFFF';
          g.beginPath(); g.arc(lineTipX, bobY, 8.5, 0, Math.PI); g.fill();
          g.strokeStyle = '#1F2437'; g.lineWidth = 1.6;
          g.beginPath(); g.arc(lineTipX, bobY, 8.5, 0, Math.PI * 2); g.stroke();

          /* 水中で暴れるシルエット「？」（食いつき中） */
          if (phase === 'biting') {
            drawMysteryShadow(lineTipX, lineTipY + 12, t * 0.48, t * 0.28);
          }
        } else if (phase === 'reeling' && lineTipY >= seaY + 12) {
          /* 水面を超えるまでずっと「？」シルエット！ */
          drawMysteryShadow(lineTipX, lineTipY + 14, t * 0.52, t * 0.34);
        } else if (revealedAbove && hookedFishes.length > 0) {
          /* 水面を飛び出した瞬間に正体がドンッ！複数ヒット時は並べて揺らす！ */
          const count = hookedFishes.length;
          hookedFishes.forEach((hf, idx) => {
            const spread = count === 1 ? 0 : (idx - (count - 1) / 2) * Math.min(68, cw * 0.14);
            const dropOff = count === 1 ? 0 : Math.abs(idx - (count - 1) / 2) * 14;
            const shakeX = (phase === 'multi_drop' || phase === 'steal_event') ? Math.sin(t * 0.65 + idx * 1.9) * 6 : 0;
            const sc = count >= 3 ? 1.02 : count === 2 ? 1.18 : 1.45;
            drawFish(lineTipX + spread + shakeX, lineTipY + 28 + dropOff, hf.item.color || '#FFD166', hf.item.label, 1, t * 0.45 + idx, sc, true);
          });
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

    function finalizeCatch(now) {
      phase = 'caught';
      phaseStart = now;
      targetFish = hookedFishes[0];
      const caught = targetFish.item;
      hideAnnounce();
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

    function updatePhase(now) {
      const seaY = ch * 0.38;
      if (phase === 'casting') {
        const p = Math.min(1, (now - phaseStart) / 420);
        lineTipX = castX;
        lineTipY = seaY + p * (ch * 0.26);
        rodBend = 14 * Math.sin(p * Math.PI);
        if (p >= 1) {
          phase = 'biting';
          phaseStart = now;
          ctx.sound.splash();
          spawnSplash(lineTipX, seaY, 14);
          showAnnounce('おっ！？なにかが食いついた！', 'info', 1400);
        }
      } else if (phase === 'biting') {
        const biteDur = escapeDone ? 720 : 1050;
        const p = Math.min(1, (now - phaseStart) / biteDur);
        lineTipY = seaY + ch * 0.26 + Math.sin(now * 0.045) * 11;
        rodBend = 28 + Math.sin(now * 0.055) * 12;
        if (p >= 1) {
          if (scenario === 'escape' && !escapeDone) {
            escapeDone = true;
            phase = 'escape_pause';
            phaseStart = now;
            rodBend = -8;
            ctx.sound.fishSlip();
            spawnSplash(lineTipX, seaY, 20);
            showAnnounce('ああっ！逃げられた！', 'warn', 900);
          } else {
            phase = 'reeling';
            phaseStart = now;
            multiRevealShown = false;
            ctx.sound.reelUp();
            spawnSplash(lineTipX, seaY, 22);
          }
        }
      } else if (phase === 'escape_pause') {
        const p = Math.min(1, (now - phaseStart) / 680);
        lineTipY = seaY + ch * 0.10 + Math.sin(p * Math.PI) * 18;
        rodBend *= 0.88;
        if (p >= 1) {
          /* すぐにもう1回大物が食いつき直す！ */
          scenario = 'normal';
          phase = 'biting';
          phaseStart = now;
          ctx.sound.fishAlert();
          spawnSplash(lineTipX, seaY, 14);
          showAnnounce('おっ！また大物がきた！！', 'hot', 1000);
        }
      } else if (phase === 'reeling') {
        const p = Math.min(1, (now - phaseStart) / 760);
        const startY = seaY + ch * 0.26;
        const endY = scenario === 'multi' ? ch * 0.26 : ch * 0.23;
        lineTipY = startY + (endY - startY) * (1 - Math.pow(1 - p, 3));
        lineTipX = castX + (cw * 0.48 - castX) * p;
        rodBend = 34 * (1 - p);

        /* 水面突破の瞬間に複数ヒット通知！ */
        if (scenario === 'multi' && !multiRevealShown && lineTipY < seaY + 12) {
          multiRevealShown = true;
          ctx.sound.fishAlert();
          showAnnounce(`おおっ！${hookedFishes.length}匹同時に食いついた！`, 'hot', 1400);
        }

        if (p >= 1) {
          if (scenario === 'steal' && stolenByFish) {
            phase = 'steal_event';
            phaseStart = now;
            stealStage = 0;
            const first = hookedFishes[0];
            showAnnounce(`おっ！${first.item.label} だ…！？`, 'info', 850);
          } else if (scenario === 'multi' && hookedFishes.length > 1) {
            phase = 'multi_drop';
            phaseStart = now;
            multiDropIndex = 0;
            const dropCount = hookedFishes.length - 1;
            multiDropTimers = [];
            for (let k = 0; k < dropCount; k++) {
              multiDropTimers.push({
                atMs: 560 + k * 680,
                done: false
              });
            }
          } else {
            finalizeCatch(now);
          }
        }
      } else if (phase === 'steal_event') {
        const elapsed = now - phaseStart;
        rodBend = 14 + Math.sin(elapsed * 0.04) * 6;
        if (stealStage === 0 && elapsed >= 620) {
          /* 横取り発生！前の魚はポチャンと落ちる */
          stealStage = 1;
          const dropped = hookedFishes[0];
          spawnFallingFish(dropped, lineTipX - 6, lineTipY + 26, -2.4, -3.5);
          hookedFishes = [stolenByFish];
          spawnSplash(lineTipX, seaY, 22);
          ctx.sound.fishAlert();
          showAnnounce(`ああっ！${stolenByFish.item.label} が横取りした！！`, 'warn', 1400);
        }
        if (elapsed >= 1520) {
          finalizeCatch(now);
        }
      } else if (phase === 'multi_drop') {
        const elapsed = now - phaseStart;
        rodBend = 18 + Math.sin(elapsed * 0.05) * 9;
        for (let i = 0; i < multiDropTimers.length; i++) {
          const item = multiDropTimers[i];
          if (!item.done && elapsed >= item.atMs) {
            item.done = true;
            multiDropIndex++;
            /* 配列の末尾（またはランダム側）を落とす */
            const dropPos = Math.floor(Math.random() * hookedFishes.length);
            const dropped = hookedFishes.splice(dropPos, 1)[0];
            const dirSign = multiDropIndex % 2 === 1 ? 1 : -1;
            spawnFallingFish(dropped, lineTipX + dirSign * 26, lineTipY + 28, dirSign * (2.0 + Math.random() * 1.8), -3.2);
            ctx.sound.fishSlip();
            showAnnounce(
              multiDropIndex === 1 ? 'ああっと！落ちちゃった！' : 'さらに1匹落ちちゃった！',
              'warn',
              950
            );
          }
        }
        const finishAt = 560 + (multiDropTimers.length - 1) * 680 + 780;
        if (elapsed >= finishAt && hookedFishes.length === 1) {
          finalizeCatch(now);
        }
      }
    }

    function loop(now) {
      updatePhase(now);
      drawScene();
      rafId = global.requestAnimationFrame(loop);
    }

    function pickScenario() {
      const n = fishes.length;
      if (n <= 1) return 'normal';
      const r = Math.random();
      if (r < 0.50) return 'normal';
      if (r < 0.70) return 'steal';
      if (r < 0.90) return 'multi';
      return 'escape';
    }

    function startCast() {
      if (phase !== 'idle' && phase !== 'caught') return;
      if (phase === 'caught') {
        phase = 'idle';
        targetFish = null;
        hookedFishes = [];
        stolenByFish = null;
        banner.hidden = true;
        hideAnnounce();
        syncFishes();
        if (items.length === 0) { ctx.onEmpty(); return; }
        ctx.sound.click();
        return;
      }

      syncFishes();
      if (fishes.length === 0) { ctx.onEmpty(); return; }

      scenario = pickScenario();
      escapeDone = false;
      stealStage = 0;
      stolenByFish = null;
      multiDropTimers = [];
      multiDropIndex = 0;
      multiRevealShown = false;

      const shuffled = shuffleArray(fishes);
      if (scenario === 'steal' && shuffled.length >= 2) {
        hookedFishes = [shuffled[0]];
        stolenByFish = shuffled[1];
      } else if (scenario === 'multi' && shuffled.length >= 2) {
        const takeCount = (shuffled.length >= 3 && Math.random() < 0.35) ? 3 : 2;
        hookedFishes = shuffled.slice(0, takeCount);
      } else {
        hookedFishes = [shuffled[0]];
      }

      targetFish = hookedFishes[0];
      castX = cw * (0.44 + Math.random() * 0.30);
      phase = 'casting';
      phaseStart = performance.now();
      castBtn.disabled = true;
      banner.hidden = true;
      hideAnnounce();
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
        hookedFishes = [];
        stolenByFish = null;
        fallingFishes = [];
        banner.hidden = true;
        hideAnnounce();
        castBtn.disabled = false;
        syncFishes();
      },
      start: startCast,
      reset() {
        phase = 'idle';
        targetFish = null;
        hookedFishes = [];
        stolenByFish = null;
        fallingFishes = [];
        banner.hidden = true;
        hideAnnounce();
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
        hideAnnounce();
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
