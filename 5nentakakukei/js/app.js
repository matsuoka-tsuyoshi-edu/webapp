/**
 * app.js
 * メインアプリケーション制御（Blockly・スモールステップ・実行・クリア判定・先生モード）
 */
(function () {
  const App = window.TakakukeiApp;
  const STORAGE_KEY = '5nen_takakukei_progress_v1';

  // --- 0. Blockly メッセージ日本語化＆児童向け不要コンテキストメニュー削除 ---
  if (Blockly.Msg) {
    Object.assign(Blockly.Msg, {
      DUPLICATE_BLOCK: 'ふくせい（コピー）',
      DELETE_BLOCK: 'ブロックを けす',
      DELETE_X_BLOCKS: '%1 個のブロックを けす',
      DELETE_ALL_BLOCKS: '%1 個のブロックを すべて けしますか？',
      UNDO: 'ひとつ もどす',
      REDO: 'やりなおす',
      CLEAN_UP: 'ブロックを きれいに ならべる',
      INLINE_INPUTS: 'よこならび入力',
      EXTERNAL_INPUTS: 'そとがわ入力',
      COLLAPSE_BLOCK: 'たたむ',
      EXPAND_BLOCK: 'ひらく',
      COLLAPSE_ALL: 'すべて たたむ',
      EXPAND_ALL: 'すべて ひらく',
      DISABLE_BLOCK: 'うごかなくする',
      ENABLE_BLOCK: 'うごくようにする',
      ADD_COMMENT: 'メモをかく',
      REMOVE_COMMENT: 'メモをけす',
      HELP: 'ヘルプ',
      CHANGE_VALUE_TITLE: 'すうじを にゅうりょく（はんかく）：'
    });
  }

  if (Blockly.ContextMenuRegistry && Blockly.ContextMenuRegistry.registry) {
    const removeMenuIds = [
      'blockInline',        // External Inputs / Inline Inputs
      'blockComment',       // Add Comment
      'blockCollapseExpand',// Collapse / Expand
      'blockDisable',       // Disable / Enable
      'blockHelp',          // Help
      'collapseWorkspace',  // Collapse Blocks
      'expandWorkspace'     // Expand Blocks
    ];
    removeMenuIds.forEach((id) => {
      try {
        if (Blockly.ContextMenuRegistry.registry.getItem(id)) {
          Blockly.ContextMenuRegistry.registry.unregister(id);
        }
      } catch (e) {}
    });
  }

  // --- 1. Blockly カスタムブロック定義（Scratch寄せ配色：命令=オレンジ、繰り返し=黄色、数値=緑） ---
  const CMD_ORANGE = '#F97316';
  const CTRL_YELLOW = '#EAB308';
  const NUM_GREEN = '#22A745';

  Blockly.defineBlocksWithJsonArray([
    {
      type: 'move_steps',
      message0: '%1 歩うごかす',
      args0: [{ type: 'input_value', name: 'STEPS', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      colour: CMD_ORANGE
    },
    {
      type: 'turn_degrees',
      message0: '%1 に %2 度まわす',
      args0: [
        {
          type: 'field_dropdown',
          name: 'DIRECTION',
          options: [
            ['右 ↻', 'RIGHT'],
            ['左 ↺', 'LEFT']
          ]
        },
        { type: 'input_value', name: 'DEGREES', check: 'Number' }
      ],
      previousStatement: null,
      nextStatement: null,
      colour: CMD_ORANGE
    },
    {
      type: 'custom_repeat',
      message0: '%1 回くりかえす %2 %3',
      args0: [
        { type: 'input_value', name: 'TIMES', check: 'Number' },
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      previousStatement: null,
      nextStatement: null,
      colour: CTRL_YELLOW
    },
    {
      type: 'pen_down',
      message0: 'ペンを下ろす',
      previousStatement: null,
      nextStatement: null,
      colour: CMD_ORANGE
    },
    {
      type: 'pen_up',
      message0: 'ペンを上げる',
      previousStatement: null,
      nextStatement: null,
      colour: CMD_ORANGE
    },
    {
      type: 'math_arithmetic_kids',
      message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'A', check: 'Number' },
        {
          type: 'field_dropdown',
          name: 'OP',
          options: [
            ['＋', 'ADD'],
            ['－', 'MINUS'],
            ['×', 'MULTIPLY'],
            ['÷', 'DIVIDE']
          ]
        },
        { type: 'input_value', name: 'B', check: 'Number' }
      ],
      inputsInline: true,
      output: 'Number',
      colour: NUM_GREEN
    }
  ]);

  // --- 2. コード生成器設定（Blockly v9〜v12互換） ---
  const customGenerator = new Blockly.Generator('JS_CUSTOM');
  customGenerator.PRECEDENCE = 0;
  customGenerator.forBlock = customGenerator.forBlock || {};

  function registerBlockGen(type, fn) {
    customGenerator[type] = fn;
    customGenerator.forBlock[type] = fn;
  }

  registerBlockGen('move_steps', function (block) {
    const steps = customGenerator.valueToCode(block, 'STEPS', customGenerator.PRECEDENCE) || '0';
    return 'if (isAborted()) return;\nawait moveSteps(' + steps + ');\n';
  });

  function getExprLabel(block) {
    if (!block) return '';
    if (block.type === 'math_number') {
      return String(block.getFieldValue('NUM') || '').trim();
    }
    if (block.type === 'math_arithmetic_kids') {
      const op = block.getFieldValue('OP');
      const symMap = { ADD: '+', MINUS: '-', MULTIPLY: '×', DIVIDE: '÷' };
      const aBlock = block.getInputTargetBlock('A');
      const bBlock = block.getInputTargetBlock('B');
      const aStr = getExprLabel(aBlock);
      const bStr = getExprLabel(bBlock);
      if (!aStr || !bStr) return '';
      const aWrap = aBlock && aBlock.type === 'math_arithmetic_kids' ? '(' + aStr + ')' : aStr;
      const bWrap = bBlock && bBlock.type === 'math_arithmetic_kids' ? '(' + bStr + ')' : bStr;
      return aWrap + (symMap[op] || '') + bWrap;
    }
    return '';
  }

  registerBlockGen('turn_degrees', function (block) {
    const dir = block.getFieldValue('DIRECTION');
    const degrees = customGenerator.valueToCode(block, 'DEGREES', customGenerator.PRECEDENCE) || '0';
    const degBlock = block.getInputTargetBlock('DEGREES');
    let exprLabel = '';
    if (degBlock && degBlock.type === 'math_arithmetic_kids') {
      const rawLabel = getExprLabel(degBlock);
      if (rawLabel && rawLabel.length <= 12) {
        exprLabel = rawLabel;
      }
    }
    const angle = dir === 'RIGHT' ? degrees : '(-(' + degrees + '))';
    return 'if (isAborted()) return;\nawait turnDegrees(' + angle + ', ' + JSON.stringify(exprLabel) + ');\n';
  });

  registerBlockGen('custom_repeat', function (block) {
    const repeats = customGenerator.valueToCode(block, 'TIMES', customGenerator.PRECEDENCE) || '0';
    const branch = customGenerator.statementToCode(block, 'DO');
    return 'for (let i = 0; i < Math.min(Number(' + repeats + ') || 0, 360); i++) {\n  if (isAborted()) return;\n' + branch + '}\n';
  });

  registerBlockGen('pen_down', function () {
    return 'if (isAborted()) return;\npenDown();\n';
  });

  registerBlockGen('pen_up', function () {
    return 'if (isAborted()) return;\npenUp();\n';
  });

  registerBlockGen('math_number', function (block) {
    const rawVal = block.getFieldValue('NUM');
    return [String(rawVal), customGenerator.PRECEDENCE];
  });

  registerBlockGen('math_arithmetic_kids', function (block) {
    const a = customGenerator.valueToCode(block, 'A', customGenerator.PRECEDENCE) || '0';
    const b = customGenerator.valueToCode(block, 'B', customGenerator.PRECEDENCE) || '0';
    const op = block.getFieldValue('OP');
    if (op === 'DIVIDE') {
      return ['safeDiv(' + a + ', ' + b + ')', customGenerator.PRECEDENCE];
    }
    const opMap = { ADD: '+', MINUS: '-', MULTIPLY: '*' };
    const sym = opMap[op] || '+';
    return ['((' + a + ') ' + sym + ' (' + b + '))', customGenerator.PRECEDENCE];
  });

  customGenerator.scrub_ = function (block, code, thisOnly) {
    const nextBlock = block.nextConnection && block.nextConnection.targetBlock();
    if (nextBlock && !thisOnly) {
      return code + customGenerator.blockToCode(nextBlock);
    }
    return code;
  };

  // --- 3. DOM要素の取得 ---
  const stepNavEl = document.getElementById('stepNav');
  const missionBadgeEl = document.getElementById('missionBadge');
  const missionTitleEl = document.getElementById('missionTitle');
  const missionDescEl = document.getElementById('missionDesc');
  const runBtn = document.getElementById('runBtn');
  const resetBtn = document.getElementById('resetBtn');
  const explainBtn = document.getElementById('explainBtn');
  const hintBtn = document.getElementById('hintBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const settingsBtn = document.getElementById('settingsBtn');
  const penCheckbox = document.getElementById('alwaysPenDown');
  const penCard = document.getElementById('penOptionCard');
  const guideCheckbox = document.getElementById('showGuideCheck');
  const angleCheckbox = document.getElementById('showAngleCheck');
  const fastSpeedCheck = document.getElementById('fastSpeedCheck');
  const challengeNavGroup = document.getElementById('challengeNavGroup');
  const prevChallengeBtn = document.getElementById('prevChallengeBtn');
  const nextChallengeBtn = document.getElementById('nextChallengeBtn');
  const openChallengeListBtn = document.getElementById('openChallengeListBtn');
  const challengeModal = document.getElementById('challengeModal');
  const challengeModalTitle = document.getElementById('challengeModalTitle');
  const challengeListBody = document.getElementById('challengeListBody');
  const closeChallengeModalBtn = document.getElementById('closeChallengeModalBtn');
  const feedbackEl = document.getElementById('stageFeedback');
  const penDotEl = document.getElementById('penStatusDot');
  const penStatusTextEl = document.getElementById('penStatusText');
  const angleStatusTextEl = document.getElementById('angleStatusText');
  const canvasZoomBadge = document.getElementById('canvasZoomBadge');
  const canvasFitBtn = document.getElementById('canvasFitBtn');
  const canvasZoomInBtn = document.getElementById('canvasZoomInBtn');
  const canvasZoomOutBtn = document.getElementById('canvasZoomOutBtn');
  const canvasResetViewBtn = document.getElementById('canvasResetViewBtn');

  // モーダル要素
  const clearModal = document.getElementById('clearModal');
  const clearTitleEl = document.getElementById('clearModalTitle');
  const clearMsgEl = document.getElementById('clearModalMessage');
  const unlockBannerEl = document.getElementById('unlockBanner');
  const clearExplainBtn = document.getElementById('clearExplainBtn');
  const nextStepBtn = document.getElementById('nextStepBtn');
  const closeClearBtn = document.getElementById('closeClearBtn');

  const settingsModal = document.getElementById('settingsModal');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const showQrBtn = document.getElementById('showQrBtn');
  const installAppRow = document.getElementById('installAppRow');
  const installAppBtn = document.getElementById('installAppBtn');
  const clearCacheBtn = document.getElementById('clearCacheBtn');
  const teacherUnlockBtn = document.getElementById('teacherUnlockBtn');
  const resetProgressBtn = document.getElementById('resetProgressBtn');
  const netStatusLabel = document.getElementById('netStatusLabel');

  const qrModal = document.getElementById('qrModal');
  const closeQrBtn = document.getElementById('closeQrBtn');
  const okQrBtn = document.getElementById('okQrBtn');
  const qrCanvas = document.getElementById('qrCanvas');
  const qrUrlInput = document.getElementById('qrUrlInput');
  const copyQrUrlBtn = document.getElementById('copyQrUrlBtn');
  const qrCopyFeedback = document.getElementById('qrCopyFeedback');

  const teacherPwdModal = document.getElementById('teacherPwdModal');
  const teacherPwdInput = document.getElementById('teacherPwdInput');
  const teacherPwdError = document.getElementById('teacherPwdError');
  const closeTeacherPwdBtn = document.getElementById('closeTeacherPwdBtn');
  const cancelTeacherPwdBtn = document.getElementById('cancelTeacherPwdBtn');
  const submitTeacherPwdBtn = document.getElementById('submitTeacherPwdBtn');

  const infoModal = document.getElementById('infoModal');
  const infoTitleEl = document.getElementById('infoModalTitle');
  const infoBodyEl = document.getElementById('infoModalBody');
  const closeInfoBtn = document.getElementById('closeInfoBtn');
  const okInfoBtn = document.getElementById('okInfoBtn');

  // --- 4. 状態管理 ---
  const TEACHER_PASSWORD = 'sensei';
  let progress = loadProgress();
  let currentStepId = progress.currentStepId || 1;
  let isRunning = false;
  let isInitialized = false;
  let feedbackTimer = null;
  let preferredAlwaysPenDown = true;
  let failCounts = {};

  function migrateStepIdToV4(id, fromVer) {
    const n = Number(id) || 1;
    if (fromVer < 2) {
      if (n === 5) return 6;
      if (n === 6) return 7;
      if (n >= 7) return n + 2;
      return n;
    }
    if (fromVer === 2) {
      if (n === 5) return 6;
      if (n === 6) return 5;
      if (n >= 8) return n + 1;
      return n;
    }
    if (fromVer === 3) {
      if (n >= 8) return n + 1;
      return n;
    }
    return n;
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const byGrp = (parsed.challengeIdxByGroup && typeof parsed.challengeIdxByGroup === 'object')
          ? parsed.challengeIdxByGroup
          : {};
        const schemaVer = Number(parsed.schemaVersion) || 1;
        let cleared = Array.isArray(parsed.cleared) ? parsed.cleared.map((x) => Number(x)).filter(Boolean) : [];
        let curId = Number(parsed.currentStepId) || 1;
        // v1.0.29で「8. 七角形」を星型のあとに挿入したため、既存進捗をv4へ移行
        if (schemaVer < 4) {
          cleared = Array.from(new Set(cleared.map((x) => migrateStepIdToV4(x, schemaVer))));
          curId = migrateStepIdToV4(curId, schemaVer);
        }
        return {
          schemaVersion: 4,
          cleared: cleared,
          clearedChallenges: Array.isArray(parsed.clearedChallenges) ? parsed.clearedChallenges : [],
          challengeXmls: (parsed.challengeXmls && typeof parsed.challengeXmls === 'object') ? parsed.challengeXmls : {},
          challengeIdxByGroup: {
            circle: Number(byGrp.circle) || 0,
            grade6: Number(byGrp.grade6) || 0
          },
          teacherUnlock: !!parsed.teacherUnlock,
          currentStepId: curId
        };
      }
    } catch (e) {}
    return {
      schemaVersion: 4,
      cleared: [],
      clearedChallenges: [],
      challengeXmls: {},
      challengeIdxByGroup: { circle: 0, grade6: 0 },
      teacherUnlock: false,
      currentStepId: 1
    };
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        schemaVersion: 4,
        cleared: progress.cleared,
        clearedChallenges: progress.clearedChallenges,
        challengeXmls: progress.challengeXmls,
        challengeIdxByGroup: progress.challengeIdxByGroup,
        teacherUnlock: progress.teacherUnlock,
        currentStepId: currentStepId
      }));
    } catch (e) {}
  }

  function isMathBlocksUnlocked() {
    return progress.teacherUnlock || progress.cleared.includes(8);
  }

  function isChallengeUnlocked(ch) {
    if (!ch || !ch.requiresStep8) return true;
    return isMathBlocksUnlocked();
  }

  function getEffectiveToolboxMode(step) {
    if (!step) return 'full';
    if (step.id === 8) return 'advanced';
    if (step.id === 9 || step.id === 10 || step.id === 11) {
      return isMathBlocksUnlocked() ? 'advanced' : 'full';
    }
    return step.toolboxMode || 'full';
  }

  function getChallengeGroupForStep(step) {
    return (step && step.challengeGroup) || 'circle';
  }

  function getChallengeListForStep(step) {
    return App.getChallengesByGroup(getChallengeGroupForStep(step));
  }

  function getChallengeIdxForStep(step) {
    const grp = getChallengeGroupForStep(step);
    const list = getChallengeListForStep(step);
    const raw = (progress.challengeIdxByGroup && progress.challengeIdxByGroup[grp]) || 0;
    const clamped = Math.max(0, Math.min(list.length - 1, raw));
    if (list[clamped] && !isChallengeUnlocked(list[clamped])) {
      return 0;
    }
    return clamped;
  }

  function getCurrentChallenge() {
    const step = getStepById(currentStepId);
    const list = getChallengeListForStep(step);
    const idx = getChallengeIdxForStep(step);
    return list[idx];
  }

  function isStepUnlocked(step) {
    if (progress.teacherUnlock) return true;
    if (!step.isSecret) return true;
    return progress.cleared.includes(step.unlockAfter);
  }

  function getStepById(id) {
    return App.STEPS.find((s) => s.id === id) || App.STEPS[0];
  }

  function isExplainVisible(step) {
    if (!step || !step.hasExplain) return false;
    if (progress.teacherUnlock) return true;
    if (progress.cleared.includes(step.id)) return true;
    if (step.explainAfterTries) {
      return (failCounts[step.id] || 0) >= step.explainAfterTries;
    }
    return true;
  }

  // --- 5. Blockly 初期化（子どもがつまみやすい大きめサイズ・テーマ） ---
  const kidsLargeTheme = Blockly.Theme.defineTheme('kidsLargeTheme', {
    base: Blockly.Themes.Classic,
    blockStyles: {
      math_blocks: {
        colourPrimary: NUM_GREEN,
        colourSecondary: '#1B8A38',
        colourTertiary: '#146B2B'
      }
    },
    fontStyle: {
      family: '"Hiragino Maru Gothic ProN", "Yu Gothic UI", "Meiryo", sans-serif',
      weight: 'bold',
      size: 14
    }
  });

  const workspace = Blockly.inject('blocklyDiv', {
    toolbox: App.getToolboxXml('step1', false),
    media: './vendor/blockly/media/',
    theme: kidsLargeTheme,
    modalInputs: false,
    scrollbars: true,
    trashcan: true,
    zoom: {
      controls: true,
      wheel: false,
      startScale: 1.25,
      maxScale: 2.2,
      minScale: 0.6,
      scaleSpeed: 1.15
    }
  });

  // iPad/タブレットでも文字チェック付き直接入力（数字キーボード誘導＋リアルタイム入力検証）
  function attachInputGuards(input) {
    if (!input || input.tagName !== 'INPUT' || input.dataset.guardAttached) return;
    input.dataset.guardAttached = '1';
    input.setAttribute('inputmode', 'decimal');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'off');
    input.addEventListener('input', (ev) => {
      const val = String(input.value || '');
      if (/[０-９]/.test(val)) {
        showFeedback('⚠️ 「ぜんかく」になってるよ！英数ボタンで はんかく数字（0〜9）を いれてね！', true, 5500);
        return;
      }
      if (!ev.isComposing && /[^0-9.\-]/.test(val)) {
        const cleaned = val.replace(/[^0-9.\-]/g, '');
        if (cleaned !== val) {
          input.value = cleaned;
        }
        showFeedback('⚠️ はんかくの すうじ（0〜9）だけを にゅうりょくしてね！', true, 5000);
      }
    }, true);
  }

  document.addEventListener('focusin', (e) => {
    if (e.target && e.target.classList && e.target.classList.contains('blocklyHtmlInput')) {
      attachInputGuards(e.target);
    }
  }, true);

  if (typeof MutationObserver !== 'undefined') {
    const widgetDiv = document.querySelector('.blocklyWidgetDiv');
    if (widgetDiv) {
      const obs = new MutationObserver(() => {
        const inp = widgetDiv.querySelector('input.blocklyHtmlInput');
        if (inp) attachInputGuards(inp);
      });
      obs.observe(widgetDiv, { childList: true, subtree: true });
    }
  }

  window.addEventListener('resize', () => {
    setTimeout(() => Blockly.svgResize(workspace), 60);
  });

  workspace.addChangeListener((event) => {
    if (event && !event.isUiEvent && isInitialized && getStepById(currentStepId).isChallenge) {
      saveCurrentChallengeXml();
    }
  });

  // --- 6. エンジン初期化 ---
  const turtle = App.createTurtleEngine(document.getElementById('turtleCanvas'), {
    onViewChange: (zoom) => {
      if (canvasZoomBadge) {
        canvasZoomBadge.textContent = Math.round(zoom * 100) + '%';
      }
    }
  });
  const explainMgr = App.createExplainManager();
  const confetti = App.createConfetti(document.getElementById('confettiCanvas'));

  function updateNetworkLabel() {
    if (!netStatusLabel) return;
    netStatusLabel.textContent = navigator.onLine
      ? 'オンライン（最新を自動チェックします）'
      : 'オフライン（キャッシュで動作中）';
  }

  const pwa = App.initPWA({
    onInstallAvailable: (available) => {
      if (installAppRow) {
        installAppRow.style.display = available ? 'flex' : 'none';
      }
    },
    onStatusChange: updateNetworkLabel
  });
  updateNetworkLabel();

  // --- 7. UI更新＆ステップ切り替え ---
  function showFeedback(msg, isWarn, durationMs) {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    if (!msg) {
      feedbackEl.classList.remove('show', 'warn');
      return;
    }
    feedbackEl.textContent = msg;
    feedbackEl.classList.toggle('warn', !!isWarn);
    feedbackEl.classList.add('show');
    if (durationMs !== 0) {
      feedbackTimer = setTimeout(() => {
        feedbackEl.classList.remove('show');
      }, durationMs || 6500);
    }
  }

  function updateStatusStrip() {
    const st = turtle.getState().turtle;
    const effectiveDown = st.isPenDown || penCheckbox.checked;
    penDotEl.className = 'pen-dot ' + (effectiveDown ? 'down' : 'up');
    penStatusTextEl.textContent = effectiveDown ? 'ペン：下りている' : 'ペン：上がっている';

    let dispDeg = Math.round((st.angle + 90) % 360);
    if (dispDeg < 0) dispDeg += 360;
    angleStatusTextEl.textContent = '向き：' + dispDeg + '°';
  }

  function renderStepNav() {
    stepNavEl.innerHTML = '';
    App.STEPS.forEach((step) => {
      const unlocked = isStepUnlocked(step);
      const cleared = progress.cleared.includes(step.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'step-pill';
      if (step.id === currentStepId) btn.classList.add('active');
      if (cleared) btn.classList.add('cleared');
      if (!unlocked) btn.classList.add('locked');
      else if (step.isSecret) btn.classList.add('secret-unlocked');

      if (!unlocked) {
        btn.textContent = '🔒 ひみつ';
      } else if (step.isSecret) {
        btn.textContent = '✨ ' + step.shortName;
      } else {
        btn.textContent = step.shortName;
      }

      btn.addEventListener('click', () => {
        if (!unlocked) {
          const prev = getStepById(step.unlockAfter);
          showInfo('🔒 ひみつのステージ', `このステージは「${prev.shortName}」を クリアすると あそべるよ！がんばってね！`);
          return;
        }
        selectStep(step.id);
      });
      stepNavEl.appendChild(btn);
    });
  }

  function loadDefaultBlocks(step) {
    Blockly.Events.disable();
    try {
      workspace.clear();
      if (step.defaultXml && step.defaultXml.trim()) {
        const xmlDom = Blockly.utils.xml.textToDom(step.defaultXml.trim());
        Blockly.Xml.domToWorkspace(xmlDom, workspace);
      }
    } catch (e) {
    } finally {
      Blockly.Events.enable();
    }
  }

  function applyStepConfig(step) {
    if (step.isChallenge) {
      const list = getChallengeListForStep(step);
      const idx = getChallengeIdxForStep(step);
      const ch = list[idx];
      const total = list.length;
      missionBadgeEl.textContent = `${step.badge} ${ch.num}/${total}`;
      missionBadgeEl.className = 'mission-badge secret';
      missionTitleEl.textContent = ch.title;
      missionDescEl.textContent = ch.desc;
      openChallengeListBtn.textContent = `📋 問題 (${ch.num}/${total})`;
      prevChallengeBtn.disabled = idx <= 0;
      nextChallengeBtn.disabled = idx >= total - 1;
      hintBtn.style.display = (ch && ch.hint) ? 'inline-flex' : 'none';

      penCheckbox.disabled = false;
      penCard.style.opacity = '1';
      penCheckbox.checked = ch.needsPenBlock ? false : preferredAlwaysPenDown;
      fastSpeedCheck.checked = !!ch.fastDefault;
      angleCheckbox.checked = !ch.hideAnglesDefault;

      workspace.updateToolbox(App.getToolboxXml(getEffectiveToolboxMode(step), penCheckbox.checked));
      turtle.setConfig({
        startPos: ch.startPos,
        goalType: 'challenge',
        customGuideSegments: App.getChallengeGuideSegments(ch),
        drawScale: ch.drawScale,
        showGuide: guideCheckbox.checked,
        showTurnAngles: angleCheckbox.checked,
        fastMode: fastSpeedCheck.checked,
        alwaysPenDown: penCheckbox.checked
      });
      turtle.reset(!ch.needsPenBlock && penCheckbox.checked);
      updateStatusStrip();
      return;
    }

    // ペン設定：ステップ1のみ「ペンを下ろす」ブロックを使うため強制OFF、それ以外はユーザーの好み（初期値ON）
    if (step.forcePenOffStart) {
      penCheckbox.checked = false;
      penCheckbox.disabled = true;
      penCard.style.opacity = '0.75';
    } else {
      penCheckbox.disabled = false;
      penCard.style.opacity = '1';
      penCheckbox.checked = preferredAlwaysPenDown;
    }

    // ツールボックス更新
    angleCheckbox.checked = true;
    hintBtn.style.display = step.hint ? 'inline-flex' : 'none';
    workspace.updateToolbox(App.getToolboxXml(getEffectiveToolboxMode(step), penCheckbox.checked));

    // タートル初期化
    turtle.setConfig({
      startPos: step.startPos,
      goalType: step.goalType,
      customGuideSegments: null,
      drawScale: step.drawScale || 1.5,
      showGuide: guideCheckbox.checked,
      showTurnAngles: angleCheckbox.checked,
      fastMode: fastSpeedCheck.checked,
      alwaysPenDown: penCheckbox.checked
    });
    turtle.reset(!step.forcePenOffStart && penCheckbox.checked);
    updateStatusStrip();
  }

  function saveCurrentChallengeXml() {
    const ch = getCurrentChallenge();
    if (!ch) return;
    try {
      const dom = Blockly.Xml.workspaceToDom(workspace);
      const xmlText = Blockly.Xml.domToText(dom);
      progress.challengeXmls[ch.id] = xmlText;
      saveProgress();
    } catch (e) {}
  }

  function loadChallengeXml(step, idx) {
    Blockly.Events.disable();
    try {
      workspace.clear();
      const list = getChallengeListForStep(step);
      const ch = list[idx];
      if (!ch) return;
      const saved = progress.challengeXmls && progress.challengeXmls[ch.id];
      if (saved && saved.trim()) {
        const xmlDom = Blockly.utils.xml.textToDom(saved.trim());
        Blockly.Xml.domToWorkspace(xmlDom, workspace);
      }
    } catch (e) {
    } finally {
      Blockly.Events.enable();
    }
  }

  function selectStep(stepId) {
    if (isRunning) {
      turtle.cancelRun();
      isRunning = false;
      runBtn.disabled = false;
    }
    if (isInitialized && getStepById(currentStepId).isChallenge) {
      saveCurrentChallengeXml();
    }

    currentStepId = stepId;
    saveProgress();

    const step = getStepById(stepId);
    challengeNavGroup.style.display = step.isChallenge ? 'inline-flex' : 'none';
    if (!step.isChallenge) {
      missionBadgeEl.textContent = step.badge;
      missionBadgeEl.className = 'mission-badge' + (step.isSecret ? ' secret' : '');
      missionTitleEl.textContent = step.title;
      missionDescEl.textContent = step.desc;
      fastSpeedCheck.checked = false;
    }

    explainBtn.style.display = isExplainVisible(step) ? 'inline-flex' : 'none';
    explainBtn.classList.toggle('pulse', !!step.explainPromptOnEnter && isExplainVisible(step));

    showFeedback('', false);
    renderStepNav();
    if (step.isChallenge) {
      loadChallengeXml(step, getChallengeIdxForStep(step));
    } else {
      loadDefaultBlocks(step);
    }
    turtle.resetView();
    applyStepConfig(step);
    Blockly.svgResize(workspace);
  }

  function selectChallenge(idx) {
    if (isRunning) {
      turtle.cancelRun();
      isRunning = false;
      runBtn.disabled = false;
    }
    const step = getStepById(currentStepId);
    if (!step.isChallenge) return;
    if (isInitialized) {
      saveCurrentChallengeXml();
    }
    const list = getChallengeListForStep(step);
    const grp = getChallengeGroupForStep(step);
    const nextIdx = Math.max(0, Math.min(list.length - 1, idx));
    const targetCh = list[nextIdx];
    if (!isChallengeUnlocked(targetCh)) {
      showInfo(
        '🔒 ひみつの問題',
        'この問題は「8. 七角形」を クリアすると あそべるよ！\nまずは ステップ8（8. 七角形）に ちょうせんしよう！'
      );
      return;
    }
    progress.challengeIdxByGroup[grp] = nextIdx;
    saveProgress();
    showFeedback('', false);
    loadChallengeXml(step, nextIdx);
    turtle.resetView();
    applyStepConfig(step);
  }

  function openChallengeListModal() {
    const step = getStepById(currentStepId);
    const list = getChallengeListForStep(step);
    const activeIdx = getChallengeIdxForStep(step);
    const clearedCount = list.filter((c) => progress.clearedChallenges.includes(c.id)).length;
    challengeModalTitle.textContent = `${step.shortName}（${clearedCount} / ${list.length} クリア）`;
    challengeListBody.innerHTML = '';

    const levels = [];
    list.forEach((ch, idx) => {
      let grp = levels.find((g) => g.level === ch.level);
      if (!grp) {
        grp = { level: ch.level, items: [] };
        levels.push(grp);
      }
      grp.items.push({ ch, idx });
    });

    levels.forEach((grp) => {
      const h = document.createElement('div');
      h.className = 'challenge-level-heading';
      h.textContent = grp.level;
      challengeListBody.appendChild(h);

      const grid = document.createElement('div');
      grid.className = 'challenge-grid';

      grp.items.forEach(({ ch, idx }) => {
        const isCleared = progress.clearedChallenges.includes(ch.id);
        const unlocked = isChallengeUnlocked(ch);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'challenge-card'
          + (idx === activeIdx ? ' active' : '')
          + (isCleared ? ' cleared' : '')
          + (!unlocked ? ' locked' : '');
        const tagHtml = !unlocked
          ? '<span class="challenge-lock-tag">🔒 ひみつ（要 8.七角形）</span>'
          : (isCleared ? '<span class="challenge-clear-tag">★ クリア</span>' : '');
        card.innerHTML = `
          <div class="challenge-card-top">
            <span>問題 ${ch.num}</span>
            ${tagHtml}
          </div>
          <div class="challenge-card-title">${unlocked ? ch.title : '🔒 ひみつの問題'}</div>
          <div class="challenge-card-desc">${unlocked ? ch.desc : '「8. 七角形」を クリアすると 解放されるよ！'}</div>
        `;
        card.addEventListener('click', () => {
          challengeModal.classList.remove('open');
          selectChallenge(idx);
        });
        grid.appendChild(card);
      });
      challengeListBody.appendChild(grid);
    });

    challengeModal.classList.add('open');
  }

  // --- 8. イベント設定 ---
  penCheckbox.addEventListener('change', () => {
    const step = getStepById(currentStepId);
    if (!step.forcePenOffStart) {
      preferredAlwaysPenDown = penCheckbox.checked;
    }
    workspace.updateToolbox(App.getToolboxXml(getEffectiveToolboxMode(step), penCheckbox.checked));
    turtle.setConfig({ alwaysPenDown: penCheckbox.checked });
    if (!isRunning) {
      turtle.reset(penCheckbox.checked);
    }
    updateStatusStrip();
  });

  guideCheckbox.addEventListener('change', () => {
    turtle.setConfig({ showGuide: guideCheckbox.checked });
    turtle.redrawAll();
  });

  angleCheckbox.addEventListener('change', () => {
    turtle.setConfig({ showTurnAngles: angleCheckbox.checked });
    turtle.redrawAll();
  });

  fastSpeedCheck.addEventListener('change', () => {
    turtle.setConfig({ fastMode: fastSpeedCheck.checked });
  });

  prevChallengeBtn.addEventListener('click', () => selectChallenge(getChallengeIdxForStep(getStepById(currentStepId)) - 1));
  nextChallengeBtn.addEventListener('click', () => selectChallenge(getChallengeIdxForStep(getStepById(currentStepId)) + 1));
  openChallengeListBtn.addEventListener('click', openChallengeListModal);
  closeChallengeModalBtn.addEventListener('click', () => challengeModal.classList.remove('open'));
  challengeModal.addEventListener('click', (e) => {
    if (e.target === challengeModal) challengeModal.classList.remove('open');
  });

  canvasFitBtn.addEventListener('click', () => turtle.fitToDrawing());
  canvasZoomInBtn.addEventListener('click', () => turtle.zoomBy(1.25));
  canvasZoomOutBtn.addEventListener('click', () => turtle.zoomBy(0.8));
  canvasResetViewBtn.addEventListener('click', () => turtle.resetView());

  explainBtn.addEventListener('click', () => {
    explainBtn.classList.remove('pulse');
    explainMgr.openForStep(getStepById(currentStepId));
  });

  hintBtn.addEventListener('click', () => {
    const step = getStepById(currentStepId);
    const hintMsg = step.isChallenge ? getCurrentChallenge().hint : step.hint;
    if (!hintMsg) return;
    showInfo('💡 ヒント', hintMsg);
  });

  resetBtn.addEventListener('click', () => {
    turtle.cancelRun();
    isRunning = false;
    runBtn.disabled = false;
    const step = getStepById(currentStepId);
    const initialPen = step.isChallenge
      ? (!getCurrentChallenge().needsPenBlock && penCheckbox.checked)
      : (!step.forcePenOffStart && penCheckbox.checked);
    turtle.reset(initialPen);
    showFeedback('', false);
    updateStatusStrip();
  });

  // --- 9. 実行＆クリア判定 ---
  async function runCode() {
    if (isRunning) return;

    // 全角数字チェック＆角度スロット未入力チェック
    const allBlocks = workspace.getAllBlocks(false);
    for (const block of allBlocks) {
      if (block.type === 'math_number') {
        const val = String(block.getFieldValue('NUM'));
        if (/[０-９]/.test(val)) {
          showInfo(
            '⚠️ すうじに「ぜんかく」がつかわれているよ！',
            'キーボードの「英数（えいすう）」ボタンをおしてから、はんかくの数字（1, 2, 3...）を にゅうりょくしてね！'
          );
          return;
        }
      }
      if (block.type === 'move_steps' && !block.getInputTargetBlock('STEPS')) {
        showInfo(
          '⚠️ 「歩うごかす」の 歩数が からっぽだよ！',
          '「◯ 歩うごかす」ブロックの あなに、左から「100」などの数字ブロックを はめてみよう！'
        );
        return;
      }
      if (block.type === 'turn_degrees' && !block.getInputTargetBlock('DEGREES')) {
        showInfo(
          '⚠️ 「度まわす」の 角度が からっぽだよ！',
          '「〜度まわす」ブロックの あなに、左から「10」の数字ブロックを はめて、まわる角度を じぶんで 入力してみよう！'
        );
        return;
      }
      if (block.type === 'math_arithmetic_kids' && (!block.getInputTargetBlock('A') || !block.getInputTargetBlock('B'))) {
        showInfo(
          '⚠️ けいさんブロックの なかが からっぽだよ！',
          '「＋・－・×・÷」ブロックの あなに、数字ブロックを はめてみよう！'
        );
        return;
      }
    }

    const step = getStepById(currentStepId);
    isRunning = true;
    runBtn.disabled = true;
    showFeedback('', false);

    const ch = step.isChallenge ? getCurrentChallenge() : null;
    turtle.setConfig({
      startPos: ch ? ch.startPos : step.startPos,
      goalType: ch ? 'challenge' : step.goalType,
      customGuideSegments: ch ? App.getChallengeGuideSegments(ch) : null,
      drawScale: ch ? ch.drawScale : (step.drawScale || 1.5),
      showGuide: guideCheckbox.checked,
      showTurnAngles: angleCheckbox.checked,
      fastMode: fastSpeedCheck.checked,
      alwaysPenDown: penCheckbox.checked
    });
    const initialPen = ch ? (!ch.needsPenBlock && penCheckbox.checked) : (!step.forcePenOffStart && penCheckbox.checked);
    turtle.reset(initialPen);
    const token = turtle.getToken();

    const code = customGenerator.workspaceToCode(workspace);
    const hasRepeat = allBlocks.some((b) => b.type === 'custom_repeat');

    try {
      const safeDiv = (a, b) => {
        const nb = Number(b);
        if (!Number.isFinite(nb) || nb === 0) {
          throw new Error('DIV_ZERO');
        }
        return Number(a) / nb;
      };
      const fn = new Function(
        'moveSteps',
        'turnDegrees',
        'penDown',
        'penUp',
        'isAborted',
        'safeDiv',
        'return (async () => { ' + code + ' })();'
      );

      await fn(
        (s) => turtle.moveSteps(s, token).then(updateStatusStrip),
        (d, lbl) => turtle.turnDegrees(d, token, lbl).then(updateStatusStrip),
        () => { turtle.penDown(); updateStatusStrip(); },
        () => { turtle.penUp(); updateStatusStrip(); },
        () => token !== turtle.getToken(),
        safeDiv
      );

      if (token !== turtle.getToken()) return; // 途中でリセットされた

      updateStatusStrip();
      const tState = turtle.getState();

      if (ch) {
        const cResult = App.judgeChallenge(ch, tState);
        if (cResult.cleared) {
          handleChallengeClear(ch, cResult.clearMessage);
        } else if (cResult.feedback) {
          const outTip = tState.isOutOfView ? '（右下の「🎯 全体」やドラッグで 全体を見られるよ！）' : '';
          showFeedback(cResult.feedback + (outTip ? ' ' + outTip : ''), cResult.warn, 8500);
        }
      } else {
        const result = App.judgeStep(step, tState, { hasRepeat });

        if (result.cleared) {
          handleStepClear(step, result.extraMessage);
        } else if (result.feedback) {
          const wasExplainHidden = step.hasExplain && !isExplainVisible(step);
          failCounts[step.id] = (failCounts[step.id] || 0) + 1;
          const nowExplainVisible = isExplainVisible(step);

          let msg = result.feedback;
          if (step.explainAfterTries && !nowExplainVisible) {
            const remain = step.explainAfterTries - (failCounts[step.id] || 0);
            msg = msg.replace('「📖 かいせつ」を見て 外回りの角度を 考えよう！', 'まずは じぶんで むきと角度を もういちど かんがえてみよう！');
            msg += `（あと ${remain} 回ためすと「📖 かいせつ」が見られるよ）`;
          } else if (wasExplainHidden && nowExplainVisible) {
            explainBtn.style.display = 'inline-flex';
            explainBtn.classList.add('pulse');
            msg += ' 右上に「📖 かいせつ」ボタンが あらわれたよ！';
          } else if (result.suggestExplain && nowExplainVisible) {
            explainBtn.classList.add('pulse');
          }

          const outTip = tState.isOutOfView ? '（右下の「🎯 全体」やドラッグで、はみ出た絵も 見られるよ！）' : '';
          showFeedback(msg + (outTip ? ' ' + outTip : ''), result.warn, 9000);
        } else if (tState.isOutOfView) {
          showFeedback('枠から はみ出たときは、右下の「🎯 全体」ボタンや ドラッグで 絵の全体を見られるよ！', false, 6500);
        }
      }
    } catch (e) {
      if (e && e.message === 'DIV_ZERO') {
        showInfo(
          '⚠️ 「0」では われないよ！',
          'わり算（÷）の みぎがわに「0」がいっていると けいさんできないよ。1以上の 数字を いれてみよう！'
        );
      } else {
        showInfo('⚠️ エラー', 'プログラムの じっこう中に エラーが おきました：' + e.message);
      }
    } finally {
      isRunning = false;
      runBtn.disabled = false;
    }
  }

  function handleStepClear(step, extraMessage) {
    const wasFirstClear = !progress.cleared.includes(step.id);
    if (wasFirstClear) {
      progress.cleared.push(step.id);
      saveProgress();
    }

    renderStepNav();
    confetti.launch(true);
    explainBtn.style.display = isExplainVisible(step) ? 'inline-flex' : 'none';

    clearTitleEl.textContent = `🎉 ${step.shortName} クリア！`;
    clearMsgEl.textContent = step.clearMessage + (extraMessage ? '\n' + extraMessage : '');

    if (step.hasExplain) {
      clearExplainBtn.style.display = 'inline-flex';
      clearExplainBtn.onclick = () => {
        clearModal.classList.remove('open');
        confetti.stop();
        explainMgr.openForStep(step);
      };
    } else {
      clearExplainBtn.style.display = 'none';
    }

    // 新しく解放された隠しステージ・計算ブロックがあるかチェック（複数同時解放対応）
    const newlyUnlockedList = App.STEPS.filter((s) => s.isSecret && s.unlockAfter === step.id);
    if (step.id === 8 && wasFirstClear) {
      unlockBannerEl.style.display = 'block';
      unlockBannerEl.innerHTML = '✨ <strong>「じゆう」「🔵 円（問題6）」「🎓 6年（問題12・13）」</strong>で、四則演算と<strong>「360 ÷ ◯」</strong>ブロックが解放されたよ！！';
    } else if (newlyUnlockedList.length > 0 && wasFirstClear) {
      const names = newlyUnlockedList.map((s) => `<strong>「${s.shortName}」</strong>`).join(' ');
      unlockBannerEl.style.display = 'block';
      unlockBannerEl.innerHTML = `✨ ひみつのステージ ${names} が あらわれたよ！！`;
    } else {
      unlockBannerEl.style.display = 'none';
    }

    const nextStep = App.STEPS.find((s) => s.id === step.id + 1);
    if (nextStep && isStepUnlocked(nextStep)) {
      nextStepBtn.style.display = 'inline-flex';
      nextStepBtn.textContent = nextStep.isFree ? '🎨 じゆうモードへ！' : `つぎへ（${nextStep.shortName}）▶`;
      nextStepBtn.onclick = () => {
        clearModal.classList.remove('open');
        confetti.stop();
        selectStep(nextStep.id);
      };
    } else {
      nextStepBtn.style.display = 'none';
    }

    clearModal.classList.add('open');
  }

  function handleChallengeClear(ch, message) {
    const step = getStepById(currentStepId);
    const list = getChallengeListForStep(step);
    const idx = getChallengeIdxForStep(step);

    if (!progress.clearedChallenges.includes(ch.id)) {
      progress.clearedChallenges.push(ch.id);
      saveProgress();
    }
    confetti.launch(true);
    clearTitleEl.textContent = `🏆 問題 ${ch.num} クリア！`;
    clearMsgEl.textContent = message;
    clearExplainBtn.style.display = 'none';
    unlockBannerEl.style.display = 'none';

    if (idx < list.length - 1) {
      const nextCh = list[idx + 1];
      if (!isChallengeUnlocked(nextCh)) {
        unlockBannerEl.style.display = 'block';
        unlockBannerEl.innerHTML = '🔒 つぎの問題からは<strong>「8. 七角形」</strong>を クリアすると あそべるよ！';
        const step8 = getStepById(8);
        if (step8 && isStepUnlocked(step8)) {
          nextStepBtn.style.display = 'inline-flex';
          nextStepBtn.textContent = `✨ ${step8.shortName}へちょうせん！ ▶`;
          nextStepBtn.onclick = () => {
            clearModal.classList.remove('open');
            confetti.stop();
            selectStep(step8.id);
          };
        } else {
          nextStepBtn.style.display = 'none';
        }
      } else {
        nextStepBtn.style.display = 'inline-flex';
        nextStepBtn.textContent = `つぎの問題（${nextCh.num}. ${nextCh.title.split('（')[0]}）▶`;
        nextStepBtn.onclick = () => {
          clearModal.classList.remove('open');
          confetti.stop();
          selectChallenge(idx + 1);
        };
      }
    } else {
      unlockBannerEl.style.display = 'block';
      unlockBannerEl.innerHTML = `👑 <strong>「${step.shortName}」全${list.length}問 完全制覇！！</strong> おめでとう！！`;
      nextStepBtn.style.display = 'none';
    }
    clearModal.classList.add('open');
  }

  closeClearBtn.addEventListener('click', () => {
    clearModal.classList.remove('open');
    confetti.stop();
  });

  runBtn.addEventListener('click', runCode);

  // --- 10. 汎用情報モーダル・設定モーダル・全画面 ---
  function showInfo(title, bodyHtml) {
    infoTitleEl.textContent = title;
    infoBodyEl.innerHTML = String(bodyHtml).replace(/\n/g, '<br>');
    infoModal.classList.add('open');
  }

  closeInfoBtn.addEventListener('click', () => infoModal.classList.remove('open'));
  okInfoBtn.addEventListener('click', () => infoModal.classList.remove('open'));
  infoModal.addEventListener('click', (e) => {
    if (e.target === infoModal) infoModal.classList.remove('open');
  });

  fullscreenBtn.addEventListener('click', async () => {
    const res = await pwa.toggleFullscreen();
    if (!res.supported) {
      if (res.standalone) {
        showInfo('📺 ぜんがめん表示', 'すでに 全画面（アプリ）モードで 動いているよ！');
      } else {
        showInfo(
          '📱 iPad / Safari で 全画面にする方法',
          'iPad の Safari では、画面の上（または下）の <strong>「共有ボタン（□に↑）」</strong> を おして、<strong>「ホーム画面に追加」</strong> を えらぶと、全画面アプリとして あそべるよ！'
        );
      }
    }
  });

  settingsBtn.addEventListener('click', () => {
    updateNetworkLabel();
    settingsModal.classList.add('open');
  });
  closeSettingsBtn.addEventListener('click', () => settingsModal.classList.remove('open'));
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) settingsModal.classList.remove('open');
  });

  function getAppShareUrl() {
    try {
      const u = new URL(window.location.href);
      u.search = '';
      u.hash = '';
      return u.toString();
    } catch (e) {
      return String(window.location.href || '').split('#')[0].split('?')[0];
    }
  }

  function closeQrModal() {
    qrModal.classList.remove('open');
  }

  showQrBtn.addEventListener('click', () => {
    const shareUrl = getAppShareUrl();
    qrUrlInput.value = shareUrl;
    qrCopyFeedback.textContent = '';
    try {
      App.renderQRToCanvas(qrCanvas, shareUrl, { size: 256, quietModules: 4 });
    } catch (e) {
      qrCopyFeedback.textContent = 'QRコードの作成に失敗しました：' + e.message;
    }
    qrModal.classList.add('open');
  });
  closeQrBtn.addEventListener('click', closeQrModal);
  okQrBtn.addEventListener('click', closeQrModal);
  qrModal.addEventListener('click', (e) => {
    if (e.target === qrModal) closeQrModal();
  });

  copyQrUrlBtn.addEventListener('click', async () => {
    const shareUrl = qrUrlInput.value || getAppShareUrl();
    let copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch (e) {}
    }
    if (!copied) {
      try {
        qrUrlInput.focus();
        qrUrlInput.select();
        copied = document.execCommand('copy');
      } catch (e) {}
    }
    qrCopyFeedback.textContent = copied
      ? '✅ URLを コピーしました！'
      : 'URL欄を えらんで コピーしてね。';
  });

  installAppBtn.addEventListener('click', async () => {
    await pwa.triggerInstall();
    settingsModal.classList.remove('open');
  });

  clearCacheBtn.addEventListener('click', async () => {
    if (confirm('アプリの古いキャッシュを削除して、最新の状態に再読み込みしますか？（クリア記録は消えません）')) {
      await pwa.clearCacheAndReload();
    }
  });

  function closeTeacherPwdModal() {
    teacherPwdModal.classList.remove('open');
    teacherPwdInput.value = '';
    teacherPwdError.style.display = 'none';
  }

  function submitTeacherPwd() {
    const entered = String(teacherPwdInput.value || '').trim();
    if (entered === TEACHER_PASSWORD) {
      progress.teacherUnlock = true;
      saveProgress();
      renderStepNav();
      applyStepConfig(getStepById(currentStepId));
      explainBtn.style.display = isExplainVisible(getStepById(currentStepId)) ? 'inline-flex' : 'none';
      teacherUnlockBtn.textContent = '🔒 ひみつを隠す（通常）';
      closeTeacherPwdModal();
      settingsModal.classList.remove('open');
      showInfo('🔓 先生モード', 'すべてのステージと解説を解放しました。');
    } else {
      teacherPwdError.textContent = 'パスワードが ちがいます。';
      teacherPwdError.style.display = 'block';
      teacherPwdInput.focus();
      teacherPwdInput.select();
    }
  }

  closeTeacherPwdBtn.addEventListener('click', closeTeacherPwdModal);
  cancelTeacherPwdBtn.addEventListener('click', closeTeacherPwdModal);
  submitTeacherPwdBtn.addEventListener('click', submitTeacherPwd);
  teacherPwdModal.addEventListener('click', (e) => {
    if (e.target === teacherPwdModal) closeTeacherPwdModal();
  });
  teacherPwdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitTeacherPwd();
    }
  });

  teacherUnlockBtn.addEventListener('click', () => {
    if (progress.teacherUnlock) {
      progress.teacherUnlock = false;
      saveProgress();
      renderStepNav();
      applyStepConfig(getStepById(currentStepId));
      explainBtn.style.display = isExplainVisible(getStepById(currentStepId)) ? 'inline-flex' : 'none';
      teacherUnlockBtn.textContent = '🔓 全ステージを解放';
      showInfo('🔒 通常モード', 'ひみつステージを隠す通常モードに戻しました。');
    } else {
      teacherPwdInput.value = '';
      teacherPwdError.style.display = 'none';
      teacherPwdModal.classList.add('open');
      setTimeout(() => teacherPwdInput.focus(), 60);
    }
  });

  resetProgressBtn.addEventListener('click', () => {
    if (confirm('すべてのクリア記録をリセットして、ステップ1からやり直しますか？')) {
      progress = {
        schemaVersion: 4,
        cleared: [],
        clearedChallenges: [],
        challengeXmls: {},
        challengeIdxByGroup: { circle: 0, grade6: 0 },
        teacherUnlock: false,
        currentStepId: 1
      };
      failCounts = {};
      saveProgress();
      teacherUnlockBtn.textContent = '🔓 全ステージを解放';
      settingsModal.classList.remove('open');
      isInitialized = false;
      selectStep(1);
      isInitialized = true;
    }
  });

  // 初期表示
  teacherUnlockBtn.textContent = progress.teacherUnlock ? '🔒 ひみつを隠す（通常）' : '🔓 全ステージを解放';
  selectStep(currentStepId);
  isInitialized = true;
})();
