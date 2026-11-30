(function (global) {
  'use strict';

  var STORAGE_STARS_KEY = '1nen_dousa_stars_v1';

  var state = {
    missionIndex: 0,
    sequence: [],       // array of card ids
    isRunning: false,
    runTimer: null,
    stepCursor: 0,      // used for 1-by-1 stepping
    stepDoneSet: {},
    stepFailed: false,
    hintCardId: null,
    hintTimer: null,
    clearedMissions: {}
  };

  var els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function loadClearedStars() {
    try {
      var raw = global.localStorage.getItem(STORAGE_STARS_KEY);
      if (raw) {
        state.clearedMissions = JSON.parse(raw) || {};
      }
    } catch (e) {
      state.clearedMissions = {};
    }
  }

  function saveClearedStars() {
    try {
      global.localStorage.setItem(STORAGE_STARS_KEY, JSON.stringify(state.clearedMissions));
    } catch (e) {}
  }

  function getCurrentMission() {
    return global.AppMissions[state.missionIndex];
  }

  function getCardById(mission, cardId) {
    for (var i = 0; i < mission.cards.length; i++) {
      if (mission.cards[i].id === cardId) return mission.cards[i];
    }
    return null;
  }

  function stopExecution() {
    if (state.runTimer) {
      clearTimeout(state.runTimer);
      state.runTimer = null;
    }
    state.isRunning = false;
    updateControlButtons();
  }

  function resetStageVisual(keepSequence) {
    stopExecution();
    if (!keepSequence) {
      state.sequence = [];
    }
    state.stepCursor = 0;
    state.stepDoneSet = {};
    state.stepFailed = false;
    clearHint();

    var mission = getCurrentMission();
    setSpeech(mission.initialSpeech, '');
    renderRobot(mission.initialPose);
    els.stepIndicator.textContent = 'じゅんびちゅう';
    renderProgramList();
    renderPalette();
    updateControlButtons();
  }

  function setSpeech(text, mode) {
    els.speechText.textContent = text;
    els.speechBubble.classList.remove('is-error', 'is-success');
    if (mode === 'error') els.speechBubble.classList.add('is-error');
    if (mode === 'success') els.speechBubble.classList.add('is-success');
  }

  function renderRobot(animState) {
    var mission = getCurrentMission();
    els.robotStage.innerHTML = global.AppRobotSvg.renderPose(mission.id, animState, mission.stageTheme);
  }

  function renderMissionTabs() {
    var html = '';
    global.AppMissions.forEach(function (m, idx) {
      var active = idx === state.missionIndex ? ' is-active' : '';
      var star = state.clearedMissions[m.id] ? '<span class="tab-star">⭐</span>' : '';
      html +=
        '<button type="button" class="mission-tab' + active + '" data-mission-idx="' + idx + '">' +
          '<span>' + m.icon + '</span>' +
          '<span>' + m.shortTitle + '</span>' +
          star +
        '</button>';
    });
    els.missionTabs.innerHTML = html;
  }

  function renderPalette() {
    var mission = getCurrentMission();
    var usedMap = {};
    state.sequence.forEach(function (id) {
      usedMap[id] = true;
    });

    var order = mission.shuffleOrder || mission.cards.map(function (c) { return c.id; });
    var html = '';
    order.forEach(function (cardId) {
      var card = getCardById(mission, cardId);
      if (!card) return;
      var isUsed = !!usedMap[card.id];
      var isHinted = state.hintCardId === card.id && !isUsed;
      html +=
        '<button type="button" class="palette-card' +
        (isUsed ? ' is-used' : '') +
        (isHinted ? ' is-hinted' : '') +
        '" data-card-id="' + card.id + '" style="border-left-color:' + card.color + ';" ' +
        (state.isRunning ? 'disabled' : '') + '>' +
          '<span class="card-icon">' + card.icon + '</span>' +
          '<span class="card-label">' + card.label + '</span>' +
          (isUsed ? '<span class="card-used-tag">✓ つかった</span>' : '') +
        '</button>';
    });
    els.cardPalette.innerHTML = html;
  }

  function renderProgramList(activeIdx, statusMap) {
    var mission = getCurrentMission();
    var total = mission.correctOrder.length;
    var html = '';

    for (var i = 0; i < total; i++) {
      var cardId = state.sequence[i];
      var card = cardId ? getCardById(mission, cardId) : null;
      var slotStatus = (statusMap && statusMap[i]) || '';
      var runningClass = activeIdx === i ? ' is-running' : '';
      var statusClass = slotStatus ? ' is-' + slotStatus : '';

      if (i > 0) {
        html += '<div class="slot-arrow" aria-hidden="true">↓</div>';
      }

      html += '<div class="program-slot-wrap">';
      if (card) {
        var disableUp = i === 0 || state.isRunning ? 'disabled' : '';
        var disableDown = i >= state.sequence.length - 1 || state.isRunning ? 'disabled' : '';
        var disableRemove = state.isRunning ? 'disabled' : '';
        html +=
          '<div class="program-slot is-filled' + runningClass + statusClass + '" style="border-left: 6px solid ' + card.color + ';">' +
            '<span class="slot-num">' + (i + 1) + '</span>' +
            '<span class="slot-icon">' + card.icon + '</span>' +
            '<span class="slot-label">' + card.label + '</span>' +
            '<div class="slot-controls">' +
              '<button type="button" class="slot-ctrl-btn" data-action="up" data-idx="' + i + '" ' + disableUp + ' aria-label="うえへ">▲</button>' +
              '<button type="button" class="slot-ctrl-btn" data-action="down" data-idx="' + i + '" ' + disableDown + ' aria-label="したへ">▼</button>' +
              '<button type="button" class="slot-ctrl-btn slot-ctrl-remove" data-action="remove" data-idx="' + i + '" ' + disableRemove + ' aria-label="はずす">✕</button>' +
            '</div>' +
          '</div>';
      } else {
        html +=
          '<div class="program-slot">' +
            '<span class="slot-num">' + (i + 1) + '</span>' +
            '<span class="slot-empty-text">カードを えらんでね</span>' +
          '</div>';
      }
      html += '</div>';
    }

    els.programList.innerHTML = html;
  }

  function updateControlButtons() {
    var mission = getCurrentMission();
    var hasCards = state.sequence.length > 0;
    els.btnRun.disabled = state.isRunning || !hasCards;
    els.btnStep.disabled = state.isRunning || !hasCards;
    els.btnDemo.disabled = state.isRunning;
    els.btnUndo.disabled = state.isRunning || !hasCards;
    els.btnClear.disabled = state.isRunning || !hasCards;
    els.btnHint.disabled = state.isRunning || state.sequence.length >= mission.correctOrder.length;
    els.clearStamp.classList.toggle('hidden', !state.clearedMissions[mission.id]);
  }

  function selectMission(index) {
    state.missionIndex = index;
    var mission = getCurrentMission();
    els.missionBadge.textContent = mission.badge;
    els.missionPrompt.textContent = mission.prompt;
    renderMissionTabs();
    resetStageVisual(false);
  }

  function addCard(cardId) {
    if (state.isRunning) return;
    var mission = getCurrentMission();
    if (state.sequence.indexOf(cardId) !== -1) {
      // すでに使われているカードをタップした場合は音を鳴らさず優しく知らせる
      setSpeech('その カードは もう みぎに はいっているよ！', '');
      return;
    }
    if (state.sequence.length >= mission.correctOrder.length) return;

    state.sequence.push(cardId);
    state.stepCursor = 0;
    state.stepDoneSet = {};
    state.stepFailed = false;
    clearHint();
    global.AppSound.playPop();

    setSpeech('いいね！ つぎは どれかな？', '');
    renderRobot(mission.initialPose);
    renderPalette();
    renderProgramList();
    updateControlButtons();
  }

  function moveCard(idx, delta) {
    if (state.isRunning) return;
    var target = idx + delta;
    if (target < 0 || target >= state.sequence.length) return;
    var tmp = state.sequence[idx];
    state.sequence[idx] = state.sequence[target];
    state.sequence[target] = tmp;
    state.stepCursor = 0;
    state.stepDoneSet = {};
    state.stepFailed = false;
    global.AppSound.playPop();
    renderProgramList();
    updateControlButtons();
  }

  function removeCardAt(idx) {
    if (state.isRunning) return;
    state.sequence.splice(idx, 1);
    state.stepCursor = 0;
    state.stepDoneSet = {};
    state.stepFailed = false;
    global.AppSound.playRemove();
    renderPalette();
    renderProgramList();
    updateControlButtons();
  }

  function undoCard() {
    if (state.isRunning || state.sequence.length === 0) return;
    state.sequence.pop();
    state.stepCursor = 0;
    state.stepDoneSet = {};
    state.stepFailed = false;
    global.AppSound.playRemove();
    renderPalette();
    renderProgramList();
    updateControlButtons();
  }

  function clearAllCards() {
    if (state.isRunning) return;
    global.AppSound.playRemove();
    resetStageVisual(false);
  }

  function clearHint() {
    state.hintCardId = null;
    if (state.hintTimer) {
      clearTimeout(state.hintTimer);
      state.hintTimer = null;
    }
  }

  function showHint() {
    if (state.isRunning) return;
    var mission = getCurrentMission();
    // 現在の先頭からどこまで正解と合っているか確認し、次の正解カードを光らせる
    var nextExpected = null;
    for (var i = 0; i < mission.correctOrder.length; i++) {
      var expectedId = mission.correctOrder[i];
      if (state.sequence[i] !== expectedId) {
        if (state.sequence.indexOf(expectedId) === -1) {
          nextExpected = expectedId;
        } else {
          setSpeech((i + 1) + 'ばんめの じゅんばんを いれかえて みよう！', '');
          global.AppSound.playHint();
          return;
        }
        break;
      }
    }
    if (!nextExpected) return;

    state.hintCardId = nextExpected;
    global.AppSound.playHint();
    var card = getCardById(mission, nextExpected);
    setSpeech('ヒント！「' + card.label + '」が つぎ かも！', '');
    renderPalette();

    if (state.hintTimer) clearTimeout(state.hintTimer);
    state.hintTimer = setTimeout(function () {
      state.hintCardId = null;
      renderPalette();
    }, 3200);
  }

  function finishSuccess(isDemo) {
    var mission = getCurrentMission();
    stopExecution();
    renderRobot('success');
    setSpeech(mission.successMessage, 'success');
    els.stepIndicator.textContent = 'ぜんぶ できた！';
    global.AppSound.playSuccess();

    if (!isDemo) {
      state.clearedMissions[mission.id] = true;
      saveClearedStars();
      renderMissionTabs();
      updateControlButtons();

      els.celebrateMsg.textContent = mission.successMessage;
      var hasNext = state.missionIndex < global.AppMissions.length - 1;
      els.btnCelebrateNext.style.display = hasNext ? 'inline-flex' : 'none';
      els.celebrateModal.classList.remove('hidden');
    }
  }

  function executeSingleStepAt(idx, statusMap, doneSet) {
    var mission = getCurrentMission();
    var cardId = state.sequence[idx];
    var card = getCardById(mission, cardId);
    var check = mission.validateStep(cardId, doneSet);

    els.stepIndicator.textContent = 'いま ' + (idx + 1) + ' / ' + mission.correctOrder.length + ' ばんめ';

    if (!check.ok) {
      statusMap[idx] = 'error';
      renderProgramList(idx, statusMap);
      renderRobot(check.anim || 'error-confused');
      setSpeech(check.msg, 'error');
      global.AppSound.playError();
      return { ok: false };
    }

    doneSet[cardId] = true;
    statusMap[idx] = 'done';
    renderProgramList(idx, statusMap);
    renderRobot(card.anim);
    setSpeech(card.speech, '');
    global.AppSound.playStep(idx);
    return { ok: true };
  }

  function runSequence(isDemo) {
    if (state.isRunning) return;
    var mission = getCurrentMission();

    if (isDemo) {
      state.sequence = mission.correctOrder.slice();
      renderPalette();
      renderProgramList();
    }

    if (state.sequence.length === 0) return;

    state.isRunning = true;
    state.stepCursor = 0;
    state.stepDoneSet = {};
    state.stepFailed = false;
    clearHint();
    updateControlButtons();
    renderPalette();

    var statusMap = {};
    var doneSet = {};
    var idx = 0;

    function tick() {
      if (!state.isRunning) return;
      if (idx >= state.sequence.length) {
        if (state.sequence.length === mission.correctOrder.length) {
          finishSuccess(isDemo);
        } else {
          stopExecution();
          setSpeech('ここまでは ばっちり！ でも まだ おわって いないみたい。つぎの カードも いれてみよう！', '');
          els.stepIndicator.textContent = state.sequence.length + ' / ' + mission.correctOrder.length + ' まで できたよ';
        }
        return;
      }

      var res = executeSingleStepAt(idx, statusMap, doneSet);
      if (!res.ok) {
        stopExecution();
        renderPalette();
        return;
      }

      idx += 1;
      state.runTimer = setTimeout(tick, 1350);
    }

    tick();
  }

  function stepOnce() {
    if (state.isRunning) return;
    var mission = getCurrentMission();
    if (state.sequence.length === 0) return;

    if (state.stepFailed || state.stepCursor >= state.sequence.length) {
      state.stepCursor = 0;
      state.stepDoneSet = {};
      state.stepFailed = false;
    }

    var statusMap = {};
    for (var i = 0; i < state.stepCursor; i++) {
      statusMap[i] = 'done';
    }

    var res = executeSingleStepAt(state.stepCursor, statusMap, state.stepDoneSet);
    if (!res.ok) {
      state.stepFailed = true;
      return;
    }

    state.stepCursor += 1;
    if (state.stepCursor === mission.correctOrder.length) {
      setTimeout(function () {
        finishSuccess(false);
      }, 650);
    }
  }

  function toggleSound() {
    global.AppSound.enabled = !global.AppSound.enabled;
    els.soundIcon.textContent = global.AppSound.enabled ? '🔊' : '🔇';
    els.soundLabel.textContent = global.AppSound.enabled ? 'おと オン' : 'おと オフ';
    els.btnSound.setAttribute('aria-pressed', String(global.AppSound.enabled));
    if (global.AppSound.enabled) {
      global.AppSound.playPop();
    }
  }

  function updateOrientationState() {
    var isPortrait = global.innerHeight > global.innerWidth;
    document.body.classList.toggle('is-portrait', isPortrait);
  }

  function setupTouchGuards() {
    // iPad Safari ピンチイン・アウト、スクロール防止
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (evtName) {
      document.addEventListener(evtName, function (e) {
        e.preventDefault();
      }, { passive: false });
    });

    document.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
      }
    }, { passive: false });

    document.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      // ヘルプモーダル内のスクロール領域のみ許可し、画面全体のドラッグスクロールを完全に止める
      var target = e.target;
      while (target && target !== document) {
        if (target.getAttribute && target.getAttribute('data-allow-scroll') === 'true') {
          return;
        }
        target = target.parentNode;
      }
      e.preventDefault();
    }, { passive: false });

    global.addEventListener('resize', updateOrientationState);
    global.addEventListener('orientationchange', updateOrientationState);
  }

  function bindEvents() {
    els.missionTabs.addEventListener('click', function (e) {
      var btn = e.target.closest('.mission-tab');
      if (!btn) return;
      var idx = Number(btn.getAttribute('data-mission-idx'));
      global.AppSound.playPop();
      selectMission(idx);
    });

    els.cardPalette.addEventListener('click', function (e) {
      var cardBtn = e.target.closest('.palette-card');
      if (!cardBtn) return;
      addCard(cardBtn.getAttribute('data-card-id'));
    });

    els.programList.addEventListener('click', function (e) {
      var ctrl = e.target.closest('.slot-ctrl-btn');
      if (!ctrl) return;
      var idx = Number(ctrl.getAttribute('data-idx'));
      var action = ctrl.getAttribute('data-action');
      if (action === 'up') moveCard(idx, -1);
      if (action === 'down') moveCard(idx, 1);
      if (action === 'remove') removeCardAt(idx);
    });

    els.btnRun.addEventListener('click', function () { runSequence(false); });
    els.btnStep.addEventListener('click', stepOnce);
    els.btnDemo.addEventListener('click', function () { runSequence(true); });
    els.btnResetStage.addEventListener('click', function () {
      global.AppSound.playRemove();
      resetStageVisual(true);
    });

    els.btnUndo.addEventListener('click', undoCard);
    els.btnClear.addEventListener('click', clearAllCards);
    els.btnHint.addEventListener('click', showHint);
    els.btnSound.addEventListener('click', toggleSound);

    els.btnCelebrateReplay.addEventListener('click', function () {
      els.celebrateModal.classList.add('hidden');
      resetStageVisual(true);
    });

    els.btnCelebrateNext.addEventListener('click', function () {
      els.celebrateModal.classList.add('hidden');
      if (state.missionIndex < global.AppMissions.length - 1) {
        selectMission(state.missionIndex + 1);
      }
    });

    els.btnHelp.addEventListener('click', function () {
      global.AppSound.playPop();
      els.helpModal.classList.remove('hidden');
    });

    els.btnHelpClose.addEventListener('click', function () {
      els.helpModal.classList.add('hidden');
    });

    els.helpModal.addEventListener('click', function (e) {
      if (e.target === els.helpModal) {
        els.helpModal.classList.add('hidden');
      }
    });

    els.btnForceRefresh.addEventListener('click', function () {
      if (global.AppCache && typeof global.AppCache.forceHardRefresh === 'function') {
        global.AppCache.forceHardRefresh();
      } else {
        global.location.reload();
      }
    });

    els.btnResetStars.addEventListener('click', function () {
      state.clearedMissions = {};
      saveClearedStars();
      renderMissionTabs();
      updateControlButtons();
      global.AppSound.playRemove();
      els.helpModal.classList.add('hidden');
    });
  }

  function init() {
    els = {
      missionTabs: $('mission-tabs'),
      missionBadge: $('mission-badge'),
      missionPrompt: $('mission-prompt'),
      speechBubble: $('speech-bubble'),
      speechText: $('speech-text'),
      robotStage: $('robot-stage'),
      stepIndicator: $('step-indicator'),
      clearStamp: $('clear-stamp'),
      cardPalette: $('card-palette'),
      programList: $('program-list'),
      btnRun: $('btn-run'),
      btnStep: $('btn-step'),
      btnDemo: $('btn-demo'),
      btnResetStage: $('btn-reset-stage'),
      btnUndo: $('btn-undo'),
      btnClear: $('btn-clear'),
      btnHint: $('btn-hint'),
      btnSound: $('btn-sound'),
      soundIcon: $('sound-icon'),
      soundLabel: $('sound-label'),
      btnHelp: $('btn-help'),
      helpModal: $('help-modal'),
      btnHelpClose: $('btn-help-close'),
      btnForceRefresh: $('btn-force-refresh'),
      btnResetStars: $('btn-reset-stars'),
      appVersionLabel: $('app-version-label'),
      celebrateModal: $('celebrate-modal'),
      celebrateMsg: $('celebrate-msg'),
      btnCelebrateReplay: $('btn-celebrate-replay'),
      btnCelebrateNext: $('btn-celebrate-next')
    };

    if (els.appVersionLabel && global.AppCache) {
      els.appVersionLabel.textContent = 'ver ' + global.AppCache.version;
    }

    loadClearedStars();
    setupTouchGuards();
    updateOrientationState();
    bindEvents();
    selectMission(0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
