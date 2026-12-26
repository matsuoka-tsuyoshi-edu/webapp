/**
 * KirariPick Mode: Amidakuji (あみだくじ v3.5)
 * ・開いた時点で全員を上の枠にランダム配置済み！（手間ゼロですぐ遊べる♪）
 * ・開始前は上のチームをドラッグ＆ドロップで入れ替えOK／横線の追加・削除もOK／下番号のD&D入れ替えもOK
 * ・縦向きスマホでは「？⇄番号切替」「並び替え」「線を引き直す」を盤面の上の1行バーに表示し、下のゴールが見切れない！
 * ・決まったチームをもう一度タップすると、その経路と下の順番がキラリと光る！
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
        <div class="amida-top-bar" role="toolbar" aria-label="あみだくじ操作">
          <button type="button" class="stage-pill-btn amida-top-num-toggle">？ → ランダム</button>
          <button type="button" class="stage-pill-btn primary amida-top-shuffle-btn">並び替え</button>
          <button type="button" class="stage-pill-btn amida-top-rebuild-btn">引き直し</button>
        </div>
        <div class="amida-board-v2">
          <div class="amida-board-scroll scrollable-xy">
            <div class="amida-scroll-inner">
              <div class="amida-top-slots" role="group" aria-label="チーム配置スロット"></div>
              <svg class="amida-svg-v2" preserveAspectRatio="none"></svg>
              <div class="amida-bot-slots" role="group" aria-label="ゴール番号"></div>
            </div>
          </div>
        </div>
        <div class="amida-sub-hint">上のチームはドラッグで入れ替えOK・タップでスタート！線の間タップで追加／線タップで削除（開始後はロック）</div>
      </div>
      <aside class="amida-side-panel" aria-label="あみだくじ操作パネル">
        <div class="amida-panel-title">🏆 結果一覧</div>
        <div class="amida-tray scrollable" aria-label="結果一覧"></div>
        <div class="amida-panel-actions">
          <button type="button" class="stage-pill-btn amida-num-toggle">？ → ランダム番号</button>
          <button type="button" class="stage-pill-btn primary amida-auto-btn">並び替え</button>
          <button type="button" class="stage-pill-btn amida-rebuild-btn">線を引き直す</button>
        </div>
      </aside>
    `;
    container.appendChild(wrap);

    const panelTitleEl = wrap.querySelector('.amida-panel-title');
    const subHintEl = wrap.querySelector('.amida-sub-hint');
    const topBarEl = wrap.querySelector('.amida-top-bar');
    const topNumToggleBtn = wrap.querySelector('.amida-top-num-toggle');
    const topShuffleBtn = wrap.querySelector('.amida-top-shuffle-btn');
    const topRebuildBtn = wrap.querySelector('.amida-top-rebuild-btn');
    const boardScrollEl = wrap.querySelector('.amida-board-scroll');
    const scrollInnerEl = wrap.querySelector('.amida-scroll-inner');
    const topSlotsEl = wrap.querySelector('.amida-top-slots');
    const botSlotsEl = wrap.querySelector('.amida-bot-slots');
    const svg = wrap.querySelector('.amida-svg-v2');
    const trayEl = wrap.querySelector('.amida-tray');
    const autoBtn = wrap.querySelector('.amida-auto-btn');
    const rebuildBtn = wrap.querySelector('.amida-rebuild-btn');
    const numToggleBtn = wrap.querySelector('.amida-num-toggle');

    let pool = [];
    let slotAssign = [];
    let bottomNums = [];
    let revealedBots = new Set();
    let tracedResults = new Map(); // startCol -> { endCol, resultNum, pts, teamColor }
    let spotlightCol = -1;
    let spotlightBot = -1;
    let bottomMode = 'hidden'; // 'hidden' | 'random' | 'ordered'
    let rungs = [];
    let tracing = false;
    let rafId = null;
    let selectedTrayItemId = null;
    let dragGhost = null;

    /* 何人でも対応（横スクロールであみだを全幅表示） */
    function initRound() {
      if (rafId) { global.cancelAnimationFrame(rafId); rafId = null; }
      tracing = false;
      ctx.setBusy(false);

      const rem = ctx.getRemaining();
      pool = rem.slice();
      /* 開いた時点ですでに上の枠に全員ランダム配置！（手動ドラッグで入れ替えOK） */
      slotAssign = shuffleArray(pool);
      revealedBots.clear();
      tracedResults.clear();
      spotlightCol = -1;
      spotlightBot = -1;
      selectedTrayItemId = null;
      shuffleBottomNumbers();
      generateRungs();
      renderAll();
    }

    function clearTraceState() {
      revealedBots.clear();
      tracedResults.clear();
      spotlightCol = -1;
      spotlightBot = -1;
    }

    function shuffleBottomNumbers() {
      bottomNums = shuffleArray(pool.map((_, i) => i + 1));
    }

    function svgWidth() {
      return Math.max(1000, pool.length * 100);
    }

    function hasCollision(col, y) {
      const minGap = 0.048;
      return rungs.some((rg) => {
        if (rg.col === col && Math.abs(rg.y - y) < minGap) return true;
        if (Math.abs(rg.col - col) === 1 && Math.abs(rg.y - y) < minGap) return true;
        return false;
      });
    }

    function countRungsOnLine(lineIdx) {
      let cnt = 0;
      for (let i = 0; i < rungs.length; i++) {
        if (rungs[i].col === lineIdx || rungs[i].col === lineIdx - 1) cnt++;
      }
      return cnt;
    }

    function generateRungs() {
      const n = pool.length;
      rungs = [];
      if (n < 2) return;
      const rows = Math.max(9, Math.min(18, Math.floor(n * 0.75) + 6));
      for (let r = 1; r <= rows; r++) {
        const yBase = r / (rows + 1);
        let c = 0;
        while (c < n - 1) {
          if (Math.random() < 0.56) {
            const jitter = (Math.random() - 0.5) * (0.35 / (rows + 1));
            const y = Math.max(0.06, Math.min(0.94, yBase + jitter));
            if (!hasCollision(c, y)) {
              rungs.push({ col: c, y });
              c += 2;
              continue;
            }
          }
          c += 1;
        }
      }
      /* すべての縦線に最低2本以上の横線を必ず入れる（一直線の子ゼロ！） */
      for (let lineIdx = 0; lineIdx < n; lineIdx++) {
        let guard = 0;
        while (countRungsOnLine(lineIdx) < 2 && guard < 40) {
          guard++;
          const candCols = [];
          if (lineIdx > 0) candCols.push(lineIdx - 1);
          if (lineIdx < n - 1) candCols.push(lineIdx);
          const col = candCols[Math.floor(Math.random() * candCols.length)];
          const y = 0.08 + Math.random() * 0.84;
          if (!hasCollision(col, y)) {
            rungs.push({ col, y });
          }
        }
      }
      rungs.sort((a, b) => a.y - b.y);
    }

    function computePath(startCol) {
      const n = pool.length;
      const vw = svgWidth();
      const vh = 500;
      const colX = (c) => ((c + 0.5) / n) * vw;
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
      return { pts, endCol: col };
    }

    function buildStaticTraceSvg() {
      const active = spotlightCol >= 0 ? tracedResults.get(spotlightCol) : null;
      if (!active || !active.pts || active.pts.length < 2) return '';
      const pStr = active.pts.map((p) => `${p.x},${p.y}`).join(' ');
      const last = active.pts[active.pts.length - 1];
      return `
        <polyline fill="none" stroke="${active.teamColor || '#FFE47A'}" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" opacity="0.58" points="${pStr}"/>
        <polyline fill="none" stroke="#FF5C5C" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" points="${pStr}"/>
        <circle cx="${last.x}" cy="${last.y - 10}" r="14" fill="#FFC233" stroke="#1F2437" stroke-width="4"/>
      `;
    }

    function scrollLaneIntoView(colIdx) {
      if (!boardScrollEl || pool.length === 0) return;
      const target = botSlotsEl.querySelector(`[data-bot-idx="${colIdx}"]`);
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }

    function renderAll() {
      const n = pool.length;
      const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';
      const darkText = isDarkColor(textColor);

      /* 大人数時は各レーンの幅を確保して横スクロール対応（gap=0 で SVG と 1px のズレもゼロ！） */
      const laneMinPx = 86;
      if (scrollInnerEl) {
        if (n > 0) {
          scrollInnerEl.style.minWidth = (n * laneMinPx) + 'px';
          scrollInnerEl.style.width = '100%';
        } else {
          scrollInnerEl.style.minWidth = '100%';
          scrollInnerEl.style.width = '100%';
        }
      }

      topSlotsEl.style.gridTemplateColumns = `repeat(${Math.max(1, n)}, 1fr)`;
      botSlotsEl.style.gridTemplateColumns = `repeat(${Math.max(1, n)}, 1fr)`;

      if (bottomMode === 'hidden') {
        numToggleBtn.textContent = '？ → ランダム番号';
        if (topNumToggleBtn) topNumToggleBtn.textContent = '？ → ランダム';
      } else if (bottomMode === 'random') {
        numToggleBtn.textContent = 'ランダム → 順番どおり';
        if (topNumToggleBtn) topNumToggleBtn.textContent = 'ランダム → 順番';
      } else {
        numToggleBtn.textContent = '順番どおり → ？';
        if (topNumToggleBtn) topNumToggleBtn.textContent = '順番 → ？';
      }

      const assignedIds = new Set(slotAssign.filter(Boolean).map((it) => it.id));
      const unplaced = pool.filter((it) => !assignedIds.has(it.id));
      const started = tracing || tracedResults.size > 0;

      /* あみだが始まったら編集ボタンを非表示にして盤面をロック！ */
      autoBtn.hidden = started;
      rebuildBtn.hidden = started;
      numToggleBtn.hidden = started;
      if (topBarEl) topBarEl.hidden = started;
      if (subHintEl) {
        subHintEl.textContent = started
          ? '決まったチームをタップすると下の順番と経路が光ります！'
          : '上のチームはドラッグで入れ替えOK・タップでスタート！';
      }

      if (pool.length === 0) {
        panelTitleEl.textContent = 'チーム一覧';
        topSlotsEl.innerHTML = '';
        botSlotsEl.innerHTML = '';
        svg.innerHTML = '';
        trayEl.innerHTML = '<div class="amida-empty-note">対象がありません</div>';
        return;
      }

      if (unplaced.length === 0) {
        /* すべてはめ終えたら右パネルを「結果一覧」に切り替え！ */
        panelTitleEl.textContent = '🏆 結果一覧';
        const decided = [];
        tracedResults.forEach((info, colIdx) => {
          const t = slotAssign[colIdx];
          if (t) decided.push({ num: info.resultNum, label: t.label, color: t.color, colIdx });
        });
        decided.sort((a, b) => a.num - b.num);

        if (decided.length === 0) {
          trayEl.innerHTML = '<div class="amida-empty-note">全員セット済み！<br>上のチームは<strong>ドラッグで入れ替え</strong>できます。<br>タップするとスタート♪</div>';
        } else {
          trayEl.innerHTML = '';
          decided.forEach((d) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'amida-result-row' + (spotlightCol === d.colIdx ? ' is-spotlight' : '');
            row.innerHTML = `<span class="amida-res-num">${d.num}</span><span class="amida-res-name" style="background:${d.color || '#FFD166'}; color:${textColor}">${escapeHtml(d.label)}</span>`;
            row.addEventListener('click', () => {
              if (tracing) return;
              ctx.sound.unlock();
              ctx.sound.step(d.num);
              spotlightCol = d.colIdx;
              spotlightBot = tracedResults.get(d.colIdx).endCol;
              renderAll();
              scrollLaneIntoView(spotlightBot);
            });
            trayEl.appendChild(row);
          });
          const leftCount = slotAssign.filter((it, idx) => it && !tracedResults.has(idx)).length;
          if (leftCount > 0) {
            const note = document.createElement('div');
            note.className = 'amida-empty-note';
            note.style.padding = '8px 4px';
            note.innerHTML = `<small>残り ${leftCount} 組（上のチームをタップ）</small>`;
            trayEl.appendChild(note);
          }
        }
      } else {
        panelTitleEl.textContent = 'チーム一覧';
        trayEl.innerHTML = '';
        unplaced.forEach((it) => {
          const chip = document.createElement('div');
          chip.className = 'amida-team-chip' + (selectedTrayItemId === it.id ? ' is-selected' : '');
          chip.style.background = it.color || '#FFD166';
          chip.style.color = textColor;
          if (!darkText) chip.style.textShadow = '0 1px 2px rgba(17,24,39,0.45)';
          chip.textContent = it.label;
          chip.dataset.itemId = it.id;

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
        const doneInfo = tracedResults.get(i);
        const isSpotlight = spotlightCol === i;
        const slot = document.createElement('div');
        slot.className =
          'amida-slot' +
          (it ? ' has-team' : ' is-empty') +
          (doneInfo ? ' is-traced' : '') +
          (isSpotlight ? ' is-spotlight' : '');
        slot.dataset.slotIdx = String(i);

        if (it) {
          slot.style.background = it.color || '#FFD166';
          slot.style.color = textColor;
          if (!darkText) slot.style.textShadow = '0 1px 2px rgba(17,24,39,0.45)';
          const badgeHtml = doneInfo ? `<span class="slot-done-badge">${doneInfo.resultNum}番</span>` : '';
          slot.innerHTML = `<span class="slot-team-text">${escapeHtml(truncate(it.label, n >= 8 ? 5 : 8))}</span>${badgeHtml}`;

          if (doneInfo) {
            /* すでに決まったチーム：タップで下の順番＆経路をキラリと光らせる！ */
            slot.addEventListener('click', () => {
              if (tracing) return;
              ctx.sound.unlock();
              ctx.sound.step(doneInfo.resultNum);
              spotlightCol = i;
              spotlightBot = doneInfo.endCol;
              renderAll();
              scrollLaneIntoView(doneInfo.endCol);
            });
          } else {
            /* まだ決まっていないチーム：ドラッグで入れ替え or タップで上から下へトレース！ */
            slot.addEventListener('pointerdown', (e) => {
              if (tracing) return;
              beginDrag(e, { type: 'slot', fromIdx: i, item: it }, slot, () => {
                traceFromTop(i);
              });
            });
          }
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

      /* 下部ゴール（? / ランダム / 順番どおり）＋番号表示中＆開始前はD&Dで入れ替えOK！ */
      const botDraggable = bottomMode !== 'hidden' && isEditable();
      botSlotsEl.innerHTML = '';
      for (let i = 0; i < n; i++) {
        const box = document.createElement('div');
        const isRev = revealedBots.has(i);
        const isSpot = spotlightBot === i;
        box.className =
          'amida-goal' +
          (isRev ? ' is-revealed' : '') +
          (isSpot ? ' is-spotlight' : '') +
          (botDraggable ? ' is-draggable' : '');
        box.dataset.botIdx = String(i);
        box.textContent = (bottomMode !== 'hidden' || isRev) ? String(bottomNums[i]) : '?';
        if (botDraggable) {
          box.title = 'ドラッグで番号を入れ替えできます';
          box.addEventListener('pointerdown', (e) => beginGoalDrag(e, i, box));
        }
        botSlotsEl.appendChild(box);
      }

      drawSvgLines(true);
    }

    function isEditable() {
      return !tracing && tracedResults.size === 0 && pool.length >= 2;
    }

    function drawSvgLines(useStaticHighlight) {
      const n = pool.length;
      const vw = svgWidth();
      const vh = 500;
      const editable = isEditable();
      svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      svg.classList.toggle('is-editable', editable);

      let traceMarkup = '';
      if (useStaticHighlight) {
        traceMarkup = buildStaticTraceSvg();
      } else {
        const oldTrace = svg.querySelector('#kp-amida-trace-layer');
        traceMarkup = oldTrace ? oldTrace.innerHTML : '';
      }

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
        parts.push(`<g class="amida-rung-group" data-rung-idx="${i}">`);
        parts.push(`<line class="amida-rung-vis" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="#94A3B8" stroke-width="6.5" stroke-linecap="round"/>`);
        if (editable) {
          /* タップで消しやすい透明ヒット領域 */
          parts.push(`<line class="amida-rung-hit" data-rung-idx="${i}" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="transparent" stroke-width="28" stroke-linecap="round"/>`);
        }
        parts.push(`</g>`);
      }
      parts.push(`<g id="kp-amida-trace-layer">${traceMarkup}</g>`);
      svg.innerHTML = parts.join('');
    }

    /* SVG タップで横線の追加・削除（開始前のみ許可） */
    svg.addEventListener('click', (e) => {
      if (!isEditable()) return;
      const hitEl = e.target && e.target.closest && e.target.closest('.amida-rung-hit');
      if (hitEl) {
        const idx = parseInt(hitEl.getAttribute('data-rung-idx'), 10);
        if (!isNaN(idx) && idx >= 0 && idx < rungs.length) {
          rungs.splice(idx, 1);
          ctx.sound.unlock();
          ctx.sound.click();
          drawSvgLines(false);
        }
        return;
      }

      /* 空いている場所をクリック/タップ → その間に横線を追加！ */
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const relX = (e.clientX - rect.left) / rect.width;
      const relY = (e.clientY - rect.top) / rect.height;
      if (relY < 0.05 || relY > 0.95) return;

      const n = pool.length;
      const colFloat = relX * n - 0.5;
      const col = Math.floor(colFloat);
      if (col < 0 || col >= n - 1) return;

      /* 近接衝突を避けてわずかに自動補正を試みる */
      let y = relY;
      if (hasCollision(col, y)) {
        const nudges = [-0.035, 0.035, -0.055, 0.055];
        let foundY = null;
        for (let k = 0; k < nudges.length; k++) {
          const cand = relY + nudges[k];
          if (cand >= 0.05 && cand <= 0.95 && !hasCollision(col, cand)) {
            foundY = cand;
            break;
          }
        }
        if (foundY === null) {
          ctx.toast('すぐ隣に線があるため置けません');
          return;
        }
        y = foundY;
      }

      rungs.push({ col, y });
      rungs.sort((a, b) => a.y - b.y);
      ctx.sound.unlock();
      ctx.sound.step(col);
      drawSvgLines(false);
    });

    /* Pointer Events ドラッグ＆ドロップ（トレイ内の縦スクロールと両立！） */
    function beginDrag(e, source, srcEl, onTapFallback) {
      if (tracing || e.button > 0) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const isTouch = e.pointerType === 'touch';
      let moved = false;
      let abortedForScroll = false;

      function onMove(mv) {
        if (abortedForScroll) return;
        const dx = mv.clientX - startX;
        const dy = mv.clientY - startY;
        if (!moved && Math.hypot(dx, dy) > 9) {
          /* タッチ操作でトレイ内を縦スワイプした時はスクロールを優先！ */
          if (isTouch && source.type === 'tray' && Math.abs(dy) > Math.abs(dx) * 1.15) {
            abortedForScroll = true;
            return;
          }
          /* タッチ操作であみだ上枠を横スワイプした時は横スクロールを優先？ -> 枠間ドラッグ優先は mouse or 上下動き */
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
          if (dropSlot && wrap.contains(dropSlot)) {
            const idx = parseInt(dropSlot.dataset.slotIdx, 10);
            if (!tracedResults.has(idx)) dropSlot.classList.add('is-drop-hover');
          }
        }
      }

      function onUp(up) {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        srcEl.classList.remove('is-dragging');
        document.querySelectorAll('.amida-slot.is-drop-hover').forEach((el) => el.classList.remove('is-drop-hover'));
        if (dragGhost) { dragGhost.remove(); dragGhost = null; }

        if (!moved) {
          if (typeof onTapFallback === 'function') onTapFallback();
          return;
        }

        const hit = document.elementFromPoint(up.clientX, up.clientY);
        const dropSlot = hit && hit.closest && hit.closest('.amida-slot');
        const dropTray = hit && hit.closest && hit.closest('.amida-tray');

        if (dropSlot && wrap.contains(dropSlot)) {
          const toIdx = parseInt(dropSlot.dataset.slotIdx, 10);
          if (tracedResults.has(toIdx)) return; // 確定済み枠は保護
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

    /* 下部ゴール番号のドラッグ＆ドロップ入れ替え（番号表示中・開始前のみ） */
    function beginGoalDrag(e, fromIdx, srcEl) {
      if (tracing || !isEditable() || bottomMode === 'hidden' || e.button > 0) return;
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;

      function onMove(mv) {
        const dx = mv.clientX - startX;
        const dy = mv.clientY - startY;
        if (!moved && Math.hypot(dx, dy) > 7) {
          moved = true;
          if (!dragGhost) {
            dragGhost = document.createElement('div');
            dragGhost.className = 'amida-drag-ghost is-goal-ghost';
            dragGhost.textContent = String(bottomNums[fromIdx]);
            document.body.appendChild(dragGhost);
          }
          srcEl.classList.add('is-dragging');
        }
        if (moved && dragGhost) {
          mv.preventDefault();
          dragGhost.style.left = mv.clientX + 'px';
          dragGhost.style.top = mv.clientY + 'px';
          document.querySelectorAll('.amida-goal.is-drop-hover').forEach((el) => el.classList.remove('is-drop-hover'));
          const hit = document.elementFromPoint(mv.clientX, mv.clientY);
          const dropGoal = hit && hit.closest && hit.closest('.amida-goal');
          if (dropGoal && wrap.contains(dropGoal)) dropGoal.classList.add('is-drop-hover');
        }
      }

      function onUp(up) {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        srcEl.classList.remove('is-dragging');
        document.querySelectorAll('.amida-goal.is-drop-hover').forEach((el) => el.classList.remove('is-drop-hover'));
        if (dragGhost) { dragGhost.remove(); dragGhost = null; }
        if (!moved) return;

        const hit = document.elementFromPoint(up.clientX, up.clientY);
        const dropGoal = hit && hit.closest && hit.closest('.amida-goal');
        if (dropGoal && wrap.contains(dropGoal)) {
          const toIdx = parseInt(dropGoal.dataset.botIdx, 10);
          if (!isNaN(toIdx) && toIdx !== fromIdx) {
            const tmp = bottomNums[toIdx];
            bottomNums[toIdx] = bottomNums[fromIdx];
            bottomNums[fromIdx] = tmp;
            ctx.sound.unlock();
            ctx.sound.click();
            renderAll();
          }
        }
      }

      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    }

    function traceFromTop(startCol) {
      if (tracing || !slotAssign[startCol] || tracedResults.has(startCol)) return;
      const team = slotAssign[startCol];
      tracing = true;
      autoBtn.hidden = true;
      rebuildBtn.hidden = true;
      numToggleBtn.hidden = true;
      if (topBarEl) topBarEl.hidden = true;
      spotlightCol = startCol;
      spotlightBot = -1;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.click();

      const { pts, endCol } = computePath(startCol);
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
      glow.setAttribute('stroke-width', '22');
      glow.setAttribute('stroke-linecap', 'round');
      glow.setAttribute('stroke-linejoin', 'round');
      glow.setAttribute('opacity', '0.58');

      const line = document.createElementNS(ns, 'polyline');
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', '#FF5C5C');
      line.setAttribute('stroke-width', '10.5');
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

      const duration = Math.min(2800, Math.max(1400, totalLen * 2.0));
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

          /* 結果を盤面に記録（絶対にリセットしない！） */
          tracedResults.set(startCol, {
            endCol,
            resultNum,
            pts,
            teamColor: team.color || '#FFE47A'
          });
          revealedBots.add(endCol);
          spotlightCol = startCol;
          spotlightBot = endCol;
          renderAll();
          scrollLaneIntoView(endCol);

          const showPopup = ctx.getState().showResultPopup;
          const winnerLabelObj = {
            id: team.id,
            label: team.label,
            color: team.color
          };
          ctx.onWin(winnerLabelObj, 'amidakuji', {
            inlineOnly: !showPopup,
            skipAutoLast: true,
            orderNum: resultNum,
            note: `順番:${resultNum}`
          });

          const totalPlaced = slotAssign.filter(Boolean).length;
          if (totalPlaced > 0 && tracedResults.size >= pool.length) {
            ctx.sound.allDone();
            ctx.toast('🎉 全員の順番が決まりました！チームをタップすると下の順番が光ります', 3800);
          }
        }
      }

      rafId = global.requestAnimationFrame(frame);
    }

    function onShuffleTeams() {
      if (tracing || pool.length === 0) return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      slotAssign = shuffleArray(pool);
      clearTraceState();
      selectedTrayItemId = null;
      renderAll();
      ctx.toast('上のチームを並び替えました（ドラッグで入れ替えOK）');
    }

    function onRebuildRungs() {
      if (tracing) return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      clearTraceState();
      generateRungs();
      renderAll();
    }

    function onToggleBottomMode() {
      if (tracing) return;
      ctx.sound.unlock();
      ctx.sound.shuffle();
      /* ランダム番号 → 左から順番どおり → ？ の3段階サイクル！ */
      if (bottomMode === 'hidden') {
        bottomMode = 'random';
        shuffleBottomNumbers();
        ctx.toast('ランダム番号を表示しました（ドラッグで入れ替えOK）');
      } else if (bottomMode === 'random') {
        bottomMode = 'ordered';
        bottomNums = pool.map((_, i) => i + 1);
        ctx.toast('左から順番どおりに表示しました（ドラッグで入れ替えOK）');
      } else {
        bottomMode = 'hidden';
        shuffleBottomNumbers();
        ctx.toast('「？」表示に戻しました（番号はランダム再シャッフル済み）');
      }
      clearTraceState();
      renderAll();
    }

    autoBtn.addEventListener('click', onShuffleTeams);
    rebuildBtn.addEventListener('click', onRebuildRungs);
    numToggleBtn.addEventListener('click', onToggleBottomMode);
    if (topShuffleBtn) topShuffleBtn.addEventListener('click', onShuffleTeams);
    if (topRebuildBtn) topRebuildBtn.addEventListener('click', onRebuildRungs);
    if (topNumToggleBtn) topNumToggleBtn.addEventListener('click', onToggleBottomMode);

    initRound();

    return {
      /* 結果モーダル閉じ等で呼ばれても盤面をリセットしない！ */
      render() {
        if (pool.length === 0) initRound();
        else renderAll();
      },
      start() {},
      reset: initRound,
      resize() { drawSvgLines(true); },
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
    category: 'order',
    order: 5,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="3" x2="5" y2="21"/><line x1="12" y1="3" x2="12" y2="21"/><line x1="19" y1="3" x2="19" y2="21"/><line x1="5" y1="8" x2="12" y2="8"/><line x1="12" y1="14" x2="19" y2="14"/><line x1="5" y1="18" x2="12" y2="18"/></svg>',
    create: createAmidakuji
  });
})(window);
