/**
 * Web Audio API 効果音エンジン（外部音声ファイル不要）
 */
(function (global) {
  'use strict';

  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, volume, delay, slideTo) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    const v = volume == null ? 0.14 : volume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const Sound = {
    isEnabled() { return enabled; },
    setEnabled(val) { enabled = !!val; },
    toggle() {
      enabled = !enabled;
      if (enabled) this.click();
      return enabled;
    },
    unlock() { ensureContext(); },
    click() {
      playTone(620, 0.055, 'triangle', 0.08, 0, 740);
    },
    key() {
      playTone(880, 0.04, 'sine', 0.06, 0);
    },
    select() {
      playTone(523.25, 0.07, 'triangle', 0.09, 0);
      playTone(659.25, 0.09, 'triangle', 0.09, 0.06);
    },
    // レジの「ピッ！」音
    registerBeep() {
      playTone(2100, 0.09, 'square', 0.065, 0);
      playTone(2400, 0.05, 'sine', 0.05, 0.08);
    },
    correct() {
      playTone(523.25, 0.12, 'triangle', 0.13, 0);
      playTone(659.25, 0.12, 'triangle', 0.13, 0.09);
      playTone(783.99, 0.14, 'triangle', 0.13, 0.18);
      playTone(1046.5, 0.28, 'triangle', 0.14, 0.27);
    },
    wrong() {
      playTone(240, 0.16, 'sawtooth', 0.08, 0, 190);
      playTone(190, 0.22, 'sawtooth', 0.08, 0.15, 145);
    },
    kanteiIntro() {
      playTone(440, 0.12, 'triangle', 0.11, 0);
      playTone(554.37, 0.12, 'triangle', 0.11, 0.11);
      playTone(659.25, 0.12, 'triangle', 0.11, 0.22);
      playTone(880, 0.35, 'triangle', 0.13, 0.33);
    },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const times = [0, 0.11, 0.22, 0.34, 0.50, 0.62];
      const durs = [0.11, 0.11, 0.11, 0.15, 0.11, 0.42];
      notes.forEach((n, i) => playTone(n, durs[i], 'triangle', 0.13, times[i]));
    },
    lose() {
      playTone(392, 0.18, 'sine', 0.1, 0);
      playTone(349.23, 0.18, 'sine', 0.1, 0.18);
      playTone(329.63, 0.35, 'sine', 0.1, 0.36);
    },
    rulerOpen() {
      playTone(480, 0.08, 'sine', 0.07, 0, 720);
    },
    coin() {
      playTone(1318.5, 0.09, 'sine', 0.09, 0);
      playTone(1760, 0.22, 'sine', 0.09, 0.07);
    }
  };

  global.GameAudio = Sound;
})(window);
