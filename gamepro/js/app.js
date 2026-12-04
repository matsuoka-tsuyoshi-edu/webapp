/**
 * app.js
 * メインアプリケーション制御（Blockly・スモールステップ・実行・自作画像・先生モード・PWA）
 */
(function () {
  const App = window.YoukaiApp;
  const STORAGE_KEY = 'youkaishoot_progress_v1';
  const TEACHER_PASSWORD = 'youkai';

  // DOM 参照
  const stepNavEl = document.getElementById('stepNav');
  const missionBadgeEl = document.getElementById('missionBadge');
  const missionTitleEl = document.getElementById('missionTitle');
  const missionDescEl = document.getElementById('missionDesc');
  const runBtn = document.getElementById('runBtn');
  const resetBtn = document.getElementById('resetBtn');
  const explainBtn = document.getElementById('explainBtn');
  const hintBtn = document.getElementById('hintBtn');
  const imagesBtn = document.getElementById('imagesBtn');
  const renderModeBtn = document.getElementById('renderModeBtn');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const settingsBtn = document.getElementById('settingsBtn');
  const stageFeedbackEl = document.getElementById('stageFeedback');
  const freeConfigBar = document.getElementById('freeConfigBar');

  // HUD
  const hudCoordEl = document.getElementById('hudCoord');
  const hudOfudaEl = document.getElementById('hudOfuda');
  const hudRemainEl = document.getElementById('hudRemain');
  const hudScoreEl = document.getElementById('hudScore');
  const hudLifeEl = document.getElementById('hudLife');

  // コントローラーボタン
  const padLeftBtn = document.getElementById('padLeftBtn');
  const padRightBtn = document.getElementById('padRightBtn');
  const padShootBtn = document.getElementById('padShootBtn');

  // モーダル群
  const explainModal = document.getElementById('explainModal');
  const explainModalTitle = document.getElementById('explainModalTitle');
  const explainModalBody = document.getElementById('explainModalBody');
  const closeExplainBtn = document.getElementById('closeExplainBtn');
  const okExplainBtn = document.getElementById('okExplainBtn');

  const clearModal = document.getElementById('clearModal');
  const clearEmojiEl = document.getElementById('clearEmoji');
  const clearTitleEl = document.getElementById('clearTitle');
  const clearMessageEl = document.getElementById('clearMessage');
  const unlockBannerEl = document.getElementById('unlockBanner');
  const closeClearBtn = document.getElementById('closeClearBtn');
  const replayStepBtn = document.getElementById('replayStepBtn');
  const nextStepBtn = document.getElementById('nextStepBtn');

  const imagesModal = document.getElementById('imagesModal');
  const closeImagesBtn = document.getElementById('closeImagesBtn');
  const okImagesBtn = document.getElementById('okImagesBtn');
  const currentRenderModeLabel = document.getElementById('currentRenderModeLabel');
  const selectBoxModeBtn = document.getElementById('selectBoxModeBtn');
  const selectImgModeBtn = document.getElementById('selectImgModeBtn');
  const imageSlotGrid = document.getElementById('imageSlotGrid');
  const resetAllImagesBtn = document.getElementById('resetAllImagesBtn');

  const settingsModal = document.getElementById('settingsModal');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const installAppRow = document.getElementById('installAppRow');
  const installAppBtn = document.getElementById('installAppBtn');
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  const netStatusLabel = document.getElementById('netStatusLabel');
  const clearCacheBtn = document.getElementById('clearCacheBtn');
  const teacherUnlockBtn = document.getElementById('teacherUnlockBtn');
  const resetProgressBtn = document.getElementById('resetProgressBtn');

  const teacherPwdModal = document.getElementById('teacherPwdModal');
  const closeTeacherPwdBtn = document.getElementById('closeTeacherPwdBtn');
  const cancelTeacherPwdBtn = document.getElementById('cancelTeacherPwdBtn');
  const submitTeacherPwdBtn = document.getElementById('submitTeacherPwdBtn');
  const teacherPwdInput = document.getElementById('teacherPwdInput');
  const teacherPwdError = document.getElementById('teacherPwdError');

  const infoModal = document.getElementById('infoModal');
  const infoTitleEl = document.getElementById('infoModalTitle');
  const infoBodyEl = document.getElementById('infoModalBody');
  const closeInfoBtn = document.getElementById('closeInfoBtn');
  const okInfoBtn = document.getElementById('okInfoBtn');

  // 進捗ロード
  let progress = {
    cleared: [],
    teacherUnlock: false,
    currentStepId: 1,
    stepXmls: {},
    soundOn: true
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      progress = Object.assign(progress, saved);
    }
  } catch (e) {}

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (e) {}
  }

  // 1. Blockly 初期化
  const blocksApi = App.initBlocks();
  const blocklyDiv = document.getElementById('blocklyDiv');
  const workspace = Blockly.inject(blocklyDiv, {
    toolbox: App.getToolboxXml('step1'),
    media: './vendor/blockly/media/',
    scrollbars: true,
    trashcan: true,
    sounds: true,
    grid: { spacing: 20, length: 3, colour: '#e2e8f0', snap: true },
    zoom: { controls: true, wheel: false, startScale: 0.9, maxScale: 1.4, minScale: 0.55, scaleSpeed: 1.1 },
    move: { scrollbars: true, drag: true, wheel: false }
  });

  // 2. 画像マネージャ・ゲームエンジン初期化
  const imageManager = App.createImageManager();
  let feedbackTimer = null;

  function showStageFeedback(text, kind) {
    stageFeedbackEl.textContent = text;
    stageFeedbackEl.className = 'stage-feedback visible' + (kind ? ' ' + kind : '');
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      stageFeedbackEl.classList.remove('visible');
    }, 4500);
  }

  const engine = App.createEngine({
    canvas: document.getElementById('gameCanvas'),
    imageManager,
    onHudUpdate: (hud) => {
      hudCoordEl.textContent = `x: ${hud.playerX}`;
      hudOfudaEl.textContent = `お札: ${hud.ofudaCount}`;
      hudRemainEl.textContent = `妖怪: ${hud.remainCount}`;
      hudScoreEl.textContent = `スコア: ${hud.score}`;
      if (hud.showLife) {
        hudLifeEl.style.display = 'inline-block';
        const hearts = '♥'.repeat(Math.max(0, hud.life)) + '♡'.repeat(Math.max(0, 3 - hud.life));
        hudLifeEl.textContent = `集中力: ${hearts}`;
      } else {
        hudLifeEl.style.display = 'none';
      }
    },
    onFeedback: (msg, kind) => {
      showStageFeedback(msg, kind);
      updateRunBtnUI();
    },
    onClear: (step, score) => {
      updateRunBtnUI();
      if (!progress.cleared.includes(step.id)) {
        progress.cleared.push(step.id);
      }
      saveProgress();
      renderStepNav();
      App.launchConfetti();

      clearEmojiEl.textContent = step.id >= 7 ? '🏆✨' : '🧿✨';
      clearTitleEl.textContent = `${step.badge} クリア！`;
      clearMessageEl.textContent = `${step.clearMessage}\n（スコア: ${score} 点）`;

      const nextStep = getStepById(step.id + 1);
      if (nextStep && nextStep.isSecret && nextStep.unlockAfter === step.id) {
        unlockBannerEl.style.display = 'block';
        unlockBannerEl.textContent = `🔓 新ステージ「${nextStep.shortName}」が解放されました！`;
      } else {
        unlockBannerEl.style.display = 'none';
      }

      nextStepBtn.style.display = nextStep ? 'inline-flex' : 'none';
      clearModal.classList.add('open');
    }
  });

  engine.setSoundEnabled(progress.soundOn !== false);
  updateSoundBtnUI();

  // 3. PWA初期化
  function updateNetworkLabel() {
    const online = navigator.onLine;
    netStatusLabel.textContent = online
      ? 'オンライン：キャッシュを削除して最新版を読み込めます。'
      : 'オフライン：端末内のキャッシュで動作中です。';
  }

  const pwa = App.initPWA({
    onInstallAvailable: (canInstall) => {
      installAppRow.style.display = canInstall ? 'flex' : 'none';
    },
    onStatusChange: updateNetworkLabel,
    onViewportResize: () => {
      Blockly.svgResize(workspace);
    }
  });
  updateNetworkLabel();

  // 4. ステップ管理
  let currentStepId = progress.currentStepId || 1;
  let isSwitchingStep = false;

  function getStepById(id) {
    return App.STEPS.find((s) => s.id === id) || App.STEPS[0];
  }

  function isStepUnlocked(step) {
    if (!step.isSecret) return true;
    if (progress.teacherUnlock) return true;
    return progress.cleared.includes(step.unlockAfter);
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
      if (step.isSecret && unlocked) btn.classList.add('secret-unlocked');
      btn.textContent = unlocked ? step.shortName : `🔒 ${step.shortName}`;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          showInfo('🔒 まだロックされています', `ステップ ${step.unlockAfter} をクリアすると挑戦できるようになります！（先生モードで先行解放も可能）`);
          return;
        }
        selectStep(step.id);
      });
      stepNavEl.appendChild(btn);
    });
  }

  function saveCurrentStepXml() {
    if (!isSwitchingStep) {
      try {
        const xmlDom = Blockly.Xml.workspaceToDom(workspace);
        progress.stepXmls[currentStepId] = Blockly.Xml.domToText(xmlDom);
        saveProgress();
      } catch (e) {}
    }
  }

  workspace.addChangeListener((e) => {
    if (!e.isUiEvent && !isSwitchingStep) {
      saveCurrentStepXml();
    }
  });

  function loadWorkspaceXml(xmlStr) {
    workspace.clear();
    if (xmlStr && xmlStr.trim()) {
      try {
        const dom = Blockly.utils.xml.textToDom(xmlStr);
        Blockly.Xml.domToWorkspace(dom, workspace);
      } catch (err) {
        try {
          const dom = Blockly.Xml.textToDom(xmlStr);
          Blockly.Xml.domToWorkspace(dom, workspace);
        } catch (e2) {}
      }
    }
  }

  function selectStep(stepId) {
    const step = getStepById(stepId);
    isSwitchingStep = true;
    currentStepId = step.id;
    progress.currentStepId = step.id;
    saveProgress();

    missionBadgeEl.textContent = step.badge;
    missionTitleEl.textContent = step.title;
    missionDescEl.textContent = step.desc;
    explainBtn.style.display = step.hasExplain ? 'inline-flex' : 'none';
    freeConfigBar.style.display = step.isFree ? 'flex' : 'none';

    workspace.updateToolbox(App.getToolboxXml(step.toolboxMode));
    const savedXml = progress.stepXmls[step.id];
    loadWorkspaceXml(savedXml !== undefined ? savedXml : step.defaultXml);

    engine.setStep(step);
    updateRunBtnUI();
    renderStepNav();
    setTimeout(() => {
      Blockly.svgResize(workspace);
      isSwitchingStep = false;
    }, 30);

    if (step.explainPromptOnEnter && !progress.cleared.includes(step.id)) {
      openExplainModal(step.explainKey);
    }
  }

  // 5. 実行 / 停止 / リセット
  function updateRunBtnUI() {
    if (engine.isRunning()) {
      runBtn.textContent = '■ 停止';
      runBtn.classList.add('running');
    } else {
      runBtn.textContent = '▶ 実行';
      runBtn.classList.remove('running');
    }
  }

  function runProgram() {
    if (engine.isRunning()) {
      engine.stop();
      updateRunBtnUI();
      showStageFeedback('一時停止しました。ブロックを調整して「▶ 実行」を押せます。', '');
      return;
    }

    const compiled = blocksApi.compileWorkspace(workspace);
    if (compiled.error) {
      showStageFeedback('ブロックの組み立てにエラーがあります。つながりを確認してね！', 'error');
      return;
    }
    if (compiled.eventCount === 0) {
      showStageFeedback('紫色のイベントブロック（「〜が押されたとき」など）を置いてみよう！', 'error');
      return;
    }

    stageFeedbackEl.classList.remove('visible');
    engine.start(compiled.handlers);
    updateRunBtnUI();
  }

  runBtn.addEventListener('click', runProgram);

  resetBtn.addEventListener('click', () => {
    engine.resetStage();
    updateRunBtnUI();
    showStageFeedback('ステージを最初の状態に戻しました。（ブロックを初期状態に戻したいときは「設定」ではなくそのまま編集できます）', '');
  });

  // 自由制作モードのコンフィグ
  const freeEnemyColsEl = document.getElementById('freeEnemyCols');
  const freeMaxShotsEl = document.getElementById('freeMaxShots');
  const freeEnemyAttackEl = document.getElementById('freeEnemyAttack');

  function syncFreeConfig() {
    engine.setFreeConfig({
      cols: Number(freeEnemyColsEl.value) || 4,
      maxShots: Number(freeMaxShotsEl.value) || 3,
      enemyAttack: !!freeEnemyAttackEl.checked
    });
  }
  freeEnemyColsEl.addEventListener('change', syncFreeConfig);
  freeMaxShotsEl.addEventListener('change', syncFreeConfig);
  freeEnemyAttackEl.addEventListener('change', syncFreeConfig);

  // 6. マルチタッチ対応ゲームコントローラー + キーボード
  function bindHoldButton(btn, key) {
    const activePointers = new Set();
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePointers.add(e.pointerId);
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      btn.classList.add('pressed');
      engine.setInput(key, true);
    });
    const release = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        btn.classList.remove('pressed');
        engine.setInput(key, false);
      }
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  }

  bindHoldButton(padLeftBtn, 'left');
  bindHoldButton(padRightBtn, 'right');

  padShootBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    padShootBtn.classList.add('pressed');
    engine.triggerShoot();
  });
  const releaseShoot = () => padShootBtn.classList.remove('pressed');
  padShootBtn.addEventListener('pointerup', releaseShoot);
  padShootBtn.addEventListener('pointercancel', releaseShoot);

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      engine.setInput('left', true);
      padLeftBtn.classList.add('pressed');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      engine.setInput('right', true);
      padRightBtn.classList.add('pressed');
    } else if (e.key === ' ' || e.key === 'Spacebar') {
      if (engine.isRunning()) {
        e.preventDefault();
        engine.triggerShoot();
        padShootBtn.classList.add('pressed');
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      engine.setInput('left', false);
      padLeftBtn.classList.remove('pressed');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      engine.setInput('right', false);
      padRightBtn.classList.remove('pressed');
    } else if (e.key === ' ' || e.key === 'Spacebar') {
      padShootBtn.classList.remove('pressed');
    }
  });

  // 7. 描画モード（■枠 vs イラスト/自作画像）と画像アップロードモーダル
  function updateRenderModeUI() {
    const mode = imageManager.getRenderMode();
    if (mode === 'box') {
      renderModeBtn.textContent = '■ 枠表示';
      renderModeBtn.classList.remove('image-mode');
      currentRenderModeLabel.textContent = '■・枠モード（図形で考えよう）';
    } else {
      renderModeBtn.textContent = '🎨 画像表示';
      renderModeBtn.classList.add('image-mode');
      currentRenderModeLabel.textContent = '🎨 イラスト・自作画像モード';
    }
    engine.render();
  }

  function renderImageSlots() {
    imageSlotGrid.innerHTML = '';
    imageManager.SLOTS.forEach((slot) => {
      const card = document.createElement('div');
      card.className = 'image-slot-card';

      const dataUrl = imageManager.getCustomDataUrl(slot.id);
      const previewHtml = dataUrl
        ? `<img src="${dataUrl}" alt="${slot.label}">`
        : `<span style="display:inline-block;width:24px;height:24px;border:2px solid ${slot.defaultColor};background:${slot.defaultColor}33;"></span>`;

      card.innerHTML = `
        <div class="image-slot-head">
          <div class="image-slot-preview">${previewHtml}</div>
          <div>
            <div class="image-slot-title">${slot.label}</div>
            <div class="image-slot-sub">${dataUrl ? '自作画像を設定中' : slot.sub}</div>
          </div>
        </div>
        <div class="image-slot-actions">
          <label class="file-btn-label">📁 画像を選ぶ
            <input type="file" accept="image/*" data-slot="${slot.id}">
          </label>
          <button type="button" class="btn btn-secondary" data-clear="${slot.id}" style="padding:5px 9px;font-size:0.76rem;">戻す</button>
        </div>
      `;
      imageSlotGrid.appendChild(card);
    });

    imageSlotGrid.querySelectorAll('input[type="file"]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const slotId = inp.getAttribute('data-slot');
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          await imageManager.loadImageFile(slotId, file);
          renderImageSlots();
          updateRenderModeUI();
        } catch (err) {
          showInfo('画像エラー', '画像を読み込めませんでした。PNGやJPG形式の画像を選んでください。');
        }
      });
    });

    imageSlotGrid.querySelectorAll('button[data-clear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        imageManager.clearSlot(btn.getAttribute('data-clear'));
        renderImageSlots();
        updateRenderModeUI();
      });
    });
  }

  renderModeBtn.addEventListener('click', () => {
    imageManager.toggleRenderMode();
    updateRenderModeUI();
  });

  imagesBtn.addEventListener('click', () => {
    renderImageSlots();
    updateRenderModeUI();
    imagesModal.classList.add('open');
  });
  closeImagesBtn.addEventListener('click', () => imagesModal.classList.remove('open'));
  okImagesBtn.addEventListener('click', () => imagesModal.classList.remove('open'));
  selectBoxModeBtn.addEventListener('click', () => {
    imageManager.setRenderMode('box');
    updateRenderModeUI();
  });
  selectImgModeBtn.addEventListener('click', () => {
    imageManager.setRenderMode('image');
    updateRenderModeUI();
  });
  resetAllImagesBtn.addEventListener('click', () => {
    if (confirm('読み込んだ画像をすべて消去し、■・枠モードに戻しますか？')) {
      imageManager.clearAll();
      renderImageSlots();
      updateRenderModeUI();
    }
  });
  imagesModal.addEventListener('click', (e) => {
    if (e.target === imagesModal) imagesModal.classList.remove('open');
  });

  // 8. 解説・ヒント・クリアモーダル
  function openExplainModal(key) {
    const data = App.EXPLAINS[key];
    if (!data) return;
    explainModalTitle.textContent = data.title;
    explainModalBody.innerHTML = data.html;
    explainModal.classList.add('open');
    if (data.hasPartialSim) {
      App.mountExplainInteractive(explainModalBody);
    }
  }

  explainBtn.addEventListener('click', () => {
    const step = getStepById(currentStepId);
    openExplainModal(step.explainKey || 'step1');
  });
  closeExplainBtn.addEventListener('click', () => explainModal.classList.remove('open'));
  okExplainBtn.addEventListener('click', () => explainModal.classList.remove('open'));
  explainModal.addEventListener('click', (e) => {
    if (e.target === explainModal) explainModal.classList.remove('open');
  });

  hintBtn.addEventListener('click', () => {
    const step = getStepById(currentStepId);
    showInfo(`💡 ${step.badge} のヒント`, step.hint);
  });

  closeClearBtn.addEventListener('click', () => clearModal.classList.remove('open'));
  replayStepBtn.addEventListener('click', () => {
    clearModal.classList.remove('open');
    engine.resetStage();
    updateRunBtnUI();
  });
  nextStepBtn.addEventListener('click', () => {
    clearModal.classList.remove('open');
    const next = getStepById(currentStepId + 1);
    if (next && next.id !== currentStepId) {
      selectStep(next.id);
    }
  });

  // 9. 情報・設定・全画面・キャッシュ削除・先生モード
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
        showInfo('📺 全画面表示', 'すでにホーム画面アプリ（全画面モード）で動作しています！');
      } else {
        showInfo(
          '📱 iPad / Safari で全画面にする方法',
          'iPad の Safari では、画面上部の <strong>「共有ボタン（□に↑）」</strong> をタップして <strong>「ホーム画面に追加」</strong> を選ぶと、アドレスバーなしの大画面アプリとして使えます！'
        );
      }
    }
  });

  function updateSoundBtnUI() {
    const on = engine.getSoundEnabled();
    soundToggleBtn.textContent = on ? '🔊 効果音：ON' : '🔇 効果音：OFF';
  }
  soundToggleBtn.addEventListener('click', () => {
    const next = !engine.getSoundEnabled();
    engine.setSoundEnabled(next);
    progress.soundOn = next;
    saveProgress();
    updateSoundBtnUI();
  });

  settingsBtn.addEventListener('click', () => {
    updateNetworkLabel();
    settingsModal.classList.add('open');
  });
  closeSettingsBtn.addEventListener('click', () => settingsModal.classList.remove('open'));
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) settingsModal.classList.remove('open');
  });

  installAppBtn.addEventListener('click', async () => {
    await pwa.triggerInstall();
    settingsModal.classList.remove('open');
  });

  clearCacheBtn.addEventListener('click', async () => {
    if (confirm('アプリのキャッシュをすべて削除して最新版を再読み込みしますか？（クリア記録と自作画像は残ります）')) {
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
      teacherUnlockBtn.textContent = '🔒 通常モードに戻す';
      closeTeacherPwdModal();
      settingsModal.classList.remove('open');
      showInfo('🔓 先生モード', 'すべてのステージを解放しました。（初期パスワード：youkai）');
    } else {
      teacherPwdError.textContent = 'パスワードが違います。';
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
      teacherUnlockBtn.textContent = '🔓 全ステージ解放';
      showInfo('🔒 通常モード', 'ステップ順の解放モードに戻しました。');
    } else {
      teacherPwdInput.value = '';
      teacherPwdError.style.display = 'none';
      teacherPwdModal.classList.add('open');
      setTimeout(() => teacherPwdInput.focus(), 60);
    }
  });

  resetProgressBtn.addEventListener('click', () => {
    if (confirm('すべてのクリア記録と各ステップのブロックを初期状態に戻しますか？')) {
      progress = {
        cleared: [],
        teacherUnlock: false,
        currentStepId: 1,
        stepXmls: {},
        soundOn: progress.soundOn
      };
      saveProgress();
      teacherUnlockBtn.textContent = '🔓 全ステージ解放';
      settingsModal.classList.remove('open');
      selectStep(1);
    }
  });

  // 10. 初期描画
  teacherUnlockBtn.textContent = progress.teacherUnlock ? '🔒 通常モードに戻す' : '🔓 全ステージ解放';
  updateRenderModeUI();
  selectStep(currentStepId);
})();
