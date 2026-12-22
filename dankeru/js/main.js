/**
 * だんける (Dunkel) - メインUIコントローラ
 *
 * - チュートリアルモード（全10章＋答え合わせ＋Just-in-Time解説＋進捗保存）
 * - 自由制作モード（白紙＋サンプル活用＋0/1始まり切替）
 * - iPad Safari 横向き最適化 / ピンチ・画面スクロール完全抑止 / 厳格キャッシュ無効化
 */

import { tokenize } from './engine/lexer.js?v=20261222-02';
import { parse } from './engine/parser.js?v=20261222-02';
import { createInterpreter } from './engine/interpreter.js?v=20261222-02';
import { DnclError } from './engine/errors.js?v=20261222-02';
import { GraphicsEngine } from './graphics.js?v=20261222-02';
import { getSamples } from './samples.js?v=20261222-02';
import { TUTORIAL_CHAPTERS } from './tutorials.js?v=20261222-02';
import { evaluateChapter } from './evaluator.js?v=20261222-02';
import { MANUAL_CATEGORIES, MANUAL_ENTRIES, COLOR_REFERENCE } from './manual-data.js?v=20261222-02';

// ---- LocalStorage キー ----
const LS_BUILD = 'dunkel_app_build';
const LS_CLEARED = 'dunkel_cleared_chapters';
const LS_SAVED_CODES = 'dunkel_saved_codes';
const LS_LAST_FREE = 'dunkel_last_free_mode';
const LS_LAST_TUTORIAL = 'dunkel_last_tutorial_chapter';
const LS_FREE_BASE = 'dunkel_free_index_base';
const LS_GFX_MODE = 'dunkel_gfx_display_mode';
const LS_MANUAL_FAVS = 'dunkel_manual_favorites';

// ---- DOM 参照 ----
const codeEditor = document.getElementById('code-editor');
const editorBackdrop = document.getElementById('editor-backdrop');
const lineNumbersEl = document.getElementById('line-numbers');
const helperBar = document.getElementById('helper-bar');

const modeSelect = document.getElementById('mode-select');
const modeIcon = document.getElementById('mode-icon');
const btnGuide = document.getElementById('btn-guide');
const editorPaneTitle = document.getElementById('editor-pane-title');
const indexModeBadge = document.getElementById('index-mode-badge');
const tutorialProgressBadge = document.getElementById('tutorial-progress-badge');
const stepIndicator = document.getElementById('step-indicator');

const missionCard = document.getElementById('mission-card');
const missionTitle = document.getElementById('mission-title');
const missionClearedPill = document.getElementById('mission-cleared-pill');
const missionSummary = document.getElementById('mission-summary');
const missionExpectedChip = document.getElementById('mission-expected-chip');
const missionBody = document.getElementById('mission-body');
const btnMissionGuide = document.getElementById('btn-mission-guide');
const btnMissionHints = document.getElementById('btn-mission-hints');
const btnMissionReset = document.getElementById('btn-mission-reset');
const btnMissionToggle = document.getElementById('btn-mission-toggle');

const btnRun = document.getElementById('btn-run');
const btnRunLabel = document.getElementById('btn-run-label');
const btnCheck = document.getElementById('btn-check');
const btnModeToggle = document.getElementById('btn-mode-toggle');
const btnModeToggleLabel = document.getElementById('btn-mode-toggle-label');
const btnStep = document.getElementById('btn-step');
const btnStop = document.getElementById('btn-stop');
const btnClear = document.getElementById('btn-clear');
const btnClearOutput = document.getElementById('btn-clear-output');

const fileActions = document.getElementById('file-actions');
const btnSaveJson = document.getElementById('btn-save-json');
const btnLoadJson = document.getElementById('btn-load-json');
const fileLoadInput = document.getElementById('file-load-input');

const btnFullscreen = document.getElementById('btn-fullscreen');
const btnInstallPwa = document.getElementById('btn-install-pwa');
const btnSettings = document.getElementById('btn-settings');

const consoleOutput = document.getElementById('console-output');
const consoleInputBar = document.getElementById('console-input-bar');
const consoleInputPrompt = document.getElementById('console-input-prompt');
const consoleInputField = document.getElementById('console-input-field');
const btnConsoleInputSend = document.getElementById('btn-console-input-send');
const btnToggleKeypad = document.getElementById('btn-toggle-keypad');
const virtualKeypad = document.getElementById('virtual-keypad');

const btnViewConsole = document.getElementById('btn-view-console');
const btnViewGraphic = document.getElementById('btn-view-graphic');
const btnOpenGfxWindow = document.getElementById('btn-open-gfx-window');
const btnUndockGfx = document.getElementById('btn-undock-gfx');
const graphicDockHost = document.getElementById('graphic-dock-host');
const consoleKeypadHost = document.getElementById('console-keypad-host');

const graphicWindow = document.getElementById('graphic-window');
const graphicWinTitlebar = document.getElementById('graphic-win-titlebar');
const graphicWinBody = document.getElementById('graphic-win-body');
const graphicWinResize = document.getElementById('graphic-win-resize');
const btnGfxKeypad = document.getElementById('btn-gfx-keypad');
const btnGfxSize = document.getElementById('btn-gfx-size');
const btnGfxDock = document.getElementById('btn-gfx-dock');
const btnGfxMinimize = document.getElementById('btn-gfx-minimize');
const btnGfxClose = document.getElementById('btn-gfx-close');
const graphicMinBar = document.getElementById('graphic-min-bar');
const btnGfxRestore = document.getElementById('btn-gfx-restore');
const btnGfxMinClose = document.getElementById('btn-gfx-min-close');

const btnUploadImage = document.getElementById('btn-upload-image');
const imageUploadInput = document.getElementById('image-upload-input');
const graphicStage = document.getElementById('graphic-stage');
const graphicCanvasWrap = document.querySelector('.graphic-canvas-wrap');
const graphicCanvas = document.getElementById('graphic-canvas');
const graphicChipsList = document.getElementById('graphic-chips-list');

const dunkelCard = document.getElementById('dunkel-card');
const dunkelMsg = document.getElementById('dunkel-msg');
const dunkelHint = document.getElementById('dunkel-hint');
const dunkelJumpHint = document.getElementById('dunkel-jump-hint');
const dunkelActions = document.getElementById('dunkel-actions');
const btnDunkelGuide = document.getElementById('btn-dunkel-guide');
const btnDunkelManual = document.getElementById('btn-dunkel-manual');
const btnNextChapter = document.getElementById('btn-next-chapter');

// オンラインマニュアル
const btnManual = document.getElementById('btn-manual');
const btnCloseManual = document.getElementById('btn-close-manual');
const manualCount = document.getElementById('manual-count');
const manualSearchInput = document.getElementById('manual-search-input');
const btnManualSearchClear = document.getElementById('btn-manual-search-clear');
const manualContent = document.getElementById('manual-content');
const manualIndexRail = document.getElementById('manual-index-rail');
const trySampleModal = document.getElementById('try-sample-modal');
const trySampleName = document.getElementById('try-sample-name');
const btnTryCancel = document.getElementById('btn-try-cancel');
const btnTryOk = document.getElementById('btn-try-ok');

const watchTbody = document.getElementById('watch-tbody');
const watchCount = document.getElementById('watch-count');

const workspace = document.getElementById('workspace');
const mobileTabs = document.getElementById('mobile-tabs');
const badgeOutput = document.getElementById('badge-output');
const badgeWatch = document.getElementById('badge-watch');
const mobileStatusBar = document.getElementById('mobile-status-bar');
const mobileStatusText = document.getElementById('mobile-status-text');

// 解説モーダル
const guideModal = document.getElementById('guide-modal');
const guideThemePill = document.getElementById('guide-theme-pill');
const guideModalTitle = document.getElementById('guide-modal-title');
const guideGoal = document.getElementById('guide-goal');
const guideObjectives = document.getElementById('guide-objectives');
const guideExplanation = document.getElementById('guide-explanation');
const guideAnalogy = document.getElementById('guide-analogy');
const guideExampleCode = document.getElementById('guide-example-code');
const guidePitfall = document.getElementById('guide-pitfall');
const btnCloseGuide = document.getElementById('btn-close-guide');
const btnGuideUnderstand = document.getElementById('btn-guide-understand');

// ヒント・解答モーダル
const hintsModal = document.getElementById('hints-modal');
const btnCloseHints = document.getElementById('btn-close-hints');
const hintsMissionPrompt = document.getElementById('hints-mission-prompt');
const hintsExpectedOutput = document.getElementById('hints-expected-output');
const btnRevealHint1 = document.getElementById('btn-reveal-hint1');
const panelHint1 = document.getElementById('panel-hint1');
const btnRevealHint2 = document.getElementById('btn-reveal-hint2');
const panelHint2 = document.getElementById('panel-hint2');
const btnRevealAnswer = document.getElementById('btn-reveal-answer');
const panelAnswer = document.getElementById('panel-answer');
const answerCodePreview = document.getElementById('answer-code-preview');
const btnApplyAnswer = document.getElementById('btn-apply-answer');

// 保存モーダル
const saveModal = document.getElementById('save-modal');
const btnCloseSave = document.getElementById('btn-close-save');
const saveTitleInput = document.getElementById('save-title-input');
const saveMetaInfo = document.getElementById('save-meta-info');
const btnSaveCancel = document.getElementById('btn-save-cancel');
const btnSaveDownload = document.getElementById('btn-save-download');

// 設定・確認・iOSガイドモーダル
const settingsModal = document.getElementById('settings-modal');
const btnCloseSettings = document.getElementById('btn-close-settings');
const btnModalFullscreen = document.getElementById('btn-modal-fullscreen');
const btnModalInstall = document.getElementById('btn-modal-install');
const btnForceRefresh = document.getElementById('btn-force-refresh');
const btnResetProgress = document.getElementById('btn-reset-progress');
const progressSummaryText = document.getElementById('progress-summary-text');
const indexSettingDesc = document.getElementById('index-setting-desc');
const appVersionText = document.getElementById('app-version-text');
const indexSegButtons = document.querySelectorAll('.seg-btn[data-index-base]');

const confirmModal = document.getElementById('confirm-modal');
const btnConfirmCancel = document.getElementById('btn-confirm-cancel');
const btnConfirmOk = document.getElementById('btn-confirm-ok');

const iosFsModal = document.getElementById('ios-fs-modal');
const btnCloseIosFs = document.getElementById('btn-close-ios-fs');
const btnIosFsOk = document.getElementById('btn-ios-fs-ok');

// ---- アプリ状態 ----
let freeIndexBase = 0;
let currentModeValue = 'free:blank';
let lastFreeMode = 'free:blank';
let lastTutorialChapter = 'ch01';
let lastLoadedTitle = '';
let clearedChapters = new Set();

// オンラインマニュアル状態
let isManualMode = false;
let activeManualCategory = 'basic';
let manualSearchQuery = '';
let manualFavorites = new Set(loadStorageJson(LS_MANUAL_FAVS, []));
let lastSyncedCursorLine = -1;
let pendingManualTarget = null;
let pendingTryEntry = null;
let highlightClearTimer = null;
let savedCodes = {};
let consecutiveFails = 0;

let stepGenerator = null;
let currentHighlightLine = null;
let errorHighlightLine = null;
let lastOutputCount = 0;
let deferredInstallPrompt = null;
let swRegistration = null;

// 非同期実行・対話入力・キー入力状態
let activeRunId = 0;
let pendingTimerId = null;
let pendingInputResolve = null;
let pendingStepInputValue = undefined;
let isWaitingStepInput = false;
const keyQueue = [];
let vkeyHoldInterval = null;

let currentOutputView = 'console';
let userHidKeypad = false;
let gfxDisplayMode = loadStorageJson(LS_GFX_MODE, 'window') === 'dock' ? 'dock' : 'window';
let gfxWindowOpen = false;
let gfxWindowMinimized = false;
let gfxWindowSize = 'std';
let gfxWindowRect = null;
const gfxEngine = new GraphicsEngine(graphicCanvas, {
  onActivated: () => {
    if (gfxDisplayMode === 'dock') {
      switchOutputView('graphic');
      if (isMobileTabLayout()) {
        switchMobileTab('output');
      }
    } else {
      openGraphicWindow();
    }
  },
});

// ==========================================================================
// 0. ストレージ & モード判定ヘルパー
// ==========================================================================

function loadStorageJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorageJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // プライベートブラウズ等で拒否された場合は無視
  }
}

function isTutorialMode() {
  return TUTORIAL_CHAPTERS.some((ch) => ch.id === currentModeValue);
}

function getCurrentChapter() {
  return TUTORIAL_CHAPTERS.find((ch) => ch.id === currentModeValue) || null;
}

function getEffectiveIndexBase() {
  return isTutorialMode() ? 0 : freeIndexBase;
}

function saveCurrentEditorCode() {
  savedCodes[currentModeValue] = codeEditor.value;
  saveStorageJson(LS_SAVED_CODES, savedCodes);
}

// ==========================================================================
// 1. iPad / スマホ 画面高さ補正 & タッチスクロール・ピンチ完全抑止
// ==========================================================================

function updateAppHeight() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-height', `${Math.floor(h)}px`);
  if (window.scrollY !== 0 || window.scrollX !== 0) {
    window.scrollTo(0, 0);
  }
}

function setupViewportAndTouchGuards() {
  updateAppHeight();
  window.addEventListener('resize', () => {
    updateAppHeight();
    clampGraphicWindowRect();
    fitGraphicCanvasToWrap();
  });
  window.addEventListener('orientationchange', () => {
    setTimeout(updateAppHeight, 120);
    setTimeout(updateAppHeight, 350);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateAppHeight);
    window.visualViewport.addEventListener('scroll', updateAppHeight);
  }

  for (const evName of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(evName, (e) => e.preventDefault(), { passive: false });
  }

  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  let touchStartX = 0;
  let touchStartY = 0;

  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: false }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) {
        e.preventDefault();
        return;
      }

      const scrollEl = e.target.closest('.allow-touch-scroll');
      if (!scrollEl) {
        e.preventDefault();
        return;
      }

      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;

      const canScrollY = scrollEl.scrollHeight > scrollEl.clientHeight;
      const canScrollX = scrollEl.scrollWidth > scrollEl.clientWidth;

      if (!canScrollY && !canScrollX) {
        e.preventDefault();
        return;
      }

      if (scrollEl === helperBar) {
        if (Math.abs(dy) > Math.abs(dx) || !canScrollX) {
          e.preventDefault();
        }
        return;
      }

      if (Math.abs(dy) >= Math.abs(dx)) {
        if (!canScrollY) {
          e.preventDefault();
          return;
        }
        const atTop = scrollEl.scrollTop <= 0 && dy > 0;
        const atBottom =
          scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 1 && dy < 0;
        if (atTop || atBottom) {
          e.preventDefault();
        }
      } else if (!canScrollX) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      if (e.target === codeEditor || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
      const now = Date.now();
      if (now - lastTouchEnd <= 300) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false }
  );
}

// ==========================================================================
// 2. 厳格キャッシュ削除・無効化 & PWA / 全画面
// ==========================================================================

async function purgeAllBrowserCaches() {
  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch {
      // ignore
    }
  }
  if (swRegistration?.active) {
    try {
      swRegistration.active.postMessage({ type: 'PURGE_CACHES' });
    } catch {
      // ignore
    }
  }
}

async function setupCacheControlAndPwa() {
  if ('serviceWorker' in navigator) {
    try {
      swRegistration = await navigator.serviceWorker.register('./sw.js', {
        updateViaCache: 'none',
      });
      await swRegistration.update();
    } catch {
      // ignore
    }
  }

  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const info = await res.json();
      appVersionText.textContent = `v${info.version} (${info.build})`;

      let prevBuild = null;
      try {
        prevBuild = localStorage.getItem(LS_BUILD);
      } catch {
        prevBuild = null;
      }

      if (prevBuild && prevBuild !== info.build) {
        await purgeAllBrowserCaches();
        try {
          localStorage.setItem(LS_BUILD, info.build);
        } catch {
          // ignore
        }
        const url = new URL(window.location.href);
        url.searchParams.set('v', info.build);
        window.location.replace(url.toString());
        return;
      }

      try {
        localStorage.setItem(LS_BUILD, info.build);
      } catch {
        // ignore
      }
    }
  } catch {
    appVersionText.textContent = 'v0.3.0 (オフライン/ローカル)';
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    btnInstallPwa.classList.remove('hidden');
    btnModalInstall.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    btnInstallPwa.classList.add('hidden');
    btnModalInstall.classList.add('hidden');
  });
}

async function triggerPwaInstall() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  btnInstallPwa.classList.add('hidden');
  btnModalInstall.classList.add('hidden');
}

async function toggleFullscreen() {
  const docEl = document.documentElement;
  const isFull =
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement;

  if (isFull) {
    if (document.exitFullscreen) await document.exitFullscreen();
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    return;
  }

  const requestFn =
    docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen;

  const isIos =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (requestFn && !isIos) {
    try {
      await requestFn.call(docEl);
      return;
    } catch {
      // fallback
    }
  }

  closeModal(settingsModal);
  openModal(iosFsModal);
}

async function forceHardRefresh() {
  btnForceRefresh.disabled = true;
  btnForceRefresh.textContent = '🔄 キャッシュを削除中...';
  await purgeAllBrowserCaches();
  if ('serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    } catch {
      // ignore
    }
  }
  const url = new URL(window.location.href);
  url.searchParams.set('nocache', String(Date.now()));
  window.location.replace(url.toString());
}

// ==========================================================================
// 3. エディタ描画・シンタックスハイライト・自動字下げ
// ==========================================================================

const HL_KEYWORDS = new Set([
  'もし',
  'ならば',
  'そうでなくもし',
  'そうでなければ',
  'を',
  'から',
  'まで',
  'ずつ',
  'が',
  '増やしながら繰り返す',
  '減らしながら繰り返す',
  'の間繰り返す',
  '増やしながら',
  '減らしながら',
  'の間',
  '繰り返す',
  '関数',
  'を返す',
  '返す',
  '繰り返すを抜ける',
  'and',
  'or',
  'not',
  'かつ',
  'または',
  'true',
  'false',
  'True',
  'False',
  '真',
  '偽',
]);

const HL_BUILTINS = new Set([
  '表示する',
  '長さ',
  '要素数',
  '整数',
  '実数',
  '文字列',
  '文字',
  '数字',
  '数値',
  '乱数',
  'コンソールを消去する',
  '行桁を指定する',
  '文字の色',
  'コンソールの背景',
  '文字数',
  '左から取り出す',
  '右から取り出す',
  '取り出す',
  '入力する',
  'キー入力',
  '待つ',
  'グラフィックを消去する',
  'グラフィックの背景',
  '描画の色',
  '点を描く',
  '線を描く',
  '四角を描く',
  '四角を塗る',
  '丸を描く',
  '丸を塗る',
  '塗りつぶす',
  'グラフィック文字',
  '画像を読む',
  '画像を表示',
  'スプライト作成',
  'スプライト移動',
  'スプライトサイズ',
  'スプライト表示',
  'スプライト削除',
  'スプライト全消去',
  'スプライトX',
  'スプライトY',
  'スプライトがぶつかった',
]);

const EDITOR_FULLWIDTH_MAP = {
  '　': ' ',
  '（': '(',
  '）': ')',
  '［': '[',
  '］': ']',
  '｛': '{',
  '｝': '}',
  '：': ':',
  '，': ',',
  '、': ',',
  '＝': '=',
  '＋': '+',
  '－': '-',
  '−': '-',
  '＊': '*',
  '／': '/',
  '％': '%',
  '＜': '<',
  '＞': '>',
  '！': '!',
  '．': '.',
};

/**
 * 文字列リテラル・コメントの外側にある全角記号/全角英数字/全角空白・全角引用符を
 * 1文字単位（カーソル位置をずらさない）で半角へ自動変換する
 */
function normalizeEditorOutsideStrings(text) {
  let out = '';
  let quoteMode = null; // null | 'double' | 'single' | 'kagi'
  let inComment = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (ch === '\n' || ch === '\r') {
      quoteMode = null;
      inComment = false;
      out += ch;
      continue;
    }

    if (inComment) {
      out += ch;
      continue;
    }

    if (quoteMode !== null) {
      if (ch === '\\' && i + 1 < text.length) {
        out += ch + text[i + 1];
        i += 1;
        continue;
      }
      if (quoteMode === 'double' && (ch === '"' || ch === '”' || ch === '＂' || ch === '“')) {
        out += '"';
        quoteMode = null;
        continue;
      }
      if (quoteMode === 'single' && (ch === "'" || ch === '’' || ch === '＇' || ch === '‘')) {
        out += "'";
        quoteMode = null;
        continue;
      }
      if (quoteMode === 'kagi' && ch === '」') {
        out += '」';
        quoteMode = null;
        continue;
      }
      out += ch;
      continue;
    }

    // 文字列開始
    if (ch === '"' || ch === '“' || ch === '”' || ch === '＂') {
      out += '"';
      quoteMode = 'double';
      continue;
    }
    if (ch === "'" || ch === '‘' || ch === '’' || ch === '＇') {
      out += "'";
      quoteMode = 'single';
      continue;
    }
    if (ch === '「') {
      out += '「';
      quoteMode = 'kagi';
      continue;
    }

    // コメント開始
    if (ch === '#' || ch === '＃') {
      out += '#';
      inComment = true;
      continue;
    }

    // 全角英数字 ０-９, Ａ-Ｚ, ａ-ｚ
    const code = ch.charCodeAt(0);
    if (code >= 0xff10 && code <= 0xff19) {
      out += String.fromCharCode(code - 0xff10 + 0x30);
      continue;
    }
    if (code >= 0xff21 && code <= 0xff3a) {
      out += String.fromCharCode(code - 0xff21 + 0x41);
      continue;
    }
    if (code >= 0xff41 && code <= 0xff5a) {
      out += String.fromCharCode(code - 0xff41 + 0x61);
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(EDITOR_FULLWIDTH_MAP, ch)) {
      out += EDITOR_FULLWIDTH_MAP[ch];
      continue;
    }

    out += ch;
  }

  return out;
}

let isImeComposing = false;

function isWordOrDigitChar(ch) {
  if (!ch) return false;
  return /[0-9A-Za-z_\u3041-\u309F\u30A0-\u30FF\u4E00-\u9FFFー々ヶヵ]/.test(ch);
}

function isValueEndChar(ch) {
  return isWordOrDigitChar(ch) || ch === ')' || ch === ']' || ch === '"' || ch === "'" || ch === '」';
}

function isExprStartChar(ch) {
  return isWordOrDigitChar(ch) || ch === '(' || ch === '[' || ch === '"' || ch === "'" || ch === '「';
}

function prevNonSpaceInLine(str) {
  for (let k = str.length - 1; k >= 0; k--) {
    const c = str[k];
    if (c === '\n' || c === '\r') return null;
    if (c !== ' ' && c !== '\t') return c;
  }
  return null;
}

function nextNonSpaceInLine(str, startIdx) {
  for (let k = startIdx; k < str.length; k++) {
    const c = str[k];
    if (c === '\n' || c === '\r') return null;
    if (c !== ' ' && c !== '\t') return c;
  }
  return null;
}

const TWO_CHAR_OPS = new Set(['==', '!=', '<>', '<=', '>=', '**']);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '÷', '%', '=', '<', '>', '≠', '≦', '≧', '←']);

/**
 * 文字列リテラル・コメントの外側で、二項演算子の前後およびカンマの後ろに
 * 読みやすい半角スペースを自動補完する（カーソル位置を正確に追従）
 */
function formatOperatorSpacingOutsideStrings(text, selStart, selEnd) {
  const n = text.length;
  const posMap = new Array(n + 1);
  let out = '';
  let quoteMode = null;
  let inComment = false;
  let i = 0;

  while (i < n) {
    const ch = text[i];

    if (ch === '\n' || ch === '\r') {
      quoteMode = null;
      inComment = false;
      posMap[i] = out.length;
      out += ch;
      i += 1;
      continue;
    }

    if (inComment) {
      posMap[i] = out.length;
      out += ch;
      i += 1;
      continue;
    }

    if (quoteMode !== null) {
      if (ch === '\\' && i + 1 < n) {
        posMap[i] = out.length;
        out += ch;
        posMap[i + 1] = out.length;
        out += text[i + 1];
        i += 2;
        continue;
      }
      if (
        (quoteMode === 'double' && ch === '"') ||
        (quoteMode === 'single' && ch === "'") ||
        (quoteMode === 'kagi' && ch === '」')
      ) {
        quoteMode = null;
      }
      posMap[i] = out.length;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      quoteMode = 'double';
      posMap[i] = out.length;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "'") {
      quoteMode = 'single';
      posMap[i] = out.length;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '「') {
      quoteMode = 'kagi';
      posMap[i] = out.length;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '#') {
      inComment = true;
      posMap[i] = out.length;
      out += ch;
      i += 1;
      continue;
    }

    // カンマの直後にスペースを補完（末尾や閉じカッコ直前は除く）
    if (ch === ',') {
      posMap[i] = out.length;
      out += ',';
      const nextCh = i + 1 < n ? text[i + 1] : '\n';
      if (
        nextCh !== ' ' &&
        nextCh !== '\t' &&
        nextCh !== '\n' &&
        nextCh !== '\r' &&
        nextCh !== ')' &&
        nextCh !== ']'
      ) {
        out += ' ';
      }
      i += 1;
      continue;
    }

    // 2文字演算子
    const two = i + 1 < n ? text.slice(i, i + 2) : '';
    if (TWO_CHAR_OPS.has(two)) {
      const prevNon = prevNonSpaceInLine(out);
      const nextNon = nextNonSpaceInLine(text, i + 2);
      const validRight =
        nextNon && (isExprStartChar(nextNon) || ((nextNon === '-' || nextNon === '+') && two !== '**'));
      if (prevNon && isValueEndChar(prevNon) && validRight) {
        const immLeft = out.length > 0 ? out[out.length - 1] : '\n';
        if (immLeft !== ' ' && immLeft !== '\t' && immLeft !== '\n' && immLeft !== '\r') {
          out += ' ';
        }
        posMap[i] = out.length;
        out += two[0];
        posMap[i + 1] = out.length;
        out += two[1];
        const immRight = i + 2 < n ? text[i + 2] : '\n';
        if (immRight !== ' ' && immRight !== '\t' && immRight !== '\n' && immRight !== '\r') {
          out += ' ';
        }
        i += 2;
        continue;
      }
    }

    // 1文字二項演算子（単項の - / + は除外）
    if (ONE_CHAR_OPS.has(ch)) {
      const prevNon = prevNonSpaceInLine(out);
      const nextNon = nextNonSpaceInLine(text, i + 1);
      const allowUnaryOnRight = ch !== '*' && ch !== '/' && ch !== '÷' && ch !== '%';
      const validRight =
        nextNon && (isExprStartChar(nextNon) || ((nextNon === '-' || nextNon === '+') && allowUnaryOnRight));
      if (prevNon && isValueEndChar(prevNon) && validRight) {
        const immLeft = out.length > 0 ? out[out.length - 1] : '\n';
        if (immLeft !== ' ' && immLeft !== '\t' && immLeft !== '\n' && immLeft !== '\r') {
          out += ' ';
        }
        posMap[i] = out.length;
        out += ch;
        const immRight = i + 1 < n ? text[i + 1] : '\n';
        if (immRight !== ' ' && immRight !== '\t' && immRight !== '\n' && immRight !== '\r') {
          out += ' ';
        }
        i += 1;
        continue;
      }
    }

    posMap[i] = out.length;
    out += ch;
    i += 1;
  }

  posMap[n] = out.length;
  return {
    text: out,
    selStart: posMap[Math.min(selStart, n)] ?? out.length,
    selEnd: posMap[Math.min(selEnd, n)] ?? out.length,
  };
}

function normalizeEditorInPlace(allowSpacing = true) {
  const raw = codeEditor.value;
  let selStart = codeEditor.selectionStart;
  let selEnd = codeEditor.selectionEnd;

  let nextText = normalizeEditorOutsideStrings(raw);
  if (allowSpacing) {
    const spaced = formatOperatorSpacingOutsideStrings(nextText, selStart, selEnd);
    nextText = spaced.text;
    selStart = spaced.selStart;
    selEnd = spaced.selEnd;
  }

  if (nextText === raw) return;
  codeEditor.value = nextText;
  codeEditor.setSelectionRange(selStart, selEnd);
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightLineContent(line) {
  let out = '';
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    if ('│├└┃┣┗'.includes(ch)) {
      out += `<span class="tok-box">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }

    if (ch === '#' || ch === '＃') {
      out += `<span class="tok-comment">${escapeHtml(line.slice(i))}</span>`;
      break;
    }

    if ('"\'「“”＂‘’＇'.includes(ch)) {
      const isDouble = ch === '"' || ch === '“' || ch === '”' || ch === '＂';
      const isSingle = ch === "'" || ch === '‘' || ch === '’' || ch === '＇';
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
          continue;
        }
        const c = line[j];
        if (
          (ch === '「' && c === '」') ||
          (isDouble && (c === '"' || c === '”' || c === '＂')) ||
          (isSingle && (c === "'" || c === '’' || c === '＇'))
        ) {
          j += 1;
          break;
        }
        j += 1;
      }
      out += `<span class="tok-string">${escapeHtml(line.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    if (/[0-9０-９]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[0-9０-９.．]/.test(line[j])) {
        j += 1;
      }
      out += `<span class="tok-number">${escapeHtml(line.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    if ('=＝+＋-－−*＊×/／÷%％<>＜＞!！≠≦≧←:：'.includes(ch)) {
      out += `<span class="tok-op">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }

    if (/[A-Za-z_Ａ-Ｚａ-ｚ\u3041-\u309F\u30A0-\u30FF\u4E00-\u9FFFー々ヶヵ]/.test(ch)) {
      let j = i + 1;
      while (
        j < line.length &&
        /[A-Za-z0-9_Ａ-Ｚａ-ｚ０-９\u3041-\u309F\u30A0-\u30FF\u4E00-\u9FFFー々ヶヵ]/.test(line[j])
      ) {
        j += 1;
      }
      const word = line.slice(i, j);
      if (HL_KEYWORDS.has(word)) {
        out += `<span class="tok-keyword">${escapeHtml(word)}</span>`;
      } else if (HL_BUILTINS.has(word)) {
        out += `<span class="tok-builtin">${escapeHtml(word)}</span>`;
      } else {
        out += escapeHtml(word);
      }
      i = j;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }

  return out || '&nbsp;';
}

function renderEditorOverlay() {
  const lines = codeEditor.value.split('\n');

  lineNumbersEl.innerHTML = lines
    .map((_, idx) => {
      const n = idx + 1;
      const cls =
        n === errorHighlightLine
          ? 'line-num is-error'
          : n === currentHighlightLine
            ? 'line-num is-current'
            : 'line-num';
      return `<div class="${cls}">${n}</div>`;
    })
    .join('');

  editorBackdrop.innerHTML = lines
    .map((line, idx) => {
      const n = idx + 1;
      const cls =
        n === errorHighlightLine
          ? 'bd-line is-error'
          : n === currentHighlightLine
            ? 'bd-line is-current'
            : 'bd-line';
      return `<div class="${cls}">${highlightLineContent(line)}</div>`;
    })
    .join('');

  syncEditorScroll();
}

function syncEditorScroll() {
  editorBackdrop.scrollTop = codeEditor.scrollTop;
  editorBackdrop.scrollLeft = codeEditor.scrollLeft;
  lineNumbersEl.scrollTop = codeEditor.scrollTop;
}

function scrollEditorToLine(lineNo, focusEditor = false) {
  const lineHeight = 26;
  const targetTop = Math.max(0, (lineNo - 1) * lineHeight - codeEditor.clientHeight / 3);
  codeEditor.scrollTop = targetTop;
  syncEditorScroll();

  if (focusEditor) {
    const lines = codeEditor.value.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(lineNo - 1, lines.length); i++) {
      offset += lines[i].length + 1;
    }
    codeEditor.focus();
    codeEditor.setSelectionRange(offset, offset);
  }
}

function insertAtCursor(text, cursorOffset = 0) {
  const start = codeEditor.selectionStart;
  const end = codeEditor.selectionEnd;
  const val = codeEditor.value;

  codeEditor.value = val.slice(0, start) + text + val.slice(end);
  const newPos = start + text.length + cursorOffset;
  codeEditor.focus();
  codeEditor.setSelectionRange(newPos, newPos);
  onCodeModified();
}

function adjustLineIndent(delta) {
  const val = codeEditor.value;
  const selStart = codeEditor.selectionStart;
  const selEnd = codeEditor.selectionEnd;

  const lineStart = val.lastIndexOf('\n', selStart - 1) + 1;
  let lineEnd = val.indexOf('\n', selEnd);
  if (lineEnd === -1) lineEnd = val.length;

  const block = val.slice(lineStart, lineEnd);
  const lines = block.split('\n');
  let addedBeforeStart = 0;
  let totalDelta = 0;

  const updated = lines.map((line, idx) => {
    if (delta > 0) {
      if (idx === 0) addedBeforeStart = 4;
      totalDelta += 4;
      return '    ' + line;
    }
    const match = line.match(/^( {1,4}|\t|　{1,2})/);
    if (!match) return line;
    const removed = match[0].length;
    if (idx === 0) addedBeforeStart = -removed;
    totalDelta -= removed;
    return line.slice(removed);
  });

  codeEditor.value = val.slice(0, lineStart) + updated.join('\n') + val.slice(lineEnd);
  const nextStart = Math.max(lineStart, selStart + addedBeforeStart);
  const nextEnd = Math.max(nextStart, selEnd + totalDelta);
  codeEditor.focus();
  codeEditor.setSelectionRange(nextStart, nextEnd);
  onCodeModified();
}

function handleEditorKeydown(e) {
  if (e.key === 'Tab') {
    e.preventDefault();
    adjustLineIndent(e.shiftKey ? -1 : 1);
    return;
  }

  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    const pos = codeEditor.selectionStart;
    const val = codeEditor.value;
    const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
    const beforeCursor = val.slice(lineStart, pos);

    const indentMatch = beforeCursor.match(/^([ \t　│├└]*)/);
    let indent = indentMatch ? indentMatch[1].replace(/[│├└]/g, '  ') : '';

    const codePart = beforeCursor.replace(/#.*$/, '').trimEnd();
    if (codePart.endsWith(':') || codePart.endsWith('：')) {
      indent += '    ';
    }

    insertAtCursor('\n' + indent, 0);
  }
}

// ==========================================================================
// 4. UI 更新ヘルパー（コンソール・だんける・変数ウォッチ・モバイルタブ）
// ==========================================================================

// ==========================================================================
// オンラインマニュアルモード（右端爪インデックス・逆引き・★・早見表・スマート連動）
// ==========================================================================

function saveManualFavorites() {
  saveStorageJson(LS_MANUAL_FAVS, Array.from(manualFavorites));
}

function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[ァ-ン]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/\s+/g, '');
}

function detectManualEntryInText(text) {
  if (!text) return null;
  let best = null;
  let bestLen = 0;
  for (const entry of MANUAL_ENTRIES) {
    if (!entry.matchTokens || entry.matchTokens.length === 0) continue;
    for (const tok of entry.matchTokens) {
      if (tok.length > bestLen && text.includes(tok)) {
        best = entry;
        bestLen = tok.length;
      }
    }
  }
  return best;
}

function copyTextSafe(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    // クリップボード非許可時は無視
  }
  document.body.removeChild(ta);
}

function renderManualIndexRail() {
  if (!manualIndexRail) return;
  manualIndexRail.innerHTML = '';
  for (const cat of MANUAL_CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'manual-index-tag';
    btn.dataset.cat = cat.id;
    btn.style.setProperty('--tag-color', cat.color);
    btn.textContent = cat.label;
    btn.title = cat.title;
    if (!manualSearchQuery && activeManualCategory === cat.id) {
      btn.classList.add('is-active');
    }
    btn.addEventListener('click', () => {
      if (manualSearchQuery) {
        manualSearchQuery = '';
        manualSearchInput.value = '';
        btnManualSearchClear.classList.add('hidden');
      }
      activeManualCategory = cat.id;
      renderManualIndexRail();
      renderManual();
      manualContent.scrollTop = 0;
    });
    manualIndexRail.appendChild(btn);
  }
}

function buildManualCardElement(entry) {
  const card = document.createElement('article');
  card.className = 'manual-card';
  card.dataset.entryId = entry.id;

  const isFav = manualFavorites.has(entry.id);
  const head = document.createElement('div');
  head.className = 'manual-card-head';

  const title = document.createElement('h3');
  title.className = 'manual-card-title';
  title.textContent = entry.title;

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = `manual-fav-btn ${isFav ? 'is-fav' : ''}`;
  favBtn.textContent = isFav ? '★' : '☆';
  favBtn.title = isFav ? 'お気に入りから外す' : 'お気に入りに追加';
  favBtn.addEventListener('click', () => {
    if (manualFavorites.has(entry.id)) {
      manualFavorites.delete(entry.id);
    } else {
      manualFavorites.add(entry.id);
    }
    saveManualFavorites();
    renderManual();
  });

  head.appendChild(title);
  head.appendChild(favBtn);
  card.appendChild(head);

  const syntax = document.createElement('pre');
  syntax.className = 'manual-syntax';
  syntax.textContent = entry.syntax;
  card.appendChild(syntax);

  const meaning = document.createElement('p');
  meaning.className = 'manual-meaning';
  meaning.textContent = entry.meaning;
  card.appendChild(meaning);

  if (entry.notes) {
    const note = document.createElement('p');
    note.className = 'manual-note';
    note.textContent = `💡 ${entry.notes}`;
    card.appendChild(note);
  }

  if (entry.example) {
    const exBox = document.createElement('div');
    exBox.className = 'manual-example-box';
    const exLabel = document.createElement('div');
    exLabel.className = 'manual-example-label';
    exLabel.textContent = '使い方のサンプル';
    const exCode = document.createElement('pre');
    exCode.className = 'manual-example-code';
    exCode.textContent = entry.example;
    exBox.appendChild(exLabel);
    exBox.appendChild(exCode);
    card.appendChild(exBox);
  }

  const actions = document.createElement('div');
  actions.className = 'manual-card-actions';

  const btnInsert = document.createElement('button');
  btnInsert.type = 'button';
  btnInsert.className = 'manual-act-btn manual-act-insert';
  btnInsert.textContent = '➕ 挿入';
  btnInsert.title = 'エディタのカーソル位置に書式を挿入';
  btnInsert.addEventListener('click', () => {
    insertAtCursor(entry.snippet, entry.cursorOffset || 0);
    if (isMobileTabLayout()) {
      switchMobileTab('editor');
    }
  });
  actions.appendChild(btnInsert);

  if (entry.example) {
    const btnCopy = document.createElement('button');
    btnCopy.type = 'button';
    btnCopy.className = 'manual-act-btn';
    btnCopy.textContent = '📋 コピー';
    btnCopy.addEventListener('click', async () => {
      await copyTextSafe(entry.example);
      btnCopy.textContent = '✓ コピー済';
      setTimeout(() => {
        btnCopy.textContent = '📋 コピー';
      }, 1200);
    });
    actions.appendChild(btnCopy);

    const btnTry = document.createElement('button');
    btnTry.type = 'button';
    btnTry.className = 'manual-act-btn manual-act-try';
    btnTry.textContent = '▶ 試す';
    btnTry.title = 'このサンプルコードをエディタに入れて実行';
    btnTry.addEventListener('click', () => requestTrySample(entry));
    actions.appendChild(btnTry);
  }

  card.appendChild(actions);
  return card;
}

function buildChartSectionElement() {
  const wrap = document.createElement('div');
  wrap.className = 'manual-chart-wrap';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '10px';

  // 1. 色番号 0〜7 パレット
  const colorCard = document.createElement('article');
  colorCard.className = 'manual-card';
  colorCard.innerHTML = `<h3 class="manual-card-title">🎨 色番号 0〜7 カラーパレット（タップで番号を挿入）</h3>`;
  const grid = document.createElement('div');
  grid.className = 'manual-color-grid';
  for (const c of COLOR_REFERENCE) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'manual-color-chip';
    chip.style.background = c.hex;
    chip.style.color = c.text;
    chip.innerHTML = `${c.id}: ${escapeHtml(c.name)}<br><span style="opacity:0.8;font-size:0.65rem">${c.hex}</span>`;
    chip.addEventListener('click', () => insertAtCursor(String(c.id), 0));
    grid.appendChild(chip);
  }
  colorCard.appendChild(grid);
  wrap.appendChild(colorCard);

  // 2. 480×360 座標系 SVG ミニ図
  const coordCard = document.createElement('article');
  coordCard.className = 'manual-card';
  coordCard.innerHTML = `
    <h3 class="manual-card-title">📐 グラフィック画面（480×360）の座標系</h3>
    <p class="manual-meaning">左上が <code>(0, 0)</code> です。右へ行くほど <code>x</code> が増え、<strong>下へ行くほど <code>y</code> が増えます</strong>。</p>
    <svg class="manual-coord-svg" viewBox="0 0 480 230" aria-label="480x360座標系">
      <defs>
        <pattern id="gfxGrid" width="48" height="36" patternUnits="userSpaceOnUse">
          <path d="M 48 0 L 0 0 0 36" fill="none" stroke="#1e293b" stroke-width="1"/>
        </pattern>
      </defs>
      <rect x="20" y="20" width="440" height="190" fill="url(#gfxGrid)" stroke="#38bdf8" stroke-width="2" rx="6"/>
      <line x1="20" y1="20" x2="180" y2="20" stroke="#facc15" stroke-width="3"/>
      <polygon points="180,14 192,20 180,26" fill="#facc15"/>
      <text x="198" y="25" fill="#facc15" font-size="13" font-weight="bold">x が増える (0 → 480)</text>
      <line x1="20" y1="20" x2="20" y2="120" stroke="#22c55e" stroke-width="3"/>
      <polygon points="14,120 20,132 26,120" fill="#22c55e"/>
      <text x="30" y="128" fill="#22c55e" font-size="13" font-weight="bold">y が増える (0 → 360)</text>
      <circle cx="20" cy="20" r="5" fill="#ef4444"/>
      <text x="26" y="42" fill="#f8fafc" font-size="13" font-weight="bold">(0, 0)</text>
      <circle cx="240" cy="115" r="5" fill="#facc15"/>
      <text x="198" y="138" fill="#facc15" font-size="13" font-weight="bold">中央 (240, 180)</text>
      <circle cx="460" cy="210" r="5" fill="#ef4444"/>
      <text x="378" y="200" fill="#f8fafc" font-size="13" font-weight="bold">(480, 360)</text>
    </svg>
  `;
  wrap.appendChild(coordCard);

  // 3. 間違いやすい記号早見表
  const opsCard = document.createElement('article');
  opsCard.className = 'manual-card';
  opsCard.innerHTML = `
    <h3 class="manual-card-title">⚠️ 間違いやすい記号・演算子の早見表</h3>
    <table class="manual-table">
      <thead><tr><th>記号</th><th>意味</th><th>例 / 注意</th></tr></thead>
      <tbody>
        <tr><td><code>=</code></td><td>代入（箱に入れる）</td><td><code>x = 10</code>（比較には使えない）</td></tr>
        <tr><td><code>==</code></td><td>等しいか比較</td><td><code>もし x == 10 ならば:</code></td></tr>
        <tr><td><code>!=</code> / <code>≠</code> / <code>&lt;&gt;</code></td><td>等しくない</td><td>すべて同じ意味</td></tr>
        <tr><td><code>*</code></td><td>掛け算</td><td><code>×</code> ではなく <code>*</code></td></tr>
        <tr><td><code>/</code> と <code>÷</code></td><td>割り算と整数の商</td><td><code>7 / 2 = 3.5</code>、<code>7 ÷ 2 = 3</code></td></tr>
        <tr><td><code>%</code></td><td>割り算の余り</td><td><code>7 % 2 = 1</code></td></tr>
        <tr><td><code>&lt;=</code> / <code>≦</code></td><td>以下</td><td><code>&gt;=</code> / <code>≧</code> は以上</td></tr>
        <tr><td><code>and</code> / <code>かつ</code></td><td>両方とも true</td><td><code>or</code> / <code>または</code> はどちらか true</td></tr>
      </tbody>
    </table>
  `;
  wrap.appendChild(opsCard);

  // 4. 0始まり / 1始まり 連動プレビュー
  const base = getEffectiveIndexBase();
  const baseCard = document.createElement('article');
  baseCard.className = 'manual-card';
  const arrItems = ['70', '85', '90', '65'];
  const strItems = ['あ', 'い', 'う', 'え', 'お'];
  baseCard.innerHTML = `
    <h3 class="manual-card-title">🔢 配列・<code>取り出す()</code> の番号（現在：${base}始まり）</h3>
    <p class="manual-meaning"><code>点数 = [70, 85, 90, 65]</code> の場合（設定画面で切替できます）：</p>
    <div class="manual-index-preview">
      ${arrItems.map((val, i) => `<div class="manual-index-cell"><span>[${i + base}]</span><strong>${val}</strong></div>`).join('')}
    </div>
    <p class="manual-meaning" style="margin-top:6px"><code>s = "あいうえお"</code> の <code>取り出す(s, ${base + 1}, 2)</code> → <strong>"${strItems.slice(1, 3).join('')}"</strong></p>
    <div class="manual-index-preview">
      ${strItems.map((ch, i) => `<div class="manual-index-cell"><span>位置 ${i + base}</span><strong>${ch}</strong></div>`).join('')}
    </div>
  `;
  wrap.appendChild(baseCard);

  return wrap;
}

function renderManual(highlightId = null) {
  if (!manualContent) return;
  manualContent.innerHTML = '';

  const q = normalizeSearchText(manualSearchQuery);
  let entriesToShow = [];

  if (q) {
    entriesToShow = MANUAL_ENTRIES.filter((e) => {
      const hay = normalizeSearchText(
        [e.title, e.syntax, e.meaning, e.notes || '', e.example || '', ...(e.keywords || [])].join(' ')
      );
      return hay.includes(q);
    });
    manualCount.textContent = `検索 ${entriesToShow.length}件`;

    if (entriesToShow.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'manual-empty';
      empty.innerHTML = `「${escapeHtml(manualSearchQuery)}」に一致する命令が見つかりませんでした。<br>「まる」「色」「くりかえし」「乱数」など別の言葉で試してみよう！`;
      manualContent.appendChild(empty);
      return;
    }

    for (const entry of entriesToShow) {
      manualContent.appendChild(buildManualCardElement(entry));
    }
  } else {
    const cat = MANUAL_CATEGORIES.find((c) => c.id === activeManualCategory) || MANUAL_CATEGORIES[1];

    if (cat.id === 'chart') {
      manualCount.textContent = '早見表 4種';
      const head = document.createElement('div');
      head.className = 'manual-section-head';
      head.style.background = cat.color;
      head.textContent = `📊 ${cat.title}`;
      manualContent.appendChild(head);
      manualContent.appendChild(buildChartSectionElement());
    } else {
      entriesToShow =
        cat.id === 'favorites'
          ? MANUAL_ENTRIES.filter((e) => manualFavorites.has(e.id))
          : MANUAL_ENTRIES.filter((e) => e.category === cat.id);

      manualCount.textContent = `${entriesToShow.length}件`;
      const head = document.createElement('div');
      head.className = 'manual-section-head';
      head.style.background = cat.color;
      head.textContent = `${cat.id === 'favorites' ? '★' : '📖'} ${cat.title}`;
      manualContent.appendChild(head);

      if (entriesToShow.length === 0 && cat.id === 'favorites') {
        const empty = document.createElement('div');
        empty.className = 'manual-empty';
        empty.innerHTML = 'まだお気に入りがありません。<br>よく使う命令カードの <strong>☆</strong> を押すと、ここにまとめて表示されます！';
        manualContent.appendChild(empty);
      } else {
        for (const entry of entriesToShow) {
          manualContent.appendChild(buildManualCardElement(entry));
        }
      }
    }
  }

  renderManualIndexRail();

  if (highlightId) {
    const targetCard = manualContent.querySelector(`[data-entry-id="${highlightId}"]`);
    if (targetCard) {
      targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetCard.classList.add('is-highlighted');
      if (highlightClearTimer) clearTimeout(highlightClearTimer);
      highlightClearTimer = setTimeout(() => {
        targetCard.classList.remove('is-highlighted');
      }, 2400);
    }
  }
}

function openManualMode({ focusCategory = null, highlightId = null } = {}) {
  isManualMode = true;
  workspace.classList.add('is-manual-mode');
  btnManual.classList.add('is-active');
  btnManual.setAttribute('aria-pressed', 'true');

  if (focusCategory) {
    manualSearchQuery = '';
    manualSearchInput.value = '';
    btnManualSearchClear.classList.add('hidden');
    activeManualCategory = focusCategory;
  }

  if (isMobileTabLayout()) {
    switchMobileTab('manual');
  } else {
    renderManual(highlightId);
    return;
  }
  renderManual(highlightId);
}

function closeManualMode() {
  isManualMode = false;
  workspace.classList.remove('is-manual-mode');
  btnManual.classList.remove('is-active');
  btnManual.setAttribute('aria-pressed', 'false');
  if (isMobileTabLayout() && workspace.dataset.activeTab === 'manual') {
    switchMobileTab('output');
  }
}

function syncManualToCursor() {
  if (!isManualMode || manualSearchQuery || activeManualCategory === 'favorites' || activeManualCategory === 'chart') {
    return;
  }
  const pos = codeEditor.selectionStart || 0;
  const before = codeEditor.value.slice(0, pos);
  const lineIndex = before.split('\n').length - 1;
  if (lineIndex === lastSyncedCursorLine) return;
  lastSyncedCursorLine = lineIndex;

  const lineText = codeEditor.value.split('\n')[lineIndex] || '';
  const entry = detectManualEntryInText(lineText);
  if (!entry) return;
  if (activeManualCategory !== entry.category) {
    activeManualCategory = entry.category;
  }
  renderManual(entry.id);
}

function applyAndRunManualSample(entry) {
  if (isTutorialMode()) {
    currentModeValue = 'free:blank';
    refreshModeSelect();
    updateModeChrome();
  }
  codeEditor.value = entry.example;
  saveCurrentEditorCode();
  renderEditorOverlay();
  closeManualMode();
  resetExecutionState(false);
  runAll();
}

function requestTrySample(entry) {
  if (!codeEditor.value.trim()) {
    applyAndRunManualSample(entry);
    return;
  }
  pendingTryEntry = entry;
  trySampleName.textContent = entry.title;
  openModal(trySampleModal);
}

function setDunkelState(
  state,
  message,
  { hint = '', jumpLine = null, suggestGuide = false, showNextChapter = false, manualTarget = null } = {}
) {
  dunkelCard.classList.remove('is-idle', 'is-running', 'is-success', 'is-error', 'is-cleared');
  dunkelCard.classList.add(`is-${state}`);
  dunkelMsg.textContent = message;

  if (hint) {
    dunkelHint.textContent = `💡 ヒント：${hint}`;
    dunkelHint.classList.remove('hidden');
  } else {
    dunkelHint.textContent = '';
    dunkelHint.classList.add('hidden');
  }

  if (jumpLine !== null) {
    dunkelJumpHint.classList.remove('hidden');
    dunkelCard.dataset.jumpLine = String(jumpLine);
  } else {
    dunkelJumpHint.classList.add('hidden');
    delete dunkelCard.dataset.jumpLine;
  }

  pendingManualTarget = manualTarget;
  const showGuideBtn = suggestGuide && isTutorialMode();
  const showManualBtn = Boolean(manualTarget);
  const hasNext = showNextChapter && getNextChapter() !== null;
  btnDunkelGuide.classList.toggle('hidden', !showGuideBtn);
  btnDunkelManual.classList.toggle('hidden', !showManualBtn);
  btnNextChapter.classList.toggle('hidden', !hasNext);
  dunkelActions.classList.toggle('hidden', !showGuideBtn && !showManualBtn && !hasNext);

  if (state === 'error' || state === 'running' || state === 'success' || state === 'cleared') {
    mobileStatusBar.classList.remove('hidden', 'is-error');
    if (state === 'error') {
      mobileStatusBar.classList.add('is-error');
      badgeOutput.classList.remove('hidden');
    } else {
      badgeOutput.classList.add('hidden');
    }
    mobileStatusText.textContent = `🦉 ${message}`;
  } else {
    mobileStatusBar.classList.add('hidden');
    badgeOutput.classList.add('hidden');
  }
}

function renderConsole(lines, richLines = null, consoleBg = 0) {
  for (let c = 0; c <= 7; c++) {
    consoleOutput.classList.remove(`console-bg-${c}`);
  }
  consoleOutput.classList.add(`console-bg-${consoleBg ?? 0}`);

  if (!lines || lines.length === 0) {
    consoleOutput.innerHTML =
      '<div class="console-empty">「▶ 実行」を押すと、ここに実行結果が表示されます。</div>';
    lastOutputCount = 0;
    return;
  }

  if (richLines && richLines.length === lines.length) {
    consoleOutput.innerHTML = richLines
      .map((segs, idx) => {
        const isNew = idx >= lastOutputCount;
        const cls = isNew ? 'console-line console-line-new' : 'console-line';
        if (!segs || segs.length === 0) {
          return `<div class="${cls}">&nbsp;</div>`;
        }
        const inner = segs
          .map((seg) => {
            const fgCls = `c-fg-${seg.fg ?? 7}`;
            const bgCls = seg.bg !== null && seg.bg !== undefined ? ` c-bg-${seg.bg}` : '';
            return `<span class="${fgCls}${bgCls}">${escapeHtml(seg.text)}</span>`;
          })
          .join('');
        return `<div class="${cls}">${inner}</div>`;
      })
      .join('');
  } else {
    consoleOutput.innerHTML = lines
      .map((line, idx) => {
        const isNew = idx >= lastOutputCount;
        const cls = isNew ? 'console-line console-line-new' : 'console-line';
        return `<div class="${cls}">${escapeHtml(line) || '&nbsp;'}</div>`;
      })
      .join('');
  }

  lastOutputCount = lines.length;
  consoleOutput.scrollTop = consoleOutput.scrollHeight;
}

function renderWatchTable(variables) {
  if (!variables || variables.length === 0) {
    watchCount.textContent = '0件';
    badgeWatch.classList.add('hidden');
    watchTbody.innerHTML =
      '<tr class="watch-empty-row"><td colspan="3">プログラムを実行すると、変数や配列の中身がリアルタイムで表示されます。</td></tr>';
    return;
  }

  watchCount.textContent = `${variables.length}件`;
  badgeWatch.textContent = String(variables.length);
  badgeWatch.classList.remove('hidden');

  watchTbody.innerHTML = variables
    .map((v) => {
      const rowCls = v.isChanged ? 'watch-row-changed' : '';
      return `
        <tr class="${rowCls}">
          <td class="watch-name">${escapeHtml(v.name)}</td>
          <td class="watch-value">${escapeHtml(v.displayValue)}</td>
          <td><span class="watch-type type-${escapeHtml(v.typeLabel)}">${escapeHtml(v.typeLabel)}</span></td>
        </tr>
      `;
    })
    .join('');
}

function switchMobileTab(tabName) {
  workspace.dataset.activeTab = tabName;
  mobileTabs.querySelectorAll('.mobile-tab').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === tabName);
  });
  if (tabName === 'output') {
    badgeOutput.classList.add('hidden');
  }
  if (tabName === 'manual') {
    isManualMode = true;
    btnManual.classList.add('is-active');
    btnManual.setAttribute('aria-pressed', 'true');
    renderManual();
  } else if (isManualMode && isMobileTabLayout()) {
    isManualMode = false;
    btnManual.classList.remove('is-active');
    btnManual.setAttribute('aria-pressed', 'false');
  }
  if (tabName === 'editor') {
    setTimeout(syncEditorScroll, 20);
  }
}

function isMobileTabLayout() {
  return window.innerWidth <= 720;
}

// ==========================================================================
// 5. 実行制御（非同期一括実行 / 対話入力 / 答え合わせ / 1行ずつ / 停止）
// ==========================================================================

function cancelPendingAsync() {
  activeRunId += 1;
  if (pendingTimerId !== null) {
    clearTimeout(pendingTimerId);
    pendingTimerId = null;
  }
  if (vkeyHoldInterval !== null) {
    clearInterval(vkeyHoldInterval);
    vkeyHoldInterval = null;
  }
  pendingInputResolve = null;
  pendingStepInputValue = undefined;
  isWaitingStepInput = false;
  consoleInputBar.classList.add('hidden');
  consoleInputField.value = '';
  btnRun.disabled = false;
  btnStep.disabled = false;
  keyQueue.length = 0;
}

function pushKeyToQueue(keyName) {
  if (!keyName) return;
  if (keyQueue.length >= 32) keyQueue.shift();
  keyQueue.push(keyName);
}

function consumeKeyFromQueue() {
  return keyQueue.length > 0 ? keyQueue.shift() : '';
}

function getViewportBounds() {
  const vw = window.innerWidth;
  const vh = window.visualViewport ? Math.floor(window.visualViewport.height) : window.innerHeight;
  return { vw, vh, minTop: 52, pad: 8 };
}

function updateGfxSizeButtonLabel() {
  if (!btnGfxSize) return;
  const labels = {
    std: '⤢ 標準',
    large: '⤢ 大',
    max: '⤡ 最大',
    custom: '⤢ 自由',
  };
  btnGfxSize.textContent = labels[gfxWindowSize] || '⤢ 標準';
  graphicWindow.dataset.size = gfxWindowSize;
}

function fitGraphicCanvasToWrap() {
  if (!graphicCanvasWrap || !graphicCanvas) return;
  const wrapRect = graphicCanvasWrap.getBoundingClientRect();
  const availW = Math.max(120, wrapRect.width - 12);
  const availH = Math.max(90, wrapRect.height - 12);
  if (wrapRect.width <= 0 || wrapRect.height <= 0) return;

  let drawW = availW;
  let drawH = (drawW * 3) / 4;
  if (drawH > availH) {
    drawH = availH;
    drawW = (drawH * 4) / 3;
  }
  graphicCanvas.style.width = `${Math.floor(drawW)}px`;
  graphicCanvas.style.height = `${Math.floor(drawH)}px`;
}

function writeGfxWindowRect(rect) {
  gfxWindowRect = rect;
  graphicWindow.style.left = `${Math.round(rect.left)}px`;
  graphicWindow.style.top = `${Math.round(rect.top)}px`;
  graphicWindow.style.width = `${Math.round(rect.width)}px`;
  graphicWindow.style.height = `${Math.round(rect.height)}px`;
  fitGraphicCanvasToWrap();
}

function clampGraphicWindowRect() {
  if (!gfxWindowRect || isMobileTabLayout()) return;
  const { vw, vh, minTop, pad } = getViewportBounds();
  if (gfxWindowSize === 'max') {
    writeGfxWindowRect({
      left: pad,
      top: minTop,
      width: Math.max(320, vw - pad * 2),
      height: Math.max(240, vh - minTop - pad),
    });
    return;
  }
  const maxW = Math.max(300, vw - pad * 2);
  const maxH = Math.max(240, vh - minTop - pad);
  const width = Math.min(maxW, Math.max(300, gfxWindowRect.width));
  const height = Math.min(maxH, Math.max(240, gfxWindowRect.height));
  const left = Math.min(vw - width - pad, Math.max(pad, gfxWindowRect.left));
  const top = Math.min(vh - height - pad, Math.max(minTop, gfxWindowRect.top));
  writeGfxWindowRect({ left, top, width, height });
}

function applyGraphicSizePreset(preset, resetPos = false) {
  gfxWindowSize = preset;
  updateGfxSizeButtonLabel();
  if (isMobileTabLayout()) return;

  const { vw, vh, minTop, pad } = getViewportBounds();
  const keypadVisible = !virtualKeypad.classList.contains('hidden');
  const maxW = Math.max(320, vw - pad * 2);
  const maxH = Math.max(240, vh - minTop - pad);

  if (preset === 'max') {
    writeGfxWindowRect({ left: pad, top: minTop, width: maxW, height: maxH });
    return;
  }

  let width;
  let height;
  if (preset === 'large') {
    width = Math.min(maxW, 680);
    height = Math.min(maxH, keypadVisible ? 660 : 580);
  } else {
    width = Math.min(maxW, 520);
    height = Math.min(maxH, keypadVisible ? 550 : 460);
  }

  let left;
  let top;
  if (resetPos || !gfxWindowRect) {
    // 広い画面では左寄りに配置し、右側のコンソール・ウォッチと重ならず同時確認できるようにする
    left = vw >= 960 ? 18 : Math.round((vw - width) / 2);
    top = Math.max(minTop, Math.round((vh - height + minTop) * 0.45));
  } else {
    left = gfxWindowRect.left;
    top = gfxWindowRect.top;
  }
  gfxWindowRect = { left, top, width, height };
  clampGraphicWindowRect();
}

function ensureGfxWindowFitsKeypad() {
  if (gfxDisplayMode !== 'window' || !gfxWindowOpen || gfxWindowMinimized || isMobileTabLayout()) return;
  if (gfxWindowSize === 'max' || !gfxWindowRect) return;
  const minNeededH = !virtualKeypad.classList.contains('hidden') ? 520 : 420;
  if (gfxWindowRect.height < minNeededH) {
    const { vh, minTop, pad } = getViewportBounds();
    gfxWindowRect.height = Math.min(vh - minTop - pad, minNeededH);
    clampGraphicWindowRect();
  }
}

function syncKeypadHost() {
  const inGraphicWindow =
    (gfxDisplayMode === 'window' && gfxWindowOpen && !gfxWindowMinimized) ||
    (gfxDisplayMode === 'dock' && currentOutputView === 'graphic');
  const targetParent = inGraphicWindow ? graphicStage : consoleKeypadHost;
  if (virtualKeypad.parentElement !== targetParent) {
    targetParent.appendChild(virtualKeypad);
  }
  const visible = !virtualKeypad.classList.contains('hidden');
  btnToggleKeypad.classList.toggle('is-active', visible);
  btnGfxKeypad.classList.toggle('is-active', visible);
}

function toggleKeypadVisibility() {
  const nowHidden = virtualKeypad.classList.toggle('hidden');
  userHidKeypad = nowHidden;
  syncKeypadHost();
  if (!nowHidden) {
    ensureGfxWindowFitsKeypad();
  }
  fitGraphicCanvasToWrap();
}

function openGraphicWindow() {
  if (gfxDisplayMode === 'dock') {
    switchOutputView('graphic');
    if (isMobileTabLayout()) {
      switchMobileTab('output');
    }
    return;
  }
  gfxWindowOpen = true;
  gfxWindowMinimized = false;
  graphicMinBar.classList.add('hidden');
  graphicWindow.classList.remove('hidden');
  btnOpenGfxWindow.classList.add('is-open');

  // iPad / タブレット横向きで別窓を開いたときは、内蔵ひし形十字キーを自動表示
  if (
    !userHidKeypad &&
    (navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches) &&
    window.innerWidth >= 768
  ) {
    virtualKeypad.classList.remove('hidden');
  }

  if (!gfxWindowRect) {
    applyGraphicSizePreset('std', true);
  } else {
    clampGraphicWindowRect();
    ensureGfxWindowFitsKeypad();
  }
  syncKeypadHost();
  fitGraphicCanvasToWrap();
  gfxEngine.renderFrame();
}

function minimizeGraphicWindow() {
  if (!gfxWindowOpen) return;
  gfxWindowMinimized = true;
  graphicWindow.classList.add('hidden');
  graphicMinBar.classList.remove('hidden');
  syncKeypadHost();
}

function closeGraphicWindow() {
  gfxWindowOpen = false;
  gfxWindowMinimized = false;
  graphicWindow.classList.add('hidden');
  graphicMinBar.classList.add('hidden');
  btnOpenGfxWindow.classList.remove('is-open');
  syncKeypadHost();
}

function applyGraphicDisplayMode(mode, { openIfNeeded = false } = {}) {
  gfxDisplayMode = mode === 'dock' ? 'dock' : 'window';
  saveStorageJson(LS_GFX_MODE, gfxDisplayMode);

  if (gfxDisplayMode === 'dock') {
    graphicWindow.classList.add('hidden');
    graphicMinBar.classList.add('hidden');
    btnOpenGfxWindow.classList.add('hidden');
    btnOpenGfxWindow.classList.remove('is-open');
    btnViewGraphic.classList.remove('hidden');
    btnUndockGfx.classList.remove('hidden');
    graphicDockHost.appendChild(graphicStage);

    if (openIfNeeded || gfxWindowOpen) {
      switchOutputView('graphic');
    } else {
      switchOutputView(currentOutputView);
    }
    gfxWindowOpen = false;
    gfxWindowMinimized = false;
  } else {
    btnViewGraphic.classList.add('hidden');
    btnUndockGfx.classList.add('hidden');
    btnOpenGfxWindow.classList.remove('hidden');
    graphicDockHost.classList.add('hidden');
    graphicWinBody.appendChild(graphicStage);

    // 別窓モード時はコンソールを常に表示したままにする
    currentOutputView = 'console';
    consoleOutput.classList.remove('hidden');
    btnViewConsole.classList.add('is-active');
    btnViewConsole.setAttribute('aria-pressed', 'true');
    btnViewGraphic.classList.remove('is-active');
    btnViewGraphic.setAttribute('aria-pressed', 'false');

    if (openIfNeeded) {
      openGraphicWindow();
    } else {
      graphicWindow.classList.add('hidden');
      graphicMinBar.classList.add('hidden');
    }
  }
  syncKeypadHost();
  fitGraphicCanvasToWrap();
  gfxEngine.renderFrame();
}

function switchOutputView(view) {
  if (gfxDisplayMode !== 'dock') {
    // 別窓モードではコンソールを常時表示し、グラフィックは別窓を開閉する
    consoleOutput.classList.remove('hidden');
    graphicDockHost.classList.add('hidden');
    currentOutputView = 'console';
    btnViewConsole.classList.add('is-active');
    btnViewConsole.setAttribute('aria-pressed', 'true');
    if (view === 'graphic') {
      openGraphicWindow();
    }
    syncKeypadHost();
    return;
  }

  const isGraphic = view === 'graphic';
  currentOutputView = isGraphic ? 'graphic' : 'console';
  btnViewConsole.classList.toggle('is-active', !isGraphic);
  btnViewConsole.setAttribute('aria-pressed', String(!isGraphic));
  btnViewGraphic.classList.toggle('is-active', isGraphic);
  btnViewGraphic.setAttribute('aria-pressed', String(isGraphic));

  consoleOutput.classList.toggle('hidden', isGraphic);
  graphicDockHost.classList.toggle('hidden', !isGraphic);

  // iPad / タブレット横向きでグラフィック表示時はキー入力用キーパッドを表示
  if (
    isGraphic &&
    !userHidKeypad &&
    (navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches) &&
    window.innerWidth >= 768
  ) {
    virtualKeypad.classList.remove('hidden');
  }
  syncKeypadHost();
  if (isGraphic) {
    fitGraphicCanvasToWrap();
    gfxEngine.renderFrame();
  }
}

function renderGraphicAssetChips() {
  if (!graphicChipsList) return;
  const presets = ['dunkel', 'ほし', 'ボール', 'ロケット', 'ハート', 'コイン', 'おばけ', 'りんご'];
  const customs = gfxEngine.getCustomAssetNames();
  graphicChipsList.innerHTML = '';

  const appendChip = (name, isCustom = false) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'graphic-asset-chip';
    chip.textContent = isCustom ? `🖼 ${name}` : name;
    chip.title = `クリックでエディタに "${name}" を挿入`;
    chip.addEventListener('click', () => {
      insertAtCursor(`"${name}"`);
    });
    graphicChipsList.appendChild(chip);
  };

  presets.forEach((n) => appendChip(n, false));
  customs.forEach((n) => appendChip(n, true));
}

function setupGraphicWindowInteractions() {
  let dragState = null;

  graphicWinTitlebar.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (isMobileTabLayout() || gfxWindowSize === 'max' || !gfxWindowRect) return;
    e.preventDefault();
    dragState = {
      type: 'move',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originLeft: gfxWindowRect.left,
      originTop: gfxWindowRect.top,
    };
    graphicWindow.classList.add('is-dragging');
    graphicWinTitlebar.setPointerCapture(e.pointerId);
  });

  graphicWinTitlebar.addEventListener('pointermove', (e) => {
    if (!dragState || dragState.type !== 'move' || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    gfxWindowRect = {
      ...gfxWindowRect,
      left: dragState.originLeft + dx,
      top: dragState.originTop + dy,
    };
    clampGraphicWindowRect();
  });

  const endMove = (e) => {
    if (!dragState || dragState.type !== 'move') return;
    if (e && e.pointerId !== undefined && dragState.pointerId !== e.pointerId) return;
    dragState = null;
    graphicWindow.classList.remove('is-dragging');
  };
  graphicWinTitlebar.addEventListener('pointerup', endMove);
  graphicWinTitlebar.addEventListener('pointercancel', endMove);

  graphicWinResize.addEventListener('pointerdown', (e) => {
    if (isMobileTabLayout() || !gfxWindowRect) return;
    e.preventDefault();
    e.stopPropagation();
    dragState = {
      type: 'resize',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originWidth: gfxWindowRect.width,
      originHeight: gfxWindowRect.height,
    };
    gfxWindowSize = 'custom';
    updateGfxSizeButtonLabel();
    graphicWindow.classList.add('is-dragging');
    graphicWinResize.setPointerCapture(e.pointerId);
  });

  graphicWinResize.addEventListener('pointermove', (e) => {
    if (!dragState || dragState.type !== 'resize' || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    gfxWindowRect = {
      ...gfxWindowRect,
      width: dragState.originWidth + dx,
      height: dragState.originHeight + dy,
    };
    clampGraphicWindowRect();
  });

  const endResize = (e) => {
    if (!dragState || dragState.type !== 'resize') return;
    if (e && e.pointerId !== undefined && dragState.pointerId !== e.pointerId) return;
    dragState = null;
    graphicWindow.classList.remove('is-dragging');
  };
  graphicWinResize.addEventListener('pointerup', endResize);
  graphicWinResize.addEventListener('pointercancel', endResize);
}

function showConsoleInputBox(promptText) {
  if (gfxDisplayMode === 'dock') {
    if (currentOutputView !== 'console') {
      switchOutputView('console');
    }
  } else if (isMobileTabLayout() && gfxWindowOpen && !gfxWindowMinimized) {
    minimizeGraphicWindow();
  }
  consoleInputPrompt.textContent = promptText || '入力：';
  consoleInputField.value = '';
  consoleInputBar.classList.remove('hidden');
  if (isMobileTabLayout()) {
    switchMobileTab('output');
  }
  setTimeout(() => consoleInputField.focus(), 20);
}

function submitConsoleInput() {
  const val = consoleInputField.value;
  consoleInputBar.classList.add('hidden');
  consoleInputField.value = '';

  if (isWaitingStepInput) {
    isWaitingStepInput = false;
    pendingStepInputValue = val;
    btnStep.disabled = false;
    btnRun.disabled = false;
    stepOnce();
    return;
  }

  if (pendingInputResolve) {
    const resolve = pendingInputResolve;
    pendingInputResolve = null;
    resolve(val);
  }
}

function waitForConsoleInput(promptText, runId) {
  return new Promise((resolve) => {
    if (runId !== activeRunId) {
      resolve('');
      return;
    }
    pendingInputResolve = resolve;
    showConsoleInputBox(promptText);
  });
}

function waitForMs(ms, runId) {
  return new Promise((resolve) => {
    if (runId !== activeRunId) {
      resolve(false);
      return;
    }
    pendingTimerId = setTimeout(() => {
      pendingTimerId = null;
      resolve(runId === activeRunId);
    }, ms);
  });
}

function resetExecutionState(keepOutput = false) {
  cancelPendingAsync();
  stepGenerator = null;
  currentHighlightLine = null;
  errorHighlightLine = null;
  stepIndicator.classList.add('hidden');
  btnStop.disabled = true;
  btnRunLabel.textContent = '実行';
  if (!keepOutput) {
    renderConsole([]);
    renderWatchTable([]);
    gfxEngine.resetForNewRun();
  }
  renderEditorOverlay();
}

function handleDnclError(err, countAsTutorialFail = false) {
  cancelPendingAsync();
  const line = err instanceof DnclError ? err.line : 1;
  const msg = err instanceof DnclError ? err.message : `エラーが発生しました：${err.message}`;
  const hint = err instanceof DnclError ? err.hint : '';

  if (countAsTutorialFail && isTutorialMode()) {
    consecutiveFails += 1;
  }

  stepGenerator = null;
  currentHighlightLine = null;
  errorHighlightLine = line;
  stepIndicator.classList.add('hidden');
  btnStop.disabled = true;
  btnRunLabel.textContent = '実行';

  renderEditorOverlay();
  scrollEditorToLine(line, false);
  const errorLineText = codeEditor.value.split('\n')[Math.max(0, line - 1)] || '';
  const detectedEntry = detectManualEntryInText(`${errorLineText} ${msg}`);
  const manualTarget = detectedEntry
    ? { category: detectedEntry.category, entryId: detectedEntry.id }
    : { category: 'chart', entryId: null };

  setDunkelState('error', msg, {
    hint,
    jumpLine: line,
    suggestGuide: isTutorialMode() && consecutiveFails >= 2,
    manualTarget,
  });

  if (isMobileTabLayout()) {
    switchMobileTab('output');
  }
}

function prepareGenerator() {
  const code = codeEditor.value;
  if (!code.trim()) {
    setDunkelState('idle', 'プログラムが空です。コードを入力してから実行してみよう。');
    return null;
  }

  const tokens = tokenize(code);
  const ast = parse(tokens);
  return createInterpreter(ast, {
    indexBase: getEffectiveIndexBase(),
    maxSteps: 10000,
    consumeKey: consumeKeyFromQueue,
    onKeyUsed: () => {
      if (!userHidKeypad) {
        virtualKeypad.classList.remove('hidden');
        syncKeypadHost();
        ensureGfxWindowFitsKeypad();
      }
    },
    gfx: gfxEngine,
  });
}

function finishSuccessfulRun(finalPayload) {
  stepGenerator = null;
  currentHighlightLine = null;
  stepIndicator.classList.add('hidden');
  btnStop.disabled = true;
  btnRun.disabled = false;
  btnStep.disabled = false;
  btnRunLabel.textContent = '実行';

  if (finalPayload) {
    renderConsole(finalPayload.output, finalPayload.richLines, finalPayload.consoleBg);
    renderWatchTable(finalPayload.variables);
    const baseMsg =
      finalPayload.output.length > 0
        ? `実行が完了しました！（${finalPayload.steps} ステップ）`
        : `エラーなく完了しました！（画面に表示するには「表示する(...)」を使います）`;
    const extra = isTutorialMode()
      ? ' 問題が解けたと思ったら「✅ 答え合わせ」を押してみよう！'
      : '';
    setDunkelState('success', baseMsg + extra);
  }

  renderEditorOverlay();
  if (isMobileTabLayout()) {
    switchMobileTab('output');
  }
}

async function runAll() {
  if (pendingInputResolve) {
    consoleInputField.focus();
    return;
  }
  if (isManualMode) {
    closeManualMode();
  }
  errorHighlightLine = null;
  const runId = ++activeRunId;

  try {
    if (!stepGenerator) {
      renderConsole([]);
      renderWatchTable([]);
      gfxEngine.resetForNewRun();
      keyQueue.length = 0;
      stepGenerator = prepareGenerator();
      if (!stepGenerator) return;
    }

    btnStop.disabled = false;
    btnStep.disabled = true;
    btnRun.disabled = true;
    btnRunLabel.textContent = '実行中';

    let nextInputVal = undefined;
    let lastPayload = null;

    while (runId === activeRunId && stepGenerator) {
      const sliceStart = performance.now();
      let sliceSteps = 0;
      let yieldedToWait = false;

      while (sliceSteps < 250 && performance.now() - sliceStart < 12) {
        const res = stepGenerator.next(nextInputVal);
        nextInputVal = undefined;
        sliceSteps += 1;

        if (res.done) {
          if (runId !== activeRunId) return;
          finishSuccessfulRun(res.value || lastPayload);
          return;
        }

        lastPayload = res.value;
        if (lastPayload && lastPayload.waitInput) {
          renderConsole(lastPayload.output, lastPayload.richLines, lastPayload.consoleBg);
          renderWatchTable(lastPayload.variables);
          if (lastPayload.line) {
            currentHighlightLine = lastPayload.line;
            stepIndicator.textContent = `${lastPayload.line}行目`;
            stepIndicator.classList.remove('hidden');
            renderEditorOverlay();
          }
          setDunkelState('running', lastPayload.narration);

          nextInputVal = await waitForConsoleInput(lastPayload.waitInput.prompt, runId);
          if (runId !== activeRunId) return;
          yieldedToWait = true;
          break;
        }

        if (lastPayload && lastPayload.waitMs !== undefined) {
          renderConsole(lastPayload.output, lastPayload.richLines, lastPayload.consoleBg);
          renderWatchTable(lastPayload.variables);
          if (lastPayload.line) {
            currentHighlightLine = lastPayload.line;
            stepIndicator.textContent = `${lastPayload.line}行目`;
            stepIndicator.classList.remove('hidden');
            renderEditorOverlay();
          }
          setDunkelState('running', lastPayload.narration);

          const ok = await waitForMs(lastPayload.waitMs, runId);
          if (!ok || runId !== activeRunId) return;
          yieldedToWait = true;
          break;
        }
      }

      if (!yieldedToWait && lastPayload) {
        renderConsole(lastPayload.output, lastPayload.richLines, lastPayload.consoleBg);
        renderWatchTable(lastPayload.variables);
        setDunkelState('running', 'プログラムを実行しています...（止める場合は「⏹ 停止」）');
        const ok = await waitForMs(0, runId);
        if (!ok || runId !== activeRunId) return;
      }
    }
  } catch (err) {
    if (runId === activeRunId) {
      handleDnclError(err, true);
    }
  }
}

function checkTutorialAnswer() {
  const chapter = getCurrentChapter();
  if (!chapter) return;

  resetExecutionState(false);
  const result = evaluateChapter(chapter.id, codeEditor.value, chapter.mission.starterCode);

  if (result.output) {
    renderConsole(result.output);
  }
  if (result.variables) {
    renderWatchTable(result.variables);
  }

  if (result.passed) {
    consecutiveFails = 0;
    clearedChapters.add(chapter.id);
    saveStorageJson(LS_CLEARED, Array.from(clearedChapters));
    refreshModeSelect();
    refreshTutorialStatusBadges();

    const nextCh = getNextChapter();
    const msg = nextCh
      ? `🎉 ${chapter.title} クリア！ ${chapter.mission.reflection}`
      : `🏆 ${chapter.title} クリア！ ${chapter.mission.reflection}`;

    setDunkelState('cleared', msg, { showNextChapter: nextCh !== null });
    if (isMobileTabLayout()) {
      switchMobileTab('output');
    }
    return;
  }

  if (result.reason === 'error' && result.error) {
    handleDnclError(result.error, true);
    return;
  }

  consecutiveFails += 1;
  const shouldSuggestGuide = result.reason === 'unchanged' || consecutiveFails >= 2;
  setDunkelState('error', result.message, {
    hint: result.hint || '「💡 ヒント・答え」や「📖 解説」も参考にしてみよう。',
    suggestGuide: shouldSuggestGuide,
  });
  if (isMobileTabLayout()) {
    switchMobileTab('output');
  }
}

function stepOnce() {
  if (isWaitingStepInput) {
    consoleInputField.focus();
    return;
  }
  errorHighlightLine = null;

  try {
    if (!stepGenerator) {
      renderConsole([]);
      renderWatchTable([]);
      gfxEngine.resetForNewRun();
      keyQueue.length = 0;
      stepGenerator = prepareGenerator();
      if (!stepGenerator) return;
      btnStop.disabled = false;
      btnRunLabel.textContent = '再開';
    }

    const inputVal = pendingStepInputValue;
    pendingStepInputValue = undefined;
    const res = stepGenerator.next(inputVal);
    const payload = res.value;

    if (res.done) {
      stepGenerator = null;
      currentHighlightLine = null;
      stepIndicator.classList.add('hidden');
      btnStop.disabled = true;
      btnRun.disabled = false;
      btnRunLabel.textContent = '実行';
      if (payload) {
        renderConsole(payload.output, payload.richLines, payload.consoleBg);
        renderWatchTable(payload.variables);
      }
      setDunkelState('success', '最後までステップ実行が完了しました！');
      renderEditorOverlay();
      return;
    }

    currentHighlightLine = payload.line;
    if (payload.line) {
      stepIndicator.textContent = `${payload.line}行目`;
      stepIndicator.classList.remove('hidden');
      scrollEditorToLine(payload.line, false);
    }

    renderConsole(payload.output, payload.richLines, payload.consoleBg);
    renderWatchTable(payload.variables);
    setDunkelState('running', payload.narration);
    renderEditorOverlay();

    if (payload.waitInput) {
      isWaitingStepInput = true;
      btnStep.disabled = true;
      btnRun.disabled = true;
      showConsoleInputBox(payload.waitInput.prompt);
    }
  } catch (err) {
    handleDnclError(err, true);
  }
}

function stopExecution() {
  resetExecutionState(true);
  setDunkelState('idle', '実行を停止しました。もう一度「▶ 実行」または「⏭ 1行ずつ」で試してみよう。');
}

function onCodeModified() {
  saveCurrentEditorCode();
  if (stepGenerator !== null || currentHighlightLine !== null || errorHighlightLine !== null) {
    resetExecutionState(true);
    setDunkelState('idle', 'コードを編集しました。「▶ 実行」や「✅ 答え合わせ」で確かめよう。');
  }
  renderEditorOverlay();
}

// ==========================================================================
// 6. チュートリアル & 自由制作モード制御
// ==========================================================================

function getNextChapter() {
  const idx = TUTORIAL_CHAPTERS.findIndex((ch) => ch.id === currentModeValue);
  if (idx === -1 || idx >= TUTORIAL_CHAPTERS.length - 1) return null;
  return TUTORIAL_CHAPTERS[idx + 1];
}

function refreshModeSelect() {
  const prevVal = currentModeValue;
  modeSelect.innerHTML = '';

  if (isTutorialMode()) {
    const tutGroup = document.createElement('optgroup');
    tutGroup.label = '📚 チュートリアル（第1章〜第10章）';
    for (const ch of TUTORIAL_CHAPTERS) {
      const opt = document.createElement('option');
      opt.value = ch.id;
      const mark = clearedChapters.has(ch.id) ? '✅ ' : '';
      opt.textContent = `${mark}${ch.title}`;
      tutGroup.appendChild(opt);
    }
    modeSelect.appendChild(tutGroup);
  } else {
    const freeGroup = document.createElement('optgroup');
    freeGroup.label = '🎨 自由制作・サンプル';
    const blankOpt = document.createElement('option');
    blankOpt.value = 'free:blank';
    blankOpt.textContent = '🎨 自由制作（白紙から書く）';
    freeGroup.appendChild(blankOpt);

    const samples = getSamples(getEffectiveIndexBase());
    for (const s of samples) {
      const opt = document.createElement('option');
      opt.value = `free:sample:${s.id}`;
      opt.textContent = `📝 サンプル：${s.title}`;
      freeGroup.appendChild(opt);
    }
    modeSelect.appendChild(freeGroup);
  }

  modeSelect.value = prevVal;
}

function refreshTutorialStatusBadges() {
  const count = clearedChapters.size;
  const total = TUTORIAL_CHAPTERS.length;
  tutorialProgressBadge.textContent = `達成 ${count}/${total}`;
  progressSummaryText.textContent = `達成状況：${count} / ${total} 章クリア`;

  const ch = getCurrentChapter();
  if (ch) {
    missionClearedPill.classList.toggle('hidden', !clearedChapters.has(ch.id));
  }
}

function updateModeChrome() {
  const inTut = isTutorialMode();
  const ch = getCurrentChapter();

  modeIcon.textContent = inTut ? '📚' : '🎨';
  btnGuide.classList.toggle('hidden', !inTut);
  btnCheck.classList.toggle('hidden', !inTut);
  missionCard.classList.toggle('hidden', !inTut);
  tutorialProgressBadge.classList.toggle('hidden', !inTut);
  fileActions.classList.toggle('hidden', inTut);
  editorPaneTitle.textContent = inTut ? '📝 ミッション編集' : '📝 自由制作エディタ';

  const modeToggleIcon = btnModeToggle.querySelector('.btn-ico');
  if (inTut) {
    if (modeToggleIcon) modeToggleIcon.textContent = '🎨';
    btnModeToggleLabel.textContent = '自由制作へ';
    btnModeToggle.title = '自由制作エディタに戻る';
    btnModeToggle.classList.remove('btn-tutorial-start');
    btnModeToggle.classList.add('btn-tutorial-exit');
  } else {
    if (modeToggleIcon) modeToggleIcon.textContent = '📚';
    btnModeToggleLabel.textContent = 'チュートリアル';
    btnModeToggle.title = '第1章〜第10章のチュートリアルを始める';
    btnModeToggle.classList.add('btn-tutorial-start');
    btnModeToggle.classList.remove('btn-tutorial-exit');
  }

  const effectiveBase = getEffectiveIndexBase();
  indexModeBadge.textContent = inTut
    ? '配列: 0始まり（標準）'
    : `配列: ${effectiveBase}始まり`;

  // 設定画面の 0始まり / 1始まりボタン状態
  indexSegButtons.forEach((btn) => {
    const base = Number(btn.dataset.indexBase);
    btn.classList.toggle('is-active', base === effectiveBase);
    btn.disabled = inTut && base === 1;
  });
  indexSettingDesc.textContent = inTut
    ? '※チュートリアル中は新DNCL標準の「0始まり」に固定されます（自由制作モードで切り替えられます）。'
    : '配列の先頭要素を「0番目」から数えるか「1番目」から数えるか切り替えられます。（新DNCLの標準は 0始まり です）';

  if (ch) {
    missionTitle.textContent = ch.title;
    missionSummary.textContent = ch.mission.prompt;
    missionExpectedChip.textContent = ch.mission.expectedOutput.replace(/\n/g, ' / ');
  }
  refreshTutorialStatusBadges();
}

function activateMode(modeValue, { resetCode = false } = {}) {
  currentModeValue = modeValue;
  consecutiveFails = 0;
  if (isTutorialMode()) {
    lastTutorialChapter = modeValue;
    saveStorageJson(LS_LAST_TUTORIAL, modeValue);
  } else {
    lastFreeMode = modeValue;
    saveStorageJson(LS_LAST_FREE, modeValue);
  }

  refreshModeSelect();
  modeSelect.value = modeValue;
  updateModeChrome();

  const ch = getCurrentChapter();
  if (ch) {
    const existing = !resetCode ? savedCodes[ch.id] : undefined;
    codeEditor.value = existing !== undefined ? existing : ch.mission.starterCode;
    saveCurrentEditorCode();
    resetExecutionState(false);
    setDunkelState(
      'idle',
      `${ch.title}「${ch.theme}」に挑戦しよう！やりながら迷ったら「📖 解説」を開いてみてね。`
    );
  } else if (modeValue === 'free:blank') {
    const existing = !resetCode ? savedCodes['free:blank'] : undefined;
    codeEditor.value =
      existing !== undefined
        ? existing
        : '# 自由制作モード：新DNCLで好きなプログラムを書いてみよう！\n表示する("こんにちは、だんける！")\n';
    saveCurrentEditorCode();
    resetExecutionState(false);
    setDunkelState(
      'idle',
      '自由制作エディタです。コードを書いて「▶ 実行」するか、「📚 チュートリアル」で1〜10章を練習しよう！'
    );
  } else if (modeValue.startsWith('free:sample:')) {
    const sampleId = modeValue.replace('free:sample:', '');
    const samples = getSamples(getEffectiveIndexBase());
    const found = samples.find((s) => s.id === sampleId) || samples[0];
    const existing = !resetCode ? savedCodes[modeValue] : undefined;
    codeEditor.value = existing !== undefined ? existing : found.code;
    saveCurrentEditorCode();
    resetExecutionState(false);
    setDunkelState('idle', `サンプル「${found.title}」を読み込みました。${found.description}`);
  }

  codeEditor.scrollTop = 0;
  codeEditor.scrollLeft = 0;
  renderEditorOverlay();
}

function toggleTutorialMode() {
  if (isTutorialMode()) {
    activateMode(lastFreeMode || 'free:blank');
    return;
  }
  const firstUncleared = TUTORIAL_CHAPTERS.find((ch) => !clearedChapters.has(ch.id));
  const targetId = firstUncleared
    ? firstUncleared.id
    : TUTORIAL_CHAPTERS.some((ch) => ch.id === lastTutorialChapter)
      ? lastTutorialChapter
      : 'ch01';
  activateMode(targetId);
  if (isMobileTabLayout()) {
    switchMobileTab('editor');
  }
}

// ---- JSON 保存・読み込み（自由制作モード用） ----

function formatTimestampForFilename() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function openSaveModal() {
  const defaultTitle = lastLoadedTitle || `dunkel_${formatTimestampForFilename()}`;
  saveTitleInput.value = defaultTitle;
  const lineCount = codeEditor.value.split('\n').length;
  saveMetaInfo.textContent = `内容：${lineCount} 行 / 配列設定：${freeIndexBase}始まり（JSON形式で保存されます）`;
  openModal(saveModal);
  setTimeout(() => {
    saveTitleInput.focus();
    saveTitleInput.select();
  }, 30);
}

function downloadJsonProgram() {
  const rawTitle = saveTitleInput.value.trim();
  const safeBase =
    rawTitle.replace(/[\\/:*?"<>|]/g, '_').replace(/\.json$/i, '').trim() ||
    `dunkel_${formatTimestampForFilename()}`;
  const filename = `${safeBase}.json`;
  lastLoadedTitle = safeBase;

  const payload = {
    app: 'dunkel',
    formatVersion: 1,
    title: safeBase,
    savedAt: new Date().toISOString(),
    indexBase: freeIndexBase,
    code: codeEditor.value,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  closeModal(saveModal);
  setDunkelState('success', `「${filename}」をJSONファイルとして保存しました！`);
}

async function handleJsonFileSelected(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (!data || typeof data.code !== 'string' || (data.app && data.app !== 'dunkel')) {
      setDunkelState(
        'error',
        'このJSONファイルは「だんける」のプログラム形式ではないようです。',
        { hint: 'だんけるの「💾 保存」で作った .json ファイルを選んでください。' }
      );
      if (isMobileTabLayout()) {
        switchMobileTab('output');
      }
      return;
    }

    if (data.indexBase === 0 || data.indexBase === 1) {
      freeIndexBase = data.indexBase;
      saveStorageJson(LS_FREE_BASE, freeIndexBase);
    }

    const baseName = file.name.replace(/\.json$/i, '');
    lastLoadedTitle = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : baseName;

    // 自由制作モードへ読み込む
    currentModeValue = 'free:blank';
    lastFreeMode = 'free:blank';
    saveStorageJson(LS_LAST_FREE, 'free:blank');

    refreshModeSelect();
    modeSelect.value = 'free:blank';
    updateModeChrome();

    codeEditor.value = data.code;
    saveCurrentEditorCode();
    resetExecutionState(false);
    renderEditorOverlay();
    codeEditor.scrollTop = 0;
    codeEditor.scrollLeft = 0;

    setDunkelState(
      'success',
      `「${file.name}」を読み込みました！（配列：${freeIndexBase}始まり）`
    );
  } catch {
    setDunkelState(
      'error',
      'JSONファイルの読み込みに失敗しました。ファイルが壊れているか形式が正しくありません。',
      { hint: '「だんける」で保存した .json ファイルか確認してください。' }
    );
    if (isMobileTabLayout()) {
      switchMobileTab('output');
    }
  } finally {
    fileLoadInput.value = '';
  }
}

function openGuideModal() {
  const ch = getCurrentChapter();
  if (!ch) return;

  guideThemePill.textContent = ch.theme;
  guideModalTitle.textContent = `📖 ${ch.title} の解説`;
  guideGoal.textContent = ch.guide.goal;
  guideObjectives.innerHTML = ch.guide.objectives
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('');
  guideExplanation.textContent = ch.guide.explanation;
  guideAnalogy.textContent = `💡 たとえ話：${ch.guide.analogy}`;
  guideExampleCode.textContent = ch.guide.exampleCode;
  guidePitfall.textContent = `⚠ つまずき注意：${ch.guide.pitfall}`;

  openModal(guideModal);
}

function openHintsModal() {
  const ch = getCurrentChapter();
  if (!ch) return;

  hintsMissionPrompt.textContent = ch.mission.prompt;
  hintsExpectedOutput.textContent = ch.mission.expectedOutput;

  // 開くたびにヒント・模範解答アコーディオンを閉じた初期状態にする
  panelHint1.textContent = ch.mission.hints[0] || '';
  panelHint2.textContent = ch.mission.hints[1] || '';
  answerCodePreview.textContent = ch.mission.modelAnswer;

  panelHint1.classList.add('hidden');
  panelHint2.classList.add('hidden');
  panelAnswer.classList.add('hidden');
  btnRevealHint1.textContent = '💡 ヒント1（考え方）を見る';
  btnRevealHint2.textContent = '🔑 ヒント2（使う命令）を見る';
  btnRevealAnswer.textContent = '👀 模範解答を見る';

  openModal(hintsModal);
}

function setFreeIndexBase(newBase) {
  if (isTutorialMode()) return;
  const oldBase = freeIndexBase;
  freeIndexBase = newBase === 1 ? 1 : 0;
  saveStorageJson(LS_FREE_BASE, freeIndexBase);

  if (currentModeValue.startsWith('free:sample:')) {
    const sampleId = currentModeValue.replace('free:sample:', '');
    const oldSamples = getSamples(oldBase);
    const oldFound = oldSamples.find((s) => s.id === sampleId);
    if (oldFound && codeEditor.value === oldFound.code) {
      const newFound = getSamples(freeIndexBase).find((s) => s.id === sampleId);
      if (newFound) {
        codeEditor.value = newFound.code;
        saveCurrentEditorCode();
      }
    }
  }

  refreshModeSelect();
  updateModeChrome();
  resetExecutionState(true);
  if (isManualMode && activeManualCategory === 'chart') {
    renderManual();
  }
  setDunkelState('idle', `配列の開始インデックスを「${freeIndexBase}始まり」に切り替えました。`);
}

function openModal(modalEl) {
  modalEl.classList.remove('hidden');
}

function closeModal(modalEl) {
  modalEl.classList.add('hidden');
}

// ==========================================================================
// 7. 初期化 & イベント登録
// ==========================================================================

function init() {
  setupViewportAndTouchGuards();
  setupCacheControlAndPwa();

  clearedChapters = new Set(loadStorageJson(LS_CLEARED, []));
  savedCodes = loadStorageJson(LS_SAVED_CODES, {});
  freeIndexBase = loadStorageJson(LS_FREE_BASE, 0) === 1 ? 1 : 0;

  const storedLastFree = loadStorageJson(LS_LAST_FREE, 'free:blank');
  lastFreeMode =
    storedLastFree === 'free:blank' || String(storedLastFree).startsWith('free:sample:')
      ? storedLastFree
      : 'free:blank';

  const storedLastTut = loadStorageJson(LS_LAST_TUTORIAL, 'ch01');
  lastTutorialChapter = TUTORIAL_CHAPTERS.some((ch) => ch.id === storedLastTut)
    ? storedLastTut
    : 'ch01';

  // 起動時は常に自由制作エディタから起動
  activateMode(lastFreeMode);

  // エディタイベント（日本語IME確定後に全角記号・引用符・空白・演算子スペースを自動変換）
  codeEditor.addEventListener('compositionstart', () => {
    isImeComposing = true;
  });
  codeEditor.addEventListener('compositionend', () => {
    isImeComposing = false;
    normalizeEditorInPlace(true);
    onCodeModified();
  });
  codeEditor.addEventListener('input', (e) => {
    if (!isImeComposing && !e.isComposing) {
      const isDelete = Boolean(e.inputType && e.inputType.startsWith('delete'));
      normalizeEditorInPlace(!isDelete);
    }
    onCodeModified();
  });
  codeEditor.addEventListener('scroll', syncEditorScroll);
  codeEditor.addEventListener('keydown', handleEditorKeydown);
  codeEditor.addEventListener('click', syncManualToCursor);
  codeEditor.addEventListener('keyup', syncManualToCursor);

  // オンラインマニュアル操作
  btnManual.addEventListener('click', () => {
    if (isManualMode) {
      closeManualMode();
    } else {
      openManualMode();
    }
  });
  btnCloseManual.addEventListener('click', closeManualMode);
  manualSearchInput.addEventListener('input', () => {
    manualSearchQuery = manualSearchInput.value.trim();
    btnManualSearchClear.classList.toggle('hidden', manualSearchQuery === '');
    renderManual();
  });
  btnManualSearchClear.addEventListener('click', () => {
    manualSearchQuery = '';
    manualSearchInput.value = '';
    btnManualSearchClear.classList.add('hidden');
    renderManual();
  });
  btnTryCancel.addEventListener('click', () => {
    pendingTryEntry = null;
    closeModal(trySampleModal);
  });
  btnTryOk.addEventListener('click', () => {
    const entry = pendingTryEntry;
    pendingTryEntry = null;
    closeModal(trySampleModal);
    if (entry) applyAndRunManualSample(entry);
  });
  trySampleModal.addEventListener('click', (e) => {
    if (e.target === trySampleModal) {
      pendingTryEntry = null;
      closeModal(trySampleModal);
    }
  });
  renderManualIndexRail();
  renderManual();

  // 入力補助バー
  helperBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.helper-btn');
    if (!btn) return;
    if (btn.dataset.action === 'indent') {
      adjustLineIndent(1);
      return;
    }
    if (btn.dataset.action === 'outdent') {
      adjustLineIndent(-1);
      return;
    }
    if (btn.dataset.insert !== undefined) {
      const offset = Number(btn.dataset.cursor || 0);
      insertAtCursor(btn.dataset.insert, offset);
    }
  });

  // モード・章切り替え
  modeSelect.addEventListener('change', () => {
    activateMode(modeSelect.value);
  });

  // ミッションカード操作
  btnGuide.addEventListener('click', openGuideModal);
  btnMissionGuide.addEventListener('click', openGuideModal);
  btnDunkelGuide.addEventListener('click', openGuideModal);
  btnDunkelManual.addEventListener('click', (e) => {
    e.stopPropagation();
    if (pendingManualTarget) {
      openManualMode({
        focusCategory: pendingManualTarget.category,
        highlightId: pendingManualTarget.entryId,
      });
    } else {
      openManualMode();
    }
  });
  btnMissionHints.addEventListener('click', openHintsModal);

  btnMissionReset.addEventListener('click', () => {
    const ch = getCurrentChapter();
    if (!ch) return;
    codeEditor.value = ch.mission.starterCode;
    saveCurrentEditorCode();
    consecutiveFails = 0;
    resetExecutionState(false);
    setDunkelState('idle', '初期コードに戻しました。もう一度挑戦してみよう！');
  });

  btnMissionToggle.addEventListener('click', () => {
    const collapsed = missionBody.classList.toggle('hidden');
    btnMissionToggle.textContent = collapsed ? '▾' : '▴';
    btnMissionToggle.setAttribute('aria-expanded', String(!collapsed));
  });

  btnNextChapter.addEventListener('click', () => {
    const nextCh = getNextChapter();
    if (nextCh) {
      activateMode(nextCh.id);
      if (isMobileTabLayout()) {
        switchMobileTab('editor');
      }
    }
  });

  // 解説モーダル
  btnCloseGuide.addEventListener('click', () => closeModal(guideModal));
  btnGuideUnderstand.addEventListener('click', () => {
    closeModal(guideModal);
    codeEditor.focus();
  });
  guideModal.addEventListener('click', (e) => {
    if (e.target === guideModal) closeModal(guideModal);
  });

  // ヒント・解答モーダル
  btnCloseHints.addEventListener('click', () => closeModal(hintsModal));
  hintsModal.addEventListener('click', (e) => {
    if (e.target === hintsModal) closeModal(hintsModal);
  });

  btnRevealHint1.addEventListener('click', () => {
    const hidden = panelHint1.classList.toggle('hidden');
    btnRevealHint1.textContent = hidden
      ? '💡 ヒント1（考え方）を見る'
      : '💡 ヒント1（考え方）をとじる';
  });
  btnRevealHint2.addEventListener('click', () => {
    const hidden = panelHint2.classList.toggle('hidden');
    btnRevealHint2.textContent = hidden
      ? '🔑 ヒント2（使う命令）を見る'
      : '🔑 ヒント2（使う命令）をとじる';
  });
  btnRevealAnswer.addEventListener('click', () => {
    const hidden = panelAnswer.classList.toggle('hidden');
    btnRevealAnswer.textContent = hidden
      ? '👀 模範解答を見る'
      : '👀 模範解答をとじる';
  });
  btnApplyAnswer.addEventListener('click', () => {
    const ch = getCurrentChapter();
    if (!ch) return;
    codeEditor.value = ch.mission.modelAnswer;
    saveCurrentEditorCode();
    resetExecutionState(false);
    closeModal(hintsModal);
    setDunkelState('idle', '模範解答をエディタに反映しました。「✅ 答え合わせ」で動きを確かめよう！');
  });

  // 実行コントロール & チュートリアル切替 & JSON保存/読込
  btnRun.addEventListener('click', runAll);
  btnCheck.addEventListener('click', checkTutorialAnswer);
  btnModeToggle.addEventListener('click', toggleTutorialMode);
  btnStep.addEventListener('click', stepOnce);
  btnStop.addEventListener('click', stopExecution);

  btnSaveJson.addEventListener('click', openSaveModal);
  btnCloseSave.addEventListener('click', () => closeModal(saveModal));
  btnSaveCancel.addEventListener('click', () => closeModal(saveModal));
  btnSaveDownload.addEventListener('click', downloadJsonProgram);
  saveTitleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      downloadJsonProgram();
    }
  });
  saveModal.addEventListener('click', (e) => {
    if (e.target === saveModal) closeModal(saveModal);
  });

  btnLoadJson.addEventListener('click', () => {
    fileLoadInput.value = '';
    fileLoadInput.click();
  });
  fileLoadInput.addEventListener('change', () => {
    const file = fileLoadInput.files && fileLoadInput.files[0];
    handleJsonFileSelected(file);
  });

  btnClearOutput.addEventListener('click', () => {
    renderConsole([]);
    gfxEngine.resetForNewRun();
  });

  btnViewConsole.addEventListener('click', () => switchOutputView('console'));
  btnViewGraphic.addEventListener('click', () => switchOutputView('graphic'));

  btnOpenGfxWindow.addEventListener('click', () => {
    if (gfxWindowOpen && !gfxWindowMinimized) {
      minimizeGraphicWindow();
    } else {
      openGraphicWindow();
    }
  });
  btnUndockGfx.addEventListener('click', () => applyGraphicDisplayMode('window', { openIfNeeded: true }));
  btnGfxDock.addEventListener('click', () => applyGraphicDisplayMode('dock', { openIfNeeded: true }));
  btnGfxMinimize.addEventListener('click', minimizeGraphicWindow);
  btnGfxClose.addEventListener('click', closeGraphicWindow);
  btnGfxRestore.addEventListener('click', openGraphicWindow);
  btnGfxMinClose.addEventListener('click', closeGraphicWindow);
  btnGfxSize.addEventListener('click', () => {
    const nextOrder = { std: 'large', large: 'max', max: 'std', custom: 'std' };
    applyGraphicSizePreset(nextOrder[gfxWindowSize] || 'std', false);
  });
  btnGfxKeypad.addEventListener('click', toggleKeypadVisibility);
  setupGraphicWindowInteractions();

  btnUploadImage.addEventListener('click', () => {
    imageUploadInput.value = '';
    imageUploadInput.click();
  });
  imageUploadInput.addEventListener('change', () => {
    const file = imageUploadInput.files && imageUploadInput.files[0];
    if (!file) return;
    const assetName = file.name.replace(/\.[^.]+$/, '').replace(/["\\]/g, '').trim() || 'custom';
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await gfxEngine.registerCustomImage(assetName, String(reader.result));
        renderGraphicAssetChips();
        if (gfxDisplayMode === 'dock') {
          switchOutputView('graphic');
        } else {
          openGraphicWindow();
        }
        setDunkelState(
          'success',
          `画像「${assetName}」を読み込みました！ 画像を表示("${assetName}", 0, 0) や スプライト作成(1, "${assetName}") で使えます。`
        );
      } catch (err) {
        setDunkelState('error', `画像の読み込みに失敗しました：${err.message}`);
      }
    };
    reader.readAsDataURL(file);
  });
  renderGraphicAssetChips();
  applyGraphicDisplayMode(gfxDisplayMode, { openIfNeeded: false });

  // 対話型入力バー & 仮想キーパッド & 物理キーボード取得
  btnConsoleInputSend.addEventListener('click', submitConsoleInput);
  consoleInputField.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      submitConsoleInput();
    }
  });

  btnToggleKeypad.addEventListener('click', toggleKeypadVisibility);

  const stopVkeyRepeat = () => {
    if (vkeyHoldInterval !== null) {
      clearInterval(vkeyHoldInterval);
      vkeyHoldInterval = null;
    }
    virtualKeypad.querySelectorAll('.vkey-btn.is-pressed').forEach((b) => b.classList.remove('is-pressed'));
  };

  virtualKeypad.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.vkey-btn');
    if (!btn) return;
    e.preventDefault();
    stopVkeyRepeat();
    const k = btn.dataset.vkey;
    btn.classList.add('is-pressed');
    pushKeyToQueue(k);
    vkeyHoldInterval = setInterval(() => pushKeyToQueue(k), 120);
  });
  window.addEventListener('pointerup', stopVkeyRepeat);
  window.addEventListener('pointercancel', stopVkeyRepeat);

  window.addEventListener('keydown', (e) => {
    if (stepGenerator === null) return;
    const active = document.activeElement;
    if (
      active === codeEditor ||
      active === consoleInputField ||
      active === saveTitleInput ||
      active === modeSelect
    ) {
      return;
    }
    const keyMap = {
      ArrowLeft: '←',
      ArrowUp: '↑',
      ArrowDown: '↓',
      ArrowRight: '→',
    };
    if (Object.prototype.hasOwnProperty.call(keyMap, e.key)) {
      e.preventDefault();
      pushKeyToQueue(keyMap[e.key]);
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      pushKeyToQueue(' ');
      return;
    }
    if (e.key === 'Enter') {
      pushKeyToQueue('Enter');
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      pushKeyToQueue(e.key);
    }
  });

  btnClear.addEventListener('click', () => openModal(confirmModal));
  btnConfirmCancel.addEventListener('click', () => closeModal(confirmModal));
  btnConfirmOk.addEventListener('click', () => {
    codeEditor.value = '';
    saveCurrentEditorCode();
    resetExecutionState(false);
    setDunkelState('idle', 'コードをクリアしました。新しいプログラムを書いてみよう。');
    closeModal(confirmModal);
    codeEditor.focus();
  });

  // エラーカードクリックで行へジャンプ（ボタンクリック時は除く）
  dunkelCard.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    const lineStr = dunkelCard.dataset.jumpLine;
    if (!lineStr) return;
    const lineNo = Number(lineStr);
    if (isMobileTabLayout()) {
      switchMobileTab('editor');
    }
    setTimeout(() => scrollEditorToLine(lineNo, true), 40);
  });

  // モバイルタブ & ステータスバー
  mobileTabs.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('.mobile-tab');
    if (!tabBtn) return;
    switchMobileTab(tabBtn.dataset.tab);
  });

  mobileStatusBar.addEventListener('click', () => switchMobileTab('output'));

  // 設定・進捗リセット・全画面・PWA
  btnSettings.addEventListener('click', () => openModal(settingsModal));
  btnCloseSettings.addEventListener('click', () => closeModal(settingsModal));
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeModal(settingsModal);
  });

  indexSegButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setFreeIndexBase(Number(btn.dataset.indexBase));
    });
  });

  btnResetProgress.addEventListener('click', () => {
    clearedChapters.clear();
    saveStorageJson(LS_CLEARED, []);
    refreshModeSelect();
    refreshTutorialStatusBadges();
    setDunkelState('idle', 'チュートリアルの達成記録（✅）をリセットしました。');
  });

  btnFullscreen.addEventListener('click', toggleFullscreen);
  btnModalFullscreen.addEventListener('click', toggleFullscreen);
  btnInstallPwa.addEventListener('click', triggerPwaInstall);
  btnModalInstall.addEventListener('click', triggerPwaInstall);
  btnForceRefresh.addEventListener('click', forceHardRefresh);

  btnCloseIosFs.addEventListener('click', () => closeModal(iosFsModal));
  btnIosFsOk.addEventListener('click', () => closeModal(iosFsModal));
  iosFsModal.addEventListener('click', (e) => {
    if (e.target === iosFsModal) closeModal(iosFsModal);
  });
}

init();
