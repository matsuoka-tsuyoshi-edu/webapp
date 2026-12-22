(function (global) {
  'use strict';

  var STORAGE_KEY = 'kukutsumu_sound_muted';
  var BGM_VOLUME = 0.20; // 20% gentle background volume for studying
  var SE_VOLUME = 0.30;  // 30% of original synthesized SE volume
  var ASSET_VERSION = '1.4.0-20261222';

  var BGM_TRACKS = {
    title: 'assets/01_title_01.ogg?v=' + ASSET_VERSION,
    easy: 'assets/02_jikkuri_01.ogg?v=' + ASSET_VERSION,
    challenge: 'assets/03_challenge_01.ogg?v=' + ASSET_VERSION,
    hard: 'assets/04_hard_01.ogg?v=' + ASSET_VERSION,
    fever: 'assets/05_fever_01.ogg?v=' + ASSET_VERSION
  };

  function SoundManager() {
    this.ctx = null;
    this.muted = false;
    this.bgmKey = null;
    this.bgmAudioMap = {};
    this.currentAudio = null;
    this.userInteracted = false;
    this.bgPaused = false;

    try {
      this.muted = global.localStorage.getItem(STORAGE_KEY) === '1';
    } catch (e) {
      this.muted = false;
    }

    var self = this;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        self.bgPaused = true;
        if (self.currentAudio && !self.currentAudio.paused) {
          try { self.currentAudio.pause(); } catch (e) {}
        }
      } else {
        self.bgPaused = false;
        self.tryPlayCurrentBgm();
      }
    });
  }

  SoundManager.prototype.getAudioForKey = function (key) {
    if (!key || !BGM_TRACKS[key]) return null;
    if (!this.bgmAudioMap[key]) {
      try {
        var a = new Audio(BGM_TRACKS[key]);
        a.loop = true;
        a.preload = 'auto';
        a.volume = BGM_VOLUME;
        this.bgmAudioMap[key] = a;
      } catch (e) {
        return null;
      }
    }
    return this.bgmAudioMap[key];
  };

  SoundManager.prototype.tryPlayCurrentBgm = function () {
    if (this.muted || this.bgPaused || !this.userInteracted || !this.bgmKey) return;
    var target = this.getAudioForKey(this.bgmKey);
    if (!target) return;
    target.volume = BGM_VOLUME;
    if (this.currentAudio && this.currentAudio !== target) {
      try { this.currentAudio.pause(); } catch (e) {}
    }
    this.currentAudio = target;
    if (target.paused) {
      try {
        var p = target.play();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
  };

  SoundManager.prototype.setBgmTrack = function (key, restart) {
    if (!BGM_TRACKS[key]) return;
    var isSame = (this.bgmKey === key);
    if (isSame && !restart) {
      if (this.currentAudio && this.currentAudio.paused) {
        this.tryPlayCurrentBgm();
      }
      return;
    }

    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        if (!isSame || restart) {
          this.currentAudio.currentTime = 0;
        }
      } catch (e) {}
    }

    this.bgmKey = key;
    var nextAudio = this.getAudioForKey(key);
    if (nextAudio) {
      try {
        if (restart || !isSame) nextAudio.currentTime = 0;
      } catch (e) {}
      nextAudio.volume = BGM_VOLUME;
    }
    this.currentAudio = nextAudio;
    this.tryPlayCurrentBgm();
  };

  SoundManager.prototype.unlock = function () {
    this.userInteracted = true;
    if (this.muted) return;

    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (AudioCtx) {
      if (!this.ctx) {
        try {
          this.ctx = new AudioCtx();
        } catch (e) {}
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      // Tiny silent buffer for reliable iOS Safari unlock
      if (this.ctx && !this._iosUnlocked && this.ctx.state === 'running') {
        try {
          var buf = this.ctx.createBuffer(1, 1, 22050);
          var src = this.ctx.createBufferSource();
          src.buffer = buf;
          src.connect(this.ctx.destination);
          src.start(0);
          this._iosUnlocked = true;
        } catch (e) {}
      }
    }

    this.tryPlayCurrentBgm();
  };

  SoundManager.prototype.isMuted = function () {
    return this.muted;
  };

  SoundManager.prototype.setMuted = function (mute) {
    this.muted = !!mute;
    try {
      global.localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
    } catch (e) {}
    if (this.muted) {
      if (this.currentAudio) {
        try { this.currentAudio.pause(); } catch (e) {}
      }
    } else {
      this.unlock();
      this.playTone(660, 0.08, 'sine', 0.12, 0);
      this.tryPlayCurrentBgm();
    }
  };

  SoundManager.prototype.toggleMute = function () {
    this.setMuted(!this.muted);
    return this.muted;
  };

  SoundManager.prototype.playTone = function (freq, duration, type, gainPeak, delay, slideTo) {
    if (this.muted || !this.ctx) return;
    try {
      var peak = Math.max(0.0002, (gainPeak || 0.14) * SE_VOLUME);
      var now = this.ctx.currentTime + (delay || 0);
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (e) {}
  };

  SoundManager.prototype.playSelect = function (stepIndex, isValidComplete) {
    this.unlock();
    var notes = [440, 554.37, 659.25];
    var f = notes[Math.min(stepIndex, 2)] || 440;
    if (isValidComplete) {
      this.playTone(783.99, 0.11, 'triangle', 0.16, 0);
      this.playTone(1046.5, 0.16, 'sine', 0.14, 0.045);
    } else {
      this.playTone(f, 0.085, 'sine', 0.13, 0, f * 1.12);
    }
  };

  SoundManager.prototype.playMatch = function (combo, isHard, isFever) {
    this.unlock();
    var boost = Math.min(combo, 10) * 18;
    var base = 523.25 + boost;
    this.playTone(base, 0.16, 'triangle', 0.16, 0);
    this.playTone(base * 1.25, 0.18, 'triangle', 0.15, 0.045);
    this.playTone(base * 1.5, 0.24, 'sine', 0.14, 0.09);
    if (isHard || isFever) {
      this.playTone(base * 2.0, 0.28, 'sine', 0.13, 0.13);
      this.playTone(base * 2.5, 0.25, 'triangle', 0.08, 0.17);
    }
  };

  SoundManager.prototype.playInvalid = function () {
    this.unlock();
    this.playTone(210, 0.13, 'sawtooth', 0.06, 0, 140);
  };

  SoundManager.prototype.playShuffle = function () {
    this.unlock();
    var freqs = [330, 415, 523, 622, 740];
    for (var i = 0; i < freqs.length; i++) {
      this.playTone(freqs[i], 0.08, 'triangle', 0.07, i * 0.035, freqs[i] * 1.15);
    }
  };

  SoundManager.prototype.playFever = function () {
    this.unlock();
    var arp = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (var i = 0; i < arp.length; i++) {
      this.playTone(arp[i], 0.24, 'triangle', 0.14, i * 0.055);
    }
  };

  SoundManager.prototype.playTick = function () {
    this.unlock();
    this.playTone(880, 0.055, 'sine', 0.08, 0);
  };

  SoundManager.prototype.playTimeUp = function () {
    this.unlock();
    this.playTone(783.99, 0.18, 'triangle', 0.16, 0);
    this.playTone(659.25, 0.18, 'triangle', 0.15, 0.16);
    this.playTone(523.25, 0.42, 'sine', 0.18, 0.32);
  };

  SoundManager.prototype.playReelStop = function (index) {
    this.unlock();
    var notes = [523.25, 659.25, 783.99];
    var f = notes[Math.min(index || 0, 2)] || 523.25;
    this.playTone(f, 0.12, 'triangle', 0.16, 0);
    this.playTone(f * 1.5, 0.16, 'sine', 0.10, 0.03);
  };

  SoundManager.prototype.playRouletteGo = function () {
    this.unlock();
    this.playTone(523.25, 0.12, 'triangle', 0.14, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.14, 0.06);
    this.playTone(783.99, 0.14, 'triangle', 0.15, 0.12);
    this.playTone(1046.5, 0.24, 'sine', 0.16, 0.18);
  };

  global.KukuTsumu = global.KukuTsumu || {};
  global.KukuTsumu.SoundManager = SoundManager;
  global.KukuTsumu.BGM_VOLUME = BGM_VOLUME;
  global.KukuTsumu.SE_VOLUME = SE_VOLUME;
})(window);
