/**
 * KirariPick Mode: Race (レース — 順番ぎめ)
 * 出場者を「車 / 馬 / 犬 / 猫 / カエル / 赤ちゃん」から選んで全員統一！
 * カウントダウン → デッドヒート → ゴール順がそのまま右の結果ボードへ！
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  const RACER_TYPES = [
    { id: 'car',   label: '車',       emoji: '🚗' },
    { id: 'horse', label: '馬',       emoji: '🐴' },
    { id: 'dog',   label: '犬',       emoji: '🐶' },
    { id: 'cat',   label: '猫',       emoji: '🐱' },
    { id: 'frog',  label: 'カエル',   emoji: '🐸' },
    { id: 'baby',  label: '赤ちゃん', emoji: '👶' }
  ];

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function createRace(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-race';
    wrap.innerHTML = `
      <div class="race-toolbar">
        <div class="race-type-picker" role="group" aria-label="出場キャラクター選択"></div>
        <button type="button" class="stage-pill-btn primary race-start-btn">スタート！</button>
        <button type="button" class="stage-pill-btn race-reset-btn">もう一度ならぶ</button>
      </div>
      <div class="race-countdown" hidden></div>
      <div class="race-track-scroll scrollable">
        <div class="race-track"></div>
      </div>
    `;
    container.appendChild(wrap);

    const pickerEl = wrap.querySelector('.race-type-picker');
    const startBtn = wrap.querySelector('.race-start-btn');
    const resetBtn = wrap.querySelector('.race-reset-btn');
    const countdownEl = wrap.querySelector('.race-countdown');
    const trackEl = wrap.querySelector('.race-track');

    let selectedType = 'car';
    let racers = [];
    let state = 'idle'; // 'idle' | 'countdown' | 'running' | 'finished'
    let rafId = null;
    let timers = [];
    let finishOrder = 0;

    function clearAll() {
      if (rafId) { global.cancelAnimationFrame(rafId); rafId = null; }
      timers.forEach((id) => global.clearTimeout(id));
      timers = [];
    }

    function currentEmoji() {
      const f = RACER_TYPES.find((r) => r.id === selectedType);
      return f ? f.emoji : '🚗';
    }

    function buildPicker() {
      pickerEl.innerHTML = '';
      RACER_TYPES.forEach((rt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'toggle-chip race-type-chip' + (selectedType === rt.id ? ' is-active' : '');
        b.innerHTML = `<span>${rt.emoji}</span> <span>${rt.label}</span>`;
        b.addEventListener('click', () => {
          if (state === 'running' || state === 'countdown') return;
          selectedType = rt.id;
          ctx.sound.unlock();
          ctx.sound.click();
          buildPicker();
          updateRacerVisuals();
        });
        pickerEl.appendChild(b);
      });
    }

    function setupRacers() {
      clearAll();
      state = 'idle';
      finishOrder = 0;
      countdownEl.hidden = true;
      startBtn.disabled = false;
      ctx.setBusy(false);

      const items = ctx.getRemaining();
      racers = items.map((it, idx) => ({
        item: it,
        idx,
        progress: 0, // 0..100
        speed: 0,
        finished: false,
        rank: 0,
        burstTimer: 0,
        wobbleOffset: Math.random() * Math.PI * 2,
        laneEl: null,
        runnerEl: null,
        rankBadgeEl: null
      }));

      trackEl.innerHTML = '';
      if (racers.length === 0) {
        trackEl.innerHTML = '<div class="stage-empty-msg">出場者がありません</div>';
        return;
      }

      const emoji = currentEmoji();
      const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';
      racers.forEach((rc) => {
        const lane = document.createElement('div');
        lane.className = 'race-lane';
        lane.innerHTML = `
          <div class="race-lane-label" style="background:${rc.item.color || '#FFD166'}; color:${textColor}">${escapeHtml(rc.item.label)}</div>
          <div class="race-lane-body">
            <div class="race-finish-line" aria-hidden="true"></div>
            <div class="race-runner" style="left:0%">
              <span class="runner-rank" hidden></span>
              <span class="runner-emoji">${emoji}</span>
            </div>
          </div>
        `;
        trackEl.appendChild(lane);
        rc.laneEl = lane;
        rc.runnerEl = lane.querySelector('.race-runner');
        rc.rankBadgeEl = lane.querySelector('.runner-rank');
      });
    }

    function updateRacerVisuals() {
      const emoji = currentEmoji();
      racers.forEach((rc) => {
        const em = rc.runnerEl && rc.runnerEl.querySelector('.runner-emoji');
        if (em) em.textContent = emoji;
      });
    }

    function startRace() {
      if (state !== 'idle' || racers.length === 0) return;
      state = 'countdown';
      startBtn.disabled = true;
      ctx.setBusy(true);
      ctx.sound.unlock();

      const steps = ['3', '2', '1', 'GO!'];
      steps.forEach((txt, i) => {
        timers.push(global.setTimeout(() => {
          countdownEl.textContent = txt;
          countdownEl.hidden = false;
          countdownEl.classList.remove('is-pop');
          void countdownEl.offsetWidth;
          countdownEl.classList.add('is-pop');
          ctx.sound.countdownBeep(i === steps.length - 1);

          if (i === steps.length - 1) {
            timers.push(global.setTimeout(() => {
              countdownEl.hidden = true;
              beginRunning();
            }, 340));
          }
        }, i * 560));
      });
    }

    function beginRunning() {
      state = 'running';
      racers.forEach((rc) => {
        rc.speed = 0.28 + Math.random() * 0.22;
        rc.burstTimer = 20 + Math.floor(Math.random() * 50);
      });

      let frameCnt = 0;
      function tick() {
        frameCnt++;
        let allDone = true;

        racers.forEach((rc) => {
          if (rc.finished) return;
          allDone = false;

          rc.burstTimer--;
          if (rc.burstTimer <= 0) {
            rc.speed = 0.20 + Math.random() * 0.42;
            rc.burstTimer = 18 + Math.floor(Math.random() * 48);
          }

          /* ほどよく接戦にしてワクワク感を演出！ */
          const jitter = (Math.random() - 0.46) * 0.14;
          rc.progress = Math.min(100, rc.progress + Math.max(0.10, rc.speed + jitter));
          const bob = Math.sin(frameCnt * 0.35 + rc.wobbleOffset) * 3;
          rc.runnerEl.style.left = `calc(${rc.progress}% - ${rc.progress * 0.96}px)`;
          rc.runnerEl.style.transform = `translateY(${bob}px)`;

          if (rc.progress >= 100) {
            rc.finished = true;
            finishOrder++;
            rc.rank = finishOrder;
            rc.runnerEl.style.left = 'auto';
            rc.runnerEl.style.right = '22px';
            rc.runnerEl.style.transform = 'translateY(0)';
            rc.rankBadgeEl.textContent = `${rc.rank}位`;
            rc.rankBadgeEl.hidden = false;
            rc.laneEl.classList.add('is-finished');
            if (rc.rank === 1) rc.laneEl.classList.add('is-first');
            ctx.sound.slotStop((rc.rank - 1) % 3);
            ctx.onWin(rc.item, 'race', {
              inlineOnly: true,
              skipAutoLast: true,
              orderNum: rc.rank,
              note: `レース:${rc.rank}位 (${selectedType})`
            });
          }
        });

        if (allDone) {
          rafId = null;
          state = 'finished';
          ctx.setBusy(false);
          ctx.sound.allDone();
          ctx.toast('🏁 全員ゴールしました！右の結果ボードで確認できます♪', 3600);
          return;
        }
        rafId = global.requestAnimationFrame(tick);
      }

      rafId = global.requestAnimationFrame(tick);
    }

    startBtn.addEventListener('click', startRace);
    resetBtn.addEventListener('click', () => {
      if (state === 'running' || state === 'countdown') return;
      ctx.sound.unlock();
      ctx.sound.click();
      setupRacers();
    });

    buildPicker();
    setupRacers();

    return {
      render: setupRacers,
      start: startRace,
      reset: setupRacers,
      resize() {},
      onStateChange(reason) {
        if (reason === 'win' || reason === 'resultsPanel' || reason === 'popupOption' || reason === 'sound') return;
        if (reason === 'textColor') {
          const tc = ctx.getState().labelTextColor || '#111827';
          trackEl.querySelectorAll('.race-lane-label').forEach((el) => { el.style.color = tc; });
          return;
        }
        if (state === 'idle') setupRacers();
      },
      destroy() { clearAll(); }
    };
  }

  KP.registry.register({
    id: 'race',
    label: 'レース',
    fullLabel: 'みんなでレース（車/動物/赤ちゃん）',
    category: 'order',
    inOverflow: true,
    order: 8,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    create: createRace
  });
})(window);
