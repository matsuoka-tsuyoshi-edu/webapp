/**
 * りずむクエスト - 1週間のせいかつリズムを整えよう！
 * 小学生向けタイムライン習慣ビジュアライザー (iPad横向きSafari最適化 / スマホ縦横対応 / ロイロ連携 / QR / PWA)
 */

const APP_VERSION = '20261210-3';
const STORAGE_KEY_BLOCKS = 'rizumu_quest_blocks_v8';
const STORAGE_KEY_VERSION = 'rizumu_quest_app_version';
const STORAGE_KEY_SLEEP_MODE = 'rizumu_quest_sleep_mode';

// 1. 曜日・カテゴリ定義
const DAYS = [
  { id: 'sun', name: '日曜日', short: '日', badgeClass: 'sun' },
  { id: 'mon', name: '月曜日', short: '月', badgeClass: '' },
  { id: 'tue', name: '火曜日', short: '火', badgeClass: '' },
  { id: 'wed', name: '水曜日', short: '水', badgeClass: '' },
  { id: 'thu', name: '木曜日', short: '木', badgeClass: '' },
  { id: 'fri', name: '金曜日', short: '金', badgeClass: '' },
  { id: 'sat', name: '土曜日', short: '土', badgeClass: 'sat' }
];

const CATEGORIES = {
  sleep: { id: 'sleep', name: 'すいみん', color: '#2563eb', icon: 'fa-moon' },
  meal: { id: 'meal', name: 'ごはん', color: '#ea580c', icon: 'fa-utensils' },
  study: { id: 'study', name: '勉強', color: '#7c3aed', icon: 'fa-book-open' },
  play: { id: 'play', name: 'スクリーンタイム', color: '#059669', icon: 'fa-mobile-screen-button' },
  exercise: { id: 'exercise', name: '運動', color: '#dc2626', icon: 'fa-person-running' }
};

// 2. アプリ状態
let state = {
  viewMode: 'week', // 'week' | 'day'
  selectedDayIndex: 1, // デフォルト: 月曜日
  activeCategory: 'sleep',
  snapMinutes: 15,
  sleepCalcMode: 'morning_wake', // 'morning_wake' | 'night_start'
  blocks: [],
  editingBlockId: null,
  isPhone: false,
  deferredInstallPrompt: null,
  latestResultDataUrl: '',
  latestResultFile: null,
  latestResultFilename: ''
};

let dragContext = null;
let pendingTapCreate = null;
let toastTimer = null;
let lastTouchEndAt = 0;
let touchGestureMoved = false;

// 3. 初期化処理
document.addEventListener('DOMContentLoaded', () => {
  enforceStrictNoCache();
  setupViewportAndOrientation();
  setupTouchAndZoomGuards();
  setupPWAAndFullscreen();

  initUI();
  const restoredFromUrl = loadData();
  switchViewMode(state.viewMode, state.selectedDayIndex);
  setupEventListeners();
  if (restoredFromUrl) {
    showToast('Webカードから 予定をひらいたよ！');
  }
});

// --------------------------------------------------------------------------
// 厳格なキャッシュ削除・無効化 & Service Worker登録
// --------------------------------------------------------------------------
async function enforceStrictNoCache() {
  try {
    const prevVersion = localStorage.getItem(STORAGE_KEY_VERSION);
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if (prevVersion !== APP_VERSION) {
      localStorage.setItem(STORAGE_KEY_VERSION, APP_VERSION);
    }

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      const reg = await navigator.serviceWorker.register(`sw.js?v=${APP_VERSION}`, {
        updateViaCache: 'none'
      });
      if (reg && typeof reg.update === 'function') {
        reg.update().catch(() => {});
      }
      if (reg.active) {
        reg.active.postMessage({ type: 'CLEAR_ALL_CACHES' });
      }
    }
  } catch (err) {
    // ローカルfile://起動時などは静かにスキップ
  }
}

async function forceClearCacheAndReload() {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update()));
    }
  } catch (e) {}
  const url = new URL(window.location.href);
  url.searchParams.set('nocache', String(Date.now()));
  window.location.replace(url.toString());
}

// --------------------------------------------------------------------------
// 画面サイズ・向き判別 (iPad Safari アドレスバー/タブバー考慮 + スマホ縦対応)
// --------------------------------------------------------------------------
function setupViewportAndOrientation() {
  const update = () => {
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    document.documentElement.style.setProperty('--app-height', `${Math.round(vh)}px`);

    const shortSide = Math.min(vw, vh);
    const isPortrait = vh > vw;
    const isPhone = shortSide < 600;

    state.isPhone = isPhone;
    const targets = [document.documentElement, document.body];
    targets.forEach((el) => {
      el.classList.toggle('device-phone', isPhone);
      el.classList.toggle('device-tablet', !isPhone);
      el.classList.toggle('orientation-portrait', isPortrait);
      el.classList.toggle('orientation-landscape', !isPortrait);
    });

    // タブレット（短辺600px以上）で縦向きの場合はグレーアウトして横向きを促す
    const shouldLockOrientation = !isPhone && isPortrait;
    document.body.classList.toggle('is-orientation-locked', shouldLockOrientation);
    const overlay = document.getElementById('orientation-lock-overlay');
    if (overlay) {
      overlay.setAttribute('aria-hidden', shouldLockOrientation ? 'false' : 'true');
    }
  };

  update();
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', () => setTimeout(update, 120));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', update);
  }
}

// --------------------------------------------------------------------------
// ピンチイン・アウト及び誤ドラッグスクロール防止
// --------------------------------------------------------------------------
function setupTouchAndZoomGuards() {
  const preventEvent = (e) => e.preventDefault();

  // Safari特有のピンチジェスチャー無効化
  document.addEventListener('gesturestart', preventEvent, { passive: false });
  document.addEventListener('gesturechange', preventEvent, { passive: false });
  document.addEventListener('gestureend', preventEvent, { passive: false });

  // マルチタッチ（2本指以上のピンチイン・アウト）無効化
  document.addEventListener('touchstart', (e) => {
    touchGestureMoved = false;
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
    }
  }, { passive: false });

  // ドラッグによる画面スクロール防止（スマホ縦横・小画面Overflow時の「ふりかえり」スクロールは許可）
  document.addEventListener('touchmove', (e) => {
    touchGestureMoved = true;
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
      return;
    }

    const inBlock = e.target && e.target.closest && e.target.closest('.activity-block');
    if (dragContext || inBlock) {
      e.preventDefault();
      return;
    }

    if (state.isPhone) {
      // スマホではタイムライン空白部を含むページ全体の縦スクロールを許可
      return;
    }

    const inTrack = e.target && e.target.closest && e.target.closest('.timeline-track');
    if (inTrack) {
      e.preventDefault();
      return;
    }

    const inScrollable = e.target && e.target.closest && e.target.closest('.allow-scroll, .share-dropdown-menu');
    if (inScrollable) return;

    const workspaceMain = e.target && e.target.closest && e.target.closest('.workspace-main');
    if (workspaceMain && workspaceMain.scrollHeight > workspaceMain.clientHeight + 2) {
      return;
    }

    e.preventDefault();
  }, { passive: false });

  // ダブルタップ拡大を防止（スクロールジェスチャーは除外）
  document.addEventListener('touchend', (e) => {
    if (touchGestureMoved) return;
    const now = Date.now();
    if (now - lastTouchEndAt <= 280) {
      const targetTag = e.target && e.target.tagName;
      if (targetTag !== 'INPUT' && targetTag !== 'SELECT' && targetTag !== 'TEXTAREA') {
        e.preventDefault();
      }
    }
    lastTouchEndAt = now;
  }, { passive: false });
}

// --------------------------------------------------------------------------
// PWAインストール・全画面表示検出
// --------------------------------------------------------------------------
function setupPWAAndFullscreen() {
  const fsBtn = document.getElementById('btn-menu-fullscreen');
  const pwaBtn = document.getElementById('btn-menu-pwa-install');

  const canFullscreen = !!(
    document.fullscreenEnabled ||
    document.webkitFullscreenEnabled ||
    document.documentElement.requestFullscreen ||
    document.documentElement.webkitRequestFullscreen
  );

  // iOS Safari (iPhone/iPad) では通常のSafariタブでFullScreen APIが制限される場合があるため、実効可否を確認
  const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent));

  if (fsBtn && canFullscreen && !isIOS) {
    fsBtn.style.display = 'inline-flex';
    const syncFsLabel = () => {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      const label = fsBtn.querySelector('span');
      const icon = fsBtn.querySelector('i');
      if (isFs) {
        if (label) label.textContent = 'もとにもどす';
        if (icon) icon.className = 'fa-solid fa-compress';
      } else {
        if (label) label.textContent = 'ぜんがめん';
        if (icon) icon.className = 'fa-solid fa-expand';
      }
    };

    fsBtn.addEventListener('click', () => {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (!isFs) {
        const el = document.documentElement;
        if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    });

    document.addEventListener('fullscreenchange', syncFsLabel);
    document.addEventListener('webkitfullscreenchange', syncFsLabel);
  }

  // PWAスタンドアロン起動中かどうか
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isAndroid = /Android/i.test(navigator.userAgent);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    if (pwaBtn && !isStandalone) {
      pwaBtn.style.display = 'flex';
    }
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    if (pwaBtn) pwaBtn.style.display = 'none';
    showToast('ホーム画面に アプリをおいたよ！');
  });

  if (pwaBtn) {
    if (isAndroid && !isStandalone) {
      pwaBtn.style.display = 'flex';
    }
    pwaBtn.addEventListener('click', async () => {
      if (state.deferredInstallPrompt) {
        state.deferredInstallPrompt.prompt();
        const choice = await state.deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          pwaBtn.style.display = 'none';
        }
        state.deferredInstallPrompt = null;
      } else if (isAndroid) {
        alert('ブラウザの右上「⋮」メニューから「ホーム画面に追加」または「アプリをインストール」をえらんでね！');
      } else {
        alert('共有ボタンから「ホーム画面に追加」をえらぶと、アプリのように使えるよ！');
      }
    });
  }
}

// --------------------------------------------------------------------------
// UI初期描画
// --------------------------------------------------------------------------
function initUI() {
  const pillsContainer = document.getElementById('category-pills');
  pillsContainer.innerHTML = '';
  Object.values(CATEGORIES).forEach(cat => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `cat-pill ${cat.id === state.activeCategory ? 'active' : ''}`;
    pill.style.backgroundColor = cat.color;
    pill.style.color = '#fff';
    pill.innerHTML = `<i class="fa-solid ${cat.icon}"></i> ${cat.name}`;
    pill.addEventListener('click', () => {
      state.activeCategory = cat.id;
      document.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
    });
    pillsContainer.appendChild(pill);
  });

  const ticksContainer = document.getElementById('timeline-ticks');
  ticksContainer.innerHTML = '';
  for (let hour = 0; hour <= 24; hour += 2) {
    const tick = document.createElement('div');
    tick.className = 'tick-mark';
    tick.style.left = `${(hour / 24) * 100}%`;
    tick.textContent = `${hour}:00`;
    ticksContainer.appendChild(tick);
  }

  const daysContainer = document.getElementById('days-container');
  daysContainer.innerHTML = '';
  DAYS.forEach((day, index) => {
    const row = document.createElement('div');
    row.className = 'day-row';
    row.dataset.dayIndex = index;

    const badgeCol = document.createElement('div');
    badgeCol.className = 'day-badge-col';
    badgeCol.innerHTML = `<span class="day-badge ${day.badgeClass}" title="タップで1日だけ大きくひらく">${day.name}</span>`;
    badgeCol.addEventListener('click', () => {
      switchViewMode('day', index);
    });

    const track = document.createElement('div');
    track.className = 'timeline-track';
    track.dataset.dayIndex = index;

    for (let h = 1; h < 24; h++) {
      const line = document.createElement('div');
      line.className = `grid-line ${h % 6 === 0 ? 'major' : ''}`;
      line.style.left = `${(h / 24) * 100}%`;
      track.appendChild(line);
    }

    row.appendChild(badgeCol);
    row.appendChild(track);
    daysContainer.appendChild(row);
  });
}

// --------------------------------------------------------------------------
// ビューモード切り替え (1週間表示 / 1日詳細表示)
// --------------------------------------------------------------------------
function switchViewMode(mode, dayIndex = 1) {
  state.viewMode = mode;
  state.selectedDayIndex = dayIndex;

  const daysContainer = document.getElementById('days-container');
  const copyContainer = document.getElementById('day-copy-container');

  document.querySelectorAll('.view-tab').forEach(tab => {
    const tabMode = tab.dataset.view;
    const tabDay = parseInt(tab.dataset.day, 10);

    if (mode === 'week' && tabMode === 'week') {
      tab.classList.add('active');
    } else if (mode === 'day' && tabMode === 'day' && tabDay === dayIndex) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });

  const rows = daysContainer.querySelectorAll('.day-row');
  if (mode === 'week') {
    daysContainer.classList.remove('mode-single-day');
    copyContainer.style.display = 'none';
    rows.forEach(r => { r.style.display = 'flex'; });
  } else {
    daysContainer.classList.add('mode-single-day');
    copyContainer.style.display = 'block';
    rows.forEach(r => {
      const rIndex = parseInt(r.dataset.dayIndex, 10);
      r.style.display = (rIndex === dayIndex) ? 'flex' : 'none';
    });
  }

  renderAll();
}

// --------------------------------------------------------------------------
// 描画更新 & 重なり判定
// --------------------------------------------------------------------------
function renderAll() {
  renderBlocks();
  renderStats();
}

function buildRenderedSegments() {
  const renderedSegments = [];
  state.blocks.forEach(block => {
    if (!CATEGORIES[block.category]) return;

    const start = block.startHour;
    const end = block.endHour;

    if (end <= 24) {
      renderedSegments.push({
        blockId: block.id,
        dayIndex: block.dayIndex,
        startHour: start,
        endHour: end,
        category: block.category,
        isSegment: false
      });
    } else {
      renderedSegments.push({
        blockId: block.id,
        dayIndex: block.dayIndex,
        startHour: start,
        endHour: 24,
        category: block.category,
        isSegment: true,
        part: 'night'
      });
      const nextDayIndex = (block.dayIndex + 1) % 7;
      renderedSegments.push({
        blockId: block.id,
        dayIndex: nextDayIndex,
        startHour: 0,
        endHour: end - 24,
        category: block.category,
        isSegment: true,
        part: 'morning'
      });
    }
  });
  return renderedSegments;
}

function findOverlappingBlockIds(renderedSegments) {
  const overlappingBlockIds = new Set();
  const daySegmentGroups = {};

  renderedSegments.forEach(seg => {
    if (!daySegmentGroups[seg.dayIndex]) daySegmentGroups[seg.dayIndex] = [];
    daySegmentGroups[seg.dayIndex].push(seg);
  });

  Object.values(daySegmentGroups).forEach(segs => {
    for (let i = 0; i < segs.length; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        const segA = segs[i];
        const segB = segs[j];
        if (segA.startHour < segB.endHour && segA.endHour > segB.startHour) {
          overlappingBlockIds.add(segA.blockId);
          overlappingBlockIds.add(segB.blockId);
        }
      }
    }
  });
  return overlappingBlockIds;
}

function renderBlocks() {
  document.querySelectorAll('.timeline-track').forEach(track => {
    track.querySelectorAll('.activity-block').forEach(b => b.remove());
  });

  const renderedSegments = buildRenderedSegments();
  const overlappingBlockIds = findOverlappingBlockIds(renderedSegments);

  renderedSegments.forEach(seg => {
    const track = document.querySelector(`.timeline-track[data-day-index="${seg.dayIndex}"]`);
    if (!track) return;

    const block = state.blocks.find(b => b.id === seg.blockId);
    if (!block) return;

    const cat = CATEGORIES[seg.category] || CATEGORIES.play;
    const blockEl = document.createElement('div');
    blockEl.className = 'activity-block';
    blockEl.dataset.blockId = block.id;

    if (overlappingBlockIds.has(block.id)) {
      blockEl.classList.add('overlap-warning');
    }

    const leftPercent = (seg.startHour / 24) * 100;
    const widthPercent = ((seg.endHour - seg.startHour) / 24) * 100;

    blockEl.style.left = `${leftPercent}%`;
    blockEl.style.width = `${widthPercent}%`;
    blockEl.style.backgroundColor = cat.color;

    let timeText = '';
    if (seg.isSegment) {
      if (seg.part === 'night') {
        timeText = `${formatHour(block.startHour)}〜翌${formatHour(block.endHour - 24)}`;
      } else {
        timeText = `〜${formatHour(block.endHour - 24)}`;
      }
    } else {
      timeText = `${formatHour(block.startHour)}-${formatHour(block.endHour)}`;
    }

    blockEl.innerHTML = `
      <div class="block-handle handle-left" data-action="resize-left"></div>
      <div class="block-content">
        <span class="block-title"><i class="fa-solid ${cat.icon}"></i> ${cat.name}</span>
        <span class="block-time-range">(${timeText})</span>
      </div>
      <div class="block-handle handle-right" data-action="resize-right"></div>
    `;

    track.appendChild(blockEl);
  });

  const alertContainer = document.getElementById('overlap-alert-container');
  if (overlappingBlockIds.size > 0) {
    alertContainer.innerHTML = `
      <div class="overlap-alert-box">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <span>⚠️ 同じ時間に 予定がかさなっているよ！ かさなった時間は 2回かぞえないよ。</span>
      </div>
    `;
  } else {
    alertContainer.innerHTML = '';
  }
}

// --------------------------------------------------------------------------
// 統計計算・ふりかえりパネル描画
// --------------------------------------------------------------------------
function mergeIntervalsTotal(intervals) {
  if (!intervals || intervals.length === 0) return 0;
  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [intervals[0].slice()];
  for (let i = 1; i < intervals.length; i++) {
    const current = intervals[i];
    const last = merged[merged.length - 1];
    if (current[0] <= last[1]) {
      last[1] = Math.max(last[1], current[1]);
    } else {
      merged.push(current.slice());
    }
  }
  let sum = 0;
  merged.forEach(inv => { sum += (inv[1] - inv[0]); });
  return sum;
}

function computeStatsData() {
  const isDayMode = state.viewMode === 'day';
  const selectedDay = DAYS[state.selectedDayIndex];
  const categoryTotals = {};
  Object.keys(CATEGORIES).forEach(k => { categoryTotals[k] = 0; });

  if (isDayMode) {
    const currentDayIdx = state.selectedDayIndex;
    Object.keys(CATEGORIES).forEach(catId => {
      if (catId === 'sleep') {
        let sleepBlocks = [];
        if (state.sleepCalcMode === 'morning_wake') {
          const prevDayIdx = (currentDayIdx + 6) % 7;
          sleepBlocks = state.blocks.filter(b => b.category === 'sleep' && b.dayIndex === prevDayIdx);
        } else {
          sleepBlocks = state.blocks.filter(b => b.category === 'sleep' && b.dayIndex === currentDayIdx);
        }
        const intervals = sleepBlocks.map(b => [b.startHour, b.endHour]);
        categoryTotals.sleep = mergeIntervalsTotal(intervals);
      } else {
        const dayBlocks = state.blocks.filter(b => b.category === catId && b.dayIndex === currentDayIdx);
        const intervals = dayBlocks.map(b => [b.startHour, Math.min(24, b.endHour)]);
        categoryTotals[catId] = mergeIntervalsTotal(intervals);
      }
    });
  } else {
    for (let day = 0; day < 7; day++) {
      const dayIntervalsByCategory = {};
      Object.keys(CATEGORIES).forEach(k => { dayIntervalsByCategory[k] = []; });

      state.blocks.forEach(block => {
        if (!CATEGORIES[block.category]) return;
        const start = block.startHour;
        const end = block.endHour;

        if (end <= 24) {
          if (block.dayIndex === day) dayIntervalsByCategory[block.category].push([start, end]);
        } else {
          if (block.dayIndex === day) dayIntervalsByCategory[block.category].push([start, 24]);
          const nextDay = (block.dayIndex + 1) % 7;
          if (nextDay === day) dayIntervalsByCategory[block.category].push([0, end - 24]);
        }
      });

      Object.keys(CATEGORIES).forEach(catId => {
        categoryTotals[catId] += mergeIntervalsTotal(dayIntervalsByCategory[catId]);
      });
    }
  }

  return { isDayMode, selectedDay, categoryTotals };
}

function buildInsightMessages(categoryTotals, isDayMode, dayName) {
  const sleepHours = isDayMode ? categoryTotals.sleep : categoryTotals.sleep / 7;
  const exerciseHours = categoryTotals.exercise;
  const screenHours = isDayMode ? categoryTotals.play : categoryTotals.play / 7;
  const insights = [];

  if (isDayMode) {
    const sleepLabel = state.sleepCalcMode === 'morning_wake'
      ? '前の日から今朝までのすいみん'
      : '今晩から次の日の朝までのすいみん';
    if (sleepHours >= 7.5 && sleepHours <= 10.5) {
      insights.push({ type: 'good', text: `【${dayName}】のすいみん（${sleepLabel}）は ${formatDurationHours(sleepHours)} で、元気いっぱいだね！✨` });
    } else if (sleepHours < 7.5 && sleepHours > 0) {
      insights.push({ type: 'warn', text: `【${dayName}】のすいみん（${sleepLabel}）が ${formatDurationHours(sleepHours)} と少し短めだよ。早めにねよう！🌙` });
    } else if (sleepHours === 0) {
      insights.push({ type: 'warn', text: `【${dayName}】に すいみんの予定がないよ。ねる時間を入れてみよう！` });
    }
    if (exerciseHours >= 1) {
      insights.push({ type: 'good', text: `【${dayName}】は ${formatDurationHours(exerciseHours)} しっかり体を動かせたね！🏃‍♂️` });
    }
    if (screenHours > 2.5) {
      insights.push({ type: 'warn', text: `スクリーンタイムが ${formatDurationHours(screenHours)} だよ。目をやすめる時間もつくろう！📱` });
    }
  } else {
    if (sleepHours >= 7.5 && sleepHours <= 10.5) {
      insights.push({ type: 'good', text: `ねる時間が 1日平均 ${sleepHours.toFixed(1)}時間で、とってもよい生活リズムだよ！✨` });
    } else if (sleepHours < 7.5) {
      insights.push({ type: 'warn', text: `ねる時間が 1日平均 ${sleepHours.toFixed(1)}時間だよ。元気のために もう少し早くねてみよう！🌙` });
    }
    if (exerciseHours >= 3) {
      insights.push({ type: 'good', text: `運動が1しゅうかんで ${exerciseHours.toFixed(1)}時間！ 体を動かすいい習慣だね🏃‍♂️` });
    } else {
      insights.push({ type: 'warn', text: `運動の時間が 少なめだよ。外であそんだり 体を動かしてみよう！⚽` });
    }
    if (screenHours <= 2.0) {
      insights.push({ type: 'good', text: `スクリーンタイムを 1日平均 ${screenHours.toFixed(1)}時間に 上手にコントロールできているよ！👍` });
    }
  }

  return insights;
}

function renderStats() {
  const statsGrid = document.getElementById('stats-grid');
  const sectionTitle = document.getElementById('stats-section-title');
  statsGrid.innerHTML = '';

  const { isDayMode, selectedDay, categoryTotals } = computeStatsData();

  if (isDayMode) {
    sectionTitle.innerHTML = `<i class="fa-solid fa-calendar-day"></i> 【${selectedDay.name}】の ふりかえり`;
  } else {
    sectionTitle.innerHTML = `<i class="fa-solid fa-trophy"></i> 1しゅうかんの ふりかえり`;
  }

  Object.values(CATEGORIES).forEach(cat => {
    const hours = categoryTotals[cat.id] || 0;
    const card = document.createElement('div');
    card.className = 'stat-card';
    card.style.borderLeftColor = cat.color;

    if (isDayMode) {
      let subtext = `${selectedDay.name}の ごうけい`;
      if (cat.id === 'sleep') {
        subtext = state.sleepCalcMode === 'morning_wake'
          ? '🌅 前の日から今朝まで'
          : '🌙 今晩から次の朝まで';
      }
      card.innerHTML = `
        <span class="cat-name"><i class="fa-solid ${cat.icon}"></i> ${cat.name}</span>
        <span class="total-hours">${formatDurationHours(hours)}</span>
        <span class="avg-hours">${subtext}</span>
      `;
    } else {
      const avgHours = (hours / 7).toFixed(1);
      card.innerHTML = `
        <span class="cat-name"><i class="fa-solid ${cat.icon}"></i> ${cat.name}</span>
        <span class="total-hours">${formatDurationHours(hours)}</span>
        <span class="avg-hours">1日へいきん: 約${avgHours}時間</span>
      `;
    }
    statsGrid.appendChild(card);
  });

  const insightsContainer = document.getElementById('habit-insights');
  insightsContainer.innerHTML = '';
  const insights = buildInsightMessages(categoryTotals, isDayMode, selectedDay.name);
  insights.forEach(item => {
    const div = document.createElement('div');
    div.className = `insight-item ${item.type === 'warn' ? 'warn-item' : ''}`;
    const icon = item.type === 'good' ? 'fa-circle-check' : 'fa-triangle-exclamation';
    div.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${item.text}</span>`;
    insightsContainer.appendChild(div);
  });
}

// --------------------------------------------------------------------------
// イベントリスナー設定
// --------------------------------------------------------------------------
function setupEventListeners() {
  const daysContainer = document.getElementById('days-container');
  daysContainer.addEventListener('pointerdown', onPointerDown);

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);

  document.getElementById('view-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.view-tab');
    if (!btn) return;
    switchViewMode(btn.dataset.view, parseInt(btn.dataset.day, 10));
  });

  document.getElementById('snap-setting').addEventListener('change', (e) => {
    state.snapMinutes = parseInt(e.target.value, 10);
  });

  document.getElementById('sleep-calc-mode-select').addEventListener('change', (e) => {
    state.sleepCalcMode = e.target.value;
    localStorage.setItem(STORAGE_KEY_SLEEP_MODE, state.sleepCalcMode);
    renderStats();
  });

  // ほぞん・よみこみモーダル
  const ioModal = document.getElementById('io-modal');
  document.getElementById('btn-open-io-modal').addEventListener('click', () => {
    ioModal.classList.add('open');
  });
  document.getElementById('io-modal-close-btn').addEventListener('click', () => ioModal.classList.remove('open'));
  document.getElementById('io-modal-cancel-btn').addEventListener('click', () => ioModal.classList.remove('open'));
  ioModal.addEventListener('click', (e) => {
    if (e.target === ioModal) ioModal.classList.remove('open');
  });

  document.getElementById('btn-export-file').addEventListener('click', () => {
    exportDataToFile();
    ioModal.classList.remove('open');
  });
  document.getElementById('btn-import-file').addEventListener('click', () => {
    document.getElementById('file-input').click();
  });
  document.getElementById('file-input').addEventListener('change', (e) => {
    importDataFromFile(e);
    ioModal.classList.remove('open');
  });

  document.getElementById('btn-sample-data').addEventListener('click', () => {
    loadSampleData();
    showToast('サンプルの予定を入れたよ！');
  });
  document.getElementById('btn-clear-all').addEventListener('click', clearAllData);

  const versionBadge = document.getElementById('version-badge');
  if (versionBadge) {
    versionBadge.addEventListener('click', () => {
      if (confirm('キャッシュを消して さいしん版によみこみなおしますか？（きろくした予定は消えません）')) {
        forceClearCacheAndReload();
      }
    });
  }

  setupCopyModalEvents();
  setupModalEvents();
  setupMenuBarEvents();
}

// --------------------------------------------------------------------------
// ドラッグ・リサイズ (Pointer Events)
// --------------------------------------------------------------------------
function onPointerDown(e) {
  const track = e.target.closest('.timeline-track');
  if (!track) return;

  const dayIndex = parseInt(track.dataset.dayIndex, 10);
  const trackRect = track.getBoundingClientRect();
  const clickX = e.clientX - trackRect.left;
  const clickRatio = Math.max(0, Math.min(1, clickX / trackRect.width));
  const clickedHour = clickRatio * 24;

  const blockEl = e.target.closest('.activity-block');
  const handleEl = e.target.closest('.block-handle');

  if (blockEl) {
    const blockId = blockEl.dataset.blockId;
    const block = state.blocks.find(b => b.id === blockId);
    if (!block) return;

    dragContext = {
      action: handleEl ? handleEl.dataset.action : 'move',
      blockId: block.id,
      dayIndex: block.dayIndex,
      initialStart: block.startHour,
      initialEnd: block.endHour,
      startX: e.clientX,
      trackWidth: trackRect.width,
      isMoved: false,
      blockEl: blockEl
    };

    blockEl.classList.add('dragging');
    updateDragTooltips(block);
    if (e.target && e.target.setPointerCapture) {
      try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    }
  } else {
    const snappedStart = snapHour(clickedHour);

    // スマホのタッチ操作時は、縦スクロールを妨げないよう pointerup でブロック生成を確定する
    if (state.isPhone && e.pointerType === 'touch') {
      pendingTapCreate = {
        dayIndex,
        snappedStart,
        startX: e.clientX,
        startY: e.clientY,
        pointerId: e.pointerId
      };
      return;
    }

    createBlockAt(dayIndex, snappedStart, e.clientX, trackRect.width, true);
  }
}

function createBlockAt(dayIndex, snappedStart, clientX, trackWidth, startDrag) {
  const duration = 1.5;
  let snappedEnd = snappedStart + duration;

  if (state.activeCategory === 'sleep' && snappedStart >= 21) {
    snappedEnd = snappedStart + (24 - snappedStart) + 6.0;
  }

  const newBlock = {
    id: 'b_' + Date.now(),
    dayIndex: dayIndex,
    category: state.activeCategory,
    startHour: snappedStart,
    endHour: snappedEnd,
    note: ''
  };

  state.blocks.push(newBlock);
  saveData();
  renderAll();

  if (startDrag) {
    const newBlockEl = document.querySelector(`.activity-block[data-block-id="${newBlock.id}"]`);
    if (newBlockEl) {
      dragContext = {
        action: 'move',
        blockId: newBlock.id,
        dayIndex: dayIndex,
        initialStart: newBlock.startHour,
        initialEnd: newBlock.endHour,
        startX: clientX,
        trackWidth: trackWidth,
        isMoved: false,
        blockEl: newBlockEl
      };
      updateDragTooltips(newBlock);
    }
  }
}

function onPointerMove(e) {
  if (pendingTapCreate && e.pointerId === pendingTapCreate.pointerId) {
    const dx = Math.abs(e.clientX - pendingTapCreate.startX);
    const dy = Math.abs(e.clientY - pendingTapCreate.startY);
    if (dx > 10 || dy > 10) {
      pendingTapCreate = null;
    }
  }
  if (!dragContext) return;

  const deltaX = e.clientX - dragContext.startX;
  if (Math.abs(deltaX) > 4) {
    dragContext.isMoved = true;
  }

  const deltaHours = (deltaX / dragContext.trackWidth) * 24;
  const block = state.blocks.find(b => b.id === dragContext.blockId);
  if (!block) return;

  const duration = dragContext.initialEnd - dragContext.initialStart;

  if (dragContext.action === 'resize-left') {
    let newStart = snapHour(dragContext.initialStart + deltaHours);
    newStart = Math.max(0, Math.min(dragContext.initialEnd - 0.25, newStart));
    block.startHour = newStart;
  } else if (dragContext.action === 'resize-right') {
    let newEnd = snapHour(dragContext.initialEnd + deltaHours);
    newEnd = Math.max(dragContext.initialStart + 0.25, Math.min(36, newEnd));
    block.endHour = newEnd;
  } else if (dragContext.action === 'move') {
    let newStart = snapHour(dragContext.initialStart + deltaHours);
    newStart = Math.max(0, Math.min(24, newStart));
    block.startHour = newStart;
    block.endHour = newStart + duration;
  }

  renderAll();

  const activeBlockEl = document.querySelector(`.activity-block[data-block-id="${block.id}"]`);
  if (activeBlockEl) {
    dragContext.blockEl = activeBlockEl;
    updateDragTooltips(block);
  }
}

function onPointerCancel() {
  pendingTapCreate = null;
  onPointerUp();
}

function onPointerUp(e) {
  if (pendingTapCreate && (!e || e.pointerId === pendingTapCreate.pointerId)) {
    const { dayIndex, snappedStart } = pendingTapCreate;
    pendingTapCreate = null;
    createBlockAt(dayIndex, snappedStart, 0, 1, false);
    return;
  }
  if (!dragContext) return;

  removeDragTooltips();

  const blockEl = document.querySelector(`.activity-block[data-block-id="${dragContext.blockId}"]`);
  if (blockEl) {
    blockEl.classList.remove('dragging');
  }

  if (!dragContext.isMoved && dragContext.action === 'move') {
    openEditModal(dragContext.blockId);
  }

  dragContext = null;
  saveData();
}

function updateDragTooltips(block) {
  if (!dragContext || !dragContext.blockEl) return;

  const blockEl = dragContext.blockEl;
  const action = dragContext.action;

  let tooltipEl = blockEl.querySelector('.drag-tooltip-internal');
  if (!tooltipEl) {
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'drag-tooltip-internal';
    blockEl.appendChild(tooltipEl);
  }

  const endStr = block.endHour > 24 ? `翌${formatHour(block.endHour - 24)}` : formatHour(block.endHour);

  if (action === 'resize-left') {
    tooltipEl.innerHTML = `<i class="fa-solid fa-clock"></i> 始点: ${formatHour(block.startHour)}`;
  } else if (action === 'resize-right') {
    tooltipEl.innerHTML = `<i class="fa-solid fa-clock"></i> 終点: ${endStr}`;
  } else {
    const durationStr = formatDurationHours(block.endHour - block.startHour);
    tooltipEl.innerHTML = `<i class="fa-solid fa-clock"></i> ${formatHour(block.startHour)} 〜 ${endStr} (${durationStr})`;
  }
}

function removeDragTooltips() {
  document.querySelectorAll('.drag-tooltip-internal').forEach(tt => tt.remove());
}

// --------------------------------------------------------------------------
// きょうゆうメニュー（QR / Webカードにする / 画像をロイロに送る）& 状態URL連携
// --------------------------------------------------------------------------
const CAT_KEYS = ['sleep', 'meal', 'study', 'play', 'exercise'];

function getCleanAppUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete('nocache');
  url.searchParams.delete('s');
  url.hash = '';
  return url.toString();
}

function encodeBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(b64) {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function buildShareStateUrl() {
  const compact = {
    v: 1,
    m: state.viewMode === 'day' ? 1 : 0,
    d: state.selectedDayIndex,
    c: state.sleepCalcMode === 'night_start' ? 1 : 0,
    b: state.blocks
      .filter(b => CATEGORIES[b.category])
      .map(b => [
        b.dayIndex,
        CAT_KEYS.indexOf(b.category),
        Math.round(b.startHour * 4),
        Math.round(b.endHour * 4),
        b.note || ''
      ])
  };
  const encoded = encodeBase64Url(JSON.stringify(compact));
  const url = new URL(getCleanAppUrl());
  url.searchParams.set('s', encoded);
  return url.toString();
}

function tryRestoreStateFromUrl() {
  try {
    const param = new URLSearchParams(window.location.search).get('s');
    if (!param) return false;
    const parsed = JSON.parse(decodeBase64Url(param));
    if (!parsed || !Array.isArray(parsed.b)) return false;

    const restoredBlocks = parsed.b
      .map((row, idx) => {
        if (!Array.isArray(row) || row.length < 4) return null;
        const cat = CAT_KEYS[row[1]];
        if (!cat) return null;
        return {
          id: `u_${Date.now()}_${idx}`,
          dayIndex: Math.max(0, Math.min(6, Number(row[0]) || 0)),
          category: cat,
          startHour: (Number(row[2]) || 0) / 4,
          endHour: (Number(row[3]) || 4) / 4,
          note: typeof row[4] === 'string' ? row[4] : ''
        };
      })
      .filter(Boolean);

    state.blocks = restoredBlocks;
    state.viewMode = parsed.m === 1 ? 'day' : 'week';
    state.selectedDayIndex = Math.max(0, Math.min(6, Number(parsed.d) || 1));
    state.sleepCalcMode = parsed.c === 1 ? 'night_start' : 'morning_wake';

    const sleepSelect = document.getElementById('sleep-calc-mode-select');
    if (sleepSelect) sleepSelect.value = state.sleepCalcMode;

    saveData();
    localStorage.setItem(STORAGE_KEY_SLEEP_MODE, state.sleepCalcMode);
    return true;
  } catch (e) {
    return false;
  }
}

function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) {
    return false;
  }
}

function setupMenuBarEvents() {
  // きょうゆうプルダウン開閉
  const shareBtn = document.getElementById('btn-share-menu');
  const shareMenu = document.getElementById('share-dropdown-menu');
  const shareWrap = document.getElementById('share-dropdown-wrap');

  const closeShareMenu = () => {
    shareMenu.classList.remove('open');
    shareBtn.setAttribute('aria-expanded', 'false');
  };

  shareBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !shareMenu.classList.contains('open');
    shareMenu.classList.toggle('open', willOpen);
    shareBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (shareMenu.classList.contains('open') && !shareWrap.contains(e.target)) {
      closeShareMenu();
    }
  });

  // 1. アプリをひらく（QR）
  const qrModal = document.getElementById('qr-modal');
  document.getElementById('btn-menu-qr').addEventListener('click', () => {
    closeShareMenu();
    const appUrl = getCleanAppUrl();
    const canvas = document.getElementById('qr-canvas');
    if (window.RizumuQR) {
      window.RizumuQR.renderToCanvas(canvas, appUrl, 240);
    }
    document.getElementById('qr-url-text').textContent = appUrl;
    qrModal.classList.add('open');
  });
  document.getElementById('qr-modal-close-btn').addEventListener('click', () => qrModal.classList.remove('open'));
  document.getElementById('btn-qr-copy-url').addEventListener('click', async () => {
    const ok = await copyTextToClipboard(getCleanAppUrl());
    showToast(ok ? 'URLを コピーしたよ！' : 'コピーできなかったよ');
  });

  // 2. Webカードにする（今の状態をURLに込めて共有画面へ遷移）
  const loiloWebModal = document.getElementById('loilo-web-modal');
  const btnLoiloWebShare = document.getElementById('btn-loilo-web-share');

  const triggerWebShare = (shareUrl) => {
    if (typeof navigator.share === 'function') {
      const canShareUrl = (typeof navigator.canShare === 'function')
        ? (() => { try { return navigator.canShare({ url: shareUrl }); } catch (e) { return true; } })()
        : true;
      if (canShareUrl) {
        // Webカード1枚のみとして送るため url のみを指定する (zukeinoyaiba準拠)
        navigator.share({ url: shareUrl })
          .then(() => {
            loiloWebModal.classList.remove('open');
            showToast('アプリの URLを 共有したよ！');
          })
          .catch((err) => {
            if (err && err.name === 'AbortError') return;
            loiloWebModal.classList.add('open');
          });
        return true;
      }
    }
    return false;
  };

  document.getElementById('btn-menu-loilo-web').addEventListener('click', () => {
    closeShareMenu();
    const shareUrl = buildShareStateUrl();
    document.getElementById('loilo-web-url-text').textContent = shareUrl;
    copyTextToClipboard(shareUrl);

    if (typeof navigator.share === 'function') {
      btnLoiloWebShare.style.display = 'inline-flex';
      if (triggerWebShare(shareUrl)) return;
    } else {
      btnLoiloWebShare.style.display = 'none';
    }
    loiloWebModal.classList.add('open');
  });

  btnLoiloWebShare.addEventListener('click', () => {
    triggerWebShare(buildShareStateUrl());
  });
  document.getElementById('loilo-web-modal-close-btn').addEventListener('click', () => loiloWebModal.classList.remove('open'));
  document.getElementById('btn-loilo-web-copy').addEventListener('click', async () => {
    const shareUrl = buildShareStateUrl();
    document.getElementById('loilo-web-url-text').textContent = shareUrl;
    const ok = await copyTextToClipboard(shareUrl);
    showToast(ok ? 'いまの状態のURLをコピーしたよ！ロイロの「Web」にはってね' : 'コピーできなかったよ');
  });

  // 3. 画像をロイロに送る（今の状態を画像化して共有画面へ遷移）
  const loiloImgModal = document.getElementById('loilo-img-modal');
  const btnLoiloImgShare = document.getElementById('btn-loilo-img-share');

  document.getElementById('btn-menu-loilo-img').addEventListener('click', () => {
    closeShareMenu();
    const { dataUrl, file, filename } = createResultImageSync();
    state.latestResultDataUrl = dataUrl;
    state.latestResultFile = file;
    state.latestResultFilename = filename;

    document.getElementById('result-preview-img').src = dataUrl;

    let canShareFile = false;
    if (file && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
      try {
        canShareFile = navigator.canShare({ files: [file] });
      } catch (e) {}
    }

    btnLoiloImgShare.style.display = canShareFile ? 'inline-flex' : 'none';

    if (canShareFile) {
      // 画像カードのみを送るため files のみを指定する (zukeinoyaiba準拠)
      navigator.share({ files: [file] })
        .then(() => {
          loiloImgModal.classList.remove('open');
          showToast('画像を 共有したよ！');
        })
        .catch((err) => {
          if (err && err.name === 'AbortError') return;
          loiloImgModal.classList.add('open');
        });
      return;
    }

    loiloImgModal.classList.add('open');
  });

  btnLoiloImgShare.addEventListener('click', () => {
    if (!state.latestResultFile || typeof navigator.share !== 'function') return;
    navigator.share({ files: [state.latestResultFile] })
      .then(() => {
        loiloImgModal.classList.remove('open');
        showToast('画像を 共有したよ！');
      })
      .catch((err) => {
        if (err && err.name === 'AbortError') return;
        showToast('下の「画像をほぞんする」を使ってね');
      });
  });

  document.getElementById('btn-loilo-img-download').addEventListener('click', () => {
    if (!state.latestResultDataUrl) return;
    const a = document.createElement('a');
    a.href = state.latestResultDataUrl;
    a.download = state.latestResultFilename || 'rizumu_quest_result.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('画像をほぞんしたよ！ロイロに入れてね');
  });

  document.getElementById('loilo-img-modal-close-btn').addEventListener('click', () => loiloImgModal.classList.remove('open'));

  // 背景クリックでモーダルを閉じる
  [qrModal, loiloWebModal, loiloImgModal].forEach((m) => {
    m.addEventListener('click', (e) => {
      if (e.target === m) m.classList.remove('open');
    });
  });
}

// --------------------------------------------------------------------------
// 結果画像 (高解像度PNG) 同期生成 (iOS Safari共有ジェスチャー維持対応)
// --------------------------------------------------------------------------
function drawRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function createResultImageSync() {
  const W = 1600;
  const H = 980;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 背景
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, W, H);

  // ヘッダー帯
  ctx.fillStyle = '#4f46e5';
  ctx.fillRect(0, 0, W, 92);

  const now = new Date();
  const dateStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
  const { isDayMode, selectedDay, categoryTotals } = computeStatsData();
  const modeLabel = isDayMode ? `【${selectedDay.name}】の けっか` : '1しゅうかんの けっか';

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(`りずむクエスト - ${modeLabel}`, 36, 58);

  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e0e7ff';
  ctx.fillText(`つくった日: ${dateStr}`, W - 36, 56);
  ctx.textAlign = 'left';

  // タイムラインカード
  const cardX = 32;
  const cardY = 112;
  const cardW = W - 64;
  const cardH = 520;
  ctx.fillStyle = '#ffffff';
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  const labelColW = 110;
  const trackX = cardX + 20 + labelColW;
  const trackW = cardW - 40 - labelColW;
  const headerY = cardY + 46;

  // 時刻目盛り (0:00 - 24:00)
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  for (let h = 0; h <= 24; h += 2) {
    const x = trackX + (h / 24) * trackW;
    ctx.fillText(`${h}:00`, x, headerY - 12);
    ctx.strokeStyle = h % 6 === 0 ? '#cbd5e1' : '#e2e8f0';
    ctx.lineWidth = h % 6 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, headerY);
    ctx.lineTo(x, cardY + cardH - 18);
    ctx.stroke();
  }
  ctx.textAlign = 'left';

  const targetDays = isDayMode ? [state.selectedDayIndex] : [0, 1, 2, 3, 4, 5, 6];
  const rowGap = 10;
  const rowsAreaTop = headerY + 8;
  const rowsAreaH = cardY + cardH - 18 - rowsAreaTop;
  const rowH = (rowsAreaH - rowGap * (targetDays.length - 1)) / targetDays.length;

  const renderedSegments = buildRenderedSegments();

  targetDays.forEach((dayIdx, rowOrder) => {
    const y = rowsAreaTop + rowOrder * (rowH + rowGap);
    const day = DAYS[dayIdx];

    // 曜日バッジ
    ctx.fillStyle = day.badgeClass === 'sun' ? '#fee2e2' : day.badgeClass === 'sat' ? '#dbeafe' : '#e2e8f0';
    drawRoundRect(ctx, cardX + 20, y + 2, labelColW - 12, rowH - 4, 10);
    ctx.fill();

    ctx.fillStyle = day.badgeClass === 'sun' ? '#dc2626' : day.badgeClass === 'sat' ? '#2563eb' : '#1e293b';
    ctx.font = `bold ${isDayMode ? 28 : 20}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(day.name, cardX + 20 + (labelColW - 12) / 2, y + rowH / 2);

    // トラック背景
    ctx.fillStyle = '#e2e8f0';
    drawRoundRect(ctx, trackX, y, trackW, rowH, 8);
    ctx.fill();

    // 縦グリッド
    for (let h = 1; h < 24; h++) {
      const gx = trackX + (h / 24) * trackW;
      ctx.strokeStyle = h % 6 === 0 ? 'rgba(15,23,42,0.18)' : 'rgba(15,23,42,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + rowH);
      ctx.stroke();
    }

    // ブロック描画
    const segs = renderedSegments.filter(s => s.dayIndex === dayIdx);
    segs.forEach(seg => {
      const block = state.blocks.find(b => b.id === seg.blockId);
      if (!block) return;
      const cat = CATEGORIES[seg.category] || CATEGORIES.play;
      const bx = trackX + (seg.startHour / 24) * trackW;
      const bw = Math.max(4, ((seg.endHour - seg.startHour) / 24) * trackW);
      const by = y + 4;
      const bh = rowH - 8;

      ctx.fillStyle = cat.color;
      drawRoundRect(ctx, bx, by, bw, bh, 8);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      let timeText = '';
      if (seg.isSegment) {
        timeText = seg.part === 'night'
          ? `${formatHour(block.startHour)}〜翌${formatHour(block.endHour - 24)}`
          : `〜${formatHour(block.endHour - 24)}`;
      } else {
        timeText = `${formatHour(block.startHour)}-${formatHour(block.endHour)}`;
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(bx + 4, by, Math.max(0, bw - 8), bh);
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${isDayMode ? 22 : 15}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = bw > 140 ? `${cat.name} (${timeText})` : bw > 55 ? cat.name : '';
      if (label) {
        ctx.fillText(label, bx + bw / 2, by + bh / 2);
      }
      ctx.restore();
    });
  });

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // サマリーカード (5つ)
  const statsY = 650;
  const statsH = 160;
  ctx.fillStyle = '#ffffff';
  drawRoundRect(ctx, cardX, statsY, cardW, statsH, 18);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  const cats = Object.values(CATEGORIES);
  const statGap = 16;
  const statW = (cardW - 40 - statGap * (cats.length - 1)) / cats.length;

  cats.forEach((cat, idx) => {
    const sx = cardX + 20 + idx * (statW + statGap);
    const sy = statsY + 20;
    const sh = statsH - 40;
    const hours = categoryTotals[cat.id] || 0;

    ctx.fillStyle = '#f8fafc';
    drawRoundRect(ctx, sx, sy, statW, sh, 12);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = cat.color;
    drawRoundRect(ctx, sx, sy, 8, sh, 4);
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(cat.name, sx + 20, sy + 34);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(formatDurationHours(hours), sx + 20, sy + 76);

    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 16px sans-serif';
    let sub = isDayMode ? `${selectedDay.name}の ごうけい` : `1日へいきん 約${(hours / 7).toFixed(1)}時間`;
    if (isDayMode && cat.id === 'sleep') {
      sub = state.sleepCalcMode === 'morning_wake' ? '前の日から今朝まで' : '今晩から次の朝まで';
    }
    ctx.fillText(sub, sx + 20, sy + 104);
  });

  // ふりかえりメッセージ帯
  const footY = 828;
  const footH = 122;
  ctx.fillStyle = '#eef2ff';
  drawRoundRect(ctx, cardX, footY, cardW, footH, 16);
  ctx.fill();
  ctx.strokeStyle = '#c7d2fe';
  ctx.lineWidth = 2;
  ctx.stroke();

  const insights = buildInsightMessages(categoryTotals, isDayMode, selectedDay.name);
  ctx.font = 'bold 21px sans-serif';
  insights.slice(0, 3).forEach((item, idx) => {
    ctx.fillStyle = item.type === 'warn' ? '#b91c1c' : '#3730a3';
    const prefix = item.type === 'warn' ? '▲ ' : '● ';
    ctx.fillText(prefix + item.text, cardX + 26, footY + 36 + idx * 32);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const YYYY = now.getFullYear();
  const MM = String(now.getMonth() + 1).padStart(2, '0');
  const DD = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const filename = `rizumu_quest_result_${YYYY}${MM}${DD}_${hh}${mm}.png`;

  let file = null;
  try {
    const base64 = dataUrl.split(',')[1];
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'image/png' });
    file = new File([blob], filename, { type: 'image/png' });
  } catch (e) {
    file = null;
  }

  return { dataUrl, file, filename };
}

// --------------------------------------------------------------------------
// 補助計算・トースト
// --------------------------------------------------------------------------
function showToast(msg) {
  const el = document.getElementById('toast-message');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function snapHour(hour) {
  const step = state.snapMinutes / 60;
  return Math.round(hour / step) * step;
}

function formatHour(h) {
  let normalizedH = h % 24;
  if (normalizedH < 0) normalizedH += 24;
  const totalMinutes = Math.round(normalizedH * 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

function formatDurationHours(h) {
  const totalMinutes = Math.round(h * 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) return `${hours}時間`;
  return `${hours}時間${mins}分`;
}

function hoursToTimeString(h) {
  return formatHour(h);
}

function timeStringToHours(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return h + (m / 60);
}

// --------------------------------------------------------------------------
// 他の曜日からの予定コピー機能
// --------------------------------------------------------------------------
function setupCopyModalEvents() {
  const btnOpen = document.getElementById('btn-open-copy-modal');
  const modal = document.getElementById('copy-modal');
  const selectSource = document.getElementById('copy-modal-source-select');
  const targetLabel = document.getElementById('copy-modal-target-label');

  btnOpen.addEventListener('click', () => {
    const targetDay = DAYS[state.selectedDayIndex];
    targetLabel.textContent = `【${targetDay.name}】に ほかのようびの 予定をコピーするよ。`;

    selectSource.innerHTML = '';
    DAYS.forEach((d, idx) => {
      if (idx !== state.selectedDayIndex) {
        const opt = document.createElement('option');
        opt.value = idx;
        opt.textContent = d.name;
        selectSource.appendChild(opt);
      }
    });

    modal.classList.add('open');
  });

  document.getElementById('copy-modal-close-btn').addEventListener('click', () => modal.classList.remove('open'));
  document.getElementById('copy-modal-cancel-btn').addEventListener('click', () => modal.classList.remove('open'));

  document.getElementById('copy-modal-exec-btn').addEventListener('click', () => {
    const sourceDayIndex = parseInt(selectSource.value, 10);
    const targetDayIndex = state.selectedDayIndex;

    state.blocks = state.blocks.filter(b => b.dayIndex !== targetDayIndex);

    const sourceBlocks = state.blocks.filter(b => b.dayIndex === sourceDayIndex);
    sourceBlocks.forEach(sb => {
      state.blocks.push({
        id: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        dayIndex: targetDayIndex,
        category: sb.category,
        startHour: sb.startHour,
        endHour: sb.endHour,
        note: sb.note
      });
    });

    saveData();
    renderAll();
    modal.classList.remove('open');
    showToast(`【${DAYS[sourceDayIndex].name}】から コピーしたよ！`);
  });
}

// --------------------------------------------------------------------------
// ファイル保存 & 読込機能
// --------------------------------------------------------------------------
function normalizeImportedBlocks(rawBlocks) {
  return rawBlocks
    .filter(b => b && b.category !== 'school')
    .map(b => {
      let cat = b.category;
      if (cat === 'screen' || cat === 'free') cat = 'play';
      if (cat === 'work') cat = 'study';
      if (!CATEGORIES[cat]) return null;
      return {
        id: b.id || ('b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
        dayIndex: Number(b.dayIndex) || 0,
        category: cat,
        startHour: Number(b.startHour) || 0,
        endHour: Number(b.endHour) || 1,
        note: b.note || ''
      };
    })
    .filter(Boolean);
}

function exportDataToFile() {
  const now = new Date();
  const YYYY = now.getFullYear();
  const MM = String(now.getMonth() + 1).padStart(2, '0');
  const DD = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  const filename = `rizumu_quest_${YYYY}${MM}${DD}_${hh}${mm}${ss}.json`;

  const exportObject = {
    appName: 'りずむクエスト',
    version: APP_VERSION,
    savedAt: now.toISOString(),
    blocks: state.blocks
  };

  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportObject, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', filename);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  showToast('きろくファイルを ほぞんしたよ！');
}

function importDataFromFile(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (evt) {
    try {
      const parsed = JSON.parse(evt.target.result);
      if (parsed && Array.isArray(parsed.blocks)) {
        state.blocks = normalizeImportedBlocks(parsed.blocks);
        saveData();
        renderAll();
        showToast('きろくを よみこんだよ！');
      } else {
        alert('ファイルのなかみが 正しくないよ。');
      }
    } catch (err) {
      alert('ファイルを よみこめなかったよ。');
    } finally {
      e.target.value = '';
    }
  };
  reader.readAsText(file);
}

// --------------------------------------------------------------------------
// 編集モーダル
// --------------------------------------------------------------------------
function setupModalEvents() {
  const catSelect = document.getElementById('modal-category-select');

  catSelect.innerHTML = '';
  Object.values(CATEGORIES).forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    catSelect.appendChild(opt);
  });

  document.getElementById('modal-close-btn').addEventListener('click', closeEditModal);
  document.getElementById('modal-cancel-btn').addEventListener('click', closeEditModal);

  document.getElementById('modal-save-btn').addEventListener('click', () => {
    if (!state.editingBlockId) return;
    const block = state.blocks.find(b => b.id === state.editingBlockId);
    if (block) {
      block.category = catSelect.value;
      block.startHour = timeStringToHours(document.getElementById('modal-start-time').value);
      let endH = timeStringToHours(document.getElementById('modal-end-time').value);

      if (endH <= block.startHour) {
        endH += 24;
      }
      block.endHour = endH;
      block.note = document.getElementById('modal-note').value;

      saveData();
      renderAll();
      showToast('きろくしたよ！');
    }
    closeEditModal();
  });

  document.getElementById('modal-delete-btn').addEventListener('click', () => {
    if (!state.editingBlockId) return;
    state.blocks = state.blocks.filter(b => b.id !== state.editingBlockId);
    saveData();
    renderAll();
    closeEditModal();
    showToast('予定を 消したよ！');
  });
}

function openEditModal(blockId) {
  const block = state.blocks.find(b => b.id === blockId);
  if (!block) return;

  state.editingBlockId = blockId;
  document.getElementById('modal-category-select').value = block.category;
  document.getElementById('modal-start-time').value = hoursToTimeString(block.startHour);
  document.getElementById('modal-end-time').value = hoursToTimeString(block.endHour % 24);
  document.getElementById('modal-note').value = block.note || '';

  document.getElementById('edit-modal').classList.add('open');
}

function closeEditModal() {
  document.getElementById('edit-modal').classList.remove('open');
  state.editingBlockId = null;
}

// --------------------------------------------------------------------------
// データ永続化 & デフォルトサンプルデータ
// --------------------------------------------------------------------------
function saveData() {
  localStorage.setItem(STORAGE_KEY_BLOCKS, JSON.stringify(state.blocks));
}

function loadData() {
  if (tryRestoreStateFromUrl()) {
    return true;
  }

  const savedSleepMode = localStorage.getItem(STORAGE_KEY_SLEEP_MODE);
  if (savedSleepMode === 'morning_wake' || savedSleepMode === 'night_start') {
    state.sleepCalcMode = savedSleepMode;
    const select = document.getElementById('sleep-calc-mode-select');
    if (select) select.value = savedSleepMode;
  }

  const saved = localStorage.getItem(STORAGE_KEY_BLOCKS);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        state.blocks = normalizeImportedBlocks(parsed);
        return false;
      }
    } catch (e) {}
  }
  loadSampleData();
  return false;
}

function clearAllData() {
  if (confirm('すべての予定を 消してもいいですか？')) {
    state.blocks = [];
    saveData();
    renderAll();
    showToast('ぜんぶ消したよ！');
  }
}

function loadSampleData() {
  const samples = [];

  DAYS.forEach((day, index) => {
    const isWeekend = (index === 0 || index === 6);

    // 毎日共通: すいみん (22:00〜6:00)
    samples.push({
      id: `s_sleep_${index}`,
      dayIndex: index,
      category: 'sleep',
      startHour: 22.0,
      endHour: 30.0,
      note: 'すいみん'
    });

    // 毎日共通: 朝ごはん (6:30〜7:30)
    samples.push({
      id: `s_bkm_${index}`,
      dayIndex: index,
      category: 'meal',
      startHour: 6.5,
      endHour: 7.5,
      note: '朝ごはん'
    });

    // 毎日共通: スクリーンタイム (19:00〜20:00)
    samples.push({
      id: `s_scrt_${index}`,
      dayIndex: index,
      category: 'play',
      startHour: 19.0,
      endHour: 20.0,
      note: 'スクリーンタイム'
    });

    if (!isWeekend) {
      samples.push({ id: `s_lun_${index}`, dayIndex: index, category: 'meal', startHour: 12.0, endHour: 13.0, note: '給食・昼ごはん' });
      samples.push({ id: `s_ex_${index}`, dayIndex: index, category: 'exercise', startHour: 16.0, endHour: 17.0, note: '部活・運動' });
      samples.push({ id: `s_std_${index}`, dayIndex: index, category: 'study', startHour: 17.0, endHour: 18.0, note: '宿題・勉強' });
      samples.push({ id: `s_din_${index}`, dayIndex: index, category: 'meal', startHour: 18.0, endHour: 19.0, note: '夜ごはん' });
    } else {
      samples.push({ id: `s_ex_${index}`, dayIndex: index, category: 'exercise', startHour: 9.5, endHour: 11.0, note: 'スポーツ・運動' });
      samples.push({ id: `s_lun_${index}`, dayIndex: index, category: 'meal', startHour: 12.0, endHour: 13.0, note: '昼ごはん' });
      samples.push({ id: `s_din_${index}`, dayIndex: index, category: 'meal', startHour: 18.0, endHour: 19.0, note: '夜ごはん' });
    }
  });

  state.blocks = samples;
  saveData();
  renderAll();
}
