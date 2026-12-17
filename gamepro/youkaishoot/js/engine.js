/**
 * engine.js
 * 妖怪退散！お札シューティング ゲームエンジン＆クリア判定
 * 数学座標系：x ∈ [-240, +240], y ∈ [-180, +180]（右が+x、上が+y）
 */
window.YoukaiApp = window.YoukaiApp || {};

window.YoukaiApp.createEngine = function (options) {
  const { canvas, imageManager, onHudUpdate, onClear, onFeedback } = options;
  const ctx = canvas.getContext('2d');

  const LOGICAL_W = 480;
  const LOGICAL_H = 360;
  const PLAYER_Y = -134;
  const DEFENSE_Y = -98;

  // 効果音（Web Audio API）
  let audioCtx = null;
  let soundEnabled = true;

  function playTone(freq, duration, type, volume) {
    if (!soundEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(volume || 0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (duration || 0.1));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + (duration || 0.1));
    } catch (e) {}
  }

  function playShootSfx() {
    playTone(660, 0.07, 'triangle', 0.06);
  }
  function playBanishSfx() {
    playTone(523, 0.08, 'sine', 0.09);
    setTimeout(() => playTone(784, 0.12, 'sine', 0.08), 55);
  }
  function playScareSfx() {
    playTone(180, 0.18, 'sawtooth', 0.07);
  }

  // 入力状態
  const input = {
    left: false,
    right: false,
    shootPressedEdge: false,
    shootCooldown: 0
  };

  // ゲーム状態
  let currentStep = null;
  let freeConfig = { cols: 4, rows: 2, maxShots: 1, enemyAttack: true };
  let compiledHandlers = null;
  let running = false;
  let rafId = null;
  let clearDelayTimer = null;
  let lastTs = 0;
  let tick = 0;

  let state = null;

  function createInitialState(step) {
    const goal = step ? step.goalType : 'move_lr';
    const youkaiList = [];

    if (goal === 'banish_static') {
      [-90, 0, 90].forEach((x, idx) => {
        youkaiList.push({ id: idx + 1, x, y: 92, w: 34, h: 30, slot: 'youkai1', alive: true, fleeing: false, vx: 0, vy: 0, alpha: 1 });
      });
    } else if (goal === 'invader_basic') {
      const cols = 4, rows = 2;
      let id = 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          youkaiList.push({
            id: id++,
            x: -105 + c * 70,
            y: 120 - r * 46,
            w: 32,
            h: 28,
            slot: r === 0 ? 'youkai2' : 'youkai1',
            alive: true,
            fleeing: false,
            vx: 0,
            vy: 0,
            alpha: 1
          });
        }
      }
    } else if (goal === 'multi_shot') {
      const cols = 4, rows = 3;
      let id = 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          youkaiList.push({
            id: id++,
            x: -108 + c * 72,
            y: 132 - r * 42,
            w: 30,
            h: 26,
            slot: r === 0 ? 'youkai2' : 'youkai1',
            alive: true,
            fleeing: false,
            vx: 0,
            vy: 0,
            alpha: 1
          });
        }
      }
    } else if (goal === 'full_game' || goal === 'free') {
      const cols = goal === 'free' ? freeConfig.cols : 5;
      const rows = goal === 'free' ? (freeConfig.cols >= 5 ? 3 : 2) : 3;
      const gapX = cols >= 5 ? 60 : 72;
      const startX = -((cols - 1) * gapX) / 2;
      let id = 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          youkaiList.push({
            id: id++,
            x: startX + c * gapX,
            y: 132 - r * 40,
            w: 30,
            h: 26,
            slot: r === 0 ? 'youkai2' : 'youkai1',
            alive: true,
            fleeing: false,
            vx: 0,
            vy: 0,
            alpha: 1
          });
        }
      }
    }

    return {
      player: { x: 0, y: PLAYER_Y, w: 34, h: 24 },
      ofudas: [],
      youkai: youkaiList,
      rareYoukai: null,
      rareSpawnTimer: 260,
      scareOrbs: [],
      particles: [],
      floatingTexts: [],
      youkaiDir: 1,
      score: 0,
      life: 3,
      invincibleTicks: 0,
      cleared: false,
      gameOver: false,
      // 進捗判定用メトリクス
      touchedLeftMarker: false,
      touchedRightMarker: false,
      outOfBoundsTriggered: false,
      safeMoveTicks: 0,
      targetReached: false,
      youkaiMovedDist: 0,
      youkaiTurnCount: 0,
      usedAttackBlock: false,
      distinctAngles: new Set(),
      maxSimultaneousShots: 0
    };
  }

  function setStep(step) {
    stop();
    currentStep = step;
    state = createInitialState(step);
    tick = 0;
    render();
    emitHud();
  }

  function setFreeConfig(cfg) {
    freeConfig = Object.assign(freeConfig, cfg || {});
    if (currentStep && currentStep.goalType === 'free' && !running) {
      state = createInitialState(currentStep);
      render();
      emitHud();
    }
  }

  function resetStage() {
    stop();
    state = createInitialState(currentStep);
    tick = 0;
    render();
    emitHud();
  }

  function start(handlers) {
    stop();
    compiledHandlers = handlers;
    state = createInitialState(currentStep);
    tick = 0;
    running = true;
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
    emitHud();
  }

  function stop() {
    running = false;
    if (clearDelayTimer) {
      clearTimeout(clearDelayTimer);
      clearDelayTimer = null;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function isRunning() {
    return running;
  }

  function setSoundEnabled(val) {
    soundEnabled = !!val;
  }

  function getSoundEnabled() {
    return soundEnabled;
  }

  function setInput(key, pressed) {
    if (key === 'left') input.left = !!pressed;
    if (key === 'right') input.right = !!pressed;
    if (key === 'shoot' && pressed) {
      input.shootPressedEdge = true;
    }
  }

  function triggerShoot() {
    input.shootPressedEdge = true;
  }

  function getMaxShots() {
    if (!currentStep) return 1;
    if (currentStep.goalType === 'free') return freeConfig.maxShots || 3;
    return currentStep.maxShots || 1;
  }

  // 退散パーティクル＆浮き文字生成
  function spawnBanishEffect(x, y, text) {
    state.floatingTexts.push({ x, y: y + 8, text: text || '退散！', life: 42, color: '#fef08a' });
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12;
      const spd = 1.6 + Math.random() * 2.4;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 24 + Math.random() * 12,
        color: i % 2 === 0 ? '#fef08a' : '#38bdf8'
      });
    }
  }

  // Blockly 実行用 API を1フレームごとに構築
  function buildApi(activeOfudaRef) {
    return {
      getPlayerX: () => state.player.x,
      movePlayerX: (dx) => {
        const clampedDx = Math.max(-16, Math.min(16, dx));
        state.player.x += clampedDx;
        if (currentStep && currentStep.goalType !== 'bounds') {
          state.player.x = Math.max(-210, Math.min(210, state.player.x));
        }
        if (Math.abs(clampedDx) > 0.01) {
          state.safeMoveTicks++;
        }
      },
      spawnOfuda: (deg, speed) => {
        const maxShots = getMaxShots();
        if (maxShots <= 0) return;
        if (state.ofudas.length >= maxShots) return;
        const d = Math.max(-75, Math.min(75, Number(deg) || 0));
        const s = Math.max(1, Math.min(18, Number(speed) || 7));
        state.ofudas.push({
          x: state.player.x,
          y: state.player.y + 16,
          deg: d,
          speed: s,
          w: 10,
          h: 18,
          alive: true,
          hitTarget: null
        });
        state.distinctAngles.add(Math.round(d));
        if (state.ofudas.length > state.maxSimultaneousShots) {
          state.maxSimultaneousShots = state.ofudas.length;
        }
        playShootSfx();
      },
      moveOfudaY: (dy) => {
        const o = activeOfudaRef.current;
        if (!o) return;
        o.y += Math.max(-15, Math.min(20, dy));
      },
      moveOfudaByAngle: (speed) => {
        const o = activeOfudaRef.current;
        if (!o) return;
        const v = Math.max(0.5, Math.min(20, Number(speed) || o.speed || 7));
        const rad = (o.deg * Math.PI) / 180;
        // 偏微分解説と対応する2変数運動: x(t,θ) = v·t·sinθ, y(t,θ) = y0 + v·t·cosθ
        o.x += v * Math.sin(rad);
        o.y += v * Math.cos(rad);
      },
      getNearestDist: () => {
        const o = activeOfudaRef.current;
        if (!o) return 9999;
        let minD = 9999;
        let nearest = null;
        for (const yk of state.youkai) {
          if (!yk.alive || yk.fleeing) continue;
          const d = Math.hypot(o.x - yk.x, o.y - yk.y);
          if (d < minD) {
            minD = d;
            nearest = yk;
          }
        }
        if (state.rareYoukai && state.rareYoukai.alive && !state.rareYoukai.fleeing) {
          const dr = Math.hypot(o.x - state.rareYoukai.x, o.y - state.rareYoukai.y);
          if (dr < minD) {
            minD = dr;
            nearest = state.rareYoukai;
          }
        }
        o.hitTarget = nearest;
        return minD;
      },
      banishNearestYoukai: () => {
        const o = activeOfudaRef.current;
        if (!o || !o.alive) return;
        // もし直前に getNearestDist() を呼ばず直接呼ばれた場合の保険
        let target = o.hitTarget;
        if (!target || !target.alive || target.fleeing) {
          let minD = 9999;
          for (const yk of state.youkai) {
            if (!yk.alive || yk.fleeing) continue;
            const d = Math.hypot(o.x - yk.x, o.y - yk.y);
            if (d < 28 && d < minD) {
              minD = d;
              target = yk;
            }
          }
        }
        if (target && target.alive && !target.fleeing) {
          target.fleeing = true;
          target.vx = (target.x >= o.x ? 1 : -1) * 2.2;
          target.vy = 3.2;
          o.alive = false;
          playBanishSfx();
          spawnBanishEffect(target.x, target.y, target.isRare ? 'レア退散！+300' : '退散！');
          if (target.isRare) {
            state.score += 300;
          }
        }
      },
      addScore: (pts) => {
        state.score += Math.max(0, Math.min(1000, Math.round(pts)));
      },
      moveYoukaiGroup: (spd) => {
        const v = Math.max(0.1, Math.min(8, Math.abs(spd))) * state.youkaiDir;
        let moved = false;
        for (const yk of state.youkai) {
          if (!yk.alive || yk.fleeing) continue;
          yk.x += v;
          moved = true;
        }
        if (moved) state.youkaiMovedDist += Math.abs(v);
      },
      isYoukaiAtEdge: () => {
        for (const yk of state.youkai) {
          if (!yk.alive || yk.fleeing) continue;
          if ((state.youkaiDir > 0 && yk.x >= 205) || (state.youkaiDir < 0 && yk.x <= -205)) {
            return true;
          }
        }
        return false;
      },
      turnAndDropYoukai: (drop) => {
        const dy = Math.max(0, Math.min(50, drop));
        state.youkaiDir *= -1;
        state.youkaiTurnCount++;
        for (const yk of state.youkai) {
          if (!yk.alive || yk.fleeing) continue;
          yk.y -= dy;
          yk.x += state.youkaiDir * 3;
        }
      },
      dropScareOrb: (pct) => {
        state.usedAttackBlock = true;
        if (currentStep && currentStep.goalType === 'free' && !freeConfig.enemyAttack) return;
        const aliveList = state.youkai.filter((y) => y.alive && !y.fleeing);
        if (aliveList.length === 0 || state.scareOrbs.length >= 4) return;
        const prob = Math.max(0, Math.min(15, pct)) / 100;
        if (Math.random() < prob) {
          const shooter = aliveList[Math.floor(Math.random() * aliveList.length)];
          state.scareOrbs.push({ x: shooter.x, y: shooter.y - 14, vy: -3.2, r: 6, alive: true });
        }
      },
      checkScareHitPlayer: () => {
        state.usedAttackBlock = true;
        if (state.invincibleTicks > 0) return;
        for (const orb of state.scareOrbs) {
          if (!orb.alive) continue;
          const d = Math.hypot(orb.x - state.player.x, orb.y - state.player.y);
          if (d < 20) {
            orb.alive = false;
            state.life = Math.max(0, state.life - 1);
            state.invincibleTicks = 55;
            playScareSfx();
            state.floatingTexts.push({ x: state.player.x, y: state.player.y + 18, text: 'びっくり！', life: 36, color: '#fca5a5' });
            if (state.life <= 0) {
              triggerGameOver('おどかし玉に3回ふれてしまった！「↺ リセット」か「▶ 実行」でもう一度チャレンジしよう！');
            }
            break;
          }
        }
      },
      isYoukaiDefense: () => {
        for (const yk of state.youkai) {
          if (yk.alive && !yk.fleeing && yk.y <= DEFENSE_Y) return true;
        }
        return false;
      },
      isYoukaiAtDefense: () => {
        for (const yk of state.youkai) {
          if (yk.alive && !yk.fleeing && yk.y <= DEFENSE_Y) return true;
        }
        return false;
      },
      checkDefenseBreach: () => {
        state.usedAttackBlock = true;
        for (const yk of state.youkai) {
          if (yk.alive && !yk.fleeing && yk.y <= DEFENSE_Y) {
            triggerGameOver('妖怪が防衛ラインに到達した！もう一度お札で食い止めよう！');
            break;
          }
        }
      }
    };
  }

  function triggerGameOver(msg) {
    state.gameOver = true;
    running = false;
    if (onFeedback) onFeedback(msg, 'error');
  }

  function stepFrame() {
    if (!state || state.gameOver || !compiledHandlers) return;
    tick++;

    // クリア後の2秒間のタメ中：退散アニメ・パーティクルのみ継続
    if (state.cleared) {
      for (const yk of state.youkai) {
        if (yk.fleeing && yk.alive) {
          yk.x += yk.vx;
          yk.y += yk.vy;
          yk.alpha -= 0.045;
          if (yk.alpha <= 0) yk.alive = false;
        }
      }
      if (state.rareYoukai && state.rareYoukai.fleeing) {
        const r = state.rareYoukai;
        r.x += r.vx;
        r.y += r.vy;
        r.alpha -= 0.04;
        if (r.alpha <= 0) state.rareYoukai = null;
      }
      for (const p of state.particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
      }
      state.particles = state.particles.filter((p) => p.life > 0);
      for (const ft of state.floatingTexts) {
        ft.y += 0.7;
        ft.life--;
      }
      state.floatingTexts = state.floatingTexts.filter((f) => f.life > 0);
      return;
    }

    const activeOfudaRef = { current: null };
    const api = buildApi(activeOfudaRef);
    const baseLevel = (currentStep && currentStep.baseLevel) || 0;

    // 1. 左右移動入力（baseLevel >= 2 は既習として自動動作）
    if (input.left) {
      if (baseLevel >= 2) {
        if (api.getPlayerX() > -160) api.movePlayerX(-5);
      } else {
        compiledHandlers.onLeft.forEach((fn) => fn(api));
      }
    }
    if (input.right) {
      if (baseLevel >= 2) {
        if (api.getPlayerX() < 160) api.movePlayerX(5);
      } else {
        compiledHandlers.onRight.forEach((fn) => fn(api));
      }
    }

    // 2. お札発射入力（baseLevel >= 3 は既習として自動動作）
    if (input.shootCooldown > 0) input.shootCooldown--;
    if (input.shootPressedEdge) {
      input.shootPressedEdge = false;
      if (input.shootCooldown <= 0) {
        if (baseLevel >= 3) {
          api.spawnOfuda(0, baseLevel >= 4 ? 8 : 7);
        } else {
          compiledHandlers.onShoot.forEach((fn) => fn(api));
        }
        input.shootCooldown = 10;
      }
    }

    // 3. 飛んでいるお札の更新（baseLevel >= 3 で上昇、>= 4 で当たり判定も自動動作）
    for (const o of state.ofudas) {
      if (!o.alive) continue;
      activeOfudaRef.current = o;
      if (baseLevel >= 3) {
        api.moveOfudaY(baseLevel >= 4 ? 8 : 7);
      }
      if (baseLevel >= 4) {
        if (api.getNearestDist() < 26) {
          api.banishNearestYoukai();
          api.addScore(100);
        }
      }
      compiledHandlers.onOfudaStep.forEach((fn) => fn(api));
      if (o.y > 190 || o.y < -190 || o.x < -250 || o.x > 250) {
        o.alive = false;
      }
    }
    state.ofudas = state.ofudas.filter((o) => o.alive);
    activeOfudaRef.current = null;

    // 4. 妖怪隊列の移動（baseLevel >= 5 は既習として自動動作）
    if (baseLevel >= 5) {
      api.moveYoukaiGroup(1.8);
      if (api.isYoukaiAtEdge()) {
        api.turnAndDropYoukai(20);
      }
    } else {
      compiledHandlers.onYoukaiStep.forEach((fn) => fn(api));
    }

    // 5. 妖怪の攻撃・防衛チェック
    compiledHandlers.onYoukaiAttack.forEach((fn) => fn(api));

    // 6. おどかし玉の落下
    for (const orb of state.scareOrbs) {
      orb.y += orb.vy;
      if (orb.y < -185) orb.alive = false;
    }
    state.scareOrbs = state.scareOrbs.filter((o) => o.alive);

    if (state.invincibleTicks > 0) state.invincibleTicks--;

    // 7. レア妖怪（Step7・自由モードのみ）
    if (currentStep && (currentStep.goalType === 'full_game' || currentStep.goalType === 'free')) {
      if (!state.rareYoukai) {
        state.rareSpawnTimer--;
        if (state.rareSpawnTimer <= 0) {
          const dir = Math.random() < 0.5 ? 1 : -1;
          state.rareYoukai = {
            x: dir > 0 ? -255 : 255,
            y: 156,
            w: 36,
            h: 22,
            vx: dir * 2.1,
            vy: 0,
            slot: 'rare',
            isRare: true,
            alive: true,
            fleeing: false,
            alpha: 1
          };
          state.rareSpawnTimer = 360 + Math.floor(Math.random() * 180);
        }
      } else {
        const r = state.rareYoukai;
        if (r.fleeing) {
          r.x += r.vx;
          r.y += r.vy;
          r.alpha -= 0.04;
          if (r.alpha <= 0) state.rareYoukai = null;
        } else {
          r.x += r.vx;
          if (r.x > 265 || r.x < -265) state.rareYoukai = null;
        }
      }
    }

    // 8. 退散中の妖怪アニメーション
    for (const yk of state.youkai) {
      if (yk.fleeing && yk.alive) {
        yk.x += yk.vx;
        yk.y += yk.vy;
        yk.alpha -= 0.045;
        if (yk.alpha <= 0) {
          yk.alive = false;
        }
      }
    }

    // 9. パーティクル・文字エフェクト
    for (const p of state.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.life--;
    }
    state.particles = state.particles.filter((p) => p.life > 0);

    for (const ft of state.floatingTexts) {
      ft.y += 0.7;
      ft.life--;
    }
    state.floatingTexts = state.floatingTexts.filter((f) => f.life > 0);

    // 10. ステップ別クリアチェック
    checkStepGoal();
  }

  function checkStepGoal() {
    if (!currentStep || state.cleared || state.gameOver) return;
    const goal = currentStep.goalType;

    if (goal === 'move_lr') {
      if (state.player.x <= -110) state.touchedLeftMarker = true;
      if (state.player.x >= 110) state.touchedRightMarker = true;
      if (state.touchedLeftMarker && state.touchedRightMarker) {
        markCleared();
      }
    } else if (goal === 'bounds') {
      if (state.player.x < -195 || state.player.x > 195) {
        state.outOfBoundsTriggered = true;
        running = false;
        if (onFeedback) {
          onFeedback('画面からはみ出してしまった！「もし 自機のx座標 > -160 なら」「< 160 なら」で止めよう！', 'error');
        }
        return;
      }
      if (state.player.x <= -135) state.touchedLeftMarker = true;
      if (state.player.x >= 135) state.touchedRightMarker = true;
      if (state.touchedLeftMarker && state.touchedRightMarker && !state.outOfBoundsTriggered) {
        markCleared();
      }
    } else if (goal === 'shoot_target') {
      for (const o of state.ofudas) {
        if (Math.hypot(o.x - 0, o.y - 90) < 32) {
          state.targetReached = true;
          o.alive = false;
          spawnBanishEffect(0, 90, '命中！');
          playBanishSfx();
          markCleared();
          break;
        }
      }
    } else if (goal === 'banish_static') {
      const remaining = state.youkai.filter((y) => y.alive && !y.fleeing).length;
      if (remaining === 0) {
        markCleared();
      }
    } else if (goal === 'invader_basic') {
      const remaining = state.youkai.filter((y) => y.alive && !y.fleeing).length;
      if (remaining === 0) {
        if (state.youkaiMovedDist < 20) {
          if (onFeedback) onFeedback('妖怪の隊列が動いていないよ！「妖怪の隊列が動くとき」ブロックも組もう！', 'error');
          running = false;
        } else {
          markCleared();
        }
      }
    } else if (goal === 'full_game') {
      const remaining = state.youkai.filter((y) => y.alive && !y.fleeing).length;
      if (remaining === 0) {
        if (!state.usedAttackBlock) {
          if (onFeedback) onFeedback('「妖怪の攻撃・防衛チェック」の枠に、おどかし玉や防衛ラインのブロックを入れてみよう！', 'error');
          running = false;
        } else {
          markCleared();
        }
      }
    } else if (goal === 'free') {
      const remaining = state.youkai.filter((y) => y.alive && !y.fleeing).length;
      if (remaining === 0) {
        // 自由モードはウェーブおかわり！
        spawnBanishEffect(0, 20, 'ウェーブクリア！次の妖怪が出現！');
        const nextWave = createInitialState(currentStep);
        nextWave.score = state.score + 500;
        nextWave.life = state.life;
        state = nextWave;
      }
    }
  }

  function markCleared() {
    if (state.cleared) return;
    state.cleared = true;
    playTone(587, 0.08, 'sine', 0.08);
    setTimeout(() => playTone(880, 0.16, 'sine', 0.09), 90);
    render();
    emitHud();
    // 達成した余韻を味わう2秒のタメの後に「正解！」モーダルを表示
    clearDelayTimer = setTimeout(() => {
      clearDelayTimer = null;
      running = false;
      render();
      emitHud();
      if (onClear) onClear(currentStep, state.score);
    }, 2000);
  }

  function loop(ts) {
    if (!running) return;
    const dt = ts - lastTs;
    if (dt >= 15) {
      lastTs = ts - (dt % 16);
      stepFrame();
      render();
      emitHud();
    }
    if (running) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function toCx(x) {
    return LOGICAL_W / 2 + x;
  }
  function toCy(y) {
    return LOGICAL_H / 2 - y;
  }

  function render() {
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    const mode = imageManager.getRenderMode();

    // 背景
    if (mode === 'box') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 数学グリッド（40px間隔）
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let x = -200; x <= 200; x += 40) {
        ctx.beginPath();
        ctx.moveTo(toCx(x), 0);
        ctx.lineTo(toCx(x), LOGICAL_H);
        ctx.stroke();
      }
      for (let y = -160; y <= 160; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, toCy(y));
        ctx.lineTo(LOGICAL_W, toCy(y));
        ctx.stroke();
      }
      // 中心軸 (x=0, y=0)
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.moveTo(toCx(0), 0);
      ctx.lineTo(toCx(0), LOGICAL_H);
      ctx.moveTo(0, toCy(0));
      ctx.lineTo(LOGICAL_W, toCy(0));
      ctx.stroke();

      // x座標ラベル
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      [-160, -80, 0, 80, 160].forEach((xv) => {
        ctx.fillText(String(xv), toCx(xv), LOGICAL_H - 6);
      });
    } else {
      // 夜空の神社ステージ背景
      const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      grad.addColorStop(0, '#1e1b4b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 星
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 97) % 460) + 10;
        const sy = ((i * 53) % 240) + 12;
        ctx.fillRect(sx, sy, 2, 2);
      }
    }

    if (!state || !currentStep) return;
    const goal = currentStep.goalType;

    // ステップごとのガイドマーカー
    if (goal === 'move_lr' || goal === 'bounds') {
      const lx = goal === 'move_lr' ? -120 : -145;
      const rx = goal === 'move_lr' ? 120 : 145;
      drawMarker(lx, PLAYER_Y, state.touchedLeftMarker, '左★');
      drawMarker(rx, PLAYER_Y, state.touchedRightMarker, '右★');

      if (goal === 'bounds') {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(toCx(-185), 0);
        ctx.lineTo(toCx(-185), LOGICAL_H);
        ctx.moveTo(toCx(185), 0);
        ctx.lineTo(toCx(185), LOGICAL_H);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (goal === 'shoot_target') {
      ctx.save();
      ctx.strokeStyle = state.targetReached ? '#10b981' : '#facc15';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(toCx(0) - 22, toCy(90) - 22, 44, 44);
      ctx.setLineDash([]);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('標的 (0, 90)', toCx(0), toCy(90) - 28);
      ctx.restore();
    }

    // 防衛ライン（Step 5, 6, 7, 8）
    if (['invader_basic', 'multi_shot', 'full_game', 'free'].includes(goal)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(12, toCy(DEFENSE_Y));
      ctx.lineTo(LOGICAL_W - 12, toCy(DEFENSE_Y));
      ctx.stroke();
      ctx.fillStyle = 'rgba(248, 113, 113, 0.7)';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('防衛ライン', 14, toCy(DEFENSE_Y) - 4);
      ctx.restore();
    }

    // 妖怪隊列の描画
    for (const yk of state.youkai) {
      if (!yk.alive) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, yk.alpha);
      imageManager.drawEntity(ctx, yk.slot, toCx(yk.x), toCy(yk.y), yk.w, yk.h, yk.fleeing ? 18 : 0, tick, '妖怪');
      ctx.restore();
    }

    // レア妖怪
    if (state.rareYoukai && state.rareYoukai.alive) {
      const r = state.rareYoukai;
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.alpha);
      imageManager.drawEntity(ctx, 'rare', toCx(r.x), toCy(r.y), r.w, r.h, 0, tick, 'レア');
      ctx.restore();
    }

    // お札の描画
    for (const o of state.ofudas) {
      imageManager.drawEntity(ctx, 'ofuda', toCx(o.x), toCy(o.y), o.w, o.h, o.deg, tick, '札');
    }

    // おどかし玉の描画
    for (const orb of state.scareOrbs) {
      ctx.save();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(toCx(orb.x), toCy(orb.y), orb.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff1f2';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // 自機の描画
    if (state.invincibleTicks % 6 < 4) {
      imageManager.drawEntity(
        ctx,
        'player',
        toCx(state.player.x),
        toCy(state.player.y),
        state.player.w,
        state.player.h,
        0,
        tick,
        '自機'
      );
    }

    // パーティクル
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life / 20);
      ctx.fillStyle = p.color;
      ctx.fillRect(toCx(p.x) - 2, toCy(p.y) - 2, 4, 4);
      ctx.restore();
    }

    // 浮き文字（「退散！」など）
    for (const ft of state.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life / 18);
      ctx.fillStyle = ft.color;
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, toCx(ft.x), toCy(ft.y));
      ctx.restore();
    }

    // クリア達成後の2秒タメ演出バナー
    if (state.cleared) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 150, 105, 0.9)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(115, 14, 250, 38, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✨ 達成！ 正解！ ✨', LOGICAL_W / 2, 33);
      ctx.restore();
    }

    // 待機中のメッセージ
    if (!running && !state.cleared && !state.gameOver && tick === 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fillRect(90, 12, 300, 30);
      ctx.strokeStyle = 'rgba(129, 140, 248, 0.7)';
      ctx.strokeRect(90, 12, 300, 30);
      ctx.fillStyle = '#e0e7ff';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('左でブロックを組んで「▶ 実行」を押そう！', LOGICAL_W / 2, 27);
      ctx.restore();
    }
  }

  function drawMarker(x, y, done, label) {
    ctx.save();
    ctx.strokeStyle = done ? '#10b981' : '#facc15';
    ctx.fillStyle = done ? 'rgba(16, 185, 129, 0.25)' : 'rgba(250, 204, 21, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toCx(x), toCy(y), 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = done ? '#6ee7b7' : '#fef08a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(done ? 'OK!' : label, toCx(x), toCy(y));
    ctx.restore();
  }

  function emitHud() {
    if (!onHudUpdate || !state) return;
    const remain = state.youkai.filter((y) => y.alive && !y.fleeing).length;
    onHudUpdate({
      playerX: Math.round(state.player.x),
      ofudaCount: state.ofudas.length,
      remainCount: remain,
      score: state.score,
      life: state.life,
      showLife: currentStep && (currentStep.goalType === 'full_game' || (currentStep.goalType === 'free' && freeConfig.enemyAttack))
    });
  }

  return {
    setStep,
    setFreeConfig,
    resetStage,
    start,
    stop,
    isRunning,
    setInput,
    triggerShoot,
    render,
    setSoundEnabled,
    getSoundEnabled
  };
};
