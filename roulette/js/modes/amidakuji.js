/**
 * KirariPick Mode: Amidakuji (あみだくじ v2)
 * ・上から下へ辿る王道あみだ！
 * ・右側にチーム一覧＋「自動ではめる」「線を引き直す」「?⇄番号切替」ボタン
 * ・ドラッグ＆ドロップ（PCマウス／iPad・スマホタッチ対応）で自由配置＆入れ替え
 * ・上の配置済みチームをタップしてそのままスタート（「たどる」ボタン廃止）
 * ・黒文字デフォルト（文字色自由変更対応）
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

  function createAmidakuji(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-amida-v2';
    wrap.innerHTML = `
      <div class="amida-stage-col">
        <div class="amida-board-v2">
          <div class="amida-top-slots" role="group" aria-label="チーム配置スロット"></div>
          <svg class="amida-svg-v2" preserveAspectRatio="none"></svg>
          <div class="amida-bot-slots" role="group" aria-label="ゴール番号"></div>
        </div>
        <div class="amida-sub-hint">チームを上にドラッグ（または「自動ではめる」）→ 上のチームをタップでスタート！</div>
      </div>
      <aside class="amida-side-panel" aria-label="あみだくじ操作パネル">
        <div class="amida-panel-title">チーム一覧</div>
        <div class="amida-tray scrollable" aria-label="未配置チーム"></div>
        <div class="amida-panel-actions">
          <button type="button" class="stage-pill-btn primary amida-auto-btn">自動ではめる</button>
          <button type="button" class="stage-pill-btn amida-rebuild-btn">線を引き直す</button>
          <button type="button" class="stage-pill-btn amida-num-toggle">？ ⇄ 番号切替</button>
        </div>
      </aside>
    `;
    container.appendChild(wrap);

    const boardEl = wrap.querySelector('.amida-board-v2');
    const topSlotsEl = wrap.querySelector('.amida-top-slots');
    const botSlotsEl = wrap.querySelector('.amida-bot-slots');
    const svg = wrap.querySelector('.amida-svg-v2');
    const trayEl = wrap.querySelector('.amida-tray');
    const autoBtn = wrap.querySelector('.amida-auto-btn');
    const rebuildBtn = wrap.querySelector('.amida-rebuild-btn');
    const numToggleBtn = wrap.querySelector('.amida-num-toggle');

    let pool = [];         // 今回の対象全チーム（上限10レーン）
    let slotAssign = [];   // index -> item or null
    let bottomNums = [];   // index -> number (1..N)
    let revealedBots = new Set(); // index of revealed bottom slots
    let tracedCols = new Set();   // index of already traced top columns
    let showNumbers = false;      // false='?', true=numbers
    let rungs = [];               // { col, yNorm (0.08..0.92) }
    let tracing = false;
    let rafId = null;
    let selectedTrayItemId = null;
    let dragGhost = null;

    function maxLanes() {
      const w = container.clientWidth || global.innerWidth;
      if (w < 480) return 6;
      if (w < 780) return 8;
      return 10;
    }

    function initRound() {
      if (rafId) { global.cancelAnimationFrame(rafId); rafId = null; }
      tracing = false;
      ctx.setBusy(false);

      const rem = ctx.getRemaining();
      const limit = maxLanes();
      pool = rem.slice(0, limit);
      slotAssign = new Array(pool.length).fill(null);
      revealedBots.clear();
      tracedCols.clear();
      selectedTrayItemId = null;
      shuffleBottomNumbers();
      generateRungs();
      renderAll();
    }

    function shuffleBottomNumbers() {
      bottomNums = shuffleArray(pool.map((_, i) => i + 1));
    }

    function generateRungs() {
      const n = pool.length;
      rungs = [];
      if (n < 2) return;
      const rows = Math.max(7, Math.min(13, n + 4));
      for (let r = 1; r <= rows; r++) {
        const yBase = r / (rows + 1);
        let c = 0;
        while (c < n - 1) {
          if (Math.random() < 0.52) {
            const jitter = (Math.random() - 0.5) * (0.4 / (rows + 1));
            rungs.push({ col: c, y: Math.max(0.06, Math.min(0.94, yBase + jitter)) });
            c += 2;
          } else {
            c += 1;
          }
        }
      }
      /* 各隣接列ペアに最低1本を保証 */
      for (let c = 0; c < n - 1; c++) {
        if (!rungs.some((rg) => rg.col === c)) {
          const y = 0.14 + Math.random() * 0.72;
          if (!rungs.some((rg) => Math.abs(rg.col - c) === 1 && Math.abs(rg.y - y) < 0.05)) {
            rungs.push({ col: c, y });
          }
        }
      }
      rungs.sort((a, b) => a.y - b.y);
    }

    function renderAll() {
      const n = pool.length;
      const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';
      const darkText = isDarkColor(textColor);

      topSlotsEl.style.gridTemplateColumns = `repeat(${Math.max(1, n)}, 1fr)`;
      botSlotsEl.style.gridTemplateColumns = `repeat(${Math.max(1, n)}, 1fr)`;

      numToggleBtn.textContent = showNumbers ? '番号 → ？ (再シャッフル)' : '？ → 番号 (シャッフル)';

      /* 未配置チーム一覧（右側トレイ） */
      const assignedIds = new Set(slotAssign.filter(Boolean).map((it) => it.id));
      const unplaced = pool.filter((it) => !assignedIds.has(it.id));

      if (pool.length === 0) {
        topSlotsEl.innerHTML = '';
        botSlotsEl.innerHTML = '';
        svg.innerHTML = '';
        trayEl.innerHTML = '<div class="amida-empty-note">対象がありません</div>';
        return;
      }

      if (unplaced.length === 0) {
        trayEl.innerHTML = '<div class="amida-empty-note">全員セット済み！<br>上のチームをタップ♪</div>';
      } else {
        trayEl.innerHTML = '';
        unplaced.forEach((it) => {
          const chip = document.createElement('div');
          chip.className = 'amida-team-chip' + (selectedTrayItemId === it.id ? ' is-selected' : '');
          chip.style.background = it.color || '#FFD166';
          chip.style.color = textColor;
          if (!darkText) chip.style.textShadow = '0 1px 2px rgba(17,24,39,0.45)';
          chip.textContent = it.label;
          chip.dataset.itemId = it.id;

          /* ドラッグ開始 (Pointer Events: マウス・タッチ両対応) */
          chip.addEventListener('pointerdown', (e) => beginDrag(e, { type: 'tray', item: it }, chip));
          chip.addEventListener('click', () => {
            if (tracing) return;
            selectedTrayItemId = selectedTrayItemId === it.id ? null : it.id;
            renderAll();
          });
          trayEl.appendChild(chip);
        });
      }

      /* 上部スロット */
      topSlotsEl.innerHTML = '';
      for (let i = 0; i < n; i++) {
        const it = slotAssign[i];
        const slot = document.createElement('div');
        slot.className = 'amida-slot' + (it ? ' has-team' : ' is-empty') + (tracedCols.has(i) ? ' is-traced' : '');
        slot.dataset.slotIdx = String(i);

        if (it) {
          slot.style.background = it.color || '#FFD166';
          slot.style.color = textColor;
          if (!darkText) slot.style.textShadow = '0 1px 2px rgba(17,24,39,0.45)';
          slot.innerHTML = `<span class="slot-team-text">${escapeHtml(truncate(it.label, n >= 8 ? 5 : 8))}</span>`;
          /* ドラッグで入れ替え or タップで上から下へトレース！ */
          slot.addEventListener('pointerdown', (e) => {
            if (tracing) return;
            beginDrag(e, { type: 'slot', fromIdx: i, item: it }, slot, () => {
              /* ドラッグしなかった＝タップ：あみだを上から下へ辿る！ */
              traceFromTop(i);
            });
          });
        } else {
          slot.innerHTML = `<span class="slot-placeholder">${i + 1}</span>`;
          slot.addEventListener('click', () => {
            if (tracing || !selectedTrayItemId) return;
            const found = pool.find((p) => p.id === selectedTrayItemId);
            if (found) {
              slotAssign[i] = found;
              selectedTrayItemId = null;
              ctx.sound.click();
              renderAll();
            }
          });
        }
        topSlotsEl.appendChild(slot);
      }

      /* 下部ゴール（? または 番号） */
      botSlotsEl.innerHTML = '';
      for (let i = 0; i < n; i++) {
        const box = document.createElement('div');
        const isRev = revealedBots.has(i);
        box.className = 'amida-goal' + (isRev ? ' is-revealed' : '');
        box.dataset.botIdx = String(i);
        box.textContent = (showNumbers || isRev) ? String(bottomNums[i]) : '?';
        botSlotsEl.appendChild(box);
      }

      drawSvgLines();
    }

    function drawSvgLines() {
      const n = pool.length;
      const vw = 1000;
      const vh = 500;
      svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      const oldTrace = svg.querySelector('#kp-amida-trace-layer');
      const traceMarkup = oldTrace ? oldTrace.innerHTML : '';

      const parts = [];
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * vw;
        parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${vh}" stroke="#94A3B8" stroke-width="7" stroke-linecap="round"/>`);
      }
      for (let i = 0; i < rungs.length; i++) {
        const rg = rungs[i];
        const x1 = ((rg.col + 0.5) / n) * vw;
        const x2 = ((rg.col + 1.5) / n) * vw;
        const y = rg.y * vh;
        parts.push(`<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="#94A3B8" stroke-width="6.5" stroke-linecap="round"/>`);
      }
      parts.push(`<g id="kp-amida-trace-layer">${traceMarkup}</g>`);
      svg.innerHTML = parts.join('');
    }

    /* Pointer Events によるユニバーサル・ドラッグ＆ドロップ */
    function beginDrag(e, source, srcEl, onTapFallback) {
      if (tracing || e.button > 0) return;
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;

      function onMove(mv) {
        const dx = mv.clientX - startX;
        const dy = mv.clientY - startY;
        if (!moved && Math.hypot(dx, dy) > 8) {
          moved = true;
          if (!dragGhost) {
            dragGhost = document.createElement('div');
            dragGhost.className = 'amida-drag-ghost';
            dragGhost.style.background = source.item.color || '#FFD166';
            dragGhost.style.color = (ctx.getState().labelTextColor) || '#111827';
            dragGhost.textContent = source.item.label;
            document.body.appendChild(dragGhost);
          }
          srcEl.classList.add('is-dragging');
        }
        if (moved && dragGhost) {
          mv.preventDefault();
          dragGhost.style.left = mv.clientX + 'px';
          dragGhost.style.top = mv.clientY + 'px';
          document.querySelectorAll('.amida-slot.is-drop-hover').forEach((el) => el.classList.remove('is-drop-hover'));
          const hit = document.elementFromPoint(mv.clientX, mv.clientY);
          const dropSlot = hit && hit.closest && hit.closest('.amida-slot');
          if (dropSlot && wrap.contains(dropSlot)) dropSlot.classList.add('is-drop-hover');
        }
      }

      function onUp(up) {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        srcEl.classList.remove('is-dragging');
        document.querySelectorAll('.amida-slot.is-drop-hover').forEach((el) => el.classList.remove('is-drop-hover'));
        if (dragGhost) {
          dragGhost.remove();
          dragGhost = null;
        }

        if (!moved) {
          if (typeof onTapFallback === 'function') onTapFallback();
          return;
        }

        const hit = document.elementFromPoint(up.clientX, up.clientY);
        const dropSlot = hit && hit.closest && hit.closest('.amida-slot');
        const dropTray = hit && hit.closest && hit.closest('.amida-tray');

        if (dropSlot && wrap.contains(dropSlot)) {
          const toIdx = parseInt(dropSlot.dataset.slotIdx, 10);
          if (source.type === 'tray') {
            slotAssign[toIdx] = source.item;
          } else if (source.type === 'slot' && source.fromIdx !== toIdx) {
            const tmp = slotAssign[toIdx];
            slotAssign[toIdx] = source.item;
            slotAssign[source.fromIdx] = tmp;
          }
          selectedTrayItemId = null;
          ctx.sound.unlock();
          ctx.sound.click();
          renderAll();
        } else if (dropTray && wrap.contains(dropTray) && source.type === 'slot') {
          slotAssign[source.fromIdx] = null;
          ctx.sound.click();
          renderAll();
        }
      }

      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    }

    function traceFromTop(startCol) {
      if (tracing || !slotAssign[startCol]) return;
      const team = slotAssign[startCol];
      tracing = true;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.click();

      const n = pool.length;
      const vw = 1000;
      const vh = 500;
      const colX = (c) => ((c + 0.5) / n) * vw;

      /* 上から下へ横線を辿る */
      let col = startCol;
      let curY = 0;
      const pts = [{ x: colX(col), y: 0 }];
      const asc = rungs.slice().sort((a, b) => a.y - b.y);
      for (let i = 0; i < asc.length; i++) {
        const rg = asc[i];
        const ry = rg.y * vh;
        if (ry <= curY + 0.5) continue;
        if (rg.col === col) {
          pts.push({ x: colX(col), y: ry });
          col = col + 1;
          pts.push({ x: colX(col), y: ry });
          curY = ry;
        } else if (rg.col === col - 1) {
          pts.push({ x: colX(col), y: ry });
          col = col - 1;
          pts.push({ x: colX(col), y: ry });
          curY = ry;
        }
      }
      pts.push({ x: colX(col), y: vh });
      const endCol = col;
      const resultNum = bottomNums[endCol];

      const segs = [];
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        segs.push({ a: pts[i], b: pts[i + 1], len, start: totalLen });
        totalLen += len;
      }

      const layer = svg.querySelector('#kp-amida-trace-layer');
      const ns = 'http://www.w3.org/2000/svg';
      const glow = document.createElementNS(ns, 'polyline');
      glow.setAttribute('fill', 'none');
      glow.setAttribute('stroke', team.color || '#FFE47A');
      glow.setAttribute('stroke-width', '20');
      glow.setAttribute('stroke-linecap', 'round');
      glow.setAttribute('stroke-linejoin', 'round');
      glow.setAttribute('opacity', '0.55');

      const line = document.createElementNS(ns, 'polyline');
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', '#FF5C5C');
      line.setAttribute('stroke-width', '10');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('stroke-linejoin', 'round');

      const runner = document.createElementNS(ns, 'circle');
      runner.setAttribute('r', '14');
      runner.setAttribute('fill', '#FFC233');
      runner.setAttribute('stroke', '#1F2437');
      runner.setAttribute('stroke-width', '4');

      layer.innerHTML = '';
      layer.appendChild(glow);
      layer.appendChild(line);
      layer.appendChild(runner);

      const duration = Math.min(3000, Math.max(1500, totalLen * 2.1));
      const t0 = performance.now();
      let lastSeg = -1;

      function frame(now) {
        const t = Math.min(1, (now - t0) / duration);
        const dist = totalLen * t;
        const drawn = [`${pts[0].x},${pts[0].y}`];
        let hx = pts[0].x, hy = pts[0].y, curSeg = 0;

        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          if (dist >= s.start + s.len) {
            drawn.push(`${s.b.x},${s.b.y}`);
            hx = s.b.x; hy = s.b.y; curSeg = i;
          } else {
            const loc = s.len > 0 ? (dist - s.start) / s.len : 1;
            hx = s.a.x + (s.b.x - s.a.x) * loc;
            hy = s.a.y + (s.b.y - s.a.y) * loc;
            drawn.push(`${hx},${hy}`);
            curSeg = i;
            break;
          }
        }
        if (curSeg !== lastSeg) {
          lastSeg = curSeg;
          ctx.sound.step(curSeg);
        }

        const pStr = drawn.join(' ');
        glow.setAttribute('points', pStr);
        line.setAttribute('points', pStr);
        runner.setAttribute('cx', hx);
        runner.setAttribute('cy', hy);

        if (t < 1) {
          rafId = global.requestAnimationFrame(frame);
        } else {
          rafId = null;
          tracing = false;
          ctx.setBusy(false);
          tracedCols.add(startCol);
          revealedBots.add(endCol);
          renderAll();

          const showPopup = ctx.getState().showResultPopup;
          const winnerLabelObj = {
            id: team.id,
            label: `${team.label} → ${resultNum}番`,
            color: team.color
          };
          ctx.onWin(winnerLabelObj, 'amidakuji', {
            inlineOnly: !showPopup,
            skipAutoLast: true,
            note: `あみだ結果: ${resultNum}番`
          });
        }
      }

      rafId = global.requestAnimationFrame(frame);
    }

    autoBtn.addEventListener('click', () => {
      if (tracing || pool.length === 0) return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      slotAssign = shuffleArray(pool);
      tracedCols.clear();
      revealedBots.clear();
      selectedTrayItemId = null;
      const layer = svg.querySelector('#kp-amida-trace-layer');
      if (layer) layer.innerHTML = '';
      renderAll();
    });

    rebuildBtn.addEventListener('click', () => {
      if (tracing) return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      tracedCols.clear();
      revealedBots.clear();
      const layer = svg.querySelector('#kp-amida-trace-layer');
      if (layer) layer.innerHTML = '';
      generateRungs();
      renderAll();
    });

    numToggleBtn.addEventListener('click', () => {
      if (tracing) return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      /* 切替ボタンを押すたびに下の番号をランダムでシャッフル！ */
      showNumbers = !showNumbers;
      shuffleBottomNumbers();
      revealedBots.clear();
      tracedCols.clear();
      const layer = svg.querySelector('#kp-amida-trace-layer');
      if (layer) layer.innerHTML = '';
      renderAll();
      ctx.toast(showNumbers ? '番号をランダムにシャッフルしました！' : '「?」表示に切り替えました（順番を再シャッフル済み）');
    });

    initRound();

    return {
      render: initRound,
      start() {},
      reset: initRound,
      resize() { drawSvgLines(); },
      onStateChange(reason) {
        if (reason === 'textColor') {
          renderAll();
          return;
        }
        if (reason === 'win' || reason === 'resultsPanel' || reason === 'popupOption' || reason === 'sound') {
          return;
        }
        if (!tracing) initRound();
      },
      destroy() {
        if (rafId) global.cancelAnimationFrame(rafId);
        if (dragGhost) { dragGhost.remove(); dragGhost = null; }
      }
    };
  }

  KP.registry.register({
    id: 'amidakuji',
    label: 'あみだ',
    fullLabel: 'あみだくじ抽選',
    order: 4,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="3" x2="5" y2="21"/><line x1="12" y1="3" x2="12" y2="21"/><line x1="19" y1="3" x2="19" y2="21"/><line x1="5" y1="8" x2="12" y2="8"/><line x1="12" y1="14" x2="19" y2="14"/><line x1="5" y1="18" x2="12" y2="18"/></svg>',
    create: createAmidakuji
  });
})(window);
