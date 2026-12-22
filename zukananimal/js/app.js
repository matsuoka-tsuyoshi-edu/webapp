/**
 * app.js — 『ふういん！ ずかんどうぶつ』 メインアプリコントローラ
 */

import { STARTERS, ANIMALS, MATH_TYPES, getAnimalById, getAnimalsByWorld, getPartnerById } from './data/animals.js?v=20261222.4';
import { WORLDS, GRID_COLS, GRID_ROWS, MIRROR_WORLD_ID, generateRandomWorldMap, getRoomCoord, roomKey, getWorldById, getTile, isWalkable } from './data/worlds.js?v=20261222.4';
import { spriteToSVG, drawSpriteToCanvas, CARD_SPRITE, RESCUE_SPRITE } from './engine/pixel.js?v=20261222.4';
import { generateQuestion } from './math/generator.js?v=20261222.4';
import { getPartnerMaxHp, getPartnerAtk, getExpForNextLevel, calcSealExp, applyExpGain, calcPlayerDamage, calcEnemyDamage, calcSealChance, getSealChanceText, attemptSeal, isRescueTriggered, getRescueThreshold } from './engine/battle.js?v=20261222.4';
import { encodePassword, encodeMirrorPassword, decodePassword, formatPasswordDisplay, getDeviceTag, KANA_TABLE } from './engine/password.js?v=20261222.4';
import { drawQRToCanvas } from './engine/qrcode.js?v=20261222.4';
import { sound } from './engine/sound.js?v=20261222.4';
import { CURRENT_APP_VERSION, registerPWAAndCacheGuard, forceClearCacheAndReload } from './cache-guard.js?v=20261222.4';

const SAVE_KEY = 'zukan_save_v1';

// ===== 永続セーブ状態 =====
function defaultSave() {
  return {
    started: false,
    starterId: 'p_dog',
    partnerId: 'p_dog',
    level: 1,
    exp: 0,
    partnerHp: 60,
    unlockedWorld: 1,
    unlockedMirror: false,
    currentWorldId: 1,
    freeMode: false,
    sealedIds: [], // number[] (1..40)
    history: [],   // { label, answer, wrongCount, worldId, mode, at }
    muted: false,
    inputMode: 'handwriting', // 'handwriting' (default) | 'numpad'
  };
}

let save = loadSave();
let deferredInstallPrompt = null;
let prevScreen = 'screen-title';
let activeScreen = 'screen-title';
let zukanReturnScreen = 'screen-title';
let logReturnScreen = 'screen-title';
let pwReturnScreen = 'screen-title';

// 探索マップの一時状態（4×4ランダムマップ＋スクロールカメラ）
const MAP_TILE_SIZE = 56;
let currentMapData = null;
let playerPos = { x: 1, y: 1 };
let camX = 0;
let camY = 0;
let mapRafId = null;
let mapAnimTime = 0;
let toastTimer = null;

// バトルの一時状態
let battle = null;
let tensPad = null;
let onesPad = null;
let mirrorRegenTimer = null;
let pwShowKind = 'main'; // 'main' | 'mirror'
const MIRROR_GRACE_MS = 12000;
const MIRROR_TICK_MS = 2500;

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
  const base = getPartnerById(save.partnerId);
  const lv = Math.max(1, save.level || 1);
  return {
    ...base,
    maxHp: getPartnerMaxHp(base, lv),
    atk: getPartnerAtk(base, lv),
    baseMaxHp: base.maxHp,
    baseAtk: base.atk,
  };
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
  if (screenId !== 'screen-battle') {
    stopMirrorRegen();
  }

  updateTopbar();
}

function updateTopbar() {
  const world = getWorldById(save.currentWorldId);
  const partner = getCurrentPartner();
  const maxHp = partner.maxHp;
  const hp = Math.max(0, Math.min(maxHp, save.partnerHp));
  const pct = Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));

  if (save.sealedIds.includes(30)) save.unlockedMirror = true;
  const totalZukan = save.unlockedMirror ? 40 : 30;
  $('topbar-world').textContent = `W${world.id}：${world.name}`;
  $('topbar-lv').textContent = String(save.level || 1);
  $('topbar-sealed').textContent = String(save.sealedIds.length);
  $('topbar-total').textContent = String(totalZukan);
  $('topbar-hp-text').textContent = `${hp}/${maxHp}`;
  const fill = $('topbar-hp-fill');
  fill.style.width = `${pct}%`;
  fill.classList.toggle('warn', pct <= 45 && pct > 20);
  fill.classList.toggle('danger', pct <= 20);

  const icon = save.muted ? '🔇' : '🔊';
  $('btn-mute').textContent = icon;
  $('btn-title-mute').textContent = save.muted ? '🔇 おとOFF' : '🔊 おとON';
  $('title-sealed-count').textContent = String(save.sealedIds.length);
  $('title-total-count').textContent = String(totalZukan);
  $('btn-continue').classList.toggle('hidden', !save.started);
  $('btn-title-mirror').classList.toggle('hidden', !save.unlockedMirror);
  $('ztab-mirror').classList.toggle('hidden', !save.unlockedMirror);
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

// ===== タブレット操作抑止（ピンチイン/アウト・ドラッグスクロール・ダブルタップ拡大禁止） =====
function setupTouchGuards() {
  // iOS Safari ジェスチャー（ピンチ）抑止
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
    document.addEventListener(ev, (e) => {
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
  });

  // ダブルクリック拡大抑止
  document.addEventListener('dblclick', (e) => {
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  // マルチタッチ（2本指ピンチ）抑止
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1 && e.cancelable) {
      e.preventDefault();
    }
  }, { passive: false });

  // マルチタッチ・画面外ドラッグスクロール抑止
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) {
      if (e.cancelable) e.preventDefault();
      return;
    }
    const scrollable = e.target.closest('.scrollable');
    if (!scrollable && e.cancelable) {
      e.preventDefault();
    }
  }, { passive: false });

  // iPad Safari ダブルタップ拡大の厳格抑止（ボタン含む！）
  // ※ 異なるボタン同士の素早い連打（方向キー・数字キー・五十音）は妨げず、
  //    同じ箇所の連続ダブルタップによる拡大だけを確実に止める
  let lastTouchEnd = 0;
  let lastTouchBtn = null;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    const btn = e.target.closest('button');
    const isRapid = now - lastTouchEnd <= 350;
    const isSameSpot = !btn || btn === lastTouchBtn;
    if (isRapid && isSameSpot && e.cancelable) {
      e.preventDefault();
    }
    lastTouchEnd = now;
    lastTouchBtn = btn;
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
      save.level = 1;
      save.exp = 0;
      save.partnerHp = p.maxHp;
      save.unlockedWorld = 1;
      save.unlockedMirror = false;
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

// ===== 3. ワールド選択（ボスを ふういんすると つぎが かいほう） =====
function renderWorldSelect() {
  save.freeMode = false;
  if (save.sealedIds.includes(30)) save.unlockedMirror = true;
  const grid = $('world-grid');
  grid.innerHTML = '';
  WORLDS.filter((w) => !w.hidden || save.unlockedMirror).forEach((w) => {
    const sealedCount = w.animalIds.filter((id) => save.sealedIds.includes(id)).length;
    const bossSealed = save.sealedIds.includes(w.bossId);
    const boss = getAnimalById(w.bossId);
    const locked = w.mirror ? !save.unlockedMirror : w.id > save.unlockedWorld;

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

// ===== 4. マップ探索（4×4ランダムマップ＋スクロール） =====
function enterWorld(worldId) {
  save.currentWorldId = worldId;
  const world = getWorldById(worldId);
  currentMapData = generateRandomWorldMap(world);
  playerPos = { ...currentMapData.startPos };

  // カメラをプレイヤー中心に即スナップ
  const target = getTargetCamera();
  camX = target.x;
  camY = target.y;

  // ワールド突入時は相棒を全回復して気持ちよくスタート
  save.partnerHp = getCurrentPartner().maxHp;
  persistSave();
  $('map-msg').innerHTML = '4×4の へやを たんけんしよう！<br>みぎうえの ミニマップを みてね。';
  showScreen('screen-map');
  showMapToast(`W${world.id}：${world.name}（4×4ランダムマップ）`);
}

function getTargetCamera() {
  const canvas = $('map-canvas');
  if (!canvas || !currentMapData) return { x: 0, y: 0 };
  const worldPxW = currentMapData.width * MAP_TILE_SIZE;
  const worldPxH = currentMapData.height * MAP_TILE_SIZE;
  const centerX = (playerPos.x + 0.5) * MAP_TILE_SIZE;
  const centerY = (playerPos.y + 0.5) * MAP_TILE_SIZE;
  const maxX = Math.max(0, worldPxW - canvas.width);
  const maxY = Math.max(0, worldPxH - canvas.height);
  return {
    x: Math.max(0, Math.min(maxX, centerX - canvas.width / 2)),
    y: Math.max(0, Math.min(maxY, centerY - canvas.height / 2)),
  };
}

function ensureMapData() {
  const world = getWorldById(save.currentWorldId);
  if (!currentMapData || currentMapData.worldId !== world.id) {
    currentMapData = generateRandomWorldMap(world);
    playerPos = { ...currentMapData.startPos };
    const target = getTargetCamera();
    camX = target.x;
    camY = target.y;
  }
}

function showMapToast(msg) {
  const el = $('map-toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

function renderMapPanel() {
  ensureMapData();
  const world = getWorldById(save.currentWorldId);
  const partner = getCurrentPartner();
  const sealedInWorld = world.animalIds.filter((id) => save.sealedIds.includes(id)).length;
  const rm = getRoomCoord(playerPos.x, playerPos.y);
  currentMapData.visitedRooms.add(roomKey(rm.rc, rm.rr));

  $('map-partner-sprite').innerHTML = spriteToSVG(partner.sprite);
  $('map-partner-name').textContent = `${partner.name}（とくぎ：${partner.skillName}）`;
  $('map-world-math').textContent = world.mathLabel;
  $('map-world-progress').textContent = `${sealedInWorld}/${world.animalIds.length}（へや ${currentMapData.visitedRooms.size}/${GRID_COLS * GRID_ROWS}）`;
  const lv = save.level || 1;
  const need = getExpForNextLevel(lv);
  const expPct = lv >= 30 ? 100 : Math.min(100, Math.round(((save.exp || 0) / need) * 100));
  $('map-lv-text').textContent = `Lv ${lv}`;
  $('map-exp-fill').style.width = `${expPct}%`;
  drawMap();
}

function startMapLoop() {
  stopMapLoop();
  const tick = (ts) => {
    mapAnimTime = ts || 0;
    if (currentMapData) {
      const target = getTargetCamera();
      camX += (target.x - camX) * 0.22;
      camY += (target.y - camY) * 0.22;
      if (Math.abs(target.x - camX) < 0.4) camX = target.x;
      if (Math.abs(target.y - camY) < 0.4) camY = target.y;
      drawMap();
    }
    mapRafId = requestAnimationFrame(tick);
  };
  mapRafId = requestAnimationFrame(tick);
}

function stopMapLoop() {
  if (mapRafId !== null) {
    cancelAnimationFrame(mapRafId);
    mapRafId = null;
  }
}

function drawMinimap(ctx, canvas, world) {
  const cellW = 18;
  const cellH = 14;
  const gap = 4;
  const pad = 6;
  const boxW = pad * 2 + GRID_COLS * cellW + (GRID_COLS - 1) * gap;
  const boxH = pad * 2 + GRID_ROWS * cellH + (GRID_ROWS - 1) * gap + 12;
  const bx = canvas.width - boxW - 8;
  const by = 8;
  const playerRm = getRoomCoord(playerPos.x, playerPos.y);
  const pulse = Math.floor(mapAnimTime / 320) % 2 === 0;

  ctx.save();
  ctx.fillStyle = 'rgba(9, 14, 29, 0.86)';
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.fillStyle = '#ffd942';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('4×4 マップ', bx + boxW / 2, by + 3);

  const startY = by + 15;
  const rx = (c) => bx + pad + c * (cellW + gap);
  const ry = (r) => startY + r * (cellH + gap);

  // 通路ライン描画
  ctx.fillStyle = '#5c78b8';
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const links = currentMapData.roomLinks[roomKey(c, r)];
      if (!links) continue;
      if (links.E && c + 1 < GRID_COLS) {
        ctx.fillRect(rx(c) + cellW, ry(r) + cellH / 2 - 2, gap, 4);
      }
      if (links.S && r + 1 < GRID_ROWS) {
        ctx.fillRect(rx(c) + cellW / 2 - 2, ry(r) + cellH, 4, gap);
      }
    }
  }

  // 各ルーム描画
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const key = roomKey(c, r);
      const isVisited = currentMapData.visitedRooms.has(key);
      const isHere = c === playerRm.rc && r === playerRm.rr;
      const isBossRm = c === currentMapData.bossRoom.rc && r === currentMapData.bossRoom.rr;
      const x = rx(c);
      const y = ry(r);

      ctx.fillStyle = isHere ? '#2d7a47' : isVisited ? '#283d6e' : '#161e33';
      ctx.fillRect(x, y, cellW, cellH);
      ctx.strokeStyle = isHere ? '#84f26b' : isBossRm ? '#ffd942' : isVisited ? '#8ea6e6' : '#404f75';
      ctx.lineWidth = isHere ? 2 : 1;
      ctx.strokeRect(x, y, cellW, cellH);

      // いずみマーク（発見済みor薄いヒント）
      const hasHeal = currentMapData.healRooms.some((hr) => hr.rc === c && hr.rr === r);
      if (hasHeal) {
        ctx.fillStyle = isVisited ? '#66e0ff' : 'rgba(102, 224, 255, 0.45)';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', x + cellW / 2, y + cellH / 2 + 1);
      }

      // どうぶつマーク
      for (const aid of world.animalIds) {
        const arm = currentMapData.animalRooms[aid];
        if (!arm || arm.rc !== c || arm.rr !== r) continue;
        const sealed = save.sealedIds.includes(aid);
        const animal = getAnimalById(aid);
        if (animal.boss) {
          ctx.fillStyle = sealed ? '#84f26b' : '#ffd942';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sealed ? '済' : '★', x + cellW / 2, y + cellH / 2 + 1);
        } else if (!sealed) {
          ctx.fillStyle = isVisited ? '#ff9d3b' : 'rgba(255, 157, 59, 0.55)';
          ctx.fillRect(x + cellW / 2 - 3, y + cellH / 2 - 3, 6, 6);
        } else if (isVisited) {
          ctx.fillStyle = '#84f26b';
          ctx.fillRect(x + cellW / 2 - 2, y + cellH / 2 - 2, 4, 4);
        }
      }

      // プレイヤー点
      if (isHere && pulse) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + cellW / 2 - 2, y + cellH / 2 - 2, 4, 4);
      }
    }
  }
  ctx.restore();
}

function drawMap() {
  const canvas = $('map-canvas');
  if (!canvas) return;
  ensureMapData();
  const ctx = canvas.getContext('2d');
  const world = getWorldById(save.currentWorldId);
  const th = world.theme;
  const tileSize = MAP_TILE_SIZE;
  const animStep = Math.floor(mapAnimTime / 380);
  const bobY = (animStep % 2 === 0) ? -1.5 : 1.5;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 可視範囲のタイルのみ描画（軽量・高速）
  const startCol = Math.max(0, Math.floor(camX / tileSize) - 1);
  const endCol = Math.min(currentMapData.width - 1, Math.ceil((camX + canvas.width) / tileSize) + 1);
  const startRow = Math.max(0, Math.floor(camY / tileSize) - 1);
  const endRow = Math.min(currentMapData.height - 1, Math.ceil((camY + canvas.height) / tileSize) + 1);

  const ox = -Math.round(camX);
  const oy = -Math.round(camY);

  for (let y = startRow; y <= endRow; y++) {
    for (let x = startCol; x <= endCol; x++) {
      const ch = getTile(currentMapData, x, y);
      const px = ox + x * tileSize;
      const py = oy + y * tileSize;
      const rm = getRoomCoord(x, y);
      const inBossRoom = rm.rc === currentMapData.bossRoom.rc && rm.rr === currentMapData.bossRoom.rr;

      if (ch === '#') {
        ctx.fillStyle = th.wall;
        ctx.fillRect(px, py, tileSize, tileSize);
        ctx.fillStyle = th.wallTop;
        ctx.fillRect(px + 3, py + 3, tileSize - 6, tileSize - 11);
        ctx.fillStyle = th.wallMark;
        ctx.fillRect(px + 9, py + 9, 5, 5);
        ctx.fillRect(px + tileSize - 16, py + 17, 5, 5);
      } else if (ch === '~') {
        ctx.fillStyle = th.water;
        ctx.fillRect(px, py, tileSize, tileSize);
        const waveShift = (animStep % 2) * 5;
        ctx.fillStyle = '#5cc8d7';
        ctx.fillRect(px + 8 + waveShift, py + 14, 14, 4);
        ctx.fillRect(px + 20 - waveShift, py + 34, 14, 4);
      } else {
        ctx.fillStyle = inBossRoom && (x + y) % 2 === 0
          ? (th.bossFloor || th.floor)
          : ((x + y) % 2 === 0 ? th.floor : th.floorAlt);
        ctx.fillRect(px, py, tileSize, tileSize);
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.strokeRect(px + 0.5, py + 0.5, tileSize - 1, tileSize - 1);

        if (ch === ',') {
          ctx.fillStyle = th.accent;
          ctx.fillRect(px + 15, py + 18, 6, 6);
          ctx.fillRect(px + 34, py + 32, 5, 5);
        } else if (ch === 'H') {
          const pulse = animStep % 2 === 0 ? '#66e0ff' : '#bdf6ff';
          ctx.fillStyle = '#1b5f8c';
          ctx.fillRect(px + 5, py + 5, tileSize - 10, tileSize - 10);
          ctx.strokeStyle = '#9ee8ff';
          ctx.lineWidth = 2;
          ctx.strokeRect(px + 5, py + 5, tileSize - 10, tileSize - 10);
          ctx.fillStyle = pulse;
          ctx.beginPath();
          ctx.arc(px + tileSize / 2, py + tileSize / 2, tileSize * 0.30, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 24px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', px + tileSize / 2, py + tileSize / 2 + 1);
        }
      }
    }
  }

  // どうぶつ配置描画
  world.animalIds.forEach((aid) => {
    const pos = currentMapData.spawns[aid];
    if (!pos) return;
    const px = ox + pos.x * tileSize;
    const py = oy + pos.y * tileSize;
    if (px + tileSize < 0 || px > canvas.width || py + tileSize < 0 || py > canvas.height) return;

    const animal = getAnimalById(aid);
    const sealed = save.sealedIds.includes(aid);

    if (sealed) {
      ctx.fillStyle = 'rgba(20, 40, 30, 0.78)';
      ctx.fillRect(px + 6, py + 6, tileSize - 12, tileSize - 12);
      ctx.strokeStyle = '#ffd942';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 6, py + 6, tileSize - 12, tileSize - 12);
      ctx.fillStyle = '#84f26b';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('済', px + tileSize / 2, py + tileSize / 2 + 1);
      return;
    }

    if (animal.boss) {
      ctx.strokeStyle = animStep % 2 === 0 ? '#ffd942' : '#ff6b6b';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 2, py + 2, tileSize - 4, tileSize - 4);
    }

    drawSpriteToCanvas(ctx, animal.sprite, px + 4, py + 4 + bobY, tileSize - 8);

    if (animal.boss) {
      ctx.fillStyle = '#ffd942';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', px + tileSize / 2, py + 10);
    }
  });

  // プレイヤー（相棒）描画
  const partner = getCurrentPartner();
  const ppx = ox + playerPos.x * tileSize;
  const ppy = oy + playerPos.y * tileSize;
  ctx.fillStyle = 'rgba(66, 201, 107, 0.35)';
  ctx.fillRect(ppx + 2, ppy + 2, tileSize - 4, tileSize - 4);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(ppx + 2, ppy + 2, tileSize - 4, tileSize - 4);
  drawSpriteToCanvas(ctx, partner.sprite, ppx + 3, ppy + 3 + bobY, tileSize - 6);

  // 4×4 ミニマップを右上に重ね描き
  drawMinimap(ctx, canvas, world);
}

function tryMove(dx, dy) {
  if (activeScreen !== 'screen-map') return;
  ensureMapData();
  const world = getWorldById(save.currentWorldId);
  const nx = playerPos.x + dx;
  const ny = playerPos.y + dy;

  if (!isWalkable(currentMapData, nx, ny)) {
    sound.bump();
    return;
  }

  playerPos = { x: nx, y: ny };
  sound.move();

  // 訪問済みルーム更新
  const rm = getRoomCoord(nx, ny);
  const rk = roomKey(rm.rc, rm.rr);
  const isNewRoom = !currentMapData.visitedRooms.has(rk);
  currentMapData.visitedRooms.add(rk);
  if (isNewRoom) {
    const isBossRm = rm.rc === currentMapData.bossRoom.rc && rm.rr === currentMapData.bossRoom.rr;
    if (isBossRm) {
      showMapToast('ボスの へやだ！ じゅんびは いい？');
    }
    const sealedInWorld = world.animalIds.filter((id) => save.sealedIds.includes(id)).length;
    $('map-world-progress').textContent = `${sealedInWorld}/${world.animalIds.length}（へや ${currentMapData.visitedRooms.size}/${GRID_COLS * GRID_ROWS}）`;
  }

  // かいふくのいずみ判定
  if (getTile(currentMapData, nx, ny) === 'H') {
    const partner = getCurrentPartner();
    save.partnerHp = partner.maxHp;
    persistSave();
    sound.heal();
    showMapToast('いずみの ちからで HP ぜんかいふく！');
    $('map-msg').innerHTML = 'きもちいい！<br>HPが ぜんかいふく したよ！';
    updateTopbar();
    return;
  }

  // どうぶつとの接触判定
  for (const aid of world.animalIds) {
    const pos = currentMapData.spawns[aid];
    if (pos && pos.x === nx && pos.y === ny) {
      const animal = getAnimalById(aid);
      const alreadySealed = save.sealedIds.includes(aid);
      if (alreadySealed) {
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
}

function handleMapCanvasTap(e) {
  if (activeScreen !== 'screen-map' || !currentMapData) return;
  const canvas = $('map-canvas');
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  const cx = (clientX - rect.left) * (canvas.width / rect.width);
  const cy = (clientY - rect.top) * (canvas.height / rect.height);

  // スクロールカメラ座標を加味してタイル座標を算出
  const tx = Math.floor((cx + camX) / MAP_TILE_SIZE);
  const ty = Math.floor((cy + camY) / MAP_TILE_SIZE);
  if (tx < 0 || tx >= currentMapData.width || ty < 0 || ty >= currentMapData.height) return;

  const dx = tx - playerPos.x;
  const dy = ty - playerPos.y;
  if (dx === 0 && dy === 0) return;

  if (Math.abs(dx) >= Math.abs(dy)) {
    const sx = dx > 0 ? 1 : -1;
    if (isWalkable(currentMapData, playerPos.x + sx, playerPos.y)) {
      tryMove(sx, 0);
    } else if (dy !== 0) {
      tryMove(0, dy > 0 ? 1 : -1);
    } else {
      sound.bump();
    }
  } else {
    const sy = dy > 0 ? 1 : -1;
    if (isWalkable(currentMapData, playerPos.x, playerPos.y + sy)) {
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
  $('battle-partner-lv').textContent = `Lv ${save.level || 1}`;
  $('cmd-skill-name').textContent = partner.skillName;
  const normEst = partner.atk + 2;
  const skillEst = Math.round(partner.atk * (partner.skillMult || 1.9)) + 6;
  $('cmd-attack-pwr').textContent = `(だいたい ${normEst})`;
  $('cmd-skill-pwr').textContent = `(だいたい ${skillEst}！)`;
  $('cmd-skill-sub').textContent = animal.mirror
    ? 'たし2・ひき2 ミックス！'
    : 'さくらんぼ・たし2・ひき2';
  $('enemy-boss-badge').classList.toggle('hidden', !animal.boss);

  const catBadge = $('enemy-cat-badge');
  catBadge.textContent = animal.category;
  catBadge.className = 'cat-badge';
  if (animal.category === 'もういない') catBadge.classList.add('extinct');
  if (animal.category === 'そうぞうじょう') catBadge.classList.add('legend');

  const mt = MATH_TYPES[animal.mathType] || MATH_TYPES.add_noc;
  const typeBadge = $('enemy-type-badge');
  typeBadge.textContent = mt.short;
  typeBadge.style.borderColor = mt.color;
  typeBadge.style.color = mt.color;
  $('cmd-attack-sub').textContent = mt.label;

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
  const sealInfo = getSealChanceText(chance);
  const sealEl = $('seal-chance-text');
  sealEl.textContent = sealInfo.text;
  sealEl.style.color = sealInfo.color;

  updateTopbar();
}

// ===== ミラーワールド敵HPじわじわ回復 =====
function stopMirrorRegen() {
  if (mirrorRegenTimer) {
    clearInterval(mirrorRegenTimer);
    mirrorRegenTimer = null;
  }
}

function startMirrorRegen() {
  stopMirrorRegen();
  if (!battle || !battle.enemy.mirror) {
    $('mirror-regen-wrap').classList.add('hidden');
    return;
  }
  const wrap = $('mirror-regen-wrap');
  const label = $('mirror-regen-label');
  const fill = $('mirror-regen-fill');
  wrap.classList.remove('hidden');

  const startMs = Date.now();
  let lastHealAt = startMs + MIRROR_GRACE_MS;

  const updateBar = () => {
    if (!battle || !battle.enemy.mirror || battle.locked || $('battle-quiz-panel').classList.contains('hidden')) {
      stopMirrorRegen();
      return;
    }
    const elapsed = Date.now() - startMs;
    if (elapsed < MIRROR_GRACE_MS) {
      const left = Math.ceil((MIRROR_GRACE_MS - elapsed) / 1000);
      const pct = Math.max(0, Math.round(((MIRROR_GRACE_MS - elapsed) / MIRROR_GRACE_MS) * 100));
      label.textContent = `🪞 かいふくまで あと ${left}びょう`;
      label.classList.remove('active');
      fill.style.width = `${pct}%`;
      fill.classList.remove('active');
    } else {
      label.textContent = '🪞 かがみの ちからで かいふく中！ はやく とこう！';
      label.classList.add('active');
      fill.style.width = '100%';
      fill.classList.add('active');
      const now = Date.now();
      if (now - lastHealAt >= MIRROR_TICK_MS) {
        lastHealAt = now;
        if (battle.enemyHp < battle.enemy.maxHp && battle.enemyHp > 0) {
          const healAmt = battle.enemy.boss ? 4 : 3;
          battle.enemyHp = Math.min(battle.enemy.maxHp, battle.enemyHp + healAmt);
          updateBattleHUD();
          showFxText(`+${healAmt}`, '#a8f0ff');
        }
      }
    }
  };
  updateBar();
  mirrorRegenTimer = setInterval(updateBar, 250);
}

function showCommandPanel() {
  stopMirrorRegen();
  $('screen-battle').classList.remove('quiz-active');
  $('battle-cmd-panel').classList.remove('hidden');
  $('battle-quiz-panel').classList.add('hidden');
  $('quiz-hint-box').classList.add('hidden');
  if (battle && battle.enemy.mirror) {
    $('mirror-regen-wrap').classList.remove('hidden');
    $('mirror-regen-label').textContent = '🪞 12びょう たつと HPが じわじわ かいふく！';
    $('mirror-regen-label').classList.remove('active');
    $('mirror-regen-fill').style.width = '100%';
    $('mirror-regen-fill').classList.remove('active');
  } else {
    $('mirror-regen-wrap').classList.add('hidden');
  }
}

function beginQuestion(mode) {
  if (!battle || battle.locked) return;
  sound.click();
  battle.mode = mode;
  battle.question = generateQuestion(save.currentWorldId, mode, battle.enemy.mathType || 'add_noc');
  battle.stepIdx = 0;
  battle.inputStr = '';
  battle.wrongCount = 0;
  battle.hwConfirmOnce = false;
  battle.usedKeyboard = false;

  $('screen-battle').classList.add('quiz-active');
  $('battle-cmd-panel').classList.add('hidden');
  $('battle-quiz-panel').classList.remove('hidden');
  $('quiz-hint-box').classList.add('hidden');
  $('quiz-answer-display').classList.remove('wrong');
  $('quiz-answer-display').textContent = '';
  clearHandwritingPads();
  applyInputModeUI();
  startMirrorRegen();

  const partner = getCurrentPartner();
  const qmt = MATH_TYPES[battle.question.mathType] || MATH_TYPES.add_noc;
  const tagEl = $('quiz-mode-tag');
  tagEl.textContent = mode === 'skill'
    ? `とくぎ：${qmt.short}`
    : `こうげき：${qmt.short}`;
  tagEl.style.background = mode === 'skill' ? '#f08c2e' : '#2f8a4c';

  renderQuestion();
  $('battle-msg').textContent = battle.question.type === 'sakuranbo'
    ? 'さくらんぼの ◯ に はいる すうじは？'
    : 'けいさんの こたえを いれてね！';
}

function renderQuestion() {
  const q = battle.question;
  if (!q) return;
  const qEl = $('quiz-question');
  const stepTag = $('quiz-step-tag');
  const stepPrompt = $('quiz-step-prompt');

  stepTag.classList.add('hidden');
  stepPrompt.classList.add('hidden');

  if (q.type === 'sakuranbo') {
    const leftHtml = q.missingPos === 'left'
      ? `<span class="saku-num active">◯</span>`
      : `<span class="saku-num filled">${q.known}</span>`;
    const rightHtml = q.missingPos === 'right'
      ? `<span class="saku-num active">◯</span>`
      : `<span class="saku-num filled">${q.known}</span>`;
    const lineHtml = q.missingPos === 'left'
      ? `${q.total} は <span class="blank-box">◯</span> と ${q.known}`
      : `${q.total} は ${q.known} と <span class="blank-box">◯</span>`;

    qEl.innerHTML = `
      <div class="saku-board">
        <div class="saku-v">
          <span class="saku-num main">${q.total}</span>
          <span class="saku-stem">／＼</span>
          <div class="saku-pair">
            ${leftHtml}
            ${rightHtml}
          </div>
        </div>
      </div>
      <div class="quiz-active-line">${lineHtml}</div>
    `;
    return;
  }

  // たしざん・ひきざん（シンプルな1つ穴埋めのみ）
  qEl.innerHTML = `${q.a} ${q.op} ${q.b} = <span class="blank-box">◯</span>`;
}

function buildVisualHintHTML(q) {
  const vh = q.visualHint;
  if (!vh) return '';
  if (vh.kind === 'dots_add') {
    const reds = Array.from({ length: Math.min(vh.a, 15) }, () => '<i class="dot red"></i>').join('');
    const blues = Array.from({ length: Math.min(vh.b, 15) }, () => '<i class="dot blue"></i>').join('');
    return `<div class="dot-group">${reds}</div><span>+</span><div class="dot-group">${blues}</div>`;
  }
  if (vh.kind === 'dots_add_ten') {
    // 10の枠に a を並べ、b のぶんだけ青ドットを並べて「10といくつ？」を自力で発見
    const cells = [];
    for (let i = 0; i < 10; i++) {
      cells.push(`<i class="dot ${i < vh.a ? 'red' : 'empty'}"></i>`);
    }
    const blues = Array.from({ length: vh.b }, () => '<i class="dot blue"></i>').join('');
    return `<div class="ten-frame">${cells.join('')}</div><span>←</span><div class="dot-group">${blues}</div>`;
  }
  if (vh.kind === 'dots_sub') {
    const keep = vh.a - vh.b;
    const dots = [];
    for (let i = 0; i < Math.min(vh.a, 18); i++) {
      dots.push(`<i class="dot ${i < keep ? 'red' : 'crossed'}"></i>`);
    }
    return `<div class="dot-group">${dots.join('')}</div>`;
  }
  if (vh.kind === 'dots_sub_ten') {
    // 10の枠から b 個を消して、さらにばらの ones 個を見せる
    const cells = [];
    for (let i = 0; i < 10; i++) {
      cells.push(`<i class="dot ${i < (10 - vh.b) ? 'red' : 'crossed'}"></i>`);
    }
    const extras = Array.from({ length: vh.ones }, () => '<i class="dot blue"></i>').join('');
    return `<div class="ten-frame">${cells.join('')}</div><span>+</span><div class="dot-group">${extras}</div>`;
  }
  if (vh.kind === 'ten_frame') {
    const cells = [];
    for (let i = 0; i < vh.total; i++) {
      cells.push(`<i class="dot ${i < vh.filled ? 'red' : 'empty'}"></i>`);
    }
    return `<div class="ten-frame">${cells.join('')}</div>`;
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

function initHandwritingPads() {
  if (!window.DigitPad || tensPad || onesPad) return;
  const onPadUpdate = () => {
    if (battle) {
      battle.hwConfirmOnce = false;
      if ((tensPad && tensPad.hasStrokes) || (onesPad && onesPad.hasStrokes)) {
        battle.usedKeyboard = false;
      }
    }
    syncHandwritingAnswerPreview();
  };
  tensPad = new window.DigitPad({
    canvas: $('hw-canvas-tens'),
    bubbleEl: $('hw-bubble-tens'),
    placeholderText: '1けたは から',
    disallowZero: true,
    onUpdate: onPadUpdate,
  });
  onesPad = new window.DigitPad({
    canvas: $('hw-canvas-ones'),
    bubbleEl: $('hw-bubble-ones'),
    placeholderText: 'ここに かいてね',
    disallowZero: false,
    onUpdate: onPadUpdate,
  });
}

function clearHandwritingPads() {
  if (tensPad) tensPad.clear();
  if (onesPad) onesPad.clear();
  if (battle) {
    battle.hwConfirmOnce = false;
    if (save.inputMode === 'handwriting') {
      battle.inputStr = '';
    }
  }
}

function getComposedHandwritingValue() {
  if (!onesPad) return { ok: false, reason: 'empty_ones' };
  const hasTens = tensPad && tensPad.hasStrokes;
  const hasOnes = onesPad.hasStrokes;
  if (!hasOnes) {
    if (hasTens) return { ok: false, reason: 'empty_ones_only_tens' };
    return { ok: false, reason: 'empty_ones' };
  }
  const onesPred = onesPad.prediction;
  if (!onesPred) return { ok: false, reason: 'too_faint' };

  let str = '';
  let unsure = onesPred.confidence < 0.50 && onesPred.secondConfidence > 0.22;

  if (hasTens) {
    const tensPred = tensPad.prediction;
    if (!tensPred) return { ok: false, reason: 'too_faint' };
    if (tensPred.digit === 0) return { ok: false, reason: 'tens_zero' };
    str += String(tensPred.digit);
    if (tensPred.confidence < 0.50 && tensPred.secondConfidence > 0.22) {
      unsure = true;
    }
  }
  str += String(onesPred.digit);
  return { ok: true, str, value: Number(str), unsure };
}

function syncHandwritingAnswerPreview() {
  if (!battle || save.inputMode !== 'handwriting') return;
  if (battle.usedKeyboard) return; // 外付けキーボード入力中は手書きで上書きしない
  const display = $('quiz-answer-display');
  const res = getComposedHandwritingValue();
  display.classList.remove('wrong');
  if (res.ok) {
    battle.inputStr = res.str;
    display.textContent = res.str;
  } else {
    battle.inputStr = '';
    if (res.reason === 'empty_ones_only_tens' && tensPad && tensPad.prediction) {
      display.textContent = `${tensPad.prediction.digit}_`;
    } else {
      display.textContent = '';
    }
  }
}

function applyInputModeUI() {
  const isHw = save.inputMode !== 'numpad' && !!window.DigitPad;
  $('hw-area').classList.toggle('hidden', !isHw);
  $('numpad').classList.toggle('hidden', isHw);
  $('btn-mode-hw').classList.toggle('active', isHw);
  $('btn-mode-num').classList.toggle('active', !isHw);
  if (isHw) {
    syncHandwritingAnswerPreview();
  } else if (battle) {
    $('quiz-answer-display').textContent = battle.inputStr || '';
  }
}

function setInputMode(mode) {
  sound.click();
  save.inputMode = mode === 'numpad' ? 'numpad' : 'handwriting';
  persistSave();
  if (battle) {
    battle.hwConfirmOnce = false;
    battle.inputStr = '';
    $('quiz-answer-display').textContent = '';
    $('quiz-answer-display').classList.remove('wrong');
    if (save.inputMode === 'handwriting') clearHandwritingPads();
  }
  applyInputModeUI();
}

function submitAnswer() {
  if (!battle || battle.locked || !battle.question) return;

  // 手書きモード時は提出直前に即認識＆誤認識防止ガード（外付けキーボード入力時はそのまま提出！）
  if (save.inputMode === 'handwriting' && !battle.usedKeyboard && tensPad && onesPad) {
    if (tensPad.hasStrokes && !tensPad.prediction) tensPad.recognizeNow();
    if (onesPad.hasStrokes && !onesPad.prediction) onesPad.recognizeNow();
    // デバウンス中なら確定させる
    if (tensPad.debounceTimer) tensPad.recognizeNow();
    if (onesPad.debounceTimer) onesPad.recognizeNow();

    const hw = getComposedHandwritingValue();
    if (!hw.ok) {
      sound.bump();
      if (hw.reason === 'tens_zero') {
        $('battle-msg').textContent = '「10のくらい」の 0 は いらないよ！ けしてね。';
      } else if (hw.reason === 'empty_ones_only_tens') {
        $('battle-msg').textContent = '「1のくらい」にも すうじを かいてね！';
      } else if (hw.reason === 'too_faint') {
        $('battle-msg').textContent = 'もう少し おおきく はっきり かいてね！';
      } else {
        $('battle-msg').textContent = '「1のくらい」に すうじを かいてね！';
      }
      return;
    }
    if (hw.unsure && !battle.hwConfirmOnce) {
      sound.bump();
      battle.hwConfirmOnce = true;
      $('battle-msg').textContent = `「${hw.str}」かな？ ちがったら けしてね。あっていれば もういちど「けってい！」`;
      return;
    }
    battle.hwConfirmOnce = false;
    battle.inputStr = hw.str;
    $('quiz-answer-display').textContent = hw.str;
  }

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
    stopMirrorRegen();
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
    battle.hwConfirmOnce = false;
    battle.usedKeyboard = false;
    clearHandwritingPads();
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
  let unlockedMirrorNow = false;
  if (animal.boss && animal.world < 5 && save.unlockedWorld < Math.min(5, animal.world + 1)) {
    save.unlockedWorld = Math.min(5, animal.world + 1);
    unlockedNext = true;
  }
  if (animal.id === 30 && !save.unlockedMirror) {
    save.unlockedMirror = true;
    unlockedMirrorNow = true;
  }
  // 勝利ごほうび：EXP獲得＆レベルアップ判定！
  const gain = calcSealExp(animal, battle.isPractice);
  const lvRes = applyExpGain(save.level || 1, save.exp || 0, gain);
  save.level = lvRes.level;
  save.exp = lvRes.exp;
  const partner = getCurrentPartner();
  if (lvRes.leveledUp) {
    save.partnerHp = partner.maxHp; // レベルアップ時は全回復！
  } else {
    save.partnerHp = Math.min(partner.maxHp, save.partnerHp + Math.round(partner.maxHp * 0.25));
  }
  persistSave();
  updateTopbar();

  const lvMsg = lvRes.leveledUp
    ? `<br><b style="color:#ffd942;">★ レベルアップ！ Lv ${lvRes.level}！（HP ぜんかいふく・こうげきUP）</b>`
    : `<br><span style="color:#9ee8ff;">けいけんち +${gain}（つぎまで ${getExpForNextLevel(save.level) - save.exp}）</span>`;
  const mainCount = save.sealedIds.filter((id) => id <= 30).length;
  const mirrorCount = save.sealedIds.filter((id) => id > 30).length;
  const all40Done = mainCount === 30 && mirrorCount === 10;
  const extraMsg = all40Done
    ? '<br><b style="color:#ffd942;">★★ ぜん40たい かんぜん コンプリート！！ きみは でんせつの ずかんマスターだ！！ ★★</b>'
    : unlockedMirrorNow
      ? '<br><b style="color:#a8f0ff;">🪞 かくしワールド「ミラーワールド」が あらわれた！！ レアな10たいが まっているよ！</b>'
      : unlockedNext
        ? `<br><b style="color:#84f26b;">ワールド${save.unlockedWorld}が かいほう されたよ！</b>`
        : '';

  openModal(
    `<div class="sprite-box lg">${spriteToSVG(animal.sprite)}</div>
     <h3 class="modal-title">${byZeroHp ? 'じどう ふういん せいこう！' : 'ふういん せいこう！'}</h3>
     <p class="modal-text"><b>${animal.name}</b> を アニマルカードに ふういん したよ！<br>${animal.desc}${lvMsg}${extraMsg}</p>`,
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
        label: unlockedMirrorNow ? '🪞 ミラーワールドへ！' : (unlockedNext ? 'つぎの ワールドへ' : 'マップへ もどる'),
        className: unlockedMirrorNow ? 'retro-btn btn-mirror' : 'retro-btn btn-green',
        onClick: () => {
          const goMirror = unlockedMirrorNow;
          const goNext = unlockedNext;
          const nextW = save.unlockedWorld;
          battle = null;
          if (goMirror) enterWorld(MIRROR_WORLD_ID);
          else if (goNext) enterWorld(nextW);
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
       ${partner.name}の HPが とても すくなく なったので、<br>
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
  if (activeScreen !== 'screen-zukan' && activeScreen !== 'screen-log' && activeScreen !== 'screen-password') {
    zukanReturnScreen = activeScreen === 'screen-battle' && !battle ? 'screen-map' : activeScreen;
  }
  renderZukan();
  showScreen('screen-zukan');
}

function renderZukan() {
  if (save.sealedIds.includes(30)) save.unlockedMirror = true;
  const totalZukan = save.unlockedMirror ? 40 : 30;
  $('zukan-count').textContent = String(save.sealedIds.length);
  $('zukan-total').textContent = String(totalZukan);
  $('ztab-mirror').classList.toggle('hidden', !save.unlockedMirror);
  const grid = $('zukan-grid');
  grid.innerHTML = '';

  const list = zukanFilter === 'all'
    ? ANIMALS.filter((a) => !a.mirror || save.unlockedMirror)
    : getAnimalsByWorld(Number(zukanFilter));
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
        const mt = MATH_TYPES[a.mathType] || MATH_TYPES.add_noc;
        openModal(
          `<div class="sprite-box lg">${spriteToSVG(a.sprite)}</div>
           <h3 class="modal-title">No.${String(a.num).padStart(2, '0')} ${a.name}</h3>
           <p class="modal-text">ぶんるい：<b>${a.category}</b>（${a.kind}）<br>さんすう：<b>${mt.label}</b><br>とくぎ：<b>${a.skillName}</b><br>${a.desc}</p>`,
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
  if (activeScreen !== 'screen-log' && activeScreen !== 'screen-zukan' && activeScreen !== 'screen-password') {
    logReturnScreen = activeScreen === 'screen-battle' && !battle ? 'screen-map' : activeScreen;
  }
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
  if (activeScreen !== 'screen-password' && activeScreen !== 'screen-zukan' && activeScreen !== 'screen-log') {
    pwReturnScreen = activeScreen === 'screen-battle' && !battle ? 'screen-map' : activeScreen;
  }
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
    $('pw-kind-tabs').classList.toggle('hidden', !save.unlockedMirror);
    if (!save.unlockedMirror) pwShowKind = 'main';
    $('pw-kind-main').classList.toggle('active', pwShowKind === 'main');
    $('pw-kind-mirror').classList.toggle('active', pwShowKind === 'mirror');
    $('pw-device-tag').textContent = getDeviceTag();

    if (pwShowKind === 'mirror' && save.unlockedMirror) {
      const code = encodeMirrorPassword({
        sealedIds: save.sealedIds,
        starterId: save.starterId,
        level: save.level || 1,
      });
      const mCount = save.sealedIds.filter((id) => id > 30).length;
      $('pw-show-desc').textContent = 'ミラーワールド専用の 12もじ（ミラージュもん）！';
      $('pw-code-display').textContent = formatPasswordDisplay(code);
      $('pw-meta-text').textContent = `ミラー かいほう ／ Lv ${save.level || 1} ／ レアふういん ${mCount}/10たい`;
    } else {
      const code = encodePassword({
        sealedIds: save.sealedIds,
        unlockedWorld: save.unlockedWorld,
        starterId: save.starterId,
        level: save.level || 1,
      });
      $('pw-show-desc').textContent = 'この 10もじを かきとめて おこう！（おなじ たんまつなら すぐ ふっかつ！）';
      $('pw-code-display').textContent = formatPasswordDisplay(code);
      $('pw-meta-text').textContent = `ワールド${save.unlockedWorld}まで ／ Lv ${save.level || 1} ／ ふういん ${save.sealedIds.filter((id) => id <= 30).length}/30たい`;
    }
  } else {
    renderPwSlots();
  }
}

function renderGojuonPanel() {
  const grid = $('gojuon-grid');
  if (grid.childElementCount > 0) return;

  // 教科書と同じ五十音表の並び：右から縦に あ→か→さ→た→な→は→ま 行
  const cols = [];
  for (let i = 0; i < KANA_TABLE.length; i += 5) {
    cols.push(KANA_TABLE.slice(i, i + 5));
  }
  cols.reverse(); // 左に ま行、右端に あ行 が来るように配置

  cols.forEach((colChars) => {
    const colEl = document.createElement('div');
    colEl.className = 'gojuon-col';
    for (let r = 0; r < 5; r++) {
      const ch = colChars[r];
      if (!ch) {
        const spacer = document.createElement('div');
        spacer.className = 'kana-empty';
        spacer.setAttribute('aria-hidden', 'true');
        colEl.appendChild(spacer);
        continue;
      }
      const btn = document.createElement('button');
      btn.className = 'kana-btn';
      btn.textContent = ch;
      btn.addEventListener('click', () => {
        sound.click();
        if (pwInputBuffer.length >= 12) return;
        pwInputBuffer += ch;
        $('pw-msg').textContent = '';
        renderPwSlots();
      });
      colEl.appendChild(btn);
    }
    grid.appendChild(colEl);
  });
}

function renderPwSlots() {
  const el = $('pw-input-slots');
  el.innerHTML = '';
  const slotCount = pwInputBuffer.length > 10 ? 12 : 10;
  for (let i = 0; i < slotCount; i++) {
    const ch = pwInputBuffer[i] || '';
    const slot = document.createElement('div');
    const isGap = slotCount === 12 ? (i === 4 || i === 8) : (i === 5);
    slot.className = `pw-slot ${ch ? 'filled' : ''} ${isGap ? 'pw-slot-gap' : ''}`;
    slot.textContent = ch;
    el.appendChild(slot);
  }
}

// ===== 他端末じゅもん用 3もん とっぱチャレンジ（kukuquest方式） =====
function startPasswordChallenge(restoredData) {
  const targetW = restoredData.isMirror ? 6 : (restoredData.unlockedWorld || 1);
  const questions = [];
  for (let i = 0; i < 3; i++) {
    if (restoredData.isMirror) {
      questions.push(generateQuestion(6, 'skill', 'mirror_mix'));
    } else {
      const mode = targetW >= 2 ? 'skill' : 'normal';
      const type = targetW === 1 ? (i === 0 ? 'add_noc' : i === 1 ? 'sub_nob' : 'sakuranbo') : undefined;
      questions.push(generateQuestion(targetW, mode, type || 'sakuranbo'));
    }
  }

  let idx = 0;
  let input = '';

  const renderStep = (statusMsg = '') => {
    const q = questions[idx];
    const dots = questions.map((_, i) => (i < idx ? '●' : '○')).join('');
    const expr = q.type === 'sakuranbo'
      ? (q.missingPos === 'left' ? `${q.total} は ◯ と ${q.known}` : `${q.total} は ${q.known} と ◯`)
      : `${q.a} ${q.op} ${q.b} = ◯`;

    openModal(
      `<h3 class="modal-title">⚔ ふっかつ とっぱチャレンジ！</h3>
       <p class="modal-text">べつの たんまつの じゅもんです。<br>3もん せいかいで <b>W${targetW} / Lv${restoredData.level}</b> で ふっかつ！<br><b style="color:#ffd942;font-size:1.1rem;">${dots}（${idx + 1}/3 もんめ）</b></p>
       <div class="pw-chal-expr">${expr}</div>
       <div class="pw-chal-ans" id="chal-ans">${input}</div>
       <div class="pw-msg" id="chal-msg">${statusMsg}</div>
       <div class="pw-chal-numpad" id="chal-pad">
         <button class="num-btn" data-cn="7">7</button>
         <button class="num-btn" data-cn="8">8</button>
         <button class="num-btn" data-cn="9">9</button>
         <button class="num-btn" data-cn="4">4</button>
         <button class="num-btn" data-cn="5">5</button>
         <button class="num-btn" data-cn="6">6</button>
         <button class="num-btn" data-cn="1">1</button>
         <button class="num-btn" data-cn="2">2</button>
         <button class="num-btn" data-cn="3">3</button>
         <button class="num-btn num-clear" data-ca="clear">けす</button>
         <button class="num-btn" data-cn="0">0</button>
         <button class="num-btn num-ok" data-ca="ok">こたえる</button>
       </div>`,
      [{ label: 'やめる', className: 'retro-btn btn-gray' }]
    );

    $('chal-pad').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const cn = btn.getAttribute('data-cn');
      const ca = btn.getAttribute('data-ca');
      if (cn !== null) {
        sound.click();
        if (input.length < 3) {
          input += cn;
          $('chal-ans').textContent = input;
        }
      } else if (ca === 'clear') {
        sound.click();
        input = '';
        $('chal-ans').textContent = '';
      } else if (ca === 'ok') {
        if (input === '') {
          sound.bump();
          $('chal-msg').textContent = 'すうじを いれてね！';
          return;
        }
        if (Number(input) === q.answer) {
          sound.correct();
          idx++;
          input = '';
          if (idx >= 3) {
            closeModal();
            applyRestoredPassword(restoredData);
          } else {
            renderStep('せいかい！ つぎの もんだい！');
          }
        } else {
          sound.wrong();
          input = '';
          openModal(
            `<h3 class="modal-title danger">おしい！</h3>
             <p class="modal-text">とっぱチャレンジは 3もん れんぞく せいかいが ひつよう だよ。<br>もういちど れんしゅうして ちょうせんしよう！</p>`,
            [{ label: 'とじる', className: 'retro-btn btn-gray' }]
          );
        }
      }
    });
  };

  renderStep();
}

function applyRestoredPassword(data) {
  sound.sealSuccess();
  save.started = true;
  if (data.isMirror) {
    // ミラー10体をマージ（すでに本編で封印している30体は消さない！）
    const merged = new Set([...save.sealedIds, ...data.sealedIds]);
    save.sealedIds = Array.from(merged).sort((a, b) => a - b);
    save.unlockedWorld = 5;
    save.unlockedMirror = true;
    save.currentWorldId = MIRROR_WORLD_ID;
  } else {
    save.sealedIds = data.sealedIds;
    save.unlockedWorld = data.unlockedWorld;
    if (save.sealedIds.includes(30)) save.unlockedMirror = true;
    save.currentWorldId = data.unlockedWorld;
  }
  save.starterId = data.starterId;
  save.partnerId = data.starterId;
  save.level = data.level || 1;
  save.exp = 0;
  save.partnerHp = getCurrentPartner().maxHp;
  persistSave();
  openModal(
    `<h3 class="modal-title">${data.isMirror ? 'ミラー ふっかつ せいこう！' : 'ふっかつ せいこう！'}</h3>
     <p class="modal-text">ふういん <b>${save.sealedIds.length}たい</b> ／ Lv <b>${save.level}</b> ／ ${data.isMirror ? '<b>ミラーワールド</b> かいほう' : `ワールド<b>${save.unlockedWorld}</b> まで かいほう`} で ふっかつ したよ！</p>`,
    [{ label: 'ぼうけんへ！', className: data.isMirror ? 'retro-btn btn-mirror' : 'retro-btn btn-green', onClick: () => enterWorld(save.currentWorldId) }]
  );
}

// ===== おうちで あそぶ QRコードモーダル =====
function getCleanAppUrl() {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  return url.toString();
}

function openQRModal() {
  const shareUrl = getCleanAppUrl();
  const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) || location.protocol === 'file:';
  const noteHtml = isLocal
    ? `<div class="qr-note">※ いまは テスト用の じゅうしょ（localhost / ファイル）です。公開URLで ひらくと、おうちの スマホからも そのまま アクセスできます。</div>`
    : `<div class="qr-note">つづきから あそぶときは「ふっかつのじゅもん」も つかってね！</div>`;

  openModal(
    `<h3 class="modal-title">📱 おうちでも あそべるよ！</h3>
     <p class="modal-text">スマホや タブレットの カメラで よみこんでね！</p>
     <div class="qr-canvas-box"><canvas id="qr-canvas" width="210" height="210"></canvas></div>
     <div class="qr-url-text" id="qr-url-text">${shareUrl}</div>
     ${noteHtml}`,
    [
      {
        label: 'URLを コピー',
        className: 'retro-btn btn-blue',
        close: false,
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(shareUrl);
            $('qr-url-text').textContent = '✅ コピーしました！ ' + shareUrl;
          } catch (_) {}
        },
      },
      { label: 'とじる', className: 'retro-btn btn-gray' },
    ]
  );

  try {
    drawQRToCanvas($('qr-canvas'), shareUrl, 210);
  } catch (err) {
    $('qr-url-text').textContent = `QRさくせいエラー：${err.message}`;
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
       <button class="retro-btn btn-blue" id="m-qr">📱 おうちで あそぶ（QR）</button>
       <button class="retro-btn btn-gray" id="m-full">⛶ ぜんがめん オン／オフ</button>
       <button class="retro-btn btn-orange" id="m-cache">🔄 さいしんばんに する（キャッシュけし）</button>
     </div>
     <div class="version-tag">ver ${CURRENT_APP_VERSION}</div>`,
    [{ label: 'とじる', className: 'retro-btn btn-gray' }]
  );

  $('m-swap').addEventListener('click', () => { sound.click(); closeModal(); openStarterSwapModal(); });
  $('m-pass').addEventListener('click', () => { sound.click(); closeModal(); openPassword('show'); });
  $('m-worlds').addEventListener('click', () => { sound.click(); closeModal(); renderWorldSelect(); showScreen('screen-world-select'); });
  $('m-qr').addEventListener('click', () => { sound.click(); closeModal(); openQRModal(); });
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
  $('btn-title-mirror').addEventListener('click', () => {
    sound.click();
    enterWorld(MIRROR_WORLD_ID);
  });
  $('btn-pass-open').addEventListener('click', () => { sound.click(); openPassword('input'); });
  $('btn-title-zukan').addEventListener('click', () => { sound.click(); openZukan(); });
  $('btn-title-log').addEventListener('click', () => { sound.click(); openLog(); });
  $('btn-title-qr').addEventListener('click', () => { sound.click(); openQRModal(); });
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
    renderWorldSelect();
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
          if (!battle.usedKeyboard) {
            battle.usedKeyboard = true;
            battle.inputStr = '';
            clearHandwritingPads();
            battle.usedKeyboard = true;
          }
          if (battle.inputStr.length < 3) {
            battle.inputStr += e.key;
            $('quiz-answer-display').textContent = battle.inputStr;
            $('quiz-answer-display').classList.remove('wrong');
            sound.click();
          }
        } else if (e.key === 'Backspace') {
          if (battle.usedKeyboard || save.inputMode === 'numpad') {
            battle.inputStr = battle.inputStr.slice(0, -1);
            $('quiz-answer-display').textContent = battle.inputStr;
            sound.click();
          }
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

  // てがき／ボタン 切替 & 手書きパッド操作
  $('btn-mode-hw').addEventListener('click', () => setInputMode('handwriting'));
  $('btn-mode-num').addEventListener('click', () => setInputMode('numpad'));
  $('btn-hw-clear-tens').addEventListener('click', () => {
    sound.click();
    if (tensPad) tensPad.clear();
  });
  $('btn-hw-clear-ones').addEventListener('click', () => {
    sound.click();
    if (onesPad) onesPad.clear();
  });
  $('btn-hw-clear-all').addEventListener('click', () => {
    sound.click();
    clearHandwritingPads();
  });
  $('btn-hw-submit').addEventListener('click', submitAnswer);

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
    const target = (zukanReturnScreen === 'screen-battle' && battle)
      ? 'screen-battle'
      : (zukanReturnScreen === 'screen-map' && save.started ? 'screen-map' : 'screen-title');
    showScreen(target);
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
    const target = (logReturnScreen === 'screen-battle' && battle)
      ? 'screen-battle'
      : (logReturnScreen === 'screen-map' && save.started ? 'screen-map' : 'screen-title');
    showScreen(target);
  });

  // ふっかつのじゅもん
  $('pw-tab-show').addEventListener('click', () => { sound.click(); setPasswordTab('show'); });
  $('pw-tab-input').addEventListener('click', () => { sound.click(); setPasswordTab('input'); });
  $('pw-kind-main').addEventListener('click', () => { sound.click(); pwShowKind = 'main'; setPasswordTab('show'); });
  $('pw-kind-mirror').addEventListener('click', () => { sound.click(); pwShowKind = 'mirror'; setPasswordTab('show'); });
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
      if (res.otherDevice && res.data) {
        sound.encounter();
        startPasswordChallenge(res.data);
        return;
      }
      sound.wrong();
      $('pw-msg').textContent = res.error;
      return;
    }
    applyRestoredPassword(res.data);
  });
  $('btn-pw-close').addEventListener('click', () => {
    sound.click();
    const target = (pwReturnScreen === 'screen-battle' && battle)
      ? 'screen-battle'
      : (pwReturnScreen === 'screen-map' && save.started ? 'screen-map' : 'screen-title');
    showScreen(target);
  });
}

// ===== 起動 =====
function init() {
  sound.setMuted(save.muted);
  if (!save.inputMode) save.inputMode = 'handwriting';
  $('app-ver-label').textContent = CURRENT_APP_VERSION;
  initHandwritingPads();
  applyInputModeUI();
  setupTouchGuards();
  setupPWAInstall();
  registerPWAAndCacheGuard();
  renderTitleParade();
  bindEvents();
  updateTopbar();
}

init();
