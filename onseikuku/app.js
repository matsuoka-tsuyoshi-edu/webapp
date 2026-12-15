(() => {
  'use strict';

  const APP_VERSION = '0.18.0';
  const CUSTOM_PHRASES_STORAGE_KEY = 'onseikuku_custom_phrases_v1';
  const LEGACY_CUSTOM_PHRASES_STORAGE_KEY = 'flashkuku_custom_phrases_v1';
  const AI_TEACHER_LOG_STORAGE_KEY = 'onseikuku_ai_teacher_log_v1';
  const LEGACY_AI_TEACHER_LOG_STORAGE_KEY = 'flashkuku_ai_teacher_log_v1';
  const WHISPER_PROMPT_SETTINGS_KEY = 'onseikuku_whisper_prompt_v1';
  const VOICE_SENSITIVITY_STORAGE_KEY = 'onseikuku_mic_threshold_v1';
  const VOICE_CAPTURE_MODE_STORAGE_KEY = 'onseikuku_capture_mode_v1';
  const DEFAULT_WHISPER_PROMPT_PREFIX = 'これは、かけざんくくの、れんしゅうです。こたえはひらがなでいいます。';
  const MIC_HIGHPASS_HZ = 135;               // High-pass cutoff (120-150Hz) to cut AC/desk/footstep rumble
  const DEFAULT_VAD_SILENCE_THRESHOLD = 0.015; // Configurable RMS floor to skip silent/ambient Whisper calls
  const MIN_SPEECH_PEAK_MULTIPLIER = 2.2;      // Peak amplitude multiplier alongside RMS check
  const PTT_MAX_DURATION_MS = 4000;            // Safety auto-cutoff timer for Push-to-Talk (4 seconds)
  const TEACHER_PASSWORD = 'school';

  // ---- State ----
  const state = {
    selectedDans: [5],     // Array of selected 1..9 dans (1 item = full 9 Qs; 2+ items = 10 random Qs)
    order: 'asc',          // 'asc' | 'desc' | 'random'
    playMode: 'voice',     // 'voice' (default) | 'handwriting' | 'check' | 'read'
    voiceEngine: 'whisper', // 'whisper' (default) | 'webspeech' | 'handwriting'
    voiceCaptureMode: 'auto', // 'auto' (CBT-style auto "はいどうぞ！") | 'tap' (1-tap manual) | 'ptt' (Push-to-Talk)
    lastVoiceEngine: 'whisper',
    soundOn: true,
    whisperPromptEnabled: true,
    whisperPromptPrefix: DEFAULT_WHISPER_PROMPT_PREFIX,
    vadRmsThreshold: DEFAULT_VAD_SILENCE_THRESHOLD,

    questions: [],         // Array of { a, b }
    currentIndex: 0,
    stage: 'question',     // 'question' | 'tashikame' | 'tokkun'
    answerRevealed: false,
    readPaused: false,
    hwTransitioning: false,
    hadWrongThisQ: false,
    firstTryCount: 0,
    voiceAutoRetryCount: 0,
    voiceFailCountThisQ: 0,
    noisyEnvironmentDetected: false,
    voiceNoiseDismissed: false,

    tashikameStep: 0,      // 0: initial (A×(B-1)), 1: answer revealed, 2: +A attached
    tashikameRenderMeta: { a: 0, totalGroups: 0 },
    deferredInstallPrompt: null,
    tokkunK: 1,            // 1..9
    tokkunRevealed: false,
    tokkunContinuedPastTarget: false,

    countdownTimer: null,
    tokkunTimer: null,
    modeTimer: null,
    autoListenTimer: null,
    hwAdvanceTimer: null,
    hwStampTimer: null,
    readColorTimer: null,
    speechFallbackTimer: null,
    audioCtx: null,

    // Voice recognition runtime (kept alive across questions for iPad Safari)
    speechRec: null,
    micStream: null,
    micInitPromise: null,
    vadAudioCtx: null,
    vadSource: null,
    vadFilter: null,
    vadAnalyser: null,
    vadProcessor: null,
    vadRafId: null,
    vadPreRoll: [],
    vadOnFrame: null,
    vadForceFinish: null,
    isListening: false,
    pttActive: false,
    pttPointerId: null,
    pttChunks: [],
    pttStartTime: 0,
    pttMaxTimer: null,
    aiMicMonitoring: false,
    aiMicMonitorRafId: null,
    pttStartTime: 0,
    whisperPipeline: null,
    whisperLoading: false,
    questionRunId: 0,
    prepareRunId: 0,

    // Phrase Editor / AI Teacher Mode State
    teacherUnlocked: true, // All student modes (voice/check/read) are open by default in OnseiKuku; teacher menu stays password-protected
    dictionary: null,
    learnedPhrases: {},    // { "2x2": ["..."] } synced from data/learned-phrases.json
    customPhrases: {},     // { "2x2": ["..."] }
    aiTeacherLog: [],      // [{ key, a, b, answer, heard, createdAt }]
    teacherTab: 'list',    // 'list' | 'ai'
    aiLastHeard: '',
    aiListenRunId: 0,
    aiContinuousActive: false,
    aiContinuousCount: 0,
    aiContinuousAddedCount: 0,
    aiContinuousTimer: null,
    aiContinuousRunId: 0,
    editorDan: 2,          // 1..9
    editorKey: '2x2',      // "axb"
  };

  // ---- DOM References ----
  const screens = {
    setup: document.getElementById('screen-setup'),
    preparing: document.getElementById('screen-preparing'),
    countdown: document.getElementById('screen-countdown'),
    quiz: document.getElementById('screen-quiz'),
    complete: document.getElementById('screen-complete'),
    phrases: document.getElementById('screen-phrases'),
  };

  const orientationOverlay = document.getElementById('orientation-overlay');
  const teacherAuthModal = document.getElementById('teacher-auth-modal');
  const formTeacherAuth = document.getElementById('form-teacher-auth');
  const inputTeacherPw = document.getElementById('input-teacher-pw');
  const teacherAuthError = document.getElementById('teacher-auth-error');
  const btnTeacherCancel = document.getElementById('btn-teacher-cancel');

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

  const danButtons = Array.from(document.querySelectorAll('.dan-btn'));
  const mixButtons = Array.from(document.querySelectorAll('.mix-btn'));
  const orderButtons = Array.from(document.querySelectorAll('.order-btn'));
  const playmodeGrid = document.getElementById('playmode-grid');
  const playmodeButtons = Array.from(document.querySelectorAll('.playmode-btn'));
  const btnTeacherLock = document.getElementById('btn-teacher-lock');
  const orderNote = document.getElementById('order-note');
  const startSummary = document.getElementById('start-summary');
  const btnStart = document.getElementById('btn-start');

  const countdownLabel = document.getElementById('countdown-label');
  const countdownNumber = document.getElementById('countdown-number');

  // Preparing Screen DOM
  const preparingProgressFill = document.getElementById('preparing-progress-fill');
  const preparingProgressPct = document.getElementById('preparing-progress-pct');
  const preparingError = document.getElementById('preparing-error');
  const btnPrepRetry = document.getElementById('btn-prep-retry');
  const btnPrepHandwriting = document.getElementById('btn-prep-handwriting');
  const btnPrepCancel = document.getElementById('btn-prep-cancel');

  const problemCard = document.getElementById('problem-card');
  const probQuestionHit = document.getElementById('prob-question-hit');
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

  // Read-Aloud & Voice Mode DOM
  const readModePanel = document.getElementById('read-mode-panel');
  const readWaitStatus = document.getElementById('read-wait-status');
  const readPhraseDisplay = document.getElementById('read-phrase-display');
  const readPartPrefix = document.getElementById('read-part-prefix');
  const readPartAnswer = document.getElementById('read-part-answer');
  const btnReadReplay = document.getElementById('btn-read-replay');
  const btnReadPause = document.getElementById('btn-read-pause');

  const voiceModePanel = document.getElementById('voice-mode-panel');
  const selfstudyModeBadge = document.getElementById('selfstudy-mode-badge');
  const voiceLiveArea = document.getElementById('voice-live-area');
  const handwritingArea = document.getElementById('handwriting-area');
  const engineChips = Array.from(document.querySelectorAll('.engine-chip'));
  const whisperProgressWrap = document.getElementById('whisper-progress-wrap');
  const whisperProgressText = document.getElementById('whisper-progress-text');
  const whisperProgressFill = document.getElementById('whisper-progress-fill');
  const btnVoiceListen = document.getElementById('btn-voice-listen');
  const voiceStatusText = document.getElementById('voice-status-text');
  const btnToggleCapture = document.getElementById('btn-toggle-capture');
  const btnVoiceReplayQ = document.getElementById('btn-voice-replay-q');
  const btnSwitchHandwriting = document.getElementById('btn-switch-handwriting');
  const voiceNoiseWarning = document.getElementById('voice-noise-warning');
  const voiceNoiseWarningText = document.getElementById('voice-noise-warning-text');
  const btnNoiseToPtt = document.getElementById('btn-noise-to-ptt');
  const btnNoiseToHandwriting = document.getElementById('btn-noise-to-handwriting');
  const btnNoiseDismiss = document.getElementById('btn-noise-dismiss');
  const voiceMeterFill = document.getElementById('voice-meter-fill');
  const voiceHeardText = document.getElementById('voice-heard-text');
  const voiceJudgeBadge = document.getElementById('voice-judge-badge');
  const formVoiceFallback = document.getElementById('form-voice-fallback');
  const inputVoiceFallback = document.getElementById('input-voice-fallback');

  // Handwriting DOM (MNIST from ktatsujin / flashkuku v0.15.0)
  const hwHelperBanner = document.getElementById('hw-helper-banner');
  const canvasTens = document.getElementById('canvas-tens');
  const canvasOnes = document.getElementById('canvas-ones');
  const bubbleTens = document.getElementById('bubble-tens');
  const bubbleOnes = document.getElementById('bubble-ones');
  const btnClearTens = document.getElementById('btn-clear-tens');
  const btnClearOnes = document.getElementById('btn-clear-ones');
  const btnHwSubmit = document.getElementById('btn-hw-submit');
  const btnHwClearAll = document.getElementById('btn-hw-clear-all');
  const btnSwitchVoice = document.getElementById('btn-switch-voice');
  const hwJudgeBadge = document.getElementById('hw-judge-badge');
  let padTens = null;
  let padOnes = null;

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
  const completeTitle = document.getElementById('complete-title');
  const completeSub = document.getElementById('complete-sub');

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

  // AI Teacher Mode DOM
  const teacherTabButtons = Array.from(document.querySelectorAll('.teacher-tab-btn'));
  const phrasesListWorkspace = document.getElementById('phrases-list-workspace');
  const aiTeacherWorkspace = document.getElementById('ai-teacher-workspace');
  const aiFactList = document.getElementById('ai-fact-list');
  const aiEqTitle = document.getElementById('ai-eq-title');
  const btnAiPrev = document.getElementById('btn-ai-prev');
  const btnAiNext = document.getElementById('btn-ai-next');
  const btnAiListen = document.getElementById('btn-ai-listen');
  const aiListenStatus = document.getElementById('ai-listen-status');
  const btnAiContinuous = document.getElementById('btn-ai-continuous');
  const aiContinuousStatus = document.getElementById('ai-continuous-status');
  const formAiManual = document.getElementById('form-ai-manual');
  const inputAiManual = document.getElementById('input-ai-manual');
  const aiMeterFill = document.getElementById('ai-meter-fill');
  const aiHeardText = document.getElementById('ai-heard-text');
  const aiJudgeBadge = document.getElementById('ai-judge-badge');
  const btnAiAddHeard = document.getElementById('btn-ai-add-heard');
  const aiAddFeedback = document.getElementById('ai-add-feedback');
  const aiLogCount = document.getElementById('ai-log-count');
  const aiLogList = document.getElementById('ai-log-list');
  const btnAiCopyReport = document.getElementById('btn-ai-copy-report');
  const btnAiDownloadJson = document.getElementById('btn-ai-download-json');
  const btnAiClearLog = document.getElementById('btn-ai-clear-log');
  const aiCopyStatus = document.getElementById('ai-copy-status');
  const chkAiUsePrompt = document.getElementById('chk-ai-use-prompt');
  const inputAiPromptPrefix = document.getElementById('input-ai-prompt-prefix');
  const btnAiResetPrompt = document.getElementById('btn-ai-reset-prompt');
  const aiPromptPreviewText = document.getElementById('ai-prompt-preview-text');
  const btnAiMicMonitor = document.getElementById('btn-ai-mic-monitor');
  const btnResetThreshold = document.getElementById('btn-reset-threshold');
  const aiLiveMeterFill = document.getElementById('ai-live-meter-fill');
  const aiThresholdMarker = document.getElementById('ai-threshold-marker');
  const aiLiveRmsVal = document.getElementById('ai-live-rms-val');
  const inputVadThreshold = document.getElementById('input-vad-threshold');
  const aiThresholdVal = document.getElementById('ai-threshold-val');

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
  function stopVoiceListening() {
    state.isListening = false;
    state.pttActive = false;
    state.pttPointerId = null;
    state.pttChunks = [];
    if (state.pttMaxTimer) {
      clearTimeout(state.pttMaxTimer);
      state.pttMaxTimer = null;
    }
    state.vadOnFrame = null;
    state.vadForceFinish = null;
    if (btnVoiceListen) {
      btnVoiceListen.classList.remove('listening', 'ready-go');
    }
    if (btnAiListen) {
      btnAiListen.classList.remove('listening', 'ready-go');
    }
    if (btnAiContinuous) {
      btnAiContinuous.classList.remove('listening', 'ready-go');
    }
    if (voiceMeterFill) {
      voiceMeterFill.style.width = '0%';
    }
    if (aiMeterFill) {
      aiMeterFill.style.width = '0%';
    }
    if (state.speechRec) {
      try {
        state.speechRec.onresult = null;
        state.speechRec.onerror = null;
        state.speechRec.onend = null;
        state.speechRec.abort();
      } catch (_) {}
      state.speechRec = null;
    }
    if (state.vadRafId) {
      cancelAnimationFrame(state.vadRafId);
      state.vadRafId = null;
    }
  }

  function cancelAiSingleListen() {
    state.aiListenRunId += 1;
    if (aiListenStatus) aiListenStatus.textContent = '1回テスト';
  }

  function stopAiMicMonitor() {
    state.aiMicMonitoring = false;
    if (state.aiMicMonitorRafId) {
      cancelAnimationFrame(state.aiMicMonitorRafId);
      state.aiMicMonitorRafId = null;
    }
    if (btnAiMicMonitor) {
      btnAiMicMonitor.textContent = '🎙️ 音量チェック';
      btnAiMicMonitor.classList.remove('pill-btn-primary');
    }
    if (aiLiveMeterFill) aiLiveMeterFill.style.width = '0%';
    if (aiLiveRmsVal) aiLiveRmsVal.textContent = '0.000';
  }

  function releasePersistentMic() {
    cancelAiSingleListen();
    stopAiContinuousMode();
    stopAiMicMonitor();
    stopVoiceListening();
    state.micInitPromise = null;
    state.vadPreRoll = [];
    if (state.vadProcessor) {
      try {
        state.vadProcessor.onaudioprocess = null;
        state.vadProcessor.disconnect();
      } catch (_) {}
      state.vadProcessor = null;
    }
    if (state.vadAnalyser) {
      try {
        state.vadAnalyser.disconnect();
      } catch (_) {}
      state.vadAnalyser = null;
    }
    if (state.vadFilter) {
      try {
        state.vadFilter.disconnect();
      } catch (_) {}
      state.vadFilter = null;
    }
    if (state.vadSource) {
      try {
        state.vadSource.disconnect();
      } catch (_) {}
      state.vadSource = null;
    }
    if (state.micStream) {
      state.micStream.getTracks().forEach((t) => t.stop());
      state.micStream = null;
    }
    if (state.vadAudioCtx) {
      state.vadAudioCtx.close().catch(() => {});
      state.vadAudioCtx = null;
    }
  }

  function stopSpeechSynthesis() {
    if (state.speechFallbackTimer) {
      clearTimeout(state.speechFallbackTimer);
      state.speechFallbackTimer = null;
    }
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
  }

  function clearTimers() {
    state.questionRunId += 1;
    state.prepareRunId += 1;
    if (state.countdownTimer) {
      clearTimeout(state.countdownTimer);
      state.countdownTimer = null;
    }
    if (state.tokkunTimer) {
      clearTimeout(state.tokkunTimer);
      state.tokkunTimer = null;
    }
    if (state.modeTimer) {
      clearTimeout(state.modeTimer);
      state.modeTimer = null;
    }
    if (state.autoListenTimer) {
      clearTimeout(state.autoListenTimer);
      state.autoListenTimer = null;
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
    if (state.readColorTimer) {
      clearTimeout(state.readColorTimer);
      state.readColorTimer = null;
    }
    stopSpeechSynthesis();
    stopVoiceListening();
  }

  function unlockSpeechSynthesis() {
    try {
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance('');
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch (_) {}
  }

  function speakJapanese(text, { rate = 0.95, fallbackMs = 2200, onDone = null } = {}) {
    stopSpeechSynthesis();
    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      if (state.speechFallbackTimer) {
        clearTimeout(state.speechFallbackTimer);
        state.speechFallbackTimer = null;
      }
      if (typeof onDone === 'function') {
        onDone();
      }
    };

    state.speechFallbackTimer = setTimeout(finishOnce, fallbackMs);

    if (!('speechSynthesis' in window)) {
      return;
    }

    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ja-JP';
      utter.rate = rate;
      utter.pitch = 1.05;
      utter.volume = state.soundOn ? 1 : 0;

      const voices = window.speechSynthesis.getVoices();
      const jaVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
      if (jaVoice) {
        utter.voice = jaVoice;
      }

      utter.onend = finishOnce;
      utter.onerror = finishOnce;
      window.speechSynthesis.speak(utter);
    } catch (_) {
      // Fallback timer will handle completion
    }
  }

  function buildQuestionSpeech(a, b) {
    const words = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
    return `${words[a] || a} かける ${words[b] || b} は？`;
  }

  function getPrimaryReading(a, b) {
    const entry = getEntryForKey(`${a}x${b}`);
    return (entry.customPhrases && entry.customPhrases[0]) || (entry.phrases && entry.phrases[0]) || `${a} かける ${b} は ${a * b}`;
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
    topBar.classList.toggle('hidden', name === 'setup' || name === 'phrases' || name === 'preparing');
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

    if (playmodeGrid) {
      playmodeGrid.classList.remove('single-mode');
    }
    if (btnTeacherLock) {
      btnTeacherLock.classList.add('hidden');
    }
    playmodeButtons.forEach((btn) => {
      const pm = btn.dataset.playmode;
      btn.classList.remove('hidden');
      btn.classList.toggle('selected', state.playMode === pm);
    });

    orderNote.textContent = isMulti ? 'ランダム 10問' : '全9問';
    const playLabels = {
      voice: 'こえでれんしゅう',
      handwriting: 'てがきれんしゅう',
      check: 'チェック',
      read: 'よみあげ',
    };
    startSummary.textContent = `${getModeLabel()}・${playLabels[state.playMode] || 'こえでれんしゅう'}（${getQuestionCountLabel()}）`;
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
  function initPersistentMicrophoneSync() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.resolve(false);
    }
    if (state.micStream && state.micStream.active && state.vadAudioCtx) {
      if (state.vadAudioCtx.state === 'suspended') {
        state.vadAudioCtx.resume().catch(() => {});
      }
      return Promise.resolve(true);
    }
    if (state.micInitPromise) {
      return state.micInitPromise;
    }

    // Create AudioContext synchronously inside user click gesture for iPadOS Safari
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!state.vadAudioCtx && AudioCtx) {
      state.vadAudioCtx = new AudioCtx();
    }
    if (state.vadAudioCtx && state.vadAudioCtx.state === 'suspended') {
      state.vadAudioCtx.resume().catch(() => {});
    }

    // Call getUserMedia synchronously inside user click gesture (AGC OFF to avoid boosting classroom noise)
    state.micInitPromise = navigator.mediaDevices
      .getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      })
      .then((stream) => {
        state.micStream = stream;
        if (!state.vadAudioCtx) return true;
        if (state.vadAudioCtx.state === 'suspended') {
          state.vadAudioCtx.resume().catch(() => {});
        }
        const source = state.vadAudioCtx.createMediaStreamSource(stream);
        const analyser = state.vadAudioCtx.createAnalyser();
        analyser.fftSize = 1024;
        const processor = state.vadAudioCtx.createScriptProcessor(2048, 1, 1);
        const silentGain = state.vadAudioCtx.createGain();
        silentGain.gain.value = 0;

        processor.onaudioprocess = (e) => {
          const input = new Float32Array(e.inputBuffer.getChannelData(0));
          // Maintain ~350ms pre-roll ring buffer so initial consonants like "ご" are never clipped
          state.vadPreRoll.push(input);
          if (state.vadPreRoll.length > 8) {
            state.vadPreRoll.shift();
          }
          if (state.isListening && typeof state.vadOnFrame === 'function') {
            state.vadOnFrame(input);
          }
        };

        // High-pass filter (135Hz) cuts AC / desk vibration / footstep low-frequency rumble
        let chainTail = source;
        if (typeof state.vadAudioCtx.createBiquadFilter === 'function') {
          const hpFilter = state.vadAudioCtx.createBiquadFilter();
          hpFilter.type = 'highpass';
          hpFilter.frequency.value = MIC_HIGHPASS_HZ;
          hpFilter.Q.value = 0.707;
          source.connect(hpFilter);
          chainTail = hpFilter;
          state.vadFilter = hpFilter;
        }
        chainTail.connect(analyser);
        analyser.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(state.vadAudioCtx.destination);

        state.vadSource = source;
        state.vadAnalyser = analyser;
        state.vadProcessor = processor;
        return true;
      })
      .catch(() => {
        state.micInitPromise = null;
        return false;
      });

    return state.micInitPromise;
  }

  async function runVoicePreparationThenStart() {
    const prepId = ++state.prepareRunId;
    showScreen('preparing');
    preparingError.classList.add('hidden');
    btnPrepRetry.classList.add('hidden');
    preparingProgressFill.style.width = '10%';
    preparingProgressPct.textContent = 'マイクと AIを じゅんびしています…';

    const [, transcriber] = await Promise.all([
      initPersistentMicrophoneSync(),
      ensureWhisperPipeline(),
    ]);

    if (state.prepareRunId !== prepId || !screens.preparing.classList.contains('active')) {
      return;
    }

    if (!transcriber) {
      preparingProgressPct.textContent = 'じゅんび できませんでした';
      preparingError.textContent =
        '音声認識AIの 読み込みに失敗しました。ネットワークを確認するか、「✏️ てがき入力で はじめる」をつかってね。';
      preparingError.classList.remove('hidden');
      btnPrepRetry.classList.remove('hidden');
      playTone(260, 0.18, 'triangle', 0.14);
      return;
    }

    preparingProgressFill.style.width = '100%';
    preparingProgressPct.textContent = '100% じゅんび できたよ！';
    playChime();

    state.countdownTimer = setTimeout(() => {
      if (state.prepareRunId !== prepId || !screens.preparing.classList.contains('active')) {
        return;
      }
      showScreen('countdown');
      runCountdown(3);
    }, 300);
  }

  function startQuiz() {
    clearTimers();
    unlockSpeechSynthesis();
    getAudioCtx();

    state.questions = generateQuestions();
    state.currentIndex = 0;
    state.stage = 'question';
    state.readPaused = false;
    state.firstTryCount = 0;
    state.hadWrongThisQ = false;

    const label = getModeLabel();
    const playLabels = {
      check: '👩‍🏫 チェック',
      read: '🎧 よみあげ',
      voice: '🎤 こえでれんしゅう',
      handwriting: '✏️ てがきれんしゅう',
    };
    modeBadge.textContent = label;
    playmodeBadge.textContent = playLabels[state.playMode] || '🎤 こえでれんしゅう';
    progressPill.textContent = `1 / ${state.questions.length}`;
    countdownLabel.textContent = `${label}（${playLabels[state.playMode] || '🎤 こえでれんしゅう'}）`;

    if (state.playMode === 'handwriting') {
      state.voiceEngine = 'handwriting';
      releasePersistentMic();
    } else if (state.playMode === 'voice') {
      if (state.voiceEngine === 'handwriting') {
        state.voiceEngine = state.lastVoiceEngine || 'whisper';
      }
      if (state.voiceEngine === 'whisper') {
        initPersistentMicrophoneSync();
        if (!state.whisperPipeline) {
          runVoicePreparationThenStart();
          return;
        }
      }
    } else {
      releasePersistentMic();
    }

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

  function syncNextButtonState() {
    if (!btnNext || !btnNextLabel) return;
    const isLast = state.currentIndex === state.questions.length - 1;
    const badgeEl = btnNext.querySelector('.circle-badge');
    const isHwActive =
      (state.playMode === 'handwriting' || state.playMode === 'voice') &&
      state.voiceEngine === 'handwriting';
    if (isHwActive) {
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
    const isCheckAnswerStep =
      state.playMode === 'check' && state.stage === 'question' && !state.answerRevealed;
    if (isCheckAnswerStep) {
      btnNextLabel.textContent = 'こたえ';
      if (badgeEl) badgeEl.textContent = '＝';
    } else {
      btnNextLabel.textContent = isLast ? 'おわる' : 'つぎへ';
      if (badgeEl) badgeEl.textContent = '→';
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

  function nudgeHintButton() {
    if (!btnHint) return;
    btnHint.classList.remove('nudge-hint');
    void btnHint.offsetWidth;
    btnHint.classList.add('nudge-hint');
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
    const runId = state.questionRunId;
    const { a, b } = currentProblem();
    state.stage = 'question';
    state.answerRevealed = false;
    if (!preservePads) {
      state.hadWrongThisQ = false;
    }

    progressPill.textContent = `${state.currentIndex + 1} / ${state.questions.length}`;
    probA.textContent = String(a);
    probB.textContent = String(b);
    setAnswerVisible(false);

    const isSelfStudy = state.playMode === 'voice' || state.playMode === 'handwriting';
    const hasAssist = state.playMode === 'read' || isSelfStudy;
    problemCard.classList.remove('hidden', 'compact');
    problemCard.classList.toggle('hero-card', !hasAssist);
    problemCard.classList.toggle('assist-top', hasAssist);
    problemCard.classList.toggle('tappable', state.playMode === 'check');

    // Re-trigger card pop animation
    const expr = problemCard.querySelector('.problem-expression');
    expr.style.animation = 'none';
    void expr.offsetWidth;
    expr.style.animation = '';

    tashikamePanel.classList.add('hidden');
    tokkunPanel.classList.add('hidden');
    readModePanel.classList.toggle('hidden', state.playMode !== 'read');
    voiceModePanel.classList.toggle('hidden', !isSelfStudy);

    btnHint.disabled = false;
    btnHint.classList.remove('tokkun-active');
    btnHintLabel.textContent = 'たしかめ';
    syncNextButtonState();
    syncCardNavHints();

    if (state.playMode === 'read') {
      startReadAloudSequence(runId);
    } else if (isSelfStudy) {
      startVoiceQuestionSequence(runId, { preservePads });
    }
  }

  // ---- Mode 2: Read-Aloud (Wait 1s -> Color Highlight + Speak -> Wait for Next) ----
  function splitReadingParts(a, b, reading) {
    const entry = getEntryForKey(`${a}x${b}`);
    const kanaAnswers = (entry.answerReadings || [])
      .filter((r) => /^[ぁ-んー]+$/.test(r))
      .sort((x, y) => y.length - x.length);
    for (const ansWord of kanaAnswers) {
      if (reading.endsWith(ansWord) && reading.length > ansWord.length) {
        return {
          prefix: reading.slice(0, reading.length - ansWord.length),
          answerPart: ansWord,
        };
      }
    }
    return { prefix: reading, answerPart: '' };
  }

  function startReadAloudSequence(runId) {
    const { a, b } = currentProblem();
    const reading = getPrimaryReading(a, b);
    const { prefix, answerPart } = splitReadingParts(a, b, reading);

    readPartPrefix.textContent = prefix;
    readPartAnswer.textContent = answerPart;
    readPhraseDisplay.classList.remove('speaking-active');
    readPartPrefix.classList.remove('speaking');
    readPartAnswer.classList.remove('speaking');
    setAnswerVisible(false);

    btnReadPause.textContent = state.readPaused ? '▶ 1びょう後にさいせい' : '⏸ ていし';
    if (state.readPaused) {
      readWaitStatus.textContent = 'ていしちゅう（おすと 1びょう後に よむよ）';
      return;
    }

    readWaitStatus.textContent = '1びょう まってるよ…';
    state.modeTimer = setTimeout(() => {
      if (state.questionRunId !== runId || state.stage !== 'question' || state.playMode !== 'read' || state.readPaused) {
        return;
      }

      readWaitStatus.textContent = '🔊 よみあげちゅう！';
      readPhraseDisplay.classList.add('speaking-active');
      readPartPrefix.classList.add('speaking');

      state.readColorTimer = setTimeout(() => {
        if (state.questionRunId !== runId || state.stage !== 'question' || state.playMode !== 'read') return;
        readPartAnswer.classList.add('speaking');
        setAnswerVisible(true);
      }, 480);

      speakJapanese(reading, {
        rate: 0.9,
        fallbackMs: 1800,
        onDone: () => {
          if (state.questionRunId !== runId || state.stage !== 'question' || state.playMode !== 'read') return;
          readPartAnswer.classList.add('speaking');
          setAnswerVisible(true);
          readWaitStatus.textContent = '「つぎへ →」で すすもう！';
          playChime();
        },
      });
    }, 1000);
  }

  // ---- Mode 3: Voice & Handwriting Self-Study ----
  function ensureHandwritingPads() {
    if (padTens && padOnes) return;
    if (typeof window.DigitPad !== 'function') return;
    padTens = new window.DigitPad({
      canvas: canvasTens,
      bubbleEl: bubbleTens,
      placeholderText: 'ここに かいてね',
      disallowZero: true,
    });
    padOnes = new window.DigitPad({
      canvas: canvasOnes,
      bubbleEl: bubbleOnes,
      placeholderText: 'ここに かいてね',
    });
  }

  function clearHandwritingPads() {
    if (padTens) padTens.clear();
    if (padOnes) padOnes.clear();
    if (hwJudgeBadge) hwJudgeBadge.classList.add('hidden');
  }

  function checkDigitTolerance(pred, expectedDigit) {
    if (!pred) return false;
    if (pred.digit === expectedDigit) return true;
    if (pred.confidence < 0.60 && pred.probs && pred.probs[expectedDigit] >= 0.26) {
      return true;
    }
    return false;
  }

  function showVoiceNoiseWarning(msg) {
    if (!voiceNoiseWarning || state.voiceNoiseDismissed) return;
    if (voiceNoiseWarningText && msg) {
      voiceNoiseWarningText.textContent = msg;
    }
    voiceNoiseWarning.classList.remove('hidden');
  }

  function hideVoiceNoiseWarning() {
    if (voiceNoiseWarning) {
      voiceNoiseWarning.classList.add('hidden');
    }
  }

  function updateVoiceEngineChips() {
    engineChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.engine === state.voiceEngine);
    });
    const isHw = state.voiceEngine === 'handwriting';
    voiceLiveArea.classList.toggle('hidden', isHw);
    handwritingArea.classList.toggle('hidden', !isHw);
    if (btnToggleCapture) {
      btnToggleCapture.classList.toggle('hidden', state.voiceEngine !== 'whisper');
      const captureLabels = {
        auto: '🤖 じどう中',
        tap: '👆 1かいおし',
        ptt: '🎙️ おしながら',
      };
      btnToggleCapture.textContent = captureLabels[state.voiceCaptureMode] || '🤖 じどう中';
    }
    if (selfstudyModeBadge) {
      selfstudyModeBadge.textContent = isHw
        ? '✏️ かいて こたえる（オフライン）'
        : '🎤 こえで れんしゅう（こたえを いってね）';
    }
  }

  function getIdleVoicePrompt() {
    if (state.voiceEngine === 'whisper' && state.voiceCaptureMode === 'ptt') {
      return 'おしたまま こたえてね！';
    }
    if (state.voiceEngine === 'whisper' && state.voiceCaptureMode === 'auto') {
      return 'おして もういちど（じどう中）';
    }
    return 'おして こたえる';
  }

  function scheduleAutoVoiceCapture(runId, delayMs = 380) {
    if (state.autoListenTimer) {
      clearTimeout(state.autoListenTimer);
      state.autoListenTimer = null;
    }
    state.autoListenTimer = setTimeout(() => {
      state.autoListenTimer = null;
      if (
        state.questionRunId !== runId ||
        state.stage !== 'question' ||
        state.playMode !== 'voice' ||
        state.voiceEngine !== 'whisper' ||
        state.voiceCaptureMode !== 'auto' ||
        state.isListening
      ) {
        return;
      }
      beginWhisperVadListening(runId);
    }, delayMs);
  }

  function startVoiceQuestionSequence(runId, { preservePads = false } = {}) {
    stopVoiceListening();
    setAnswerVisible(false);
    state.voiceAutoRetryCount = 0;
    state.voiceFailCountThisQ = 0;
    state.noisyEnvironmentDetected = false;
    state.voiceNoiseDismissed = false;
    hideVoiceNoiseWarning();
    voiceHeardText.textContent = '（ここに きこえた こえ が でるよ）';
    voiceJudgeBadge.classList.add('hidden');
    inputVoiceFallback.value = '';
    ensureHandwritingPads();
    if (!preservePads) {
      clearHandwritingPads();
      setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
    } else {
      if (hwJudgeBadge) hwJudgeBadge.classList.add('hidden');
      setHwHelperMessage('✏️ こたえを かいて「こたえあわせ」を おしてね！', 'normal');
    }
    updateVoiceEngineChips();
    syncNextButtonState();

    if (state.voiceEngine === 'handwriting') {
      return;
    }
    if (state.voiceEngine === 'whisper') {
      // Pre-warm mic & model; in 'auto' mode start "はいどうぞ！" automatically after countdown beep clears
      initPersistentMicrophoneSync();
      ensureWhisperPipeline();
      if (state.voiceCaptureMode === 'auto') {
        voiceStatusText.textContent = 'もんだい を みてね…';
        scheduleAutoVoiceCapture(runId, 380);
      } else {
        voiceStatusText.textContent = getIdleVoicePrompt();
      }
      return;
    }
    // WebSpeech mode
    beginVoiceListening(runId);
  }

  function switchSelfStudyEngine(nextEngine) {
    if (nextEngine !== 'handwriting') {
      state.lastVoiceEngine = nextEngine;
      if (state.playMode === 'handwriting') {
        state.playMode = 'voice';
        if (playmodeBadge) playmodeBadge.textContent = '🎤 こえでれんしゅう';
      }
    }
    state.voiceEngine = nextEngine;
    stopVoiceListening();
    if (state.autoListenTimer) {
      clearTimeout(state.autoListenTimer);
      state.autoListenTimer = null;
    }
    updateVoiceEngineChips();
    syncNextButtonState();

    if (nextEngine === 'handwriting') {
      hideVoiceNoiseWarning();
      ensureHandwritingPads();
      clearHandwritingPads();
      setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
    } else {
      if (nextEngine === 'webspeech') {
        releasePersistentMic();
      } else {
        initPersistentMicrophoneSync();
        ensureWhisperPipeline();
      }
      if (state.playMode === 'voice' && state.stage === 'question') {
        if (nextEngine === 'whisper') {
          if (state.voiceCaptureMode === 'auto') {
            voiceStatusText.textContent = 'もんだい を みてね…';
            scheduleAutoVoiceCapture(state.questionRunId, 240);
          } else {
            voiceStatusText.textContent = getIdleVoicePrompt();
          }
        } else {
          beginVoiceListening(state.questionRunId);
        }
      }
    }
  }

  function handleHandwritingSubmit() {
    if ((state.playMode !== 'voice' && state.playMode !== 'handwriting') || state.stage !== 'question') return;
    if (state.hwTransitioning) {
      handleNextAction();
      return;
    }
    ensureHandwritingPads();
    if (!padTens || !padOnes) return;

    const runId = state.questionRunId;
    const tensPred = padTens.recognizeNow();
    const onesPred = padOnes.recognizeNow();
    const { a, b } = currentProblem();
    const expected = a * b;

    const showHwFeedback = (correct, msg) => {
      hwJudgeBadge.classList.remove('hidden', 'is-correct', 'is-wrong');
      hwJudgeBadge.classList.add(correct ? 'is-correct' : 'is-wrong');
      hwJudgeBadge.textContent = msg;
    };

    const triggerHwWrong = (stampMsg, helperMsg, badgeMsg, helperMode = 'warn') => {
      state.hadWrongThisQ = true;
      playWrong();
      showCardStamp('wrong', '×', stampMsg);
      setHwHelperMessage(helperMsg, helperMode);
      showHwFeedback(false, badgeMsg);
      nudgeHintButton();
      state.hwStampTimer = setTimeout(() => {
        hideCardStamp();
      }, 950);
    };

    if (!tensPred && !onesPred) {
      playPop();
      setHwHelperMessage('✏️ わくの なかに こたえの すうじを かいてね！', 'warn');
      showHwFeedback(false, '✏️ わくの なかに すうじを かいてね！');
      return;
    }

    if (tensPred && !onesPred) {
      playPop();
      const msg = expected < 10
        ? '👉 ひとけたの こたえは みぎの「いちの くらい」に かいてね！'
        : '👉 みぎの「いちの くらい」も かいてね！';
      setHwHelperMessage(msg, 'warn');
      showHwFeedback(false, msg);
      return;
    }

    if (tensPred && tensPred.digit === 0) {
      triggerHwWrong(
        '0は いらないよ！',
        '🚫 じゅうの くらいの「0」は いらないよ！ けして もういちど かいてね',
        '🚫 じゅうの くらいの「0」は いらないよ！',
        'zero'
      );
      return;
    }

    const tensVal = tensPred ? tensPred.digit : 0;
    const onesVal = onesPred.digit;
    const rawUserAnswer = tensPred ? tensVal * 10 + onesVal : onesVal;

    let isCorrect = rawUserAnswer === expected;
    if (!isCorrect) {
      const expTens = Math.floor(expected / 10);
      const expOnes = expected % 10;
      const tensOk = expTens === 0 ? !tensPred : Boolean(tensPred) && checkDigitTolerance(tensPred, expTens);
      const onesOk = checkDigitTolerance(onesPred, expOnes);
      if (tensOk && onesOk) {
        isCorrect = true;
      }
    }

    if (isCorrect) {
      if (!state.hadWrongThisQ) {
        state.firstTryCount += 1;
      }
      state.hwTransitioning = true;
      playPingPong();
      setAnswerVisible(true);
      showCardStamp('correct', '◯', 'せいかい！');
      setHwHelperMessage(
        state.hadWrongThisQ ? '✨ せいかい！ よく がんばったね！' : '🌟 すごい！ いっぱつ せいかい！',
        'correct'
      );
      showHwFeedback(true, `⭕ せいかい！（${a} × ${b} ＝ ${expected}）`);
      syncNextButtonState();
      state.hwAdvanceTimer = setTimeout(() => {
        if (state.questionRunId !== runId || state.stage !== 'question') return;
        handleNextAction();
      }, 1150);
    } else {
      triggerHwWrong(
        'もういちど！',
        `🤔「${rawUserAnswer}」と よめたよ。もういちど かんがえてみよう！（？ たしかめ も つかえるよ）`,
        `❌「${rawUserAnswer}」と よめたよ。もういちど けして かいてみよう！`,
        'warn'
      );
    }
  }

  function isWhisperNoiseHallucination(text) {
    if (!text) return false;
    const t = String(text).trim();
    const norm = normalizeText(t);
    // Catch Whisper decoder repetition loops:
    // - 1-char / short loops ("いいいい...", "あはあはあはあは")
    // - 3+ char phrase repeated 3+ times ("ごちそうさまごちそうさまごちそうさま")
    if (/(.)\1{3,}/.test(norm) || /(.{1,3})\1{3,}/.test(norm) || /(.{3,})\1{2,}/.test(norm) || /(.{3,})\1{2,}/.test(t)) {
      return true;
    }
    // Catch initial_prompt echo hallucinations when audio was silent/noisy
    if (
      norm.includes('かけざんくく') ||
      norm.includes('れんしゅう') ||
      norm.includes('これはかけざん') ||
      norm.includes('こたえはひらがな') ||
      norm.includes('ひらがなでいいます')
    ) {
      return true;
    }
    const noisePatterns = [
      /ありがとう/,
      /ごちそうさま/,
      /いただきます/,
      /ご視聴/,
      /お疲れ/,
      /チャンネル/,
      /字幕/,
      /拍手/,
      /音楽/,
      /笑い/,
      /[（(\[【](笑|拍手|音楽|無音|雑音|咳|歓声|bgm)[^）)\]】]*[）)\]】]/i,
      /^[（(\[【][^0-9０-９ぁ-んァ-ヶ]{1,10}[）)\]】]$/,
      /^[♪♫（）()\[\]\s.。、…]+$/,
    ];
    return noisePatterns.some((re) => re.test(t));
  }

  function maybeTriggerNoiseAndAutoRetry(runId, captureMeta) {
    state.voiceFailCountThisQ += 1;
    const isStartNoise =
      captureMeta &&
      (captureMeta.ambientRms >= 0.018 ||
        captureMeta.preRollAvgRms >= 0.020 ||
        captureMeta.startedImmediately);

    if (isStartNoise) {
      state.noisyEnvironmentDetected = true;
      showVoiceNoiseWarning(
        'スタート時から まわりの こえや おとを ひろったみたいだよ！ にぎやかな ばしょでは「✏️ てがきれんしゅう」が おすすめだよ！'
      );
    } else if (state.voiceFailCountThisQ >= 2) {
      showVoiceNoiseWarning(
        'まわりが にぎやかかも！ うまく ききとれないときは「✏️ てがきれんしゅう」に してみよう！'
      );
    }

    if (
      state.voiceEngine === 'whisper' &&
      state.voiceCaptureMode === 'auto' &&
      !state.noisyEnvironmentDetected &&
      state.voiceAutoRetryCount < 2
    ) {
      state.voiceAutoRetryCount += 1;
      scheduleAutoVoiceCapture(runId, 1050);
    }
  }

  function handleRecognizedTranscript(
    transcript,
    alternatives = [],
    runId = state.questionRunId,
    captureMeta = null
  ) {
    if (state.questionRunId !== runId || state.stage !== 'question' || state.playMode !== 'voice') return;
    stopVoiceListening();

    if (isWhisperNoiseHallucination(transcript)) {
      state.hadWrongThisQ = true;
      voiceHeardText.textContent = '（うまく ききとれなかったよ）';
      voiceJudgeBadge.classList.remove('hidden', 'is-correct', 'is-wrong');
      voiceJudgeBadge.classList.add('is-wrong');
      voiceJudgeBadge.textContent = '🔄 うまく ききとれなかったよ。もういちど いってね！（かいてこたえてもOK）';
      voiceStatusText.textContent = getIdleVoicePrompt();
      playPop();
      maybeTriggerNoiseAndAutoRetry(runId, captureMeta);
      return;
    }

    const { a, b } = currentProblem();
    const candidates = [transcript, ...alternatives].filter(Boolean);
    let chosenText = transcript || '';
    let result = judgeKukuUtterance(a, b, chosenText, { studentFriendly: true });

    // If primary transcript didn't match, check alternative hypotheses from speech engine
    if (!result.correct && candidates.length > 1) {
      for (const alt of candidates.slice(1)) {
        const altRes = judgeKukuUtterance(a, b, alt, { studentFriendly: true });
        if (altRes.correct) {
          chosenText = alt;
          result = altRes;
          break;
        }
      }
    }

    voiceHeardText.textContent = chosenText ? `「${chosenText}」` : '（ききとれなかったよ）';
    voiceJudgeBadge.classList.remove('hidden', 'is-correct', 'is-wrong');
    voiceJudgeBadge.classList.add(result.correct ? 'is-correct' : 'is-wrong');

    if (result.correct) {
      if (!state.hadWrongThisQ) {
        state.firstTryCount += 1;
      }
      hideVoiceNoiseWarning();
      voiceJudgeBadge.textContent = `⭕ せいかい！（${result.reason}）`;
      voiceStatusText.textContent = 'せいかい！ つぎへ すすむよ';
      setAnswerVisible(true);
      showCardStamp('correct', '◯', 'せいかい！');
      playPingPong();
      state.modeTimer = setTimeout(() => {
        if (state.questionRunId !== runId || state.stage !== 'question' || state.playMode !== 'voice') return;
        handleNextAction();
      }, 1300);
    } else {
      state.hadWrongThisQ = true;
      voiceJudgeBadge.textContent = `❌ もういちど！（${result.reason}）`;
      voiceStatusText.textContent = getIdleVoicePrompt();
      showCardStamp('wrong', '×', 'もういちど！');
      playWrong();
      nudgeHintButton();
      state.hwStampTimer = setTimeout(() => {
        hideCardStamp();
      }, 950);
      maybeTriggerNoiseAndAutoRetry(runId, captureMeta);
    }
  }

  function beginVoiceListening(runId) {
    if (state.isListening) {
      if (typeof state.vadForceFinish === 'function') {
        state.vadForceFinish();
      } else {
        stopVoiceListening();
        voiceStatusText.textContent = getIdleVoicePrompt();
      }
      return;
    }

    if (state.voiceEngine === 'whisper') {
      beginWhisperVadListening(runId);
    } else {
      beginWebSpeechListening(runId);
    }
  }

  function beginWebSpeechListening(runId) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      voiceStatusText.textContent = 'このブラウザでは オフラインAI か 下の入力をつかってね';
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'ja-JP';
      rec.interimResults = true;
      rec.maxAlternatives = 4;
      rec.continuous = false;

      state.speechRec = rec;
      state.isListening = true;
      btnVoiceListen.classList.add('listening');
      voiceStatusText.textContent = '🎤 きいています… こたえを いってね！';

      let settled = false;
      rec.onresult = (event) => {
        if (state.questionRunId !== runId) return;
        const lastIdx = event.results.length - 1;
        const res = event.results[lastIdx];
        const primary = res[0] ? res[0].transcript : '';
        voiceHeardText.textContent = primary ? `「${primary}」` : '（きいています…）';

        if (res.isFinal) {
          settled = true;
          const alts = [];
          for (let i = 1; i < res.length; i++) {
            if (res[i] && res[i].transcript) alts.push(res[i].transcript);
          }
          handleRecognizedTranscript(primary, alts, runId);
        }
      };

      rec.onerror = (event) => {
        if (settled || state.questionRunId !== runId) return;
        stopVoiceListening();
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          voiceStatusText.textContent = 'マイクの きょか を オンにするか 下から入力してね';
        } else if (event.error === 'no-speech') {
          voiceStatusText.textContent = 'こえが きこえなかったよ。タップして もういちど！';
        } else {
          voiceStatusText.textContent = 'タップして もういちど こたえてね（オフライン時はWhisperへ）';
        }
      };

      rec.onend = () => {
        if (!settled && state.questionRunId === runId && state.isListening) {
          stopVoiceListening();
          voiceStatusText.textContent = 'タップして こえを きく';
        }
      };

      rec.start();
    } catch (_) {
      stopVoiceListening();
      voiceStatusText.textContent = 'マイクを ひらけませんでした（下の入力で試せます）';
    }
  }

  async function ensureWhisperPipeline() {
    if (state.whisperPipeline) return state.whisperPipeline;
    if (state.whisperLoading) {
      // Wait for ongoing load triggered at startQuiz()
      while (state.whisperLoading) {
        await new Promise((r) => setTimeout(r, 150));
      }
      return state.whisperPipeline;
    }

    state.whisperLoading = true;
    whisperProgressWrap.classList.remove('hidden');
    whisperProgressText.textContent = 'オフラインAI (Whisper) を 読み込んでいます…';
    whisperProgressFill.style.width = '10%';

    try {
      const transformers = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3');
      const { pipeline, env } = transformers;
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      // Required for iPadOS Safari / GitHub Pages (no Cross-Origin-Isolation headers)
      if (env.backends && env.backends.onnx && env.backends.onnx.wasm) {
        env.backends.onnx.wasm.numThreads = 1;
      }

      state.whisperPipeline = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-tiny', {
        progress_callback: (info) => {
          if (info && typeof info.progress === 'number') {
            const pct = Math.min(100, Math.round(info.progress));
            whisperProgressFill.style.width = `${pct}%`;
            whisperProgressText.textContent = `AIモデル準備中… ${pct}%（初回のみ）`;
            if (preparingProgressFill) preparingProgressFill.style.width = `${Math.max(10, pct)}%`;
            if (preparingProgressPct) preparingProgressPct.textContent = `じゅんびちゅう… ${pct}%`;
          }
        },
      });
      whisperProgressWrap.classList.add('hidden');
      state.whisperLoading = false;
      return state.whisperPipeline;
    } catch (err) {
      state.whisperLoading = false;
      const msg = err && err.message ? ` (${err.message})` : '';
      whisperProgressText.textContent = `AIモデルの読み込みに失敗しました${msg}`;
      return null;
    }
  }

  function resampleTo16k(float32Data, srcSampleRate) {
    if (srcSampleRate === 16000) return float32Data;
    const ratio = srcSampleRate / 16000;
    const outLen = Math.floor(float32Data.length / ratio);
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      out[i] = float32Data[Math.floor(i * ratio)];
    }
    return out;
  }

  function padSilence16k(pcm16k, padSamples = 1600) {
    const out = new Float32Array(pcm16k.length + padSamples * 2);
    out.set(pcm16k, padSamples);
    return out;
  }

  function normalizeHiraganaPrompt(str) {
    if (!str) return '';
    return String(str)
      .trim()
      .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .replace(/,/g, '、')
      .replace(/\./g, '。')
      .replace(/\s+/g, '');
  }

  function isPureHiraganaReading(str) {
    return /^[ぁ-んー]+$/.test(str || '');
  }

  function buildKukuInitialPromptSpec({
    mode = 'quiz',
    questions = state.questions,
    currentQuestion = null,
    editorDan = state.editorDan,
    editorKey = state.editorKey,
  } = {}) {
    const rawPrefix = normalizeHiraganaPrompt(state.whisperPromptPrefix) || DEFAULT_WHISPER_PROMPT_PREFIX;
    const prefix = /[。、]$/.test(rawPrefix) ? rawPrefix : `${rawPrefix}。`;

    let orderedFacts = [];
    if (mode === 'teacher') {
      const [curA, curB] = String(editorKey || `${editorDan}x1`).split('x').map(Number);
      const dan = Number.isFinite(curA) ? curA : editorDan;
      if (Number.isFinite(curA) && Number.isFinite(curB)) {
        orderedFacts.push({ a: curA, b: curB });
      }
      for (let b = 1; b <= 9; b++) {
        if (dan === curA && b === curB) continue;
        orderedFacts.push({ a: dan, b });
      }
    } else {
      const list = Array.isArray(questions) ? questions : [];
      if (currentQuestion) {
        orderedFacts.push(currentQuestion);
      }
      for (const q of list) {
        if (currentQuestion && q.a === currentQuestion.a && q.b === currentQuestion.b) continue;
        orderedFacts.push(q);
      }
    }

    const readings = [];
    const seen = new Set();
    const pushReading = (r) => {
      const hira = normalizeHiraganaPrompt(r).replace(/[、。]/g, '');
      if (!hira || !isPureHiraganaReading(hira) || seen.has(hira)) return;
      seen.add(hira);
      readings.push(hira);
    };

    // Pass 1: primary hiragana reading for each active question
    for (const q of orderedFacts) {
      const entry = getEntryForKey(`${q.a}x${q.b}`);
      const primary = (entry.phrases && entry.phrases[0]) || '';
      pushReading(primary);
    }

    // Pass 2: secondary standard readings & hiragana custom phrases (if space permits during tokenization)
    for (const q of orderedFacts) {
      const entry = getEntryForKey(`${q.a}x${q.b}`);
      for (const ph of entry.phrases || []) {
        pushReading(ph);
      }
      for (const cp of entry.customPhrases || []) {
        pushReading(cp);
      }
    }

    const fullText = readings.length > 0 ? `${prefix}${readings.join('、')}。` : prefix;
    return {
      prefix,
      readings,
      fullText,
    };
  }

  function buildWhisperDecoderInitTokens(transcriber, promptSpec) {
    const tokenizer = transcriber && transcriber.tokenizer;
    const genCfg = (transcriber && transcriber.model && transcriber.model.generation_config) || {};
    if (!tokenizer || typeof tokenizer.encode !== 'function' || !promptSpec) {
      return null;
    }

    const resolveSpecialId = (cfgVal, tokenStr, fallbackId) => {
      if (typeof cfgVal === 'number' && Number.isFinite(cfgVal)) return cfgVal;
      try {
        const ids = tokenizer.model && tokenizer.model.convert_tokens_to_ids([tokenStr]);
        if (Array.isArray(ids) && typeof ids[0] === 'number' && Number.isFinite(ids[0])) {
          return ids[0];
        }
      } catch (_) {}
      return fallbackId;
    };

    const startOfPrevId = resolveSpecialId(genCfg.prev_sot_token_id, '<|startofprev|>', 50361);
    const startOfTranscriptId = resolveSpecialId(genCfg.decoder_start_token_id, '<|startoftranscript|>', 50258);
    const jaId = resolveSpecialId(genCfg.lang_to_id && genCfg.lang_to_id['<|ja|>'], '<|ja|>', 50266);
    const transcribeId = resolveSpecialId(genCfg.task_to_id && genCfg.task_to_id.transcribe, '<|transcribe|>', 50359);
    const noTimestampsId = resolveSpecialId(genCfg.no_timestamps_token_id, '<|notimestamps|>', 50363);

    const encodeIds = (txt) => {
      const raw = tokenizer.encode(txt, { add_special_tokens: false });
      return Array.from(raw || []).map((n) => Number(n)).filter((n) => Number.isFinite(n));
    };

    // Whisper decoder max_target_positions is 448; keep prompt <= 195 tokens so decoding stays fast & safe
    const MAX_PROMPT_TOKENS = 195;
    let promptIds = encodeIds(promptSpec.prefix || DEFAULT_WHISPER_PROMPT_PREFIX);
    if (promptIds.length > MAX_PROMPT_TOKENS) {
      promptIds = promptIds.slice(0, MAX_PROMPT_TOKENS);
    }

    const readings = Array.isArray(promptSpec.readings) ? promptSpec.readings : [];
    for (let i = 0; i < readings.length; i++) {
      const segment = (i === 0 ? '' : '、') + readings[i];
      const segIds = encodeIds(segment);
      if (promptIds.length + segIds.length + 2 > MAX_PROMPT_TOKENS) {
        break;
      }
      promptIds = promptIds.concat(segIds);
    }

    const endIds = encodeIds('。');
    if (promptIds.length + endIds.length <= MAX_PROMPT_TOKENS) {
      promptIds = promptIds.concat(endIds);
    }

    return [
      startOfPrevId,
      ...promptIds,
      startOfTranscriptId,
      jaId,
      transcribeId,
      noTimestampsId,
    ];
  }

  function hasSignificantSpeech(pcmFloat32, thresholdRms = state.vadRmsThreshold) {
    if (!pcmFloat32 || pcmFloat32.length === 0) return false;
    const floor = Number.isFinite(thresholdRms) ? thresholdRms : DEFAULT_VAD_SILENCE_THRESHOLD;
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < pcmFloat32.length; i++) {
      const s = pcmFloat32[i];
      const abs = s < 0 ? -s : s;
      if (abs > peak) peak = abs;
      sum += s * s;
    }
    const rms = Math.sqrt(sum / pcmFloat32.length);
    return rms >= floor || peak >= floor * MIN_SPEECH_PEAK_MULTIPLIER;
  }

  async function transcribeWithWhisperPrompt(transcriber, pcm16k, promptSpec) {
    let rawText = '';
    if (
      state.whisperPromptEnabled &&
      promptSpec &&
      transcriber &&
      transcriber.processor &&
      transcriber.model &&
      typeof transcriber.model.generate === 'function' &&
      transcriber.tokenizer &&
      typeof transcriber.tokenizer.encode === 'function'
    ) {
      try {
        const initTokens = buildWhisperDecoderInitTokens(transcriber, promptSpec);
        if (initTokens && initTokens.length > 4) {
          const { input_features } = await transcriber.processor(pcm16k);
          const hopLength =
            (transcriber.processor.feature_extractor &&
              transcriber.processor.feature_extractor.config &&
              transcriber.processor.feature_extractor.config.hop_length) ||
            160;
          const outputs = await transcriber.model.generate({
            inputs: input_features,
            decoder_input_ids: initTokens,
            language: 'japanese',
            task: 'transcribe',
            condition_on_previous_text: false,
            num_frames: Math.floor(pcm16k.length / hopLength),
            max_new_tokens: 48,
          });
          const fullSeq = outputs && outputs[0] && typeof outputs[0].tolist === 'function'
            ? outputs[0].tolist()
            : [];
          const newTokens = fullSeq.slice(initTokens.length);
          rawText = !newTokens || newTokens.length === 0
            ? ''
            : String(transcriber.tokenizer.decode(newTokens, { skip_special_tokens: true }) || '').trim();
          return isWhisperNoiseHallucination(rawText) ? '' : rawText;
        }
      } catch (_) {
        // Fall back cleanly to standard pipeline invocation if custom decoder prompt fails
      }
    }

    const out = await transcriber(pcm16k, {
      language: 'japanese',
      task: 'transcribe',
      condition_on_previous_text: false,
    });
    rawText = out && out.text ? out.text.trim() : '';
    return isWhisperNoiseHallucination(rawText) ? '' : rawText;
  }

  async function transcribeWhisperChunks(chunks, sampleRate, runId) {
    const transcriber = await ensureWhisperPipeline();
    if (!transcriber || state.questionRunId !== runId || state.stage !== 'question' || state.playMode !== 'voice') {
      return;
    }
    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    const resampled = resampleTo16k(merged, sampleRate);
    // Simple VAD check: skip Whisper inference when audio is only silence / low ambient noise
    if (!hasSignificantSpeech(resampled)) {
      voiceHeardText.textContent = '（こえが ちいさかったよ）';
      voiceJudgeBadge.classList.remove('hidden', 'is-correct', 'is-wrong');
      voiceJudgeBadge.classList.add('is-wrong');
      voiceJudgeBadge.textContent = '🔇 こえが きこえなかったよ。はっきり もういちど いってね！';
      voiceStatusText.textContent = getIdleVoicePrompt();
      playPop();
      return;
    }
    voiceStatusText.textContent = '🤖 こえを かんがえています…';
    const pcm16k = padSilence16k(resampled);
    const promptSpec = buildKukuInitialPromptSpec({
      mode: 'quiz',
      questions: state.questions,
      currentQuestion: currentProblem(),
    });
    try {
      const text = await transcribeWithWhisperPrompt(transcriber, pcm16k, promptSpec);
      handleRecognizedTranscript(text, [], runId);
    } catch (err) {
      const msg = err && err.message ? ` (${err.message})` : '';
      voiceStatusText.textContent = `にんしき に しっぱいしました${msg}`;
    }
  }

  async function beginPushToTalk(pointerId) {
    if (state.playMode !== 'voice' || state.stage !== 'question' || state.voiceEngine !== 'whisper' || state.voiceCaptureMode !== 'ptt') {
      return;
    }
    if (state.pttActive) return;

    const runId = state.questionRunId;
    state.pttActive = true;
    state.pttPointerId = pointerId;
    state.pttStartTime = performance.now();
    state.pttChunks = [];

    // Prepend short pre-roll (~200ms) in case child started speaking right as finger touched
    const preSlice = state.vadPreRoll.slice(-5);
    for (const pre of preSlice) {
      state.pttChunks.push(pre);
    }

    btnVoiceListen.classList.add('listening');
    voiceStatusText.textContent = '🎤 きいています… はなすと 判定！';

    // 4-second safety auto-cutoff timer to prevent stuck / long-held recordings
    if (state.pttMaxTimer) clearTimeout(state.pttMaxTimer);
    state.pttMaxTimer = setTimeout(() => {
      if (state.pttActive && state.questionRunId === runId) {
        finishPushToTalk();
      }
    }, PTT_MAX_DURATION_MS);

    const [micOk] = await Promise.all([
      initPersistentMicrophoneSync(),
      ensureWhisperPipeline(),
    ]);

    if (!state.pttActive || state.questionRunId !== runId) {
      return;
    }
    if (!micOk || !state.vadAudioCtx || !state.vadAnalyser) {
      stopVoiceListening();
      voiceStatusText.textContent = 'マイクが使えません（Safariのマイクきょかを確認するか ✏️かいてこたえてね）';
      return;
    }
    if (state.vadAudioCtx.state === 'suspended') {
      await state.vadAudioCtx.resume().catch(() => {});
    }

    state.isListening = true;
    state.vadOnFrame = (frame) => {
      if (state.pttActive) {
        state.pttChunks.push(frame);
      }
    };

    const analyser = state.vadAnalyser;
    const dataArr = new Uint8Array(analyser.fftSize);
    const updateMeter = () => {
      if (!state.pttActive || state.questionRunId !== runId) return;
      analyser.getByteTimeDomainData(dataArr);
      let sum = 0;
      for (let i = 0; i < dataArr.length; i++) {
        const v = (dataArr[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / dataArr.length);
      voiceMeterFill.style.width = `${Math.min(100, Math.round(rms * 600))}%`;
      state.vadRafId = requestAnimationFrame(updateMeter);
    };
    state.vadRafId = requestAnimationFrame(updateMeter);
  }

  async function finishPushToTalk() {
    if (!state.pttActive) return;
    const runId = state.questionRunId;
    const heldMs = performance.now() - state.pttStartTime;
    const chunks = state.pttChunks.slice();
    const sampleRate = state.vadAudioCtx ? state.vadAudioCtx.sampleRate : 48000;

    stopVoiceListening();

    if (heldMs < 220 || chunks.length === 0) {
      voiceStatusText.textContent = 'ボタンを おしたまま こたえて、はなしてね！';
      playPop();
      return;
    }

    await transcribeWhisperChunks(chunks, sampleRate, runId);
  }

  async function runWhisperVadCapture({
    targetBtn,
    statusEl,
    meterEl,
    readyText,
    idleRetryText,
    idleTimeoutMs = 9000,
    onIdleTimeout = null,
    onCaptureError = null,
    onNoisyEnvironment = null,
    getPromptSpec = null,
    isStillActive,
    onTranscribed,
  }) {
    statusEl.textContent = 'AIモデルと マイクを じゅんびしています…';
    const [micOk, transcriber] = await Promise.all([
      initPersistentMicrophoneSync(),
      ensureWhisperPipeline(),
    ]);

    if (!isStillActive()) return;

    if (!micOk || !state.vadAudioCtx || !state.vadAnalyser) {
      statusEl.textContent = 'マイクが使えません（Safariのマイクきょかを確認してね）';
      if (onCaptureError) onCaptureError('マイクが使えません');
      return;
    }
    if (!transcriber) {
      statusEl.textContent = 'AIの読み込みに失敗しました';
      if (onCaptureError) onCaptureError('AIの読み込みに失敗しました');
      return;
    }

    if (state.vadAudioCtx.state === 'suspended') {
      await state.vadAudioCtx.resume().catch(() => {});
    }
    if (!isStillActive()) return;

    // Inspect pre-roll energy immediately to detect already-noisy rooms before child speaks
    let preRollAvgRms = 0;
    if (state.vadPreRoll.length > 0) {
      let preSum = 0;
      let preCount = 0;
      for (const frame of state.vadPreRoll) {
        for (let i = 0; i < frame.length; i++) {
          preSum += frame[i] * frame[i];
        }
        preCount += frame.length;
      }
      preRollAvgRms = preCount > 0 ? Math.sqrt(preSum / preCount) : 0;
    }

    const chunks = [];
    let speechStarted = false;
    let speechStartTime = null;
    let silenceStart = null;
    let forceFinishRequested = false;
    let ambientRms = Math.max(0.004, preRollAvgRms);
    let ambientSamples = 0;
    let noiseNotified = false;
    const listenStartTime = performance.now();

    const noisyThreshold = Math.max(0.022, state.vadRmsThreshold * 1.35);
    if (preRollAvgRms >= noisyThreshold && typeof onNoisyEnvironment === 'function') {
      noiseNotified = true;
      onNoisyEnvironment({ reason: 'preroll', ambientRms: preRollAvgRms, preRollAvgRms });
    }

    state.vadOnFrame = (frame) => {
      if (!speechStarted) return;
      chunks.push(frame);
    };

    state.vadForceFinish = () => {
      if (!speechStarted) {
        stopVoiceListening();
        statusEl.textContent = idleRetryText;
        return;
      }
      forceFinishRequested = true;
    };

    state.isListening = true;
    targetBtn.classList.add('ready-go');
    statusEl.textContent = readyText;
    playPop();

    const analyser = state.vadAnalyser;
    const dataArr = new Uint8Array(analyser.fftSize);

    const monitorVad = async () => {
      if (!state.isListening || !isStillActive()) return;
      analyser.getByteTimeDomainData(dataArr);
      let sum = 0;
      for (let i = 0; i < dataArr.length; i++) {
        const v = (dataArr[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / dataArr.length);
      if (meterEl) {
        meterEl.style.width = `${Math.min(100, Math.round(rms * 600))}%`;
      }

      const now = performance.now();
      const elapsed = now - listenStartTime;
      // Sample ambient noise after playPop() decays (~140ms..380ms)
      if (!speechStarted && elapsed >= 140 && elapsed < 380) {
        ambientSamples += 1;
        ambientRms = ambientSamples === 1 ? rms : ambientRms + (rms - ambientRms) / ambientSamples;
        if (
          !noiseNotified &&
          ambientSamples >= 4 &&
          ambientRms >= noisyThreshold &&
          typeof onNoisyEnvironment === 'function'
        ) {
          noiseNotified = true;
          onNoisyEnvironment({ reason: 'ambient', ambientRms, preRollAvgRms });
        }
      }

      const onsetThreshold = Math.max(state.vadRmsThreshold, Math.min(0.065, ambientRms * 2.2));
      if (rms > onsetThreshold) {
        if (!speechStarted) {
          speechStarted = true;
          speechStartTime = now;
          for (const pre of state.vadPreRoll) {
            chunks.push(pre);
          }
        }
        silenceStart = null;
      } else if (speechStarted && silenceStart === null) {
        silenceStart = now;
      }

      const enoughSilence = speechStarted && silenceStart && now - silenceStart > 750;
      const maxSpeechLen = speechStarted && speechStartTime && now - speechStartTime > 3200;
      const idleTimeout = !speechStarted && elapsed > idleTimeoutMs;

      if (forceFinishRequested || enoughSilence || maxSpeechLen || idleTimeout) {
        const sampleRate = state.vadAudioCtx ? state.vadAudioCtx.sampleRate : 48000;
        const startedImmediately = Boolean(speechStarted && speechStartTime - listenStartTime < 280);
        stopVoiceListening();
        if (!speechStarted || chunks.length === 0) {
          if (idleTimeout && onIdleTimeout) {
            onIdleTimeout();
          } else {
            statusEl.textContent = idleRetryText;
          }
          return;
        }
        const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
        const merged = new Float32Array(totalLen);
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.length;
        }
        const resampled = resampleTo16k(merged, sampleRate);
        // Simple VAD pre-check before sending to Whisper
        if (!hasSignificantSpeech(resampled)) {
          statusEl.textContent = idleRetryText;
          return;
        }
        statusEl.textContent = '🤖 こえを かんがえています…';
        const pcm16k = padSilence16k(resampled);
        const promptSpec = typeof getPromptSpec === 'function' ? getPromptSpec() : null;
        try {
          const text = await transcribeWithWhisperPrompt(transcriber, pcm16k, promptSpec);
          if (!isStillActive()) return;
          onTranscribed(text, { startedImmediately, ambientRms, preRollAvgRms });
        } catch (err) {
          const msg = err && err.message ? ` (${err.message})` : '';
          statusEl.textContent = `にんしき に しっぱいしました${msg}`;
        }
        return;
      }

      state.vadRafId = requestAnimationFrame(monitorVad);
    };

    state.vadRafId = requestAnimationFrame(monitorVad);
  }

  async function beginWhisperVadListening(runId) {
    await runWhisperVadCapture({
      targetBtn: btnVoiceListen,
      statusEl: voiceStatusText,
      meterEl: voiceMeterFill,
      readyText: 'はいどうぞ！ いま いってね！',
      idleRetryText: 'こえが きこえなかったよ。おして もういちど！',
      onNoisyEnvironment: () => {
        state.noisyEnvironmentDetected = true;
        showVoiceNoiseWarning(
          'まわりが にぎやかみたい！ うるさい ばしょでは「✏️ てがきれんしゅう」が おすすめだよ！'
        );
      },
      getPromptSpec: () =>
        buildKukuInitialPromptSpec({
          mode: 'quiz',
          questions: state.questions,
          currentQuestion: currentProblem(),
        }),
      isStillActive: () =>
        state.questionRunId === runId && state.stage === 'question' && state.playMode === 'voice',
      onTranscribed: (text, meta) => handleRecognizedTranscript(text, [], runId, meta),
    });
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
    const isPhone = document.body.classList.contains('is-phone-landscape');
    const visualBox = visualGroups.parentElement;

    const rows = Math.min(a, 5);
    const colsPerTray = a >= 6 ? 2 : 1;
    const dotGap = isPhone ? 2.5 : 5;
    const trayPadX = isPhone ? 5 : 9;
    const trayPadY = isPhone ? 4 : 8;
    const trayGap = isPhone ? 4 : (totalGroups >= 7 ? 7 : 10);
    const captionH = (visualCaptionText && visualCaptionText.parentElement && visualCaptionText.parentElement.offsetHeight) || (isPhone ? 18 : 26);
    const addedTagH = isPhone ? 16 : 24;

    const measuredW = visualBox && visualBox.clientWidth > 120 ? visualBox.clientWidth - (isPhone ? 16 : 28) : Math.min(vw - 36, 1060);
    const measuredH = visualBox && visualBox.clientHeight > 80
      ? visualBox.clientHeight - captionH - (isPhone ? 14 : 24)
      : Math.max(88, vh - (isPhone ? 170 : 280));

    const perTrayW = (measuredW - trayGap * (totalGroups - 1)) / totalGroups - trayPadX * 2;
    const maxByWidth = Math.floor((perTrayW - (colsPerTray - 1) * dotGap) / colsPerTray);
    const maxByHeight = Math.floor((measuredH - trayPadY * 2 - addedTagH - (rows - 1) * dotGap) / rows);

    const cap = isPhone ? 36 : 44;
    const dotSize = Math.max(11, Math.min(cap, maxByWidth, maxByHeight));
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

    problemCard.classList.remove('hidden', 'hero-card', 'assist-top');
    problemCard.classList.add('compact', 'tappable');
    tashikamePanel.classList.remove('hidden');
    tokkunPanel.classList.add('hidden');
    readModePanel.classList.add('hidden');
    voiceModePanel.classList.add('hidden');

    btnHint.disabled = false;
    btnHint.classList.add('tokkun-active');
    btnHintLabel.textContent = 'とっくん';
    syncNextButtonState();
    syncCardNavHints();

    if (b === 1) {
      // Pedagogical handling: 2nd graders don't use ×0; show 1 group of A
      tashikameEqArea.classList.add('hidden');
      tashikameBase1Note.classList.add('hidden');
      base1Text.textContent = `${a} が 1こぶん だよ！！`;
      visualCaptionText.textContent = `${a} が 1こぶん だよ！！`;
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

    // Show "+ A" sliding in next to previous answer
    plusChunk.classList.remove('hidden');

    // Add 1 more group of A to the visual diagram with animation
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
    problemCard.classList.remove('hero-card', 'assist-top');
    tashikamePanel.classList.add('hidden');
    readModePanel.classList.add('hidden');
    voiceModePanel.classList.add('hidden');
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

  function syncCardNavHints() {
    const showHints = state.playMode === 'check' && state.stage === 'question';
    if (cardNavPrev) {
      cardNavPrev.classList.toggle('hidden', !showHints || state.currentIndex === 0);
    }
    if (cardNavNext) {
      cardNavNext.classList.toggle('hidden', !showHints);
      cardNavNext.textContent =
        state.currentIndex === state.questions.length - 1 ? 'おわる ›' : 'つぎへ ›';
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
    hideCardStamp();
    if (state.currentIndex < state.questions.length - 1) {
      state.currentIndex += 1;
      renderQuestion();
      playPop();
    } else {
      releasePersistentMic();
      if (state.playMode === 'voice' || state.playMode === 'handwriting') {
        if (completeTitle) {
          completeTitle.textContent =
            state.playMode === 'voice'
              ? 'こえで れんしゅう おわったよ！'
              : 'てがき れんしゅう おわったよ！';
        }
        if (completeSub) {
          completeSub.textContent = `いっぱつ せいかい：${state.firstTryCount} / ${state.questions.length} もん`;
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
    const isHwActive =
      (state.playMode === 'handwriting' || state.playMode === 'voice') &&
      state.voiceEngine === 'handwriting';
    if (isHwActive) {
      if (state.stage === 'question') {
        handleHandwritingSubmit();
      } else {
        renderQuestion({ preservePads: true });
        playPop();
      }
      return;
    }
    if (state.playMode === 'check' && state.stage === 'question' && !state.answerRevealed) {
      setAnswerVisible(true);
      playChime();
      return;
    }
    handleNextAction();
  }

  function goHome() {
    clearTimers();
    releasePersistentMic();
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
      const pm = btn.dataset.playmode;
      state.playMode = pm;
      renderSetup();
      playPop();
    });
  });

  if (btnTeacherLock) {
    btnTeacherLock.addEventListener('click', () => {
      state.teacherUnlocked = false;
      state.playMode = 'check';
      renderSetup();
      playPop();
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
    if (state.playMode !== 'check' || state.stage !== 'question') return;
    // Left half of card goes back; right half (or keyboard activation) advances
    if (e.detail !== 0 && typeof e.clientX === 'number') {
      const rect = problemCard.getBoundingClientRect();
      if (e.clientX < rect.left + rect.width * 0.5) {
        handlePrevAction();
        return;
      }
    }
    handleNextAction();
  });

  btnReadReplay.addEventListener('click', () => {
    if (state.playMode !== 'read' || state.stage !== 'question') return;
    clearTimers();
    startReadAloudSequence(state.questionRunId);
  });

  btnReadPause.addEventListener('click', () => {
    if (state.playMode !== 'read') return;
    state.readPaused = !state.readPaused;
    if (state.readPaused) {
      clearTimers();
      btnReadPause.textContent = '▶ 1びょう後にさいせい';
      readWaitStatus.textContent = 'ていしちゅう（おすと 1びょう後に よむよ）';
    } else {
      btnReadPause.textContent = '⏸ ていし';
      startReadAloudSequence(state.questionRunId);
    }
    playPop();
  });

  engineChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      switchSelfStudyEngine(chip.dataset.engine);
      playPop();
    });
  });

  btnSwitchHandwriting.addEventListener('click', () => {
    switchSelfStudyEngine('handwriting');
    playPop();
  });

  btnSwitchVoice.addEventListener('click', () => {
    switchSelfStudyEngine(state.lastVoiceEngine || 'whisper');
    playPop();
  });

  btnClearTens.addEventListener('click', () => {
    if (padTens) padTens.clear();
    hwJudgeBadge.classList.add('hidden');
    setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
    playErase();
  });

  btnClearOnes.addEventListener('click', () => {
    if (padOnes) padOnes.clear();
    hwJudgeBadge.classList.add('hidden');
    setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
    playErase();
  });

  btnHwClearAll.addEventListener('click', () => {
    clearHandwritingPads();
    setHwHelperMessage('✏️ ゆび や ペンで こたえを かいてね！', 'normal');
    playErase();
  });

  btnHwSubmit.addEventListener('click', handleHandwritingSubmit);

  if (btnNoiseToPtt) {
    btnNoiseToPtt.addEventListener('click', () => {
      state.voiceCaptureMode = 'ptt';
      saveVoiceCaptureMode();
      stopVoiceListening();
      if (state.autoListenTimer) {
        clearTimeout(state.autoListenTimer);
        state.autoListenTimer = null;
      }
      hideVoiceNoiseWarning();
      updateVoiceEngineChips();
      if (state.playMode === 'voice' && state.stage === 'question' && state.voiceEngine === 'whisper') {
        voiceStatusText.textContent = getIdleVoicePrompt();
      }
      playPop();
    });
  }

  if (btnNoiseToHandwriting) {
    btnNoiseToHandwriting.addEventListener('click', () => {
      switchSelfStudyEngine('handwriting');
      playPop();
    });
  }

  if (btnNoiseDismiss) {
    btnNoiseDismiss.addEventListener('click', () => {
      state.voiceNoiseDismissed = true;
      hideVoiceNoiseWarning();
      playPop();
    });
  }

  if (btnToggleCapture) {
    btnToggleCapture.addEventListener('click', () => {
      const order = ['auto', 'tap', 'ptt'];
      const nextIdx = (order.indexOf(state.voiceCaptureMode) + 1) % order.length;
      state.voiceCaptureMode = order[nextIdx];
      saveVoiceCaptureMode();
      stopVoiceListening();
      if (state.autoListenTimer) {
        clearTimeout(state.autoListenTimer);
        state.autoListenTimer = null;
      }
      updateVoiceEngineChips();
      if (state.playMode === 'voice' && state.stage === 'question' && state.voiceEngine === 'whisper') {
        if (state.voiceCaptureMode === 'auto') {
          voiceStatusText.textContent = 'もんだい を みてね…';
          scheduleAutoVoiceCapture(state.questionRunId, 200);
        } else {
          voiceStatusText.textContent = getIdleVoicePrompt();
        }
      }
      playPop();
    });
  }

  btnVoiceListen.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  btnVoiceListen.addEventListener('pointerdown', (e) => {
    if (state.playMode !== 'voice' || state.stage !== 'question') return;
    if (state.voiceEngine === 'whisper' && state.voiceCaptureMode === 'ptt') {
      e.preventDefault();
      try {
        btnVoiceListen.setPointerCapture(e.pointerId);
      } catch (_) {}
      beginPushToTalk(e.pointerId);
    }
  });

  ['pointerup', 'pointercancel'].forEach((evt) => {
    btnVoiceListen.addEventListener(evt, (e) => {
      if (state.pttActive && (state.pttPointerId === null || e.pointerId === state.pttPointerId)) {
        try {
          if (btnVoiceListen.hasPointerCapture && btnVoiceListen.hasPointerCapture(e.pointerId)) {
            btnVoiceListen.releasePointerCapture(e.pointerId);
          }
        } catch (_) {}
        finishPushToTalk();
      }
    });
  });

  btnVoiceListen.addEventListener('click', () => {
    if (state.playMode !== 'voice' || state.stage !== 'question') return;
    if (state.voiceEngine === 'whisper' && state.voiceCaptureMode === 'ptt') {
      return; // Handled by pointerdown/pointerup Push-to-Talk
    }
    stopSpeechSynthesis();
    if (state.voiceEngine === 'whisper') {
      initPersistentMicrophoneSync();
    }
    beginVoiceListening(state.questionRunId);
  });

  btnVoiceReplayQ.addEventListener('click', () => {
    if (state.playMode !== 'voice' || state.stage !== 'question') return;
    clearTimers();
    startVoiceQuestionSequence(state.questionRunId);
  });

  formVoiceFallback.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.playMode !== 'voice' || state.stage !== 'question') return;
    const val = inputVoiceFallback.value.trim();
    if (!val) return;
    stopSpeechSynthesis();
    handleRecognizedTranscript(val, [], state.questionRunId);
  });

  btnStart.addEventListener('click', startQuiz);
  btnRetry.addEventListener('click', startQuiz);
  btnHome.addEventListener('click', goHome);
  btnBackHome.addEventListener('click', goHome);

  if (btnPrepRetry) {
    btnPrepRetry.addEventListener('click', () => {
      playPop();
      initPersistentMicrophoneSync();
      runVoicePreparationThenStart();
    });
  }
  if (btnPrepHandwriting) {
    btnPrepHandwriting.addEventListener('click', () => {
      playPop();
      state.prepareRunId += 1;
      state.voiceEngine = 'handwriting';
      releasePersistentMic();
      showScreen('countdown');
      runCountdown(3);
    });
  }
  if (btnPrepCancel) {
    btnPrepCancel.addEventListener('click', () => {
      playPop();
      goHome();
    });
  }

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
    renderQuestion({ preservePads: state.voiceEngine === 'handwriting' });
    playPop();
  });

  // Keyboard shortcuts for classroom presenter / PC convenience
  document.addEventListener('keydown', (e) => {
    if (!screens.quiz.classList.contains('active')) return;
    if (
      e.key === 'Enter' &&
      (state.playMode === 'handwriting' || state.playMode === 'voice') &&
      state.voiceEngine === 'handwriting' &&
      state.stage === 'question'
    ) {
      e.preventDefault();
      handleHandwritingSubmit();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNextOrRevealAction();
    } else if (e.key === 'ArrowLeft') {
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
      setHeaderButtonContent(btnClearCache, '🧹', '削除中…');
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
      localStorage.removeItem('onseikuku_installed_version');
      localStorage.removeItem('flashkuku_installed_version');
      sessionStorage.removeItem('onseikuku_reloaded_for');
      sessionStorage.removeItem('flashkuku_reloaded_for');
    } catch (_) {}

    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      const assets = [
        './index.html',
        './style.css',
        './app.js',
        './version.json',
        './kuku-pronunciation.json',
        './data/learned-phrases.json',
        './kuku-pronunciation-data.js',
        './mnist-weights.js',
        './mnist.js',
        './handwriting.js',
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
    const currentShell = `onseikuku-shell-v${APP_VERSION}`;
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
    } catch (_) {
      // Ignore if unavailable (e.g., private mode / file://)
    }

    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        // Preserve Whisper ML model cache and current PWA shell cache while purging stale app caches
        const appKeys = keys.filter((k) => !k.includes('transformers') && k !== currentShell);
        await Promise.all(appKeys.map((k) => caches.delete(k)));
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
            const guardKey = 'onseikuku_reloaded_for';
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

  // ---- Auto-Resolution Viewport Layout & Orientation Lock ----
  function syncOrientation() {
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 640;
    const isPortrait = vh > vw;
    const isPhoneLandscape = !isPortrait && (vh <= 500 || (vw <= 960 && vh <= 520));

    document.body.classList.toggle('is-portrait', isPortrait);
    document.body.classList.toggle('is-phone-landscape', isPhoneLandscape);
    if (orientationOverlay) {
      orientationOverlay.hidden = !isPortrait;
    }
    if (!isPortrait && state.stage === 'tashikame' && state.tashikameRenderMeta.a > 0) {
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

  function setHeaderButtonContent(btn, icon, label) {
    if (!btn) return;
    const iconEl = btn.querySelector('.hdr-btn-icon');
    const labelEl = btn.querySelector('.hdr-btn-label');
    if (iconEl && labelEl) {
      iconEl.textContent = icon;
      labelEl.textContent = label;
    } else {
      btn.textContent = `${icon} ${label}`;
    }
  }

  function isRunningStandalonePwa() {
    return (
      Boolean(window.navigator.standalone) ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    );
  }

  function updateFullscreenButtonUI() {
    const isStandalone = isRunningStandalonePwa();
    if (btnFullscreen) {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fsEl) {
        setHeaderButtonContent(btnFullscreen, '✕', 'おわり');
      } else if (isStandalone) {
        setHeaderButtonContent(btnFullscreen, '📱', '実行中');
      } else {
        setHeaderButtonContent(btnFullscreen, '⛶', 'ぜんがめん');
      }
    }
    if (btnInstallApp) {
      btnInstallApp.classList.toggle('hidden', isStandalone);
      if (!isStandalone) {
        const hasNative = Boolean(state.deferredInstallPrompt);
        setHeaderButtonContent(btnInstallApp, '📲', hasNative ? 'いれる' : 'アプリにする');
        btnInstallApp.classList.toggle('pill-btn-primary', hasNative);
        btnInstallApp.classList.toggle('pill-btn-secondary', !hasNative);
      }
    }
  }

  function openInstallGuideModal() {
    if (!installGuideModal) return;
    const isStandalone = isRunningStandalonePwa();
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
    updateFullscreenButtonUI();
    if (btnInstallNative) btnInstallNative.classList.add('hidden');
    if (installGuideModal) installGuideModal.classList.add('hidden');
  }

  function initPwaAndFullscreen() {
    registerPwaServiceWorker();
    updateFullscreenButtonUI();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      updateFullscreenButtonUI();
      if (btnInstallNative) btnInstallNative.classList.remove('hidden');
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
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
            if (screen.orientation && screen.orientation.lock) {
              screen.orientation.lock('landscape').catch(() => {});
            }
            return;
          } catch (_) {
            // Fall through to Safari/browser guide modal
          }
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
  }

  // ---- Pronunciation Dictionary, Normalization & Judge Engine ----
  const WHISPER_NUMBER_ALIASES = {
    1: ['いっち', 'いっ', 'いちっ', '位置', '市'],
    2: ['にい', 'にぃ', 'にっ', '荷'],
    3: ['さあん', 'さんっ', '山', '産'],
    4: ['しい', 'しぃ', 'しっ', 'よっ', 'よお', '死', '詩', '氏', '市'],
    5: ['ごっ', 'お', 'おっ', 'おう', 'ごう', 'うぉ', '午後', '後'],
    6: ['ろっく', 'ろっ', 'ろくっ', 'ロック', '録'],
    7: ['ひち', 'しちっ', 'なあ', 'ななっ', '質'],
    8: ['はっち', 'はっ', 'はちっ', '蜂', '鉢'],
    9: ['くう', 'くっ', 'きゅ', 'きゅっ', 'きゅうう', '区', '苦', '急', '球'],
    10: ['じゅ', 'じゅっ', 'じゅうう', 'ゆう', 'ゆー', 'う', 'うー', 'うっ', '銃', '住', '重', '中'],
  };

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

  function normalizePhonetics(norm) {
    // Handle trailing sokuon ("ごっ" -> "ご", "しっ" -> "し", "じゅっ" -> "じゅう"),
    // vowel elongations & truncated "じゅ"/"ゆう" ("ジュー" -> "じゅう", "ゴー" -> "ご", "ニー" -> "に")
    return norm
      .replace(/っ+$/g, '')
      .replace(/じゅー/g, 'じゅう')
      .replace(/にゆう/g, 'にじゅう')
      .replace(/さんゆう/g, 'さんじゅう')
      .replace(/しゆう/g, 'しじゅう')
      .replace(/よんゆう/g, 'よんじゅう')
      .replace(/ごゆう/g, 'ごじゅう')
      .replace(/ろくゆう/g, 'ろくじゅう')
      .replace(/しちゆう/g, 'しちじゅう')
      .replace(/ななゆう/g, 'ななじゅう')
      .replace(/はちゆう/g, 'はちじゅう')
      .replace(/じゅ(?=$|[いちにさんしよんごろくしちななはちくきゅう])/g, 'じゅう')
      .replace(/きゅー/g, 'きゅう')
      .replace(/ー/g, '')
      .replace(/っ+$/g, '');
  }

  function normalizePhraseTail(phon) {
    // Tolerate Whisper trailing vowel elongation on full kuku phrases (e.g., "ににんがしい" -> "ににんがし")
    return String(phon || '')
      .replace(/しい$/, 'し')
      .replace(/にい$/, 'に')
      .replace(/ごう$/, 'ご')
      .replace(/くう$/, 'く')
      .replace(/きゅうう$/, 'きゅう')
      .replace(/じゅうう$/, 'じゅう');
  }

  function stripPoliteSuffix(norm) {
    return norm
      .replace(/^こたえは/, '')
      .replace(/^こたえ/, '')
      .replace(/(ですよ|だよ|です|だね|だ|ね|よ)$/, '');
  }

  function parseJapaneseNumber(rawNorm) {
    const baseText = stripPoliteSuffix(rawNorm);
    const candidates = [baseText, normalizePhonetics(baseText)];

    for (const text of candidates) {
      if (!text) continue;

      if (/^\d+$/.test(text)) {
        const n = Number(text);
        if (Number.isFinite(n)) return n;
      }

      const kanjiMap = { '〇': 0, '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
      if (/^[一二三四五六七八九十〇零]+$/.test(text)) {
        if (text === '十') return 10;
        const parts = text.split('十');
        if (parts.length === 1) {
          if (text.length === 1) return kanjiMap[text];
        } else if (parts.length === 2) {
          const tens = parts[0] === '' ? 1 : kanjiMap[parts[0]];
          const ones = parts[1] === '' ? 0 : kanjiMap[parts[1]];
          if (tens !== undefined && ones !== undefined) {
            return tens * 10 + ones;
          }
        }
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
    }
    return null;
  }

  function loadCustomPhrasesFromStorage() {
    try {
      const raw =
        localStorage.getItem(CUSTOM_PHRASES_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_CUSTOM_PHRASES_STORAGE_KEY);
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

  function loadAiTeacherLogFromStorage() {
    try {
      const raw =
        localStorage.getItem(AI_TEACHER_LOG_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_AI_TEACHER_LOG_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveAiTeacherLogToStorage() {
    try {
      localStorage.setItem(AI_TEACHER_LOG_STORAGE_KEY, JSON.stringify(state.aiTeacherLog));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function loadWhisperPromptSettings() {
    try {
      const raw = localStorage.getItem(WHISPER_PROMPT_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.enabled === 'boolean') {
            state.whisperPromptEnabled = parsed.enabled;
          }
          if (typeof parsed.prefix === 'string' && parsed.prefix.trim()) {
            state.whisperPromptPrefix = normalizeHiraganaPrompt(parsed.prefix) || DEFAULT_WHISPER_PROMPT_PREFIX;
          }
        }
      }
    } catch (_) {}
    try {
      const savedThreshold = Number(localStorage.getItem(VOICE_SENSITIVITY_STORAGE_KEY));
      if (Number.isFinite(savedThreshold) && savedThreshold >= 0.005 && savedThreshold <= 0.060) {
        state.vadRmsThreshold = savedThreshold;
      }
    } catch (_) {}
    try {
      const savedCap = localStorage.getItem(VOICE_CAPTURE_MODE_STORAGE_KEY);
      if (savedCap === 'auto' || savedCap === 'tap' || savedCap === 'ptt') {
        state.voiceCaptureMode = savedCap;
      }
    } catch (_) {}
  }

  function saveVoiceCaptureMode() {
    try {
      localStorage.setItem(VOICE_CAPTURE_MODE_STORAGE_KEY, state.voiceCaptureMode);
    } catch (_) {}
  }

  function saveVoiceSensitivity() {
    try {
      localStorage.setItem(VOICE_SENSITIVITY_STORAGE_KEY, String(state.vadRmsThreshold));
    } catch (_) {}
  }

  function updateThresholdCalibrationUI() {
    const val = Number(state.vadRmsThreshold || DEFAULT_VAD_SILENCE_THRESHOLD);
    if (inputVadThreshold) {
      inputVadThreshold.value = val.toFixed(3);
    }
    if (aiThresholdVal) {
      aiThresholdVal.textContent = val.toFixed(3);
    }
    if (aiThresholdMarker) {
      // Meter fill uses Math.min(100, rms * 600), so marker uses same 600x scale
      const pct = Math.max(2, Math.min(98, val * 600));
      aiThresholdMarker.style.left = `${pct.toFixed(1)}%`;
    }
  }

  async function toggleAiMicMonitor() {
    if (state.aiMicMonitoring) {
      stopAiMicMonitor();
      return;
    }
    const micOk = await initPersistentMicrophoneSync();
    if (!micOk || !state.vadAnalyser) return;
    if (state.vadAudioCtx && state.vadAudioCtx.state === 'suspended') {
      await state.vadAudioCtx.resume().catch(() => {});
    }
    state.aiMicMonitoring = true;
    if (btnAiMicMonitor) {
      btnAiMicMonitor.textContent = '⏹ 計測ストップ';
      btnAiMicMonitor.classList.add('pill-btn-primary');
    }
    const analyser = state.vadAnalyser;
    const dataArr = new Uint8Array(analyser.fftSize);
    const tick = () => {
      if (
        !state.aiMicMonitoring ||
        !screens.phrases.classList.contains('active') ||
        state.teacherTab !== 'ai'
      ) {
        stopAiMicMonitor();
        return;
      }
      analyser.getByteTimeDomainData(dataArr);
      let sum = 0;
      for (let i = 0; i < dataArr.length; i++) {
        const v = (dataArr[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / dataArr.length);
      if (aiLiveMeterFill) {
        aiLiveMeterFill.style.width = `${Math.min(100, Math.round(rms * 600))}%`;
      }
      if (aiLiveRmsVal) {
        aiLiveRmsVal.textContent = rms.toFixed(3);
      }
      state.aiMicMonitorRafId = requestAnimationFrame(tick);
    };
    state.aiMicMonitorRafId = requestAnimationFrame(tick);
  }

  function saveWhisperPromptSettings() {
    try {
      localStorage.setItem(
        WHISPER_PROMPT_SETTINGS_KEY,
        JSON.stringify({
          enabled: state.whisperPromptEnabled,
          prefix: state.whisperPromptPrefix,
        })
      );
    } catch (_) {}
  }

  async function initDictionary() {
    // 1. Load embedded default dictionary immediately (supports file:// and offline)
    if (window.KUKU_DEFAULT_DICTIONARY && window.KUKU_DEFAULT_DICTIONARY.entries) {
      state.dictionary = JSON.parse(JSON.stringify(window.KUKU_DEFAULT_DICTIONARY));
    } else {
      state.dictionary = { version: '1.0.0', entries: {} };
    }

    // 2. Load any saved custom phrases, AI teacher log & Whisper prompt settings from localStorage
    state.customPhrases = loadCustomPhrasesFromStorage();
    state.aiTeacherLog = loadAiTeacherLogFromStorage();
    loadWhisperPromptSettings();

    // 3. On HTTP/HTTPS, refresh from kuku-pronunciation.json and data/learned-phrases.json with cache: 'no-store'
    state.learnedPhrases = {};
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

      try {
        const learnedRes = await fetch(`./data/learned-phrases.json?_ts=${Date.now()}`, {
          cache: 'no-store',
        });
        if (learnedRes.ok) {
          const learnedJson = await learnedRes.json();
          if (learnedJson && learnedJson.entries) {
            const nextLearned = {};
            for (const [key, item] of Object.entries(learnedJson.entries)) {
              if (item && Array.isArray(item.phrases) && item.phrases.length > 0) {
                nextLearned[key] = Array.from(new Set(item.phrases.filter((p) => typeof p === 'string' && p.trim())));
              }
            }
            state.learnedPhrases = nextLearned;
          }
        }
      } catch (_) {
        // Embedded kuku-pronunciation-data.js already contains synced aliases for offline use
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
    const learned = state.learnedPhrases[key] || [];
    const mergedAliases = Array.from(new Set([...(base.aliases || []), ...learned]));
    return {
      ...base,
      aliases: mergedAliases,
      customPhrases: custom,
    };
  }

  function judgeKukuUtterance(a, b, rawTranscript, { studentFriendly = false } = {}) {
    const key = `${a}x${b}`;
    const entry = getEntryForKey(key);
    const norm = normalizeText(rawTranscript);
    const phon = normalizePhonetics(norm);
    const cleanPhon = stripPoliteSuffix(phon);
    const tailPhon = normalizePhraseTail(cleanPhon);

    if (!norm) {
      return {
        correct: false,
        reason: studentFriendly ? 'こえが きこえなかったよ' : 'ことば が にゅうりょく されていません。',
      };
    }

    const matchesText = (target) => {
      const tNorm = normalizeText(target);
      const tPhon = normalizePhonetics(tNorm);
      return (
        tNorm === norm ||
        tPhon === phon ||
        tPhon === cleanPhon ||
        tPhon === tailPhon
      );
    };

    // 1. Custom phrases (highest priority: school / teacher / child variations)
    for (const p of entry.customPhrases) {
      if (matchesText(p)) {
        return {
          correct: true,
          matchType: 'custom',
          reason: studentFriendly
            ? `${a} × ${b} ＝ ${entry.answer} よくできたね！`
            : `ついかフレーズ「${p}」に 一致（いっち）しました！`,
        };
      }
    }

    // 2. Standard preset phrases
    for (const p of entry.phrases || []) {
      if (matchesText(p)) {
        return {
          correct: true,
          matchType: 'phrase',
          reason: studentFriendly
            ? `${a} × ${b} ＝ ${entry.answer} ばっちり！`
            : `標準フレーズ「${p}」に 一致（いっち）しました！`,
        };
      }
    }

    // 3. Whisper kanji/kana aliases
    for (const al of entry.aliases || []) {
      if (matchesText(al)) {
        return {
          correct: true,
          matchType: 'alias',
          reason: studentFriendly
            ? `${a} × ${b} ＝ ${entry.answer} せいかい！`
            : `ゆらぎ候補「${al}」に 一致（いっち）しました！`,
        };
      }
    }

    // 4. Standalone answer reading, numeric parser, or Whisper phonetic distortion alias
    for (const ar of entry.answerReadings || []) {
      const arPhon = normalizePhonetics(normalizeText(ar));
      if (arPhon === cleanPhon || arPhon === tailPhon) {
        return {
          correct: true,
          matchType: 'answer',
          reason: studentFriendly
            ? `こたえは ${entry.answer} せいかい！`
            : `こたえ「${ar}」に 一致（いっち）しました！`,
        };
      }
    }

    const whisperDistortions = WHISPER_NUMBER_ALIASES[entry.answer] || [];
    for (const wd of whisperDistortions) {
      const wdPhon = normalizePhonetics(normalizeText(wd));
      if (wdPhon === cleanPhon || wdPhon === tailPhon) {
        return {
          correct: true,
          matchType: 'whisper-phonetic',
          reason: studentFriendly
            ? `こたえは ${entry.answer} せいかい！`
            : `音声のゆらぎ（「${rawTranscript}」→ ${entry.answer}）として 正解です！`,
        };
      }
    }

    const parsedNum = parseJapaneseNumber(norm);
    if (parsedNum === entry.answer) {
      return {
        correct: true,
        matchType: 'number',
        reason: studentFriendly
          ? `こたえは ${entry.answer} せいかい！`
          : `こたえの数字「${entry.answer}」として 正解です！`,
      };
    }

    // 5. Equation pattern e.g. "2x2=4", "5x6は30", "2かける2は4"
    const eqNormalized = norm.replace(/かける/g, 'x');
    const eqMatch = eqNormalized.match(/^(\d+)x(\d+)[=はが](.+)$/);
    if (eqMatch) {
      const lhsA = Number(eqMatch[1]);
      const lhsB = Number(eqMatch[2]);
      const rhsVal = parseJapaneseNumber(eqMatch[3]);
      if (lhsA === a && lhsB === b && rhsVal === entry.answer) {
        return {
          correct: true,
          matchType: 'equation',
          reason: studentFriendly
            ? `${a} × ${b} ＝ ${entry.answer} せいかい！`
            : `式と答え「${a}×${b}=${entry.answer}」に 一致しました！`,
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
            reason: studentFriendly
              ? `「${otherEntry.a} × ${otherEntry.b}」に きこえたよ。いまは「${a} × ${b}」だよ！`
              : `「${otherEntry.a} × ${otherEntry.b} ＝ ${otherEntry.answer}」の フレーズになっています（今は ${a} × ${b} ＝ ${entry.answer}）。`,
          };
        }
      }
    }

    if (parsedNum !== null) {
      return {
        correct: false,
        reason: studentFriendly
          ? `「${parsedNum}」に きこえたよ。もういちど いってみよう！`
          : `こたえが「${parsedNum}」になっています（正解は ${entry.answer}）。`,
      };
    }

    return {
      correct: false,
      reason: studentFriendly
        ? 'うまく ききとれなかったよ。はっきり もういちど いってね！'
        : `登録フレーズ・正解「${entry.answer}」と 一致しませんでした（必要なら「＋ついか」で登録できます）。`,
    };
  }

  // Expose matching & prompt API for verification and future tools
  window.KukuVoiceMatcher = {
    normalizeText,
    normalizePhonetics,
    parseJapaneseNumber,
    judgeKukuUtterance,
    getEntryForKey,
    buildKukuInitialPromptSpec,
    isWhisperNoiseHallucination,
    hasSignificantSpeech,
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
        cancelAiSingleListen();
        stopAiContinuousMode();
        stopVoiceListening();
        state.editorDan = d;
        state.editorKey = `${d}x1`;
        state.aiLastHeard = '';
        testResultBox.classList.add('hidden');
        renderPhraseEditor();
        playPop();
      });
      phrasesDanTabs.appendChild(tab);
    }

    // Toggle List vs AI Teacher workspace
    teacherTabButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.teacherTab === state.teacherTab);
    });
    phrasesListWorkspace.classList.toggle('hidden', state.teacherTab !== 'list');
    aiTeacherWorkspace.classList.toggle('hidden', state.teacherTab !== 'ai');

    // Helper to build 9 equations list for a container
    const populateFactList = (containerEl, onSelect) => {
      containerEl.innerHTML = '';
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

        item.addEventListener('click', () => onSelect(key));
        containerEl.appendChild(item);
      }
    };

    // 2. Left lists for both tabs
    populateFactList(phrasesFactList, (key) => {
      state.editorKey = key;
      testResultBox.classList.add('hidden');
      renderPhraseEditor();
      playPop();
    });

    populateFactList(aiFactList, (key) => {
      cancelAiSingleListen();
      stopAiContinuousMode();
      stopVoiceListening();
      state.editorKey = key;
      state.aiLastHeard = '';
      if (aiJudgeBadge) aiJudgeBadge.classList.add('hidden');
      if (aiAddFeedback) aiAddFeedback.classList.add('hidden');
      renderPhraseEditor();
      playPop();
    });

    // 3. Right detail pane (List tab)
    const entry = getEntryForKey(state.editorKey);
    detailEqTitle.textContent = `${entry.a} × ${entry.b} ＝ ${entry.answer}`;
    if (aiEqTitle) {
      aiEqTitle.textContent = `${entry.a} × ${entry.b} ＝ ${entry.answer}`;
    }
    if (aiHeardText && !state.aiLastHeard) {
      aiHeardText.textContent = '（まだ ありません）';
    }
    if (btnAiAddHeard && !state.aiLastHeard) {
      btnAiAddHeard.disabled = true;
    }
    renderAiTeacherLog();

    // Custom chips (with inline edit & delete for post-editing collected variations)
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

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'chip-edit-btn';
        editBtn.setAttribute('aria-label', `${phrase} を へんしゅう`);
        editBtn.title = 'このフレーズを編集';
        editBtn.textContent = '✏️';
        editBtn.addEventListener('click', () => {
          const edited = prompt(`「${entry.a} × ${entry.b} ＝ ${entry.answer}」の フレーズを編集：`, phrase);
          if (edited === null) return;
          const trimmed = edited.trim();
          const list = (state.customPhrases[state.editorKey] || []).slice();
          if (!trimmed) {
            list.splice(idx, 1);
          } else {
            list[idx] = trimmed;
          }
          const deduped = [];
          const seenNorm = new Set();
          list.forEach((item) => {
            const n = normalizeText(item);
            if (n && !seenNorm.has(n)) {
              seenNorm.add(n);
              deduped.push(item);
            }
          });
          if (deduped.length === 0) {
            delete state.customPhrases[state.editorKey];
          } else {
            state.customPhrases[state.editorKey] = deduped;
          }
          saveCustomPhrasesToStorage();
          renderPhraseEditor();
          playPop();
        });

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

        chip.appendChild(editBtn);
        chip.appendChild(delBtn);
        detailCustomChips.appendChild(chip);
      });
    }

    // Sync Whisper initial_prompt & microphone threshold controls
    updateThresholdCalibrationUI();
    if (chkAiUsePrompt) {
      chkAiUsePrompt.checked = Boolean(state.whisperPromptEnabled);
    }
    if (inputAiPromptPrefix && document.activeElement !== inputAiPromptPrefix) {
      inputAiPromptPrefix.value = state.whisperPromptPrefix;
    }
    if (aiPromptPreviewText) {
      if (!state.whisperPromptEnabled) {
        aiPromptPreviewText.textContent = '（OFF：initial_prompt なしで認識中）';
      } else {
        const spec = buildKukuInitialPromptSpec({
          mode: 'teacher',
          editorDan: state.editorDan,
          editorKey: state.editorKey,
        });
        aiPromptPreviewText.textContent = spec.fullText;
      }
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

  function renderAiTeacherLog() {
    if (!aiLogList || !aiLogCount) return;
    aiLogCount.textContent = String(state.aiTeacherLog.length);
    aiLogList.innerHTML = '';

    if (state.aiTeacherLog.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'chip-empty';
      empty.textContent = 'まだ記録がありません（発音テストで誤認識を追加するとここに溜まります）';
      aiLogList.appendChild(empty);
      return;
    }

    state.aiTeacherLog.forEach((logItem, idx) => {
      const chip = document.createElement('span');
      chip.className = 'phrase-chip custom-chip';
      chip.textContent = `${logItem.a}×${logItem.b}(${logItem.answer}):「${logItem.heard}」`;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'chip-delete-btn';
      delBtn.setAttribute('aria-label', 'ログから削除');
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        state.aiTeacherLog.splice(idx, 1);
        saveAiTeacherLogToStorage();
        renderAiTeacherLog();
        playPop();
      });

      chip.appendChild(delBtn);
      aiLogList.appendChild(chip);
    });
  }

  function handleAiTeacherResult(heardText, options = {}) {
    const { preserveContinuous = false } = options;
    stopVoiceListening();
    if (aiListenStatus && !preserveContinuous) {
      aiListenStatus.textContent = '1回テスト';
    }
    const clean = String(heardText || '').trim();
    state.aiLastHeard = clean;
    if (aiAddFeedback && !preserveContinuous) aiAddFeedback.classList.add('hidden');

    if (!clean) {
      aiHeardText.textContent = '（ききとれませんでした）';
      aiJudgeBadge.classList.add('hidden');
      btnAiAddHeard.disabled = true;
      if (!preserveContinuous) playPop();
      return;
    }

    aiHeardText.textContent = `「${clean}」`;
    const entry = getEntryForKey(state.editorKey);
    const result = judgeKukuUtterance(entry.a, entry.b, clean);

    aiJudgeBadge.classList.remove('hidden', 'is-correct', 'is-wrong');
    aiJudgeBadge.classList.add(result.correct ? 'is-correct' : 'is-wrong');
    aiJudgeBadge.textContent = result.correct
      ? `⭕ いまの判定：せいかい（${result.reason}）`
      : `❌ いまの判定：まちがい（${result.reason}）`;

    btnAiAddHeard.disabled = false;
    if (!preserveContinuous) {
      if (result.correct) {
        playChime();
      } else {
        playTone(260, 0.16, 'triangle', 0.14);
      }
    }
  }

  /** Detect collisions against other multiplication facts or other numeric answers. */
  function findCollidingFact(targetKey, phrase) {
    const entry = getEntryForKey(targetKey);
    const normNew = normalizeText(phrase);
    if (!normNew) return null;

    if (state.dictionary && state.dictionary.entries) {
      for (const [otherKey, otherEntry] of Object.entries(state.dictionary.entries)) {
        if (otherKey === targetKey) continue;
        const otherCandidates = [
          ...(otherEntry.phrases || []),
          ...(state.customPhrases[otherKey] || []),
        ];
        if (otherCandidates.some((c) => normalizeText(c) === normNew)) {
          return {
            message: `別の式（${otherEntry.a}×${otherEntry.b}＝${otherEntry.answer}）のフレーズと一致`,
          };
        }
      }
    }

    if (/^\d+$/.test(normNew) && Number(normNew) !== entry.answer) {
      return {
        message: `別の答え「${normNew}」の数字と一致`,
      };
    }

    return null;
  }

  /** Persist a verified phrase into customPhrases and the AI Teacher log. */
  function commitAiTeacherPhrase(targetKey, phrase) {
    const entry = getEntryForKey(targetKey);
    const normNew = normalizeText(phrase);

    const existing = state.customPhrases[targetKey] || [];
    if (!existing.some((p) => normalizeText(p) === normNew)) {
      state.customPhrases[targetKey] = [...existing, phrase];
      saveCustomPhrasesToStorage();
    }

    const alreadyLogged = state.aiTeacherLog.some(
      (item) => item.key === targetKey && normalizeText(item.heard) === normNew
    );
    if (!alreadyLogged) {
      state.aiTeacherLog.push({
        key: targetKey,
        a: entry.a,
        b: entry.b,
        answer: entry.answer,
        heard: phrase,
        createdAt: new Date().toISOString(),
      });
      saveAiTeacherLogToStorage();
    }
  }

  function registerAiTeacherPhrase() {
    const phrase = String(state.aiLastHeard || '').trim();
    if (!phrase) return;

    const entry = getEntryForKey(state.editorKey);
    if (isWhisperNoiseHallucination(phrase)) {
      if (!confirm(`「${phrase}」は ざつおん由来の誤認識の可能性が高いです。本当に「${entry.a}×${entry.b}」に追加しますか？`)) {
        return;
      }
    }

    const collision = findCollidingFact(state.editorKey, phrase);
    if (collision) {
      if (!confirm(`「${phrase}」は ${collision.message} しています。本当に追加しますか？`)) {
        return;
      }
    }

    commitAiTeacherPhrase(state.editorKey, phrase);
    renderPhraseEditor();
    handleAiTeacherResult(phrase);
    if (aiAddFeedback) {
      aiAddFeedback.textContent = `✅「${phrase}」を追加しました（今から正解になります）`;
      aiAddFeedback.classList.remove('hidden');
    }
    playSuccess();
  }

  function stopAiContinuousMode(summaryMessage = '') {
    state.aiContinuousActive = false;
    state.aiContinuousRunId += 1;
    if (state.aiContinuousTimer) {
      clearTimeout(state.aiContinuousTimer);
      state.aiContinuousTimer = null;
    }
    if (btnAiContinuous) {
      btnAiContinuous.classList.remove('continuous-active', 'ready-go');
    }
    if (aiContinuousStatus) {
      aiContinuousStatus.textContent = '連続で自動登録';
    }
    if (summaryMessage && aiAddFeedback) {
      aiAddFeedback.textContent = summaryMessage;
      aiAddFeedback.classList.remove('hidden');
    }
  }

  const MAX_AI_CONTINUOUS_ROUNDS = 10;

  function scheduleNextAiContinuousRound(runId, delayMs = 600) {
    if (!state.aiContinuousActive || state.aiContinuousRunId !== runId) return;
    if (state.aiContinuousTimer) clearTimeout(state.aiContinuousTimer);
    state.aiContinuousTimer = setTimeout(() => {
      state.aiContinuousTimer = null;
      runAiContinuousRound(runId);
    }, delayMs);
  }

  function handleAiContinuousCaptured(heardText, runId) {
    if (!state.aiContinuousActive || state.aiContinuousRunId !== runId) return;
    const clean = String(heardText || '').trim();
    handleAiTeacherResult(clean, { preserveContinuous: true });

    if (!clean) {
      if (aiAddFeedback) {
        aiAddFeedback.textContent = 'こえが きこえませんでした。続けて はなしてください…';
        aiAddFeedback.classList.remove('hidden');
      }
      playPop();
      scheduleNextAiContinuousRound(runId, 500);
      return;
    }

    const entry = getEntryForKey(state.editorKey);
    const norm = normalizeText(clean);

    if (isWhisperNoiseHallucination(clean)) {
      if (aiAddFeedback) {
        aiAddFeedback.textContent = `🔇 くりかえし・ざつおん「${clean}」のため自動スキップ（もう一度どうぞ）`;
        aiAddFeedback.classList.remove('hidden');
      }
      playPop();
      scheduleNextAiContinuousRound(runId, 550);
      return;
    }

    if (norm.length > 16) {
      if (aiAddFeedback) {
        aiAddFeedback.textContent = `⚠️ 長すぎる認識「${clean}」は自動スキップ（手動追加は可）`;
        aiAddFeedback.classList.remove('hidden');
      }
      playPop();
      scheduleNextAiContinuousRound(runId, 550);
      return;
    }

    const collision = findCollidingFact(state.editorKey, clean);
    if (collision) {
      if (aiAddFeedback) {
        aiAddFeedback.textContent = `⚠️ ${collision.message} のためスキップ（手動追加は可）`;
        aiAddFeedback.classList.remove('hidden');
      }
      playTone(260, 0.16, 'triangle', 0.14);
      scheduleNextAiContinuousRound(runId, 650);
      return;
    }

    const existingJudge = judgeKukuUtterance(entry.a, entry.b, clean);
    if (existingJudge.correct) {
      if (aiAddFeedback) {
        aiAddFeedback.textContent = `⭕「${clean}」は すでに正解のためスキップ（次の発音へ）`;
        aiAddFeedback.classList.remove('hidden');
      }
      playChime();
      scheduleNextAiContinuousRound(runId, 500);
      return;
    }

    commitAiTeacherPhrase(state.editorKey, clean);
    state.aiContinuousAddedCount += 1;
    renderPhraseEditor();
    handleAiTeacherResult(clean, { preserveContinuous: true });
    if (aiAddFeedback) {
      aiAddFeedback.textContent = `✅「${clean}」を 自動追加！（今回 ${state.aiContinuousAddedCount} 件追加）`;
      aiAddFeedback.classList.remove('hidden');
    }
    playSuccess();
    scheduleNextAiContinuousRound(runId, 650);
  }

  function runAiContinuousRound(runId) {
    if (
      !state.aiContinuousActive ||
      state.aiContinuousRunId !== runId ||
      !screens.phrases.classList.contains('active') ||
      state.teacherTab !== 'ai'
    ) {
      stopAiContinuousMode();
      return;
    }

    if (state.aiContinuousCount >= MAX_AI_CONTINUOUS_ROUNDS) {
      const added = state.aiContinuousAddedCount;
      stopAiContinuousMode(`🔁 ${MAX_AI_CONTINUOUS_ROUNDS}回収録したため 連続登録を終了しました（今回 ${added} 件追加）`);
      playChime();
      return;
    }

    state.aiContinuousCount += 1;
    const round = state.aiContinuousCount;
    if (btnAiContinuous) btnAiContinuous.classList.add('continuous-active');

    runWhisperVadCapture({
      targetBtn: btnAiContinuous,
      statusEl: aiContinuousStatus,
      meterEl: aiMeterFill,
      readyText: `はいどうぞ！（${round}かいめ / タップで終了）`,
      idleRetryText: '無音のため 連続登録を終了しました',
      idleTimeoutMs: 6500,
      getPromptSpec: () =>
        buildKukuInitialPromptSpec({
          mode: 'teacher',
          editorDan: state.editorDan,
          editorKey: state.editorKey,
        }),
      onIdleTimeout: () => {
        if (!state.aiContinuousActive || state.aiContinuousRunId !== runId) return;
        const added = state.aiContinuousAddedCount;
        stopAiContinuousMode(`🔁 連続登録を終了しました（${round}かいめ無音・今回 ${added} 件追加）`);
        playPop();
      },
      onCaptureError: () => {
        if (!state.aiContinuousActive || state.aiContinuousRunId !== runId) return;
        stopAiContinuousMode();
      },
      isStillActive: () =>
        state.aiContinuousActive &&
        state.aiContinuousRunId === runId &&
        screens.phrases.classList.contains('active') &&
        state.teacherTab === 'ai',
      onTranscribed: (text) => handleAiContinuousCaptured(text, runId),
    });
  }

  async function copyAiTeacherReport() {
    if (state.aiTeacherLog.length === 0) {
      aiCopyStatus.textContent = 'まだログがありません。誤認識を追加してからコピーしてね。';
      aiCopyStatus.classList.remove('hidden');
      playPop();
      return;
    }

    const lines = [
      '【おんせい九九！ AI教師モード 誤認識レポート】',
      `アプリ版: v${APP_VERSION}`,
      `件数: ${state.aiTeacherLog.length}件`,
      '',
    ];
    const grouped = {};
    state.aiTeacherLog.forEach((item) => {
      lines.push(`・${item.a}×${item.b} (=${item.answer}): 「${item.heard}」`);
      if (!grouped[item.key]) grouped[item.key] = [];
      if (!grouped[item.key].includes(item.heard)) grouped[item.key].push(item.heard);
    });
    lines.push('');
    lines.push('```json');
    lines.push(JSON.stringify(grouped, null, 2));
    lines.push('```');
    const reportText = lines.join('\n');

    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(reportText);
        copied = true;
      }
    } catch (_) {}

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = reportText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        ta.remove();
      } catch (_) {}
    }

    aiCopyStatus.textContent = copied
      ? '✅ コピーしました！そのまま AntiGravity チャットに貼り付けてください。'
      : 'コピーに失敗しました（「📤 JSONかきだし」でファイル保存できます）。';
    aiCopyStatus.classList.remove('hidden');
    playChime();
  }

  function downloadJsonFile(filename, dataObj) {
    const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function buildAiReportFilename() {
    const now = new Date();
    const pad2 = (n) => String(n).padStart(2, '0');
    const stamp =
      `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}` +
      `-${pad2(now.getHours())}${pad2(now.getMinutes())}`;
    return `kuku-ai-teacher-report-${stamp}.json`;
  }

  function downloadAiTeacherReportJson() {
    const hasCustom = Object.keys(state.customPhrases || {}).length > 0;
    if (state.aiTeacherLog.length === 0 && !hasCustom) {
      aiCopyStatus.textContent = 'まだ記録がありません。発音テストを追加してから保存してね。';
      aiCopyStatus.classList.remove('hidden');
      playPop();
      return;
    }

    const grouped = {};
    state.aiTeacherLog.forEach((item) => {
      if (!grouped[item.key]) grouped[item.key] = [];
      if (!grouped[item.key].includes(item.heard)) grouped[item.key].push(item.heard);
    });

    const filename = buildAiReportFilename();
    const payload = {
      format: 'onseikuku-ai-teacher-report-v1',
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      promptHint: 'このJSONファイルをAntiGravityに渡し、kuku-pronunciation.json / kuku-pronunciation-data.js の正解ゆらぎへ反映してください。',
      logCount: state.aiTeacherLog.length,
      groupedLogPhrases: grouped,
      customPhrases: state.customPhrases,
      logs: state.aiTeacherLog,
    };

    downloadJsonFile(filename, payload);
    aiCopyStatus.textContent = `💾「${filename}」を保存しました！iCloud／OneDrive等からPCへ送れます。`;
    aiCopyStatus.classList.remove('hidden');
    playChime();
  }

  function openPhraseEditor() {
    clearTimers();
    state.teacherUnlocked = true;
    state.aiLastHeard = '';
    if (aiCopyStatus) aiCopyStatus.classList.add('hidden');
    if (aiAddFeedback) aiAddFeedback.classList.add('hidden');
    if (aiJudgeBadge) aiJudgeBadge.classList.add('hidden');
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

    downloadJsonFile('kuku-pronunciation.json', payload);
    playChime();
  }

  function handleImportJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (
          parsed &&
          (parsed.format === 'onseikuku-ai-teacher-report-v1' ||
            parsed.format === 'flashkuku-ai-teacher-report-v1')
        ) {
          const mergedCustom = { ...(state.customPhrases || {}) };
          const incoming = parsed.customPhrases || parsed.groupedLogPhrases || {};
          for (const [key, list] of Object.entries(incoming)) {
            if (!Array.isArray(list)) continue;
            mergedCustom[key] = Array.from(new Set([...(mergedCustom[key] || []), ...list]));
          }
          state.customPhrases = mergedCustom;
          saveCustomPhrasesToStorage();
          renderPhraseEditor();
          playChime();
          return;
        }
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

  // Teacher Password Gate & Phrase Editor Event Listeners
  function openTeacherAuthModal() {
    teacherAuthError.classList.add('hidden');
    inputTeacherPw.value = '';
    teacherAuthModal.classList.remove('hidden');
    setTimeout(() => inputTeacherPw.focus(), 40);
    playPop();
  }

  function closeTeacherAuthModal() {
    teacherAuthModal.classList.add('hidden');
  }

  formTeacherAuth.addEventListener('submit', (e) => {
    e.preventDefault();
    if (inputTeacherPw.value.trim() === TEACHER_PASSWORD) {
      closeTeacherAuthModal();
      openPhraseEditor();
    } else {
      teacherAuthError.classList.remove('hidden');
      playTone(220, 0.18, 'triangle', 0.14);
      inputTeacherPw.select();
    }
  });

  btnTeacherCancel.addEventListener('click', () => {
    closeTeacherAuthModal();
    playPop();
  });

  btnOpenPhrases.addEventListener('click', openTeacherAuthModal);
  btnPhrasesBack.addEventListener('click', () => {
    cancelAiSingleListen();
    stopAiContinuousMode();
    goHome();
    playPop();
  });

  teacherTabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      cancelAiSingleListen();
      stopAiContinuousMode();
      stopVoiceListening();
      state.teacherTab = btn.dataset.teacherTab;
      if (state.teacherTab === 'ai') {
        initPersistentMicrophoneSync();
        ensureWhisperPipeline();
      } else {
        stopAiMicMonitor();
      }
      renderPhraseEditor();
      playPop();
    });
  });

  if (btnAiPrev) {
    btnAiPrev.addEventListener('click', () => {
      cancelAiSingleListen();
      stopAiContinuousMode();
      stopVoiceListening();
      const [a, b] = state.editorKey.split('x').map(Number);
      if (b > 1) {
        state.editorKey = `${a}x${b - 1}`;
      } else if (a > 1) {
        state.editorDan = a - 1;
        state.editorKey = `${a - 1}x9`;
      }
      state.aiLastHeard = '';
      if (aiJudgeBadge) aiJudgeBadge.classList.add('hidden');
      if (aiAddFeedback) aiAddFeedback.classList.add('hidden');
      renderPhraseEditor();
      playPop();
    });
  }

  if (btnAiNext) {
    btnAiNext.addEventListener('click', () => {
      cancelAiSingleListen();
      stopAiContinuousMode();
      stopVoiceListening();
      const [a, b] = state.editorKey.split('x').map(Number);
      if (b < 9) {
        state.editorKey = `${a}x${b + 1}`;
      } else if (a < 9) {
        state.editorDan = a + 1;
        state.editorKey = `${a + 1}x1`;
      }
      state.aiLastHeard = '';
      if (aiJudgeBadge) aiJudgeBadge.classList.add('hidden');
      if (aiAddFeedback) aiAddFeedback.classList.add('hidden');
      renderPhraseEditor();
      playPop();
    });
  }

  if (btnAiListen) {
    btnAiListen.addEventListener('click', () => {
      if (!screens.phrases.classList.contains('active') || state.teacherTab !== 'ai') return;
      if (state.aiContinuousActive) {
        stopAiContinuousMode();
        stopVoiceListening();
      }
      if (state.isListening) {
        if (typeof state.vadForceFinish === 'function') {
          state.vadForceFinish();
        } else {
          cancelAiSingleListen();
          stopVoiceListening();
        }
        return;
      }
      const runId = ++state.aiListenRunId;
      runWhisperVadCapture({
        targetBtn: btnAiListen,
        statusEl: aiListenStatus,
        meterEl: aiMeterFill,
        readyText: 'はいどうぞ！ 発音してください',
        idleRetryText: 'こえが きこえませんでした。おして もういちど',
        getPromptSpec: () =>
          buildKukuInitialPromptSpec({
            mode: 'teacher',
            editorDan: state.editorDan,
            editorKey: state.editorKey,
          }),
        isStillActive: () =>
          screens.phrases.classList.contains('active') &&
          state.teacherTab === 'ai' &&
          state.aiListenRunId === runId &&
          !state.aiContinuousActive,
        onTranscribed: (text) => handleAiTeacherResult(text),
      });
    });
  }

  if (btnAiContinuous) {
    btnAiContinuous.addEventListener('click', () => {
      if (!screens.phrases.classList.contains('active') || state.teacherTab !== 'ai') return;
      if (state.aiContinuousActive) {
        const added = state.aiContinuousAddedCount;
        const ran = state.aiContinuousCount;
        stopAiContinuousMode(`🔁 連続登録を終了しました（${ran}回収録・今回 ${added} 件追加）`);
        stopVoiceListening();
        playPop();
        return;
      }
      cancelAiSingleListen();
      stopVoiceListening();
      if (aiListenStatus) aiListenStatus.textContent = '1回テスト';
      if (aiAddFeedback) aiAddFeedback.classList.add('hidden');
      state.aiContinuousActive = true;
      state.aiContinuousCount = 0;
      state.aiContinuousAddedCount = 0;
      state.aiContinuousRunId += 1;
      runAiContinuousRound(state.aiContinuousRunId);
    });
  }

  if (formAiManual) {
    formAiManual.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = inputAiManual.value.trim();
      if (!val) return;
      inputAiManual.value = '';
      handleAiTeacherResult(val);
    });
  }

  if (btnAiAddHeard) {
    btnAiAddHeard.addEventListener('click', registerAiTeacherPhrase);
  }
  if (btnAiCopyReport) {
    btnAiCopyReport.addEventListener('click', copyAiTeacherReport);
  }
  if (btnAiDownloadJson) {
    btnAiDownloadJson.addEventListener('click', downloadAiTeacherReportJson);
  }
  if (chkAiUsePrompt) {
    chkAiUsePrompt.addEventListener('change', () => {
      state.whisperPromptEnabled = Boolean(chkAiUsePrompt.checked);
      saveWhisperPromptSettings();
      renderPhraseEditor();
      playPop();
    });
  }
  if (inputAiPromptPrefix) {
    inputAiPromptPrefix.addEventListener('input', () => {
      const val = normalizeHiraganaPrompt(inputAiPromptPrefix.value);
      state.whisperPromptPrefix = val || DEFAULT_WHISPER_PROMPT_PREFIX;
      saveWhisperPromptSettings();
      if (aiPromptPreviewText) {
        if (!state.whisperPromptEnabled) {
          aiPromptPreviewText.textContent = '（OFF：initial_prompt なしで認識中）';
        } else {
          const spec = buildKukuInitialPromptSpec({
            mode: 'teacher',
            editorDan: state.editorDan,
            editorKey: state.editorKey,
          });
          aiPromptPreviewText.textContent = spec.fullText;
        }
      }
    });
  }
  if (btnAiResetPrompt) {
    btnAiResetPrompt.addEventListener('click', () => {
      state.whisperPromptEnabled = true;
      state.whisperPromptPrefix = DEFAULT_WHISPER_PROMPT_PREFIX;
      saveWhisperPromptSettings();
      if (inputAiPromptPrefix) inputAiPromptPrefix.value = DEFAULT_WHISPER_PROMPT_PREFIX;
      renderPhraseEditor();
      playPop();
    });
  }

  if (btnAiMicMonitor) {
    btnAiMicMonitor.addEventListener('click', () => {
      toggleAiMicMonitor();
      playPop();
    });
  }
  if (inputVadThreshold) {
    inputVadThreshold.addEventListener('input', () => {
      const val = Number(inputVadThreshold.value);
      if (Number.isFinite(val)) {
        state.vadRmsThreshold = val;
        saveVoiceSensitivity();
        updateThresholdCalibrationUI();
      }
    });
  }
  if (btnResetThreshold) {
    btnResetThreshold.addEventListener('click', () => {
      state.vadRmsThreshold = DEFAULT_VAD_SILENCE_THRESHOLD;
      saveVoiceSensitivity();
      updateThresholdCalibrationUI();
      playPop();
    });
  }

  if (btnAiClearLog) {
    btnAiClearLog.addEventListener('click', () => {
      if (state.aiTeacherLog.length === 0) return;
      if (confirm('AI教師モードの記録ログをクリアしますか？（追加済みのフレーズは残ります）')) {
        state.aiTeacherLog = [];
        saveAiTeacherLogToStorage();
        if (aiCopyStatus) aiCopyStatus.classList.add('hidden');
        renderAiTeacherLog();
        playPop();
      }
    });
  }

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
  initPwaAndFullscreen();
  setupTabletLocks();
  syncOrientation();
  initDictionary();
  updateSoundUI();
  renderSetup();
})();
