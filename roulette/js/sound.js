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

  /* 初回タッチ／クリックで確実にアンロック */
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
      const freq = 340 + (step % 5) * 45;
      tone(freq, 0.028, 'square', 0.028, 0, freq * 0.85);
    },

    slotStop(index) {
      const freqs = [330, 440, 587];
      const f = freqs[index % freqs.length];
      tone(f, 0.14, 'triangle', 0.11, 0, f * 0.72);
      tone(f * 2, 0.09, 'sine', 0.05, 0.02);
    },

    shuffle() {
      tone(420, 0.045, 'sine', 0.04, 0, 560);
      tone(520, 0.045, 'sine', 0.035, 0.035, 420);
    },

    flip() {
      tone(380, 0.09, 'triangle', 0.08, 0, 760);
    },

    step(turnIndex) {
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      const f = scale[(turnIndex || 0) % scale.length];
      tone(f, 0.065, 'sine', 0.055, 0, f * 1.06);
    },

    win() {
      /* キラリと光るファンファーレ和音 */
      const notes = [
        [523.25, 0.18, 0.00], // C5
        [659.25, 0.18, 0.09], // E5
        [783.99, 0.18, 0.18], // G5
        [1046.5, 0.55, 0.28], // C6
        [1318.5, 0.45, 0.34]  // E6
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
