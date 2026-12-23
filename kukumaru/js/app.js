(function (global) {
  'use strict';

  var APP_VERSION = '1.5.0-20261223';

  function $(id) {
    return document.getElementById(id);
  }

  function init() {
    var appEl = $('app');
    var canvas = $('game-canvas');
    var boardFrame = $('board-frame');

    var hudTime = $('hud-time');
    var cardTime = $('card-time');
    var hudScore = $('hud-score');
    var hudCombo = $('hud-combo');
    var cardCombo = $('card-combo');
    var hudBest = $('hud-best');
    var titleBest = $('title-best');
    var titleBestLabel = $('title-best-label');

    var feverBox = $('fever-box');
    var feverBadge = $('fever-badge');
    var feverTrack = $('fever-track');
    var feverFill = $('fever-fill');

    var targetDansLabel = $('target-dans-label');
    var cooldownChips = $('cooldown-chips');
    var cooldownRule = $('cooldown-rule');

    var topEqBar = $('top-equation-bar');
    var eqSlotFirst = $('eq-slot-first');
    var eqSlotFactor = $('eq-slot-factor');
    var eqSlotProd = $('eq-slot-prod');
    var eqHint = $('eq-hint');

    var overlayTitle = $('overlay-title');
    var overlayRoulette = $('overlay-roulette');
    var overlayResult = $('overlay-result');
    var rouletteTitle = $('roulette-title');
    var rouletteActions = $('roulette-actions');
    var rouletteSkipHint = $('roulette-skip-hint');
    var btnRouletteGo = $('btn-roulette-go');
    var feverToast = $('fever-toast');
    var bonusToast = $('bonus-toast');
    var globalToast = $('global-toast');

    var subEasy = $('sub-easy');
    var subChallenge = $('sub-challenge');
    var subHard = $('sub-hard');

    var modalInfo = $('modal-info');
    var btnInfo = $('btn-info');
    var btnInfoClose = $('btn-info-close');
    var btnClearCache = $('btn-clear-cache');
    var modalQr = $('modal-qr');
    var btnQr = $('btn-qr');
    var btnQrClose = $('btn-qr-close');
    var btnQrCopy = $('btn-qr-copy');
    var qrCanvas = $('qr-canvas');
    var qrUrlText = $('qr-url-text');
    var qrFileNote = $('qr-file-note');
    var btnSound = $('btn-sound');
    var btnFullscreen = $('btn-fullscreen');
    var btnInstall = $('btn-install');

    var sound = new global.KukuTsumu.SoundManager();
    var toastTimer = null;

    function syncBgmForState(phase, difficulty, isFever) {
      if (phase === 'playing') {
        if (isFever) {
          sound.setBgmTrack('fever', false);
        } else {
          var key = (difficulty === 'hard' || difficulty === 'challenge') ? difficulty : 'easy';
          sound.setBgmTrack(key, false);
        }
      } else {
        sound.setBgmTrack('title', false);
      }
    }
    syncBgmForState('title', 'easy', false);

    function unlockAudioOnce() {
      sound.unlock();
    }
    document.addEventListener('pointerdown', unlockAudioOnce, { once: true, passive: true });
    document.addEventListener('keydown', unlockAudioOnce, { once: true });

    function showGlobalToast(msg, durationMs) {
      globalToast.textContent = msg;
      globalToast.classList.remove('hidden');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        globalToast.classList.add('hidden');
      }, durationMs || 3000);
    }

    function flashBoardToast(el, text) {
      el.textContent = text;
      el.classList.add('hidden');
      void el.offsetWidth;
      el.classList.remove('hidden');
      setTimeout(function () {
        el.classList.add('hidden');
      }, 980);
    }

    function formatBestSettingLabel(eng) {
      var diff = eng.difficultyLabel || (eng.difficulty === 'easy' ? 'じっくり' : (eng.difficulty === 'challenge' ? 'チャレンジ' : 'ハード'));
      if (eng.difficulty === 'easy') {
        diff += '(' + eng.easyDan + 'のだん)';
      } else if (eng.difficulty === 'challenge') {
        diff += '(' + (eng.challengeGroup === 'high' ? '6〜9' : '2〜5') + ')';
      }
      return diff + '・' + eng.durationMin + '分';
    }

    var renderer = null;

    var engine = new global.KukuTsumu.KukuEngine(sound, {
      onPhaseChange: function (phase) {
        appEl.setAttribute('data-screen', phase);
        overlayTitle.classList.toggle('hidden', phase !== 'title');
        overlayResult.classList.toggle('hidden', phase !== 'result');
        if (phase !== 'playing') {
          boardFrame.classList.remove('is-fever');
        }
        syncBgmForState(phase, engine.difficulty, engine.feverTimer > 0);
        if (renderer) {
          global.requestAnimationFrame(function () {
            renderer.resize();
          });
        }
      },
      onBoardConfigChange: function (cfg) {
        appEl.setAttribute('data-difficulty', cfg.id);
        boardFrame.setAttribute('data-difficulty', cfg.id);
        if (renderer) {
          renderer.resize();
          global.requestAnimationFrame(function () {
            renderer.resize();
          });
        }
      },
      onHUD: function (h) {
        var displaySec = Math.max(0, Math.ceil(h.timeLeft));
        hudTime.textContent = String(displaySec);
        cardTime.classList.toggle('is-urgent', engine.phase === 'playing' && h.timeLeft <= 10 && h.timeLeft > 0);
        cardTime.classList.toggle('is-bonus-time', !!h.bonusTimeFlash);

        hudScore.textContent = h.score.toLocaleString('ja-JP');
        hudCombo.textContent = String(h.combo);
        cardCombo.classList.toggle('is-hot', h.combo >= 3);

        hudBest.textContent = h.bestScore.toLocaleString('ja-JP');
        titleBest.textContent = h.bestScore.toLocaleString('ja-JP');
        titleBestLabel.textContent = formatBestSettingLabel(h);

        appEl.setAttribute('data-difficulty', h.difficulty);
        boardFrame.setAttribute('data-difficulty', h.difficulty);

        if (h.targetDans) renderHudTargetDans(h.targetDans);
        renderCooldownChips(h.cooldownList, h.cooldownCount);

        feverBox.classList.toggle('is-fever', h.isFever);
        feverBadge.classList.toggle('hidden', !h.isFever);
        boardFrame.classList.toggle('is-fever', engine.phase === 'playing' && h.isFever);
        feverFill.style.width = h.feverPct.toFixed(1) + '%';
        feverTrack.setAttribute('aria-valuenow', String(Math.round(h.feverPct)));
        syncBgmForState(engine.phase, h.difficulty, h.isFever);
      },
      onEquation: function (preview) {
        topEqBar.className = 'top-equation-bar';
        if (preview.state === 'valid') topEqBar.classList.add('is-valid');
        else if (preview.state === 'hard') topEqBar.classList.add('is-hard');
        else if (preview.state === 'invalid') topEqBar.classList.add('is-invalid');
        else if (preview.state === 'cooldown') topEqBar.classList.add('is-cooldown');

        var slots = preview.slots || { first: '?', factor: '?', prod: '?' };
        eqSlotFirst.textContent = slots.first;
        eqSlotFactor.textContent = slots.factor;
        eqSlotProd.textContent = slots.prod;
        eqSlotFirst.classList.toggle('is-filled', slots.first !== '?');
        eqSlotFactor.classList.toggle('is-filled', slots.factor !== '?');
        eqSlotProd.classList.toggle('is-filled', slots.prod !== '?');

        eqHint.textContent = preview.hint || '①しゅやく → ②かける数 → ③こたえ！';
      },
      onFeverToast: function (text) {
        flashBoardToast(feverToast, text);
      },
      onBonusToast: function (text) {
        flashBoardToast(bonusToast, text);
      },
      onNeedTargetDan: function (dans) {
        showGlobalToast('① まず ' + dans.join('・') + ' からえらんでね！', 1800);
      },
      onNeedFactor: function () {
        showGlobalToast('② かける数（2〜9）をえらんでね！', 1800);
      },
      onCooldownBlocked: function (ev, rem) {
        showGlobalToast(ev.a + '×' + ev.b + ' はおやすみ中！あと' + rem + '回べつをけしてね', 2200);
      },
      onResult: function (res) {
        $('res-meta-label').textContent = res.difficultyLabel + '・' + res.durationMin + '分';
        $('res-rank').textContent = res.rank;
        $('res-score').textContent = res.score.toLocaleString('ja-JP');
        $('res-new-best').classList.toggle('hidden', !res.newBest);
        $('res-clears').textContent = String(res.clears);
        $('res-max-combo').textContent = String(res.maxCombo);
        $('res-hero').textContent = String(res.heroPairCount || 0);
        $('res-hard-fever').textContent = res.hardCount + ' / ' + res.feverCount;

        var histEl = $('res-history');
        var histWrap = $('res-history-wrap');
        histEl.innerHTML = '';
        if (res.history && res.history.length > 0) {
          histWrap.classList.remove('hidden');
          for (var i = 0; i < res.history.length; i++) {
            var item = res.history[i];
            var chip = document.createElement('span');
            chip.className = 'hist-chip' + (item.isHard ? ' is-hard' : '');
            chip.textContent = item.text;
            histEl.appendChild(chip);
          }
        } else {
          histWrap.classList.add('hidden');
        }
      }
    });

    renderer = new global.KukuTsumu.KukuRenderer(canvas, engine);
    appEl.setAttribute('data-difficulty', engine.difficulty);
    boardFrame.setAttribute('data-difficulty', engine.difficulty);

    var tutorial = global.KukuTsumu.TutorialController
      ? new global.KukuTsumu.TutorialController(sound, {
          onStartGame: function () {
            launchGameFlow();
          },
          onClose: function () {
            syncBgmForState(engine.phase, engine.difficulty, engine.feverTimer > 0);
          }
        })
      : null;

    // Draw adorable Suika-style character showcase on the title logo canvas
    function renderTitleLogo() {
      var logoCanvas = $('logo-canvas');
      if (!logoCanvas || !global.KukuTsumu.drawCharacterIcon) return;
      var dpr = Math.min(2.5, global.devicePixelRatio || 1);
      var lw = 280;
      var lh = 84;
      logoCanvas.width = Math.round(lw * dpr);
      logoCanvas.height = Math.round(lh * dpr);
      var lctx = logoCanvas.getContext('2d');
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lctx.clearRect(0, 0, lw, lh);

      var drawIcon = global.KukuTsumu.drawCharacterIcon;
      drawIcon(lctx, 3, 42, 48, 22);
      drawIcon(lctx, 4, 114, 46, 25);
      drawIcon(lctx, 12, 192, 44, 29);
      drawIcon(lctx, 81, 252, 44, 22);

      lctx.font = '900 22px "Hiragino Maru Gothic ProN", "Yu Gothic UI", system-ui, sans-serif';
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';
      lctx.lineWidth = 4;
      lctx.strokeStyle = '#fff';
      lctx.strokeText('×', 77, 46);
      lctx.strokeText('=', 151, 46);
      lctx.fillStyle = '#E07A16';
      lctx.fillText('×', 77, 46);
      lctx.fillText('=', 151, 46);
    }
    renderTitleLogo();

    // Render target dans inside HUD bar (1 / 2 / 3 large characters)
    var lastRenderedDansKey = '';
    function drawCharOnCanvas(cv, val, cssSize) {
      if (!cv || !global.KukuTsumu.drawCharacterIcon) return;
      var dpr = Math.min(2.5, global.devicePixelRatio || 1);
      cv.width = Math.round(cssSize * dpr);
      cv.height = Math.round(cssSize * dpr);
      var cx = cv.getContext('2d');
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, cssSize, cssSize);
      global.KukuTsumu.drawCharacterIcon(cx, val, cssSize * 0.5, cssSize * 0.56, cssSize * 0.38);
    }

    function renderHudTargetDans(dans) {
      var list = dans || [];
      var key = list.join(',');
      if (key === lastRenderedDansKey) return;
      lastRenderedDansKey = key;

      targetDansLabel.textContent = list.length === 1 ? 'えらんだだん' : 'きょうのだん';
      for (var di = 0; di < 3; di++) {
        var cv = $('hud-dan-' + di);
        if (!cv) continue;
        if (di < list.length) {
          cv.classList.remove('hidden');
          drawCharOnCanvas(cv, list[di], 80);
        } else {
          cv.classList.add('hidden');
        }
      }
    }

    // Render resting cooldown cards (big formula + remaining count underneath)
    var lastCooldownKey = '';
    function renderCooldownChips(list, maxCd) {
      var items = list || [];
      var cdLabel = maxCd || 2;
      var key = cdLabel + '|' + items.map(function (x) { return x.key + ':' + x.label + ':' + x.remaining; }).join(',');
      if (key === lastCooldownKey) return;
      lastCooldownKey = key;
      if (cooldownRule) {
        cooldownRule.textContent = cdLabel + '回けすとふっかつ';
      }
      if (!cooldownChips) return;
      if (items.length === 0) {
        cooldownChips.innerHTML = '<span class="cooldown-empty">まだないよ</span>';
        return;
      }
      var html = '';
      for (var i = 0; i < items.length; i++) {
        var soonCls = items[i].remaining === 1 ? ' is-soon' : '';
        html += '<div class="cooldown-card' + soonCls + '">'
          + '<span class="cooldown-eq">' + items[i].label + '</span>'
          + '<span class="cooldown-rem">あと ' + items[i].remaining + ' 回</span>'
          + '</div>';
      }
      cooldownChips.innerHTML = html;
    }

    // Settings UI sync (time, difficulty, easy dan, challenge group)
    function syncSettingsUI() {
      var timeBtns = document.querySelectorAll('[data-time]');
      for (var i = 0; i < timeBtns.length; i++) {
        var tv = parseInt(timeBtns[i].getAttribute('data-time'), 10);
        timeBtns[i].classList.toggle('is-active', tv === engine.durationMin);
      }

      var diffBtns = document.querySelectorAll('[data-difficulty]');
      for (var d = 0; d < diffBtns.length; d++) {
        if (!diffBtns[d].matches('.seg-btn')) continue;
        diffBtns[d].classList.toggle('is-active', diffBtns[d].getAttribute('data-difficulty') === engine.difficulty);
      }

      subEasy.classList.toggle('hidden', engine.difficulty !== 'easy');
      subChallenge.classList.toggle('hidden', engine.difficulty !== 'challenge');
      subHard.classList.toggle('hidden', engine.difficulty !== 'hard');

      var danBtns = document.querySelectorAll('[data-easy-dan]');
      for (var e = 0; e < danBtns.length; e++) {
        var dv = parseInt(danBtns[e].getAttribute('data-easy-dan'), 10);
        danBtns[e].classList.toggle('is-active', dv === engine.easyDan);
      }

      var grpBtns = document.querySelectorAll('[data-group]');
      for (var g = 0; g < grpBtns.length; g++) {
        grpBtns[g].classList.toggle('is-active', grpBtns[g].getAttribute('data-group') === engine.challengeGroup);
      }
    }

    var timeBtnsInit = document.querySelectorAll('[data-time]');
    for (var ti = 0; ti < timeBtnsInit.length; ti++) {
      timeBtnsInit[ti].addEventListener('click', function () {
        engine.applySettings({ durationMin: parseInt(this.getAttribute('data-time'), 10) });
        syncSettingsUI();
      });
    }
    var diffBtnsInit = document.querySelectorAll('.seg-btn[data-difficulty]');
    for (var di = 0; di < diffBtnsInit.length; di++) {
      diffBtnsInit[di].addEventListener('click', function () {
        engine.applySettings({ difficulty: this.getAttribute('data-difficulty') });
        syncSettingsUI();
      });
    }
    var danBtnsInit = document.querySelectorAll('[data-easy-dan]');
    for (var ei = 0; ei < danBtnsInit.length; ei++) {
      danBtnsInit[ei].addEventListener('click', function () {
        engine.applySettings({ easyDan: parseInt(this.getAttribute('data-easy-dan'), 10) });
        syncSettingsUI();
      });
    }
    var grpBtnsInit = document.querySelectorAll('[data-group]');
    for (var gi = 0; gi < grpBtnsInit.length; gi++) {
      grpBtnsInit[gi].addEventListener('click', function () {
        engine.applySettings({ challengeGroup: this.getAttribute('data-group') });
        syncSettingsUI();
      });
    }
    syncSettingsUI();

    // Vertical Scrolling Character Roulette (Challenge: 2 reels / Hard: 3 reels)
    var rouletteState = null;

    function drawReelFrame(cv, pool, offsetPos) {
      if (!cv || !global.KukuTsumu.drawCharacterIcon || !pool || pool.length === 0) return;
      var cssW = 90;
      var cssH = 122;
      var dpr = Math.min(2.5, global.devicePixelRatio || 1);
      var targetW = Math.round(cssW * dpr);
      var targetH = Math.round(cssH * dpr);
      if (cv.width !== targetW || cv.height !== targetH) {
        cv.width = targetW;
        cv.height = targetH;
      }
      var ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      var cellH = 86;
      var centerY = cssH * 0.52;
      var len = pool.length;
      var baseIdx = Math.floor(offsetPos);
      var frac = offsetPos - baseIdx;

      for (var k = -1; k <= 1; k++) {
        var idx = ((baseIdx - k) % len + len) % len;
        var val = pool[idx];
        var y = centerY + (k + frac) * cellH;
        if (y < -48 || y > cssH + 48) continue;
        var dist = Math.abs(y - centerY) / cellH;
        var alpha = Math.max(0.18, 1 - dist * 0.72);
        var scale = Math.max(0.76, 1 - dist * 0.22);
        ctx.save();
        ctx.globalAlpha = alpha;
        global.KukuTsumu.drawCharacterIcon(ctx, val, cssW * 0.5, y, 31 * scale);
        ctx.restore();
      }
    }

    function easeOutBackTiny(t) {
      var c1 = 1.05;
      var c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }

    function cancelRouletteAnim() {
      if (!rouletteState) return;
      if (rouletteState.rafId) {
        global.cancelAnimationFrame(rouletteState.rafId);
        rouletteState.rafId = null;
      }
    }

    function revealRouletteConfirm() {
      if (!rouletteState) return;
      cancelRouletteAnim();
      var st = rouletteState;
      st.ready = true;
      for (var i = 0; i < st.count; i++) {
        st.locked[i] = true;
        var tIdx = st.pool.indexOf(st.targets[i]);
        drawReelFrame(st.canvases[i], st.pool, tIdx >= 0 ? tIdx : 0);
        st.labels[i].textContent = st.targets[i] + 'のだん';
        st.slots[i].classList.add('is-locked');
      }
      rouletteSkipHint.classList.add('hidden');
      rouletteActions.classList.remove('hidden');
    }

    function confirmRouletteStart() {
      if (!rouletteState) return;
      var targets = rouletteState.targets;
      cancelRouletteAnim();
      rouletteState = null;
      overlayRoulette.classList.add('hidden');
      rouletteActions.classList.add('hidden');
      lastRenderedDansKey = '';
      renderHudTargetDans(targets);
      engine.startGame(targets);
    }

    function launchGameFlow() {
      sound.unlock();
      cancelRouletteAnim();

      // Easy mode: fixed single dan, jump right into the game!
      if (engine.difficulty === 'easy') {
        var single = [engine.easyDan];
        lastRenderedDansKey = '';
        renderHudTargetDans(single);
        engine.startGame(single);
        return;
      }

      var isChallenge = engine.difficulty === 'challenge';
      var pool = isChallenge
        ? (engine.challengeGroup === 'high' ? [6, 7, 8, 9] : [2, 3, 4, 5])
        : [2, 3, 4, 5, 6, 7, 8, 9];
      var targets = isChallenge
        ? global.KukuTsumu.rollGroupTargetDans(engine.challengeGroup)
        : global.KukuTsumu.rollBalancedTargetDans();
      var count = targets.length;

      rouletteTitle.textContent = isChallenge
        ? ('きょうの2つのだんは…？（' + (engine.challengeGroup === 'high' ? '6〜9' : '2〜5') + '）')
        : 'きょうの3つのだんは…？';
      btnRouletteGo.textContent = 'この' + count + 'つでスタート！';

      overlayTitle.classList.add('hidden');
      overlayResult.classList.add('hidden');
      rouletteActions.classList.add('hidden');
      rouletteSkipHint.classList.remove('hidden');
      overlayRoulette.classList.remove('hidden');
      sound.setBgmTrack('title', false);

      var slots = [$('reel-slot-0'), $('reel-slot-1'), $('reel-slot-2')];
      var canvases = [$('reel-canvas-0'), $('reel-canvas-1'), $('reel-canvas-2')];
      var labels = [$('reel-label-0'), $('reel-label-1'), $('reel-label-2')];

      for (var vis = 0; vis < 3; vis++) {
        slots[vis].classList.toggle('hidden', vis >= count);
      }

      var durations = count === 2 ? [950, 1450] : [950, 1400, 1850];
      var pLen = pool.length;
      var starts = [];
      var targetOffsets = [];
      for (var s = 0; s < count; s++) {
        var stPos = Math.random() * pLen;
        starts.push(stPos);
        slots[s].classList.remove('is-locked');
        labels[s].textContent = '?のだん';
        var tMod = Math.max(0, pool.indexOf(targets[s]));
        var baseEnd = Math.ceil(stPos / pLen) * pLen + tMod + (s + 2) * pLen;
        targetOffsets.push(baseEnd);
        drawReelFrame(canvases[s], pool, stPos);
      }

      var state = {
        count: count,
        pool: pool,
        targets: targets,
        slots: slots,
        canvases: canvases,
        labels: labels,
        locked: [false, false, false],
        ready: false,
        startTime: performance.now(),
        rafId: null
      };
      rouletteState = state;

      function tick(now) {
        if (rouletteState !== state) return;
        var elapsed = now - state.startTime;
        var allDone = true;

        for (var i = 0; i < count; i++) {
          var dur = durations[i];
          if (elapsed < dur) {
            allDone = false;
            var t = Math.min(1, elapsed / dur);
            var eased = easeOutBackTiny(t);
            var pos = starts[i] + (targetOffsets[i] - starts[i]) * eased;
            drawReelFrame(canvases[i], pool, pos);
          } else if (!state.locked[i]) {
            state.locked[i] = true;
            var tIdx = Math.max(0, pool.indexOf(targets[i]));
            drawReelFrame(canvases[i], pool, tIdx);
            labels[i].textContent = targets[i] + 'のだん';
            slots[i].classList.add('is-locked');
            sound.playReelStop(i);
          }
        }

        if (allDone) {
          state.ready = true;
          state.rafId = null;
          rouletteSkipHint.classList.add('hidden');
          rouletteActions.classList.remove('hidden');
          sound.playRouletteGo();
          return;
        }
        state.rafId = global.requestAnimationFrame(tick);
      }
      state.rafId = global.requestAnimationFrame(tick);
    }

    overlayRoulette.addEventListener('click', function (e) {
      if (!rouletteState) return;
      if (e.target && e.target.closest && e.target.closest('.roulette-actions')) return;
      if (!rouletteState.ready) {
        revealRouletteConfirm();
      }
    });
    btnRouletteGo.addEventListener('click', function () {
      confirmRouletteStart();
    });

    engine.emitHUD();
    engine.emitEquation();

    // Update sound icon state
    function syncSoundIcon() {
      var muted = sound.isMuted();
      btnSound.setAttribute('aria-pressed', muted ? 'false' : 'true');
      btnSound.querySelector('.ico-sound-on').classList.toggle('hidden', muted);
      btnSound.querySelector('.ico-sound-off').classList.toggle('hidden', !muted);
    }
    syncSoundIcon();

    // Main animation loop
    var lastTime = performance.now();
    function loop(now) {
      var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      engine.update(dt);
      renderer.render();
      global.requestAnimationFrame(loop);
    }
    global.requestAnimationFrame(loop);

    // Responsive resize, orientation & mobile visualViewport fitting
    var resizeTimer = null;
    function applyViewportHeight() {
      var h = (global.visualViewport && global.visualViewport.height)
        ? Math.round(global.visualViewport.height)
        : global.innerHeight;
      document.documentElement.style.setProperty('--vh', (h * 0.01) + 'px');
      document.documentElement.style.setProperty('--app-h', h + 'px');
    }
    function scheduleResize() {
      applyViewportHeight();
      renderer.resize();
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        applyViewportHeight();
        renderer.resize();
      }, 120);
    }
    applyViewportHeight();
    global.addEventListener('resize', scheduleResize, { passive: true });
    global.addEventListener('orientationchange', function () {
      setTimeout(scheduleResize, 120);
      setTimeout(scheduleResize, 320);
    }, { passive: true });
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', scheduleResize, { passive: true });
      global.visualViewport.addEventListener('scroll', applyViewportHeight, { passive: true });
    }
    if (global.ResizeObserver) {
      var ro = new global.ResizeObserver(function () {
        renderer.resize();
      });
      ro.observe(boardFrame);
    }

    // Pointer Events for crisp PC click & touch tap
    canvas.addEventListener('pointerdown', function (e) {
      if (!modalInfo.classList.contains('hidden') || !modalQr.classList.contains('hidden')) return;
      if (tutorial && tutorial.active) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      var rect = canvas.getBoundingClientRect();
      engine.onPointerDown(e.clientX - rect.left, e.clientY - rect.top);
    }, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // Action buttons
    $('btn-start').addEventListener('click', launchGameFlow);
    $('btn-retry').addEventListener('click', launchGameFlow);
    $('btn-tutorial').addEventListener('click', function () {
      if (tutorial) tutorial.open();
    });
    $('btn-to-title').addEventListener('click', function () {
      if (rouletteState) {
        cancelRouletteAnim();
        rouletteState = null;
        overlayRoulette.classList.add('hidden');
        rouletteActions.classList.add('hidden');
      }
      engine.toTitle();
    });

    function spinPinwheels() {
      var pins = document.querySelectorAll('.pinwheel-btn');
      for (var pi = 0; pi < pins.length; pi++) {
        pins[pi].classList.remove('is-spinning');
        void pins[pi].offsetWidth;
        pins[pi].classList.add('is-spinning');
      }
      setTimeout(function () {
        for (var pj = 0; pj < pins.length; pj++) {
          pins[pj].classList.remove('is-spinning');
        }
      }, 700);
    }

    var actionButtons = document.querySelectorAll('[data-action]');
    for (var i = 0; i < actionButtons.length; i++) {
      actionButtons[i].addEventListener('click', function () {
        var act = this.getAttribute('data-action');
        if (act === 'shuffle') {
          spinPinwheels();
          engine.shuffleBoard(false);
        } else if (act === 'hint') {
          engine.triggerHint();
        } else if (act === 'restart') {
          launchGameFlow();
        }
      });
    }

    btnSound.addEventListener('click', function () {
      sound.toggleMute();
      syncSoundIcon();
    });

    // Info / MIT License Modal
    function openInfoModal() {
      modalInfo.classList.remove('hidden');
    }
    function closeInfoModal() {
      modalInfo.classList.add('hidden');
    }
    btnInfo.addEventListener('click', openInfoModal);
    btnInfoClose.addEventListener('click', closeInfoModal);
    modalInfo.addEventListener('click', function (e) {
      if (e.target === modalInfo) closeInfoModal();
    });

    // QR Code Share Modal
    function getShareUrl() {
      try {
        var u = new URL(global.location.href);
        u.searchParams.delete('nocache');
        u.hash = '';
        return u.toString();
      } catch (e) {
        return String(global.location.href || '');
      }
    }
    function openQrModal() {
      var shareUrl = getShareUrl();
      qrUrlText.textContent = shareUrl;
      qrFileNote.classList.toggle('hidden', !/^file:/i.test(shareUrl));
      if (global.KukuTsumu.QRCode) {
        try {
          global.KukuTsumu.QRCode.drawToCanvas(qrCanvas, shareUrl, 224);
        } catch (err) {
          showGlobalToast('QRコードの生成に失敗しました。');
        }
      }
      modalQr.classList.remove('hidden');
    }
    function closeQrModal() {
      modalQr.classList.add('hidden');
    }
    btnQr.addEventListener('click', openQrModal);
    btnQrClose.addEventListener('click', closeQrModal);
    modalQr.addEventListener('click', function (e) {
      if (e.target === modalQr) closeQrModal();
    });
    btnQrCopy.addEventListener('click', function () {
      var shareUrl = getShareUrl();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl).then(function () {
          showGlobalToast('URLをコピーしました！');
        }).catch(function () {
          showGlobalToast('URLを長押ししてコピーしてください。');
        });
      } else {
        showGlobalToast('URLを長押ししてコピーしてください。');
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!modalQr.classList.contains('hidden')) closeQrModal();
        if (!modalInfo.classList.contains('hidden')) closeInfoModal();
        if (tutorial && tutorial.active) tutorial.close();
        return;
      }
      if (!modalInfo.classList.contains('hidden') || !modalQr.classList.contains('hidden')) return;
      if (tutorial && tutorial.active) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (rouletteState) {
          if (rouletteState.ready) confirmRouletteStart();
          else revealRouletteConfirm();
        } else if (engine.phase === 'playing') {
          spinPinwheels();
          engine.shuffleBoard(false);
        } else {
          launchGameFlow();
        }
      } else if (e.key === 'Enter' && engine.phase !== 'playing') {
        e.preventDefault();
        if (rouletteState) {
          if (rouletteState.ready) confirmRouletteStart();
          else revealRouletteConfirm();
        } else {
          launchGameFlow();
        }
      } else if ((e.key === 'h' || e.key === 'H') && engine.phase === 'playing') {
        engine.triggerHint();
      } else if (e.key === 'm' || e.key === 'M') {
        sound.toggleMute();
        syncSoundIcon();
      }
    });

    // Fullscreen toggle
    function isFullscreen() {
      return !!(document.fullscreenElement || document.webkitFullscreenElement);
    }
    function syncFullscreenIcon() {
      var fs = isFullscreen();
      btnFullscreen.querySelector('.ico-fs-enter').classList.toggle('hidden', fs);
      btnFullscreen.querySelector('.ico-fs-exit').classList.toggle('hidden', !fs);
    }
    document.addEventListener('fullscreenchange', syncFullscreenIcon);
    document.addEventListener('webkitfullscreenchange', syncFullscreenIcon);

    btnFullscreen.addEventListener('click', function () {
      var docEl = document.documentElement;
      if (isFullscreen()) {
        if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        return;
      }
      if (docEl.requestFullscreen) {
        docEl.requestFullscreen().catch(function () {
          showGlobalToast('このブラウザでは全画面表示を利用できません。ホーム画面に追加すると全画面で遊べます。');
        });
      } else if (docEl.webkitRequestFullscreen) {
        try {
          docEl.webkitRequestFullscreen();
        } catch (err) {
          showGlobalToast('共有ボタン →「ホーム画面に追加」から全画面で遊べます。');
        }
      } else {
        showGlobalToast('Safariでは、共有ボタン →「ホーム画面に追加」で全画面表示できます。', 4200);
      }
    });

    // PWA Install prompt
    var deferredInstallPrompt = null;
    global.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      btnInstall.classList.remove('hidden');
    });
    btnInstall.addEventListener('click', function () {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.then(function () {
        deferredInstallPrompt = null;
        btnInstall.classList.add('hidden');
      }).catch(function () {});
    });
    global.addEventListener('appinstalled', function () {
      btnInstall.classList.add('hidden');
      showGlobalToast('「くくまる！」をインストールしました！');
    });

    // Strict protection against unintended scroll, drag, pinch-zoom, double-tap zoom
    function isInsideScrollable(target) {
      return !!(target && target.closest && (target.closest('.modal-body') || target.closest('.overlay-card')));
    }

    document.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      if (!isInsideScrollable(e.target)) {
        e.preventDefault();
      }
    }, { passive: false });

    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (evName) {
      document.addEventListener(evName, function (e) { e.preventDefault(); }, { passive: false });
    });

    document.addEventListener('wheel', function (e) {
      if (e.ctrlKey) e.preventDefault();
    }, { passive: false });

    document.addEventListener('dragstart', function (e) {
      e.preventDefault();
    });

    var lastTouchEnd = 0;
    document.addEventListener('touchend', function (e) {
      var now = Date.now();
      if (now - lastTouchEnd <= 300 && !isInsideScrollable(e.target)) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });

    // Strict cache clearing helper & Service Worker registration
    function clearCachesAndReload() {
      var tasks = [];
      if ('caches' in global) {
        tasks.push(
          global.caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) { return global.caches.delete(k); }));
          }).catch(function () {})
        );
      }
      if ('serviceWorker' in navigator) {
        tasks.push(
          navigator.serviceWorker.getRegistrations().then(function (regs) {
            return Promise.all(regs.map(function (r) { return r.unregister(); }));
          }).catch(function () {})
        );
      }
      Promise.all(tasks).then(function () {
        var url = new URL(global.location.href);
        url.searchParams.set('nocache', String(Date.now()));
        global.location.replace(url.toString());
      });
    }
    btnClearCache.addEventListener('click', clearCachesAndReload);

    if ('serviceWorker' in navigator && /^https?:$/.test(global.location.protocol)) {
      global.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js?v=' + APP_VERSION, { updateViaCache: 'none' })
          .then(function (reg) {
            if (reg && reg.update) reg.update().catch(function () {});
          })
          .catch(function () {});
      });
    }

    global.KukuTsumu.version = APP_VERSION;
    global.KukuTsumu.clearCachesAndReload = clearCachesAndReload;
    global.KukuTsumu.engine = engine;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
