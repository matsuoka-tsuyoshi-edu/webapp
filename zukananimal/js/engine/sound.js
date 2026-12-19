/**
 * sound.js — Web Audio API によるファミコン/ゲームボーイ風ピコピコSE合成
 * 音声ファイル不要・ミュート対応・iOS Safariの自動ロック解除対応
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = !!muted;
  }

  isMuted() {
    return this.muted;
  }

  /**
   * ユーザー操作時にAudioContextを初期化・resumeする
   */
  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _tone(freq, dur, type = 'square', gainVal = 0.09, delay = 0, slideTo = null) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  click() {
    this._tone(660, 0.045, 'square', 0.05);
  }

  move() {
    this._tone(240, 0.04, 'triangle', 0.07, 0, 320);
  }

  bump() {
    this._tone(110, 0.07, 'square', 0.05, 0, 80);
  }

  heal() {
    this._tone(523, 0.09, 'triangle', 0.09, 0);
    this._tone(659, 0.09, 'triangle', 0.09, 0.08);
    this._tone(784, 0.09, 'triangle', 0.09, 0.16);
    this._tone(1047, 0.18, 'triangle', 0.09, 0.24);
  }

  encounter() {
    this._tone(330, 0.07, 'square', 0.08, 0);
    this._tone(440, 0.07, 'square', 0.08, 0.07);
    this._tone(587, 0.12, 'square', 0.09, 0.14);
  }

  correct() {
    this._tone(587, 0.08, 'square', 0.08, 0);
    this._tone(880, 0.14, 'square', 0.09, 0.08);
  }

  wrong() {
    this._tone(200, 0.12, 'sawtooth', 0.08, 0, 140);
    this._tone(140, 0.18, 'sawtooth', 0.08, 0.11, 100);
  }

  attack() {
    this._tone(520, 0.08, 'square', 0.08, 0, 180);
    this._tone(150, 0.09, 'sawtooth', 0.07, 0.05, 90);
  }

  special() {
    this._tone(523, 0.06, 'square', 0.08, 0);
    this._tone(659, 0.06, 'square', 0.08, 0.05);
    this._tone(784, 0.06, 'square', 0.08, 0.10);
    this._tone(1047, 0.14, 'square', 0.1, 0.15, 440);
  }

  cardThrow() {
    this._tone(440, 0.07, 'triangle', 0.08, 0, 880);
    this._tone(660, 0.08, 'square', 0.07, 0.08, 990);
    this._tone(330, 0.09, 'triangle', 0.07, 0.19, 260);
  }

  cardFail() {
    this._tone(300, 0.09, 'square', 0.07, 0);
    this._tone(220, 0.16, 'triangle', 0.07, 0.09);
  }

  sealSuccess() {
    // レトロRPG封印ファンファーレ！
    const notes = [
      [523, 0.10, 0.00],
      [659, 0.10, 0.10],
      [784, 0.10, 0.20],
      [1047, 0.12, 0.30],
      [784, 0.08, 0.44],
      [1047, 0.32, 0.54],
    ];
    notes.forEach(([f, d, t]) => this._tone(f, d, 'square', 0.09, t));
  }

  rescueAlert() {
    // いきものきょうかい緊急アラート
    for (let i = 0; i < 3; i++) {
      this._tone(660, 0.12, 'square', 0.09, i * 0.24);
      this._tone(440, 0.12, 'square', 0.09, i * 0.24 + 0.12);
    }
  }
}

export const sound = new SoundEngine();
