(function (global) {
  'use strict';

  var Sound = {
    enabled: true,
    ctx: null,

    ensureContext: function () {
      if (!this.enabled) return null;
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        try {
          this.ctx = new AudioCtx();
        } catch (e) {
          return null;
        }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return this.ctx;
    },

    tone: function (freq, duration, type, volume, delay) {
      var ctx = this.ensureContext();
      if (!ctx) return;
      var now = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume || 0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (duration || 0.14));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (duration || 0.14) + 0.02);
    },

    playPop: function () {
      this.tone(523.25, 0.08, 'triangle', 0.14, 0);
      this.tone(659.25, 0.09, 'triangle', 0.12, 0.05);
    },

    playRemove: function () {
      this.tone(440, 0.08, 'sine', 0.11, 0);
      this.tone(330, 0.1, 'sine', 0.1, 0.05);
    },

    playStep: function (stepIndex) {
      var scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0];
      var f = scale[stepIndex % scale.length];
      this.tone(f, 0.14, 'triangle', 0.14, 0);
    },

    playError: function () {
      this.tone(300, 0.14, 'sawtooth', 0.08, 0);
      this.tone(220, 0.24, 'sawtooth', 0.08, 0.13);
    },

    playSuccess: function () {
      var notes = [523.25, 659.25, 783.99, 1046.5];
      var self = this;
      notes.forEach(function (n, idx) {
        self.tone(n, 0.22, 'triangle', 0.15, idx * 0.09);
      });
    },

    playHint: function () {
      this.tone(783.99, 0.1, 'sine', 0.1, 0);
      this.tone(987.77, 0.14, 'sine', 0.1, 0.08);
    }
  };

  global.AppSound = Sound;
})(window);
