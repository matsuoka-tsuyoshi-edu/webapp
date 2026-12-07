(() => {
  'use strict';

  const APP_VERSION = '0.2.0';

  // ---- State ----
  const state = {
    modeType: 'dan',       // 'dan' | 'mix'
    dan: 5,                // 1..9
    mix: '2345',           // '2345' | '6789' | 'all'
    order: 'asc',          // 'asc' | 'desc' | 'random'
    soundOn: true,

    questions: [],         // Array of { a, b }
    currentIndex: 0,
    stage: 'question',     // 'question' | 'tashikame' | 'tokkun'

    tashikameStep: 0,      // 0: initial (A×(B-1)), 1: answer revealed, 2: +A attached
    tokkunK: 1,            // 1..9
    tokkunRevealed: false,
    tokkunContinuedPastTarget: false,

    countdownTimer: null,
    tokkunTimer: null,
    audioCtx: null,
  };

  // ---- DOM References ----
  const screens = {
    setup: document.getElementById('screen-setup'),
    countdown: document.getElementById('screen-countdown'),
    quiz: document.getElementById('screen-quiz'),
    complete: document.getElementById('screen-complete'),
  };

  const orientationOverlay = document.getElementById('orientation-overlay');
  const topBar = document.getElementById('top-bar');
  const modeBadge = document.getElementById('mode-badge');
  const progressPill = document.getElementById('progress-pill');
  const btnHome = document.getElementById('btn-home');
  const btnSound = document.getElementById('btn-sound');
  const soundIcon = document.getElementById('sound-icon');
  const soundLabel = document.getElementById('sound-label');
  const btnSoundHome = document.getElementById('btn-sound-home');

  const danButtons = Array.from(document.querySelectorAll('.dan-btn'));
  const mixButtons = Array.from(document.querySelectorAll('.mix-btn'));
  const orderButtons = Array.from(document.querySelectorAll('.order-btn'));
  const orderNote = document.getElementById('order-note');
  const startSummary = document.getElementById('start-summary');
  const btnStart = document.getElementById('btn-start');

  const countdownLabel = document.getElementById('countdown-label');
  const countdownNumber = document.getElementById('countdown-number');

  const problemCard = document.getElementById('problem-card');
  const probA = document.getElementById('prob-a');
  const probB = document.getElementById('prob-b');

  // Tashikame DOM
  const tashikamePanel = document.getElementById('tashikame-panel');
  const tashikameEqArea = document.getElementById('tashikame-equation-area');
  const tashikameBase1Note = document.getElementById('tashikame-base1-note');
  const base1Text = document.getElementById('base1-text');
  const btnPrevFact = document.getElementById('btn-prev-fact');
  const prevFactText = document.getElementById('prev-fact-text');
  const prevAnswerWrap = document.getElementById('prev-answer-wrap');
  const btnPrevAnswer = document.getElementById('btn-prev-answer');
  const prevAnswerNum = document.getElementById('prev-answer-num');
  const plusChunk = document.getElementById('plus-chunk');
  const plusNum = document.getElementById('plus-num');
  const visualCaptionText = document.getElementById('visual-caption-text');
  const visualGroups = document.getElementById('visual-groups');

  // Tokkun DOM
  const tokkunPanel = document.getElementById('tokkun-panel');
  const tokkunDanLabel = document.getElementById('tokkun-dan-label');
  const tokkunTargetText = document.getElementById('tokkun-target-text');
  const tokkunSteps = document.getElementById('tokkun-steps');
  const btnTokkunEq = document.getElementById('btn-tokkun-eq');
  const tokkunA = document.getElementById('tokkun-a');
  const tokkunK = document.getElementById('tokkun-k');
  const tokkunEqSign = document.getElementById('tokkun-eq-sign');
  const tokkunAns = document.getElementById('tokkun-ans');
  const tokkunTapHint = document.getElementById('tokkun-tap-hint');
  const tokkunAfterActions = document.getElementById('tokkun-after-actions');
  const btnTokkunContinue = document.getElementById('btn-tokkun-continue');
  const btnTokkunBackQ = document.getElementById('btn-tokkun-back-q');

  // Quiz Controls & Complete DOM
  const btnHint = document.getElementById('btn-hint');
  const btnHintLabel = document.getElementById('btn-hint-label');
  const btnNext = document.getElementById('btn-next');
  const btnNextLabel = document.getElementById('btn-next-label');
  const completeSummary = document.getElementById('complete-summary');
  const btnRetry = document.getElementById('btn-retry');
  const btnBackHome = document.getElementById('btn-back-home');

  // ---- Audio Helper (Web Audio API) ----
  function getAudioCtx() {
    if (!state.soundOn) return null;
    if (!state.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        state.audioCtx = new AudioCtx();
      }
    }
    if (state.audioCtx && state.audioCtx.state === 'suspended') {
      state.audioCtx.resume().catch(() => {});
    }
    return state.audioCtx;
  }

  function playTone(freq, duration = 0.12, type = 'sine', volume = 0.14, delay = 0) {
    const ctx = getAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playBeepCount() {
    playTone(587.33, 0.14, 'triangle', 0.15);
  }

  function playBeepStart() {
    playTone(587.33, 0.1, 'triangle', 0.15, 0);
    playTone(880, 0.22, 'triangle', 0.17, 0.09);
  }

  function playPop() {
    playTone(659.25, 0.1, 'sine', 0.13);
  }

  function playChime() {
    playTone(523.25, 0.11, 'triangle', 0.14, 0);
    playTone(659.25, 0.15, 'triangle', 0.15, 0.09);
  }

  function playSuccess() {
    playTone(523.25, 0.12, 'triangle', 0.14, 0);
    playTone(659.25, 0.12, 'triangle', 0.14, 0.1);
    playTone(783.99, 0.14, 'triangle', 0.14, 0.2);
    playTone(1046.5, 0.28, 'triangle', 0.16, 0.3);
  }

  // ---- Utilities ----
  function clearTimers() {
    if (state.countdownTimer) {
      clearTimeout(state.countdownTimer);
      state.countdownTimer = null;
    }
    if (state.tokkunTimer) {
      clearTimeout(state.tokkunTimer);
      state.tokkunTimer = null;
    }
  }

  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
    topBar.classList.toggle('hidden', name === 'setup');
  }

  function getModeLabel() {
    if (state.modeType === 'dan') {
      const orderLabels = {
        asc: '最初から',
        desc: '後ろから',
        random: 'ランダム',
      };
      return `${state.dan}の段・${orderLabels[state.order]}`;
    }
    const mixLabels = {
      '2345': '2・3・4・5の段ランダム',
      '6789': '6・7・8・9の段ランダム',
      'all': '全部ランダム',
    };
    return mixLabels[state.mix];
  }

  function getQuestionCountLabel() {
    return state.modeType === 'dan' ? '全9問' : '10問';
  }

  function updateSoundUI() {
    const icon = state.soundOn ? '🔊' : '🔇';
    const label = state.soundOn ? 'おと ON' : 'おと OFF';

    soundIcon.textContent = icon;
    soundLabel.textContent = label;
    btnSound.setAttribute('aria-pressed', String(state.soundOn));

    const homeIcon = btnSoundHome.querySelector('.sound-home-icon');
    const homeLabel = btnSoundHome.querySelector('.sound-home-label');
    homeIcon.textContent = icon;
    homeLabel.textContent = label;
    btnSoundHome.setAttribute('aria-pressed', String(state.soundOn));
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    updateSoundUI();
    if (state.soundOn) {
      playPop();
    }
  }

  // ---- Setup Screen Logic ----
  function renderSetup() {
    danButtons.forEach((btn) => {
      const d = Number(btn.dataset.dan);
      btn.classList.toggle('selected', state.modeType === 'dan' && state.dan === d);
    });

    mixButtons.forEach((btn) => {
      btn.classList.toggle('selected', state.modeType === 'mix' && state.mix === btn.dataset.mix);
    });

    const isMix = state.modeType === 'mix';
    if (isMix) {
      state.order = 'random';
    }

    orderButtons.forEach((btn) => {
      const ord = btn.dataset.order;
      btn.disabled = isMix && ord !== 'random';
      btn.classList.toggle('selected', state.order === ord);
    });

    orderNote.textContent = isMix ? 'ランダム 10問' : '全9問';
    startSummary.textContent = `${getModeLabel()}（${getQuestionCountLabel()}）`;
  }

  function generateQuestions() {
    if (state.modeType === 'dan') {
      const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
      const ordered =
        state.order === 'asc'
          ? nums
          : state.order === 'desc'
          ? nums.slice().reverse()
          : shuffle(nums);
      return ordered.map((b) => ({ a: state.dan, b }));
    }

    const pools = {
      '2345': [2, 3, 4, 5],
      '6789': [6, 7, 8, 9],
      'all': [1, 2, 3, 4, 5, 6, 7, 8, 9],
    };
    const aPool = pools[state.mix];
    const allPairs = [];
    for (const a of aPool) {
      for (let b = 1; b <= 9; b++) {
        allPairs.push({ a, b });
      }
    }
    return shuffle(allPairs).slice(0, 10);
  }

  // ---- Countdown & Quiz Start ----
  function startQuiz() {
    clearTimers();
    state.questions = generateQuestions();
    state.currentIndex = 0;
    state.stage = 'question';

    const label = getModeLabel();
    modeBadge.textContent = label;
    progressPill.textContent = `1 / ${state.questions.length}`;
    countdownLabel.textContent = label;

    showScreen('countdown');
    runCountdown(3);
  }

  function runCountdown(n) {
    if (n <= 0) {
      playBeepStart();
      showScreen('quiz');
      renderQuestion();
      return;
    }

    countdownNumber.textContent = String(n);
    // Restart pop animation cleanly
    countdownNumber.style.animation = 'none';
    void countdownNumber.offsetWidth;
    countdownNumber.style.animation = '';

    playBeepCount();
    state.countdownTimer = setTimeout(() => {
      runCountdown(n - 1);
    }, 700);
  }

  // ---- Quiz Question Rendering ----
  function currentProblem() {
    return state.questions[state.currentIndex];
  }

  function renderQuestion() {
    clearTimers();
    const { a, b } = currentProblem();
    state.stage = 'question';
    state.tashikameStep = 0;

    progressPill.textContent = `${state.currentIndex + 1} / ${state.questions.length}`;
    probA.textContent = String(a);
    probB.textContent = String(b);

    problemCard.classList.remove('hidden', 'compact');
    // Re-trigger card pop animation
    const expr = problemCard.querySelector('.problem-expression');
    expr.style.animation = 'none';
    void expr.offsetWidth;
    expr.style.animation = '';

    tashikamePanel.classList.add('hidden');
    tokkunPanel.classList.add('hidden');

    btnHint.disabled = false;
    btnHint.classList.remove('tokkun-active');
    btnHintLabel.textContent = 'たしかめ';
    btnNextLabel.textContent =
      state.currentIndex === state.questions.length - 1 ? 'おわる' : 'つぎへ';
  }

  // ---- Tashikame (Verification) Mode ----
  function createVisualTray(count, isAdded = false) {
    const tray = document.createElement('div');
    tray.className = 'visual-tray' + (isAdded ? ' added-tray' : '');

    if (isAdded) {
      const tag = document.createElement('span');
      tag.className = 'tray-tag';
      tag.textContent = `＋${count}`;
      tray.appendChild(tag);
    }

    for (let i = 1; i <= count; i++) {
      const dot = document.createElement('span');
      dot.className = 'visual-dot' + (i === 6 ? ' five-break' : '');
      tray.appendChild(dot);
    }
    return tray;
  }

  function renderVisualGroups(a, groupCount, added = false) {
    visualGroups.innerHTML = '';
    for (let g = 0; g < groupCount; g++) {
      visualGroups.appendChild(createVisualTray(a, false));
    }
    if (added) {
      visualGroups.appendChild(createVisualTray(a, true));
    }
  }

  function enterTashikame() {
    clearTimers();
    const { a, b } = currentProblem();
    state.stage = 'tashikame';
    state.tashikameStep = 0;

    problemCard.classList.remove('hidden');
    problemCard.classList.add('compact');
    tashikamePanel.classList.remove('hidden');
    tokkunPanel.classList.add('hidden');

    btnHint.disabled = false;
    btnHint.classList.add('tokkun-active');
    btnHintLabel.textContent = 'とっくん';

    if (b === 1) {
      // Pedagogical handling: 2nd graders don't use ×0; show 1 group of A
      tashikameEqArea.classList.add('hidden');
      tashikameBase1Note.classList.remove('hidden');
      base1Text.textContent = `${a} が 1こぶん だよ！`;
      visualCaptionText.textContent = `${a} が 1こぶん（${a}×1）`;
      renderVisualGroups(a, 1, false);
    } else {
      tashikameEqArea.classList.remove('hidden');
      tashikameBase1Note.classList.add('hidden');

      const prevB = b - 1;
      prevFactText.textContent = `${a} × ${prevB}`;
      prevAnswerNum.textContent = String(a * prevB);
      plusNum.textContent = String(a);

      btnPrevFact.classList.remove('revealed');
      btnPrevFact.disabled = false;
      prevAnswerWrap.classList.add('hidden');
      btnPrevAnswer.classList.remove('revealed');
      btnPrevAnswer.disabled = false;
      plusChunk.classList.add('hidden');

      visualCaptionText.textContent = `${a} が ${prevB}こぶん（${a}×${prevB}）`;
      renderVisualGroups(a, prevB, false);
    }

    playPop();
  }

  function handlePrevFactTap() {
    if (state.stage !== 'tashikame' || state.tashikameStep !== 0) return;
    state.tashikameStep = 1;
    btnPrevFact.classList.add('revealed');
    btnPrevFact.disabled = true;
    prevAnswerWrap.classList.remove('hidden');
    playChime();
  }

  function handlePrevAnswerTap() {
    if (state.stage !== 'tashikame' || state.tashikameStep !== 1) return;
    const { a, b } = currentProblem();
    state.tashikameStep = 2;

    btnPrevAnswer.classList.add('revealed');
    btnPrevAnswer.disabled = true;

    // Show "+ A" sliding in next to previous answer
    plusChunk.classList.remove('hidden');

    // Add 1 more group of A to the visual diagram with animation
    visualGroups.appendChild(createVisualTray(a, true));
    visualCaptionText.textContent = `${a} が ${b - 1}こぶん に ${a} の かたまり を たすよ！`;

    playChime();
  }

  // ---- Tokkun (Drill from ×1) Mode ----
  function enterTokkun() {
    clearTimers();
    const { a, b } = currentProblem();
    state.stage = 'tokkun';
    state.tokkunK = 1;
    state.tokkunRevealed = false;
    state.tokkunContinuedPastTarget = false;

    problemCard.classList.add('hidden');
    tashikamePanel.classList.add('hidden');
    tokkunPanel.classList.remove('hidden');

    tokkunDanLabel.textContent = String(a);
    tokkunTargetText.textContent = `${a} × ${b}`;

    btnHint.disabled = true;
    btnHint.classList.add('tokkun-active');
    btnHintLabel.textContent = 'とっくん中';

    renderTokkunStep();
    playPop();
  }

  function renderTokkunStepsBar() {
    const { b } = currentProblem();
    tokkunSteps.innerHTML = '';
    const maxStep = state.tokkunContinuedPastTarget ? 9 : Math.max(b, state.tokkunK);

    for (let k = 1; k <= 9; k++) {
      // Show up to target B initially, or all 9 if continued past target
      if (k > maxStep && k > b) continue;
      const pill = document.createElement('span');
      pill.className = 'tokkun-step-pill';
      if (k < state.tokkunK) {
        pill.classList.add('done');
      } else if (k === state.tokkunK) {
        pill.classList.add('current');
      }
      if (k === b) {
        pill.classList.add('target');
      }
      pill.textContent = `×${k}`;
      tokkunSteps.appendChild(pill);
    }
  }

  function renderTokkunStep() {
    clearTimers();
    const { a, b } = currentProblem();
    const k = state.tokkunK;
    state.tokkunRevealed = false;

    tokkunA.textContent = String(a);
    tokkunK.textContent = String(k);
    tokkunAns.textContent = String(a * k);

    tokkunEqSign.classList.add('hidden');
    tokkunAns.classList.add('hidden');
    tokkunAfterActions.classList.add('hidden');

    if (k === b) {
      tokkunTapHint.textContent = 'ねらいの もんだい！ こたえたら タップ（または つぎへ →）';
    } else {
      tokkunTapHint.textContent = 'しき を タップすると こたえ が でるよ';
    }

    renderTokkunStepsBar();
  }

  function handleTokkunEqTap() {
    if (state.stage !== 'tokkun') return;
    const { a, b } = currentProblem();
    const k = state.tokkunK;

    // If answer already shown and waiting to advance, tapping again advances immediately
    if (state.tokkunRevealed) {
      if (k < b || (state.tokkunContinuedPastTarget && k < 9)) {
        clearTimers();
        state.tokkunK += 1;
        renderTokkunStep();
        playPop();
      }
      return;
    }

    state.tokkunRevealed = true;
    tokkunEqSign.classList.remove('hidden');
    tokkunAns.classList.remove('hidden');

    if (k < b || (state.tokkunContinuedPastTarget && k < 9)) {
      tokkunTapHint.textContent = `つぎは ${a} × ${k + 1} だよ…`;
      playChime();
      state.tokkunTimer = setTimeout(() => {
        if (state.stage === 'tokkun' && state.tokkunK === k) {
          state.tokkunK += 1;
          renderTokkunStep();
          playPop();
        }
      }, 1200);
    } else if (k === b && b < 9 && !state.tokkunContinuedPastTarget) {
      // Reached target problem! Pause here so teacher/kid can celebrate or move on
      playSuccess();
      tokkunTapHint.textContent = `できた！ 「つぎへ (→)」か「もんだい に もどる」をおしてね`;
      btnTokkunContinue.textContent = `つづき（${a} × ${b + 1}〜）も やる`;
      btnTokkunContinue.classList.remove('hidden');
      tokkunAfterActions.classList.remove('hidden');
      renderTokkunStepsBar();
    } else {
      // Reached ×9
      playSuccess();
      tokkunTapHint.textContent = `${a}の段 ぜんぶ できたね！`;
      btnTokkunContinue.classList.add('hidden');
      tokkunAfterActions.classList.remove('hidden');
      renderTokkunStepsBar();
    }
  }

  // ---- Navigation Actions ----
  function handleHintAction() {
    if (state.stage === 'question') {
      enterTashikame();
    } else if (state.stage === 'tashikame') {
      enterTokkun();
    }
  }

  function handleNextAction() {
    clearTimers();
    if (state.currentIndex < state.questions.length - 1) {
      state.currentIndex += 1;
      renderQuestion();
      playPop();
    } else {
      completeSummary.textContent = `${getModeLabel()}（${getQuestionCountLabel()}）クリア！`;
      showScreen('complete');
      playSuccess();
    }
  }

  function goHome() {
    clearTimers();
    showScreen('setup');
    renderSetup();
  }

  // ---- Event Listeners ----
  danButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.modeType = 'dan';
      state.dan = Number(btn.dataset.dan);
      renderSetup();
      playPop();
    });
  });

  mixButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.modeType = 'mix';
      state.mix = btn.dataset.mix;
      renderSetup();
      playPop();
    });
  });

  orderButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      state.order = btn.dataset.order;
      renderSetup();
      playPop();
    });
  });

  btnStart.addEventListener('click', startQuiz);
  btnRetry.addEventListener('click', startQuiz);
  btnHome.addEventListener('click', goHome);
  btnBackHome.addEventListener('click', goHome);

  btnSound.addEventListener('click', toggleSound);
  btnSoundHome.addEventListener('click', toggleSound);

  btnHint.addEventListener('click', handleHintAction);
  btnNext.addEventListener('click', handleNextAction);

  btnPrevFact.addEventListener('click', handlePrevFactTap);
  btnPrevAnswer.addEventListener('click', handlePrevAnswerTap);

  btnTokkunEq.addEventListener('click', handleTokkunEqTap);
  btnTokkunContinue.addEventListener('click', () => {
    const { b } = currentProblem();
    if (state.stage !== 'tokkun' || b >= 9) return;
    state.tokkunContinuedPastTarget = true;
    state.tokkunK = b + 1;
    renderTokkunStep();
    playPop();
  });
  btnTokkunBackQ.addEventListener('click', () => {
    renderQuestion();
    playPop();
  });

  // Keyboard shortcuts for classroom presenter / PC convenience
  document.addEventListener('keydown', (e) => {
    if (!screens.quiz.classList.contains('active')) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNextAction();
    } else if (e.key === '?' || e.key === '／') {
      e.preventDefault();
      handleHintAction();
    }
  });

  // ---- Strict Cache Invalidation & Version Check ----
  async function enforceNoCache() {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (_) {
      // Ignore if unavailable (e.g., private mode / file://)
    }

    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (_) {
      // Ignore if Cache Storage is unavailable
    }

    // Check server version.json without cache when served via HTTP/HTTPS
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      try {
        const res = await fetch(`./version.json?_ts=${Date.now()}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
          },
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.version && data.version !== APP_VERSION) {
            const guardKey = 'flashkuku_reloaded_for';
            if (sessionStorage.getItem(guardKey) !== data.version) {
              sessionStorage.setItem(guardKey, data.version);
              const url = new URL(window.location.href);
              url.searchParams.set('_v', data.version);
              window.location.replace(url.toString());
              return;
            }
          }
        }
      } catch (_) {
        // Ignore network errors (e.g., offline check)
      }
    }
  }

  // Reload if Safari restores from Back-Forward Cache (bfcache)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      window.location.reload();
    }
  });

  // ---- Tablet Gesture & Scroll Lock (iPadOS Safari) ----
  function setupTabletLocks() {
    // Prevent Safari pinch-to-zoom gestures
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evtName) => {
      document.addEventListener(evtName, (e) => e.preventDefault(), { passive: false });
    });

    // Prevent multi-touch pinch
    document.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length > 1) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    // Prevent drag scrolling / rubber-band bounce on iPad Safari
    document.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );

    // Prevent double-tap zoom
    document.addEventListener(
      'dblclick',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
  }

  // ---- Portrait Orientation Lock ----
  function syncOrientation() {
    const isPortrait = window.innerHeight > window.innerWidth;
    document.body.classList.toggle('is-portrait', isPortrait);
    if (orientationOverlay) {
      orientationOverlay.hidden = !isPortrait;
    }
  }

  window.addEventListener('resize', syncOrientation);
  window.addEventListener('orientationchange', () => {
    syncOrientation();
    setTimeout(syncOrientation, 120);
  });

  // ---- Init ----
  enforceNoCache();
  setupTabletLocks();
  syncOrientation();
  updateSoundUI();
  renderSetup();
})();
