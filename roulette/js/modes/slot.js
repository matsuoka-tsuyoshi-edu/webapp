/**
 * KirariPick Mode: Slot Machine (スロット)
 * 数値モード(0〜999の整数)では桁別ドラムリール、テキストモードでは名前ジャンボリールに自動切替
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  function detectNumericMode(items) {
    if (!items || items.length === 0) return null;
    let maxVal = -1;
    for (let i = 0; i < items.length; i++) {
      const lbl = String(items[i].label || '').trim();
      if (!/^\d{1,3}$/.test(lbl)) return null;
      const v = parseInt(lbl, 10);
      if (v > maxVal) maxVal = v;
    }
    if (maxVal < 0 || maxVal > 999) return null;
    const digits = maxVal >= 100 ? 3 : 2;
    return { digits };
  }

  function createSlot(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-slot';
    wrap.innerHTML = `
      <div class="slot-machine">
        <div class="slot-lights slot-lights-left" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span>
        </div>
        <div class="slot-window-wrap">
          <div class="slot-badge">SLOT MACHINE</div>
          <div class="slot-viewport" aria-live="polite">
            <div class="slot-guide-line" aria-hidden="true"></div>
            <div class="slot-reels"></div>
          </div>
          <div class="slot-hint">スタートで回転・途中でストップもOK！</div>
        </div>
        <div class="slot-lights slot-lights-right" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span>
        </div>
      </div>
    `;
    container.appendChild(wrap);

    const machine = wrap.querySelector('.slot-machine');
    const reelsEl = wrap.querySelector('.slot-reels');
    const hintEl = wrap.querySelector('.slot-hint');
    const badgeEl = wrap.querySelector('.slot-badge');

    let items = [];
    let running = false;
    let timers = [];
    let winner = null;
    let numericCfg = null;
    let reelStates = [];
    let stopRequested = false;

    function clearTimers() {
      timers.forEach((id) => {
        global.clearInterval(id);
        global.clearTimeout(id);
      });
      timers = [];
    }

    function renderIdle() {
      items = ctx.getRemaining();
      numericCfg = detectNumericMode(items);
      reelsEl.innerHTML = '';
      reelStates = [];

      if (numericCfg) {
        machine.classList.add('is-numeric');
        machine.classList.remove('is-text');
        badgeEl.textContent = 'NUMBER SLOT';
        const dCount = numericCfg.digits;
        for (let i = 0; i < dCount; i++) {
          const reel = document.createElement('div');
          reel.className = 'slot-reel digit-reel';
          reel.innerHTML = `<div class="slot-cell">?</div>`;
          reelsEl.appendChild(reel);
          reelStates.push({ el: reel.querySelector('.slot-cell'), reel, stopped: true, value: '?' });
        }
        hintEl.textContent = items.length > 0 ? '桁ごとにピタッと止まります！' : '対象がありません';
      } else {
        machine.classList.remove('is-numeric');
        machine.classList.add('is-text');
        badgeEl.textContent = 'KIRARI SLOT';
        const reel = document.createElement('div');
        reel.className = 'slot-reel text-reel';
        const preview = items.length > 0 ? items[0].label : '対象なし';
        reel.innerHTML = `
          <div class="slot-cell sub-cell"></div>
          <div class="slot-cell main-cell">${escapeHtml(items.length > 0 ? 'READY' : preview)}</div>
          <div class="slot-cell sub-cell"></div>
        `;
        reelsEl.appendChild(reel);
        reelStates.push({
          reel,
          topEl: reel.children[0],
          el: reel.children[1],
          botEl: reel.children[2],
          stopped: true
        });
        hintEl.textContent = items.length > 0 ? 'スタートで回転・途中でストップもOK！' : '対象がありません';
      }
    }

    function escapeHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function finishSpin() {
      clearTimers();
      running = false;
      machine.classList.remove('is-spinning');
      machine.classList.add('is-win');
      const winRef = winner;
      timers.push(global.setTimeout(() => {
        machine.classList.remove('is-win');
        ctx.setBusy(false);
        ctx.onWin(winRef, 'slot');
      }, 420));
    }

    function startNumericSpin() {
      const digits = numericCfg.digits;
      const padded = String(parseInt(winner.label, 10)).padStart(digits, '0');
      let stoppedCount = 0;

      reelStates.forEach((st, idx) => {
        st.stopped = false;
        st.reel.classList.add('is-rolling');
        st.reel.classList.remove('is-locked');
        let tick = idx * 3;
        const iv = global.setInterval(() => {
          if (st.stopped) return;
          st.el.textContent = String((tick++) % 10);
          if (idx === digits - 1) ctx.sound.slotTick(tick);
        }, 52 + idx * 10);
        timers.push(iv);

        const stopDelay = 900 + idx * 620;
        const to = global.setTimeout(() => {
          lockDigit(idx, padded[idx]);
        }, stopDelay);
        timers.push(to);
        st.stopFn = () => lockDigit(idx, padded[idx]);
      });

      function lockDigit(idx, char) {
        const st = reelStates[idx];
        if (!st || st.stopped) return;
        st.stopped = true;
        st.reel.classList.remove('is-rolling');
        st.reel.classList.add('is-locked');
        st.el.textContent = char;
        ctx.sound.slotStop(idx);
        stoppedCount++;
        if (stoppedCount >= digits) {
          finishSpin();
        }
      }
    }

    function startTextSpin() {
      const st = reelStates[0];
      st.stopped = false;
      st.reel.classList.add('is-rolling');
      st.reel.classList.remove('is-locked');

      let idx = Math.floor(Math.random() * items.length);
      let stepCount = 0;
      let speed = 55;
      let slowing = false;
      let slowStepsLeft = 0;

      function updateCells(centerIdx) {
        const n = items.length;
        const prev = items[(centerIdx - 1 + n) % n];
        const curr = items[centerIdx % n];
        const next = items[(centerIdx + 1) % n];
        st.topEl.textContent = prev ? prev.label : '';
        st.el.textContent = curr ? curr.label : '';
        st.el.style.color = curr ? curr.color : '';
        st.botEl.textContent = next ? next.label : '';
      }

      function lockFinal() {
        if (st.stopped) return;
        st.stopped = true;
        st.reel.classList.remove('is-rolling');
        st.reel.classList.add('is-locked');
        const winIdx = items.indexOf(winner);
        updateCells(winIdx >= 0 ? winIdx : 0);
        st.el.style.color = winner.color || '#1F2437';
        ctx.sound.slotStop(2);
        finishSpin();
      }

      st.stopFn = () => {
        if (!slowing) {
          slowing = true;
          slowStepsLeft = 5;
        } else {
          lockFinal();
        }
      };

      function step() {
        if (st.stopped) return;
        idx = (idx + 1) % items.length;
        stepCount++;
        updateCells(idx);
        ctx.sound.slotTick(stepCount);

        if (!slowing && stepCount >= 26) {
          slowing = true;
          slowStepsLeft = 8;
        }

        if (slowing) {
          slowStepsLeft--;
          speed = Math.min(280, speed * 1.24);
          if (slowStepsLeft <= 0) {
            lockFinal();
            return;
          }
        }
        const to = global.setTimeout(step, speed);
        timers.push(to);
      }

      step();
    }

    function start() {
      if (running) {
        stop();
        return;
      }
      items = ctx.getRemaining();
      if (items.length === 0) {
        ctx.onEmpty();
        return;
      }
      renderIdle();
      winner = items[Math.floor(Math.random() * items.length)];
      running = true;
      stopRequested = false;
      machine.classList.add('is-spinning');
      machine.classList.remove('is-win');
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.sound.click();

      if (numericCfg) {
        startNumericSpin();
      } else {
        startTextSpin();
      }
      ctx.refreshActionButton();
    }

    function stop() {
      if (!running) return;
      stopRequested = true;
      /* まだ止まっていない最初のリールを即ロック */
      for (let i = 0; i < reelStates.length; i++) {
        if (!reelStates[i].stopped && typeof reelStates[i].stopFn === 'function') {
          reelStates[i].stopFn();
          break;
        }
      }
    }

    function onClickStage() {
      if (!running) start();
      else stop();
    }
    machine.addEventListener('click', onClickStage);

    renderIdle();

    return {
      render: renderIdle,
      start,
      stop,
      reset() {
        clearTimers();
        running = false;
        machine.classList.remove('is-spinning', 'is-win');
        ctx.setBusy(false);
        renderIdle();
      },
      resize() {},
      onStateChange() {
        if (!running) renderIdle();
      },
      getActionState() {
        return {
          label: running ? 'ストップ！' : 'スタート！',
          disabled: false,
          isStop: running
        };
      },
      destroy() {
        clearTimers();
        machine.removeEventListener('click', onClickStage);
      }
    };
  }

  KP.registry.register({
    id: 'slot',
    label: 'スロット',
    fullLabel: 'スロット抽選',
    order: 2,
    actionLabel: 'スタート！',
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><line x1="8.7" y1="5" x2="8.7" y2="19"/><line x1="15.3" y1="5" x2="15.3" y2="19"/><path d="M5 12h1M11.5 12h1M18 12h1"/></svg>',
    create: createSlot
  });
})(window);
