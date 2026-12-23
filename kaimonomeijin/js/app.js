/**
 * お買い物名人 〜レース＆割引道場〜
 * メインアプリケーション（純粋 Vanilla JS / 外部依存なし）
 */
(function () {
  'use strict';

  const APP_VERSION = '2026.12.23-04';
  const { RIVALS, RACE_EVENTS, DOJO_MODES, DOJO_SET_SIZE, INITIAL_BUDGET, buildDojoSet } = window.GameData;
  const RIVAL_IDS = Object.keys(RIVALS);
  const Art = window.GameArt;
  const Audio = window.GameAudio;
  const Visuals = window.GameVisuals;

  const state = {
    mode: 'race',                       // 'race' | 'dojo'
    selectedRivalIds: RIVAL_IDS.slice(), // 初期は全員（5人）
    selectedDojoMode: 'mix',
    eventIndex: 0,
    phase: 'input',                     // 'input' | 'explained'
    // レース用
    playerBudget: INITIAL_BUDGET,
    playerBonus: 0,
    rivalStates: [],                    // [{ id, budget, bonus, mood, line }]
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
   * 誤操作（ピンチズーム・不要スクロール・選択・バウンス）防止
   * -------------------------------------------------- */
  function installTouchGuards() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    });

    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      const target = e.target;
      if (target.closest('input[type="range"], input[type="url"], .scrollable')) return;
      const activeScreen = document.querySelector('.screen.active');
      if (activeScreen && activeScreen.scrollHeight > activeScreen.clientHeight + 4) return;
      e.preventDefault();
    }, { passive: false });

    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 280 && !e.target.closest('button, input, a')) {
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
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    const el = $(id);
    if (el) {
      el.classList.add('active');
      el.scrollTop = 0;
    }
  }

  function openModal(id) {
    const el = $(id);
    if (el) el.classList.remove('hidden');
  }

  function closeModal(id) {
    if (id === 'modalRuler' && state.rulerState) {
      Visuals.stopAuto(state.rulerState);
    }
    const el = $(id);
    if (el) el.classList.add('hidden');
  }

  /* --------------------------------------------------
   * タイトル画面の構築
   * -------------------------------------------------- */
  function setTitleMode(mode) {
    state.mode = mode;
    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    $('panelRaceSetup').classList.toggle('hidden', mode !== 'race');
    $('panelDojoSetup').classList.toggle('hidden', mode !== 'dojo');
  }

  function syncPresetButtons() {
    const sel = state.selectedRivalIds;
    $('btnPresetAll').classList.toggle('active', sel.length === RIVAL_IDS.length);
    $('btnPresetObasama').classList.toggle('active', sel.length === 1 && sel[0] === 'obasama');
    $('btnPresetOkochama').classList.toggle('active', sel.length === 1 && sel[0] === 'okochama');
  }

  function renderRivalSelector() {
    const box = $('rivalSelector');
    box.innerHTML = RIVAL_IDS.map((id) => {
      const r = RIVALS[id];
      const on = state.selectedRivalIds.includes(id);
      return `
        <button type="button" class="rival-pick ${on ? 'selected' : ''}" data-rival="${id}" style="--rc:${r.color};">
          <div class="rp-check">${on ? '✓' : ''}</div>
          <div class="rp-avatar">${Art.getRivalAvatar(id, on ? 'happy' : 'normal')}</div>
          <div class="rp-info">
            <div class="rp-name">${r.shortName}</div>
            <div class="rp-badge">${r.badge}</div>
          </div>
        </button>`;
    }).join('');

    box.querySelectorAll('[data-rival]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.unlock();
        Audio.select();
        const id = btn.dataset.rival;
        const idx = state.selectedRivalIds.indexOf(id);
        if (idx >= 0) {
          if (state.selectedRivalIds.length <= 1) {
            return; // 最低1人は残す
          }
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
      </button>
    `).join('');

    box.querySelectorAll('[data-dojo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.unlock();
        Audio.select();
        state.selectedDojoMode = btn.dataset.dojo;
        renderDojoSelector();
      });
    });
  }

  /* --------------------------------------------------
   * レース開始 / 道場開始
   * -------------------------------------------------- */
  function startRace() {
    Audio.unlock();
    Audio.select();
    state.mode = 'race';
    state.eventIndex = 0;
    state.phase = 'input';
    state.playerBudget = INITIAL_BUDGET;
    state.playerBonus = 0;
    state.receipt = [];
    state.mistakes = [];
    state.rivalStates = state.selectedRivalIds.map((id) => ({
      id,
      budget: INITIAL_BUDGET,
      bonus: 0,
      mood: 'normal',
      line: RIVALS[id].lines.start
    }));

    showScreen('screenGame');
    renderCurrentEvent();
  }

  function startDojo() {
    Audio.unlock();
    Audio.select();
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
   * HUD描画
   * -------------------------------------------------- */
  function renderHud() {
    const strip = $('gameHudStrip');
    if (state.mode === 'dojo') {
      const total = state.dojoQuestions.length;
      const modeObj = DOJO_MODES.find((m) => m.id === state.selectedDojoMode) || DOJO_MODES[0];
      strip.className = 'game-hud-strip dojo-hud';
      strip.innerHTML = `
        <div class="hud-chip player">
          <span class="hc-label">🥋 ${modeObj.name}道場</span>
          <strong class="hc-val">${state.eventIndex + 1} / ${total} 題</strong>
        </div>
        <div class="hud-chip score">
          <span class="hc-label">せいかい</span>
          <strong class="hc-val">${state.dojoScore}問</strong>
        </div>
        <div class="hud-chip combo">
          <span class="hc-label">れんぞく</span>
          <strong class="hc-val">${state.dojoCombo}🔥</strong>
        </div>
      `;
      return;
    }

    const total = RACE_EVENTS.length;
    const count = state.rivalStates.length;
    strip.className = `game-hud-strip race-hud rivals-${count}`;
    const rivalChips = state.rivalStates.map((rs) => {
      const r = RIVALS[rs.id];
      return `
        <div class="hud-rchip" style="--rc:${r.color};">
          <div class="hrc-av">${Art.getRivalAvatar(rs.id, rs.mood)}</div>
          <div class="hrc-txt">
            <span class="hrc-name">${r.shortName}</span>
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
      <div class="hud-rivals-wrap">${rivalChips}</div>
    `;
  }

  /* --------------------------------------------------
   * 電卓ビュー ⇔ 解説ビュー 切替
   * -------------------------------------------------- */
  function setRegisterMode(mode) {
    state.phase = mode;
    $('registerInputView').classList.toggle('hidden', mode !== 'input');
    $('registerExplainView').classList.toggle('hidden', mode !== 'explained');
    $('screenGame').classList.toggle('is-explained', mode === 'explained');
  }

  function updateRegisterDisplay() {
    const val = state.inputDigits === '' ? '0' : Number(state.inputDigits).toLocaleString('ja-JP');
    $('registerDisplay').textContent = val;
  }

  function showFeedback(text, kind) {
    const el = $('registerFeedback');
    el.textContent = text;
    el.className = 'register-feedback ' + (kind || '');
  }

  function hideFeedback() {
    const el = $('registerFeedback');
    el.textContent = '';
    el.className = 'register-feedback hidden';
  }

  function showAraraOnCard(choiceIdx) {
    const area = $('cardsArea');
    area.querySelectorAll('.stamp-overlay').forEach((s) => s.remove());
    let target = null;
    if (state.mode === 'dojo') {
      target = area.querySelector('.dojo-question-card');
    } else if (choiceIdx !== null) {
      target = area.querySelector(`[data-choice="${choiceIdx}"]`);
    }
    if (!target) return;
    const stamp = document.createElement('div');
    stamp.className = 'stamp-overlay stamp-arara';
    stamp.textContent = 'あらら💦';
    target.appendChild(stamp);
    target.classList.remove('shake');
    void target.offsetWidth;
    target.classList.add('shake');
    setTimeout(() => {
      if (stamp.parentNode) stamp.remove();
    }, 1600);
  }

  function showCircleOnCard(choiceIdx, subLabel) {
    const area = $('cardsArea');
    area.querySelectorAll('.stamp-overlay').forEach((s) => s.remove());
    let target = null;
    if (state.mode === 'dojo') {
      target = area.querySelector('.dojo-question-card');
    } else if (choiceIdx !== null) {
      target = area.querySelector(`[data-choice="${choiceIdx}"]`);
    }
    if (!target) return;
    const stamp = document.createElement('div');
    stamp.className = 'stamp-overlay stamp-circle';
    stamp.innerHTML = `<span class="sc-mark">◯</span>${subLabel ? `<span class="sc-sub">${subLabel}</span>` : ''}`;
    target.appendChild(stamp);
  }

  /* --------------------------------------------------
   * 現在イベントの描画
   * -------------------------------------------------- */
  function renderCurrentEvent() {
    state.inputDigits = '';
    state.attemptsThisEvent = 0;
    state.dojoHadWrong = false;
    setRegisterMode('input');
    updateRegisterDisplay();
    hideFeedback();
    $('rivalReactions').classList.add('hidden');
    $('rivalReactions').innerHTML = '';

    renderHud();

    if (state.mode === 'dojo') {
      const q = state.dojoQuestions[state.eventIndex];
      if (!q) { showDojoResult(); return; }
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

    // お買い物レース
    const ev = RACE_EVENTS[state.eventIndex];
    if (!ev) { showRaceResult(); return; }

    state.selectedChoiceIdx = null;
    $('screenGame').classList.toggle('is-kantei', ev.type === 'kantei');

    $('itemArt').innerHTML = ev.type === 'kantei' ? Art.getJudgeAvatar() : Art.getItemSvg(ev.itemIcon);
    $('itemBadge').textContent = ev.type === 'kantei'
      ? `✨ ${ev.title}（ボーナス +${ev.bonus}円）`
      : `🛒 お買い物レース ${state.eventIndex + 1}/${RACE_EVENTS.length}`;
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
        </button>
      `).join('');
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
        </button>
      `).join('');
    }

    area.querySelectorAll('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.phase === 'explained') return;
        Audio.unlock();
        Audio.select();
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
   * 比較定規
   * -------------------------------------------------- */
  function initRulerForCurrentEvent() {
    if (state.rulerState) Visuals.stopAuto(state.rulerState);
    let items = [];
    if (state.mode === 'dojo') {
      const q = state.dojoQuestions[state.eventIndex];
      if (!q) return;
      items = [{ label: '問題', basePrice: q.basePrice, steps: q.steps }];
    } else {
      const ev = RACE_EVENTS[state.eventIndex];
      if (!ev) return;
      if (ev.type === 'race') {
        items = ev.stores.map((s) => ({ label: s.id + '店', basePrice: s.basePrice, steps: s.steps }));
      } else {
        items = ev.options.map((o) => ({ label: o.label, basePrice: o.basePrice, steps: o.steps }));
      }
    }
    state.rulerState = Visuals.createRulerState(items);
    const firstInfo = Visuals.analyzeItem(items[0]);
    state.rulerState.sliderPct = firstInfo.isDouble ? firstInfo.keepPctTotal : firstInfo.keepPct;
    state.rulerState.frame = 0;
  }

  function openRuler() {
    Audio.unlock();
    Audio.rulerOpen();
    if (!state.rulerState) initRulerForCurrentEvent();
    if (state.mode === 'race' && state.selectedChoiceIdx !== null && state.selectedChoiceIdx < state.rulerState.items.length) {
      state.rulerState.selectedIdx = state.selectedChoiceIdx;
      const info = Visuals.analyzeItem(state.rulerState.items[state.selectedChoiceIdx]);
      state.rulerState.sliderPct = info.isDouble ? info.keepPctTotal : info.keepPct;
      state.rulerState.frame = 0;
    }
    renderRuler();
    openModal('modalRuler');
  }

  function renderRuler() {
    Visuals.renderRulerBody($('rulerBody'), state.rulerState, renderRuler);
  }

  function showHint() {
    Audio.unlock();
    Audio.click();
    if (state.phase === 'explained') return;
    if (state.mode === 'dojo') {
      const q = state.dojoQuestions[state.eventIndex];
      showFeedback('💡 ' + q.tip.split('＝')[0] + '… 比較定規のテープ図も見てみよう！', 'hint');
      return;
    }
    const ev = RACE_EVENTS[state.eventIndex];
    if (state.selectedChoiceIdx === null) {
      showFeedback('💡 まずお店（商品）をタップして選んでね！', 'hint');
      return;
    }
    const t = ev.type === 'race' ? ev.stores[state.selectedChoiceIdx] : ev.options[state.selectedChoiceIdx];
    showFeedback('💡 ' + t.hint, 'hint');
  }

  /* --------------------------------------------------
   * ライバルAI意思決定（キャラ個性を反映！）
   * -------------------------------------------------- */
  function decideRivalRaceStore(rState, ev) {
    const r = RIVALS[rState.id];
    const isTie = ev.minPrice === ev.maxPrice;
    if (isTie) {
      return { store: ev.stores[0], isWin: true };
    }
    const cheapest = ev.stores.find((s) => s.finalPrice === ev.minPrice);
    const priciest = ev.stores.find((s) => s.finalPrice === ev.maxPrice);

    // 高級志向のおねえさん：定価が高いお店を選びがち！
    if (r.strategy === 'prefer_high_base') {
      const highBaseStores = ev.stores.filter((s) => s.basePrice === ev.maxBasePrice);
      if (highBaseStores.length === 1 && Math.random() < 0.72) {
        const picked = highBaseStores[0];
        return { store: picked, isWin: picked.finalPrice === ev.minPrice };
      }
    }

    // よく考えないサラリーマン：二重割引でさらにミスしやすい
    let chance = r.mistakeChance;
    if (r.strategy === 'impulse' && ev.category === 'double_discount') {
      chance = 0.88;
    }

    const makesMistake = Math.random() < chance;
    const picked = makesMistake ? priciest : cheapest;
    return { store: picked, isWin: !makesMistake };
  }

  function renderRivalReactions(reactions) {
    const box = $('rivalReactions');
    box.innerHTML = reactions.map((rc) => {
      const r = RIVALS[rc.id];
      return `
        <div class="react-pill ${rc.mood}">
          <div class="react-av">${Art.getRivalAvatar(rc.id, rc.mood)}</div>
          <div class="react-txt">
            <strong>${r.shortName}</strong>
            <span>${rc.line}</span>
          </div>
        </div>`;
    }).join('');
    box.classList.remove('hidden');
  }

  /* --------------------------------------------------
   * 入力＆判定（ダイアログなし・カード上に◯／あらら💦）
   * -------------------------------------------------- */
  function handleKey(key) {
    if (state.phase === 'explained') {
      if (key === 'enter') goNextEvent();
      return;
    }
    Audio.unlock();
    if (key === 'clear') {
      Audio.key();
      state.inputDigits = '';
      updateRegisterDisplay();
      return;
    }
    if (key === 'back') {
      Audio.key();
      state.inputDigits = state.inputDigits.slice(0, -1);
      updateRegisterDisplay();
      return;
    }
    if (key === 'enter') {
      submitPrice();
      return;
    }
    Audio.key();
    if (state.inputDigits.length >= 5) return;
    if (state.inputDigits === '' && (key === '0' || key === '00')) {
      state.inputDigits = '0';
    } else {
      state.inputDigits = (state.inputDigits === '0' ? '' : state.inputDigits) + key;
    }
    if (state.inputDigits.length > 5) state.inputDigits = state.inputDigits.slice(0, 5);
    updateRegisterDisplay();
  }

  function submitPrice() {
    if (state.inputDigits === '') {
      Audio.wrong();
      showFeedback('テンキーで金額を入れて「ピッ！」を押してね！', 'error');
      return;
    }
    const inputVal = parseInt(state.inputDigits, 10);
    state.attemptsThisEvent++;

    // 割引道場判定
    if (state.mode === 'dojo') {
      const q = state.dojoQuestions[state.eventIndex];
      if (inputVal !== q.finalPrice) {
        Audio.wrong();
        state.dojoHadWrong = true;
        state.dojoCombo = 0;
        showAraraOnCard(null);
        showFeedback(`あらら💦 ${fmtYen(inputVal)} じゃないみたい。テープ図ものぞいてみよう！`, 'error');
        renderHud();
        return;
      }

      Audio.registerBeep();
      setTimeout(() => Audio.correct(), 110);
      showCircleOnCard(null, fmtYen(q.finalPrice));

      if (!state.dojoHadWrong) {
        state.dojoScore++;
        state.dojoCombo++;
        state.dojoMaxCombo = Math.max(state.dojoMaxCombo, state.dojoCombo);
      } else {
        state.dojoCombo = 0;
      }
      state.dojoResults.push({
        basePrice: q.basePrice,
        tag: q.displayTag,
        answer: q.finalPrice,
        tip: q.tip,
        clean: !state.dojoHadWrong
      });
      renderHud();

      $('explainBadge').className = 'explain-badge good';
      $('explainBadge').textContent = state.dojoHadWrong ? `◯ せいかい！ ${fmtYen(q.finalPrice)}` : `◯ 一発せいかい！ ${fmtYen(q.finalPrice)}`;
      $('explainSummary').innerHTML = `定価 ${fmtYen(q.basePrice)} の ${q.displayTag} ＝ <strong>${fmtYen(q.finalPrice)}</strong>`;
      $('explainTip').textContent = q.tip;
      const isLast = state.eventIndex >= state.dojoQuestions.length - 1;
      $('btnNextEvent').textContent = isLast ? '🥋 結果を見る →' : 'つぎの問題へ →';
      setRegisterMode('explained');
      return;
    }

    // お買い物レース / 鑑定団判定
    const ev = RACE_EVENTS[state.eventIndex];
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
        const hintLine = state.attemptsThisEvent >= 2 ? ` 💡${chosen.hint}` : ' テープ図でたしかめてみよう！';
        showFeedback(`あらら💦 ${fmtYen(inputVal)} じゃないみたい。${hintLine}`, 'error');
        recordMistake(ev.itemName, '割引の計算', ev.tip);
        return;
      }

      Audio.registerBeep();
      setTimeout(() => Audio.correct(), 110);

      const diff = chosen.finalPrice - ev.minPrice;
      const isTie = ev.minPrice === ev.maxPrice;
      state.playerBudget -= chosen.finalPrice;

      // 全カードに正解金額を reveal 表示
      ev.stores.forEach((st, idx) => {
        const rev = $('cardsArea').querySelector(`[data-reveal="${idx}"]`);
        if (rev) {
          rev.textContent = fmtYen(st.finalPrice) + (st.finalPrice === ev.minPrice && !isTie ? ' ★安い!' : '');
          rev.className = 'card-price-reveal ' + (st.finalPrice === ev.minPrice ? 'best' : 'high');
        }
      });

      showCircleOnCard(state.selectedChoiceIdx, isTie ? 'おなじ値段!' : diff === 0 ? '最安ゲット!' : `＋${diff}円`);

      if (diff > 0) {
        recordMistake(ev.itemName, 'お店えらび', ev.tip);
      }

      // ライバル全員が購入＆リアクション
      const reactions = state.rivalStates.map((rs) => {
        const r = RIVALS[rs.id];
        const decision = decideRivalRaceStore(rs, ev);
        rs.budget -= decision.store.finalPrice;
        rs.mood = decision.isWin ? 'happy' : 'shock';
        rs.line = decision.isWin ? r.lines.winRound : r.lines.loseRound;
        return {
          id: rs.id,
          mood: rs.mood,
          line: `${decision.store.id}店(${fmtYen(decision.store.finalPrice)})「${rs.line}」`
        };
      });

      state.receipt.push({
        type: 'race',
        item: ev.itemName,
        shop: chosen.id + '店',
        tag: chosen.displayTag,
        paid: chosen.finalPrice,
        saved: chosen.basePrice - chosen.finalPrice,
        missed: diff
      });

      renderHud();
      renderRivalReactions(reactions);

      const other = ev.stores.find((s) => s.id !== chosen.id);
      $('explainBadge').className = 'explain-badge ' + (diff === 0 ? 'good' : 'warn');
      $('explainBadge').textContent = isTie
        ? `◯ せいかい！どちらも ${fmtYen(chosen.finalPrice)}`
        : diff === 0
          ? `◯ 大せいかい！最安ゲット！`
          : `◯ 計算OK！（${other.id}店が${diff}円安かったよ）`;
      $('explainSummary').innerHTML = `${chosen.id}店: <strong>${fmtYen(chosen.finalPrice)}</strong> ／ ${other.id}店: <strong>${fmtYen(other.finalPrice)}</strong>`;
      $('explainTip').textContent = ev.tip;
      const isLast = state.eventIndex >= RACE_EVENTS.length - 1;
      $('btnNextEvent').textContent = isLast ? '🏆 結果・ランキングを見る →' : 'つぎの買い物へ →';
      setRegisterMode('explained');
      return;
    }

    // お買い物鑑定団
    const chosen = ev.options[state.selectedChoiceIdx];
    if (inputVal !== chosen.finalPrice) {
      Audio.wrong();
      showAraraOnCard(state.selectedChoiceIdx);
      showFeedback(`あらら💦 ${chosen.label} は ${fmtYen(inputVal)} じゃないみたい。${state.attemptsThisEvent >= 2 ? '💡' + chosen.hint : ''}`, 'error');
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
    showCircleOnCard(state.selectedChoiceIdx, `+${bonus}円!`);

    const reactions = state.rivalStates.map((rs) => {
      const r = RIVALS[rs.id];
      const win = Math.random() >= r.mistakeChance;
      if (win) {
        rs.budget += bonus;
        rs.bonus += bonus;
        rs.mood = 'happy';
        rs.line = r.lines.kanteiWin;
      } else {
        rs.mood = 'shock';
        rs.line = r.lines.kanteiLose;
      }
      return { id: rs.id, mood: rs.mood, line: `${win ? `+${bonus}円` : '+0円'}「${rs.line}」` };
    });

    state.receipt.push({
      type: 'kantei',
      item: ev.itemName,
      shop: chosen.label,
      paid: 0,
      bonus,
      saved: 0,
      note: `最安 ${fmtYen(chosen.finalPrice)}！`
    });

    renderHud();
    renderRivalReactions(reactions);

    $('explainBadge').className = 'explain-badge good';
    $('explainBadge').textContent = `◯ 鑑定大成功！+${fmtYen(bonus)}`;
    $('explainSummary').innerHTML = ev.options.map((o) => `${o.label}: <strong>${fmtYen(o.finalPrice)}</strong>`).join(' ／ ');
    $('explainTip').textContent = ev.tip;
    $('btnNextEvent').textContent = 'つぎの買い物へ →';
    setRegisterMode('explained');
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
    if (state.eventIndex >= RACE_EVENTS.length) showRaceResult();
    else renderCurrentEvent();
  }

  /* --------------------------------------------------
   * リザルト画面
   * -------------------------------------------------- */
  function showRaceResult() {
    showScreen('screenResult');
    const ranking = [
      { id: 'player', name: 'あなた', budget: state.playerBudget, bonus: state.playerBonus, isPlayer: true }
    ].concat(state.rivalStates.map((rs) => ({
      id: rs.id,
      name: RIVALS[rs.id].shortName,
      budget: rs.budget,
      bonus: rs.bonus,
      isPlayer: false
    })));
    ranking.sort((a, b) => b.budget - a.budget);

    const playerRank = ranking.findIndex((x) => x.isPlayer) + 1;
    const isTop = playerRank === 1;
    if (isTop) Audio.win(); else Audio.lose();

    const rankRows = ranking.map((p, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}位`;
      const av = p.isPlayer ? '<div class="rk-player-av">😊</div>' : `<div class="rk-av">${Art.getRivalAvatar(p.id, i === 0 ? 'happy' : 'normal')}</div>`;
      return `
        <div class="rank-row ${p.isPlayer ? 'is-me' : ''}">
          <span class="rk-medal">${medal}</span>
          ${av}
          <span class="rk-name">${p.name}</span>
          <strong class="rk-money">${fmtYen(p.budget)}</strong>
        </div>`;
    }).join('');

    const topRival = ranking.find((x) => !x.isPlayer);
    const rivalComment = topRival
      ? `${RIVALS[topRival.id].shortName}「${isTop ? RIVALS[topRival.id].lines.resultLose : RIVALS[topRival.id].lines.resultWin}」`
      : '';

    const totalPaid = state.receipt.reduce((a, r) => a + (r.paid || 0), 0);
    const totalSaved = state.receipt.reduce((a, r) => a + (r.saved || 0), 0);

    const receiptRows = state.receipt.map((r) => {
      if (r.type === 'kantei') {
        return `<div class="receipt-row bonus"><div class="rr-left"><div class="rr-name">★ ${r.item}（${r.shop}）</div></div><div class="rr-right">+${fmtYen(r.bonus)}</div></div>`;
      }
      return `<div class="receipt-row"><div class="rr-left"><div class="rr-name">${r.item}</div><div class="rr-sub">${r.shop} / ${r.tag}${r.missed > 0 ? ` <span class="missed-tag">(−${r.missed}円)</span>` : ' <span class="best-tag">★最安</span>'}</div></div><div class="rr-right">−${fmtYen(r.paid)}</div></div>`;
    }).join('');

    const adviceHtml = state.mistakes.length === 0
      ? `<div class="advice-title">✨ 完璧なお買い物名人！</div><p>計算もお店えらびもバッチリ！おこちゃまとのタイマンにも挑戦してみよう！</p>`
      : `<div class="advice-title">📝 ワンポイント振り返り</div><ul>${state.mistakes.slice(0, 3).map((m) => `<li><strong>${m.itemName}</strong>: ${m.tip}</li>`).join('')}</ul>`;

    $('resultCard').innerHTML = `
      <div class="result-banner ${isTop ? 'win' : 'lose'}">
        <div class="result-headline">${isTop ? '🏆 優勝！あなたが1位！' : `🎉 ${playerRank}位 フィニッシュ！`}</div>
        <div class="result-subline">${rivalComment}</div>
      </div>
      <div class="ranking-box">${rankRows}</div>
      <div class="receipt-paper">
        <div class="receipt-header">
          <div class="receipt-logo">お買い物名人 レシート</div>
          <div class="receipt-meta">はじめの予算 ${fmtYen(INITIAL_BUDGET)}</div>
        </div>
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
        <button type="button" id="btnRetryRace" class="btn-primary">🔁 もういちどレース！</button>
        <button type="button" id="btnBackTitleRes" class="btn-secondary">🏠 タイトルへ</button>
      </div>
    `;

    $('btnRetryRace').addEventListener('click', startRace);
    $('btnBackTitleRes').addEventListener('click', () => { Audio.click(); showScreen('screenTitle'); });
  }

  function showDojoResult() {
    showScreen('screenResult');
    const score = state.dojoScore;
    const total = state.dojoQuestions.length;
    const stamp = score === total ? '免許皆伝！' : score >= 4 ? 'あっぱれ！' : score >= 2 ? 'ナイス！' : 'つぎは勝つぞ！';
    if (score >= 4) Audio.win(); else Audio.lose();

    const rows = state.dojoResults.map((r) => `
      <div class="receipt-row">
        <div class="rr-left">
          <div class="rr-name">${r.clean ? '◯' : '△'} ${fmtYen(r.basePrice)} の ${r.tag}</div>
          <div class="rr-sub">${r.tip}</div>
        </div>
        <div class="rr-right"><strong>${fmtYen(r.answer)}</strong></div>
      </div>`).join('');

    $('resultCard').innerHTML = `
      <div class="result-banner ${score >= 4 ? 'win' : 'draw'}">
        <div class="result-headline">🥋 ${stamp}（${score} / ${total} 問一発せいかい）</div>
        <div class="result-subline">さいこう連続せいかい: ${state.dojoMaxCombo}問！</div>
      </div>
      <div class="receipt-paper">
        <div class="receipt-header">
          <div class="receipt-logo">割引道場 けっか表</div>
        </div>
        <div class="receipt-list scrollable">${rows}</div>
      </div>
      <div class="result-actions">
        <button type="button" id="btnRetryDojo" class="btn-primary dojo-btn">🔁 もう5題チャレンジ！</button>
        <button type="button" id="btnBackTitleRes" class="btn-secondary">🏠 タイトルへ</button>
      </div>
    `;

    $('btnRetryDojo').addEventListener('click', startDojo);
    $('btnBackTitleRes').addEventListener('click', () => { Audio.click(); showScreen('screenTitle'); });
  }

  /* --------------------------------------------------
   * QRコード / 全画面 / インストール / 著作権
   * -------------------------------------------------- */
  function openQR() {
    Audio.unlock();
    Audio.click();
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
    Audio.unlock();
    Audio.click();
    const doc = document;
    const el = doc.documentElement;
    const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
    const canFs = !!(el.requestFullscreen || el.webkitRequestFullscreen);
    if (!canFs || (isIOS() && !isStandalone() && !fsEl)) {
      openModal('modalFullscreenGuide');
      return;
    }
    if (fsEl) {
      (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc).catch(() => {});
    } else {
      (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch(() => openModal('modalFullscreenGuide'));
    }
  }

  function setupInstallPrompt() {
    const btn = $('btnInstall');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      btn.classList.remove('hidden');
    });
    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      btn.classList.add('hidden');
    });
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
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.unlock();
        Audio.click();
        setTitleMode(btn.dataset.mode);
      });
    });

    $('btnPresetAll').addEventListener('click', () => {
      Audio.unlock(); Audio.select();
      state.selectedRivalIds = RIVAL_IDS.slice();
      renderRivalSelector();
    });
    $('btnPresetObasama').addEventListener('click', () => {
      Audio.unlock(); Audio.select();
      state.selectedRivalIds = ['obasama'];
      renderRivalSelector();
    });
    $('btnPresetOkochama').addEventListener('click', () => {
      Audio.unlock(); Audio.select();
      state.selectedRivalIds = ['okochama'];
      renderRivalSelector();
    });

    $('btnStartRace').addEventListener('click', startRace);
    $('btnStartDojo').addEventListener('click', startDojo);

    $('brandMini').addEventListener('click', () => {
      Audio.click();
      showScreen('screenTitle');
    });
    $('btnSound').addEventListener('click', () => {
      const on = Audio.toggle();
      $('btnSound').textContent = on ? '🔊' : '🔇';
    });
    $('btnQR').addEventListener('click', openQR);
    $('btnQrUpdate').addEventListener('click', () => { Audio.click(); renderQR($('qrUrlInput').value); });
    $('qrUrlInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); renderQR($('qrUrlInput').value); }
    });
    $('btnFullscreen').addEventListener('click', toggleFullscreen);
    $('btnCopyright').addEventListener('click', () => { Audio.click(); openModal('modalInfo'); });
    $('btnIosGuideOpen').addEventListener('click', () => {
      Audio.click(); closeModal('modalInfo'); openModal('modalFullscreenGuide');
    });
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
    $('btnHint').addEventListener('click', showHint);
    $('btnNextEvent').addEventListener('click', goNextEvent);

    $('numpad').querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', () => handleKey(btn.dataset.key));
    });

    document.addEventListener('keydown', (e) => {
      if (!$('screenGame').classList.contains('active')) return;
      if (!$('modalRuler').classList.contains('hidden')) return;
      if (!$('modalQR').classList.contains('hidden')) return;
      if (!$('modalInfo').classList.contains('hidden')) return;
      if (e.key >= '0' && e.key <= '9') handleKey(e.key);
      else if (e.key === 'Backspace') { e.preventDefault(); handleKey('back'); }
      else if (e.key === 'Escape' || e.key === 'c' || e.key === 'C') handleKey('clear');
      else if (e.key === 'Enter') { e.preventDefault(); handleKey('enter'); }
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => { Audio.click(); closeModal(btn.dataset.close); });
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });
  }

  function init() {
    $('appVersionText').textContent = APP_VERSION;
    installTouchGuards();
    initServiceWorker();
    setupInstallPrompt();
    renderRivalSelector();
    renderDojoSelector();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
