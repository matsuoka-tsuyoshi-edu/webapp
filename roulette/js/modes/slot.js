/**
 * KirariPick Mode: Slot Machine (スロット v2)
 * 本物のドラムのように縦スクロールでクルクル回転！
 * 右の赤いレバーでスタート・各リールのSTOPボタンで個別停止も可能。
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

  /* 1班〜999班のような接頭辞／接尾辞付き数値も検出して桁別ドラムで回す */
  function detectNumericPattern(items) {
    if (!items || items.length === 0) return null;
    const re = /^([^\d]*)(\d{1,3})([^\d]*)$/;
    const first = re.exec(String(items[0].label || '').trim());
    if (!first) return null;
    const prefix = first[1];
    const suffix = first[3];
    let maxVal = parseInt(first[2], 10);
    for (let i = 1; i < items.length; i++) {
      const m = re.exec(String(items[i].label || '').trim());
      if (!m || m[1] !== prefix || m[3] !== suffix) return null;
      const v = parseInt(m[2], 10);
      if (v > maxVal) maxVal = v;
    }
    return {
      prefix,
      suffix,
      digits: maxVal >= 100 ? 3 : maxVal >= 10 ? 2 : 1,
      regex: re
    };
  }

  function createSlot(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-slot';
    wrap.innerHTML = `
      <div class="slot-rig">
        <div class="slot-machine">
          <div class="slot-lights slot-lights-left" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
          <div class="slot-body">
            <div class="slot-marquee">✦ KIRARI SLOT ✦</div>
            <div class="slot-window-row">
              <div class="slot-affix slot-prefix" hidden></div>
              <div class="slot-viewport">
                <div class="slot-payline" aria-hidden="true"></div>
                <div class="slot-reels"></div>
              </div>
              <div class="slot-affix slot-suffix" hidden></div>
            </div>
            <div class="slot-stops-row"></div>
            <div class="slot-hint">右のレバーを引くか、リールをタップでスタート！</div>
          </div>
          <div class="slot-lights slot-lights-right" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>
        <button type="button" class="slot-lever" aria-label="レバーを引いてスロットを回す" title="レバーを引く！">
          <span class="lever-shaft"></span>
          <span class="lever-knob"></span>
          <span class="lever-base"></span>
          <span class="lever-label">PULL</span>
        </button>
      </div>
    `;
    container.appendChild(wrap);

    const machine = wrap.querySelector('.slot-machine');
    const reelsEl = wrap.querySelector('.slot-reels');
    const stopsRow = wrap.querySelector('.slot-stops-row');
    const prefixEl = wrap.querySelector('.slot-prefix');
    const suffixEl = wrap.querySelector('.slot-suffix');
    const hintEl = wrap.querySelector('.slot-hint');
    const leverBtn = wrap.querySelector('.slot-lever');

    let items = [];
    let numCfg = null;
    let running = false;
    let reelObjs = [];
    let winner = null;
    let lockedWinner = null;
    let rafId = null;
    let timers = [];

    function clearAll() {
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
      timers.forEach((id) => global.clearTimeout(id));
      timers = [];
    }

    function cellHeight() {
      return Math.max(96, Math.min(180, Math.floor((container.clientHeight || 480) * 0.29)));
    }

    function buildReelStrip(values, ch, isDigit) {
      const reel = document.createElement('div');
      reel.className = 'slot-reel ' + (isDigit ? 'digit-reel' : 'text-reel');
      reel.style.height = (ch * 1.48) + 'px';

      const track = document.createElement('div');
      track.className = 'slot-track';
      /* 滑らかな無限ループのため3周分を並べる */
      const repeats = 3;
      for (let r = 0; r < repeats; r++) {
        for (let i = 0; i < values.length; i++) {
          const cell = document.createElement('div');
          cell.className = 'slot-cell';
          cell.style.height = ch + 'px';
          cell.style.lineHeight = ch + 'px';
          cell.textContent = values[i].text;
          if (values[i].color) cell.style.color = values[i].color;
          track.appendChild(cell);
        }
      }
      reel.appendChild(track);
      reelsEl.appendChild(reel);

      const viewH = ch * 1.48;
      const centerOffset = (viewH - ch) / 2;

      return {
        reel,
        track,
        values,
        ch,
        centerOffset,
        cycleH: values.length * ch,
        pos: 0, // px within cycleH
        speed: 0,
        state: 'idle', // 'idle' | 'spin' | 'stopping' | 'locked'
        targetPos: 0,
        stopBtn: null,
        lastStep: -1
      };
    }

    function applyTrackPos(obj) {
      const mod = ((obj.pos % obj.cycleH) + obj.cycleH) % obj.cycleH;
      /* 中央サイクル(1周目)を描画して上下に見切れなし */
      const y = -(obj.cycleH + mod) + obj.centerOffset;
      obj.track.style.transform = `translate3d(0, ${y}px, 0)`;
    }

    function renderIdle() {
      clearAll();
      running = false;
      machine.classList.remove('is-spinning', 'is-win');
      leverBtn.classList.remove('is-pulled');

      items = ctx.getRemaining();
      numCfg = detectNumericPattern(items);
      reelsEl.innerHTML = '';
      stopsRow.innerHTML = '';
      reelObjs = [];

      const ch = cellHeight();

      if (items.length === 0) {
        prefixEl.hidden = true;
        suffixEl.hidden = true;
        reelsEl.innerHTML = '<div class="slot-empty">全員決定しました！</div>';
        hintEl.textContent = '';
        return;
      }

      if (numCfg) {
        prefixEl.textContent = numCfg.prefix;
        prefixEl.hidden = !numCfg.prefix;
        suffixEl.textContent = numCfg.suffix;
        suffixEl.hidden = !numCfg.suffix;
        reelsEl.classList.toggle('is-single-digit', numCfg.digits === 1);

        const digitValues = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => ({ text: d }));
        const lockedMatch = lockedWinner ? numCfg.regex.exec(String(lockedWinner.label || '').trim()) : null;
        const lockedPadded = lockedMatch ? String(parseInt(lockedMatch[2], 10)).padStart(numCfg.digits, '0') : null;

        for (let i = 0; i < numCfg.digits; i++) {
          const obj = buildReelStrip(digitValues, ch, true);
          const initDigit = lockedPadded ? parseInt(lockedPadded[i], 10) : ((i * 2) % 10);
          obj.pos = initDigit * ch;
          applyTrackPos(obj);
          if (lockedPadded) obj.reel.classList.add('is-locked');
          const stopBtn = document.createElement('button');
          stopBtn.type = 'button';
          stopBtn.className = 'slot-stop-btn';
          stopBtn.textContent = 'STOP';
          stopBtn.disabled = true;
          stopBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (running && obj.state === 'spin') requestStopReel(i);
          });
          stopsRow.appendChild(stopBtn);
          obj.stopBtn = stopBtn;
          reelObjs.push(obj);
        }
      } else {
        prefixEl.hidden = true;
        suffixEl.hidden = true;
        reelsEl.classList.remove('is-single-digit');
        const vals = items.map((it) => ({ text: it.label, color: '#111827' }));
        const obj = buildReelStrip(vals, ch, false);
        const lockedIdx = lockedWinner ? items.findIndex((it) => it.id === lockedWinner.id) : -1;
        obj.pos = (lockedIdx >= 0 ? lockedIdx : 0) * ch;
        applyTrackPos(obj);
        if (lockedIdx >= 0) obj.reel.classList.add('is-locked');
        const stopBtn = document.createElement('button');
        stopBtn.type = 'button';
        stopBtn.className = 'slot-stop-btn';
        stopBtn.textContent = 'STOP';
        stopBtn.disabled = true;
        stopBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (running && obj.state === 'spin') requestStopReel(0);
        });
        stopsRow.appendChild(stopBtn);
        obj.stopBtn = stopBtn;
        reelObjs.push(obj);
      }

      hintEl.textContent = lockedWinner
        ? `★ ${lockedWinner.label} に決定！`
        : '右のレバーを引くか、リールをタップでスタート！';
    }

    function requestStopReel(idx) {
      const obj = reelObjs[idx];
      if (!obj || obj.state !== 'spin') return;
      obj.state = 'stopping';
      if (obj.stopBtn) obj.stopBtn.disabled = true;
      obj.reel.classList.remove('is-spinning');

      let targetIndex = 0;
      if (numCfg) {
        const m = numCfg.regex.exec(String(winner.label || '').trim());
        const padded = String(parseInt(m ? m[2] : '0', 10)).padStart(numCfg.digits, '0');
        targetIndex = parseInt(padded[idx], 10);
      } else {
        targetIndex = Math.max(0, items.indexOf(winner));
      }

      const desiredMod = targetIndex * obj.ch;
      const curMod = ((obj.pos % obj.cycleH) + obj.cycleH) % obj.cycleH;
      let dist = desiredMod - curMod;
      if (dist < obj.ch * 1.5) dist += obj.cycleH;
      obj.startStopPos = obj.pos;
      obj.targetPos = obj.pos + dist;
      obj.stopStartTime = performance.now();
      obj.stopDuration = numCfg ? 520 : 950;
      obj.reelIdx = idx;
    }

    function finishAll() {
      clearAll();
      running = false;
      lockedWinner = winner;
      machine.classList.remove('is-spinning');
      machine.classList.add('is-win');
      const winRef = winner;
      const showPopup = ctx.getState().showResultPopup;
      hintEl.textContent = `★ ${winRef.label} に決定！`;
      timers.push(global.setTimeout(() => {
        ctx.setBusy(false);
        ctx.onWin(winRef, 'slot', { inlineOnly: !showPopup });
      }, showPopup ? 460 : 120));
    }

    function tickLoop(now) {
      let anyActive = false;
      let allLocked = true;

      for (let i = 0; i < reelObjs.length; i++) {
        const obj = reelObjs[i];
        if (obj.state === 'spin') {
          anyActive = true;
          allLocked = false;
          obj.pos += obj.speed;
          const step = Math.floor(obj.pos / obj.ch);
          if (step !== obj.lastStep) {
            obj.lastStep = step;
            if (i === reelObjs.length - 1) ctx.sound.slotTick(step);
          }
          applyTrackPos(obj);
        } else if (obj.state === 'stopping') {
          anyActive = true;
          allLocked = false;
          const t = Math.min(1, (now - obj.stopStartTime) / obj.stopDuration);
          /* 軽く行き過ぎて戻る気持ちいいバウンド停止 (easeOutBack) */
          const c1 = 1.35;
          const c3 = c1 + 1;
          const eased = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
          obj.pos = obj.startStopPos + (obj.targetPos - obj.startStopPos) * eased;
          applyTrackPos(obj);

          if (t >= 1) {
            obj.state = 'locked';
            obj.pos = obj.targetPos;
            applyTrackPos(obj);
            obj.reel.classList.add('is-locked');
            ctx.sound.slotStop(i);
          }
        } else if (obj.state !== 'locked') {
          allLocked = false;
        }
      }

      if (allLocked) {
        finishAll();
        return;
      }
      if (anyActive) {
        rafId = global.requestAnimationFrame(tickLoop);
      }
    }

    function start() {
      if (running) {
        /* 回転中にタップされたら左から順番にストップ */
        for (let i = 0; i < reelObjs.length; i++) {
          if (reelObjs[i].state === 'spin') {
            requestStopReel(i);
            break;
          }
        }
        return;
      }

      items = ctx.getRemaining();
      if (items.length === 0) {
        ctx.onEmpty();
        return;
      }

      lockedWinner = null;
      renderIdle();
      winner = items[Math.floor(Math.random() * items.length)];
      running = true;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.slotLever();

      /* レバーを引くアニメーション */
      leverBtn.classList.add('is-pulled');
      timers.push(global.setTimeout(() => leverBtn.classList.remove('is-pulled'), 380));

      machine.classList.add('is-spinning');
      machine.classList.remove('is-win');
      hintEl.textContent = 'STOPボタンで止められます（自動でも停止）';

      reelObjs.forEach((obj, idx) => {
        obj.state = 'spin';
        obj.speed = (obj.ch * (numCfg ? 0.34 : 0.28)) + idx * 4;
        obj.reel.classList.add('is-spinning');
        obj.reel.classList.remove('is-locked');
        if (obj.stopBtn) obj.stopBtn.disabled = false;

        /* 自動停止スケジュール */
        const autoDelay = numCfg ? (1250 + idx * 720) : 1700;
        timers.push(global.setTimeout(() => requestStopReel(idx), autoDelay));
      });

      rafId = global.requestAnimationFrame(tickLoop);
    }

    leverBtn.addEventListener('click', start);
    wrap.querySelector('.slot-viewport').addEventListener('click', start);

    renderIdle();

    return {
      render: renderIdle,
      start,
      reset() {
        clearAll();
        running = false;
        lockedWinner = null;
        ctx.setBusy(false);
        renderIdle();
      },
      resize() {
        if (!running && !lockedWinner) renderIdle();
      },
      onStateChange(reason) {
        if (reason === 'win' || reason === 'resultsPanel' || reason === 'popupOption' || reason === 'sound' || reason === 'textColor') {
          return;
        }
        if (!running) {
          lockedWinner = null;
          renderIdle();
        }
      },
      destroy() {
        clearAll();
        leverBtn.removeEventListener('click', start);
      }
    };
  }

  KP.registry.register({
    id: 'slot',
    label: 'スロット',
    fullLabel: 'スロット抽選',
    order: 2,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="17" height="14" rx="3"/><line x1="7.7" y1="5" x2="7.7" y2="19"/><line x1="13.3" y1="5" x2="13.3" y2="19"/><path d="M21 8v6"/><circle cx="21" cy="6.5" r="1.5" fill="currentColor"/></svg>',
    create: createSlot
  });
})(window);
