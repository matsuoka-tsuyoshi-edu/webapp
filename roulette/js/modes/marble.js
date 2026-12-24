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
    let bumpers = []; // { x, y, r, pulse, color }
    let trapdoors = []; // [{ x1, y1, x2, y2, cycleMs, openMs, offsetMs, isOpen }]
    let trapStartTime = 0;
    let jumpPad = null; // { x, y, w, dir, pulse, roofY }
    let state = 'idle'; // 'idle' | 'running' | 'finished'
    let rafId = null;
    let cw = 720, ch = 520;
    let finishCount = 0;
    let lastClinkTime = 0;
    let lastBumperTime = 0;
    let gateOpen = false;
    let mirrorCourse = false;

    function pointOnRamp(x1, y1, x2, y2, t) {
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t };
    }

    function buildCourse() {
      pegs = [];
      ramps = [];
      bumpers = [];
      trapdoors = [];

      const tilt1 = 0.12 + Math.random() * 0.025;
      const tilt2 = 0.09 + Math.random() * 0.02;
      const gap = 0.19;
      const y1Start = 0.17;
      const y1End = y1Start + tilt1;
      const y2Start = 0.44;
      const y2End = y2Start + tilt2;

      if (!mirrorCourse) {
        // 1段目：左→右（0.5秒間隔で開閉する落とし穴①）
        const r1x1 = 0.01, r1x2 = 1.0 - gap;
        const p1A = pointOnRamp(r1x1, y1Start, r1x2, y1End, 0.66);
        const p1B = pointOnRamp(r1x1, y1Start, r1x2, y1End, 0.84);
        ramps.push({ x1: r1x1, y1: y1Start, x2: p1A.x, y2: p1A.y });
        ramps.push({ x1: p1B.x, y1: p1B.y, x2: r1x2, y2: y1End });
        trapdoors.push({ x1: p1A.x, y1: p1A.y, x2: p1B.x, y2: p1B.y, cycleMs: 1000, openMs: 500, offsetMs: 0, isOpen: false });

        // 2段目：右→左（青バンパー x=0.73 の真上に落とし穴②！）
        const r2x1 = 0.99, r2x2 = 0.56;
        const tBlue = (0.73 - r2x1) / (r2x2 - r2x1);
        const p2A = pointOnRamp(r2x1, y2Start, r2x2, y2End, Math.max(0.10, tBlue - 0.17));
        const p2B = pointOnRamp(r2x1, y2Start, r2x2, y2End, Math.min(0.90, tBlue + 0.17));
        ramps.push({ x1: r2x1, y1: y2Start, x2: p2A.x, y2: p2A.y });
        ramps.push({ x1: p2B.x, y1: p2B.y, x2: r2x2, y2: y2End });
        trapdoors.push({ x1: p2A.x, y1: p2A.y, x2: p2B.x, y2: p2B.y, cycleMs: 1000, openMs: 500, offsetMs: 250, isOpen: false });

        jumpPad = { x: 0.50, y: y2End + 0.012, w: 0.12, pulse: 0, roofY: y1End };
        bumpers.push({ x: 0.27, y: 0.64, r: 0.044, pulse: 0, color: '#FF6B6B' });
        bumpers.push({ x: 0.73, y: 0.64, r: 0.044, pulse: 0, color: '#4D96FF' });
      } else {
        // 反転コース：1段目 右→左（落とし穴①）
        const r1x1 = 0.99, r1x2 = gap;
        const p1A = pointOnRamp(r1x1, y1Start, r1x2, y1End, 0.66);
        const p1B = pointOnRamp(r1x1, y1Start, r1x2, y1End, 0.84);
        ramps.push({ x1: r1x1, y1: y1Start, x2: p1A.x, y2: p1A.y });
        ramps.push({ x1: p1B.x, y1: p1B.y, x2: r1x2, y2: y1End });
        trapdoors.push({ x1: p1A.x, y1: p1A.y, x2: p1B.x, y2: p1B.y, cycleMs: 1000, openMs: 500, offsetMs: 0, isOpen: false });

        // 2段目：左→右（青バンパー x=0.27 の真上に落とし穴②！）
        const r2x1 = 0.01, r2x2 = 0.44;
        const tBlue = (0.27 - r2x1) / (r2x2 - r2x1);
        const p2A = pointOnRamp(r2x1, y2Start, r2x2, y2End, Math.max(0.10, tBlue - 0.17));
        const p2B = pointOnRamp(r2x1, y2Start, r2x2, y2End, Math.min(0.90, tBlue + 0.17));
        ramps.push({ x1: r2x1, y1: y2Start, x2: p2A.x, y2: p2A.y });
        ramps.push({ x1: p2B.x, y1: p2B.y, x2: r2x2, y2: y2End });
        trapdoors.push({ x1: p2A.x, y1: p2A.y, x2: p2B.x, y2: p2B.y, cycleMs: 1000, openMs: 500, offsetMs: 250, isOpen: false });

        jumpPad = { x: 0.50, y: y2End + 0.012, w: 0.12, pulse: 0, roofY: y1End };
        bumpers.push({ x: 0.27, y: 0.64, r: 0.044, pulse: 0, color: '#4D96FF' });
        bumpers.push({ x: 0.73, y: 0.64, r: 0.044, pulse: 0, color: '#FF6B6B' });
      }

      /* 下段ピンゾーン（広めの間隔で絶対に挟まらない） */
      const pinBands = [
        { y: 0.74, cols: 5, span: 0.74 },
        { y: 0.82, cols: 4, span: 0.60 }
      ];
      pinBands.forEach((band) => {
        for (let c = 0; c < band.cols; c++) {
          const x = (0.5 - band.span / 2) + (c / Math.max(1, band.cols - 1)) * band.span;
          pegs.push({
            x: x + (Math.random() - 0.5) * 0.014,
            y: band.y + (Math.random() - 0.5) * 0.010,
            r: 0.012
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
        const span = Math.min(0.46, Math.max(0.20, n * 0.048));
        /* 必ず1段目の斜めバーの高い方の上から全員スタート！ */
        const baseCenter = mirrorCourse ? 0.72 : 0.28;
        const startX = n === 1 ? baseCenter : (baseCenter - span / 2) + (i / (n - 1)) * span;
        return {
          item: it,
          x: Math.max(0.06, Math.min(0.94, startX)) * cw + (Math.random() - 0.5) * 3,
          y: ch * 0.075,
          vx: (Math.random() - 0.5) * 0.25,
          vy: 0,
          r: rad,
          finished: false,
          rank: 0,
          lastX: 0,
          lastY: 0,
          jumpCooldown: 0,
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
      const rampHalfThick = 6;
      const minD = m.r + rampHalfThick;
      if (dist > 0.0001 && dist < minD) {
        const nx = distX / dist, ny = distY / dist;
        m.x = cx + nx * minD;
        m.y = cy + ny * minD;
        const vn = m.vx * nx + m.vy * ny;
        if (vn < 0) {
          /* スロープ上では跳ねすぎず、ピタッと転がる自然な反発 (1.03)！ */
          m.vx -= 1.03 * vn * nx;
          m.vy -= 1.03 * vn * ny;
        }
        /* 下り方向へのなめらかな転がりアシスト */
        const len = Math.sqrt(lenSq);
        let tx = dx / len, ty = dy / len;
        if (ty < 0) { tx = -tx; ty = -ty; }
        if (ny < 0) {
          m.vx += tx * 0.025;
          m.vy += ty * 0.025;
        }
      }
    }

    function stepPhysics() {
      const SUBSTEPS = 4;
      const gravity = 0.22 / SUBSTEPS;
      const finishY = ch * 0.90;
      const maxSpd = 8.0 / SUBSTEPS;
      let allDone = true;

      /* 0.5秒間隔でパカパカ開閉する落とし穴（閉じている時だけ橋として衝突判定） */
      const elapsedNow = performance.now() - trapStartTime;
      for (let ti = 0; ti < trapdoors.length; ti++) {
        const td = trapdoors[ti];
        const phase = (elapsedNow + (td.offsetMs || 0)) % td.cycleMs;
        td.isOpen = state === 'running' && phase < td.openMs;
      }

      for (let step = 0; step < SUBSTEPS; step++) {
        for (let i = 0; i < marbles.length; i++) {
          const m = marbles[i];
          if (m.finished) continue;

          m.vy += gravity;
          m.vx *= 0.999;
          m.vy *= 0.999;

          const spd = Math.hypot(m.vx, m.vy);
          if (spd > 8.8) {
            const k = 8.8 / spd;
            m.vx *= k;
            m.vy *= k;
          }

          m.x += m.vx / SUBSTEPS;
          m.y += m.vy / SUBSTEPS;

          /* 左右の壁 */
          if (m.x < m.r + 10) { m.x = m.r + 10; m.vx = Math.abs(m.vx) * 0.65; }
          if (m.x > cw - m.r - 10) { m.x = cw - m.r - 10; m.vx = -Math.abs(m.vx) * 0.65; }

          /* スロープとの衝突（4サブステップで絶対にすり抜けない！） */
          for (let r = 0; r < ramps.length; r++) {
            const rp = ramps[r];
            collideSegment(m, rp.x1 * cw, rp.y1 * ch, rp.x2 * cw, rp.y2 * ch);
          }

          /* 定期落とし穴が閉じている時だけブリッジ衝突 */
          for (let ti = 0; ti < trapdoors.length; ti++) {
            const td = trapdoors[ti];
            if (!td.isOpen) {
              collideSegment(m, td.x1 * cw, td.y1 * ch, td.x2 * cw, td.y2 * ch);
            }
          }

          /* 全方向ランダム「JUMP」スプリング台！（左〜真上〜右にバラけて＆1段目より絶対下！） */
          if (jumpPad && m.jumpCooldown <= 0) {
            const jpx = jumpPad.x * cw;
            const jpy = jumpPad.y * ch;
            const jpw = jumpPad.w * cw;
            if (Math.abs(m.x - jpx) <= jpw * 0.56 + m.r * 0.4 && m.y + m.r >= jpy - 10 && m.y - m.r <= jpy + 18) {
              const safeHeightPx = Math.max(26, (jpy - (jumpPad.roofY * ch)) - m.r * 3.0);
              const randRatio = 0.28 + Math.random() * 0.66;
              const targetH = safeHeightPx * randRatio;
              const launchVy = -Math.sqrt(2 * 0.22 * targetH);
              m.vy = launchVy;
              /* 左〜真上〜右へまんべんなくバラけさせる！ */
              m.vx = (Math.random() - 0.5) * 12.6;
              m.jumpCooldown = 28;
              jumpPad.pulse = 1.0;
              ctx.sound.springJump();
            }
          }

          /* ピンボール風バンパー（ポヨン♪） */
          for (let bi = 0; bi < bumpers.length; bi++) {
            const bp = bumpers[bi];
            const bx = bp.x * cw, by = bp.y * ch;
            const br = bp.r * Math.min(cw, ch);
            const dx = m.x - bx, dy = m.y - by;
            const d = Math.hypot(dx, dy);
            const minD = m.r + br;
            if (d > 0.0001 && d < minD) {
              const nx = dx / d, ny = dy / d;
              m.x = bx + nx * minD;
              m.y = by + ny * minD;
              const vn = m.vx * nx + m.vy * ny;
              if (vn < 0) {
                const kick = Math.max(4.6, -vn * 1.45);
                m.vx += nx * kick + (Math.random() - 0.5) * 1.4;
                m.vy += ny * kick - 0.8;
                bp.pulse = 1.0;
                const now = performance.now();
                if (now - lastBumperTime > 70) {
                  lastBumperTime = now;
                  ctx.sound.bumperPop();
                }
              }
            }
          }

          /* 真鍮ピンとの衝突 */
          for (let p = 0; p < pegs.length; p++) {
            const pg = pegs[p];
            const px = pg.x * cw, py = pg.y * ch;
            const pr = pg.r * Math.min(cw, ch);
            const dx = m.x - px, dy = m.y - py;
            const d = Math.hypot(dx, dy);
            const minD = m.r + pr;
            if (d > 0.0001 && d < minD) {
              const nx = dx / d, ny = dy / d;
              m.x = px + nx * minD;
              m.y = py + ny * minD;
              const vn = m.vx * nx + m.vy * ny;
              if (vn < 0) {
                m.vx -= 1.48 * vn * nx + (Math.random() - 0.5) * 0.45;
                m.vy -= 1.48 * vn * ny;
                const now = performance.now();
                if (now - lastClinkTime > 90) {
                  lastClinkTime = now;
                  ctx.sound.marbleClink();
                }
              }
            }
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
            if (d > 0.0001 && d < minD) {
              const nx = dx / d, ny = dy / d;
              const ov = (minD - d) * 0.5;
              a.x -= nx * ov; a.y -= ny * ov;
              b.x += nx * ov; b.y += ny * ov;
              const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
              const vn = rvx * nx + rvy * ny;
              if (vn < 0) {
                const imp = -0.68 * vn;
                a.vx -= imp * nx; a.vy -= imp * ny;
                b.vx += imp * nx; b.vy += imp * ny;
              }
            }
          }
        }
      }

      /* ジャンプ台・バンパーのアニメーション減衰 */
      if (jumpPad && jumpPad.pulse > 0) {
        jumpPad.pulse = Math.max(0, jumpPad.pulse - 0.08);
      }
      for (let bi = 0; bi < bumpers.length; bi++) {
        if (bumpers[bi].pulse > 0) bumpers[bi].pulse = Math.max(0, bumpers[bi].pulse - 0.07);
      }

      /* ゴール判定＆完全停止救済＆最後の1玉自動落下！ */
      const unfinished = [];
      for (let i = 0; i < marbles.length; i++) {
        const m = marbles[i];
        if (m.finished) continue;
        unfinished.push(m);
        allDone = false;
        if (m.jumpCooldown > 0) m.jumpCooldown--;

        const moved = Math.hypot(m.x - m.lastX, m.y - m.lastY);
        m.lastX = m.x;
        m.lastY = m.y;
        if (moved < 0.35) {
          m.stuckFrames++;
          if (m.stuckFrames > 55) {
            m.vx += (m.x < cw * 0.5 ? 1 : -1) * 1.1;
            m.vy -= 0.4;
            m.stuckFrames = 0;
          }
        } else {
          m.stuckFrames = 0;
        }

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

      /* 最後の1玉になったら自動的にゴールへスッと落下！ */
      if (marbles.length >= 2 && unfinished.length === 1 && !unfinished[0].finished) {
        const lastM = unfinished[0];
        lastM.vy = Math.max(lastM.vy, 7.5);
        lastM.vx *= 0.8;
        if (lastM.y < finishY - 12) {
          lastM.y += 9;
        }
        /* コースの障害物を気にせず自然にゴールまで落とす */
        if (lastM.y >= finishY - 12) {
          lastM.finished = true;
          lastM.y = finishY + 14;
          finishCount++;
          lastM.rank = finishCount;
          ctx.sound.slotStop((lastM.rank - 1) % 3);
          ctx.onWin(lastM.item, 'marble', {
            inlineOnly: true,
            skipAutoLast: true,
            orderNum: lastM.rank,
            note: `ビー玉:${lastM.rank}着`
          });
          infoEl.textContent = `${finishCount} / ${marbles.length} ゴール！`;
          allDone = true;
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

      /* 木製スロープ（少し太めで転がっている感がしっかり見える！） */
      g.strokeStyle = '#78350F';
      g.lineWidth = 12;
      g.lineCap = 'round';
      ramps.forEach((rp) => {
        g.beginPath();
        g.moveTo(rp.x1 * cw, rp.y1 * ch);
        g.lineTo(rp.x2 * cw, rp.y2 * ch);
        g.stroke();
      });

      /* 0.5秒間隔で開閉する落とし穴ハッチ描画（2か所） */
      trapdoors.forEach((td) => {
        const tx1 = td.x1 * cw, ty1 = td.y1 * ch;
        const tx2 = td.x2 * cw, ty2 = td.y2 * ch;
        if (!td.isOpen) {
          g.save();
          g.strokeStyle = '#F59E0B';
          g.lineWidth = 12;
          g.lineCap = 'round';
          g.setLineDash([10, 8]);
          g.beginPath(); g.moveTo(tx1, ty1); g.lineTo(tx2, ty2); g.stroke();
          g.restore();
        } else {
          g.save();
          g.strokeStyle = 'rgba(239, 68, 68, 0.55)';
          g.lineWidth = 4;
          g.setLineDash([6, 8]);
          g.beginPath(); g.moveTo(tx1, ty1); g.lineTo(tx2, ty2); g.stroke();
          g.restore();
          g.fillStyle = '#DC2626';
          g.font = '900 11px sans-serif';
          g.textAlign = 'center';
          g.fillText('落とし穴!', (tx1 + tx2) / 2, (ty1 + ty2) / 2 - 12);
        }
      });

      /* ピンボール風バンパー描画 */
      bumpers.forEach((bp) => {
        const bx = bp.x * cw, by = bp.y * ch;
        const br = bp.r * Math.min(cw, ch) * (1 + bp.pulse * 0.24);
        if (bp.pulse > 0.05) {
          g.save();
          g.strokeStyle = '#FFE47A';
          g.globalAlpha = bp.pulse;
          g.lineWidth = 6;
          g.beginPath(); g.arc(bx, by, br + 10 * (1 - bp.pulse + 0.4), 0, Math.PI * 2); g.stroke();
          g.restore();
        }
        g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2);
        g.fillStyle = bp.pulse > 0.2 ? '#FFE47A' : bp.color;
        g.fill();
        g.strokeStyle = '#FFFFFF';
        g.lineWidth = 4;
        g.stroke();
        g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2);
        g.strokeStyle = '#1F2437';
        g.lineWidth = 2.5;
        g.stroke();
        g.fillStyle = '#FFFFFF';
        g.font = `900 ${Math.max(10, Math.floor(br * 0.72))}px sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('★', bx, by + 1);
      });

      /* ビョーン♪ ジャンプ台 */
      if (jumpPad) {
        const jpx = jumpPad.x * cw;
        const jpy = jumpPad.y * ch;
        const jpw = jumpPad.w * cw;
        const bounceOff = Math.sin(jumpPad.pulse * Math.PI) * 12;

        // 下のバネ
        g.strokeStyle = '#475569';
        g.lineWidth = 3.5;
        g.beginPath();
        g.moveTo(jpx - jpw * 0.25, jpy + 14);
        g.lineTo(jpx + jpw * 0.25, jpy + 7 - bounceOff * 0.4);
        g.lineTo(jpx - jpw * 0.25, jpy + 1 - bounceOff * 0.7);
        g.lineTo(jpx + jpw * 0.25, jpy - 3 - bounceOff);
        g.stroke();

        // 発射プレート
        g.fillStyle = jumpPad.pulse > 0.1 ? '#FFE47A' : '#FF5C5C';
        g.strokeStyle = '#1F2437';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(jpx - jpw / 2, jpy - 10 - bounceOff, jpw, 14, 7);
        g.fill();
        g.stroke();

        g.fillStyle = '#FFFFFF';
        g.font = '900 10px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('JUMP', jpx, jpy - 3 - bounceOff);
      }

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
      trapStartTime = performance.now();
      startBtn.disabled = true;
      courseBtn.disabled = true;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.countdownBeep(true);
      infoEl.textContent = 'コロコロ… 誰が1着かな？';
      marbles.forEach((m) => {
        m.vx = (Math.random() - 0.5) * 0.6;
        m.vy = 0.4 + Math.random() * 0.5;
        m.lastX = m.x;
        m.lastY = m.y;
      });
      rafId = global.requestAnimationFrame(loop);
    }

    startBtn.addEventListener('click', startRace);
    courseBtn.addEventListener('click', () => {
      if (state === 'running') return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      mirrorCourse = !mirrorCourse;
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
