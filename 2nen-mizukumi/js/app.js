/**
 * app.js
 * UI構築、タッチ/ポインタードラッグ＆タップ操作、問題切り替え、進捗管理
 */
(function (global) {
  "use strict";

  var PROGRESS_STORAGE_KEY = "robo_cleared_problems_v1";

  var state = {
    currentProblemIndex: 0,
    slots: {
      repeatCount: null,
      repeatAction: null,
      toolCard: null,
      step1Action: null,
      step2Action: null
    },
    selectedCardId: null,
    selectedSlotKey: null,
    clearedIds: {},
    drag: null
  };

  var renderer = null;
  var engine = null;

  // DOM 参照
  var dom = {};

  function cacheDom() {
    dom.headerBadge = document.getElementById("header-problem-badge");
    dom.headerName = document.getElementById("header-problem-name");
    dom.btnProblemSelect = document.getElementById("btn-problem-select");
    dom.btnHint = document.getElementById("btn-hint");
    dom.speedBtns = document.querySelectorAll(".speed-btn");

    dom.missionTag = document.getElementById("mission-tag");
    dom.missionGoalChip = document.getElementById("mission-goal-chip");
    dom.missionText = document.getElementById("mission-text");
    dom.sampleFlowchart = document.getElementById("sample-flowchart");
    dom.sampleNote = document.getElementById("sample-note");

    dom.cardsTray = document.getElementById("cards-tray");
    dom.studentFlowchart = document.getElementById("student-flowchart");
    dom.loopStatusPill = document.getElementById("loop-status-pill");

    dom.btnRun = document.getElementById("btn-run");
    dom.btnRunLabel = document.getElementById("btn-run-label");
    dom.btnResetSim = document.getElementById("btn-reset-sim");
    dom.btnClearCards = document.getElementById("btn-clear-cards");

    dom.meterCurrent = document.getElementById("meter-current");
    dom.meterTarget = document.getElementById("meter-target");
    dom.robotSpeech = document.getElementById("robot-speech");
    dom.resultBanner = document.getElementById("result-banner");
    dom.resultIcon = document.getElementById("result-icon");
    dom.resultTitle = document.getElementById("result-title");
    dom.resultDesc = document.getElementById("result-desc");
    dom.btnNextProblem = document.getElementById("btn-next-problem");
    dom.summaryText = document.getElementById("summary-text");

    dom.modalProblems = document.getElementById("modal-problems");
    dom.problemList = document.getElementById("problem-list");
    dom.btnCloseProblems = document.getElementById("btn-close-problems");
    dom.btnClearProgress = document.getElementById("btn-clear-progress");

    dom.modalHint = document.getElementById("modal-hint");
    dom.hintContent = document.getElementById("hint-content");
    dom.btnCloseHint = document.getElementById("btn-close-hint");
    dom.btnOkHint = document.getElementById("btn-ok-hint");

    dom.dragGhost = document.getElementById("drag-ghost");
  }

  function loadProgress() {
    try {
      var raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (raw) {
        state.clearedIds = JSON.parse(raw) || {};
      }
    } catch (e) {
      state.clearedIds = {};
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state.clearedIds));
    } catch (e) {}
  }

  function getCurrentProblem() {
    return global.ROBO_PROBLEMS.list[state.currentProblemIndex];
  }

  function getCardById(cardId) {
    var lib = global.ROBO_PROBLEMS.cardsLib;
    return lib[cardId] || null;
  }

  /**
   * 現在のスロットで使われているカードIDのセットを返す
   */
  function getUsedCardIds() {
    var used = {};
    Object.keys(state.slots).forEach(function (k) {
      if (state.slots[k]) {
        used[state.slots[k].id] = true;
      }
    });
    return used;
  }

  /**
   * 問題を読み込む
   */
  function loadProblem(index) {
    if (engine) engine.stop();
    state.currentProblemIndex = index;
    state.selectedCardId = null;
    state.selectedSlotKey = null;

    var problem = getCurrentProblem();
    var total = global.ROBO_PROBLEMS.list.length;

    // スロット初期化（少しかえてみよう問題の場合は初期カードを入れる）
    if (problem.initialSlots) {
      state.slots = {
        repeatCount: problem.initialSlots.repeatCount || null,
        repeatAction: problem.initialSlots.repeatAction || null,
        toolCard: problem.initialSlots.toolCard || null,
        step1Action: problem.initialSlots.step1Action || null,
        step2Action: problem.initialSlots.step2Action || null
      };
    } else {
      state.slots = {
        repeatCount: null,
        repeatAction: null,
        toolCard: null,
        step1Action: null,
        step2Action: null
      };
    }

    // ヘッダー更新
    dom.headerBadge.textContent = "もんだい " + problem.number + " / " + total;
    dom.headerName.textContent = problem.title;

    // 左カラム更新
    dom.missionTag.textContent = problem.tag;
    dom.missionTag.className = "mission-tag tag-" + (problem.tagColor || "blue");
    dom.missionGoalChip.textContent = "めあて：" + problem.goalText;
    dom.missionText.innerHTML = problem.missionHtml;
    dom.sampleNote.textContent = problem.sampleNote || "";

    renderSampleFlowchart(problem.sample);
    renderCardsTray();
    renderStudentFlowchart();
    resetSimulationVisuals();
  }

  /**
   * 左側のおてほんC型ブロックを描画
   */
  function renderSampleFlowchart(sample) {
    dom.sampleFlowchart.innerHTML =
      '<div class="c-block c-block-sample">' +
        '<div class="c-header">' +
          '<span class="static-chip chip-num">' + sample.repeatCount.html + '</span>' +
          '<span class="c-text"><ruby>回<rt>かい</rt></ruby></span>' +
          '<span class="static-chip chip-wide">' + sample.repeatAction.html + '</span>' +
        '</div>' +
        '<div class="c-body">' +
          '<div class="c-spine"></div>' +
          '<div class="c-steps">' +
            '<div class="step-box">' +
              '<div class="step-line">' + sample.sourcePrefix + '</div>' +
              '<div class="step-line-row">' +
                '<span class="static-chip chip-tool">' + sample.tool.html + '</span>' +
                '<span class="c-text">' + sample.toolSuffix + '</span>' +
              '</div>' +
              '<div class="step-line">' +
                '<span class="static-chip chip-wide">' + sample.step1Action.html + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="step-box">' +
              '<div class="step-line">' + sample.targetPrefix + '</div>' +
              '<div class="step-line">' +
                '<span class="static-chip chip-wide">' + sample.step2Action.html + '</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="c-bottom"></div>' +
      '</div>';
  }

  /**
   * ことばカードトレイを描画
   */
  function renderCardsTray() {
    var problem = getCurrentProblem();
    var used = getUsedCardIds();
    dom.cardsTray.innerHTML = "";

    problem.cards.forEach(function (card) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "word-card kind-" + card.kind;
      if (used[card.id]) {
        btn.classList.add("is-used");
      }
      if (state.selectedCardId === card.id) {
        btn.classList.add("is-selected");
      }
      btn.setAttribute("data-card-id", card.id);
      btn.innerHTML = card.html;

      btn.addEventListener("pointerdown", function (e) {
        onTrayCardPointerDown(e, card, btn);
      });

      dom.cardsTray.appendChild(btn);
    });
  }

  /**
   * 中央の操作用C型フローチャートを描画
   */
  function renderStudentFlowchart() {
    var problem = getCurrentProblem();
    var labels = problem.flowchartLabels;

    function slotHtml(slotKey, placeholder, isNumber) {
      var placed = state.slots[slotKey];
      var cls = "flow-slot " + (isNumber ? "slot-num" : "slot-wide");
      if (placed) cls += " is-filled kind-" + placed.kind;
      if (state.selectedSlotKey === slotKey) cls += " is-selected";
      var inner = placed
        ? '<span class="slot-card-text">' + placed.html + '</span><span class="slot-remove" aria-hidden="true">×</span>'
        : '<span class="slot-placeholder">' + placeholder + '</span>';
      return '<div class="' + cls + '" data-slot="' + slotKey + '" role="button" tabindex="0">' + inner + '</div>';
    }

    dom.studentFlowchart.innerHTML =
      '<div class="c-block c-block-student">' +
        '<div class="c-header" data-step-part="header">' +
          slotHtml("repeatCount", "？", true) +
          '<span class="c-text"><ruby>回<rt>かい</rt></ruby></span>' +
          slotHtml("repeatAction", "どうする？", false) +
        '</div>' +
        '<div class="c-body">' +
          '<div class="c-spine" data-step-part="loopback">' +
            '<span class="loop-arrow-badge" aria-hidden="true">↺</span>' +
          '</div>' +
          '<div class="c-steps">' +
            '<div class="step-box step-box-1" data-step-part="step1">' +
              '<div class="step-line">' + labels.sourcePrefix + '</div>' +
              '<div class="step-line-row">' +
                slotHtml("toolCard", labels.toolPlaceholder || "なにで？", false) +
                '<span class="c-text">' + labels.toolSuffix + '</span>' +
              '</div>' +
              '<div class="step-line">' +
                slotHtml("step1Action", "なにをする？", false) +
              '</div>' +
            '</div>' +
            '<div class="step-box step-box-2" data-step-part="step2">' +
              '<div class="step-line">' + labels.targetPrefix + '</div>' +
              '<div class="step-line">' +
                slotHtml("step2Action", "なにをする？", false) +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="c-bottom" data-step-part="loopback"></div>' +
      '</div>';

    // スロットのクリック/タップ処理
    var slotEls = dom.studentFlowchart.querySelectorAll(".flow-slot");
    slotEls.forEach(function (slotEl) {
      slotEl.addEventListener("click", function () {
        if (engine && engine.isRunning()) return;
        var key = slotEl.getAttribute("data-slot");
        onSlotTap(key);
      });
    });
  }

  /**
   * カードをスロットにセットする（重複配置時は元の場所を外す）
   */
  function assignCardToSlot(card, slotKey) {
    if (!card) return false;
    if (slotKey === "repeatCount" && card.kind !== "number") {
      showQuickTip("「回」の まえの 小さい わくには すうじ（1〜5）を いれてね！");
      return false;
    }

    // すでに別のスロットに同じカードがあれば外す
    Object.keys(state.slots).forEach(function (k) {
      if (state.slots[k] && state.slots[k].id === card.id) {
        state.slots[k] = null;
      }
    });

    state.slots[slotKey] = card;
    state.selectedCardId = null;
    state.selectedSlotKey = null;
    hideResultBanner();
    renderCardsTray();
    renderStudentFlowchart();
    return true;
  }

  function onSlotTap(slotKey) {
    if (state.selectedCardId) {
      var card = getCardById(state.selectedCardId);
      assignCardToSlot(card, slotKey);
      return;
    }

    if (state.slots[slotKey]) {
      // 既に入っているカードをタップしたら外す
      state.slots[slotKey] = null;
      state.selectedSlotKey = null;
      hideResultBanner();
      renderCardsTray();
      renderStudentFlowchart();
    } else {
      // 空スロットを選択状態にする
      state.selectedSlotKey = state.selectedSlotKey === slotKey ? null : slotKey;
      renderStudentFlowchart();
    }
  }

  /**
   * トレイ内のカードのポインター操作（ドラッグ＆タップ両対応）
   */
  function onTrayCardPointerDown(e, card, btnEl) {
    if (engine && engine.isRunning()) return;
    if (e.button !== undefined && e.button !== 0) return;

    e.preventDefault();
    var startX = e.clientX;
    var startY = e.clientY;
    var pointerId = e.pointerId;
    var dragging = false;
    var currentHoverSlot = null;

    function moveHandler(ev) {
      if (ev.pointerId !== pointerId) return;
      var dx = ev.clientX - startX;
      var dy = ev.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) > 8) {
        dragging = true;
        dom.dragGhost.innerHTML = card.html;
        dom.dragGhost.className = "drag-ghost kind-" + card.kind;
        dom.dragGhost.classList.remove("hidden");
      }
      if (dragging) {
        dom.dragGhost.style.left = ev.clientX + "px";
        dom.dragGhost.style.top = ev.clientY + "px";

        // ゴーストを一時非表示にせず pointer-events: none なのでそのまま下を検索できる
        var elem = document.elementFromPoint(ev.clientX, ev.clientY);
        var slotEl = elem && elem.closest ? elem.closest(".flow-slot") : null;
        if (currentHoverSlot && currentHoverSlot !== slotEl) {
          currentHoverSlot.classList.remove("is-drop-hover");
        }
        currentHoverSlot = slotEl;
        if (currentHoverSlot) {
          currentHoverSlot.classList.add("is-drop-hover");
        }
      }
    }

    function upHandler(ev) {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", moveHandler);
      window.removeEventListener("pointerup", upHandler);
      window.removeEventListener("pointercancel", upHandler);

      if (currentHoverSlot) {
        currentHoverSlot.classList.remove("is-drop-hover");
      }
      dom.dragGhost.classList.add("hidden");

      if (dragging) {
        if (currentHoverSlot) {
          var targetKey = currentHoverSlot.getAttribute("data-slot");
          assignCardToSlot(card, targetKey);
        }
      } else {
        // タップ判定
        onTrayCardTap(card);
      }
    }

    window.addEventListener("pointermove", moveHandler);
    window.addEventListener("pointerup", upHandler);
    window.addEventListener("pointercancel", upHandler);
  }

  function onTrayCardTap(card) {
    if (state.selectedSlotKey) {
      assignCardToSlot(card, state.selectedSlotKey);
      return;
    }
    state.selectedCardId = state.selectedCardId === card.id ? null : card.id;
    renderCardsTray();
  }

  function showQuickTip(msg) {
    dom.robotSpeech.textContent = msg;
    dom.robotSpeech.classList.add("is-alert");
    setTimeout(function () {
      dom.robotSpeech.classList.remove("is-alert");
    }, 1800);
  }

  /**
   * 実行中のステップハイライト
   */
  function highlightStep(partName, iter, total) {
    var parts = dom.studentFlowchart.querySelectorAll("[data-step-part]");
    parts.forEach(function (el) {
      el.classList.remove("is-executing");
    });

    if (!partName) {
      dom.loopStatusPill.classList.add("hidden");
      return;
    }

    if (iter && total) {
      dom.loopStatusPill.textContent = iter + "かいめ ／ " + total + "かい";
      dom.loopStatusPill.classList.remove("hidden");
    }

    var targets = dom.studentFlowchart.querySelectorAll('[data-step-part="' + partName + '"]');
    targets.forEach(function (el) {
      el.classList.add("is-executing");
    });
  }

  function highlightErrorSlots(slotKeys) {
    var allSlots = dom.studentFlowchart.querySelectorAll(".flow-slot");
    allSlots.forEach(function (el) {
      el.classList.remove("is-error");
    });
    (slotKeys || []).forEach(function (key) {
      var el = dom.studentFlowchart.querySelector('[data-slot="' + key + '"]');
      if (el) el.classList.add("is-error");
    });
  }

  function clearStepHighlights() {
    highlightStep(null);
    highlightErrorSlots([]);
  }

  function hideResultBanner() {
    dom.resultBanner.classList.add("hidden");
    dom.resultBanner.classList.remove("is-clear", "is-retry");
    dom.btnNextProblem.classList.add("hidden");
  }

  function resetSimulationVisuals() {
    var problem = getCurrentProblem();
    if (engine) engine.stop();
    clearStepHighlights();
    hideResultBanner();
    updateRunButtonState(false);

    var startAmt = problem.startAmount || 0;
    renderer.setupProblem(problem);
    updateMeter(startAmt);
    dom.robotSpeech.textContent = "めいれい書を つくって「うごかす！」を おしてね！";
    dom.summaryText.textContent = "カードを いれて「うごかす！」を おしてね。";
  }

  function updateMeter(amount) {
    var problem = getCurrentProblem();
    var fmt = global.ROBO_PROBLEMS.formatAmount;
    dom.meterCurrent.textContent = fmt(problem.theme, amount);
    dom.meterTarget.textContent = fmt(problem.theme, problem.targetTotal);
  }

  function updateRunButtonState(isRunning) {
    if (isRunning) {
      dom.btnRun.classList.add("is-running");
      dom.btnRunLabel.textContent = "とめる";
      dom.btnRun.querySelector(".btn-icon").textContent = "■";
    } else {
      dom.btnRun.classList.remove("is-running");
      dom.btnRunLabel.textContent = "うごかす！";
      dom.btnRun.querySelector(".btn-icon").textContent = "▶";
    }
  }

  function handleRunToggle() {
    if (engine.isRunning()) {
      engine.stop();
      clearStepHighlights();
      updateRunButtonState(false);
      renderer.setRobotFace("normal");
      dom.robotSpeech.textContent = "とめたよ！「はじめから」や「うごかす！」をおしてね。";
      return;
    }

    var problem = getCurrentProblem();
    clearStepHighlights();
    hideResultBanner();
    renderer.setupProblem(problem);
    updateMeter(problem.startAmount || 0);
    updateRunButtonState(true);

    engine.run(problem, state.slots).then(function () {
      updateRunButtonState(false);
    });
  }

  function showResultBanner(res) {
    dom.resultBanner.classList.remove("hidden", "is-clear", "is-retry");
    if (res.status === "clear") {
      dom.resultBanner.classList.add("is-clear");
      dom.resultIcon.textContent = "🌸";
      var problem = getCurrentProblem();
      state.clearedIds[problem.id] = true;
      saveProgress();

      var hasNext = state.currentProblemIndex < global.ROBO_PROBLEMS.list.length - 1;
      if (hasNext) {
        dom.btnNextProblem.classList.remove("hidden");
      } else {
        dom.btnNextProblem.classList.add("hidden");
      }
    } else {
      dom.resultBanner.classList.add("is-retry");
      dom.resultIcon.textContent = "💡";
      dom.btnNextProblem.classList.add("hidden");
    }
    dom.resultTitle.textContent = res.title;
    dom.resultDesc.textContent = res.desc;
  }

  /**
   * もんだい一覧モーダルを開く
   */
  function openProblemModal() {
    dom.problemList.innerHTML = "";
    global.ROBO_PROBLEMS.list.forEach(function (p, idx) {
      var item = document.createElement("button");
      item.type = "button";
      item.className = "problem-item";
      if (idx === state.currentProblemIndex) item.classList.add("is-current");
      var isCleared = !!state.clearedIds[p.id];

      item.innerHTML =
        '<div class="p-item-top">' +
          '<span class="p-num">もんだい ' + p.number + '</span>' +
          '<span class="mission-tag tag-' + p.tagColor + '">' + p.tag + '</span>' +
          (isCleared ? '<span class="p-cleared">★ クリア！</span>' : '') +
        '</div>' +
        '<div class="p-item-title">' + p.title + '</div>' +
        '<div class="p-item-goal">めあて：' + p.goalText + '</div>';

      item.addEventListener("click", function () {
        closeProblemModal();
        loadProblem(idx);
      });
      dom.problemList.appendChild(item);
    });
    dom.modalProblems.classList.remove("hidden");
  }

  function closeProblemModal() {
    dom.modalProblems.classList.add("hidden");
  }

  function openHintModal() {
    var problem = getCurrentProblem();
    dom.hintContent.innerHTML = problem.hintHtml;
    dom.modalHint.classList.remove("hidden");
  }

  function closeHintModal() {
    dom.modalHint.classList.add("hidden");
  }

  function initEvents() {
    dom.btnRun.addEventListener("click", handleRunToggle);
    dom.btnResetSim.addEventListener("click", resetSimulationVisuals);
    dom.btnClearCards.addEventListener("click", function () {
      if (engine && engine.isRunning()) engine.stop();
      state.slots = {
        repeatCount: null,
        repeatAction: null,
        toolCard: null,
        step1Action: null,
        step2Action: null
      };
      state.selectedCardId = null;
      state.selectedSlotKey = null;
      renderCardsTray();
      renderStudentFlowchart();
      resetSimulationVisuals();
    });

    dom.btnNextProblem.addEventListener("click", function () {
      if (state.currentProblemIndex < global.ROBO_PROBLEMS.list.length - 1) {
        loadProblem(state.currentProblemIndex + 1);
      }
    });

    dom.speedBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        dom.speedBtns.forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        engine.setSpeed(btn.getAttribute("data-speed"));
      });
    });

    dom.btnProblemSelect.addEventListener("click", openProblemModal);
    dom.btnCloseProblems.addEventListener("click", closeProblemModal);
    dom.modalProblems.addEventListener("click", function (e) {
      if (e.target === dom.modalProblems) closeProblemModal();
    });

    dom.btnClearProgress.addEventListener("click", function () {
      state.clearedIds = {};
      saveProgress();
      openProblemModal();
    });

    dom.btnHint.addEventListener("click", openHintModal);
    dom.btnCloseHint.addEventListener("click", closeHintModal);
    dom.btnOkHint.addEventListener("click", closeHintModal);
    dom.modalHint.addEventListener("click", function (e) {
      if (e.target === dom.modalHint) closeHintModal();
    });
  }

  function init() {
    cacheDom();
    loadProgress();

    renderer = new global.StageRenderer();
    engine = new global.FlowchartEngine({
      onRobotPose: function (pose) { renderer.setRobotPose(pose); },
      onRobotFace: function (mood) { renderer.setRobotFace(mood); },
      onHeldItem: function (item) { renderer.setHeldItem(item); },
      onAmountChange: function (amt) {
        renderer.updateAmount(amt);
        updateMeter(amt);
      },
      onSplash: function (x, y, color) { renderer.showSplash(x, y, color); },
      onSparkles: function () { renderer.showSparkles(); },
      onClearFx: function () { renderer.clearFx(); },
      onHighlightStep: function (part, iter, total) { highlightStep(part, iter, total); },
      onHighlightError: function (keys) { highlightErrorSlots(keys); },
      onSpeech: function (text) { dom.robotSpeech.textContent = text; },
      onSummary: function (text) { dom.summaryText.textContent = text; },
      onFinish: function (res) {
        updateRunButtonState(false);
        showResultBanner(res);
      }
    });

    initEvents();
    loadProblem(0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
