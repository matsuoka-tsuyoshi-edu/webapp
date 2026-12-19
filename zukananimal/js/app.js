/**
 * app.js — 『ふういん！ ずかんどうぶつ』 メインアプリコントローラ
 */

import { STARTERS, ANIMALS, getAnimalById, getAnimalsByWorld, getPartnerById } from './data/animals.js?v=20261219.1';
import { WORLDS, MAP_WIDTH, MAP_HEIGHT, getWorldById, getTile, isWalkable, getStartPos } from './data/worlds.js?v=20261219.1';
import { spriteToSVG, drawSpriteToCanvas, CARD_SPRITE, RESCUE_SPRITE } from './engine/pixel.js?v=20261219.1';
import { generateQuestion } from './math/generator.js?v=20261219.1';
import { calcPlayerDamage, calcEnemyDamage, calcSealChance, attemptSeal, isRescueTriggered, getRescueThreshold } from './engine/battle.js?v=20261219.1';
import { encodePassword, decodePassword, KANA_TABLE } from './engine/password.js?v=20261219.1';
import { sound } from './engine/sound.js?v=20261219.1';
import { CURRENT_APP_VERSION, registerPWAAndCacheGuard, forceClearCacheAndReload } from './cache-guard.js?v=20261219.1';

const SAVE_KEY = 'zukan_save_v1';

// ===== 永続セーブ状態 =====
function defaultSave() {
  return {
    started: false,
    starterId: 'p_dog',
    partnerId: 'p_dog',
    partnerHp: 60,
    unlockedWorld: 1,
    currentWorldId: 1,
    freeMode: false,
    sealedIds: [], // number[] (1..30)
    history: [],   // { label, answer, wrongCount, worldId, mode, at }
    muted: false,
  };
}

let save = loadSave();
let deferredInstallPrompt = null;
let prevScreen = 'screen-title';
let activeScreen = 'screen-title';

// 探索マップの一時状態
let playerPos = { x: 1, y: 1 };
let mapAnimTimer = null;
let mapAnimFrame = 0;
let toastTimer = null;

// バトルの一時状態
let battle = null;

// UIフィルタ状態
let zukanFilter = 'all';
let logFilter = 'all';
let pwInputBuffer = '';

// ===== セーブ／ロード =====
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    return { ...defaultSave(), ...parsed };
  } catch (_) {
    return defaultSave();
  }
}

function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (_) {}
}

function getCurrentPartner() {
  return getPartnerById(save.partnerId);
}

// ===== DOMヘルパー =====
const $ = (id) => document.getElementById(id);

function showScreen(screenId) {
  if (activeScreen !== screenId) {
    prevScreen = activeScreen;
    activeScreen = screenId;
  }
  document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
  const target = $(screenId);
  if (target) target.classList.add('active');

  const topbar = $('topbar');
  if (screenId === 'screen-title' || screenId === 'screen-partner' || screenId === 'screen-world-select') {
    topbar.classList.add('hidden');
  } else {
    topbar.classList.remove('hidden');
  }

  // マップアニメーション制御
  if (screenId === 'screen-map') {
    startMapLoop();
    renderMapPanel();
  } else {
    stopMapLoop();
  }

  updateTopbar();
}

function updateTopbar() {
  const world = getWorldById(save.currentWorldId);
  const partner = getCurrentPartner();
  const maxHp = partner.maxHp;
  const hp = Math.max(0, Math.min(maxHp, save.partnerHp));
  const pct = Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));

  $('topbar-world').textContent = `W${world.id}：${world.name}`;
  $('topbar-sealed').textContent = String(save.sealedIds.length);
  $('topbar-hp-text').textContent = `${hp}/${maxHp}`;
  const fill = $('topbar-hp-fill');
  fill.style.width = `${pct}%`;
  fill.classList.toggle('warn', pct <= 45 && pct > 20);
  fill.classList.toggle('danger', pct <= 20);

  const icon = save.muted ? '🔇' : '🔊';
  $('btn-mute').textContent = icon;
  $('btn-title-mute').textContent = save.muted ? '🔇 おとOFF' : '🔊 おとON';
  $('title-sealed-count').textContent = String(save.sealedIds.length);
  $('btn-continue').classList.toggle('hidden', !save.started);
}

// ===== モーダル =====
function openModal(contentHtml, buttons = []) {
  $('modal-content').innerHTML = contentHtml;
  const actionsEl = $('modal-actions');
  actionsEl.innerHTML = '';
  buttons.forEach((b) => {
    const btn = document.createElement('button');
    btn.className = b.className || 'retro-btn btn-blue';
    btn.textContent = b.label;
    btn.addEventListener('click', () => {
      sound.click();
      if (b.close !== false) closeModal();
      if (b.onClick) b.onClick();
    });
    actionsEl.appendChild(btn);
  });
  $('modal-overlay').classList.remove('hidden');
}

function closeModal() {
  $('modal-overlay').classList.add('hidden');
}

// ===== タブレット操作抑止（ピンチイン/アウト・ドラッグスクロール禁止） =====
function setupTouchGuards() {
  // iOS Safari ジェスチャー（ピンチ）抑止
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  });

  // マルチタッチ・画面外ドラッグスクロール抑止
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) {
      e.preventDefault();
      return;
    }
    const scrollable = e.target.closest('.scrollable');
    if (!scrollable) {
      e.preventDefault();
    }
  }, { passive: false });

  // ダブルタップズーム抑止
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
      if (!e.target.closest('button')) {
        e.preventDefault();
      }
    }
    lastTouchEnd = now;
  }, { passive: false });
}

// ===== フルスクリーン & PWA インストール =====
function toggleFullscreen() {
  sound.click();
  const doc = document;
  const docEl = document.documentElement;
  const isFs = doc.fullscreenElement || doc.webkitFullscreenElement;
  if (!isFs) {
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(docEl)).catch(() => {
        showFullscreenHint();
      });
    } else {
      showFullscreenHint();
    }
  } else {
    const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
    if (exit) Promise.resolve(exit.call(doc)).catch(() => {});
  }
}

function showFullscreenHint() {
  openModal(
    `<h3 class="modal-title">ぜんがめんで あそぶには</h3>
     <p class="modal-text">iPad の Safari では、うえの <b>きょうゆうボタン（□に↑）</b>から<br><b>「ホーム画面に ついか」</b>を えらぶと、<br>おおきな ぜんがめんで あそべるよ！</p>`,
    [{ label: 'わかった！', className: 'retro-btn btn-green' }]
  );
}

function setupPWAInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    $('btn-install-pwa').classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    $('btn-install-pwa').classList.add('hidden');
  });
}

async function triggerPWAInstall() {
  sound.click();
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice.catch(() => {});
  deferredInstallPrompt = null;
  $('btn-install-pwa').classList.add('hidden');
}

// ===== 1. タイトル画面初期化 =====
function renderTitleParade() {
  const sample = [
    STARTERS[0].sprite,
    getAnimalById(6).sprite,
    getAnimalById(12).sprite,
    getAnimalById(24).sprite,
    getAnimalById(30).sprite,
  ];
  $('title-parade').innerHTML = sample
    .map((sp) => `<div class="parade-item">${spriteToSVG(sp)}</div>`)
    .join('');
}

// ===== 2. 相棒選択 =====
function renderPartnerSelect() {
  const grid = $('partner-grid');
  grid.innerHTML = '';
  STARTERS.forEach((p) => {
    const btn = document.createElement('button');
    btn.className = 'partner-card';
    btn.innerHTML = `
      <div class="sprite-box md">${spriteToSVG(p.sprite)}</div>
      <div class="partner-card-name">${p.name}</div>
      <div class="partner-card-trait">${p.trait}</div>
      <div class="partner-card-skill">とくぎ：${p.skillName}</div>
      <div class="partner-card-desc">${p.desc}</div>
    `;
    btn.addEventListener('click', () => {
      sound.correct();
      save.started = true;
      save.starterId = p.id;
      save.partnerId = p.id;
      save.partnerHp = p.maxHp;
      save.unlockedWorld = 1;
      save.currentWorldId = 1;
      save.freeMode = false;
      save.sealedIds = [];
      save.history = [];
      persistSave();
      enterWorld(1);
    });
    grid.appendChild(btn);
  });
}

// ===== 3. ワールド選択 =====
function renderWorldSelect(isFree = true) {
  save.freeMode = isFree;
  const grid = $('world-grid');
  grid.innerHTML = '';
  WORLDS.forEach((w) => {
    const sealedCount = w.animalIds.filter((id) => save.sealedIds.includes(id)).length;
    const bossSealed = save.sealedIds.includes(w.bossId);
    const boss = getAnimalById(w.bossId);
    const locked = !isFree && w.id > save.unlockedWorld;

    const btn = document.createElement('button');
    btn.className = 'world-card';
    btn.style.borderColor = bossSealed ? '#ffd942' : w.theme.border;
    if (locked) {
      btn.style.opacity = '0.5';
    }
    btn.innerHTML = `
      <div class="world-num">ワールド ${w.id}</div>
      <div class="sprite-box sm">${spriteToSVG(boss.sprite)}</div>
      <div class="world-name">${w.name}</div>
      <div class="world-math">${w.mathLabel}</div>
      <div class="world-progress">${sealedCount} / ${w.animalIds.length} ふういん</div>
      ${bossSealed ? '<div class="world-badge-clear">クリア！</div>' : locked ? '<div class="world-num">まだ</div>' : ''}
    `;
    btn.addEventListener('click', () => {
      if (locked) {
        sound.bump();
        return;
      }
      sound.click();
      if (!save.started) {
        save.started = true;
        save.partnerId = save.starterId || 'p_dog';
        save.partnerHp = getCurrentPartner().maxHp;
      }
      persistSave();
      enterWorld(w.id);
    });
    grid.appendChild(btn);
  });
}

// ===== 4. マップ探索 =====
function enterWorld(worldId) {
  save.currentWorldId = worldId;
  const world = getWorldById(worldId);
  playerPos = getStartPos(world);
  // ワールド突入時は相棒を全回復して気持ちよくスタート
  save.partnerHp = getCurrentPartner().maxHp;
  persistSave();
  showScreen('screen-map');
  showMapToast(`ワールド${world.id}：${world.name}`);
}

function showMapToast(msg) {
  const el = $('map-toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2000);
}

function renderMapPanel() {
  const world = getWorldById(save.currentWorldId);
  const partner = getCurrentPartner();
  const sealedInWorld = world.animalIds.filter((id) => save.sealedIds.includes(id)).length;
  $('map-partner-sprite').innerHTML = spriteToSVG(partner.sprite);
  $('map-partner-name').textContent = `${partner.name}（とくぎ：${partner.skillName}）`;
  $('map-world-math').textContent = world.mathLabel;
  $('map-world-progress').textContent = `${sealedInWorld}/${world.animalIds.length}`;
  drawMap();
}

function startMapLoop() {
  stopMapLoop();
  drawMap();
  mapAnimTimer = setInterval(() => {
    mapAnimFrame++;
    drawMap();
  }, 380);
}

function stopMapLoop() {
  if (mapAnimTimer) {
    clearInterval(mapAnimTimer);
    mapAnimTimer = null;
  }
}

function drawMap() {
  const canvas = $('map-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const world = getWorldById(save.currentWorldId);
  const th = world.theme;
  const tileSize = Math.floor(Math.min(canvas.width / MAP_WIDTH, canvas.height / MAP_HEIGHT));
  const offsetX = Math.floor((canvas.width - tileSize * MAP_WIDTH) / 2);
  const offsetY = Math.floor((canvas.height - tileSize * MAP_HEIGHT) / 2);

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // タイル描画
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      const ch = getTile(world, x, y);
      const px = offsetX + x * tileSize;
      const py = offsetY + y * tileSize;

      if (ch === '#') {
        ctx.fillStyle = th.wall;
        ctx.fillRect(px, py, tileSize, tileSize);
        ctx.fillStyle = th.wallTop;
        ctx.fillRect(px + 2, py + 2, tileSize - 4, tileSize - 8);
        ctx.fillStyle = th.wallMark;
        ctx.fillRect(px + 6, py + 6, 4, 4);
        ctx.fillRect(px + tileSize - 12, py + 12, 4, 4);
      } else if (ch === '~') {
        ctx.fillStyle = th.water;
        ctx.fillRect(px, py, tileSize, tileSize);
        const waveShift = (mapAnimFrame % 2) * 4;
        ctx.fillStyle = '#5cc8d7';
        ctx.fillRect(px + 6 + waveShift, py + 10, 10, 3);
        ctx.fillRect(px + 14 - waveShift, py + 24, 10, 3);
      } else {
        ctx.fillStyle = (x + y) % 2 === 0 ? th.floor : th.floorAlt;
        ctx.fillRect(px, py, tileSize, tileSize);
        // 薄いグリッド線
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.strokeRect(px + 0.5, py + 0.5, tileSize - 1, tileSize - 1);

        if (ch === ',') {
          ctx.fillStyle = th.accent;
          ctx.fillRect(px + tileSize * 0.28, py + tileSize * 0.35, 5, 5);
          ctx.fillRect(px + tileSize * 0.62, py + tileSize * 0.60, 4, 4);
        } else if (ch === 'H') {
          // かいふくのいずみ
          const pulse = mapAnimFrame % 2 === 0 ? '#66e0ff' : '#aaf2ff';
          ctx.fillStyle = '#1b5f8c';
          ctx.fillRect(px + 4, py + 4, tileSize - 8, tileSize - 8);
          ctx.fillStyle = pulse;
          ctx.beginPath();
          ctx.arc(px + tileSize / 2, py + tileSize / 2, tileSize * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = `bold ${Math.round(tileSize * 0.4)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', px + tileSize / 2, py + tileSize / 2 + 1);
        }
      }
    }
  }

  // どうぶつ配置描画
  const bobY = (mapAnimFrame % 2 === 0) ? -1 : 1;
  world.animalIds.forEach((aid) => {
    const pos = world.spawns[aid];
    if (!pos) return;
    const animal = getAnimalById(aid);
    const sealed = save.sealedIds.includes(aid);
    const px = offsetX + pos.x * tileSize;
    const py = offsetY + pos.y * tileSize;

    if (sealed) {
      // ふういん済みは小さなチェック印つきプレート
      ctx.fillStyle = 'rgba(20, 40, 30, 0.72)';
      ctx.fillRect(px + 4, py + 4, tileSize - 8, tileSize - 8);
      ctx.strokeStyle = '#ffd942';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 4, py + 4, tileSize - 8, tileSize - 8);
      ctx.fillStyle = '#84f26b';
      ctx.font = `bold ${Math.round(tileSize * 0.42)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('済', px + tileSize / 2, py + tileSize / 2 + 1);
      return;
    }

    // ボス用ハイライト枠
    if (animal.boss) {
      ctx.strokeStyle = mapAnimFrame % 2 === 0 ? '#ffd942' : '#ff6b6b';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 2, py + 2, tileSize - 4, tileSize - 4);
    }

    drawSpriteToCanvas(ctx, animal.sprite, px + 3, py + 3 + bobY, tileSize - 6);

    if (animal.boss) {
      ctx.fillStyle = '#ffd942';
      ctx.font = `bold ${Math.round(tileSize * 0.28)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('★', px + tileSize / 2, py + 6);
    }
  });

  // プレイヤー（相棒）描画
  const partner = getCurrentPartner();
  const ppx = offsetX + playerPos.x * tileSize;
  const ppy = offsetY + playerPos.y * tileSize;
  ctx.fillStyle = 'rgba(66, 201, 107, 0.35)';
  ctx.fillRect(ppx + 2, ppy + 2, tileSize - 4, tileSize - 4);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(ppx + 2, ppy + 2, tileSize - 4, tileSize - 4);
  drawSpriteToCanvas(ctx, partner.sprite, ppx + 2, ppy + 2 + bobY, tileSize - 4);
}

function tryMove(dx, dy) {
  if (activeScreen !== 'screen-map') return;
  const world = getWorldById(save.currentWorldId);
  const nx = playerPos.x + dx;
  const ny = playerPos.y + dy;

  if (!isWalkable(world, nx, ny)) {
    sound.bump();
    return;
  }

  playerPos = { x: nx, y: ny };
  sound.move();

  // かいふくのいずみ判定
  if (getTile(world, nx, ny) === 'H') {
    const partner = getCurrentPartner();
    save.partnerHp = partner.maxHp;
    persistSave();
    sound.heal();
    showMapToast('いずみの ちからで HP ぜんかいふく！');
    $('map-msg').innerHTML = 'きもちいい！<br>HPが ぜんかいふく したよ！';
    updateTopbar();
    drawMap();
    return;
  }

  // どうぶつとの接触判定
  for (const aid of world.animalIds) {
    const pos = world.spawns[aid];
    if (pos && pos.x === nx && pos.y === ny) {
      const animal = getAnimalById(aid);
      const alreadySealed = save.sealedIds.includes(aid);
      if (alreadySealed) {
        // すでに封印済みでも「もういちど れんしゅうバトル」が可能
        openModal(
          `<div class="sprite-box md">${spriteToSVG(animal.sprite)}</div>
           <h3 class="modal-title">${animal.name}</h3>
           <p class="modal-text">もう ふういん できているよ！<br>もういちど けいさん バトルを する？</p>`,
          [
            { label: 'やめる', className: 'retro-btn btn-gray' },
            { label: 'バトルする！', className: 'retro-btn btn-green', onClick: () => startBattle(animal, true) },
          ]
        );
      } else {
        startBattle(animal, false);
      }
      return;
    }
  }

  drawMap();
}

function handleMapCanvasTap(e) {
  if (activeScreen !== 'screen-map') return;
  const canvas = $('map-canvas');
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  const cx = (clientX - rect.left) * (canvas.width / rect.width);
  const cy = (clientY - rect.top) * (canvas.height / rect.height);

  const tileSize = Math.floor(Math.min(canvas.width / MAP_WIDTH, canvas.height / MAP_HEIGHT));
  const offsetX = Math.floor((canvas.width - tileSize * MAP_WIDTH) / 2);
  const offsetY = Math.floor((canvas.height - tileSize * MAP_HEIGHT) / 2);

  const tx = Math.floor((cx - offsetX) / tileSize);
  const ty = Math.floor((cy - offsetY) / tileSize);
  if (tx < 0 || tx >= MAP_WIDTH || ty < 0 || ty >= MAP_HEIGHT) return;

  const dx = tx - playerPos.x;
  const dy = ty - playerPos.y;
  if (dx === 0 && dy === 0) return;

  // タップ方向へ1歩進む（優先軸が壁なら別軸も試す）
  if (Math.abs(dx) >= Math.abs(dy)) {
    const sx = dx > 0 ? 1 : -1;
    const world = getWorldById(save.currentWorldId);
    if (isWalkable(world, playerPos.x + sx, playerPos.y)) {
      tryMove(sx, 0);
    } else if (dy !== 0) {
      tryMove(0, dy > 0 ? 1 : -1);
    } else {
      sound.bump();
    }
  } else {
    const sy = dy > 0 ? 1 : -1;
    const world = getWorldById(save.currentWorldId);
    if (isWalkable(world, playerPos.x, playerPos.y + sy)) {
      tryMove(0, sy);
    } else if (dx !== 0) {
      tryMove(dx > 0 ? 1 : -1, 0);
    } else {
      sound.bump();
    }
  }
}

// ===== 5. バトルシステム =====
function startBattle(animal, isPractice = false) {
  sound.encounter();
  const partner = getCurrentPartner();
  battle = {
    enemy: animal,
    enemyHp: animal.maxHp,
    isPractice,
    mode: 'normal', // 'normal' | 'skill'
    question: null,
    stepIdx: 0,
    inputStr: '',
    wrongCount: 0,
    locked: false,
  };
  if (save.partnerHp <= getRescueThreshold(partner.maxHp)) {
    save.partnerHp = partner.maxHp;
  }

  $('battle-stage').setAttribute('data-world', String(save.currentWorldId));
  $('enemy-sprite').innerHTML = spriteToSVG(animal.sprite);
  $('battle-partner-sprite').innerHTML = spriteToSVG(partner.sprite);
  $('enemy-name').textContent = animal.name;
  $('battle-partner-name').textContent = partner.name;
  $('cmd-skill-name').textContent = partner.skillName;
  $('enemy-boss-badge').classList.toggle('hidden', !animal.boss);

  const catBadge = $('enemy-cat-badge');
  catBadge.textContent = animal.category;
  catBadge.className = 'cat-badge';
  if (animal.category === 'もういない') catBadge.classList.add('extinct');
  if (animal.category === 'そうぞうじょう') catBadge.classList.add('legend');

  $('rescue-line-text').textContent = String(getRescueThreshold(partner.maxHp));
  $('card-throw-fx').innerHTML = spriteToSVG(CARD_SPRITE);
  $('battle-msg').textContent = `${animal.name}が あらわれた！ どうする？`;

  showCommandPanel();
  updateBattleHUD();
  showScreen('screen-battle');
}

function updateBattleHUD() {
  if (!battle) return;
  const partner = getCurrentPartner();
  const eMax = battle.enemy.maxHp;
  const eHp = Math.max(0, battle.enemyHp);
  const ePct = Math.round((eHp / eMax) * 100);
  $('enemy-hp-fill').style.width = `${ePct}%`;
  $('enemy-hp-text').textContent = `${eHp}/${eMax}`;

  const pMax = partner.maxHp;
  const pHp = Math.max(0, save.partnerHp);
  const pPct = Math.round((pHp / pMax) * 100);
  const pFill = $('battle-partner-hp-fill');
  pFill.style.width = `${pPct}%`;
  pFill.classList.toggle('warn', pPct <= 45 && pPct > 20);
  pFill.classList.toggle('danger', pPct <= 20);
  $('battle-partner-hp-text').textContent = `${pHp}/${pMax}`;
  $('partner-danger-badge').classList.toggle('hidden', pPct > 25);

  const chance = calcSealChance(eHp, eMax, battle.enemy.boss);
  $('seal-chance-text').textContent = `${chance}%`;

  updateTopbar();
}

function showCommandPanel() {
  $('battle-cmd-panel').classList.remove('hidden');
  $('battle-quiz-panel').classList.add('hidden');
  $('quiz-hint-box').classList.add('hidden');
}

function beginQuestion(mode) {
  if (!battle || battle.locked) return;
  sound.click();
  battle.mode = mode;
  battle.question = generateQuestion(save.currentWorldId, mode);
  battle.stepIdx = 0;
  battle.inputStr = '';
  battle.wrongCount = 0;

  $('battle-cmd-panel').classList.add('hidden');
  $('battle-quiz-panel').classList.remove('hidden');
  $('quiz-hint-box').classList.add('hidden');
  $('quiz-answer-display').classList.remove('wrong');
  $('quiz-answer-display').textContent = '';

  const partner = getCurrentPartner();
  $('quiz-mode-tag').textContent = mode === 'skill' ? `とくぎ：${partner.skillName}` : 'こうげき';
  $('quiz-mode-tag').style.background = mode === 'skill' ? '#f08c2e' : '#2f8a4c';

  renderQuestion();
  $('battle-msg').textContent = mode === 'skill'
    ? 'とくぎの もんだいだ！ ステップごとに とこう！'
    : 'けいさんの こたえを いれてね！';
}

function renderQuestion() {
  const q = battle.question;
  if (!q) return;
  const qEl = $('quiz-question');
  const stepTag = $('quiz-step-tag');
  const stepPrompt = $('quiz-step-prompt');

  if (q.type === 'decompose') {
    if (q.missingPos === 'left') {
      qEl.innerHTML = `${q.total} は <span class="blank-box">◯</span> と ${q.known}`;
    } else {
      qEl.innerHTML = `${q.total} は ${q.known} と <span class="blank-box">◯</span>`;
    }
  } else if (q.type === 'simple') {
    qEl.innerHTML = `${q.a} ${q.op} ${q.b} = <span class="blank-box">◯</span>`;
  } else if (q.type === 'sakuranbo_add' || q.type === 'sakuranbo_sub') {
    const op = q.type === 'sakuranbo_add' ? '+' : '-';
    qEl.innerHTML = `${q.a} ${op} ${q.b} = <span class="blank-box">◯</span>`;
  }

  if (q.steps && q.steps.length > 0) {
    const st = q.steps[battle.stepIdx];
    stepTag.classList.remove('hidden');
    stepTag.textContent = `ステップ ${battle.stepIdx + 1}/${q.steps.length}`;
    stepPrompt.classList.remove('hidden');
    stepPrompt.textContent = st.prompt;
  } else {
    stepTag.classList.add('hidden');
    stepPrompt.classList.add('hidden');
  }
}

function buildVisualHintHTML(q) {
  const vh = q.visualHint;
  if (!vh) return '';
  if (vh.kind === 'dots_add') {
    const reds = Array.from({ length: Math.min(vh.a, 15) }, () => '<i class="dot red"></i>').join('');
    const blues = Array.from({ length: Math.min(vh.b, 15) }, () => '<i class="dot blue"></i>').join('');
    return `<div class="dot-group">${reds}</div><span>+</span><div class="dot-group">${blues}</div>`;
  }
  if (vh.kind === 'dots_sub') {
    const keep = vh.a - vh.b;
    const dots = [];
    for (let i = 0; i < Math.min(vh.a, 18); i++) {
      dots.push(`<i class="dot ${i < keep ? 'red' : 'crossed'}"></i>`);
    }
    return `<div class="dot-group">${dots.join('')}</div>`;
  }
  if (vh.kind === 'ten_frame') {
    const cells = [];
    for (let i = 0; i < vh.total; i++) {
      cells.push(`<i class="dot ${i < vh.filled ? 'red' : 'empty'}"></i>`);
    }
    return `<div class="ten-frame">${cells.join('')}</div>`;
  }
  if (vh.kind === 'sakuranbo_add') {
    return `
      <div class="saku-diagram">
        <span class="saku-node gold">${vh.a}</span>
        <span>+</span>
        <div class="saku-split">
          <span class="saku-node">${vh.b}</span>
          <div class="saku-branches">
            <span class="saku-node pink">${vh.part1}</span>
            <span class="saku-node pink">${vh.part2}</span>
          </div>
        </div>
        <span>→ 10 + ${vh.part2}</span>
      </div>`;
  }
  if (vh.kind === 'sakuranbo_sub') {
    return `
      <div class="saku-diagram">
        <div class="saku-split">
          <span class="saku-node">${vh.a}</span>
          <div class="saku-branches">
            <span class="saku-node gold">10</span>
            <span class="saku-node pink">${vh.ones}</span>
          </div>
        </div>
        <span>- ${vh.b} → ${vh.remFromTen} + ${vh.ones}</span>
      </div>`;
  }
  return '';
}

function showQuizHint() {
  const q = battle.question;
  if (!q) return;
  const box = $('quiz-hint-box');
  box.classList.remove('hidden');
  if (q.steps && q.steps[battle.stepIdx]) {
    $('quiz-hint-text').textContent = `ヒント：${q.steps[battle.stepIdx].hint}`;
  } else {
    $('quiz-hint-text').textContent = `ヒント：${q.hintText}`;
  }
  $('quiz-hint-visual').innerHTML = buildVisualHintHTML(q);
}

function showFxText(text, color = '#ffd942') {
  const el = $('fx-text');
  el.textContent = text;
  el.style.color = color;
  el.classList.remove('hidden');
  // アニメーションリスタート
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = 'popUp 0.85s ease forwards';
  setTimeout(() => el.classList.add('hidden'), 900);
}

function recordHistory(q, wrongCount) {
  save.history.unshift({
    label: q.label,
    answer: q.answer,
    wrongCount,
    worldId: q.worldId,
    mode: q.mode,
    at: new Date().toISOString(),
  });
  // 最新200問まで保存
  if (save.history.length > 200) save.history.length = 200;
  persistSave();
}

function submitAnswer() {
  if (!battle || battle.locked || !battle.question) return;
  if (battle.inputStr === '') {
    sound.bump();
    $('battle-msg').textContent = 'すうじを おして こたえを いれてね！';
    return;
  }

  const q = battle.question;
  const val = Number(battle.inputStr);
  const expected = q.steps && q.steps.length > 0 ? q.steps[battle.stepIdx].answer : q.answer;

  if (val === expected) {
    sound.correct();
    $('quiz-answer-display').classList.remove('wrong');

    // ステップ式がまだ残っている場合
    if (q.steps && battle.stepIdx < q.steps.length - 1) {
      battle.stepIdx++;
      battle.inputStr = '';
      $('quiz-answer-display').textContent = '';
      $('quiz-hint-box').classList.add('hidden');
      renderQuestion();
      showFxText('せいかい！', '#84f26b');
      $('battle-msg').textContent = 'いいぞ！ つぎの ステップも とこう！';
      return;
    }

    // 全正解 → 記録して攻撃発動！
    recordHistory(q, battle.wrongCount);
    battle.locked = true;
    const partner = getCurrentPartner();
    const dmg = calcPlayerDamage(partner, battle.mode, battle.wrongCount);
    const isSkill = battle.mode === 'skill';

    if (isSkill) sound.special();
    else sound.attack();

    $('battle-partner-sprite').classList.add('attacking');
    setTimeout(() => {
      $('battle-partner-sprite').classList.remove('attacking');
      $('enemy-sprite').classList.add('hit');
      battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
      updateBattleHUD();
      showFxText(`${dmg} ダメージ！`, isSkill ? '#ffaa4c' : '#ffd942');
      $('battle-msg').textContent = `${partner.name}の ${isSkill ? partner.skillName : 'こうげき'}！ ${dmg} ダメージ！`;

      setTimeout(() => {
        $('enemy-sprite').classList.remove('hit');
        battle.locked = false;
        if (battle.enemyHp <= 0) {
          // HP 0 で自動ふういん（1年生が挫折しない救済ルール）
          handleSealSuccess(true);
        } else {
          showCommandPanel();
        }
      }, 650);
    }, 280);
  } else {
    // 不正解 → 反撃ダメージ＆ヒント表示、正解するまで進めない！
    sound.wrong();
    battle.wrongCount++;
    battle.inputStr = '';
    $('quiz-answer-display').textContent = '';
    $('quiz-answer-display').classList.add('wrong');

    const partner = getCurrentPartner();
    const dmg = calcEnemyDamage(battle.enemy, partner.maxHp);
    save.partnerHp = Math.max(0, save.partnerHp - dmg);
    persistSave();

    $('battle-stage').classList.add('shake');
    $('battle-partner-sprite').classList.add('hit');
    $('enemy-sprite').classList.add('attacking');
    updateBattleHUD();
    showFxText(`-${dmg}`, '#ff6b6b');
    showQuizHint();
    $('battle-msg').textContent = `おしい！ ${battle.enemy.name}の はんげき（-${dmg}）！ ヒントを みて もういちど！`;

    setTimeout(() => {
      $('battle-stage').classList.remove('shake');
      $('battle-partner-sprite').classList.remove('hit');
      $('enemy-sprite').classList.remove('attacking');
      // 強制保護チェック
      if (isRescueTriggered(save.partnerHp, partner.maxHp)) {
        handleForcedRescue();
      }
    }, 450);
  }
}

function throwAnimalCard() {
  if (!battle || battle.locked) return;
  battle.locked = true;
  sound.cardThrow();
  $('card-throw-fx').classList.remove('hidden');
  $('card-throw-fx').style.animation = 'none';
  void $('card-throw-fx').offsetWidth;
  $('card-throw-fx').style.animation = 'throwArc 0.75s cubic-bezier(0.2, 0.7, 0.3, 1) forwards';
  $('battle-msg').textContent = 'アニマルカードを なげた！ どうなるかな……？';

  setTimeout(() => {
    $('card-throw-fx').classList.add('hidden');
    const result = attemptSeal(battle.enemyHp, battle.enemy.maxHp, battle.enemy.boss);
    if (result.success) {
      handleSealSuccess(false);
    } else {
      sound.cardFail();
      const partner = getCurrentPartner();
      const dmg = Math.max(3, Math.floor(calcEnemyDamage(battle.enemy, partner.maxHp) * 0.6));
      save.partnerHp = Math.max(0, save.partnerHp - dmg);
      persistSave();
      $('battle-stage').classList.add('shake');
      updateBattleHUD();
      showFxText('のがれた…', '#9ec5ff');
      $('battle-msg').textContent = `あーっ！ かーどから にげた！（-${dmg}） もっと HPを へらそう！`;
      setTimeout(() => {
        $('battle-stage').classList.remove('shake');
        battle.locked = false;
        if (isRescueTriggered(save.partnerHp, partner.maxHp)) {
          handleForcedRescue();
        }
      }, 600);
    }
  }, 800);
}

function handleSealSuccess(byZeroHp) {
  sound.sealSuccess();
  const animal = battle.enemy;
  const isNew = !save.sealedIds.includes(animal.id);
  if (isNew) {
    save.sealedIds.push(animal.id);
    save.sealedIds.sort((a, b) => a - b);
  }
  let unlockedNext = false;
  if (animal.boss && save.unlockedWorld < Math.min(5, animal.world + 1)) {
    save.unlockedWorld = Math.min(5, animal.world + 1);
    unlockedNext = true;
  }
  // 勝利ごほうびで少し回復
  const partner = getCurrentPartner();
  save.partnerHp = Math.min(partner.maxHp, save.partnerHp + Math.round(partner.maxHp * 0.25));
  persistSave();
  updateTopbar();

  const allDone = save.sealedIds.length === 30;
  const extraMsg = allDone
    ? '<br><b style="color:#ffd942;">★ ぜん30たい コンプリート！ きみは ずかんマスターだ！！ ★</b>'
    : unlockedNext
      ? `<br><b style="color:#84f26b;">ワールド${save.unlockedWorld}が かいほう されたよ！</b>`
      : '';

  openModal(
    `<div class="sprite-box lg">${spriteToSVG(animal.sprite)}</div>
     <h3 class="modal-title">${byZeroHp ? 'じどう ふういん せいこう！' : 'ふういん せいこう！'}</h3>
     <p class="modal-text"><b>${animal.name}</b> を アニマルカードに ふういん したよ！<br>${animal.desc}${extraMsg}</p>`,
    [
      {
        label: 'ずかんで みる',
        className: 'retro-btn btn-blue',
        onClick: () => {
          battle = null;
          openZukan();
        },
      },
      {
        label: unlockedNext ? 'つぎの ワールドへ' : 'マップへ もどる',
        className: 'retro-btn btn-green',
        onClick: () => {
          const goNext = unlockedNext;
          const nextW = save.unlockedWorld;
          battle = null;
          if (goNext) enterWorld(nextW);
          else showScreen('screen-map');
        },
      },
    ]
  );
}

function handleForcedRescue() {
  sound.rescueAlert();
  const partner = getCurrentPartner();
  openModal(
    `<div class="sprite-box md">${spriteToSVG(RESCUE_SPRITE)}</div>
     <h3 class="modal-title danger">いきものきょうかいが とうちゃく！</h3>
     <p class="modal-text">
       ${partner.name}の HPが 5% いか に なったので、<br>
       <b>いきものきょうかい</b>が あいぼうを きょうせいほご しました。<br>
       つぎは がんばろう！（ふういんした ずかんは そのまま だよ！）
     </p>`,
    [
      {
        label: 'タイトルへ',
        className: 'retro-btn btn-gray',
        onClick: () => {
          battle = null;
          save.partnerHp = partner.maxHp;
          persistSave();
          showScreen('screen-title');
        },
      },
      {
        label: 'もういちど ちょうせん！',
        className: 'retro-btn btn-green',
        onClick: () => {
          battle = null;
          enterWorld(save.currentWorldId);
        },
      },
    ]
  );
}

// ===== 6. ずかん & 相棒交代 =====
function openZukan() {
  renderZukan();
  showScreen('screen-zukan');
}

function renderZukan() {
  $('zukan-count').textContent = String(save.sealedIds.length);
  const grid = $('zukan-grid');
  grid.innerHTML = '';

  const list = zukanFilter === 'all' ? ANIMALS : getAnimalsByWorld(Number(zukanFilter));
  list.forEach((a) => {
    const sealed = save.sealedIds.includes(a.id);
    const isPartner = save.partnerId === `a_${a.id}`;
    const card = document.createElement('button');
    card.className = `zukan-card ${sealed ? 'sealed' : 'locked'} ${isPartner ? 'current-partner' : ''}`;
    card.innerHTML = `
      <div class="zukan-num">No.${String(a.num).padStart(2, '0')}${a.boss ? ' ★' : ''}</div>
      <div class="sprite-box sm">${spriteToSVG(a.sprite)}</div>
      <div class="zukan-name">${sealed ? a.name : '？？？'}</div>
      ${isPartner ? '<div class="zukan-tag">あいぼう中</div>' : sealed ? `<div class="zukan-tag">${a.category}</div>` : ''}
    `;
    if (sealed) {
      card.addEventListener('click', () => {
        sound.click();
        openModal(
          `<div class="sprite-box lg">${spriteToSVG(a.sprite)}</div>
           <h3 class="modal-title">No.${String(a.num).padStart(2, '0')} ${a.name}</h3>
           <p class="modal-text">ぶんるい：<b>${a.category}</b>（${a.kind}）<br>とくぎ：<b>${a.skillName}</b><br>${a.desc}</p>`,
          [
            { label: 'とじる', className: 'retro-btn btn-gray' },
            {
              label: isPartner ? 'いま あいぼう中' : 'あいぼうに する！',
              className: 'retro-btn btn-green',
              onClick: () => {
                if (!isPartner) {
                  save.partnerId = `a_${a.id}`;
                  save.partnerHp = getCurrentPartner().maxHp;
                  persistSave();
                  updateTopbar();
                  renderZukan();
                  sound.correct();
                }
              },
            },
          ]
        );
      });
    }
    grid.appendChild(card);
  });
}

function openStarterSwapModal() {
  const buttonsHtml = STARTERS.map((p) => {
    const active = save.partnerId === p.id;
    return `<button class="retro-btn ${active ? 'btn-gold' : 'btn-blue'}" data-swap="${p.id}">${p.name}（${p.skillName}）${active ? ' ★' : ''}</button>`;
  }).join('');

  openModal(
    `<h3 class="modal-title">あいぼうを かえる</h3>
     <p class="modal-text">さいしょの 4たいか、ずかんに ふういんした どうぶつから えらべるよ！</p>
     <div class="menu-btn-stack">${buttonsHtml}</div>`,
    [
      { label: 'ずかんから えらぶ', className: 'retro-btn btn-green', onClick: () => openZukan() },
      { label: 'とじる', className: 'retro-btn btn-gray' },
    ]
  );

  document.querySelectorAll('[data-swap]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-swap');
      save.partnerId = id;
      save.partnerHp = getCurrentPartner().maxHp;
      persistSave();
      sound.correct();
      closeModal();
      updateTopbar();
      if (activeScreen === 'screen-map') renderMapPanel();
    });
  });
}

// ===== 7. きろく（解いた問題の見直し） =====
function openLog() {
  renderLog();
  showScreen('screen-log');
}

function renderLog() {
  const all = save.history;
  const wrongOnly = all.filter((h) => h.wrongCount > 0);
  const firstTry = all.length - wrongOnly.length;
  $('log-summary').textContent = `1ぱつせいかい：${firstTry}もん / ぜんぶ：${all.length}もん（まちがえ：${wrongOnly.length}もん）`;

  const list = logFilter === 'wrong' ? wrongOnly : all;
  const el = $('log-list');
  if (list.length === 0) {
    el.innerHTML = `<div class="log-item"><span class="log-q" style="text-align:center;">まだ きろくが ないよ。</span></div>`;
    return;
  }
  el.innerHTML = list.map((item) => {
    const hadWrong = item.wrongCount > 0;
    const mark = hadWrong ? '△' : '◎';
    const expr = item.label.replace('?', item.answer).replace('◯', item.answer);
    return `
      <div class="log-item ${hadWrong ? 'had-wrong' : ''}">
        <span class="log-mark" style="color:${hadWrong ? '#ff8f8f' : '#84f26b'}">${mark}</span>
        <span class="log-q">${expr}</span>
        <span class="log-meta">W${item.worldId} / ${hadWrong ? `${item.wrongCount}かい まちがえ` : 'ばっちり！'}</span>
      </div>`;
  }).join('');
}

// ===== 8. ふっかつのじゅもん =====
function openPassword(mode = 'show') {
  pwInputBuffer = '';
  $('pw-msg').textContent = '';
  renderGojuonPanel();
  setPasswordTab(mode);
  showScreen('screen-password');
}

function setPasswordTab(mode) {
  const show = mode === 'show';
  $('pw-tab-show').classList.toggle('active', show);
  $('pw-tab-input').classList.toggle('active', !show);
  $('pw-panel-show').classList.toggle('hidden', !show);
  $('pw-panel-input').classList.toggle('hidden', show);

  if (show) {
    const code = encodePassword({
      sealedIds: save.sealedIds,
      unlockedWorld: save.unlockedWorld,
      starterId: save.starterId,
    });
    $('pw-code-display').textContent = code;
    $('pw-meta-text').textContent = `ワールド${save.unlockedWorld}まで かいほう ／ ふういん ${save.sealedIds.length}たい`;
  } else {
    renderPwSlots();
  }
}

function renderGojuonPanel() {
  const grid = $('gojuon-grid');
  if (grid.childElementCount > 0) return;
  KANA_TABLE.forEach((ch) => {
    const btn = document.createElement('button');
    btn.className = 'kana-btn';
    btn.textContent = ch;
    btn.addEventListener('click', () => {
      sound.click();
      if (pwInputBuffer.length >= 8) return;
      pwInputBuffer += ch;
      $('pw-msg').textContent = '';
      renderPwSlots();
    });
    grid.appendChild(btn);
  });
}

function renderPwSlots() {
  const el = $('pw-input-slots');
  el.innerHTML = '';
  for (let i = 0; i < 8; i++) {
    const ch = pwInputBuffer[i] || '';
    const slot = document.createElement('div');
    slot.className = `pw-slot ${ch ? 'filled' : ''}`;
    slot.textContent = ch;
    el.appendChild(slot);
  }
}

// ===== メニューモーダル =====
function openMenuModal() {
  openModal(
    `<h3 class="modal-title">メニュー</h3>
     <div class="menu-btn-stack">
       <button class="retro-btn btn-blue" id="m-swap">🐾 あいぼうを かえる</button>
       <button class="retro-btn btn-purple" id="m-pass">🔑 ふっかつのじゅもん</button>
       <button class="retro-btn btn-green" id="m-worlds">🌍 ワールドえらび</button>
       <button class="retro-btn btn-gray" id="m-full">⛶ ぜんがめん オン／オフ</button>
       <button class="retro-btn btn-orange" id="m-cache">🔄 さいしんばんに する（キャッシュけし）</button>
     </div>
     <div class="version-tag">ver ${CURRENT_APP_VERSION}</div>`,
    [{ label: 'とじる', className: 'retro-btn btn-gray' }]
  );

  $('m-swap').addEventListener('click', () => { sound.click(); closeModal(); openStarterSwapModal(); });
  $('m-pass').addEventListener('click', () => { sound.click(); closeModal(); openPassword('show'); });
  $('m-worlds').addEventListener('click', () => { sound.click(); closeModal(); renderWorldSelect(save.freeMode); showScreen('screen-world-select'); });
  $('m-full').addEventListener('click', () => { closeModal(); toggleFullscreen(); });
  $('m-cache').addEventListener('click', () => { sound.click(); forceClearCacheAndReload(); });
}

// ===== イベント登録 =====
function bindEvents() {
  // 初回ユーザー操作でAudioアンロック
  document.addEventListener('pointerdown', () => sound.unlock(), { once: true });

  // タイトル
  $('btn-continue').addEventListener('click', () => {
    sound.click();
    enterWorld(save.currentWorldId || 1);
  });
  $('btn-start').addEventListener('click', () => {
    sound.click();
    renderPartnerSelect();
    showScreen('screen-partner');
  });
  $('btn-free').addEventListener('click', () => {
    sound.click();
    renderWorldSelect(true);
    showScreen('screen-world-select');
  });
  $('btn-pass-open').addEventListener('click', () => { sound.click(); openPassword('input'); });
  $('btn-title-zukan').addEventListener('click', () => { sound.click(); openZukan(); });
  $('btn-title-log').addEventListener('click', () => { sound.click(); openLog(); });
  $('btn-install-pwa').addEventListener('click', triggerPWAInstall);
  $('btn-fullscreen-title').addEventListener('click', toggleFullscreen);

  const toggleMute = () => {
    save.muted = !save.muted;
    sound.setMuted(save.muted);
    persistSave();
    updateTopbar();
    if (!save.muted) sound.click();
  };
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-title-mute').addEventListener('click', toggleMute);

  // トップバー
  $('btn-home').addEventListener('click', () => { sound.click(); battle = null; showScreen('screen-title'); });
  $('btn-zukan-top').addEventListener('click', () => { sound.click(); openZukan(); });
  $('btn-log-top').addEventListener('click', () => { sound.click(); openLog(); });
  $('btn-menu-top').addEventListener('click', () => { sound.click(); openMenuModal(); });

  // 相棒選択 / ワールド選択
  $('btn-partner-back').addEventListener('click', () => { sound.click(); showScreen('screen-title'); });
  $('btn-world-back').addEventListener('click', () => {
    sound.click();
    showScreen(save.started ? 'screen-map' : 'screen-title');
  });

  // マップ操作
  document.querySelectorAll('.dpad-btn[data-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = btn.getAttribute('data-dir');
      if (d === 'up') tryMove(0, -1);
      if (d === 'down') tryMove(0, 1);
      if (d === 'left') tryMove(-1, 0);
      if (d === 'right') tryMove(1, 0);
    });
  });
  $('btn-map-heal-hint').addEventListener('click', () => {
    sound.click();
    showMapToast('みずいろの「いずみ（+）」で HPが ぜんかいふく！');
  });
  $('map-canvas').addEventListener('click', handleMapCanvasTap);
  $('btn-map-swap').addEventListener('click', () => { sound.click(); openStarterSwapModal(); });
  $('btn-map-worlds').addEventListener('click', () => {
    sound.click();
    renderWorldSelect(save.freeMode);
    showScreen('screen-world-select');
  });

  // キーボード操作（PC Chrome向け：矢印・WASD・数字テンキー）
  window.addEventListener('keydown', (e) => {
    if (activeScreen === 'screen-map') {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); tryMove(0, -1); }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); tryMove(0, 1); }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); tryMove(-1, 0); }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); tryMove(1, 0); }
    } else if (activeScreen === 'screen-battle' && battle && !battle.locked) {
      if (!$('battle-quiz-panel').classList.contains('hidden')) {
        if (/^[0-9]$/.test(e.key)) {
          if (battle.inputStr.length < 3) {
            battle.inputStr += e.key;
            $('quiz-answer-display').textContent = battle.inputStr;
            sound.click();
          }
        } else if (e.key === 'Backspace') {
          battle.inputStr = battle.inputStr.slice(0, -1);
          $('quiz-answer-display').textContent = battle.inputStr;
          sound.click();
        } else if (e.key === 'Enter') {
          submitAnswer();
        }
      }
    }
  });

  // バトルコマンド
  $('btn-cmd-attack').addEventListener('click', () => beginQuestion('normal'));
  $('btn-cmd-skill').addEventListener('click', () => beginQuestion('skill'));
  $('btn-cmd-card').addEventListener('click', throwAnimalCard);
  $('btn-cmd-log').addEventListener('click', () => { sound.click(); openLog(); });
  $('btn-cmd-run').addEventListener('click', () => {
    sound.click();
    battle = null;
    showScreen('screen-map');
  });

  // 数字テンキー
  $('numpad').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || !battle || battle.locked) return;
    const num = btn.getAttribute('data-num');
    const action = btn.getAttribute('data-action');
    if (num !== null) {
      sound.click();
      if (battle.inputStr.length < 3) {
        battle.inputStr += num;
        $('quiz-answer-display').textContent = battle.inputStr;
        $('quiz-answer-display').classList.remove('wrong');
      }
    } else if (action === 'clear') {
      sound.click();
      battle.inputStr = '';
      $('quiz-answer-display').textContent = '';
    } else if (action === 'submit') {
      submitAnswer();
    }
  });

  // ずかん
  document.querySelectorAll('[data-zfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.click();
      zukanFilter = btn.getAttribute('data-zfilter');
      document.querySelectorAll('[data-zfilter]').forEach((b) => b.classList.toggle('active', b === btn));
      renderZukan();
    });
  });
  $('btn-zukan-close').addEventListener('click', () => {
    sound.click();
    showScreen(prevScreen === 'screen-battle' && battle ? 'screen-battle' : (save.started && prevScreen !== 'screen-title' ? 'screen-map' : 'screen-title'));
  });

  // きろく
  document.querySelectorAll('[data-lfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.click();
      logFilter = btn.getAttribute('data-lfilter');
      document.querySelectorAll('[data-lfilter]').forEach((b) => b.classList.toggle('active', b === btn));
      renderLog();
    });
  });
  $('btn-log-close').addEventListener('click', () => {
    sound.click();
    showScreen(prevScreen === 'screen-battle' && battle ? 'screen-battle' : (save.started && prevScreen !== 'screen-title' ? 'screen-map' : 'screen-title'));
  });

  // ふっかつのじゅもん
  $('pw-tab-show').addEventListener('click', () => { sound.click(); setPasswordTab('show'); });
  $('pw-tab-input').addEventListener('click', () => { sound.click(); setPasswordTab('input'); });
  $('btn-pw-copy').addEventListener('click', async () => {
    sound.click();
    const code = $('pw-code-display').textContent;
    try {
      await navigator.clipboard.writeText(code);
      $('btn-pw-copy').textContent = '✅ コピーしたよ！';
      setTimeout(() => { $('btn-pw-copy').textContent = '📋 コピーする'; }, 1600);
    } catch (_) {
      openModal(`<h3 class="modal-title">ふっかつのじゅもん</h3><p class="modal-text" style="font-size:1.8rem;color:#ffd942;font-weight:900;">${code}</p>`, [{ label: 'とじる', className: 'retro-btn btn-gray' }]);
    }
  });
  $('btn-pw-back').addEventListener('click', () => {
    sound.click();
    pwInputBuffer = pwInputBuffer.slice(0, -1);
    renderPwSlots();
  });
  $('btn-pw-clear').addEventListener('click', () => {
    sound.click();
    pwInputBuffer = '';
    $('pw-msg').textContent = '';
    renderPwSlots();
  });
  $('btn-pw-load').addEventListener('click', () => {
    const res = decodePassword(pwInputBuffer);
    if (!res.ok) {
      sound.wrong();
      $('pw-msg').textContent = res.error;
      return;
    }
    sound.sealSuccess();
    save.started = true;
    save.sealedIds = res.data.sealedIds;
    save.unlockedWorld = res.data.unlockedWorld;
    save.currentWorldId = res.data.unlockedWorld;
    save.starterId = res.data.starterId;
    save.partnerId = res.data.starterId;
    save.partnerHp = getCurrentPartner().maxHp;
    persistSave();
    openModal(
      `<h3 class="modal-title">ふっかつ せいこう！</h3>
       <p class="modal-text">ふういん <b>${save.sealedIds.length}たい</b> ／ ワールド<b>${save.unlockedWorld}</b> まで かいほう で ふっかつ したよ！</p>`,
      [{ label: 'ぼうけんへ！', className: 'retro-btn btn-green', onClick: () => enterWorld(save.currentWorldId) }]
    );
  });
  $('btn-pw-close').addEventListener('click', () => {
    sound.click();
    showScreen(save.started && prevScreen === 'screen-map' ? 'screen-map' : 'screen-title');
  });
}

// ===== 起動 =====
function init() {
  sound.setMuted(save.muted);
  $('app-ver-label').textContent = CURRENT_APP_VERSION;
  setupTouchGuards();
  setupPWAInstall();
  registerPWAAndCacheGuard();
  renderTitleParade();
  bindEvents();
  updateTopbar();
}

init();
