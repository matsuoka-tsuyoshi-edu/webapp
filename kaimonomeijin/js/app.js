/**
 * お買い物名人 〜レース＆鑑定団〜
 * メインアプリケーション（純粋 Vanilla JS / 外部依存なし）
 */
(function () {
  'use strict';

  const APP_VERSION = '2026.12.23-02';
  const { RIVALS, STAGES, INITIAL_BUDGET } = window.GameData;
  const Art = window.GameArt;
  const Audio = window.GameAudio;
  const Visuals = window.GameVisuals;

  const state = {
    selectedRivalId: 'obasama',
    selectedStageId: 'easy',
    stage: null,
    rival: null,
    eventIndex: 0,
    playerBudget: INITIAL_BUDGET,
    rivalBudget: INITIAL_BUDGET,
    playerBonus: 0,
    rivalBonus: 0,
    selectedChoiceIdx: null,
    inputDigits: '',
    attemptsThisEvent: 0,
    hintShown: false,
    receipt: [],
    mistakes: [],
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
   * キャッシュ厳格無効化 / Service Worker 登録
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
    } catch (_) {
      // file:// 等では無視
    }
  }

  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    // 起動時に残存キャッシュを掃除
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
    // iOS Safari のジェスチャーズーム抑止
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    });

    // 2本指ピンチ操作の抑止
    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      const target = e.target;
      // スライダー・入力欄・スクロール許可領域以外はブラウザ既定スクロールを抑止
      if (target.closest('input[type="range"], input[type="url"], .scrollable')) {
        return;
      }
      // 画面高さが極端に狭い場合だけ画面内スクロールを許可（破綻防止）
      const activeScreen = document.querySelector('.screen.active');
      if (activeScreen && activeScreen.scrollHeight > activeScreen.clientHeight + 4) {
        return;
      }
      e.preventDefault();
    }, { passive: false });

    // ダブルタップズーム抑止
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 280 && !e.target.closest('button, input, a')) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });

    // 不要なドラッグを抑止
    document.addEventListener('dragstart', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => {
      if (!e.target.closest('input')) e.preventDefault();
    });
  }

  /* --------------------------------------------------
   * 画面切り替え & モーダル
   * -------------------------------------------------- */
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
    const el = $(id);
    if (el) el.classList.add('hidden');
  }

  /* --------------------------------------------------
   * タイトル画面の構築
   * -------------------------------------------------- */
  function renderTitleSelectors() {
    const rivalBox = $('rivalSelector');
    rivalBox.innerHTML = Object.values(RIVALS).map((r) => `
      <button type="button" class="rival-card ${r.id === state.selectedRivalId ? 'selected' : ''}" data-rival="${r.id}">
        <div class="rival-card-avatar">${Art.getRivalAvatar(r.id, 'happy')}</div>
        <div class="rival-card-body">
          <div class="rival-card-name">${r.name}</div>
          <div class="rival-card-badge">${r.badge}</div>
          <div class="rival-card-desc">${r.desc}</div>
        </div>
      </button>
    `).join('');

    rivalBox.querySelectorAll('[data-rival]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.unlock();
        Audio.select();
        state.selectedRivalId = btn.dataset.rival;
        renderTitleSelectors();
      });
    });

    const stageBox = $('stageSelector');
    stageBox.innerHTML = STAGES.map((st) => `
      <button type="button" class="stage-card ${st.id === state.selectedStageId ? 'selected' : ''}" data-stage="${st.id}" style="--accent:${st.accent};">
        <div class="stage-card-top">
          <span class="stage-lv">Lv.${st.level}</span>
          <span class="stage-badge">${st.badge}</span>
        </div>
        <div class="stage-card-name">${st.name}</div>
        <div class="stage-card-desc">${st.desc}</div>
        <div class="stage-tags">${st.tags.map((t) => `<span class="tag">${t}</span>`).join('')}</div>
      </button>
    `).join('');

    stageBox.querySelectorAll('[data-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.unlock();
        Audio.select();
        state.selectedStageId = btn.dataset.stage;
        renderTitleSelectors();
      });
    });
  }

  /* --------------------------------------------------
   * ゲーム開始・各イベント描画
   * -------------------------------------------------- */
  function startGame() {
    Audio.unlock();
    Audio.select();
    state.stage = STAGES.find((s) => s.id === state.selectedStageId) || STAGES[0];
    state.rival = RIVALS[state.selectedRivalId] || RIVALS.obasama;
    state.eventIndex = 0;
    state.playerBudget = state.stage.budget;
    state.rivalBudget = state.stage.budget;
    state.playerBonus = 0;
    state.rivalBonus = 0;
    state.receipt = [];
    state.mistakes = [];

    showScreen('screenGame');
    setRivalHud('normal', state.rival.lines.start);
    renderCurrentEvent();
  }

  function currentEvent() {
    return state.stage ? state.stage.events[state.eventIndex] : null;
  }

  function setRivalHud(mood, line) {
    $('hudRivalAvatar').innerHTML = Art.getRivalAvatar(state.rival.id, mood);
    $('hudRivalName').textContent = state.rival.shortName;
    $('hudRivalMoney').textContent = fmtYen(state.rivalBudget);
    if (line) $('hudRivalLine').textContent = line;
  }

  function updateHud() {
    $('hudPlayerMoney').textContent = fmtYen(state.playerBudget);
    $('hudRivalMoney').textContent = fmtYen(state.rivalBudget);
    $('hudProgress').textContent = `${state.eventIndex + 1} / ${state.stage.events.length}`;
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

  function renderCurrentEvent() {
    const ev = currentEvent();
    if (!ev) {
      showResultScreen();
      return;
    }

    state.selectedChoiceIdx = ev.mode === 'reverse_base' ? 0 : null;
    state.inputDigits = '';
    state.attemptsThisEvent = 0;
    state.hintShown = false;

    const screen = $('screenGame');
    screen.classList.toggle('is-kantei', ev.type === 'kantei');

    updateHud();
    updateRegisterDisplay();
    hideFeedback();

    $('itemArt').innerHTML = ev.type === 'kantei' ? Art.getJudgeAvatar() : Art.getItemSvg(ev.itemIcon);
    $('itemBadge').textContent = ev.type === 'kantei'
      ? `✨ ${ev.title || 'お買い物鑑定団'}（ボーナス +${ev.bonus}円）`
      : '🛒 お買い物レース';
    $('itemName').textContent = ev.itemName;
    $('itemStory').textContent = ev.story;

    const cardsArea = $('cardsArea');
    if (ev.type === 'race') {
      $('registerPrompt').textContent = '① お店をえらび ② 割引後の金額を入力';
      $('displayPrefix').textContent = 'お支払い';
      cardsArea.className = 'cards-area two-col';
      cardsArea.innerHTML = ev.stores.map((st, idx) => `
        <button type="button" class="price-card store-${st.id.toLowerCase()}" data-choice="${idx}">
          <div class="store-chip">${st.name}</div>
          <div class="price-sub">${st.displaySub}</div>
          <div class="price-tag">${st.displayTag}</div>
          <div class="select-mark">タップしてえらぶ</div>
        </button>
      `).join('');
    } else if (ev.mode === 'reverse_base') {
      $('registerPrompt').textContent = 'もとの定価（100%）はいくら？';
      $('displayPrefix').textContent = 'もとの定価';
      cardsArea.className = 'cards-area reverse-col';
      cardsArea.innerHTML = `
        <div class="mystery-banner">
          <div class="mystery-art">${Art.getItemSvg(ev.itemIcon)}</div>
          <div class="mystery-info">
            <div class="mystery-cond"><strong>${ev.givenDiscountLabel}</strong> のあとで</div>
            <div class="mystery-price">今のおねだん <span>${fmtYen(ev.givenFinalPrice)}</span></div>
            <div class="mystery-q">もとの定価は？（ボタンでもテンキーでも入力OK）</div>
          </div>
        </div>
        <div class="reverse-choices">
          ${ev.choices.map((c, idx) => `
            <button type="button" class="choice-pill" data-reverse-val="${c}" data-choice="${idx}">
              ${fmtYen(c)}
            </button>
          `).join('')}
        </div>
      `;
    } else {
      Audio.kanteiIntro();
      $('registerPrompt').textContent = '① 一番安いのをえらび ② 金額を入力';
      $('displayPrefix').textContent = 'いちばん安い額';
      cardsArea.className = 'cards-area three-col';
      cardsArea.innerHTML = ev.options.map((opt, idx) => `
        <button type="button" class="price-card kantei-card" data-choice="${idx}">
          <div class="store-chip">${opt.label}</div>
          <div class="price-sub">${opt.displaySub}</div>
          <div class="price-tag">${opt.displayTag}</div>
          <div class="select-mark">これを鑑定！</div>
        </button>
      `).join('');
    }

    // 選択ハンドラ
    cardsArea.querySelectorAll('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.unlock();
        Audio.select();
        const idx = parseInt(btn.dataset.choice, 10);
        state.selectedChoiceIdx = idx;
        cardsArea.querySelectorAll('[data-choice]').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');

        if (btn.dataset.reverseVal) {
          state.inputDigits = btn.dataset.reverseVal;
          updateRegisterDisplay();
          hideFeedback();
        } else {
          hideFeedback();
          const chosenLabel = ev.type === 'race' ? ev.stores[idx].id + '店' : ev.options[idx].label;
          $('registerPrompt').textContent = `「${chosenLabel}」のねだんを計算して「ピッ！」`;
        }
      });
    });

    // 比較定規ステートを現在問題に初期化
    initRulerForCurrentEvent();
  }

  function initRulerForCurrentEvent() {
    const ev = currentEvent();
    if (!ev) return;
    let items = [];
    if (ev.type === 'race') {
      items = ev.stores.map((s) => ({
        label: s.id + '店',
        name: s.name,
        basePrice: s.basePrice,
        steps: s.steps
      }));
    } else if (ev.mode === 'reverse_base') {
      items = [{
        mode: 'reverse_base',
        label: 'なぞの値札',
        givenFinalPrice: ev.givenFinalPrice,
        givenDiscountLabel: ev.givenDiscountLabel,
        givenRatio: ev.givenRatio,
        answer: ev.answer
      }];
    } else {
      items = ev.options.map((o) => ({
        label: o.label,
        basePrice: o.basePrice,
        steps: o.steps
      }));
    }
    state.rulerState = Visuals.createRulerState(items);
    const firstInfo = Visuals.analyzeItem(items[0]);
    state.rulerState.sliderPct = firstInfo.isDouble || firstInfo.isMixed ? firstInfo.keepPctTotal : firstInfo.keepPct;
    state.rulerState.doubleStepPhase = 2;
  }

  function openRuler() {
    Audio.unlock();
    Audio.rulerOpen();
    if (!state.rulerState) initRulerForCurrentEvent();
    if (state.selectedChoiceIdx !== null && state.selectedChoiceIdx < state.rulerState.items.length) {
      state.rulerState.selectedIdx = state.selectedChoiceIdx;
      const info = Visuals.analyzeItem(state.rulerState.items[state.selectedChoiceIdx]);
      state.rulerState.sliderPct = info.isDouble || info.isMixed ? info.keepPctTotal : info.keepPct;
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
    const ev = currentEvent();
    if (!ev) return;
    state.hintShown = true;
    if (ev.mode === 'reverse_base') {
      showFeedback('💡 ' + ev.hint, 'hint');
      return;
    }
    if (state.selectedChoiceIdx === null) {
      showFeedback('💡 まずお店（または商品）のカードをタップして選んでね！', 'hint');
      return;
    }
    const target = ev.type === 'race' ? ev.stores[state.selectedChoiceIdx] : ev.options[state.selectedChoiceIdx];
    showFeedback('💡 ' + target.hint, 'hint');
  }

  /* --------------------------------------------------
   * レジ打ち入力 & 判定
   * -------------------------------------------------- */
  function handleKey(key) {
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
    const ev = currentEvent();
    if (!ev) return;

    if (ev.type !== 'kantei' || ev.mode !== 'reverse_base') {
      if (state.selectedChoiceIdx === null) {
        Audio.wrong();
        showFeedback('まずお店（商品）のカードをえらんでね！', 'error');
        return;
      }
    }

    if (state.inputDigits === '') {
      Audio.wrong();
      showFeedback('テンキーで金額を入力してから「ピッ！」を押してね！', 'error');
      return;
    }

    const inputVal = parseInt(state.inputDigits, 10);
    state.attemptsThisEvent++;

    // 逆算チャレンジ判定
    if (ev.mode === 'reverse_base') {
      if (inputVal !== ev.answer) {
        Audio.wrong();
        const extra = inputVal === 960
          ? '「800円の20%増し」ではないよ！もとにする量（100%）は 800 ÷ 0.8 だよ！'
          : 'おしい！比較定規（テープ図）で「800円が80%」になっているのを見てみよう！';
        showFeedback(`❌ ${fmtYen(inputVal)} ではないみたい。${extra}`, 'error');
        recordMistake(ev.itemName, '定価の逆算', ev.tip);
        return;
      }
      Audio.registerBeep();
      setTimeout(() => Audio.correct(), 120);
      const bonus = ev.bonus;
      state.playerBudget += bonus;
      state.playerBonus += bonus;

      const rivalWin = Math.random() >= state.rival.mistakeChance[state.stage.id];
      if (rivalWin) {
        state.rivalBudget += bonus;
        state.rivalBonus += bonus;
        setRivalHud('happy', state.rival.lines.kanteiWin);
      } else {
        setRivalHud('shock', state.rival.lines.kanteiLose);
      }

      state.receipt.push({
        type: 'kantei',
        title: ev.title,
        item: ev.itemName,
        shop: '逆算チャレンジ',
        paid: 0,
        bonus,
        saved: 0,
        note: '大正解！'
      });

      openStepResultModal({
        title: '🎉 鑑定大成功！',
        badge: `ボーナス +${fmtYen(bonus)}`,
        badgeKind: 'good',
        summary: `正解は <strong>${fmtYen(ev.answer)}</strong>！もとにする量（100%）をバッチリ見抜いたね！`,
        detail: `<p class="modal-tip">${ev.tip}</p>
          <p class="rival-outcome">${state.rival.shortName}の鑑定: <strong>${rivalWin ? '成功（+' + fmtYen(bonus) + '）' : 'ハズレ（+0円）'}</strong></p>`
      });
      return;
    }

    // 通常のお買い物レース
    if (ev.type === 'race') {
      const chosen = ev.stores[state.selectedChoiceIdx];
      if (inputVal !== chosen.finalPrice) {
        Audio.wrong();
        const hintLine = state.attemptsThisEvent >= 2
          ? ' 💡ヒント: ' + chosen.hint
          : ' 「比較定規」や「ヒント」も使ってみよう！';
        showFeedback(`❌ ${fmtYen(inputVal)} ではないみたい。もう一度計算しよう！${hintLine}`, 'error');
        recordMistake(ev.itemName, ev.category === 'double_discount' ? '二重割引の計算' : '割引の計算', ev.tip);
        return;
      }

      // レジ通過！
      Audio.registerBeep();
      setTimeout(() => Audio.correct(), 120);

      const other = ev.stores.find((s) => s.id !== chosen.id);
      const diff = chosen.finalPrice - ev.minPrice; // 0なら最安!
      state.playerBudget -= chosen.finalPrice;

      // ライバルの行動
      const rivalMakesMistake = (ev.minPrice !== ev.maxPrice) && Math.random() < state.rival.mistakeChance[state.stage.id];
      const rivalStore = rivalMakesMistake
        ? ev.stores.find((s) => s.finalPrice === ev.maxPrice)
        : ev.stores.find((s) => s.finalPrice === ev.minPrice);
      state.rivalBudget -= rivalStore.finalPrice;

      if (rivalMakesMistake) {
        setRivalHud('shock', state.rival.lines.mistake);
      } else {
        setRivalHud('happy', state.rival.lines.cheaper);
      }

      if (diff > 0) {
        recordMistake(ev.itemName, 'お店えらび（実額比較）', ev.tip);
      }

      state.receipt.push({
        type: 'race',
        item: ev.itemName,
        shop: chosen.id + '店',
        tag: chosen.displayTag,
        basePrice: chosen.basePrice,
        paid: chosen.finalPrice,
        saved: chosen.basePrice - chosen.finalPrice,
        missed: diff,
        rivalPaid: rivalStore.finalPrice
      });

      const isTie = ev.minPrice === ev.maxPrice;
      const resultBadge = isTie
        ? 'どちらも同じねだん！'
        : diff === 0
          ? `大正解！${fmtYen(ev.maxPrice - ev.minPrice)}お得！`
          : `おしい！${fmtYen(diff)}高かったよ`;

      openStepResultModal({
        title: `レジ通過！ピッ！ ${fmtYen(chosen.finalPrice)}`,
        badge: resultBadge,
        badgeKind: diff === 0 ? 'good' : 'warn',
        summary: `あなたの買い物: <strong>${chosen.id}店（${fmtYen(chosen.finalPrice)}）</strong><br>` +
          `もう一方の店: <strong>${other.id}店（${fmtYen(other.finalPrice)}）</strong>`,
        detail: `<p class="modal-tip">${ev.tip}</p>
          <p class="rival-outcome">${state.rival.shortName}は <strong>${rivalStore.id}店（${fmtYen(rivalStore.finalPrice)}）</strong> で購入！</p>`
      });
      return;
    }

    // 通常のお買い物鑑定団
    if (ev.type === 'kantei') {
      const chosen = ev.options[state.selectedChoiceIdx];
      if (inputVal !== chosen.finalPrice) {
        Audio.wrong();
        const hintLine = state.attemptsThisEvent >= 2 ? ' 💡' + chosen.hint : '';
        showFeedback(`❌ ${chosen.label} のねだんは ${fmtYen(inputVal)} ではないみたい。計算し直そう！${hintLine}`, 'error');
        recordMistake(ev.itemName, '鑑定団の計算', ev.tip);
        return;
      }

      if (chosen.finalPrice !== ev.minPrice) {
        Audio.wrong();
        showFeedback(`⚠️ 計算はバッチリ ${fmtYen(chosen.finalPrice)}！でも、もっと安い商品があるよ！ほかの候補も比べてみてね。`, 'hint');
        recordMistake(ev.itemName, '基準の違い（鑑定団）', ev.tip);
        return;
      }

      // 鑑定団クリア！
      Audio.registerBeep();
      setTimeout(() => Audio.coin(), 120);
      const bonus = ev.bonus;
      state.playerBudget += bonus;
      state.playerBonus += bonus;

      const rivalWin = Math.random() >= state.rival.mistakeChance[state.stage.id];
      if (rivalWin) {
        state.rivalBudget += bonus;
        state.rivalBonus += bonus;
        setRivalHud('happy', state.rival.lines.kanteiWin);
      } else {
        setRivalHud('shock', state.rival.lines.kanteiLose);
      }

      state.receipt.push({
        type: 'kantei',
        title: ev.title,
        item: ev.itemName,
        shop: chosen.label,
        paid: 0,
        bonus,
        saved: 0,
        note: `最安 ${fmtYen(chosen.finalPrice)} を見抜いた！`
      });

      const listHtml = ev.options.map((o) =>
        `<li>${o.label}: ${o.displaySub} ${o.displayTag} → <strong>${fmtYen(o.finalPrice)}</strong>${o.finalPrice === ev.minPrice ? ' ★最安' : ''}</li>`
      ).join('');

      openStepResultModal({
        title: '🏆 鑑定大成功！',
        badge: `ボーナスクーポン +${fmtYen(bonus)}！`,
        badgeKind: 'good',
        summary: `見事、最安の <strong>${chosen.label}（${fmtYen(chosen.finalPrice)}）</strong> を見抜いたよ！`,
        detail: `<ul class="kantei-breakdown">${listHtml}</ul>
          <p class="modal-tip">${ev.tip}</p>
          <p class="rival-outcome">${state.rival.shortName}の鑑定: <strong>${rivalWin ? '成功（+' + fmtYen(bonus) + '）' : 'ハズレ（+0円）'}</strong></p>`
      });
    }
  }

  function recordMistake(itemName, categoryLabel, tip) {
    if (state.mistakes.some((m) => m.itemName === itemName && m.categoryLabel === categoryLabel)) return;
    state.mistakes.push({ itemName, categoryLabel, tip });
  }

  function openStepResultModal({ title, badge, badgeKind, summary, detail }) {
    $('stepResultTitle').textContent = title;
    $('stepResultBody').innerHTML = `
      <div class="step-badge ${badgeKind}">${badge}</div>
      <div class="step-summary">${summary}</div>
      ${detail}
    `;
    const isLast = state.eventIndex >= state.stage.events.length - 1;
    $('btnNextEvent').textContent = isLast ? '🧾 お会計・結果を見る →' : 'つぎの買い物へ →';
    openModal('modalStepResult');
    updateHud();
  }

  function goNextEvent() {
    closeModal('modalStepResult');
    Audio.click();
    state.eventIndex++;
    if (state.eventIndex >= state.stage.events.length) {
      showResultScreen();
    } else {
      renderCurrentEvent();
    }
  }

  /* --------------------------------------------------
   * リザルト画面（レシート風UI）
   * -------------------------------------------------- */
  function showResultScreen() {
    showScreen('screenResult');
    const diff = state.playerBudget - state.rivalBudget;
    let headline = '';
    let bannerClass = '';
    let rivalLine = '';

    if (diff > 0) {
      headline = `🏆 あなたの勝利！（+${fmtYen(diff)} リード）`;
      bannerClass = 'win';
      rivalLine = state.rival.lines.playerWin;
      Audio.win();
    } else if (diff < 0) {
      headline = `😭 おしい！${state.rival.shortName}の勝ち（${fmtYen(-diff)} 差）`;
      bannerClass = 'lose';
      rivalLine = state.rival.lines.playerLose;
      Audio.lose();
    } else {
      headline = '🤝 なんとピタリ引き分け！';
      bannerClass = 'draw';
      rivalLine = state.rival.lines.draw;
      Audio.win();
    }

    $('resultBanner').className = 'result-banner ' + bannerClass;
    $('resultBanner').innerHTML = `
      <div class="result-headline">${headline}</div>
      <div class="result-rival-say">
        <div class="result-rival-face">${Art.getRivalAvatar(state.rival.id, diff > 0 ? 'shock' : 'happy')}</div>
        <div class="result-rival-text">${state.rival.shortName}「${rivalLine}」</div>
      </div>
    `;

    $('resultScoreboard').innerHTML = `
      <div class="score-box player">
        <div class="score-label">あなたのおつり</div>
        <div class="score-money">${fmtYen(state.playerBudget)}</div>
        <div class="score-sub">ボーナス +${fmtYen(state.playerBonus)}</div>
      </div>
      <div class="score-vs">VS</div>
      <div class="score-box rival">
        <div class="score-label">${state.rival.shortName}のおつり</div>
        <div class="score-money">${fmtYen(state.rivalBudget)}</div>
        <div class="score-sub">ボーナス +${fmtYen(state.rivalBonus)}</div>
      </div>
    `;

    const now = new Date();
    const dateStr = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    $('receiptMeta').textContent = `${state.stage.name} / ${dateStr}`;

    const totalPaid = state.receipt.reduce((acc, r) => acc + (r.paid || 0), 0);
    const totalSaved = state.receipt.reduce((acc, r) => acc + (r.saved || 0), 0);

    $('receiptList').innerHTML = state.receipt.map((r) => {
      if (r.type === 'kantei') {
        return `<div class="receipt-row bonus">
          <div class="rr-left">
            <div class="rr-name">★ ${r.item}（${r.shop}）</div>
            <div class="rr-sub">${r.note}</div>
          </div>
          <div class="rr-right">+${fmtYen(r.bonus)}</div>
        </div>`;
      }
      return `<div class="receipt-row">
        <div class="rr-left">
          <div class="rr-name">${r.item}</div>
          <div class="rr-sub">${r.shop} / ${r.tag}${r.missed > 0 ? ` <span class="missed-tag">(−${r.missed}円おしい)</span>` : ' <span class="best-tag">★最安</span>'}</div>
        </div>
        <div class="rr-right">−${fmtYen(r.paid)}</div>
      </div>`;
    }).join('');

    $('receiptTotal').innerHTML = `
      <div class="rt-row"><span>はじめの予算</span><span>${fmtYen(state.stage.budget)}</span></div>
      <div class="rt-row"><span>お買い物合計</span><span>−${fmtYen(totalPaid)}</span></div>
      <div class="rt-row"><span>鑑定団ボーナス</span><span>+${fmtYen(state.playerBonus)}</span></div>
      <div class="rt-row total"><span>のこりのお金</span><span>${fmtYen(state.playerBudget)}</span></div>
      <div class="rt-saved">定価より合計 <strong>${fmtYen(totalSaved)}</strong> お得に買ったよ！</div>
    `;

    if (state.mistakes.length === 0) {
      $('resultAdvice').innerHTML = `
        <div class="advice-title">✨ 完璧なお買い物マスター！</div>
        <p>計算ミスもお店えらびのミスもゼロ！つぎは上のコースや強敵オジサマにも挑戦してみよう！</p>
      `;
    } else {
      const top = state.mistakes.slice(0, 3);
      $('resultAdvice').innerHTML = `
        <div class="advice-title">📝 ワンポイント振り返り</div>
        <ul>${top.map((m) => `<li><strong>${m.itemName}（${m.categoryLabel}）</strong>: ${m.tip}</li>`).join('')}</ul>
      `;
    }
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

    // iOS SafariなどFullscreen API非対応環境はホーム画面追加ガイドを表示
    if (!canFs || (isIOS() && !isStandalone() && !fsEl)) {
      openModal('modalFullscreenGuide');
      return;
    }

    if (fsEl) {
      (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc).catch(() => {});
    } else {
      (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch(() => {
        openModal('modalFullscreenGuide');
      });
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
      if (!state.deferredInstallPrompt) {
        openModal('modalFullscreenGuide');
        return;
      }
      state.deferredInstallPrompt.prompt();
      try {
        await state.deferredInstallPrompt.userChoice;
      } catch (_) {}
      state.deferredInstallPrompt = null;
      btn.classList.add('hidden');
    });
  }

  /* --------------------------------------------------
   * 初期化
   * -------------------------------------------------- */
  function bindEvents() {
    $('btnStartGame').addEventListener('click', startGame);
    $('brandMini').addEventListener('click', () => {
      Audio.click();
      showScreen('screenTitle');
    });
    $('btnSound').addEventListener('click', () => {
      const on = Audio.toggle();
      $('btnSound').textContent = on ? '🔊' : '🔇';
      $('btnSound').title = on ? '効果音 ON' : '効果音 OFF';
    });
    $('btnQR').addEventListener('click', openQR);
    $('btnQrUpdate').addEventListener('click', () => {
      Audio.click();
      renderQR($('qrUrlInput').value);
    });
    $('qrUrlInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        renderQR($('qrUrlInput').value);
      }
    });
    $('btnFullscreen').addEventListener('click', toggleFullscreen);
    $('btnCopyright').addEventListener('click', () => {
      Audio.click();
      openModal('modalInfo');
    });
    $('btnIosGuideOpen').addEventListener('click', () => {
      Audio.click();
      closeModal('modalInfo');
      openModal('modalFullscreenGuide');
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
    $('btnRetry').addEventListener('click', startGame);
    $('btnBackTitle').addEventListener('click', () => {
      Audio.click();
      showScreen('screenTitle');
    });

    // テンキー
    $('numpad').querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', () => handleKey(btn.dataset.key));
    });

    // PCキーボード操作
    document.addEventListener('keydown', (e) => {
      if (!$('screenGame').classList.contains('active')) return;
      if (!$('modalRuler').classList.contains('hidden')) return;
      if (!$('modalQR').classList.contains('hidden')) return;
      if (!$('modalInfo').classList.contains('hidden')) return;
      if (!$('modalStepResult').classList.contains('hidden')) {
        if (e.key === 'Enter') goNextEvent();
        return;
      }
      if (e.key >= '0' && e.key <= '9') {
        handleKey(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKey('back');
      } else if (e.key === 'Escape' || e.key === 'c' || e.key === 'C') {
        handleKey('clear');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleKey('enter');
      }
    });

    // モーダル閉じるボタン・背景タップ
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Audio.click();
        closeModal(btn.dataset.close);
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop && backdrop.id !== 'modalStepResult') {
          closeModal(backdrop.id);
        }
      });
    });
  }

  function init() {
    $('appVersionText').textContent = APP_VERSION;
    installTouchGuards();
    initServiceWorker();
    setupInstallPrompt();
    renderTitleSelectors();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
