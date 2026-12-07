(() => {
  'use strict';

  const APP_VERSION = '0.3.0';
  const CUSTOM_PHRASES_STORAGE_KEY = 'flashkuku_custom_phrases_v1';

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

    // Phrase Editor / Voice Self-Study Prep State
    dictionary: null,
    customPhrases: {},     // { "2x2": ["..."] }
    editorDan: 2,          // 1..9
    editorKey: '2x2',      // "axb"
  };

  // ---- DOM References ----
  const screens = {
    setup: document.getElementById('screen-setup'),
    countdown: document.getElementById('screen-countdown'),
    quiz: document.getElementById('screen-quiz'),
    complete: document.getElementById('screen-complete'),
    phrases: document.getElementById('screen-phrases'),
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

  // Phrase Editor DOM
  const btnOpenPhrases = document.getElementById('btn-open-phrases');
  const btnPhrasesBack = document.getElementById('btn-phrases-back');
  const btnImportJson = document.getElementById('btn-import-json');
  const inputImportJson = document.getElementById('input-import-json');
  const btnExportJson = document.getElementById('btn-export-json');
  const btnResetPhrases = document.getElementById('btn-reset-phrases');
  const phrasesDanTabs = document.getElementById('phrases-dan-tabs');
  const phrasesFactList = document.getElementById('phrases-fact-list');
  const detailEqTitle = document.getElementById('detail-eq-title');
  const detailCustomChips = document.getElementById('detail-custom-chips');
  const detailPhraseChips = document.getElementById('detail-phrase-chips');
  const detailAliasChips = document.getElementById('detail-alias-chips');
  const formAddPhrase = document.getElementById('form-add-phrase');
  const inputAddPhrase = document.getElementById('input-add-phrase');
  const formTestPhrase = document.getElementById('form-test-phrase');
  const inputTestPhrase = document.getElementById('input-test-phrase');
  const testResultBox = document.getElementById('test-result-box');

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
    topBar.classList.toggle('hidden', name === 'setup' || name === 'phrases');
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

    // Prevent drag scrolling / rubber-band bounce on iPad Safari (allow inside .scrollable)
    document.addEventListener(
      'touchmove',
      (e) => {
        if (e.target && e.target.closest && e.target.closest('.scrollable')) {
          return;
        }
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

  // ---- Pronunciation Dictionary, Normalization & Judge Engine ----
  function normalizeText(str) {
    if (!str) return '';
    // Full-width alphanumeric to half-width, katakana to hiragana
    let out = String(str)
      .trim()
      .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .replace(/＝/g, '=')
      .replace(/[×✕*＊]/g, 'x')
      .toLowerCase();

    // Strip spaces and Japanese/ASCII punctuation
    out = out.replace(/[\s、。．，,!！?？・･「」『』()（）]/g, '');
    return out;
  }

  function stripPoliteSuffix(norm) {
    return norm.replace(/(ですよ|だよ|です|だね|だ|ね|よ)$/, '');
  }

  function parseJapaneseNumber(rawNorm) {
    const text = stripPoliteSuffix(rawNorm);
    if (!text) return null;

    if (/^\d+$/.test(text)) {
      const n = Number(text);
      return Number.isFinite(n) ? n : null;
    }

    const kanjiMap = { '〇': 0, '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
    if (/^[一二三四五六七八九十〇零]+$/.test(text)) {
      if (text === '十') return 10;
      const parts = text.split('十');
      if (parts.length === 1) {
        return text.length === 1 ? kanjiMap[text] : null;
      }
      if (parts.length === 2) {
        const tens = parts[0] === '' ? 1 : kanjiMap[parts[0]];
        const ones = parts[1] === '' ? 0 : kanjiMap[parts[1]];
        if (tens !== undefined && ones !== undefined) {
          return tens * 10 + ones;
        }
      }
      return null;
    }

    const kanaOnes = {
      'いち': 1, 'に': 2, 'さん': 3, 'し': 4, 'よん': 4,
      'ご': 5, 'ろく': 6, 'しち': 7, 'なな': 7, 'はち': 8,
      'く': 9, 'きゅう': 9,
    };
    const kanaTens = {
      'じゅう': 10,
      'にじゅう': 20,
      'さんじゅう': 30,
      'しじゅう': 40,
      'よんじゅう': 40,
      'ごじゅう': 50,
      'ろくじゅう': 60,
      'しちじゅう': 70,
      'ななじゅう': 70,
      'はちじゅう': 80,
      'きゅうじゅう': 90,
      'くじゅう': 90,
    };

    if (kanaOnes[text] !== undefined) return kanaOnes[text];
    if (kanaTens[text] !== undefined) return kanaTens[text];

    for (const [tWord, tVal] of Object.entries(kanaTens)) {
      if (text.startsWith(tWord)) {
        const rest = text.slice(tWord.length);
        if (kanaOnes[rest] !== undefined) {
          return tVal + kanaOnes[rest];
        }
      }
    }
    return null;
  }

  function loadCustomPhrasesFromStorage() {
    try {
      const raw = localStorage.getItem(CUSTOM_PHRASES_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveCustomPhrasesToStorage() {
    try {
      localStorage.setItem(CUSTOM_PHRASES_STORAGE_KEY, JSON.stringify(state.customPhrases));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  async function initDictionary() {
    // 1. Load embedded default dictionary immediately (supports file:// and offline)
    if (window.KUKU_DEFAULT_DICTIONARY && window.KUKU_DEFAULT_DICTIONARY.entries) {
      state.dictionary = JSON.parse(JSON.stringify(window.KUKU_DEFAULT_DICTIONARY));
    } else {
      state.dictionary = { version: '1.0.0', entries: {} };
    }

    // 2. Load any saved custom phrases from localStorage
    state.customPhrases = loadCustomPhrasesFromStorage();

    // 3. On HTTP/HTTPS, refresh from kuku-pronunciation.json with cache: 'no-store'
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      try {
        const res = await fetch(`./kuku-pronunciation.json?_ts=${Date.now()}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const remote = await res.json();
          if (remote && remote.entries) {
            state.dictionary = remote;
            // If remote JSON already includes customPhrases, merge them cleanly
            for (const [key, entry] of Object.entries(remote.entries)) {
              if (Array.isArray(entry.customPhrases) && entry.customPhrases.length > 0) {
                const existing = state.customPhrases[key] || [];
                state.customPhrases[key] = Array.from(new Set([...existing, ...entry.customPhrases]));
              }
            }
          }
        }
      } catch (_) {
        // Fallback to embedded dictionary cleanly
      }
    }

    if (screens.phrases.classList.contains('active')) {
      renderPhraseEditor();
    }
  }

  function getEntryForKey(key) {
    const base = (state.dictionary && state.dictionary.entries && state.dictionary.entries[key]) || {
      a: Number(key.split('x')[0]),
      b: Number(key.split('x')[1]),
      answer: Number(key.split('x')[0]) * Number(key.split('x')[1]),
      phrases: [],
      answerReadings: [],
      aliases: [],
    };
    const custom = state.customPhrases[key] || [];
    return {
      ...base,
      customPhrases: custom,
    };
  }

  function judgeKukuUtterance(a, b, rawTranscript) {
    const key = `${a}x${b}`;
    const entry = getEntryForKey(key);
    const norm = normalizeText(rawTranscript);

    if (!norm) {
      return { correct: false, reason: 'ことば が にゅうりょく されていません。' };
    }

    // 1. Custom phrases (highest priority: school / teacher / child variations)
    for (const p of entry.customPhrases) {
      if (normalizeText(p) === norm) {
        return {
          correct: true,
          matchType: 'custom',
          reason: `ついかフレーズ「${p}」に 一致（いっち）しました！`,
        };
      }
    }

    // 2. Standard preset phrases
    for (const p of entry.phrases || []) {
      if (normalizeText(p) === norm) {
        return {
          correct: true,
          matchType: 'phrase',
          reason: `標準フレーズ「${p}」に 一致（いっち）しました！`,
        };
      }
    }

    // 3. Whisper kanji/kana aliases
    for (const al of entry.aliases || []) {
      if (normalizeText(al) === norm) {
        return {
          correct: true,
          matchType: 'alias',
          reason: `ゆらぎ候補「${al}」に 一致（いっち）しました！`,
        };
      }
    }

    // 4. Standalone answer reading or numeric parser
    for (const ar of entry.answerReadings || []) {
      if (normalizeText(ar) === stripPoliteSuffix(norm)) {
        return {
          correct: true,
          matchType: 'answer',
          reason: `こたえ「${ar}」に 一致（いっち）しました！`,
        };
      }
    }

    const parsedNum = parseJapaneseNumber(norm);
    if (parsedNum === entry.answer) {
      return {
        correct: true,
        matchType: 'number',
        reason: `こたえの数字「${entry.answer}」として 正解です！`,
      };
    }

    // 5. Equation pattern e.g. "2x2=4" or "5x6は30"
    const eqMatch = norm.match(/^(\d+)x(\d+)[=は](.+)$/);
    if (eqMatch) {
      const lhsA = Number(eqMatch[1]);
      const lhsB = Number(eqMatch[2]);
      const rhsVal = parseJapaneseNumber(eqMatch[3]);
      if (lhsA === a && lhsB === b && rhsVal === entry.answer) {
        return {
          correct: true,
          matchType: 'equation',
          reason: `式と答え「${a}×${b}=${entry.answer}」に 一致しました！`,
        };
      }
    }

    // 6. Diagnostic feedback: did it match a DIFFERENT multiplication fact?
    if (state.dictionary && state.dictionary.entries) {
      for (const [otherKey, otherEntry] of Object.entries(state.dictionary.entries)) {
        if (otherKey === key) continue;
        const mergedOther = getEntryForKey(otherKey);
        const candidates = [
          ...(mergedOther.customPhrases || []),
          ...(mergedOther.phrases || []),
          ...(mergedOther.aliases || []),
        ];
        if (candidates.some((c) => normalizeText(c) === norm)) {
          return {
            correct: false,
            reason: `「${otherEntry.a} × ${otherEntry.b} ＝ ${otherEntry.answer}」の フレーズになっています（今は ${a} × ${b} ＝ ${entry.answer}）。`,
          };
        }
      }
    }

    if (parsedNum !== null) {
      return {
        correct: false,
        reason: `こたえが「${parsedNum}」になっています（正解は ${entry.answer}）。`,
      };
    }

    return {
      correct: false,
      reason: `登録フレーズ・正解「${entry.answer}」と 一致しませんでした（必要なら「＋ついか」で登録できます）。`,
    };
  }

  // Expose matching API for future Whisper self-study integration
  window.KukuVoiceMatcher = {
    normalizeText,
    parseJapaneseNumber,
    judgeKukuUtterance,
    getEntryForKey,
  };

  // ---- Phrase Editor Screen Rendering & Actions ----
  function getDanCustomCount(dan) {
    let count = 0;
    for (let b = 1; b <= 9; b++) {
      const list = state.customPhrases[`${dan}x${b}`];
      if (Array.isArray(list)) count += list.length;
    }
    return count;
  }

  function renderPhraseEditor() {
    if (!state.dictionary) return;

    // 1. Dan tabs
    phrasesDanTabs.innerHTML = '';
    for (let d = 1; d <= 9; d++) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'dan-tab-btn' + (state.editorDan === d ? ' active' : '');
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(state.editorDan === d));
      tab.textContent = `${d}の段`;

      const customCount = getDanCustomCount(d);
      if (customCount > 0) {
        const badge = document.createElement('span');
        badge.className = 'tab-custom-badge';
        badge.textContent = `+${customCount}`;
        tab.appendChild(badge);
      }

      tab.addEventListener('click', () => {
        state.editorDan = d;
        state.editorKey = `${d}x1`;
        testResultBox.classList.add('hidden');
        renderPhraseEditor();
        playPop();
      });
      phrasesDanTabs.appendChild(tab);
    }

    // 2. Left list of 9 equations for selected Dan
    phrasesFactList.innerHTML = '';
    for (let b = 1; b <= 9; b++) {
      const key = `${state.editorDan}x${b}`;
      const entry = getEntryForKey(key);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'fact-list-item' + (state.editorKey === key ? ' active' : '');

      const eqSpan = document.createElement('span');
      eqSpan.className = 'fact-list-eq';
      eqSpan.textContent = `${entry.a} × ${entry.b} ＝ ${entry.answer}`;

      const readSpan = document.createElement('span');
      readSpan.className = 'fact-list-reading';
      const primaryRead = (entry.customPhrases[0] || (entry.phrases && entry.phrases[0])) || '';
      readSpan.textContent = primaryRead;

      item.appendChild(eqSpan);
      item.appendChild(readSpan);

      if (entry.customPhrases.length > 0) {
        const cnt = document.createElement('span');
        cnt.className = 'fact-custom-count';
        cnt.textContent = `+${entry.customPhrases.length}`;
        item.appendChild(cnt);
      }

      item.addEventListener('click', () => {
        state.editorKey = key;
        testResultBox.classList.add('hidden');
        renderPhraseEditor();
        playPop();
      });

      phrasesFactList.appendChild(item);
    }

    // 3. Right detail pane
    const entry = getEntryForKey(state.editorKey);
    detailEqTitle.textContent = `${entry.a} × ${entry.b} ＝ ${entry.answer}`;

    // Custom chips
    detailCustomChips.innerHTML = '';
    if (entry.customPhrases.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'chip-empty';
      empty.textContent = 'まだ ついかされていません（下の入力らんから ついかできます）';
      detailCustomChips.appendChild(empty);
    } else {
      entry.customPhrases.forEach((phrase, idx) => {
        const chip = document.createElement('span');
        chip.className = 'phrase-chip custom-chip';
        chip.textContent = phrase;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'chip-delete-btn';
        delBtn.setAttribute('aria-label', `${phrase} を さくじょ`);
        delBtn.textContent = '×';
        delBtn.addEventListener('click', () => {
          const list = state.customPhrases[state.editorKey] || [];
          list.splice(idx, 1);
          if (list.length === 0) {
            delete state.customPhrases[state.editorKey];
          } else {
            state.customPhrases[state.editorKey] = list;
          }
          saveCustomPhrasesToStorage();
          renderPhraseEditor();
          playPop();
        });

        chip.appendChild(delBtn);
        detailCustomChips.appendChild(chip);
      });
    }

    // Preset phrases
    detailPhraseChips.innerHTML = '';
    (entry.phrases || []).forEach((p) => {
      const chip = document.createElement('span');
      chip.className = 'phrase-chip';
      chip.textContent = p;
      detailPhraseChips.appendChild(chip);
    });

    // Answer readings + aliases
    detailAliasChips.innerHTML = '';
    const mergedAliases = Array.from(
      new Set([...(entry.answerReadings || []), ...(entry.aliases || [])])
    );
    mergedAliases.forEach((al) => {
      const chip = document.createElement('span');
      chip.className = 'phrase-chip alias-chip';
      chip.textContent = al;
      detailAliasChips.appendChild(chip);
    });
  }

  function openPhraseEditor() {
    clearTimers();
    showScreen('phrases');
    renderPhraseEditor();
    playPop();
  }

  function exportDictionaryJson() {
    const entriesOut = {};
    for (let a = 1; a <= 9; a++) {
      for (let b = 1; b <= 9; b++) {
        const key = `${a}x${b}`;
        const merged = getEntryForKey(key);
        entriesOut[key] = {
          a: merged.a,
          b: merged.b,
          answer: merged.answer,
          phrases: merged.phrases || [],
          customPhrases: merged.customPhrases || [],
          answerReadings: merged.answerReadings || [],
          aliases: merged.aliases || [],
        };
      }
    }

    const payload = {
      version: (state.dictionary && state.dictionary.version) || '1.0.0',
      description: '九九 音声認識・正誤判定用 フレーズ辞書（カスタム追加反映版）',
      exportedAt: new Date().toISOString(),
      entries: entriesOut,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kuku-pronunciation.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    playChime();
  }

  function handleImportJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || !parsed.entries) {
          alert('九九フレーズ用の JSON ファイルではありません。');
          return;
        }
        state.dictionary = parsed;
        const importedCustom = {};
        for (const [key, entry] of Object.entries(parsed.entries)) {
          if (Array.isArray(entry.customPhrases) && entry.customPhrases.length > 0) {
            importedCustom[key] = Array.from(new Set(entry.customPhrases));
          }
        }
        state.customPhrases = importedCustom;
        saveCustomPhrasesToStorage();
        renderPhraseEditor();
        playChime();
      } catch (_) {
        alert('JSONファイルの 読み込みに しっぱいしました。');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // Phrase Editor Event Listeners
  btnOpenPhrases.addEventListener('click', openPhraseEditor);
  btnPhrasesBack.addEventListener('click', () => {
    goHome();
    playPop();
  });

  formAddPhrase.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = inputAddPhrase.value.trim();
    if (!val) return;
    const existing = state.customPhrases[state.editorKey] || [];
    const normNew = normalizeText(val);
    if (!existing.some((p) => normalizeText(p) === normNew)) {
      state.customPhrases[state.editorKey] = [...existing, val];
      saveCustomPhrasesToStorage();
    }
    inputAddPhrase.value = '';
    renderPhraseEditor();
    playChime();
  });

  formTestPhrase.addEventListener('submit', (e) => {
    e.preventDefault();
    const entry = getEntryForKey(state.editorKey);
    const result = judgeKukuUtterance(entry.a, entry.b, inputTestPhrase.value);
    testResultBox.classList.remove('hidden', 'is-correct', 'is-wrong');
    testResultBox.classList.add(result.correct ? 'is-correct' : 'is-wrong');
    testResultBox.textContent = `${result.correct ? '⭕ せいかい！' : '❌ まちがい'}（${result.reason}）`;
    if (result.correct) {
      playChime();
    } else {
      playPop();
    }
  });

  btnExportJson.addEventListener('click', exportDictionaryJson);
  btnImportJson.addEventListener('click', () => {
    inputImportJson.value = '';
    inputImportJson.click();
  });
  inputImportJson.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    handleImportJsonFile(file);
  });
  btnResetPhrases.addEventListener('click', () => {
    if (Object.keys(state.customPhrases).length === 0) return;
    if (confirm('ついかした フレーズを すべて リセットしますか？（標準の読み方は 残ります）')) {
      state.customPhrases = {};
      saveCustomPhrasesToStorage();
      testResultBox.classList.add('hidden');
      renderPhraseEditor();
      playPop();
    }
  });

  // ---- Init ----
  enforceNoCache();
  setupTabletLocks();
  syncOrientation();
  initDictionary();
  updateSoundUI();
  renderSetup();
})();
