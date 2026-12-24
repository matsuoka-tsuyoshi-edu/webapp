/**
 * KirariPick Mode: Amidakuji (あみだくじ)
 * 上に参加者、下に抽選ボックス（★当選）。横線を自動生成し、光るラインが下から上へ辿ります。
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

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

  function truncate(str, max) {
    const s = String(str || '');
    return s.length <= max ? s : s.slice(0, Math.max(1, max - 1)) + '…';
  }

  function createAmidakuji(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-amida';
    wrap.innerHTML = `
      <div class="amida-toolbar">
        <span class="amida-info"></span>
        <button type="button" class="toggle-chip amida-rebuild-btn">線を引き直す</button>
      </div>
      <div class="amida-board">
        <svg class="amida-svg" preserveAspectRatio="xMidYMid meet"></svg>
      </div>
    `;
    container.appendChild(wrap);

    const infoEl = wrap.querySelector('.amida-info');
    const rebuildBtn = wrap.querySelector('.amida-rebuild-btn');
    const svg = wrap.querySelector('.amida-svg');

    let lanes = [];
    let rungs = []; // { col, y } between col and col+1
    let tracing = false;
    let rafId = null;
    let finishTimer = null;

    function maxLanesForViewport() {
      const w = container.clientWidth || global.innerWidth;
      if (w < 430) return 6;
      if (w < 680) return 8;
      return 10;
    }

    function generateRungs(count, topY, botY) {
      if (count < 2) return [];
      const rows = Math.max(7, Math.min(12, count + 4));
      const span = botY - topY;
      const stepY = span / (rows + 1);
      const result = [];
      for (let r = 1; r <= rows; r++) {
        const yBase = topY + r * stepY;
        let col = 0;
        while (col < count - 1) {
          if (Math.random() < 0.52) {
            const jitter = (Math.random() - 0.5) * Math.min(10, stepY * 0.25);
            result.push({ col, y: yBase + jitter });
            col += 2; // 同じ高さで隣接横線を作らない
          } else {
            col += 1;
          }
        }
      }
      /* 各隣接列ペアに最低1本は横線を保証 */
      for (let c = 0; c < count - 1; c++) {
        if (!result.some((rg) => rg.col === c)) {
          const y = topY + (0.2 + Math.random() * 0.6) * span;
          if (!result.some((rg) => Math.abs(rg.col - c) === 1 && Math.abs(rg.y - y) < 16)) {
            result.push({ col: c, y });
          }
        }
      }
      result.sort((a, b) => a.y - b.y);
      return result;
    }

    function layoutMetrics() {
      const count = lanes.length;
      const vw = Math.max(320, Math.min(760, count * 92 + 60));
      const vh = 400;
      const padX = Math.max(38, vw / (count * 2 + 1));
      const stepX = count > 1 ? (vw - padX * 2) / (count - 1) : 0;
      const topY = 66;
      const botY = 330;
      return { vw, vh, padX, stepX, topY, botY };
    }

    function colX(m, col) {
      return lanes.length === 1 ? m.vw / 2 : m.padX + col * m.stepX;
    }

    function buildPathFromBottom(startCol, m) {
      let col = startCol;
      let curY = m.botY;
      const pts = [{ x: colX(m, col), y: curY, turn: false }];

      /* 下から上へ横線をチェック */
      const desc = rungs.slice().sort((a, b) => b.y - a.y);
      for (let i = 0; i < desc.length; i++) {
        const rg = desc[i];
        if (rg.y >= curY - 0.5) continue;
        if (rg.col === col) {
          pts.push({ x: colX(m, col), y: rg.y, turn: true });
          col = col + 1;
          pts.push({ x: colX(m, col), y: rg.y, turn: true });
          curY = rg.y;
        } else if (rg.col === col - 1) {
          pts.push({ x: colX(m, col), y: rg.y, turn: true });
          col = col - 1;
          pts.push({ x: colX(m, col), y: rg.y, turn: true });
          curY = rg.y;
        }
      }
      pts.push({ x: colX(m, col), y: m.topY, turn: false });
      return { pts, winnerCol: col };
    }

    function svgEl(tag, attrs) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, String(attrs[k])));
      return el;
    }

    function rebuild(keepSameLanes) {
      if (tracing) return;
      const remaining = ctx.getRemaining();
      const maxL = maxLanesForViewport();

      if (!keepSameLanes || lanes.length === 0) {
        lanes = shuffleArray(remaining).slice(0, maxL);
      }

      if (remaining.length === 0) {
        infoEl.textContent = '対象なし';
      } else if (remaining.length > lanes.length) {
        infoEl.textContent = `ランダム${lanes.length}名表示（対象 ${remaining.length}件）`;
      } else {
        infoEl.textContent = '下の★をタップ か「たどる！」で抽選';
      }

      const m = layoutMetrics();
      rungs = generateRungs(lanes.length, m.topY + 14, m.botY - 14);
      drawBoard(m);
    }

    function drawBoard(m) {
      svg.innerHTML = '';
      svg.setAttribute('viewBox', `0 0 ${m.vw} ${m.vh}`);

      if (lanes.length === 0) {
        const txt = svgEl('text', {
          x: m.vw / 2, y: m.vh / 2,
          'text-anchor': 'middle',
          fill: '#6B7280',
          'font-size': '18',
          'font-weight': '700'
        });
        txt.textContent = '抽選対象がありません';
        svg.appendChild(txt);
        return;
      }

      /* Vertical lines */
      for (let i = 0; i < lanes.length; i++) {
        const x = colX(m, i);
        svg.appendChild(svgEl('line', {
          x1: x, y1: m.topY, x2: x, y2: m.botY,
          stroke: '#CBD5E1', 'stroke-width': 5, 'stroke-linecap': 'round'
        }));
      }

      /* Horizontal rungs */
      for (let i = 0; i < rungs.length; i++) {
        const rg = rungs[i];
        svg.appendChild(svgEl('line', {
          x1: colX(m, rg.col), y1: rg.y,
          x2: colX(m, rg.col + 1), y2: rg.y,
          stroke: '#CBD5E1', 'stroke-width': 4.5, 'stroke-linecap': 'round'
        }));
      }

      /* Active trace layer */
      const traceLayer = svgEl('g', { id: 'kp-amida-trace' });
      svg.appendChild(traceLayer);

      /* Top participant badges */
      const pillW = Math.min(82, Math.max(48, (m.vw / lanes.length) - 10));
      const fontSize = lanes.length >= 9 ? 11 : lanes.length >= 7 ? 12.5 : 14;
      const maxChars = lanes.length >= 9 ? 4 : 6;

      for (let i = 0; i < lanes.length; i++) {
        const x = colX(m, i);
        const item = lanes[i];
        const grp = svgEl('g', { class: 'amida-top-node', 'data-col': i });
        grp.appendChild(svgEl('rect', {
          x: x - pillW / 2, y: 14, width: pillW, height: 38, rx: 12,
          fill: item.color || '#4D96FF', stroke: '#1F2437', 'stroke-width': 2
        }));
        const label = svgEl('text', {
          x, y: 34,
          'text-anchor': 'middle', 'dominant-baseline': 'central',
          fill: '#FFFFFF', 'font-size': fontSize, 'font-weight': '800'
        });
        label.textContent = truncate(item.label, maxChars);
        grp.appendChild(label);
        svg.appendChild(grp);
      }

      /* Bottom clickable star slots */
      const boxR = Math.min(22, Math.max(17, pillW * 0.34));
      for (let i = 0; i < lanes.length; i++) {
        const x = colX(m, i);
        const grp = svgEl('g', {
          class: 'amida-bot-node',
          'data-col': i,
          role: 'button',
          tabindex: '0',
          style: 'cursor:pointer'
        });
        grp.appendChild(svgEl('circle', {
          cx: x, cy: m.botY + 30, r: boxR,
          fill: '#FFFFFF', stroke: '#1F2437', 'stroke-width': 2.5
        }));
        const txt = svgEl('text', {
          x, y: m.botY + 31,
          'text-anchor': 'middle', 'dominant-baseline': 'central',
          fill: '#1F2437', 'font-size': Math.max(14, boxR * 0.85), 'font-weight': '900'
        });
        txt.textContent = '?';
        grp.appendChild(txt);
        grp.addEventListener('click', () => {
          if (!tracing) traceFromBottom(i);
        });
        svg.appendChild(grp);
      }
    }

    function traceFromBottom(startCol) {
      if (tracing || lanes.length === 0) return;
      tracing = true;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.click();
      ctx.refreshActionButton();

      const m = layoutMetrics();
      const { pts, winnerCol } = buildPathFromBottom(startCol, m);
      const traceLayer = svg.querySelector('#kp-amida-trace');
      traceLayer.innerHTML = '';

      /* Highlight chosen bottom node with golden star */
      const botNodes = svg.querySelectorAll('.amida-bot-node');
      botNodes.forEach((n, idx) => {
        const circle = n.querySelector('circle');
        const txt = n.querySelector('text');
        if (idx === startCol) {
          circle.setAttribute('fill', '#FFC233');
          circle.setAttribute('stroke', '#1F2437');
          txt.textContent = '★';
          txt.setAttribute('fill', '#1F2437');
        } else {
          n.style.opacity = '0.45';
        }
      });

      /* Precompute segment lengths */
      const segs = [];
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const dx = pts[i + 1].x - pts[i].x;
        const dy = pts[i + 1].y - pts[i].y;
        const len = Math.hypot(dx, dy);
        segs.push({ a: pts[i], b: pts[i + 1], len, start: totalLen });
        totalLen += len;
      }

      const pathGlow = svgEl('polyline', {
        fill: 'none', stroke: '#FFE47A', 'stroke-width': 13,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: '0.65'
      });
      const pathLine = svgEl('polyline', {
        fill: 'none', stroke: '#FF5C5C', 'stroke-width': 6.5,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      });
      const runner = svgEl('circle', {
        r: 9, fill: '#FFC233', stroke: '#1F2437', 'stroke-width': 2.5
      });
      traceLayer.appendChild(pathGlow);
      traceLayer.appendChild(pathLine);
      traceLayer.appendChild(runner);

      const duration = Math.min(3400, Math.max(1900, totalLen * 4.1));
      const startTime = performance.now();
      let lastSegIdx = -1;

      function frame(now) {
        const t = Math.min(1, (now - startTime) / duration);
        const targetDist = totalLen * t;
        const drawn = [`${pts[0].x},${pts[0].y}`];
        let headX = pts[0].x;
        let headY = pts[0].y;
        let curSeg = 0;

        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          if (targetDist >= s.start + s.len) {
            drawn.push(`${s.b.x},${s.b.y}`);
            headX = s.b.x;
            headY = s.b.y;
            curSeg = i;
          } else {
            const local = s.len > 0 ? (targetDist - s.start) / s.len : 1;
            headX = s.a.x + (s.b.x - s.a.x) * local;
            headY = s.a.y + (s.b.y - s.a.y) * local;
            drawn.push(`${headX},${headY}`);
            curSeg = i;
            break;
          }
        }

        if (curSeg !== lastSegIdx) {
          lastSegIdx = curSeg;
          ctx.sound.step(curSeg);
        }

        const pStr = drawn.join(' ');
        pathGlow.setAttribute('points', pStr);
        pathLine.setAttribute('points', pStr);
        runner.setAttribute('cx', headX);
        runner.setAttribute('cy', headY);

        if (t < 1) {
          rafId = global.requestAnimationFrame(frame);
        } else {
          rafId = null;
          const winner = lanes[winnerCol];
          const topNodes = svg.querySelectorAll('.amida-top-node');
          topNodes.forEach((n, idx) => {
            if (idx === winnerCol) {
              n.classList.add('is-winner');
            } else {
              n.style.opacity = '0.4';
            }
          });
          finishTimer = global.setTimeout(() => {
            tracing = false;
            ctx.setBusy(false);
            ctx.onWin(winner, 'amidakuji');
          }, 520);
        }
      }

      rafId = global.requestAnimationFrame(frame);
    }

    function start() {
      if (tracing) return;
      const remaining = ctx.getRemaining();
      if (remaining.length === 0) {
        ctx.onEmpty();
        return;
      }
      if (lanes.length === 0) rebuild(false);
      const startCol = Math.floor(Math.random() * lanes.length);
      traceFromBottom(startCol);
    }

    rebuildBtn.addEventListener('click', () => {
      if (tracing) return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      rebuild(true);
    });

    rebuild(false);

    return {
      render() {
        rebuild(false);
      },
      start,
      reset() {
        if (rafId) global.cancelAnimationFrame(rafId);
        if (finishTimer) global.clearTimeout(finishTimer);
        tracing = false;
        ctx.setBusy(false);
        rebuild(false);
      },
      resize() {
        if (!tracing) {
          const maxL = maxLanesForViewport();
          if (lanes.length > maxL) rebuild(false);
        }
      },
      onStateChange() {
        if (!tracing) rebuild(false);
      },
      getActionState() {
        return {
          label: tracing ? 'たどり中…' : 'たどる！',
          disabled: tracing,
          isStop: false
        };
      },
      destroy() {
        if (rafId) global.cancelAnimationFrame(rafId);
        if (finishTimer) global.clearTimeout(finishTimer);
      }
    };
  }

  KP.registry.register({
    id: 'amidakuji',
    label: 'あみだ',
    fullLabel: 'あみだくじ抽選',
    order: 4,
    actionLabel: 'たどる！',
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="3" x2="5" y2="21"/><line x1="12" y1="3" x2="12" y2="21"/><line x1="19" y1="3" x2="19" y2="21"/><line x1="5" y1="8" x2="12" y2="8"/><line x1="12" y1="14" x2="19" y2="14"/><line x1="5" y1="18" x2="12" y2="18"/></svg>',
    create: createAmidakuji
  });
})(window);
