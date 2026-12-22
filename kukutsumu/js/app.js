(function (global) {
  'use strict';

  var APP_VERSION = '0.9.0-20261222';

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
    var rulePills = $('rule-pills');
    var modeButtons = document.querySelectorAll('[data-mode]');

    var feverBox = $('fever-box');
    var feverBadge = $('fever-badge');
    var feverTrack = $('fever-track');
    var feverFill = $('fever-fill');
    var equationBar = $('equation-bar');

    var overlayTitle = $('overlay-title');
    var overlayRoulette = $('overlay-roulette');
    var overlayResult = $('overlay-result');
    var rouletteActions = $('roulette-actions');
    var rouletteSkipHint = $('roulette-skip-hint');
    var btnRouletteGo = $('btn-roulette-go');
    var feverToast = $('fever-toast');
    var bonusToast = $('bonus-toast');
    var globalToast = $('global-toast');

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

    function showGlobalToast(msg, durationMs) {
      globalToast.textContent = msg;
      globalToast.classList.remove('hidden');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        globalToast.classList.add('hidden');
      }, durationMs || 3400);
    }

    function flashBoardToast(el, text) {
      el.textContent = text;
      el.classList.add('hidden');
      void el.offsetWidth; // Restart CSS animation
      el.classList.remove('hidden');
      setTimeout(function () {
        el.classList.add('hidden');
      }, 980);
    }

    var engine = new global.KukuTsumu.KukuEngine(sound, {
      onPhaseChange: function (phase) {
        appEl.setAttribute('data-screen', phase);
        overlayTitle.classList.toggle('hidden', phase !== 'title');
        overlayResult.classList.toggle('hidden', phase !== 'result');
        if (phase !== 'playing') {
          boardFrame.classList.remove('is-fever');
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

        if (h.targetDans) renderHudTargetDans(h.targetDans);

        feverBox.classList.toggle('is-fever', h.isFever);
        feverBadge.classList.toggle('hidden', !h.isFever);
        boardFrame.classList.toggle('is-fever', engine.phase === 'playing' && h.isFever);
        feverFill.style.width = h.feverPct.toFixed(1) + '%';
        feverTrack.setAttribute('aria-valuenow', String(Math.round(h.feverPct)));
      },
      onEquation: function (preview) {
        equationBar.className = 'equation-bar';
        if (preview.state === 'idle') {
          var hintMsg = engine.mode === 'tap'
            ? 'どこでも3こツンツンしよう！'
            : '◯ × △ = ▢（3〜4こ）をなぞろう！';
          equationBar.innerHTML = '<span class="equation-placeholder">' + hintMsg + '</span>';
        } else {
          equationBar.textContent = preview.text;
          if (preview.state === 'valid') equationBar.classList.add('is-valid');
          else if (preview.state === 'hard') equationBar.classList.add('is-hard');
          else if (preview.state === 'invalid') equationBar.classList.add('is-invalid');
        }
      },
      onFeverToast: function (text) {
        flashBoardToast(feverToast, text);
      },
      onBonusToast: function (text) {
        flashBoardToast(bonusToast, text);
      },
      onNeedTargetDan: function (dans) {
        showGlobalToast('まず ' + dans.join('・') + ' からえらんでね！', 1800);
      },
      onResult: function (res) {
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

    var renderer = new global.KukuTsumu.KukuRenderer(canvas, engine);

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
      // Show size progression: 3 (strawberry) x 4 (sakura) = 12 (bear) + tiny peek of 81 (watermelon)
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

    // Render today's 3 hero target dans inside HUD bar
    var lastRenderedDansKey = '';
    function drawCharOnCanvas(cv, val, cssSize) {
      if (!cv || !global.KukuTsumu.drawCharacterIcon) return;
      var dpr = Math.min(2.5, global.devicePixelRatio || 1);
      cv.width = Math.round(cssSize * dpr);
      cv.height = Math.round(cssSize * dpr);
      var cx = cv.getContext('2d');
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, cssSize, cssSize);
      global.KukuTsumu.drawCharacterIcon(cx, val, cssSize * 0.5, cssSize * 0.54, cssSize * 0.36);
    }

    function renderHudTargetDans(dans) {
      var key = (dans || []).join(',');
      if (key === lastRenderedDansKey) return;
      lastRenderedDansKey = key;
      for (var di = 0; di < 3; di++) {
        var cv = $('hud-dan-' + di);
        if (cv && dans[di] !== undefined) {
          drawCharOnCanvas(cv, dans[di], 40);
        }
      }
    }

    // 3-Reel Vertical Scrolling Character Roulette (rolls TOP -> BOTTOM like a real drum!)
    // Waits for explicit confirmation ("この3つでスタート！") before starting the 60s timer.
    var rouletteState = null;

    function drawReelFrame(cv, offsetPos) {
      if (!cv || !global.KukuTsumu.drawCharacterIcon) return;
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
      var baseIdx = Math.floor(offsetPos);
      var frac = offsetPos - baseIdx; // 0..1: as offsetPos increases, icons move DOWNWARD (top -> bottom)!

      // Draw neighbor icons above, center, and below so scroll wraps seamlessly
      for (var k = -1; k <= 1; k++) {
        var idx = ((baseIdx - k) % 8 + 8) % 8; // value = 2..9
        var val = 2 + idx;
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
      for (var i = 0; i < 3; i++) {
        st.locked[i] = true;
        drawReelFrame(st.canvases[i], st.targets[i] - 2);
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
      renderHudTargetDans(targets);
      engine.startGame(targets);
    }

    function launchRouletteAndStart() {
      sound.unlock();
      cancelRouletteAnim();

      var targets = global.KukuTsumu.rollBalancedTargetDans
        ? global.KukuTsumu.rollBalancedTargetDans()
        : [3, 6, 8];

      overlayTitle.classList.add('hidden');
      overlayResult.classList.add('hidden');
      rouletteActions.classList.add('hidden');
      rouletteSkipHint.classList.remove('hidden');
      overlayRoulette.classList.remove('hidden');

      var slots = [$('reel-slot-0'), $('reel-slot-1'), $('reel-slot-2')];
      var canvases = [$('reel-canvas-0'), $('reel-canvas-1'), $('reel-canvas-2')];
      var labels = [$('reel-label-0'), $('reel-label-1'), $('reel-label-2')];

      var durations = [950, 1400, 1850]; // Sequential lock times (ms)
      var starts = [Math.random() * 8, Math.random() * 8, Math.random() * 8];
      var targetOffsets = [];
      for (var s = 0; s < 3; s++) {
        slots[s].classList.remove('is-locked');
        labels[s].textContent = '?のだん';
        // Spin several full cycles downward (positive delta) and land exactly on (targets[s] - 2)
        var tMod = targets[s] - 2;
        var baseEnd = Math.ceil(starts[s] / 8) * 8 + tMod + (s + 2) * 8;
        targetOffsets.push(baseEnd);
        drawReelFrame(canvases[s], starts[s]);
      }

      var state = {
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

        for (var i = 0; i < 3; i++) {
          var dur = durations[i];
          if (elapsed < dur) {
            allDone = false;
            var t = Math.min(1, elapsed / dur);
            // Fast cruise scrolling downward, then smooth overshoot stop!
            var eased = easeOutBackTiny(t);
            var pos = starts[i] + (targetOffsets[i] - starts[i]) * eased;
            drawReelFrame(canvases[i], pos);
          } else if (!state.locked[i]) {
            state.locked[i] = true;
            drawReelFrame(canvases[i], targets[i] - 2);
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

    // Tapping anywhere on the roulette while spinning snaps to stop; after stopping, buttons confirm!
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

    function syncModeUI() {
      var mode = engine.mode;
      for (var mi = 0; mi < modeButtons.length; mi++) {
        var btn = modeButtons[mi];
        var active = btn.getAttribute('data-mode') === mode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      if (rulePills) {
          if (mode === 'tap') {
          rulePills.innerHTML =
            '<div class="rule-pill">ルーレットの<strong>3つの段</strong>から開始！</div>' +
            '<div class="rule-pill">どこでも<strong>3こツンツン</strong>で即消し</div>' +
            '<div class="rule-pill">主役どうしは<strong>W主役+100点！</strong></div>';
        } else {
          rulePills.innerHTML =
            '<div class="rule-pill">ルーレットの<strong>3つの段</strong>から開始！</div>' +
            '<div class="rule-pill"><strong>◯→…→▢</strong>（最大4こ）で巻き込み消し</div>' +
            '<div class="rule-pill">主役どうし<strong>+100点</strong> / 巻き込み<strong>+60点</strong></div>';
        }
      }
    }
    for (var mb = 0; mb < modeButtons.length; mb++) {
      modeButtons[mb].addEventListener('click', function () {
        var nextMode = this.getAttribute('data-mode');
        engine.setMode(nextMode);
        syncModeUI();
      });
    }
    syncModeUI();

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

    // Pointer Events for smooth PC mouse + iPad/Android/iPhone touch tracing
    var activePointerId = null;
    function getCanvasPoint(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (!modalInfo.classList.contains('hidden') || !modalQr.classList.contains('hidden')) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      if (activePointerId !== null) return;
      activePointerId = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      var pt = getCanvasPoint(e);
      engine.onPointerDown(pt.x, pt.y);
    }, { passive: false });

    canvas.addEventListener('pointermove', function (e) {
      if (activePointerId !== e.pointerId) return;
      e.preventDefault();
      var pt = getCanvasPoint(e);
      engine.onPointerMove(pt.x, pt.y);
    }, { passive: false });

    function finishPointer(e) {
      if (activePointerId !== e.pointerId) return;
      e.preventDefault();
      activePointerId = null;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      engine.onPointerUp();
    }
    canvas.addEventListener('pointerup', finishPointer, { passive: false });
    canvas.addEventListener('pointercancel', finishPointer, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // Action buttons (Start, Retry, Shuffle, Hint, Restart, To Title)
    $('btn-start').addEventListener('click', launchRouletteAndStart);
    $('btn-retry').addEventListener('click', launchRouletteAndStart);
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
        }
        else if (act === 'hint') engine.triggerHint();
        else if (act === 'restart') {
          launchRouletteAndStart();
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
      engine.onPointerUp();
    }
    function closeInfoModal() {
      modalInfo.classList.add('hidden');
    }
    btnInfo.addEventListener('click', openInfoModal);
    btnInfoClose.addEventListener('click', closeInfoModal);
    modalInfo.addEventListener('click', function (e) {
      if (e.target === modalInfo) closeInfoModal();
    });

    // QR Code Share Modal (pure Vanilla JS, zero external dependencies)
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
          showGlobalToast('QRコードの生成に失敗しました（URLが長すぎる可能性があります）。');
        }
      }
      modalQr.classList.remove('hidden');
      engine.onPointerUp();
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

    // Keyboard shortcuts (PC convenience)
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!modalQr.classList.contains('hidden')) closeQrModal();
        if (!modalInfo.classList.contains('hidden')) closeInfoModal();
        return;
      }
      if (!modalInfo.classList.contains('hidden') || !modalQr.classList.contains('hidden')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (rouletteState) {
          if (rouletteState.ready) confirmRouletteStart();
          else revealRouletteConfirm();
        }
        else if (engine.phase === 'playing') {
          spinPinwheels();
          engine.shuffleBoard(false);
        }
        else launchRouletteAndStart();
      } else if (e.key === 'Enter' && engine.phase !== 'playing') {
        e.preventDefault();
        if (rouletteState) {
          if (rouletteState.ready) confirmRouletteStart();
          else revealRouletteConfirm();
        }
        else launchRouletteAndStart();
      } else if ((e.key === 'h' || e.key === 'H') && engine.phase === 'playing') {
        engine.triggerHint();
      } else if ((e.key === 'm' || e.key === 'M')) {
        sound.toggleMute();
        syncSoundIcon();
      }
    });

    // Fullscreen toggle (Chrome / Android / supported browsers + iOS Safari guidance)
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

    // PWA Install prompt (Chrome / Android Chrome)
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
      showGlobalToast('「くくツンツン」をインストールしました！');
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

    // Double-tap zoom prevention on non-modal UI
    var lastTouchEnd = 0;
    document.addEventListener('touchend', function (e) {
      var now = Date.now();
      if (now - lastTouchEnd <= 300 && !isInsideScrollable(e.target)) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });

    // Strict cache clearing helper & Service Worker registration (only on http/https)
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
