/**
 * お買い物名人 〜レース＆割引道場〜
 * v2026.12.25-03:
 *  - 太く大きなSVG「◯」＋花吹雪
 *  - 接戦ライバルAI（1人が裏でプレイヤーに肉薄！）
 *  - 解答中のライバル予想（🤔→A/B/①②③）→せーので答え合わせ
 *  - ktatsujin MNIST 手書きモード ⇔ 電卓モード切替
 *  - テープ図や数直線で考える（A店/B店対比・穴埋め・ドラッグ・10%表示・割引額トラップ検知）
 *  - ヒントボタン廃止
 */
(function () {
  'use strict';

  const APP_VERSION = '2026.12.28-06';
  const { RACE_EVENTS, DOJO_MODES, INITIAL_BUDGET, buildRaceSet, buildDojoSet, generateRoster, getLine, calcFinalPrice } = window.GameData;
  const Art = window.GameArt;
  const Audio = window.GameAudio;
  const Visuals = window.GameVisuals;
  const Confetti = window.GameConfetti;

  const state = {
    mode: 'race',
    inputMode: 'hand',                  // 'hand'（初期・第一候補） | 'calc'
    roster: [],
    selectedRivalIds: [],
    selectedDojoMode: 'mix',
    eventIndex: 0,
    phase: 'input',                     // 'input' | 'explained'
    // レース用
    raceQuestions: [],
    playerBudget: INITIAL_BUDGET,
    playerBonus: 0,
    rivalStates: [],                    // [{ member, budget, bonus, mood, line, thinkPick, isPacer, pendingDecision }]
    thinkTimers: [],
    selectedChoiceIdx: null,
    receipt: [],
    mistakes: [],
    // 割引道場用
    dojoQuestions: [],
    dojoScore: 0,
    dojoCombo: 0,
    dojoMaxCombo: 0,
    dojoResults: [],
    dojoHadWrong: false,
    // 共通
    inputDigits: '',
    attemptsThisEvent: 0,
    rulerState: null,
    digitPads: [],
    deferredInstallPrompt: null,
    swReg: null
  };

  const $ = (id) => document.getElementById(id);

  function fmtYen(n) {
    return Math.round(n).toLocaleString('ja-JP') + '円';
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  /* --------------------------------------------------
   * キャッシュ厳格無効化 / Service Worker
   * -------------------------------------------------- */
  async function purgeAllCaches() {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if (state.swReg && state.swReg.active) {
        state.swReg.active.postMessage({ type: 'CLEAR_CACHE' });
      }
    } catch (_) {}
  }

  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    purgeAllCaches();
    navigator.serviceWorker.register('./sw.js?v=' + encodeURIComponent(APP_VERSION), { updateViaCache: 'none' })
      .then((reg) => {
        state.swReg = reg;
        reg.update().catch(() => {});
      })
      .catch(() => {});
  }

  /* --------------------------------------------------
   * 誤操作防止（手書きキャンバス・テキスト入力・スライダーは許可）
   * -------------------------------------------------- */
  function installTouchGuards() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    });

    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) { e.preventDefault(); return; }
      const target = e.target;
      if (target.closest('input, canvas, [data-drag-track].is-draggable, .scrollable')) return;
      const activeScreen = document.querySelector('.screen.active');
      if (activeScreen && activeScreen.scrollHeight > activeScreen.clientHeight + 4) return;
      e.preventDefault();
    }, { passive: false });

    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 280 && !e.target.closest('button, input, a, canvas')) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });

    document.addEventListener('dragstart', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => {
      if (!e.target.closest('input')) e.preventDefault();
    });
  }

  function showScreen(id) {
    clearThinkTimers();
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    const el = $(id);
    if (el) { el.classList.add('active'); el.scrollTop = 0; }
  }

  function openModal(id) {
    const el = $(id);
    if (el) el.classList.remove('hidden');
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.add('hidden');
  }

  function clearThinkTimers() {
    state.thinkTimers.forEach((t) => clearTimeout(t));
    state.thinkTimers = [];
  }

  /* --------------------------------------------------
   * 手書き認識パッド（4桁：千・百・十・一）
   * -------------------------------------------------- */
  function initHandwritingPads() {
    if (state.digitPads.length > 0 || !window.DigitPad) return;
    for (let i = 0; i < 4; i++) {
      const canvas = $('hCanvas' + i);
      const bubble = $('hBubble' + i);
      if (!canvas) continue;
      const pad = new window.DigitPad({
        canvas,
        bubbleEl: bubble,
        placeholderText: i === 0 ? '空OK' : 'かく',
        disallowZero: false,
        onUpdate: updateHandPreview
      });
      state.digitPads.push(pad);
    }
  }

  function readHandState() {
    if (state.digitPads.length === 0) return { val: '', incomplete: false, display: '0', missingLabels: [] };
    const labels = ['千の位', '百の位', '十の位', '一の位'];
    let firstFilled = -1;
    for (let i = 0; i < state.digitPads.length; i++) {
      if (state.digitPads[i].hasStrokes) { firstFilled = i; break; }
    }
    if (firstFilled < 0) return { val: '', incomplete: false, display: '0', missingLabels: [] };

    let str = '';
    const disp = [];
    const missingLabels = [];
    for (let i = firstFilled; i < state.digitPads.length; i++) {
      const p = state.digitPads[i];
      if (!p.hasStrokes) {
        disp.push('_');
        missingLabels.push(labels[i]);
      } else {
        if (!p.prediction) p.recognizeNow();
        if (p.prediction) {
          const d = String(p.prediction.digit);
          str += d;
          disp.push(d);
        } else {
          disp.push('_');
          missingLabels.push(labels[i]);
        }
      }
    }
    if (missingLabels.length > 0) {
      return { val: '', incomplete: true, display: disp.join(' '), missingLabels };
    }
    const n = parseInt(str, 10);
    return { val: String(n), incomplete: false, display: n.toLocaleString('ja-JP'), missingLabels: [] };
  }

  function updateHandPreview() {
    const res = readHandState();
    $('handPreviewVal').textContent = res.display;
  }

  function clearAllHandPads() {
    state.digitPads.forEach((p) => p.clear());
    $('handPreviewVal').textContent = '0';
  }

  function setInputMode(mode) {
    state.inputMode = mode;
    document.querySelectorAll('[data-im]').forEach((b) => b.classList.toggle('active', b.dataset.im === mode));
    if (state.phase === 'explained') return;
    $('registerInputView').classList.toggle('hidden', mode !== 'calc');
    $('registerHandView').classList.toggle('hidden', mode !== 'hand');
    if (mode === 'hand') {
      initHandwritingPads();
      updateHandPreview();
    }
  }

  /* --------------------------------------------------
   * タイトル画面
   * -------------------------------------------------- */
  function setTitleMode(mode) {
    state.mode = mode;
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    $('panelRaceSetup').classList.toggle('hidden', mode !== 'race');
    $('panelDojoSetup').classList.toggle('hidden', mode !== 'dojo');
  }

  function shuffleRoster(keepOne) {
    state.roster = generateRoster();
    if (keepOne) {
      const pick = state.roster[Math.floor(Math.random() * state.roster.length)];
      state.selectedRivalIds = [pick.id];
    } else {
      state.selectedRivalIds = state.roster.map((m) => m.id);
    }
    renderRivalSelector();
  }

  function syncPresetButtons() {
    const sel = state.selectedRivalIds;
    $('btnPresetAll').classList.toggle('active', sel.length === state.roster.length);
    $('btnPresetOne').classList.toggle('active', sel.length === 1);
  }

  function renderRivalSelector() {
    const box = $('rivalSelector');
    box.innerHTML = state.roster.map((m) => {
      const on = state.selectedRivalIds.includes(m.id);
      return `
        <button type="button" class="rival-pick ${on ? 'selected' : ''}" data-rival="${m.id}" style="--rc:${m.color};">
          <div class="rp-check">${on ? '✓' : ''}</div>
          <div class="rp-avatar">${Art.getRivalAvatar(m.avatarId, on ? 'happy' : 'normal')}</div>
          <div class="rp-info">
            <div class="rp-kana">${m.kana}</div>
            <div class="rp-name">${m.shortName}</div>
            <div class="rp-badge">${m.badge}</div>
          </div>
        </button>`;
    }).join('');

    box.querySelectorAll('[data-rival]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.unlock(); Audio.select();
        const id = btn.dataset.rival;
        const idx = state.selectedRivalIds.indexOf(id);
        if (idx >= 0) {
          if (state.selectedRivalIds.length <= 1) return;
          state.selectedRivalIds.splice(idx, 1);
        } else {
          state.selectedRivalIds.push(id);
        }
        renderRivalSelector();
        syncPresetButtons();
      });
    });
    syncPresetButtons();
  }

  function renderDojoSelector() {
    const box = $('dojoModeSelector');
    box.innerHTML = DOJO_MODES.map((m) => `
      <button type="button" class="dojo-card ${m.id === state.selectedDojoMode ? 'selected' : ''}" data-dojo="${m.id}" style="--accent:${m.accent};">
        <div class="dojo-card-name">${m.name}</div>
        <div class="dojo-card-desc">${m.desc}</div>
      </button>`).join('');
    box.querySelectorAll('[data-dojo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.unlock(); Audio.select();
        state.selectedDojoMode = btn.dataset.dojo;
        renderDojoSelector();
      });
    });
  }

  /* --------------------------------------------------
   * レース開始 / 道場開始
   * -------------------------------------------------- */
  function startRace() {
    Audio.unlock(); Audio.select();
    state.mode = 'race';
    state.eventIndex = 0;
    state.phase = 'input';
    state.raceQuestions = buildRaceSet();
    state.playerBudget = INITIAL_BUDGET;
    state.playerBonus = 0;
    state.receipt = [];
    state.mistakes = [];

    const members = state.selectedRivalIds
      .map((id) => state.roster.find((m) => m.id === id))
      .filter(Boolean);

    // 1人はプレイヤーに肉薄する接戦ライバル（裏設定・表示はしない）
    let pacerIdx = members.findIndex((m) => m.personalityId === 'master');
    if (pacerIdx < 0 && members.length > 0) {
      pacerIdx = Math.floor(Math.random() * members.length);
    }

    state.rivalStates = members.map((member, idx) => ({
      member,
      budget: INITIAL_BUDGET,
      bonus: 0,
      mood: 'normal',
      line: getLine(member.avatarId, member.personalityId, 'start'),
      thinkStatus: 'thinking', // 'thinking' | 'picked' | 'done'
      thinkLabel: '…',
      isPacer: idx === pacerIdx,
      pendingChoice: null
    }));

    showScreen('screenGame');
    renderCurrentEvent();
  }

  function startDojo() {
    Audio.unlock(); Audio.select();
    state.mode = 'dojo';
    state.eventIndex = 0;
    state.phase = 'input';
    state.dojoQuestions = buildDojoSet(state.selectedDojoMode);
    state.dojoScore = 0;
    state.dojoCombo = 0;
    state.dojoMaxCombo = 0;
    state.dojoResults = [];
    state.mistakes = [];
    showScreen('screenGame');
    renderCurrentEvent();
  }

  /* --------------------------------------------------
   * 解いている最中のライバル事前予想（バラバラ＆時間差）
   * -------------------------------------------------- */
  const THINK_LINES = {
    sticker: ['特売!?', '迷う〜', 'おおっ!', 'シール?'],
    steady:  ['計算中…', 'うーん…', '検算中!', 'なるほど'],
    brand:   ['いい品♪', '迷うわ', '高級感!', 'ステキ'],
    impulse: ['ピーン!', 'えいっ!', '直感で!', 'これだ!'],
    master:  ['ふむふむ', 'うーん…', '見えた!', 'よしっ!']
  };

  function scheduleRivalThinking(ev) {
    clearThinkTimers();
    state.rivalStates.forEach((rs) => {
      rs.mood = 'normal';
      rs.thinkStatus = 'thinking';
      rs.thinkLabel = '🤔';
      rs.pendingChoice = null;

      // 事前に選択を決定（接戦ライバルはあとでプレイヤー確定時に最終調整も可）
      if (ev.type === 'race') {
        rs.pendingChoice = decideRivalRaceStore(rs, ev);
      } else {
        rs.pendingChoice = decideRivalKantei(rs, ev);
      }

      // 解答中はお店（A店/B店/①②③）を出さず、性格に合った短い独り言だけ表示！
      const lines = THINK_LINES[rs.member.personalityId] || THINK_LINES.steady;
      const pickedLine = lines[Math.floor(Math.random() * lines.length)];
      const delay = 850 + Math.random() * 2400;
      const t = setTimeout(() => {
        if (state.phase !== 'input') return;
        rs.thinkStatus = 'picked';
        rs.thinkLabel = pickedLine;
        rs.mood = 'happy';
        renderHud();
      }, delay);
      state.thinkTimers.push(t);
    });
  }

  function decideRivalRaceStore(rState, ev) {
    const m = rState.member;
    const isTie = ev.minPrice === ev.maxPrice;
    if (isTie) return { store: ev.stores[0], isWin: true };

    const cheapest = ev.stores.find((s) => s.finalPrice === ev.minPrice);
    const priciest = ev.stores.find((s) => s.finalPrice === ev.maxPrice);

    // 接戦ライバル：プレイヤーに肉薄するようにリードしすぎず・離されすぎず
    if (rState.isPacer) {
      const gap = rState.budget - state.playerBudget; // 正ならライバルがリード
      if (gap > 80) {
        return { store: priciest, isWin: false }; // 少し譲って接戦に！
      }
      return { store: cheapest, isWin: true };
    }

    if (m.strategy === 'prefer_high_base') {
      const highBaseStores = ev.stores.filter((s) => s.basePrice === ev.maxBasePrice);
      if (highBaseStores.length === 1 && Math.random() < 0.72) {
        const picked = highBaseStores[0];
        return { store: picked, isWin: picked.finalPrice === ev.minPrice };
      }
    }

    let chance = m.mistakeChance;
    if (m.strategy === 'impulse' && ev.category === 'double_discount') chance = 0.88;
    const makesMistake = Math.random() < chance;
    return { store: makesMistake ? priciest : cheapest, isWin: !makesMistake };
  }

  function decideRivalKantei(rState, ev) {
    const m = rState.member;
    const bestOpt = ev.options.find((o) => o.finalPrice === ev.minPrice);
    const others = ev.options.filter((o) => o.finalPrice !== ev.minPrice);
    const wrongOpt = others[Math.floor(Math.random() * others.length)] || bestOpt;

    if (rState.isPacer) {
      const gap = rState.budget - state.playerBudget;
      const win = gap <= 120;
      return { option: win ? bestOpt : wrongOpt, isWin: win };
    }

    const win = Math.random() >= m.mistakeChance;
    return { option: win ? bestOpt : wrongOpt, isWin: win };
  }

  /* --------------------------------------------------
   * HUD描画
   * -------------------------------------------------- */
  function renderHud() {
    const strip = $('gameHudStrip');
    if (state.mode === 'dojo') {
      const total = state.dojoQuestions.length;
      const modeObj = DOJO_MODES.find((m) => m.id === state.selectedDojoMode) || DOJO_MODES[0];
      strip.className = 'game-hud-strip dojo-hud';
      strip.innerHTML = `
        <div class="hud-chip player"><span class="hc-label">🥋 ${modeObj.name}道場</span><strong class="hc-val">${state.eventIndex + 1} / ${total} 題</strong></div>
        <div class="hud-chip score"><span class="hc-label">せいかい</span><strong class="hc-val">${state.dojoScore}問</strong></div>
        <div class="hud-chip combo"><span class="hc-label">れんぞく</span><strong class="hc-val">${state.dojoCombo}🔥</strong></div>`;
      return;
    }

    const list = state.raceQuestions.length ? state.raceQuestions : RACE_EVENTS;
    const total = list.length;
    const count = state.rivalStates.length;
    strip.className = `game-hud-strip race-hud rivals-${count}`;
    const rivalChips = state.rivalStates.map((rs) => {
      const m = rs.member;
      const bubble = state.phase === 'input'
        ? `<span class="think-badge ${rs.thinkStatus}">${rs.thinkLabel}</span>`
        : '';
      return `
        <div class="hud-rchip" style="--rc:${m.color};">
          <div class="hrc-av">${Art.getRivalAvatar(m.avatarId, rs.mood)}${bubble}</div>
          <div class="hrc-txt">
            <span class="hrc-name">${m.shortName}</span>
            <strong class="hrc-money">${fmtYen(rs.budget)}</strong>
          </div>
        </div>`;
    }).join('');

    strip.innerHTML = `
      <div class="hud-player-compact">
        <span class="hpc-prog">${state.eventIndex + 1}/${total}</span>
        <span class="hpc-lbl">あなた</span>
        <strong class="hpc-money">${fmtYen(state.playerBudget)}</strong>
      </div>
      <div class="hud-rivals-wrap">${rivalChips}</div>`;
  }

  /* --------------------------------------------------
   * 電卓 ⇔ 手書き ⇔ 解説パネル 切替
   * -------------------------------------------------- */
  function setRegisterMode(mode) {
    state.phase = mode;
    $('inputModeTabs').classList.toggle('hidden', mode === 'explained');
    $('registerExplainView').classList.toggle('hidden', mode !== 'explained');
    if (mode === 'explained') {
      $('registerInputView').classList.add('hidden');
      $('registerHandView').classList.add('hidden');
    } else {
      $('registerInputView').classList.toggle('hidden', state.inputMode !== 'calc');
      $('registerHandView').classList.toggle('hidden', state.inputMode !== 'hand');
      if (state.inputMode === 'hand') initHandwritingPads();
    }
  }

  function updateRegisterDisplay() {
    const val = state.inputDigits === '' ? '0' : Number(state.inputDigits).toLocaleString('ja-JP');
    $('registerDisplay').textContent = val;
  }

  function showFeedback(text, kind) {
    ['registerFeedback', 'handFeedback'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.textContent = text;
      el.className = 'register-feedback ' + (kind || '');
    });
  }

  function hideFeedback() {
    ['registerFeedback', 'handFeedback'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.textContent = '';
      el.className = 'register-feedback hidden';
    });
  }

  function showAraraOnCard(choiceIdx) {
    const area = $('cardsArea');
    area.querySelectorAll('.stamp-overlay').forEach((s) => s.remove());
    const target = state.mode === 'dojo'
      ? area.querySelector('.dojo-question-card')
      : area.querySelector(`[data-choice="${choiceIdx}"]`);
    if (!target) return;
    const stamp = document.createElement('div');
    stamp.className = 'stamp-overlay stamp-arara';
    stamp.textContent = 'あらら💦';
    target.appendChild(stamp);
    target.classList.remove('shake');
    void target.offsetWidth;
    target.classList.add('shake');
    setTimeout(() => { if (stamp.parentNode) stamp.remove(); }, 1600);
  }

  function showCalcOkBadgeOnCard(choiceIdx, subLabel) {
    const area = $('cardsArea');
    area.querySelectorAll('.stamp-overlay').forEach((s) => s.remove());
    const target = state.mode === 'dojo'
      ? area.querySelector('.dojo-question-card')
      : area.querySelector(`[data-choice="${choiceIdx}"]`);
    if (!target) return;
    const stamp = document.createElement('div');
    stamp.className = 'stamp-overlay stamp-calc-ok';
    stamp.innerHTML = `<span class="sco-main">計算OK</span>${subLabel ? `<span class="sco-sub">${subLabel}</span>` : ''}`;
    target.appendChild(stamp);
  }

  // 線4倍＆1.7倍大の太いSVG「◯」＋花吹雪！
  function showBigCircleOnCard(choiceIdx, subLabel) {
    const area = $('cardsArea');
    area.querySelectorAll('.stamp-overlay').forEach((s) => s.remove());
    const target = state.mode === 'dojo'
      ? area.querySelector('.dojo-question-card')
      : area.querySelector(`[data-choice="${choiceIdx}"]`);
    if (!target) return;
    const stamp = document.createElement('div');
    stamp.className = 'stamp-overlay stamp-circle';
    stamp.innerHTML = `
      <svg viewBox="0 0 120 120" class="big-o-svg" aria-hidden="true">
        <circle cx="60" cy="60" r="44" fill="none" stroke="rgba(255,255,255,0.85)" stroke-width="22"/>
        <circle cx="60" cy="60" r="44" fill="none" stroke="#e63946" stroke-width="15" stroke-linecap="round"/>
      </svg>
      ${subLabel ? `<span class="sc-sub">${subLabel}</span>` : ''}`;
    target.appendChild(stamp);
    if (Confetti) Confetti.burst(80);
  }

  /* --------------------------------------------------
   * 現在イベント描画
   * -------------------------------------------------- */
  function renderCurrentEvent() {
    clearThinkTimers();
    state.inputDigits = '';
    state.attemptsThisEvent = 0;
    state.dojoHadWrong = false;
    clearAllHandPads();
    setRegisterMode('input');
    updateRegisterDisplay();
    hideFeedback();
    $('rivalReactions').classList.add('hidden');
    $('rivalReactions').innerHTML = '';

    if (state.mode === 'dojo') {
      const q = state.dojoQuestions[state.eventIndex];
      if (!q) { showDojoResult(); return; }
      renderHud();
      $('screenGame').classList.remove('is-kantei');
      $('itemArt').innerHTML = Art.getItemSvg(q.itemIcon);
      $('itemBadge').textContent = `🥋 割引道場 ${state.eventIndex + 1}/${state.dojoQuestions.length}`;
      $('itemName').textContent = `定価 ${fmtYen(q.basePrice)} の ${q.displayTag}`;
      $('itemStory').textContent = 'いくらになるか計算して「ピッ！」を押そう。';
      $('registerPrompt').textContent = '割引後の金額を入力しよう';
      $('displayPrefix').textContent = 'こたえ';

      const area = $('cardsArea');
      area.className = 'cards-area one-col';
      area.innerHTML = `
        <div class="dojo-question-card">
          <div class="dq-art">${Art.getItemSvg(q.itemIcon)}</div>
          <div class="dq-base">定価 <strong>${fmtYen(q.basePrice)}</strong> から</div>
          <div class="dq-tag">${q.displayTag}</div>
        </div>`;

      initRulerForCurrentEvent();
      return;
    }

    const raceList = state.raceQuestions.length ? state.raceQuestions : RACE_EVENTS;
    const ev = raceList[state.eventIndex];
    if (!ev) { showRaceResult(); return; }

    state.selectedChoiceIdx = null;
    scheduleRivalThinking(ev);
    renderHud();
    $('screenGame').classList.toggle('is-kantei', ev.type === 'kantei');

    $('itemArt').innerHTML = ev.type === 'kantei' ? Art.getJudgeAvatar() : Art.getItemSvg(ev.itemIcon);
    $('itemBadge').textContent = ev.type === 'kantei'
      ? `✨ ${ev.title}（ボーナス +${ev.bonus}円）`
      : `🛒 お買い物レース ${state.eventIndex + 1}/${raceList.length}`;
    $('itemName').textContent = ev.itemName;
    $('itemStory').textContent = ev.story;

    const area = $('cardsArea');
    if (ev.type === 'race') {
      $('registerPrompt').textContent = '① お店をえらび ② 割引後の金額を入力';
      $('displayPrefix').textContent = 'お支払い';
      area.className = 'cards-area two-col';
      area.innerHTML = ev.stores.map((st, idx) => `
        <button type="button" class="price-card store-${st.id.toLowerCase()}" data-choice="${idx}">
          <div class="store-chip">${st.name}</div>
          <div class="price-sub">${st.displaySub}</div>
          <div class="price-tag">${st.displayTag}</div>
          <div class="select-mark">タップしてえらぶ</div>
          <div class="card-price-reveal hidden" data-reveal="${idx}"></div>
        </button>`).join('');
    } else {
      Audio.kanteiIntro();
      $('registerPrompt').textContent = '① 一番安いのをえらび ② 金額を入力';
      $('displayPrefix').textContent = 'いちばん安い額';
      area.className = 'cards-area three-col';
      area.innerHTML = ev.options.map((opt, idx) => `
        <button type="button" class="price-card kantei-card" data-choice="${idx}">
          <div class="store-chip">${opt.label}</div>
          <div class="price-sub">${opt.displaySub}</div>
          <div class="price-tag">${opt.displayTag}</div>
          <div class="select-mark">これを鑑定！</div>
          <div class="card-price-reveal hidden" data-reveal="${idx}"></div>
        </button>`).join('');
    }

    area.querySelectorAll('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.phase === 'explained') return;
        Audio.unlock(); Audio.select();
        const idx = parseInt(btn.dataset.choice, 10);
        state.selectedChoiceIdx = idx;
        area.querySelectorAll('[data-choice]').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        hideFeedback();
        const lbl = ev.type === 'race' ? ev.stores[idx].id + '店' : ev.options[idx].label;
        $('registerPrompt').textContent = `「${lbl}」のねだんを入力して「ピッ！」`;
      });
    });

    initRulerForCurrentEvent();
  }

  /* --------------------------------------------------
   * テープ図や数直線で考える（モーダル）
   * -------------------------------------------------- */
  function initRulerForCurrentEvent() {
    let items = [];
    let titleText = '';
    if (state.mode === 'dojo') {
      const q = state.dojoQuestions[state.eventIndex];
      if (!q) return;
      titleText = `定価 ${q.basePrice.toLocaleString('ja-JP')}円 ${q.displayTag}`;
      items = [{ label: '問題', pitch: `定価 ${q.basePrice.toLocaleString('ja-JP')}円から ${q.displayTag}`, basePrice: q.basePrice, steps: q.steps }];
    } else {
      const raceList = state.raceQuestions.length ? state.raceQuestions : RACE_EVENTS;
    const ev = raceList[state.eventIndex];
      if (!ev) return;
      titleText = ev.itemName;
      if (ev.type === 'race') {
        items = ev.stores.map((s) => ({
          label: s.name,
          pitch: `${s.displaySub} ${s.displayTag}`,
          basePrice: s.basePrice,
          steps: s.steps
        }));
      } else {
        items = ev.options.map((o) => ({
          label: o.label,
          pitch: `${o.displaySub} ${o.displayTag}`,
          basePrice: o.basePrice,
          steps: o.steps
        }));
      }
    }
    state.rulerState = Visuals.createRulerState(items, titleText);
  }

  function openRuler() {
    Audio.unlock(); Audio.rulerOpen();
    if (!state.rulerState) initRulerForCurrentEvent();
    if (state.selectedChoiceIdx !== null && state.selectedChoiceIdx < state.rulerState.panels.length) {
      state.rulerState.mobileIdx = state.selectedChoiceIdx;
    }
    clearThinkTimers();
    renderRuler();
    showScreen('screenRuler');
  }

  function renderRuler() {
    Visuals.renderRulerBody(
      $('rulerPageRoot'),
      state.rulerState,
      (pIdx, val) => {
        Audio.select();
        if (state.mode === 'race') {
          state.selectedChoiceIdx = pIdx;
          const area = $('cardsArea');
          area.querySelectorAll('[data-choice]').forEach((b) => b.classList.remove('selected'));
          const btn = area.querySelector(`[data-choice="${pIdx}"]`);
          if (btn) btn.classList.add('selected');
        }
        setInputMode('calc');
        state.inputDigits = String(val);
        updateRegisterDisplay();
        hideFeedback();
        showScreen('screenGame');
      },
      () => {
        Audio.click();
        // 「← もどる」で画面を離れたら手書きメモをリセット＆ツールOFF
        if (state.rulerState) {
          state.rulerState.memoTool = 'none';
          state.rulerState.confirmClearMemo = false;
          state.rulerState.focusPanelIdx = null;
          state.rulerState.activeSlot = null;
          state.rulerState.memoCanvases = { tape: null, numberline: null };
        }
        showScreen('screenGame');
      }
    );
  }

  function renderRivalReactions(reactions) {
    const box = $('rivalReactions');
    box.innerHTML = reactions.map((rc) => {
      const m = rc.member;
      return `
        <div class="react-pill ${rc.mood}">
          <div class="react-av">${Art.getRivalAvatar(m.avatarId, rc.mood)}</div>
          <div class="react-txt">
            <strong>${m.shortName}<span class="react-tag" style="background:${m.color}">${m.badge}</span></strong>
            <span>${rc.line}</span>
          </div>
        </div>`;
    }).join('');
    box.classList.remove('hidden');
  }

  /* --------------------------------------------------
   * 入力＆判定（電卓・手書き共通）
   * -------------------------------------------------- */
  function handleKey(key) {
    if (state.phase === 'explained') {
      if (key === 'enter') goNextEvent();
      return;
    }
    Audio.unlock();
    if (key === 'clear') { Audio.key(); state.inputDigits = ''; updateRegisterDisplay(); return; }
    if (key === 'back') { Audio.key(); state.inputDigits = state.inputDigits.slice(0, -1); updateRegisterDisplay(); return; }
    if (key === 'enter') { submitPrice(); return; }
    Audio.key();
    if (state.inputDigits.length >= 5) return;
    if (state.inputDigits === '' && (key === '0' || key === '00')) state.inputDigits = '0';
    else state.inputDigits = (state.inputDigits === '0' ? '' : state.inputDigits) + key;
    if (state.inputDigits.length > 5) state.inputDigits = state.inputDigits.slice(0, 5);
    updateRegisterDisplay();
  }

  function checkDiscountAmountTrap(basePrice, steps, inputVal) {
    if (!steps || steps.length !== 1) return null;
    const finalPrice = calcFinalPrice(basePrice, steps);
    const offAmt = basePrice - finalPrice;
    if (offAmt > 0 && inputVal === offAmt) {
      return `おっ！${fmtYen(inputVal)} は「${steps[0].label}（ひく分）」だよ！求めたいのは「のこりの金額」だよ。`;
    }
    return null;
  }

  function submitPrice() {
    let rawStr = state.inputDigits;
    if (state.inputMode === 'hand') {
      const hs = readHandState();
      if (hs.incomplete) {
        Audio.wrong();
        showFeedback(`あらら💦 ${hs.missingLabels.join('・')} もかいてね！（0の位も自分でかこう！）`, 'error');
        return;
      }
      rawStr = hs.val;
    }
    if (rawStr === '') {
      Audio.wrong();
      showFeedback(state.inputMode === 'hand' ? '数字をかいて「ピッ！」を押してね！' : 'テンキーで金額を入れて「ピッ！」を押してね！', 'error');
      return;
    }
    const inputVal = parseInt(rawStr, 10);
    state.attemptsThisEvent++;

    // 割引道場
    if (state.mode === 'dojo') {
      const q = state.dojoQuestions[state.eventIndex];
      if (inputVal !== q.finalPrice) {
        Audio.wrong();
        state.dojoHadWrong = true;
        state.dojoCombo = 0;
        showAraraOnCard(null);
        const trap = checkDiscountAmountTrap(q.basePrice, q.steps, inputVal);
        showFeedback(trap ? `あらら💦 ${trap}` : `あらら💦 ${fmtYen(inputVal)} じゃないみたい。テープ図や数直線で考えてみよう！`, 'error');
        renderHud();
        return;
      }

      Audio.registerBeep();
      setTimeout(() => Audio.correct(), 110);
      showBigCircleOnCard(null, fmtYen(q.finalPrice));
      if (!state.dojoHadWrong) {
        state.dojoScore++;
        state.dojoCombo++;
        state.dojoMaxCombo = Math.max(state.dojoMaxCombo, state.dojoCombo);
      }
      state.dojoResults.push({ basePrice: q.basePrice, tag: q.displayTag, answer: q.finalPrice, tip: q.tip, clean: !state.dojoHadWrong });
      renderHud();

      $('explainBadge').className = 'explain-badge good';
      $('explainBadge').textContent = state.dojoHadWrong ? `◯ せいかい！ ${fmtYen(q.finalPrice)}` : `◯ 一発せいかい！ ${fmtYen(q.finalPrice)}`;
      $('explainSummary').innerHTML = `定価 ${fmtYen(q.basePrice)} の ${q.displayTag} ＝ <strong>${fmtYen(q.finalPrice)}</strong>`;
      $('explainTip').textContent = q.tip;
      $('btnNextEvent').textContent = state.eventIndex >= state.dojoQuestions.length - 1 ? '🥋 結果を見る →' : 'つぎの問題へ →';
      setRegisterMode('explained');
      return;
    }

    // お買い物レース / 鑑定団
    const raceList = state.raceQuestions.length ? state.raceQuestions : RACE_EVENTS;
    const ev = raceList[state.eventIndex];
    if (state.selectedChoiceIdx === null) {
      Audio.wrong();
      showFeedback('まずお店（商品）をタップしてえらんでね！', 'error');
      return;
    }

    if (ev.type === 'race') {
      const chosen = ev.stores[state.selectedChoiceIdx];
      if (inputVal !== chosen.finalPrice) {
        Audio.wrong();
        showAraraOnCard(state.selectedChoiceIdx);
        const trap = checkDiscountAmountTrap(chosen.basePrice, chosen.steps, inputVal);
        showFeedback(trap ? `あらら💦 ${trap}` : `あらら💦 ${fmtYen(inputVal)} じゃないみたい。テープ図や数直線で考えてみよう！`, 'error');
        recordMistake(ev.itemName, '割引の計算', ev.tip);
        return;
      }

      clearThinkTimers();
      Audio.registerBeep();
      setTimeout(() => Audio.correct(), 110);

      const diff = chosen.finalPrice - ev.minPrice;
      const isTie = ev.minPrice === ev.maxPrice;
      state.playerBudget -= chosen.finalPrice;

      ev.stores.forEach((st, idx) => {
        const rev = $('cardsArea').querySelector(`[data-reveal="${idx}"]`);
        if (rev) {
          rev.textContent = fmtYen(st.finalPrice) + (st.finalPrice === ev.minPrice && !isTie ? ' ★安い!' : '');
          rev.className = 'card-price-reveal ' + (st.finalPrice === ev.minPrice ? 'best' : 'high');
        }
      });

      if (isTie || diff === 0) {
        showBigCircleOnCard(state.selectedChoiceIdx, isTie ? 'おなじ値段!' : '最安ゲット!');
      } else {
        showCalcOkBadgeOnCard(state.selectedChoiceIdx, `でも＋${diff}円`);
      }
      if (diff > 0) recordMistake(ev.itemName, 'お店えらび', ev.tip);

      // せーので答え合わせ！
      const reactions = state.rivalStates.map((rs) => {
        const m = rs.member;
        const decision = rs.pendingChoice || decideRivalRaceStore(rs, ev);
        rs.budget -= decision.store.finalPrice;
        rs.mood = decision.isWin ? 'happy' : 'shock';
        rs.thinkStatus = 'done';
        rs.line = getLine(m.avatarId, m.personalityId, decision.isWin ? 'winRound' : 'loseRound');
        return { member: m, mood: rs.mood, line: `${decision.store.id}店(${fmtYen(decision.store.finalPrice)})「${rs.line}」` };
      });

      state.receipt.push({ type: 'race', item: ev.itemName, shop: chosen.id + '店', tag: chosen.displayTag, paid: chosen.finalPrice, saved: chosen.basePrice - chosen.finalPrice, missed: diff });

      setRegisterMode('explained');
      renderHud();
      renderRivalReactions(reactions);

      const other = ev.stores.find((s) => s.id !== chosen.id);
      $('explainBadge').className = 'explain-badge ' + (diff === 0 ? 'good' : 'warn');
      $('explainBadge').textContent = isTie
        ? `◯ せいかい！どちらも ${fmtYen(chosen.finalPrice)}`
        : diff === 0 ? '◯ 大せいかい！最安ゲット！' : `計算OK！（${other.id}店が${diff}円安かったよ）`;
      $('explainSummary').innerHTML = `${chosen.id}店: <strong>${fmtYen(chosen.finalPrice)}</strong> ／ ${other.id}店: <strong>${fmtYen(other.finalPrice)}</strong>`;
      $('explainTip').textContent = ev.tip;
      $('btnNextEvent').textContent = state.eventIndex >= raceList.length - 1 ? '🏆 結果・ランキングを見る →' : 'つぎの買い物へ →';
      return;
    }

    // お買い物鑑定団
    const chosen = ev.options[state.selectedChoiceIdx];
    if (inputVal !== chosen.finalPrice) {
      Audio.wrong();
      showAraraOnCard(state.selectedChoiceIdx);
      const trap = checkDiscountAmountTrap(chosen.basePrice, chosen.steps, inputVal);
      showFeedback(trap ? `あらら💦 ${trap}` : `あらら💦 ${chosen.label} は ${fmtYen(inputVal)} じゃないみたい。`, 'error');
      recordMistake(ev.itemName, '鑑定団の計算', ev.tip);
      return;
    }
    if (chosen.finalPrice !== ev.minPrice) {
      Audio.wrong();
      showAraraOnCard(state.selectedChoiceIdx);
      showFeedback(`あらら💦 計算はバッチリ ${fmtYen(chosen.finalPrice)}！でも、もっと安い商品があるよ！`, 'hint');
      recordMistake(ev.itemName, '基準の違い（鑑定団）', ev.tip);
      return;
    }

    clearThinkTimers();
    Audio.registerBeep();
    setTimeout(() => Audio.coin(), 110);
    const bonus = ev.bonus;
    state.playerBudget += bonus;
    state.playerBonus += bonus;

    ev.options.forEach((opt, idx) => {
      const rev = $('cardsArea').querySelector(`[data-reveal="${idx}"]`);
      if (rev) {
        rev.textContent = fmtYen(opt.finalPrice) + (opt.finalPrice === ev.minPrice ? ' ★最安' : '');
        rev.className = 'card-price-reveal ' + (opt.finalPrice === ev.minPrice ? 'best' : 'high');
      }
    });
    showBigCircleOnCard(state.selectedChoiceIdx, `+${bonus}円!`);

    const reactions = state.rivalStates.map((rs) => {
      const m = rs.member;
      const decision = rs.pendingChoice || decideRivalKantei(rs, ev);
      const optIdx = ev.options.indexOf(decision.option);
      const optMark = ['①', '②', '③'][optIdx] || '';
      rs.thinkStatus = 'done';
      if (decision.isWin) {
        rs.budget += bonus; rs.bonus += bonus; rs.mood = 'happy';
        rs.line = getLine(m.avatarId, m.personalityId, 'kanteiWin');
      } else {
        rs.mood = 'shock';
        rs.line = getLine(m.avatarId, m.personalityId, 'kanteiLose');
      }
      return { member: m, mood: rs.mood, line: `${optMark}${decision.isWin ? `+${bonus}円` : '+0円'}「${rs.line}」` };
    });

    state.receipt.push({ type: 'kantei', item: ev.itemName, shop: chosen.label, paid: 0, bonus, saved: 0, note: `最安 ${fmtYen(chosen.finalPrice)}！` });

    setRegisterMode('explained');
    renderHud();
    renderRivalReactions(reactions);

    $('explainBadge').className = 'explain-badge good';
    $('explainBadge').textContent = `◯ 鑑定大成功！+${fmtYen(bonus)}`;
    $('explainSummary').innerHTML = ev.options.map((o) => `${o.label}: <strong>${fmtYen(o.finalPrice)}</strong>`).join(' ／ ');
    $('explainTip').textContent = ev.tip;
    $('btnNextEvent').textContent = 'つぎの買い物へ →';
  }

  function recordMistake(itemName, categoryLabel, tip) {
    if (state.mistakes.some((m) => m.itemName === itemName && m.categoryLabel === categoryLabel)) return;
    state.mistakes.push({ itemName, categoryLabel, tip });
  }

  function goNextEvent() {
    Audio.click();
    state.eventIndex++;
    if (state.mode === 'dojo') {
      if (state.eventIndex >= state.dojoQuestions.length) showDojoResult();
      else renderCurrentEvent();
      return;
    }
    const raceTotal = state.raceQuestions.length || RACE_EVENTS.length;
    if (state.eventIndex >= raceTotal) showRaceResult();
    else renderCurrentEvent();
  }

  /* --------------------------------------------------
   * リザルト画面
   * -------------------------------------------------- */
  function showRaceResult() {
    showScreen('screenResult');
    const ranking = [{ name: 'あなた', budget: state.playerBudget, bonus: state.playerBonus, isPlayer: true }]
      .concat(state.rivalStates.map((rs) => ({ member: rs.member, name: rs.member.shortName, budget: rs.budget, bonus: rs.bonus, isPlayer: false })));
    ranking.sort((a, b) => b.budget - a.budget);

    const playerRank = ranking.findIndex((x) => x.isPlayer) + 1;
    const isTop = playerRank === 1;
    if (isTop) { Audio.win(); if (Confetti) Confetti.burst(110); } else Audio.lose();

    const rankRows = ranking.map((p, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}位`;
      const av = p.isPlayer ? '<div class="rk-player-av">😊</div>' : `<div class="rk-av">${Art.getRivalAvatar(p.member.avatarId, i === 0 ? 'happy' : 'normal')}</div>`;
      const badge = p.isPlayer ? '' : `<span class="rk-badge" style="background:${p.member.color}">${p.member.badge}</span>`;
      return `<div class="rank-row ${p.isPlayer ? 'is-me' : ''}"><span class="rk-medal">${medal}</span>${av}<span class="rk-name">${p.name} ${badge}</span><strong class="rk-money">${fmtYen(p.budget)}</strong></div>`;
    }).join('');

    const topRival = ranking.find((x) => !x.isPlayer);
    const rivalComment = topRival ? `${topRival.member.shortName}「${getLine(topRival.member.avatarId, topRival.member.personalityId, isTop ? 'resultLose' : 'resultWin')}」` : '';

    const totalPaid = state.receipt.reduce((a, r) => a + (r.paid || 0), 0);
    const totalSaved = state.receipt.reduce((a, r) => a + (r.saved || 0), 0);

    const receiptRows = state.receipt.map((r) => r.type === 'kantei'
      ? `<div class="receipt-row bonus"><div class="rr-left"><div class="rr-name">★ ${r.item}（${r.shop}）</div></div><div class="rr-right">+${fmtYen(r.bonus)}</div></div>`
      : `<div class="receipt-row"><div class="rr-left"><div class="rr-name">${r.item}</div><div class="rr-sub">${r.shop} / ${r.tag}${r.missed > 0 ? ` <span class="missed-tag">(−${r.missed}円)</span>` : ' <span class="best-tag">★最安</span>'}</div></div><div class="rr-right">−${fmtYen(r.paid)}</div></div>`).join('');

    const adviceHtml = state.mistakes.length === 0
      ? `<div class="advice-title">✨ 完璧なお買い物名人！</div><p>計算もお店えらびもバッチリ！「メンバーをかえて再戦」で新しい組み合わせにも挑もう！</p>`
      : `<div class="advice-title">📝 ワンポイント振り返り</div><ul>${state.mistakes.slice(0, 3).map((m) => `<li><strong>${m.itemName}</strong>: ${m.tip}</li>`).join('')}</ul>`;

    $('resultCard').innerHTML = `
      <div class="result-banner ${isTop ? 'win' : 'lose'}">
        <div class="result-headline">${isTop ? '🏆 優勝！あなたが1位！' : `🎉 ${playerRank}位 フィニッシュ！`}</div>
        <div class="result-subline">${rivalComment}</div>
      </div>
      <div class="ranking-box">${rankRows}</div>
      <div class="receipt-paper">
        <div class="receipt-header"><div class="receipt-logo">お買い物名人 レシート</div><div class="receipt-meta">はじめの予算 ${fmtYen(INITIAL_BUDGET)}</div></div>
        <div class="receipt-list scrollable">${receiptRows}</div>
        <div class="receipt-total">
          <div class="rt-row"><span>お買い物合計</span><span>−${fmtYen(totalPaid)}</span></div>
          <div class="rt-row"><span>鑑定団ボーナス</span><span>+${fmtYen(state.playerBonus)}</span></div>
          <div class="rt-row total"><span>あなたのおつり</span><span>${fmtYen(state.playerBudget)}</span></div>
          <div class="rt-saved">定価より合計 <strong>${fmtYen(totalSaved)}</strong> お得に買えたよ！</div>
        </div>
      </div>
      <div class="result-advice">${adviceHtml}</div>
      <div class="result-actions">
        <button type="button" id="btnRetryRace" class="btn-primary">🔁 もういちど</button>
        <button type="button" id="btnShuffleRetry" class="btn-secondary">🔀 メンバーをかえて再戦</button>
        <button type="button" id="btnBackTitleRes" class="btn-secondary">🏠 タイトルへ</button>
      </div>`;

    $('btnRetryRace').addEventListener('click', startRace);
    $('btnShuffleRetry').addEventListener('click', () => { shuffleRoster(state.rivalStates.length === 1); startRace(); });
    $('btnBackTitleRes').addEventListener('click', () => { Audio.click(); showScreen('screenTitle'); });
  }

  function showDojoResult() {
    showScreen('screenResult');
    const score = state.dojoScore;
    const total = state.dojoQuestions.length;
    const stamp = score === total ? '免許皆伝！' : score >= 4 ? 'あっぱれ！' : score >= 2 ? 'ナイス！' : 'つぎは勝つぞ！';
    if (score >= 4) { Audio.win(); if (Confetti) Confetti.burst(95); } else Audio.lose();

    const rows = state.dojoResults.map((r) => `
      <div class="receipt-row"><div class="rr-left"><div class="rr-name">${r.clean ? '◯' : '△'} ${fmtYen(r.basePrice)} の ${r.tag}</div><div class="rr-sub">${r.tip}</div></div><div class="rr-right"><strong>${fmtYen(r.answer)}</strong></div></div>`).join('');

    $('resultCard').innerHTML = `
      <div class="result-banner ${score >= 4 ? 'win' : 'draw'}">
        <div class="result-headline">🥋 ${stamp}（${score} / ${total} 問一発せいかい）</div>
        <div class="result-subline">さいこう連続せいかい: ${state.dojoMaxCombo}問！</div>
      </div>
      <div class="receipt-paper"><div class="receipt-header"><div class="receipt-logo">割引道場 けっか表</div></div><div class="receipt-list scrollable">${rows}</div></div>
      <div class="result-actions">
        <button type="button" id="btnRetryDojo" class="btn-primary dojo-btn">🔁 もう5題チャレンジ！</button>
        <button type="button" id="btnBackTitleRes" class="btn-secondary">🏠 タイトルへ</button>
      </div>`;
    $('btnRetryDojo').addEventListener('click', startDojo);
    $('btnBackTitleRes').addEventListener('click', () => { Audio.click(); showScreen('screenTitle'); });
  }

  /* --------------------------------------------------
   * QR / 全画面 / インストール
   * -------------------------------------------------- */
  function openQR() {
    Audio.unlock(); Audio.click();
    const defaultUrl = location.href.split('#')[0];
    $('qrUrlInput').value = defaultUrl;
    renderQR(defaultUrl);
    openModal('modalQR');
  }

  function renderQR(url) {
    const errEl = $('qrError');
    const canvas = $('qrCanvas');
    try {
      errEl.classList.add('hidden');
      const size = Math.min(240, Math.max(180, window.innerWidth - 110));
      window.SimpleQR.renderToCanvas(canvas, url.trim(), { size, margin: 3 });
    } catch (e) {
      errEl.textContent = e.message || 'QRコードを作成できませんでした。';
      errEl.classList.remove('hidden');
    }
  }

  function toggleFullscreen() {
    Audio.unlock(); Audio.click();
    const doc = document;
    const el = doc.documentElement;
    const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
    if (fsEl) {
      if (exit) {
        try {
          const p = exit.call(doc);
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
      return;
    }
    if (!req) {
      openModal('modalFullscreenGuide');
      return;
    }
    try {
      const p = req.call(el);
      if (p && typeof p.catch === 'function') p.catch(() => openModal('modalFullscreenGuide'));
    } catch (_) {
      openModal('modalFullscreenGuide');
    }
  }

  function setupInstallPrompt() {
    const btn = $('btnInstall');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      btn.classList.remove('hidden');
    });
    window.addEventListener('appinstalled', () => { state.deferredInstallPrompt = null; btn.classList.add('hidden'); });
    btn.addEventListener('click', async () => {
      Audio.click();
      if (!state.deferredInstallPrompt) { openModal('modalFullscreenGuide'); return; }
      state.deferredInstallPrompt.prompt();
      try { await state.deferredInstallPrompt.userChoice; } catch (_) {}
      state.deferredInstallPrompt = null;
      btn.classList.add('hidden');
    });
  }

  /* --------------------------------------------------
   * イベント登録・初期化
   * -------------------------------------------------- */
  function bindEvents() {
    document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { Audio.unlock(); Audio.click(); setTitleMode(b.dataset.mode); }));
    document.querySelectorAll('[data-im]').forEach((b) => b.addEventListener('click', () => { Audio.unlock(); Audio.click(); setInputMode(b.dataset.im); }));

    $('btnPresetAll').addEventListener('click', () => { Audio.unlock(); Audio.select(); state.selectedRivalIds = state.roster.map((m) => m.id); renderRivalSelector(); });
    $('btnPresetOne').addEventListener('click', () => { Audio.unlock(); Audio.select(); state.selectedRivalIds = [state.roster[Math.floor(Math.random() * state.roster.length)].id]; renderRivalSelector(); });
    $('btnShuffleRoster').addEventListener('click', () => { Audio.unlock(); Audio.select(); shuffleRoster(state.selectedRivalIds.length === 1); });

    $('btnStartRace').addEventListener('click', startRace);
    $('btnStartDojo').addEventListener('click', startDojo);
    $('brandMini').addEventListener('click', () => { Audio.click(); showScreen('screenTitle'); });
    $('btnSound').addEventListener('click', () => { const on = Audio.toggle(); $('btnSound').textContent = on ? '🔊' : '🔇'; });
    $('btnQR').addEventListener('click', openQR);
    const loiloWebBtn = $('btnLoiloWeb');
    if (loiloWebBtn) {
      loiloWebBtn.addEventListener('click', () => {
        Audio.unlock(); Audio.click();
        if (window.BoardShare) window.BoardShare.openWebCardModal();
      });
    }
    $('btnQrUpdate').addEventListener('click', () => { Audio.click(); renderQR($('qrUrlInput').value); });
    $('qrUrlInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); renderQR($('qrUrlInput').value); } });
    $('btnFullscreen').addEventListener('click', toggleFullscreen);
    $('btnCopyright').addEventListener('click', () => { Audio.click(); openModal('modalInfo'); });
    $('btnIosGuideOpen').addEventListener('click', () => { Audio.click(); closeModal('modalInfo'); openModal('modalFullscreenGuide'); });
    $('btnClearCache').addEventListener('click', async () => {
      Audio.click();
      await purgeAllCaches();
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      const sep = location.href.includes('?') ? '&' : '?';
      location.replace(location.href.split('#')[0] + sep + '_cb=' + Date.now());
    });

    $('btnOpenRuler').addEventListener('click', openRuler);
    $('btnNextEvent').addEventListener('click', goNextEvent);

    $('numpad').querySelectorAll('[data-key]').forEach((b) => b.addEventListener('click', () => handleKey(b.dataset.key)));

    // 手書き欄のクリア＆決定
    document.querySelectorAll('[data-hclr]').forEach((b) => {
      b.addEventListener('click', () => {
        Audio.key();
        const pad = state.digitPads[parseInt(b.dataset.hclr, 10)];
        if (pad) pad.clear();
      });
    });
    $('btnHandClearAll').addEventListener('click', () => { Audio.key(); clearAllHandPads(); });
    $('btnHandSubmit').addEventListener('click', () => { Audio.unlock(); submitPrice(); });

    document.addEventListener('keydown', (e) => {
      if (!$('screenGame').classList.contains('active')) return;
      if (!$('modalQR').classList.contains('hidden')) return;
      if (!$('modalInfo').classList.contains('hidden')) return;
      if (state.inputMode !== 'calc' && state.phase === 'input') return;
      if (e.key >= '0' && e.key <= '9') handleKey(e.key);
      else if (e.key === 'Backspace') { e.preventDefault(); handleKey('back'); }
      else if (e.key === 'Escape' || e.key === 'c' || e.key === 'C') handleKey('clear');
      else if (e.key === 'Enter') { e.preventDefault(); handleKey('enter'); }
    });

    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { Audio.click(); closeModal(b.dataset.close); }));
    document.querySelectorAll('.modal-backdrop').forEach((bd) => bd.addEventListener('click', (e) => { if (e.target === bd) closeModal(bd.id); }));
  }

  function init() {
    $('appVersionText').textContent = APP_VERSION;
    installTouchGuards();
    initServiceWorker();
    setupInstallPrompt();
    renderDojoSelector();
    shuffleRoster(false);
    bindEvents();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
