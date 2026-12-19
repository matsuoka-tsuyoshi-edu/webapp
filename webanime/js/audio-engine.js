// js/audio-engine.js - ステージ横断オーディオ再生・録音・内蔵効果音エンジン（iPad Safari / Chrome 対応）

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.bufferCache = new Map();
    this.activeSources = [];
    this.micStream = null;
    this.micRecorder = null;
    this.micChunks = [];
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (_) {}
    }
    return ctx;
  }

  async decodeDataUrl(dataUrl) {
    if (!dataUrl) return null;
    if (this.bufferCache.has(dataUrl)) return this.bufferCache.get(dataUrl);
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      const res = await fetch(dataUrl);
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr.slice(0));
      this.bufferCache.set(dataUrl, buf);
      return buf;
    } catch (e) {
      console.warn('Audio decode failed:', e);
      return null;
    }
  }

  async preloadTracks(tracks = []) {
    await Promise.all((tracks || []).map(t => this.decodeDataUrl(t.dataUrl)));
  }

  // 全シーンの通算時間に対する各トラックの再生区間を算出
  computeStageOffsets(stages = []) {
    const map = new Map();
    let acc = 0;
    (stages || []).forEach(s => {
      const dur = Math.max(0.5, s.duration || 5.0);
      map.set(s.id, { start: acc, end: acc + dur, duration: dur });
      acc += dur;
    });
    return { map, totalDuration: acc };
  }

  // 再生／動画書き出し対象区間 [rangeStart, rangeEnd] に重なる音声スケジュール一覧を返す
  buildSchedule(stages, tracks, rangeStart, rangeEnd, playbackRate = 1.0) {
    if (!tracks || tracks.length === 0 || !stages || stages.length === 0) return [];
    const { map, totalDuration } = this.computeStageOffsets(stages);
    const schedule = [];

    tracks.forEach(tr => {
      const stInfo = map.get(tr.startStageId);
      if (!stInfo) return;
      const clipDur = Math.max(0.1, tr.duration || 1.0);
      const globalStart = stInfo.start + Math.max(0, Math.min(stInfo.duration - 0.05, tr.startTimeInStage || 0));
      const mode = tr.spanMode || 'across-stages';

      let globalEnd = totalDuration;
      if (mode === 'stage-only') {
        globalEnd = Math.min(stInfo.end, globalStart + clipDur);
      } else if (mode === 'across-stages') {
        globalEnd = Math.min(totalDuration, globalStart + clipDur);
      }

      if (globalEnd <= rangeStart + 0.01 || globalStart >= rangeEnd - 0.01) return;

      const effectiveStart = Math.max(rangeStart, globalStart);
      const effectiveEnd = Math.min(rangeEnd, globalEnd);
      const relStart = Math.max(0, (effectiveStart - rangeStart) / playbackRate);
      const relDuration = Math.max(0.02, (effectiveEnd - effectiveStart) / playbackRate);
      const rawOffset = Math.max(0, effectiveStart - globalStart);
      const loop = mode === 'loop-all';
      const audioOffset = loop ? (rawOffset % clipDur) : rawOffset;

      schedule.push({
        track: tr,
        buffer: this.bufferCache.get(tr.dataUrl) || null,
        relStart,
        relDuration,
        audioOffset,
        volume: Math.max(0, Math.min(1, tr.volume ?? 0.85)),
        loop
      });
    });

    return schedule;
  }

  async startPlayback(stages, tracks, currentStageId, currentTime, isAllStages, playbackRate = 1.0) {
    this.stopPlayback();
    if (!tracks || tracks.length === 0) return;

    const ctx = this.unlock();
    if (!ctx) return;

    await this.preloadTracks(tracks);

    const { map, totalDuration } = this.computeStageOffsets(stages);
    const curInfo = map.get(currentStageId);
    if (!curInfo) return;

    const rangeStart = curInfo.start + Math.max(0, currentTime || 0);
    const rangeEnd = isAllStages ? totalDuration : curInfo.end;
    const schedule = this.buildSchedule(stages, tracks, rangeStart, rangeEnd, playbackRate);

    const now = ctx.currentTime;
    schedule.forEach(item => {
      if (!item.buffer) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = item.buffer;
        src.loop = item.loop;
        src.playbackRate.value = playbackRate;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(item.volume, now + item.relStart);
        src.connect(gain);
        gain.connect(ctx.destination);

        const startAt = now + item.relStart;
        if (item.loop) {
          src.start(startAt, item.audioOffset, item.relDuration);
        } else {
          const remaining = Math.max(0, item.buffer.duration - item.audioOffset);
          const playDur = Math.min(item.relDuration * playbackRate, remaining);
          if (playDur > 0.02) {
            src.start(startAt, item.audioOffset, playDur);
          } else {
            return;
          }
        }
        this.activeSources.push({ src, gain });
      } catch (e) {
        console.warn('Audio schedule error:', e);
      }
    });
  }

  async previewTrack(track) {
    this.stopPlayback();
    const ctx = this.unlock();
    if (!ctx || !track?.dataUrl) return;
    const buf = await this.decodeDataUrl(track.dataUrl);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, track.volume ?? 0.85));
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
    this.activeSources.push({ src, gain });
  }

  stopPlayback() {
    this.activeSources.forEach(({ src, gain }) => {
      try { src.stop(0); } catch (_) {}
      try { src.disconnect(); } catch (_) {}
      try { gain.disconnect(); } catch (_) {}
    });
    this.activeSources = [];
  }

  async startMicRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('このブラウザではマイク録音に対応していません。音声ファイルの追加をご利用ください。');
    }
    this.stopPlayback();
    this.micChunks = [];
    this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeCandidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
    const mime = mimeCandidates.find(m => MediaRecorder.isTypeSupported?.(m)) || '';
    this.micRecorder = mime ? new MediaRecorder(this.micStream, { mimeType: mime }) : new MediaRecorder(this.micStream);
    this.micRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.micChunks.push(e.data);
    };
    this.micRecorder.start(200);
  }

  stopMicRecording() {
    return new Promise((resolve, reject) => {
      if (!this.micRecorder || this.micRecorder.state === 'inactive') {
        this._releaseMicStream();
        resolve(null);
        return;
      }
      const mimeType = this.micRecorder.mimeType || 'audio/webm';
      this.micRecorder.onstop = () => {
        const blob = new Blob(this.micChunks, { type: mimeType });
        this._releaseMicStream();
        this.micRecorder = null;
        this.micChunks = [];
        const reader = new FileReader();
        reader.onload = () => resolve({ dataUrl: reader.result, blob });
        reader.onerror = () => reject(new Error('録音データの読み込みに失敗しました'));
        reader.readAsDataURL(blob);
      };
      this.micRecorder.stop();
    });
  }

  _releaseMicStream() {
    if (this.micStream) {
      this.micStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
      this.micStream = null;
    }
  }

  // オフラインでもすぐ試せる内蔵効果音（WAV PCM 生成）
  createBuiltInSampleDataUrl(presetKey) {
    const sampleRate = 22050;
    let duration = 1.2;
    let renderSample;

    if (presetKey === 'chime') {
      duration = 1.6;
      renderSample = (t) => {
        const seg = t < 0.7 ? 0 : 1;
        const lt = seg === 0 ? t : t - 0.7;
        const freq = seg === 0 ? 659.25 : 523.25;
        const env = Math.exp(-lt * 4.2);
        return (Math.sin(2 * Math.PI * freq * lt) + 0.35 * Math.sin(4 * Math.PI * freq * lt)) * 0.4 * env;
      };
    } else if (presetKey === 'fanfare') {
      duration = 1.8;
      const notes = [
        { s: 0.0, d: 0.18, f: 523.25 },
        { s: 0.18, d: 0.18, f: 659.25 },
        { s: 0.36, d: 0.18, f: 783.99 },
        { s: 0.54, d: 1.2, f: 1046.5 }
      ];
      renderSample = (t) => {
        let v = 0;
        notes.forEach(n => {
          if (t >= n.s && t < n.s + n.d) {
            const lt = t - n.s;
            const env = Math.min(1, lt / 0.02) * Math.exp(-lt * (n.d > 0.5 ? 2.2 : 6));
            v += (Math.sin(2 * Math.PI * n.f * lt) * 0.65 + Math.sin(4 * Math.PI * n.f * lt) * 0.25) * env;
          }
        });
        return Math.max(-0.9, Math.min(0.9, v * 0.45));
      };
    } else if (presetKey === 'drum') {
      duration = 2.0;
      renderSample = (t) => {
        const beat = Math.floor(t * 2);
        const lt = t - beat * 0.5;
        const env = Math.exp(-lt * 11);
        const freq = 130 - lt * 120;
        return Math.sin(2 * Math.PI * Math.max(45, freq) * lt) * env * 0.75;
      };
    } else {
      // 'sparkle'
      duration = 1.0;
      renderSample = (t) => {
        const freqs = [880, 1174.66, 1396.91, 1760];
        const idx = Math.min(freqs.length - 1, Math.floor(t * 8));
        const lt = t - idx * 0.125;
        const env = Math.exp(-Math.max(0, lt) * 7.5);
        return Math.sin(2 * Math.PI * freqs[idx] * Math.max(0, lt)) * 0.45 * env;
      };
    }

    const numSamples = Math.floor(sampleRate * duration);
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    for (let i = 0; i < numSamples; i++) {
      const sample = Math.max(-1, Math.min(1, renderSample(i / sampleRate)));
      view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return { dataUrl: `data:audio/wav;base64,${btoa(binary)}`, duration };
  }
}
