/**
 * だんける (Dunkel) - メインUIコントローラ
 *
 * - iPad Safari アドレスバー・タブバー対応（visualViewportによる動的高さ調整）
 * - ピンチイン/アウト・ページスクロール完全抑止（エディタ・コンソール内のみスクロール可）
 * - 厳格なキャッシュ削除/無効化 & PWAインストール/全画面対応
 * - ステップ実行・変数ウォッチ・だんけるエラーガイド・入力補助バー
 */

import { tokenize } from './engine/lexer.js?v=20261216-02';
import { parse } from './engine/parser.js?v=20261216-02';
import { createInterpreter } from './engine/interpreter.js?v=20261216-02';
import { DnclError } from './engine/errors.js?v=20261216-02';
import { getSamples } from './samples.js?v=20261216-02';

// ---- DOM 参照 ----
const codeEditor = document.getElementById('code-editor');
const editorBackdrop = document.getElementById('editor-backdrop');
const lineNumbersEl = document.getElementById('line-numbers');
const helperBar = document.getElementById('helper-bar');
const sampleSelect = document.getElementById('sample-select');
const indexModeBadge = document.getElementById('index-mode-badge');
const stepIndicator = document.getElementById('step-indicator');

const btnRun = document.getElementById('btn-run');
const btnRunLabel = document.getElementById('btn-run-label');
const btnStep = document.getElementById('btn-step');
const btnStop = document.getElementById('btn-stop');
const btnClear = document.getElementById('btn-clear');
const btnClearOutput = document.getElementById('btn-clear-output');

const btnFullscreen = document.getElementById('btn-fullscreen');
const btnInstallPwa = document.getElementById('btn-install-pwa');
const btnSettings = document.getElementById('btn-settings');

const consoleOutput = document.getElementById('console-output');
const dunkelCard = document.getElementById('dunkel-card');
const dunkelMsg = document.getElementById('dunkel-msg');
const dunkelHint = document.getElementById('dunkel-hint');
const dunkelJumpHint = document.getElementById('dunkel-jump-hint');

const watchTbody = document.getElementById('watch-tbody');
const watchCount = document.getElementById('watch-count');

const workspace = document.getElementById('workspace');
const mobileTabs = document.getElementById('mobile-tabs');
const badgeOutput = document.getElementById('badge-output');
const badgeWatch = document.getElementById('badge-watch');
const mobileStatusBar = document.getElementById('mobile-status-bar');
const mobileStatusText = document.getElementById('mobile-status-text');

const settingsModal = document.getElementById('settings-modal');
const btnCloseSettings = document.getElementById('btn-close-settings');
const btnModalFullscreen = document.getElementById('btn-modal-fullscreen');
const btnModalInstall = document.getElementById('btn-modal-install');
const btnForceRefresh = document.getElementById('btn-force-refresh');
const appVersionText = document.getElementById('app-version-text');
const indexSegButtons = document.querySelectorAll('.seg-btn[data-index-base]');

const confirmModal = document.getElementById('confirm-modal');
const btnConfirmCancel = document.getElementById('btn-confirm-cancel');
const btnConfirmOk = document.getElementById('btn-confirm-ok');

const iosFsModal = document.getElementById('ios-fs-modal');
const btnCloseIosFs = document.getElementById('btn-close-ios-fs');
const btnIosFsOk = document.getElementById('btn-ios-fs-ok');

// ---- アプリ状態 ----
let indexBase = 0;
let currentSampleId = 'hello';
let stepGenerator = null;
let currentHighlightLine = null;
let errorHighlightLine = null;
let lastOutputCount = 0;
let deferredInstallPrompt = null;
let swRegistration = null;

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
  window.addEventListener('resize', updateAppHeight);
  window.addEventListener('orientationchange', () => {
    setTimeout(updateAppHeight, 120);
    setTimeout(updateAppHeight, 350);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateAppHeight);
    window.visualViewport.addEventListener('scroll', updateAppHeight);
  }

  // iOS Safari ピンチズームジェスチャ抑止
  for (const evName of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(evName, (e) => e.preventDefault(), { passive: false });
  }

  // トラックパッド・Ctrl+ホイール拡大抑止
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // タッチ移動での画面全体スクロール・バウンス・マルチタッチピンチ抑止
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

      // 横スクロール専用バー（おたすけバー）の縦引っ張り防止
      if (scrollEl === helperBar) {
        if (Math.abs(dy) > Math.abs(dx) || !canScrollX) {
          e.preventDefault();
        }
        return;
      }

      // 端でのオーバースクロール（Safari全体のバウンス）を防止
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

  // ダブルタップ拡大防止（ボタン連打時に起きないようにする）
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      if (e.target === codeEditor || e.target.tagName === 'SELECT') return;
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
  // Service Worker 登録（HTTPキャッシュを無視して常に最新確認）
  if ('serviceWorker' in navigator) {
    try {
      swRegistration = await navigator.serviceWorker.register('./sw.js', {
        updateViaCache: 'none',
      });
      await swRegistration.update();
    } catch {
      // file:// 等で開かれた場合はスキップ
    }
  }

  // version.json を no-store で取得し、更新があればキャッシュ削除＋自動リロード
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const info = await res.json();
      appVersionText.textContent = `v${info.version} (${info.build})`;

      let prevBuild = null;
      try {
        prevBuild = localStorage.getItem('dunkel_app_build');
      } catch {
        prevBuild = null;
      }

      if (prevBuild && prevBuild !== info.build) {
        await purgeAllBrowserCaches();
        try {
          localStorage.setItem('dunkel_app_build', info.build);
        } catch {
          // ignore
        }
        const url = new URL(window.location.href);
        url.searchParams.set('v', info.build);
        window.location.replace(url.toString());
        return;
      }

      try {
        localStorage.setItem('dunkel_app_build', info.build);
      } catch {
        // ignore
      }
    }
  } catch {
    appVersionText.textContent = 'v0.1.0 (オフライン/ローカル)';
  }

  // Android Chrome PWA インストールプロンプト捕捉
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

  // iPad / iPhone Safari では requestFullscreen が無い場合がある
  const isIos =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (requestFn && !isIos) {
    try {
      await requestFn.call(docEl);
      return;
    } catch {
      // fallback below
    }
  }

  // iOS Safari 等では「ホーム画面に追加」ガイドを表示
  closeModal(settingsModal);
  openModal(iosFsModal);
}

async function forceHardRefresh() {
  btnForceRefresh.disabled = true;
  btnForceRefresh.textContent = '🔄 おそうじ中...';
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
// 3. エディタ描画・シンタックスハイライト・行ハイライト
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

const HL_BUILTINS = new Set(['表示する', '長さ', '要素数', '整数', '実数', '文字列', '乱数']);

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightLineContent(line) {
  let out = '';
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // 罫線ガイド
    if ('│├└┃┣┗'.includes(ch)) {
      out += `<span class="tok-box">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }

    // コメント
    if (ch === '#' || ch === '＃') {
      out += `<span class="tok-comment">${escapeHtml(line.slice(i))}</span>`;
      break;
    }

    // 文字列
    if (ch === '"' || ch === "'" || ch === '「' || ch === '“' || ch === '‘') {
      const close =
        ch === '「' ? '」' : ch === '“' ? '”' : ch === '‘' ? '’' : ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === close || (ch === '“' && line[j] === '"') || (ch === '‘' && line[j] === "'")) {
          j += 1;
          break;
        }
        j += 1;
      }
      out += `<span class="tok-string">${escapeHtml(line.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // 数字
    if (/[0-9０-９]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[0-9０-９.．]/.test(line[j])) {
        j += 1;
      }
      out += `<span class="tok-number">${escapeHtml(line.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // 演算子・記号
    if ('=＝+＋-－−*＊×/／÷%％<>＜＞!！≠≦≧←:：'.includes(ch)) {
      out += `<span class="tok-op">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }

    // 単語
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

  const numHtml = lines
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

  const bdHtml = lines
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

  lineNumbersEl.innerHTML = numHtml;
  editorBackdrop.innerHTML = bdHtml;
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

  const nextVal = val.slice(0, start) + text + val.slice(end);
  codeEditor.value = nextVal;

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

    // コロン「:」または「：」で終わる行のつぎは自動で4スペース字下げ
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

function setDunkelState(state, message, hint = '', jumpLine = null) {
  dunkelCard.classList.remove('is-idle', 'is-running', 'is-success', 'is-error');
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

  // スマホ縦向きミニステータスバーの同期
  if (state === 'error' || state === 'running' || state === 'success') {
    mobileStatusBar.classList.remove('hidden', 'is-error');
    if (state === 'error') {
      mobileStatusBar.classList.add('is-error');
      badgeOutput.classList.remove('hidden');
    } else {
      badgeOutput.classList.add('hidden');
    }
    mobileStatusText.textContent =
      state === 'error' ? `🦉 ${message}` : `🦉 ${message}`;
  } else {
    mobileStatusBar.classList.add('hidden');
    badgeOutput.classList.add('hidden');
  }
}

function renderConsole(lines) {
  if (!lines || lines.length === 0) {
    consoleOutput.innerHTML =
      '<div class="console-empty">「▶ うごかす」をおすと、ここにけっかがでるよ！</div>';
    lastOutputCount = 0;
    return;
  }

  const html = lines
    .map((line, idx) => {
      const isNew = idx >= lastOutputCount;
      const cls = isNew ? 'console-line console-line-new' : 'console-line';
      return `<div class="${cls}">${escapeHtml(line) || '&nbsp;'}</div>`;
    })
    .join('');

  lastOutputCount = lines.length;
  consoleOutput.innerHTML = html;
  consoleOutput.scrollTop = consoleOutput.scrollHeight;
}

function renderWatchTable(variables) {
  if (!variables || variables.length === 0) {
    watchCount.textContent = '0こ';
    badgeWatch.classList.add('hidden');
    watchTbody.innerHTML =
      '<tr class="watch-empty-row"><td colspan="3">プログラムをうごかすと、へんすう（箱）のなかみが リアルタイムでみえるよ！</td></tr>';
    return;
  }

  watchCount.textContent = `${variables.length}こ`;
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
  if (tabName === 'editor') {
    setTimeout(syncEditorScroll, 20);
  }
}

function isMobileTabLayout() {
  return window.innerWidth <= 720;
}

// ==========================================================================
// 5. 実行制御（一括実行 / 1行ずつ / 停止）
// ==========================================================================

function resetExecutionState(keepOutput = false) {
  stepGenerator = null;
  currentHighlightLine = null;
  errorHighlightLine = null;
  stepIndicator.classList.add('hidden');
  btnStop.disabled = true;
  btnRunLabel.textContent = 'うごかす';
  if (!keepOutput) {
    renderConsole([]);
    renderWatchTable([]);
  }
  renderEditorOverlay();
}

function handleDnclError(err) {
  const line = err instanceof DnclError ? err.line : 1;
  const msg = err instanceof DnclError ? err.message : `エラーが起きたよ：${err.message}`;
  const hint = err instanceof DnclError ? err.hint : '';

  stepGenerator = null;
  currentHighlightLine = null;
  errorHighlightLine = line;
  stepIndicator.classList.add('hidden');
  btnStop.disabled = true;
  btnRunLabel.textContent = 'うごかす';

  renderEditorOverlay();
  scrollEditorToLine(line, false);
  setDunkelState('error', msg, hint, line);

  if (isMobileTabLayout()) {
    switchMobileTab('output');
  }
}

function prepareGenerator() {
  const code = codeEditor.value;
  if (!code.trim()) {
    setDunkelState('idle', 'まだプログラムがかかれていないよ！おてほんをえらぶか、かいてみてね。');
    return null;
  }

  const tokens = tokenize(code);
  const ast = parse(tokens);
  return createInterpreter(ast, { indexBase, maxSteps: 10000 });
}

function runAll() {
  errorHighlightLine = null;

  try {
    if (!stepGenerator) {
      renderConsole([]);
      renderWatchTable([]);
      stepGenerator = prepareGenerator();
      if (!stepGenerator) return;
    }

    let res = stepGenerator.next();
    let finalPayload = res.value;
    while (!res.done) {
      finalPayload = res.value;
      res = stepGenerator.next();
    }
    finalPayload = res.value || finalPayload;

    stepGenerator = null;
    currentHighlightLine = null;
    stepIndicator.classList.add('hidden');
    btnStop.disabled = true;
    btnRunLabel.textContent = 'うごかす';

    if (finalPayload) {
      renderConsole(finalPayload.output);
      renderWatchTable(finalPayload.variables);
      setDunkelState(
        'success',
        finalPayload.output.length > 0
          ? `ぜんぶ うまく うごいたね！（${finalPayload.steps}ステップでかんりょう）`
          : `エラーなく うごいたよ！（がめんに出すときは「表示する(...)」をつかってね）`
      );
    }

    renderEditorOverlay();
    if (isMobileTabLayout()) {
      switchMobileTab('output');
    }
  } catch (err) {
    handleDnclError(err);
  }
}

function stepOnce() {
  errorHighlightLine = null;

  try {
    if (!stepGenerator) {
      renderConsole([]);
      renderWatchTable([]);
      stepGenerator = prepareGenerator();
      if (!stepGenerator) return;
      btnStop.disabled = false;
      btnRunLabel.textContent = 'つづき';
    }

    const res = stepGenerator.next();
    const payload = res.value;

    if (res.done) {
      stepGenerator = null;
      currentHighlightLine = null;
      stepIndicator.classList.add('hidden');
      btnStop.disabled = true;
      btnRunLabel.textContent = 'うごかす';
      if (payload) {
        renderConsole(payload.output);
        renderWatchTable(payload.variables);
      }
      setDunkelState('success', 'ぜんぶ うまく うごいたね！1ぎょうずつ よくたしかめられたよ！');
      renderEditorOverlay();
      return;
    }

    currentHighlightLine = payload.line;
    if (payload.line) {
      stepIndicator.textContent = `${payload.line}ぎょうめ`;
      stepIndicator.classList.remove('hidden');
      scrollEditorToLine(payload.line, false);
    }

    renderConsole(payload.output);
    renderWatchTable(payload.variables);
    setDunkelState('running', payload.narration);
    renderEditorOverlay();
  } catch (err) {
    handleDnclError(err);
  }
}

function stopExecution() {
  resetExecutionState(true);
  setDunkelState('idle', 'うごきを とめたよ！また「▶ うごかす」や「⏭ 1ぎょうずつ」をおしてね。');
}

function onCodeModified() {
  if (stepGenerator !== null || currentHighlightLine !== null || errorHighlightLine !== null) {
    resetExecutionState(true);
    setDunkelState('idle', 'プログラムをなおしたね！「▶ うごかす」でたしかめてみよう。');
  }
  renderEditorOverlay();
}

// ==========================================================================
// 6. サンプル & 設定モーダル
// ==========================================================================

function populateSamples(selectId = currentSampleId) {
  const samples = getSamples(indexBase);
  sampleSelect.innerHTML = '';
  for (const s of samples) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.title;
    sampleSelect.appendChild(opt);
  }
  const exists = samples.some((s) => s.id === selectId);
  sampleSelect.value = exists ? selectId : samples[0].id;
  currentSampleId = sampleSelect.value;
}

function loadSelectedSample() {
  const samples = getSamples(indexBase);
  const found = samples.find((s) => s.id === sampleSelect.value);
  if (!found) return;
  currentSampleId = found.id;
  codeEditor.value = found.code;
  resetExecutionState(false);
  setDunkelState('idle', `おてほん「${found.title}」をよみこんだよ！ ${found.description}`);
  codeEditor.scrollTop = 0;
  codeEditor.scrollLeft = 0;
  renderEditorOverlay();
}

function setIndexBase(newBase) {
  indexBase = newBase === 1 ? 1 : 0;
  indexModeBadge.textContent = `配列: ${indexBase}ばんめから`;
  indexSegButtons.forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.indexBase) === indexBase);
  });

  // 現在サンプルがそのままなら、新しい開始番号に合わせて更新してあげる
  const oldSamples = getSamples(indexBase === 1 ? 0 : 1);
  const matchingOld = oldSamples.find((s) => s.id === currentSampleId);
  const wasUneditedSample = matchingOld && codeEditor.value === matchingOld.code;

  populateSamples(currentSampleId);
  if (wasUneditedSample) {
    loadSelectedSample();
  } else {
    resetExecutionState(true);
    setDunkelState('idle', `配列のばんごうを「${indexBase}ばんめから」にきりかえたよ！`);
  }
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

  populateSamples('hello');
  loadSelectedSample();

  // エディタイベント
  codeEditor.addEventListener('input', onCodeModified);
  codeEditor.addEventListener('scroll', syncEditorScroll);
  codeEditor.addEventListener('keydown', handleEditorKeydown);

  // 入力おたすけバー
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

  // サンプル切り替え
  sampleSelect.addEventListener('change', loadSelectedSample);

  // 実行コントロール
  btnRun.addEventListener('click', runAll);
  btnStep.addEventListener('click', stepOnce);
  btnStop.addEventListener('click', stopExecution);

  btnClearOutput.addEventListener('click', () => {
    renderConsole([]);
  });

  btnClear.addEventListener('click', () => openModal(confirmModal));
  btnConfirmCancel.addEventListener('click', () => closeModal(confirmModal));
  btnConfirmOk.addEventListener('click', () => {
    codeEditor.value = '';
    resetExecutionState(false);
    setDunkelState('idle', 'ぜんぶ消したよ！あたらしいプログラムをかいてみよう。');
    closeModal(confirmModal);
    codeEditor.focus();
  });

  // エラーカードクリックで行へジャンプ
  dunkelCard.addEventListener('click', () => {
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

  mobileStatusBar.addEventListener('click', () => {
    switchMobileTab('output');
  });

  // 設定・全画面・PWA
  btnSettings.addEventListener('click', () => openModal(settingsModal));
  btnCloseSettings.addEventListener('click', () => closeModal(settingsModal));
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeModal(settingsModal);
  });

  indexSegButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setIndexBase(Number(btn.dataset.indexBase));
    });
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
