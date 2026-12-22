(() => {
  'use strict';

  const APP_VERSION = '0.16.2';

  // ---- State ----
  const state = {
    selectedDans: [5],     // Array of selected 1..9 dans (1 item = full 9 Qs; 2+ items = 10 random Qs)
    order: 'asc',          // 'asc' | 'desc' | 'random'
    playMode: 'check',     // 'check' | 'handwriting'
    soundOn: true,

    questions: [],         // Array of { a, b }
    currentIndex: 0,
    stage: 'question',     // 'question' | 'tashikame' | 'tokkun'
    answerRevealed: false,

    tashikameStep: 0,      // 0: initial (A×(B-1)), 1: answer revealed, 2: +A attached
    tashikameRenderMeta: { a: 0, totalGroups: 0 },
    deferredInstallPrompt: null,
    tokkunK: 1,            // 1..9
    tokkunRevealed: false,
    tokkunContinuedPastTarget: false,

    // Handwriting Self-Study State
    padTens: null,
    padOnes: null,
    hwTransitioning: false,
    hwHadWrong: false,
    hwFirstTryCount: 0,

    countdownTimer: null,
    tokkunTimer: null,
    hwAdvanceTimer: null,
    hwStampTimer: null,
    audioCtx: null,
  };

  // ---- DOM References ----
  const screens = {
    setup: document.getElementById('screen-setup'),
    countdown: document.getElementById('screen-countdown'),
    quiz: document.getElementById('screen-quiz'),
    complete: document.getElementById('screen-complete'),
  };

  const topBar = document.getElementById('top-bar');
  const modeBadge = document.getElementById('mode-badge');
  const playmodeBadge = document.getElementById('playmode-badge');
  const progressPill = document.getElementById('progress-pill');
  const btnHome = document.getElementById('btn-home');
  const btnSound = document.getElementById('btn-sound');
  const soundIcon = document.getElementById('sound-icon');
  const soundLabel = document.getElementById('sound-label');
  const btnSoundHome = document.getElementById('btn-sound-home');
  const btnClearCache = document.getElementById('btn-clear-cache');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnInstallApp = document.getElementById('btn-install-app');
  const installGuideModal = document.getElementById('install-guide-modal');
  const installGuideBody = document.getElementById('install-guide-body');
  const btnInstallNative = document.getElementById('btn-install-native');
  const btnInstallClose = document.getElementById('btn-install-close');
  const btnLicenseInfo = document.getElementById('btn-license-info');
  const licenseModal = document.getElementById('license-modal');
  const btnLicenseClose = document.getElementById('btn-license-close');
  const btnQr = document.getElementById('btn-qr');
  const qrModal = document.getElementById('qr-modal');
  const qrCodeBox = document.getElementById('qr-code-box');
  const qrUrlText = document.getElementById('qr-url-text');
  const btnQrCopy = document.getElementById('btn-qr-copy');
  const btnQrClose = document.getElementById('btn-qr-close');

  const danButtons = Array.from(document.querySelectorAll('.dan-btn'));
  const mixButtons = Array.from(document.querySelectorAll('.mix-btn'));
  const orderButtons = Array.from(document.querySelectorAll('.order-btn'));
  const playmodeButtons = Array.from(document.querySelectorAll('.playmode-btn'));
  const orderNote = document.getElementById('order-note');
  const startSummary = document.getElementById('start-summary');
  const btnStart = document.getElementById('btn-start');

  const countdownLabel = document.getElementById('countdown-label');
  const countdownNumber = document.getElementById('countdown-number');

  const problemCard = document.getElementById('problem-card');
  const probAnswerHit = document.getElementById('prob-answer-hit');
  const probA = document.getElementById('prob-a');
  const probB = document.getElementById('prob-b');
  const probEq = document.getElementById('prob-eq');
  const probAns = document.getElementById('prob-ans');
  const cardNavPrev = document.getElementById('card-nav-prev');
  const cardNavNext = document.getElementById('card-nav-next');
  const cardFeedbackStamp = document.getElementById('card-feedback-stamp');
  const stampMark = document.getElementById('stamp-mark');
  const stampText = document.getElementById('stamp-text');

  // Handwriting Self-Study DOM
  const handwritingPanel = document.getElementById('handwriting-panel');
  const hwHelperBanner = document.getElementById('hw-helper-banner');
  const bubbleTens = document.getElementById('bubble-tens');
  const bubbleOnes = document.getElementById('bubble-ones');
  const canvasTens = document.getElementById('canvas-tens');
  const canvasOnes = document.getElementById('canvas-ones');
  const btnClearTens = document.getElementById('btn-clear-tens');
  const btnClearOnes = document.getElementById('btn-clear-ones');
  const btnHwClearAll = document.getElementById('btn-hw-clear-all');

  // Tashikame DOM
  const tashikamePanel = document.getElementById('tashikame-panel');
  const tashikameEqArea = document.getElementById('tashikame-equation-area');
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
  const btnRetry = document.getElementById('btn-retry');
  const btnBackHome = document.getElementById('btn-back-home');
  const completeTitle = document.getElementById('complete-title');
  const completeSub = document.getElementById('complete-sub');

  // ---- Audio Helper (Web Audio API UI Sound Effects) ----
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

  function playPingPong() {
    playTone(1046.5, 0.16, 'sine', 0.2, 0);
    playTone(1318.5, 0.32, 'sine', 0.22, 0.11);
    playTone(2093.0, 0.24, 'triangle', 0.06, 0.11);
  }

  function playWrong() {
    playTone(246.94, 0.13, 'triangle', 0.16, 0);
    playTone(196.0, 0.22, 'triangle', 0.16, 0.14);
  }

  function playErase() {
    playTone(520, 0.05, 'sine', 0.09, 0);
    playTone(380, 0.07, 'sine', 0.07, 0.04);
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
    if (state.hwAdvanceTimer) {
      clearTimeout(state.hwAdvanceTimer);
      state.hwAdvanceTimer = null;
    }
    if (state.hwStampTimer) {
      clearTimeout(state.hwStampTimer);
      state.hwStampTimer = null;
    }
    state.hwTransitioning = false;
    if (btnHint) btnHint.classList.remove('nudge-hint');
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

  const MIX_POOLS = {
    '2345': [2, 3, 4, 5],
    '6789': [6, 7, 8, 9],
    'all': [1, 2, 3, 4, 5, 6, 7, 8, 9],
  };

  function getActiveMixPreset() {
    for (const [key, pool] of Object.entries(MIX_POOLS)) {
      if (
        state.selectedDans.length === pool.length &&
        state.selectedDans.every((d, idx) => d === pool[idx])
      ) {
        return key;
      }
    }
    return null;
  }

  function getModeLabel() {
    if (state.selectedDans.length === 1) {
      const orderLabels = {
        asc: '最初から',
        desc: '後ろから',
        random: 'ランダム',
      };
      return `${state.selectedDans[0]}の段・${orderLabels[state.order]}`;
    }
    const preset = getActiveMixPreset();
    if (preset === '2345') return '2・3・4・5の段ランダム';
    if (preset === '6789') return '6・7・8・9の段ランダム';
    if (preset === 'all') return '全部ランダム';
    return `${state.selectedDans.join('・')}の段ランダム`;
  }

  function getPlayModeLabel() {
    return state.playMode === 'handwriting' ? '✏️ じしゅう' : 'チェック';
  }

  function getQuestionCountLabel() {
    return state.selectedDans.length === 1 ? '全9問' : '10問';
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
      btn.classList.toggle('selected', state.selectedDans.includes(d));
    });

    const activeMix = getActiveMixPreset();
    mixButtons.forEach((btn) => {
      btn.classList.toggle('selected', activeMix === btn.dataset.mix);
    });

    const isMulti = state.selectedDans.length > 1;
    if (isMulti) {
      state.order = 'random';
    }

    orderButtons.forEach((btn) => {
      const ord = btn.dataset.order;
      btn.disabled = isMulti && ord !== 'random';
      btn.classList.toggle('selected', state.order === ord);
    });

    playmodeButtons.forEach((btn) => {
      btn.classList.toggle('selected', state.playMode === btn.dataset.playmode);
    });

    const playmodePrefix =
      state.playMode === 'handwriting' ? 'じしゅう（てがき）' : 'チェック';
    orderNote.textContent = isMulti ? 'ランダム 10問' : '全9問';
    startSummary.textContent = `${playmodePrefix}｜${getModeLabel()}（${getQuestionCountLabel()}）`;
  }

  function generateQuestions() {
    if (state.selectedDans.length === 1) {
      const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9];
      const ordered =
        state.order === 'asc'
          ? nums
          : state.order === 'desc'
          ? nums.slice().reverse()
          : shuffle(nums);
      return ordered.map((b) => ({ a: state.selectedDans[0], b }));
    }

    const allPairs = [];
    for (const a of state.selectedDans) {
      for (let b = 1; b <= 9; b++) {
        allPairs.push({ a, b });
      }
    }
    return shuffle(allPairs).slice(0, 10);
  }

  // ---- Countdown & Quiz Start ----
  function startQuiz() {
    clearTimers();
    getAudioCtx();

    state.questions = generateQuestions();
    state.currentIndex = 0;
    state.stage = 'question';
    state.hwFirstTryCount = 0;
    state.hwHadWrong = false;

    const label = getModeLabel();
    modeBadge.textContent = label;
    if (playmodeBadge) {
      playmodeBadge.textContent = getPlayModeLabel();
    }
    progressPill.textContent = `1 / ${state.questions.length}`;
    countdownLabel.textContent = `${getPlayModeLabel()}｜${label}`;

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
    countdownNumber.style.animation = 'none';
    void countdownNumber.offsetWidth;
    countdownNumber.style.animation = '';

    playBeepCount();
    state.countdownTimer = setTimeout(() => {
      runCountdown(n - 1);
    }, 700);
  }

  // ---- Quiz Question Rendering (Check Mode) ----
  function currentProblem() {
    return state.questions[state.currentIndex];
  }

  function syncNextButtonState() {
    if (!btnNext || !btnNextLabel) return;
    const isLast = state.currentIndex === state.questions.length - 1;
    const badgeEl = btnNext.querySelector('.circle-badge');

    if (state.playMode === 'handwriting') {
      if (state.stage === 'question') {
        if (state.hwTransitioning) {
          btnNextLabel.textContent = isLast ? 'おわる' : 'つぎへ';
          if (badgeEl) badgeEl.textContent = '→';
        } else {
          btnNextLabel.textContent = 'こたえあわせ';
          if (badgeEl) badgeEl.textContent = '✓';
        }
      } else {
        btnNextLabel.textContent = 'こたえを かく';
        if (badgeEl) badgeEl.textContent = '✎';
      }
      return;
    }

    const isCheckAnswerStep = state.stage === 'question' && !state.answerRevealed;
    if (isCheckAnswerStep) {
      btnNextLabel.textContent = 'こたえ';
      if (badgeEl) badgeEl.textContent = '＝';
    } else {
      btnNextLabel.textContent = isLast ? 'おわる' : 'つぎへ';
      if (badgeEl) badgeEl.textContent = '→';
    }
  }

  function syncCardNavHints() {
    const showHints = state.stage === 'question' && state.playMode === 'check';
    if (cardNavPrev) {
      cardNavPrev.classList.toggle('hidden', !showHints || state.currentIndex === 0);
    }
    if (cardNavNext) {
      cardNavNext.classList.toggle('hidden', !showHints);
      cardNavNext.textContent =
        state.currentIndex === state.questions.length - 1 ? 'おわる ›' : 'つぎへ ›';
    }
  }

  // ---- Handwriting Self-Study Helpers ----
  function ensureDigitPads() {
    if (!window.DigitPad) return;
    if (!state.padTens && canvasTens) {
      state.padTens = new window.DigitPad({
        canvas: canvasTens,
        bubbleEl: bubbleTens,
        placeholderText: 'ここに かいてね',
        disallowZero: true,
      });
    }
    if (!state.padOnes && canvasOnes) {
      state.padOnes = new window.DigitPad({
        canvas: canvasOnes,
        bubbleEl: bubbleOnes,
        placeholderText: 'ここに かいてね',
        disallowZero: false,
      });
    }
  }

  function setHwHelperMessage(text, mode = 'normal') {
    if (!hwHelperBanner) return;
    hwHelperBanner.textContent = text;
    hwHelperBanner.classList.remove('is-warn', 'is-zero-warn', 'is-correct');
    if (mode === 'warn') {
      void hwHelperBanner.offsetWidth;
      hwHelperBanner.classList.add('is-warn');
    } else if (mode === 'zero') {
      void hwHelperBanner.offsetWidth;
      hwHelperBanner.classList.add('is-zero-warn');
    } else if (mode === 'correct') {
      hwHelperBanner.classList.add('is-correct');
    }
  }

  function hideCardStamp() {
    if (state.hwStampTimer) {
      clearTimeout(state.hwStampTimer);
      state.hwStampTimer = null;
    }
    if (cardFeedbackStamp) {
      cardFeedbackStamp.className = 'card-feedback-stamp hidden';
    }
  }

  function showCardStamp(kind, mark, text) {
    if (!cardFeedbackStamp) return;
    if (state.hwStampTimer) {
      clearTimeout(state.hwStampTimer);
      state.hwStampTimer = null;
    }
    if (stampMark) stampMark.textContent = mark;
    if (stampText) stampText.textContent = text;
    cardFeedbackStamp.className = `card-feedback-stamp ${kind === 'correct' ? 'is-correct' : 'is-wrong'}`;
  }

  function checkDigitTolerance(pred, expectedDigit) {
    if (!pred) return false;
    if (pred.digit === expectedDigit) return true;
    if (pred.confidence < 0.60 && pred.probs && pred.probs[expectedDigit] >= 0.26) {
      return true;
    }
    return false;
  }

  function triggerWrongFeedback(stampMsg, helperMsg, helperMode = 'warn') {
    state.hwHadWrong = true;
    playWrong();
    showCardStamp('wrong', '×', stampMsg);
    setHwHelperMessage(helperMsg, helperMode);

    if (btnHint) {
      btnHint.classList.remove('nudge-hint');
      void btnHint.offsetWidth;
      btnHint.classList.add('nudge-hint');
    }

    state.hwStampTimer = setTimeout(() => {
      hideCardStamp();
    }, 950);
  }

  function handleHandwritingCheck() {
    if (state.hwTransitioning) {
      handleNextAction();
      return;
    }
    ensureDigitPads();
    if (!state.padTens || !state.padOnes) return;

    const tensPred = state.padTens.recognizeNow();
    const onesPred = state.padOnes.recognizeNow();
    const { a, b } = currentProblem();
    const ans = a * b;

    if (!tensPred && !onesPred) {
      playPop();
      setHwHelperMessage('✏️ わくの なかに こたえの すうじを かいてね！', 'warn');
      return;
    }
    if (tensPred && !onesPred) {
      playPop();
      setHwHelperMessage('👉 いちの くらい も かいてね！（ひとけたは みぎの わくだよ）', 'warn');
      return;
    }
    if (tensPred && tensPred.digit === 0) {
      triggerWrongFeedback(
        '0は いらないよ！',
        '🚫 じゅうの くらいの「0」は いらないよ！ けして もういちど かいてね',
        'zero'
      );
      return;
    }

    const tensVal = tensPred ? tensPred.digit : 0;
    const onesVal = onesPred.digit;
    const rawUserAnswer = tensPred ? tensVal * 10 + onesVal : onesVal;

    const expTens = Math.floor(ans / 10);
    const expOnes = ans % 10;
    const tensOk = expTens === 0 ? !tensPred : Boolean(tensPred) && checkDigitTolerance(tensPred, expTens);
    const onesOk = checkDigitTolerance(onesPred, expOnes);
    const isCorrect = rawUserAnswer === ans || (tensOk && onesOk);

    if (!isCorrect) {
      triggerWrongFeedback(
        'もういちど！',
        '🤔 ん？ もういちど かんがえてみよう！（？ たしかめ も つかえるよ）',
        'warn'
      );
      return;
    }

    // Correct!
    if (!state.hwHadWrong) {
      state.hwFirstTryCount += 1;
    }
    state.hwTransitioning = true;
    playPingPong();
    setAnswerVisible(true);
    showCardStamp('correct', '◯', 'せいかい！');
    setHwHelperMessage(
      state.hwHadWrong ? '✨ せいかい！ よく がんばったね！' : '🌟 すごい！ いっぱつ せいかい！',
      'correct'
    );
    syncNextButtonState();

    state.hwAdvanceTimer = setTimeout(() => {
      handleNextAction();
    }, 1050);
  }

  function setAnswerVisible(visible) {
    state.answerRevealed = visible;
    const { a, b } = currentProblem();
    probAns.textContent = String(a * b);
    if (probAnswerHit) {
      probAnswerHit.classList.toggle('hidden', !visible);
    }
    probEq.classList.toggle('hidden', !visible);
    probAns.classList.toggle('hidden', !visible);
    problemCard.classList.toggle('has-answer', visible);
    syncNextButtonState();
  }

  function renderQuestion({ preservePads = false } = {}) {
    clearTimers();
    hideCardStamp();
    const { a, b } = currentProblem();
    state.stage = 'question';
    state.answerRevealed = false;

    progressPill.textContent = `${state.currentIndex + 1} / ${state.questions.length}`;
    probA.textContent = String(a);
    probB.textContent = String(b);
    setAnswerVisible(false);

    tashikamePanel.classList.add('hidden');
    tokkunPanel.classList.add('hidden');

    if (state.playMode === 'handwriting') {
      problemCard.classList.remove('hidden', 'compact', 'hero-card', 'tappable');
      problemCard.classList.add('selfstudy-top');
      if (handwritingPanel) handwritingPanel.classList.remove('hidden');
      ensureDigitPads();
      if (!preservePads) {
        state.hwHadWrong = false;
        if (state.padTens) state.padTens.clear();
        if (state.padOnes) state.padOnes.clear();
        setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
      } else {
        setHwHelperMessage('✏️ こたえを かいて「こたえあわせ」を おしてね！', 'normal');
      }
    } else {
      if (handwritingPanel) handwritingPanel.classList.add('hidden');
      problemCard.classList.remove('hidden', 'compact', 'selfstudy-top');
      problemCard.classList.add('hero-card', 'tappable');
    }

    // Re-trigger card pop animation
    const expr = problemCard.querySelector('.problem-expression');
    expr.style.animation = 'none';
    void expr.offsetWidth;
    expr.style.animation = '';

    btnHint.disabled = false;
    btnHint.classList.remove('tokkun-active');
    btnHintLabel.textContent = 'たしかめ';
    syncNextButtonState();
    syncCardNavHints();
  }

  // ---- Tashikame (Vertical Array Verification) Mode ----
  function createVisualTray(count, isAdded = false) {
    const tray = document.createElement('div');
    tray.className = 'visual-tray' + (isAdded ? ' added-tray' : '');

    if (isAdded) {
      const tag = document.createElement('span');
      tag.className = 'tray-tag';
      tag.textContent = `＋${count}`;
      tray.appendChild(tag);
    }

    const grid = document.createElement('div');
    grid.className = 'visual-dots-grid';
    grid.style.setProperty('--tray-rows', String(Math.min(count, 5)));

    for (let i = 1; i <= count; i++) {
      const dot = document.createElement('span');
      dot.className = 'visual-dot';
      grid.appendChild(dot);
    }
    tray.appendChild(grid);
    return tray;
  }

  function applyTashikameDotSize(a, totalGroups) {
    if (!visualGroups || !a || !totalGroups) return;
    visualGroups.classList.toggle('two-cols', a >= 6);
    visualGroups.classList.toggle('many-groups', totalGroups >= 7);

    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 640;
    const isPortrait = document.body.classList.contains('is-portrait');
    const isPhonePortrait = document.body.classList.contains('is-phone-portrait');
    const isPhoneLandscape = document.body.classList.contains('is-phone-landscape');
    const isCompact = isPhoneLandscape || isPhonePortrait;
    const visualBox = visualGroups.parentElement;

    const rowsPerTray = Math.min(a, 5);
    const colsPerTray = a >= 6 ? 2 : 1;
    const dotGap = isCompact ? 3 : (isPortrait ? 4 : 5);
    const trayPadX = isCompact ? 5 : (isPortrait ? 6 : 9);
    const trayPadY = isCompact ? 4 : (isPortrait ? 5 : 8);
    const trayGapX = isCompact ? 6 : (totalGroups >= 7 ? 7 : 10);
    const trayGapY = isPhonePortrait ? 12 : 16;
    const captionH =
      (visualCaptionText && visualCaptionText.parentElement && visualCaptionText.parentElement.offsetHeight) ||
      (isCompact ? 22 : 28);
    const addedTagH = isCompact ? 24 : 30;
    const trayBorderAndGap = isCompact ? 8 : 11;

    const measuredW =
      visualBox && visualBox.clientWidth > 120
        ? visualBox.clientWidth - (isCompact ? 16 : 28)
        : Math.min(vw - 32, 1060);
    const measuredH =
      visualBox && visualBox.clientHeight > 80
        ? visualBox.clientHeight - captionH - (isCompact ? 20 : 28)
        : Math.max(100, vh - (isCompact ? 190 : 280));

    const cap = isPhoneLandscape ? 36 : (isPhonePortrait ? 34 : 46);

    function calcDotSizeForRowCount(numRows) {
      const traysPerRow = Math.ceil(totalGroups / numRows);
      const perTrayW = (measuredW - trayGapX * (traysPerRow - 1)) / traysPerRow - (trayPadX * 2 + 4);
      const availH = measuredH - trayGapY * (numRows - 1) - addedTagH;
      const perRowH = availH / numRows;
      const maxByWidth = Math.floor((perTrayW - (colsPerTray - 1) * dotGap) / colsPerTray);
      const maxByHeight = Math.floor((perRowH - trayPadY * 2 - trayBorderAndGap - (rowsPerTray - 1) * dotGap) / rowsPerTray);
      return Math.min(cap, maxByWidth, maxByHeight);
    }

    let bestRows = 1;
    let bestSize = calcDotSizeForRowCount(1);

    if (isPortrait && totalGroups >= 4) {
      const candidates = totalGroups >= 7 && isPhonePortrait ? [2, 3] : [2];
      for (const r of candidates) {
        const size = calcDotSizeForRowCount(r);
        if (size > bestSize) {
          bestSize = size;
          bestRows = r;
        }
      }
    }

    if (bestRows >= 2) {
      const trayCols = Math.ceil(totalGroups / bestRows);
      visualGroups.classList.add('grid-mode');
      visualGroups.style.setProperty('--tray-cols', String(trayCols));
    } else {
      visualGroups.classList.remove('grid-mode');
      visualGroups.style.removeProperty('--tray-cols');
    }

    const dotSize = Math.max(10, bestSize);
    visualGroups.style.setProperty('--dot-size', `${dotSize}px`);
  }

  function syncVisualGroupsScale(a, totalGroups) {
    state.tashikameRenderMeta = { a, totalGroups };
    applyTashikameDotSize(a, totalGroups);
    requestAnimationFrame(() => {
      if (state.stage === 'tashikame') {
        applyTashikameDotSize(state.tashikameRenderMeta.a, state.tashikameRenderMeta.totalGroups);
      }
    });
  }

  function renderVisualGroups(a, groupCount, added = false) {
    visualGroups.innerHTML = '';
    const totalGroups = groupCount + (added ? 1 : 0);
    syncVisualGroupsScale(a, totalGroups);
    for (let g = 0; g < groupCount; g++) {
      visualGroups.appendChild(createVisualTray(a, false));
    }
    if (added) {
      visualGroups.appendChild(createVisualTray(a, true));
    }
  }

  function enterTashikame() {
    clearTimers();
    hideCardStamp();
    const { a, b } = currentProblem();
    state.stage = 'tashikame';
    state.tashikameStep = 0;
    setAnswerVisible(false);

    problemCard.classList.remove('hidden', 'hero-card', 'selfstudy-top');
    problemCard.classList.add('compact', 'tappable');
    if (handwritingPanel) handwritingPanel.classList.add('hidden');
    tashikamePanel.classList.remove('hidden');
    tokkunPanel.classList.add('hidden');

    btnHint.disabled = false;
    btnHint.classList.add('tokkun-active');
    btnHintLabel.textContent = 'とっくん';
    syncNextButtonState();
    syncCardNavHints();

    if (b === 1) {
      // Pedagogical handling: 2nd graders don't use ×0; show 1 group of A
      tashikameEqArea.classList.add('hidden');
      visualCaptionText.textContent = `${a} が 1こぶん だよ！！`;
      renderVisualGroups(a, 1, false);
    } else {
      tashikameEqArea.classList.remove('hidden');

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

      visualCaptionText.textContent = `${a} が ${prevB}こぶん だよ！！`;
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

    plusChunk.classList.remove('hidden');
    syncVisualGroupsScale(a, b);
    visualGroups.appendChild(createVisualTray(a, true));
    visualCaptionText.textContent = `${a} が ${b - 1}こぶん に ${a} を たしたよ！！`;

    playChime();
  }

  // ---- Tokkun (Drill from ×1) Mode ----
  function enterTokkun() {
    clearTimers();
    hideCardStamp();
    const { a, b } = currentProblem();
    state.stage = 'tokkun';
    state.tokkunK = 1;
    state.tokkunRevealed = false;
    state.tokkunContinuedPastTarget = false;

    problemCard.classList.add('hidden');
    problemCard.classList.remove('hero-card', 'selfstudy-top');
    if (handwritingPanel) handwritingPanel.classList.add('hidden');
    tashikamePanel.classList.add('hidden');
    tokkunPanel.classList.remove('hidden');

    tokkunDanLabel.textContent = String(a);
    tokkunTargetText.textContent = `${a} × ${b}`;

    btnHint.disabled = true;
    btnHint.classList.add('tokkun-active');
    btnHintLabel.textContent = 'とっくん中';
    syncNextButtonState();
    syncCardNavHints();

    renderTokkunStep();
    playPop();
  }

  function renderTokkunStepsBar() {
    const { b } = currentProblem();
    tokkunSteps.innerHTML = '';
    const maxStep = state.tokkunContinuedPastTarget ? 9 : Math.max(b, state.tokkunK);

    for (let k = 1; k <= 9; k++) {
      const pill = document.createElement('span');
      pill.className = 'tokkun-step-pill';
      pill.textContent = `×${k}`;

      if (k < state.tokkunK) {
        pill.classList.add('done');
      } else if (k === state.tokkunK) {
        pill.classList.add('current');
      } else if (k === b) {
        pill.classList.add('target');
      } else if (k > maxStep) {
        pill.style.opacity = '0.45';
      }

      tokkunSteps.appendChild(pill);
    }
  }

  function renderTokkunStep() {
    const { a, b } = currentProblem();
    const k = state.tokkunK;
    state.tokkunRevealed = false;

    tokkunA.textContent = String(a);
    tokkunK.textContent = String(k);
    tokkunEqSign.classList.add('hidden');
    tokkunAns.textContent = String(a * k);
    tokkunAns.classList.add('hidden');
    tokkunAfterActions.classList.add('hidden');

    if (k === b && !state.tokkunContinuedPastTarget) {
      tokkunTapHint.textContent = `ねらいの ${a} × ${b} だよ！ しき を タップしてね`;
    } else {
      tokkunTapHint.textContent = 'しき を タップすると こたえ が でるよ';
    }

    renderTokkunStepsBar();
  }

  function handleTokkunEqTap() {
    if (state.stage !== 'tokkun') return;
    const { a, b } = currentProblem();
    const k = state.tokkunK;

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
      playSuccess();
      tokkunTapHint.textContent = `できた！ 「つぎへ (→)」か「もんだい に もどる」をおしてね`;
      btnTokkunContinue.textContent = `つづき（${a} × ${b + 1}〜）も やる`;
      btnTokkunContinue.classList.remove('hidden');
      tokkunAfterActions.classList.remove('hidden');
      renderTokkunStepsBar();
    } else {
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

  function handlePrevAction() {
    if (state.currentIndex <= 0) {
      playPop();
      return;
    }
    clearTimers();
    state.currentIndex -= 1;
    renderQuestion();
    playPop();
  }

  function handleNextAction() {
    clearTimers();
    if (state.currentIndex < state.questions.length - 1) {
      state.currentIndex += 1;
      renderQuestion();
      playPop();
    } else {
      if (state.playMode === 'handwriting') {
        if (completeTitle) completeTitle.textContent = 'じしゅう おわったよ！';
        if (completeSub) {
          completeSub.textContent = `いっぱつ せいかい：${state.hwFirstTryCount} / ${state.questions.length} もん`;
          completeSub.classList.remove('hidden');
        }
      } else {
        if (completeTitle) completeTitle.textContent = 'スラスラ言えたかな？';
        if (completeSub) completeSub.classList.add('hidden');
      }
      showScreen('complete');
      playSuccess();
    }
  }

  function handleNextOrRevealAction() {
    if (state.playMode === 'handwriting') {
      if (state.stage === 'question') {
        handleHandwritingCheck();
      } else {
        renderQuestion({ preservePads: true });
        playPop();
      }
      return;
    }
    if (state.stage === 'question' && !state.answerRevealed) {
      setAnswerVisible(true);
      playChime();
      return;
    }
    handleNextAction();
  }

  function goHome() {
    clearTimers();
    showScreen('setup');
    renderSetup();
  }

  // ---- Event Listeners ----
  danButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = Number(btn.dataset.dan);
      if (state.selectedDans.includes(d)) {
        if (state.selectedDans.length > 1) {
          state.selectedDans = state.selectedDans.filter((x) => x !== d);
        }
      } else {
        state.selectedDans = [...state.selectedDans, d].sort((x, y) => x - y);
      }
      renderSetup();
      playPop();
    });
  });

  mixButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const pool = MIX_POOLS[btn.dataset.mix];
      if (pool) {
        state.selectedDans = pool.slice();
      }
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

  playmodeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.playMode = btn.dataset.playmode === 'handwriting' ? 'handwriting' : 'check';
      renderSetup();
      playPop();
    });
  });

  if (btnClearTens) {
    btnClearTens.addEventListener('click', () => {
      ensureDigitPads();
      if (state.padTens) state.padTens.clear();
      setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
      playErase();
    });
  }

  if (btnClearOnes) {
    btnClearOnes.addEventListener('click', () => {
      ensureDigitPads();
      if (state.padOnes) state.padOnes.clear();
      setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
      playErase();
    });
  }

  if (btnHwClearAll) {
    btnHwClearAll.addEventListener('click', () => {
      ensureDigitPads();
      if (state.padTens) state.padTens.clear();
      if (state.padOnes) state.padOnes.clear();
      setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
      playErase();
    });
  }

  problemCard.addEventListener('click', (e) => {
    if (state.stage === 'tashikame') {
      setAnswerVisible(!state.answerRevealed);
      if (state.answerRevealed) {
        playChime();
      } else {
        playPop();
      }
      return;
    }
    if (state.stage !== 'question') return;
    if (e.detail !== 0 && typeof e.clientX === 'number') {
      const rect = problemCard.getBoundingClientRect();
      if (e.clientX < rect.left + rect.width * 0.5) {
        handlePrevAction();
        return;
      }
    }
    handleNextAction();
  });

  btnStart.addEventListener('click', startQuiz);
  btnRetry.addEventListener('click', startQuiz);
  btnHome.addEventListener('click', goHome);
  btnBackHome.addEventListener('click', goHome);

  btnSound.addEventListener('click', toggleSound);
  btnSoundHome.addEventListener('click', toggleSound);

  btnHint.addEventListener('click', handleHintAction);
  btnNext.addEventListener('click', handleNextOrRevealAction);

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
    renderQuestion({ preservePads: state.playMode === 'handwriting' });
    playPop();
  });

  // Keyboard shortcuts for classroom presenter / PC convenience
  document.addEventListener('keydown', (e) => {
    if (!screens.quiz.classList.contains('active')) return;
    if (e.key === 'Enter' && state.playMode === 'handwriting') {
      e.preventDefault();
      handleNextOrRevealAction();
    } else if (e.key === 'ArrowRight' && state.playMode === 'check') {
      e.preventDefault();
      handleNextOrRevealAction();
    } else if (e.key === 'ArrowLeft' && state.playMode === 'check') {
      e.preventDefault();
      handlePrevAction();
    } else if (e.key === '?' || e.key === '／') {
      e.preventDefault();
      handleHintAction();
    }
  });

  // ---- Strict Cache Invalidation & Version Check ----
  async function forceFullCachePurgeAndReload() {
    if (btnClearCache) {
      btnClearCache.disabled = true;
      btnClearCache.textContent = '🧹 削除中…';
    }
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (_) {}

    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (_) {}

    try {
      localStorage.removeItem('flashkuku_installed_version');
      sessionStorage.removeItem('flashkuku_reloaded_for');
    } catch (_) {}

    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      const assets = [
        './index.html',
        './style.css',
        './qrcode.js',
        './mnist-weights.js',
        './mnist.js',
        './handwriting.js',
        './app.js',
        './version.json',
      ];
      await Promise.all(
        assets.map((u) => fetch(`${u}?_ts=${Date.now()}`, { cache: 'reload' }).catch(() => {}))
      );
      const url = new URL(window.location.href);
      url.searchParams.set('_ts', String(Date.now()));
      window.location.replace(url.toString());
    } else {
      window.location.reload();
    }
  }

  if (btnClearCache) {
    btnClearCache.addEventListener('click', () => {
      playPop();
      forceFullCachePurgeAndReload();
    });
  }

  async function enforceNoCache() {
    const currentShell = `flashkuku-shell-v${APP_VERSION}`;
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => {
          const swObj = r.active || r.waiting || r.installing;
          const swUrl = (swObj && swObj.scriptURL) || '';
          if (swUrl.includes('sw.js')) return Promise.resolve();
          return r.unregister();
        }));
      }
    } catch (_) {}

    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        const oldKeys = keys.filter((k) => k !== currentShell);
        await Promise.all(oldKeys.map((k) => caches.delete(k)));
      }
    } catch (_) {}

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
            }
          }
        }
      } catch (_) {}
    }
  }

  // Reload if Safari restores from Back-Forward Cache (bfcache)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      window.location.reload();
    }
  });

  // ---- Tablet Gesture & Scroll Lock (iPadOS / Mobile Safari) ----
  function setupTabletLocks() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evtName) => {
      document.addEventListener(evtName, (e) => e.preventDefault(), { passive: false });
    });

    document.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length > 1) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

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

    document.addEventListener(
      'dblclick',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
  }

  // ---- Auto-Resolution & Orientation Adaptive Layout (Portrait + Landscape) ----
  function syncOrientation() {
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 640;
    const isPortrait = vh > vw;
    const isPhonePortrait = isPortrait && vw <= 600;
    const isTabletPortrait = isPortrait && vw > 600;
    const isPhoneLandscape = !isPortrait && (vh <= 500 || (vw <= 960 && vh <= 520));

    document.body.classList.toggle('is-portrait', isPortrait);
    document.body.classList.toggle('is-phone-portrait', isPhonePortrait);
    document.body.classList.toggle('is-tablet-portrait', isTabletPortrait);
    document.body.classList.toggle('is-phone-landscape', isPhoneLandscape);

    if (state.stage === 'tashikame' && state.tashikameRenderMeta.a > 0) {
      requestAnimationFrame(() => {
        applyTashikameDotSize(state.tashikameRenderMeta.a, state.tashikameRenderMeta.totalGroups);
      });
    }
  }

  window.addEventListener('resize', syncOrientation);
  window.addEventListener('orientationchange', () => {
    syncOrientation();
    setTimeout(syncOrientation, 120);
    setTimeout(syncOrientation, 320);
  });

  // ---- PWA Install & Fullscreen Control (iPhone Safari + Android Chrome) ----
  function registerPwaServiceWorker() {
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    }
  }

  function updateFullscreenButtonUI() {
    if (!btnFullscreen) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    const isStandalone =
      Boolean(window.navigator.standalone) ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (fsEl) {
      btnFullscreen.textContent = '✕ 全画面おわり';
    } else if (isStandalone) {
      btnFullscreen.textContent = '📱 アプリ実行中';
    } else {
      btnFullscreen.textContent = '⛶ 全画面';
    }
  }

  function openInstallGuideModal() {
    if (!installGuideModal) return;
    const isStandalone =
      Boolean(window.navigator.standalone) ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (installGuideBody && isStandalone) {
      installGuideBody.innerHTML =
        '<p>すでにホーム画面の <strong>アプリモード（全画面）</strong> で起動しています！</p>';
    }
    if (btnInstallNative) {
      btnInstallNative.classList.toggle('hidden', !state.deferredInstallPrompt);
    }
    installGuideModal.classList.remove('hidden');
    playPop();
  }

  async function triggerNativeInstall() {
    if (!state.deferredInstallPrompt) {
      openInstallGuideModal();
      return;
    }
    const promptEvt = state.deferredInstallPrompt;
    state.deferredInstallPrompt = null;
    try {
      await promptEvt.prompt();
      await promptEvt.userChoice;
    } catch (_) {}
    if (btnInstallApp) btnInstallApp.classList.add('hidden');
    if (btnInstallNative) btnInstallNative.classList.add('hidden');
    if (installGuideModal) installGuideModal.classList.add('hidden');
  }

  function initPwaAndFullscreen() {
    registerPwaServiceWorker();
    updateFullscreenButtonUI();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      if (btnInstallApp) btnInstallApp.classList.remove('hidden');
      if (btnInstallNative) btnInstallNative.classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      if (btnInstallApp) btnInstallApp.classList.add('hidden');
      updateFullscreenButtonUI();
    });

    ['fullscreenchange', 'webkitfullscreenchange'].forEach((evt) => {
      document.addEventListener(evt, () => {
        updateFullscreenButtonUI();
        syncOrientation();
      });
    });

    if (btnFullscreen) {
      btnFullscreen.addEventListener('click', async () => {
        playPop();
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) {
          try {
            if (document.exitFullscreen) await document.exitFullscreen();
            else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
          } catch (_) {}
          return;
        }
        const docEl = document.documentElement;
        const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
        if (typeof req === 'function') {
          try {
            await req.call(docEl);
            return;
          } catch (_) {}
        }
        openInstallGuideModal();
      });
    }

    if (btnInstallApp) {
      btnInstallApp.addEventListener('click', triggerNativeInstall);
    }
    if (btnInstallNative) {
      btnInstallNative.addEventListener('click', triggerNativeInstall);
    }
    if (btnInstallClose && installGuideModal) {
      btnInstallClose.addEventListener('click', () => {
        installGuideModal.classList.add('hidden');
        playPop();
      });
    }

    // ---- License & Credits Modal ----
    function closeLicenseModal() {
      if (licenseModal) {
        licenseModal.classList.add('hidden');
      }
    }

    if (btnLicenseInfo && licenseModal) {
      btnLicenseInfo.addEventListener('click', () => {
        licenseModal.classList.remove('hidden');
        playPop();
      });
    }
    if (btnLicenseClose && licenseModal) {
      btnLicenseClose.addEventListener('click', () => {
        closeLicenseModal();
        playPop();
      });
    }
    if (licenseModal) {
      licenseModal.addEventListener('click', (e) => {
        if (e.target === licenseModal) {
          closeLicenseModal();
          playPop();
        }
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (licenseModal && !licenseModal.classList.contains('hidden')) {
          closeLicenseModal();
        }
        if (qrModal && !qrModal.classList.contains('hidden')) {
          closeQrModal();
        }
      }
    });

    // ---- QR Code Share Modal (100% Offline Pure-JS) ----
    let qrCopyTimer = null;

    function getShareUrl() {
      if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.search = '';
        cleanUrl.hash = '';
        return cleanUrl.toString();
      }
      return 'https://matsuoka-tsuyoshi-edu.github.io/webapp/flashkuku/';
    }

    function openQrModal() {
      if (!qrModal || !qrCodeBox) return;
      const shareUrl = getShareUrl();
      if (window.MiniQR && typeof window.MiniQR.toSvg === 'function') {
        try {
          qrCodeBox.innerHTML = window.MiniQR.toSvg(shareUrl, 4);
        } catch (_) {
          qrCodeBox.textContent = 'QRコードを作れませんでした';
        }
      }
      if (qrUrlText) {
        qrUrlText.textContent = shareUrl;
      }
      if (btnQrCopy) {
        btnQrCopy.textContent = '📋 URLをコピー';
      }
      qrModal.classList.remove('hidden');
      playPop();
    }

    function closeQrModal() {
      if (qrCopyTimer) {
        clearTimeout(qrCopyTimer);
        qrCopyTimer = null;
      }
      if (qrModal) {
        qrModal.classList.add('hidden');
      }
    }

    async function copyShareUrl() {
      const shareUrl = getShareUrl();
      let copied = false;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(shareUrl);
          copied = true;
        } catch (_) {}
      }
      if (!copied) {
        try {
          const ta = document.createElement('textarea');
          ta.value = shareUrl;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          copied = document.execCommand('copy');
          document.body.removeChild(ta);
        } catch (_) {}
      }
      if (btnQrCopy) {
        if (qrCopyTimer) clearTimeout(qrCopyTimer);
        btnQrCopy.textContent = copied ? '✅ コピーしたよ！' : 'URLをえらんでコピーしてね';
        qrCopyTimer = setTimeout(() => {
          btnQrCopy.textContent = '📋 URLをコピー';
          qrCopyTimer = null;
        }, 1800);
      }
      playPop();
    }

    if (btnQr) {
      btnQr.addEventListener('click', openQrModal);
    }
    if (btnQrClose) {
      btnQrClose.addEventListener('click', () => {
        closeQrModal();
        playPop();
      });
    }
    if (btnQrCopy) {
      btnQrCopy.addEventListener('click', copyShareUrl);
    }
    if (qrModal) {
      qrModal.addEventListener('click', (e) => {
        if (e.target === qrModal) {
          closeQrModal();
          playPop();
        }
      });
    }
  }

  // ---- Init ----
  enforceNoCache();
  initPwaAndFullscreen();
  setupTabletLocks();
  syncOrientation();
  updateSoundUI();
  renderSetup();
})();
