/**
 * KirariPick Sound Synthesizer (Web Audio API)
 * 外部音声ファイル不要。iOS Safari の制約に対応するため初回ユーザー操作で自動 unlock。
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});
  let ctx = null;
  let unlocked = false;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch (_) {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    if (unlocked && ctx && ctx.state === 'running') return;
    const c = ensureContext();
    if (!c) return;
    try {
      const buffer = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.connect(c.destination);
      src.start(0);
      if (c.state === 'suspended') {
        c.resume().catch(() => {});
      }
      unlocked = true;
    } catch (_) {}
  }

  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach((ev) => {
    global.addEventListener(ev, unlock, { passive: true, once: false });
  });

  function isEnabled() {
    return KP.store ? Boolean(KP.store.getState().soundEnabled) : true;
  }

  function tone(freq, duration, type, volume, delay, endFreq) {
    if (!isEnabled()) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    const v = Math.max(0.0001, volume || 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  KP.sound = {
    unlock,

    click() {
      tone(620, 0.045, 'triangle', 0.055, 0, 740);
    },

    tick(pitchScale) {
      const base = 780 * (pitchScale || 1);
      tone(base, 0.032, 'triangle', 0.06, 0, base * 0.55);
    },

    slotTick(step) {
      const freq = 320 + (step % 6) * 42;
      tone(freq, 0.026, 'square', 0.024, 0, freq * 0.85);
    },

    slotLever() {
      tone(220, 0.12, 'sawtooth', 0.05, 0, 120);
      tone(520, 0.08, 'triangle', 0.06, 0.09, 680);
    },

    slotStop(index) {
      const freqs = [330, 440, 587];
      const f = freqs[index % freqs.length];
      tone(f, 0.14, 'triangle', 0.11, 0, f * 0.72);
      tone(f * 2, 0.09, 'sine', 0.05, 0.02);
    },

    shuffle() {
      tone(420, 0.04, 'triangle', 0.045, 0, 560);
      tone(540, 0.04, 'sine', 0.032, 0.03, 380);
    },

    flip() {
      tone(380, 0.09, 'triangle', 0.08, 0, 760);
    },

    step(turnIndex) {
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      const f = scale[(turnIndex || 0) % scale.length];
      tone(f, 0.065, 'sine', 0.055, 0, f * 1.06);
    },

    /* ガラポン木製ドラムのカランコロン音 */
    garaponRattle(step) {
      const base = 190 + (step % 4) * 35 + Math.random() * 25;
      tone(base, 0.055, 'triangle', 0.065, 0, base * 0.55);
      tone(base * 2.4, 0.03, 'sine', 0.025, 0.015, base * 1.8);
    },

    /* お皿にコロリン♪と落ちる音 */
    ballDrop() {
      tone(880, 0.08, 'sine', 0.08, 0, 620);
      tone(740, 0.07, 'sine', 0.065, 0.11, 560);
      tone(1046, 0.09, 'triangle', 0.055, 0.21, 900);
    },

    /* ガシャポンのコイン投入 チャリン♪ */
    coinInsert() {
      tone(1568, 0.12, 'sine', 0.075, 0, 1760);
      tone(2093, 0.22, 'sine', 0.07, 0.07, 2093);
      tone(2637, 0.28, 'triangle', 0.03, 0.12);
    },

    /* ガシャポンハンドル ガチャガチャ音 */
    gachaCrank(step) {
      const f = step % 2 === 0 ? 290 : 210;
      tone(f, 0.07, 'square', 0.045, 0, f * 0.7);
      tone(f * 1.9, 0.04, 'triangle', 0.03, 0.02);
    },

    /* カプセル パカッ♪ */
    capsulePop() {
      tone(280, 0.08, 'sine', 0.08, 0, 820);
      tone(1174, 0.18, 'triangle', 0.06, 0.07, 1568);
    },

    /* 魚釣り：ポチャン♪ 水しぶき */
    splash() {
      tone(540, 0.10, 'sine', 0.08, 0, 220);
      tone(320, 0.14, 'triangle', 0.055, 0.05, 680);
      tone(880, 0.08, 'sine', 0.035, 0.09, 1200);
    },

    /* 魚釣り：リール引き上げ */
    reelUp() {
      const notes = [440, 523.25, 659.25, 783.99, 987.77];
      notes.forEach((f, i) => tone(f, 0.08, 'triangle', 0.06, i * 0.045, f * 1.12));
    },

    /* 魚釣り：同時ヒット・横取りビックリ音 */
    fishAlert() {
      tone(660, 0.09, 'triangle', 0.09, 0, 990);
      tone(880, 0.14, 'triangle', 0.095, 0.08, 1320);
    },

    /* 魚釣り：落ちちゃった！逃げられた！ヒューン */
    fishSlip() {
      tone(620, 0.24, 'sine', 0.08, 0, 210);
      tone(420, 0.18, 'triangle', 0.04, 0.08, 160);
    },

    /* レース・ビー玉：カウントダウン */
    countdownBeep(isGo) {
      if (isGo) {
        tone(880, 0.36, 'triangle', 0.11, 0, 920);
        tone(1318.5, 0.28, 'sine', 0.06, 0.02);
      } else {
        tone(440, 0.14, 'triangle', 0.085, 0);
      }
    },

    /* ビー玉：ガラス＆ピン コリン♪ */
    marbleClink() {
      const f = 1200 + Math.random() * 900;
      tone(f, 0.045, 'sine', 0.032, 0, f * 0.92);
    },

    /* ビー玉：ジャンプ台 ビョーン♪ */
    springJump() {
      tone(240, 0.22, 'sine', 0.085, 0, 760);
      tone(360, 0.16, 'triangle', 0.05, 0.04, 920);
    },

    /* ビー玉：ピンボールバンパー ポヨン♪ */
    bumperPop() {
      tone(520, 0.09, 'sine', 0.08, 0, 1180);
      tone(780, 0.07, 'triangle', 0.05, 0.02, 1380);
    },

    win() {
      const notes = [
        [523.25, 0.18, 0.00],
        [659.25, 0.18, 0.09],
        [783.99, 0.18, 0.18],
        [1046.5, 0.55, 0.28],
        [1318.5, 0.45, 0.34]
      ];
      notes.forEach(([f, d, delay]) => {
        tone(f, d, 'triangle', 0.095, delay);
        tone(f * 2, d * 0.65, 'sine', 0.03, delay);
      });
    },

    allDone() {
      const notes = [
        [523.25, 0.16, 0.00],
        [659.25, 0.16, 0.10],
        [783.99, 0.16, 0.20],
        [987.77, 0.16, 0.30],
        [1046.5, 0.65, 0.42]
      ];
      notes.forEach(([f, d, delay]) => {
        tone(f, d, 'triangle', 0.09, delay);
      });
    }
  };
})(window);
