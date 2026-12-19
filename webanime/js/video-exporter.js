// js/video-exporter.js - ブラウザ完結型 MP4 / WebM 動画書き出しエンジン（iPad Safari / Chrome 対応）
import { evaluateObjectAtTime } from './animator.js';
import { SHAPE_POINTS, SHAPE_TYPES, wrapTextLines } from './shapes.js';

export class VideoExporter {
  static getSupportedMimeType() {
    if (typeof MediaRecorder === 'undefined') return null;
    const candidates = [
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) {
          return mime;
        }
      } catch (e) {}
    }
    return '';
  }

  static loadImage(src) {
    return new Promise((resolve) => {
      if (!src) { resolve(null); return; }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  static async exportAllStages(stages, pathType = 'bezier', canvasEl, onProgress, options = {}) {
    if (!stages || stages.length === 0) {
      throw new Error('書き出すシーンがありません。');
    }
    if (typeof MediaRecorder === 'undefined' || !canvasEl || !canvasEl.captureStream) {
      throw new Error('このブラウザでは動画の書き出しに対応していません。Safari または最新の Chrome をお使いください。');
    }

    const mimeType = VideoExporter.getSupportedMimeType();
    if (mimeType === null) {
      throw new Error('動画録画機能（MediaRecorder）が利用できません。');
    }

    // 1. 全画像を事前にロード
    const imageCache = new Map();
    const urls = new Set();
    stages.forEach(s => {
      if (s.backgroundImage) urls.add(s.backgroundImage);
      (s.objects || []).forEach(o => {
        if (o.imageUrl) urls.add(o.imageUrl);
      });
    });
    await Promise.all(Array.from(urls).map(async (u) => {
      const img = await VideoExporter.loadImage(u);
      if (img) imageCache.set(u, img);
    }));

    // 2. キャンバス解像度設定（偶数サイズにしてH.264エンコーダ互換性を確保）
    const baseW = Math.max(200, Math.round((stages[0].width || 800) / 2) * 2);
    const baseH = Math.max(200, Math.round((stages[0].height || 450) / 2) * 2);
    canvasEl.width = baseW;
    canvasEl.height = baseH;
    const ctx = canvasEl.getContext('2d');

    const totalDuration = stages.reduce((sum, s) => sum + Math.max(0.5, s.duration || 5.0), 0);

    // 3. MediaRecorder 準備（音声スケジュールがある場合は WebAudio でミックス）
    const canvasStream = canvasEl.captureStream(30);
    let combinedStream = canvasStream;
    let exportAudioCtx = null;
    const audioSources = [];
    const preparedAudioItems = [];

    const audioSchedule = Array.isArray(options.audioSchedule) ? options.audioSchedule : [];
    const AC = window.AudioContext || window.webkitAudioContext;
    if (audioSchedule.length > 0 && AC) {
      try {
        exportAudioCtx = new AC();
        if (exportAudioCtx.state === 'suspended') {
          await exportAudioCtx.resume();
        }
        const dest = exportAudioCtx.createMediaStreamDestination();
        for (const item of audioSchedule) {
          const url = item?.track?.dataUrl;
          if (!url) continue;
          try {
            const resp = await fetch(url);
            const arr = await resp.arrayBuffer();
            const buf = await exportAudioCtx.decodeAudioData(arr);
            preparedAudioItems.push({ item, buf, dest });
          } catch (_) {}
        }
        if (preparedAudioItems.length > 0 && dest.stream.getAudioTracks().length > 0) {
          combinedStream = new MediaStream([
            ...canvasStream.getVideoTracks(),
            ...dest.stream.getAudioTracks()
          ]);
        } else {
          try { await exportAudioCtx.close(); } catch (_) {}
          exportAudioCtx = null;
        }
      } catch (_) {
        exportAudioCtx = null;
      }
    }

    const cleanupExportAudio = () => {
      audioSources.forEach(({ src, gain }) => {
        try { src.stop(0); } catch (_) {}
        try { src.disconnect(); } catch (_) {}
        try { gain.disconnect(); } catch (_) {}
      });
      audioSources.length = 0;
      if (exportAudioCtx) {
        try { exportAudioCtx.close(); } catch (_) {}
        exportAudioCtx = null;
      }
    };

    const recorderOptions = mimeType ? { mimeType, videoBitsPerSecond: 3500000 } : { videoBitsPerSecond: 3500000 };
    let recorder;
    try {
      recorder = new MediaRecorder(combinedStream, recorderOptions);
    } catch (e) {
      try {
        recorder = new MediaRecorder(combinedStream);
      } catch (e2) {
        cleanupExportAudio();
        recorder = new MediaRecorder(canvasStream);
      }
    }

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    let cancelled = false;
    let rafId = null;

    const controller = {
      cancel: () => {
        cancelled = true;
        if (rafId) cancelAnimationFrame(rafId);
        cleanupExportAudio();
        try {
          if (recorder && recorder.state !== 'inactive') recorder.stop();
        } catch (e) {}
      }
    };

    const resultPromise = new Promise((resolve, reject) => {
      recorder.onerror = (err) => {
        cleanupExportAudio();
        reject(err?.error || new Error('動画エンコード中にエラーが発生しました。'));
      };
      recorder.onstop = () => {
        cleanupExportAudio();
        if (cancelled) {
          reject(new Error('CANCELLED'));
          return;
        }
        const finalMime = recorder.mimeType || mimeType || 'video/mp4';
        const isMp4 = finalMime.toLowerCase().includes('mp4');
        const blob = new Blob(chunks, { type: finalMime });
        resolve({
          blob,
          mimeType: finalMime,
          extension: isMp4 ? 'mp4' : 'webm'
        });
      };

      // 最初のフレームを描画してから録画＋音声スケジュール開始
      VideoExporter.drawStageFrame(ctx, stages[0], 0, baseW, baseH, pathType, imageCache, options);
      if (exportAudioCtx && preparedAudioItems.length > 0) {
        const audioBaseNow = exportAudioCtx.currentTime + 0.03;
        preparedAudioItems.forEach(({ item, buf, dest }) => {
          try {
            const src = exportAudioCtx.createBufferSource();
            src.buffer = buf;
            src.loop = !!item.loop;
            const gain = exportAudioCtx.createGain();
            gain.gain.setValueAtTime(item.volume ?? 0.85, audioBaseNow + item.relStart);
            src.connect(gain);
            gain.connect(dest);
            if (item.loop) {
              src.start(audioBaseNow + item.relStart, item.audioOffset, item.relDuration);
            } else {
              const rem = Math.max(0, buf.duration - item.audioOffset);
              const dur = Math.min(item.relDuration, rem);
              if (dur > 0.02) src.start(audioBaseNow + item.relStart, item.audioOffset, dur);
            }
            audioSources.push({ src, gain });
          } catch (_) {}
        });
      }
      recorder.start(250);

      const startTime = performance.now();

      const step = () => {
        if (cancelled) return;
        const elapsed = (performance.now() - startTime) / 1000;

        if (elapsed >= totalDuration) {
          const lastStage = stages[stages.length - 1];
          VideoExporter.drawStageFrame(ctx, lastStage, lastStage.duration || 5.0, baseW, baseH, pathType, imageCache, options);
          if (onProgress) {
            onProgress(1, stages.length, stages.length, totalDuration, totalDuration);
          }
          setTimeout(() => {
            if (!cancelled && recorder.state !== 'inactive') {
              recorder.stop();
            }
          }, 120);
          return;
        }

        // 現在どのシーンの何秒目かを計算
        let acc = 0;
        let curStage = stages[0];
        let curStageIdx = 0;
        let localTime = 0;
        for (let i = 0; i < stages.length; i++) {
          const dur = Math.max(0.5, stages[i].duration || 5.0);
          if (elapsed <= acc + dur || i === stages.length - 1) {
            curStage = stages[i];
            curStageIdx = i;
            localTime = Math.min(dur, Math.max(0, elapsed - acc));
            break;
          }
          acc += dur;
        }

        VideoExporter.drawStageFrame(ctx, curStage, localTime, baseW, baseH, pathType, imageCache, options);
        if (onProgress) {
          onProgress(Math.min(0.99, elapsed / totalDuration), curStageIdx + 1, stages.length, elapsed, totalDuration);
        }

        rafId = requestAnimationFrame(step);
      };

      rafId = requestAnimationFrame(step);
    });

    return { promise: resultPromise, cancel: controller.cancel };
  }

  static drawStageFrame(ctx, stage, time, canvasW, canvasH, pathType, imageCache, options = {}) {
    const sw = stage.width || 800;
    const sh = stage.height || 450;

    ctx.save();
    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.fillStyle = stage.backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // ステージ解像度が異なるシーンでもキャンバスへフィットさせる
    const fitScale = Math.min(canvasW / sw, canvasH / sh);
    const offsetX = (canvasW - sw * fitScale) / 2;
    const offsetY = (canvasH - sh * fitScale) / 2;
    ctx.translate(offsetX, offsetY);
    ctx.scale(fitScale, fitScale);

    ctx.beginPath();
    ctx.rect(0, 0, sw, sh);
    ctx.clip();

    // 背景画像 (cover / xMidYMid slice)
    if (stage.backgroundImage && imageCache.has(stage.backgroundImage)) {
      const bgImg = imageCache.get(stage.backgroundImage);
      const iw = bgImg.naturalWidth || sw;
      const ih = bgImg.naturalHeight || sh;
      const scale = Math.max(sw / iw, sh / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(bgImg, (sw - dw) / 2, (sh - dh) / 2, dw, dh);
    }

    // グリッド線の書き出しオプション（薄い灰色 20px / 100px）
    if (options && options.includeGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 20; gx < sw; gx += 20) {
        if (gx % 100 === 0) continue;
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, sh);
      }
      for (let gy = 20; gy < sh; gy += 20) {
        if (gy % 100 === 0) continue;
        ctx.moveTo(0, gy);
        ctx.lineTo(sw, gy);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let gx = 100; gx < sw; gx += 100) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, sh);
      }
      for (let gy = 100; gy < sh; gy += 100) {
        ctx.moveTo(0, gy);
        ctx.lineTo(sw, gy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // オブジェクト描画（最背面→最前面）
    const objects = [...(stage.objects || [])].reverse();
    objects.forEach((obj) => {
      if (!obj.visible) return;
      const st = evaluateObjectAtTime(obj, time, pathType);
      if (st.visible === false || (st.opacity !== undefined && st.opacity <= 0.001)) return;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, st.opacity ?? 1));
      ctx.translate(st.x, st.y);
      if (st.rotation) {
        ctx.rotate((st.rotation * Math.PI) / 180);
      }
      if (st.skewX || st.skewY) {
        const tx = Math.tan(((st.skewX || 0) * Math.PI) / 180);
        const ty = Math.tan(((st.skewY || 0) * Math.PI) / 180);
        ctx.transform(1, ty, tx, 1, 0, 0);
      }

      if (obj.type === SHAPE_TYPES.TEXT) {
        if (st.textCrossfade && st.textCrossfade.textA !== st.textCrossfade.textB) {
          if (st.textCrossfade.opacityA > 0.005) {
            VideoExporter.drawText(ctx, st, st.textCrossfade.textA, st.textCrossfade.opacityA, true);
          }
          if (st.textCrossfade.opacityB > 0.005) {
            VideoExporter.drawText(ctx, st, st.textCrossfade.textB, st.textCrossfade.opacityB, false);
          }
        } else {
          VideoExporter.drawText(ctx, st, st.text, 1, true);
        }
      } else if (obj.type === SHAPE_TYPES.IMAGE && obj.imageUrl && imageCache.has(obj.imageUrl)) {
        const img = imageCache.get(obj.imageUrl);
        const w = st.width || 100;
        const h = st.height || 100;
        const iw = img.naturalWidth || w;
        const ih = img.naturalHeight || h;
        const scale = Math.min(w / iw, h / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      } else {
        const pts = st.points || SHAPE_POINTS[st.shape || obj.type] || SHAPE_POINTS[SHAPE_TYPES.RECT];
        const rx = (st.width || 64) / 2;
        const ry = (st.height || 64) / 2;
        if (pts && pts.length > 0) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x * rx, pts[0].y * ry);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x * rx, pts[i].y * ry);
          }
          ctx.closePath();
          if (st.fillColor && st.fillColor !== 'transparent' && st.fillColor !== 'none') {
            ctx.fillStyle = st.fillColor;
            ctx.fill();
          }
          if ((st.strokeWidth ?? 2) > 0 && st.strokeColor && st.strokeColor !== 'transparent' && st.strokeColor !== 'none') {
            ctx.lineWidth = st.strokeWidth ?? 2;
            ctx.lineJoin = 'round';
            ctx.strokeStyle = st.strokeColor;
            ctx.stroke();
          }
        }
      }

      ctx.restore();
    });

    ctx.restore();
  }

  static drawText(ctx, st, textStr, extraOpacity = 1, drawBox = true) {
    const fontSize = st.fontSize || 24;
    const fontFamily = st.fontFamily || "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";
    const rawText = (textStr !== undefined && textStr !== null) ? textStr : (st.text || '文字');
    const boxWidth = Math.max(st.width || 160, 40);
    const boxHeight = Math.max(st.height || 48, 30);
    const padX = 8;
    const padY = 6;
    const maxWidth = Math.max(20, boxWidth - padX * 2);
    const textAlign = st.textAlign || 'center';
    const verticalAlign = st.verticalAlign || 'middle';

    if (drawBox) {
      const hasBoxBg = st.textBgColor && st.textBgColor !== 'transparent' && st.textBgColor !== 'none';
      const hasBoxBorder = (st.textBorderWidth || 0) > 0 && st.textBorderColor && st.textBorderColor !== 'transparent' && st.textBorderColor !== 'none';
      if (hasBoxBg || hasBoxBorder) {
        const bx = -boxWidth / 2;
        const by = -boxHeight / 2;
        const r = Math.min(8, boxWidth / 2, boxHeight / 2);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(bx + r, by);
        ctx.lineTo(bx + boxWidth - r, by);
        ctx.quadraticCurveTo(bx + boxWidth, by, bx + boxWidth, by + r);
        ctx.lineTo(bx + boxWidth, by + boxHeight - r);
        ctx.quadraticCurveTo(bx + boxWidth, by + boxHeight, bx + boxWidth - r, by + boxHeight);
        ctx.lineTo(bx + r, by + boxHeight);
        ctx.quadraticCurveTo(bx, by + boxHeight, bx, by + boxHeight - r);
        ctx.lineTo(bx, by + r);
        ctx.quadraticCurveTo(bx, by, bx + r, by);
        ctx.closePath();
        if (hasBoxBg) {
          ctx.fillStyle = st.textBgColor;
          ctx.fill();
        }
        if (hasBoxBorder) {
          ctx.lineWidth = st.textBorderWidth;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = st.textBorderColor;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    const lines = wrapTextLines(rawText, fontSize, maxWidth, fontFamily, 'bold');
    const lineHeight = Math.round(fontSize * 1.28);
    const lineCount = Math.max(1, lines.length);

    let lineX = 0;
    let align = 'center';
    if (textAlign === 'left') {
      align = 'left';
      lineX = -boxWidth / 2 + padX;
    } else if (textAlign === 'right') {
      align = 'right';
      lineX = boxWidth / 2 - padX;
    }

    let startY = 0;
    if (verticalAlign === 'top') {
      startY = -boxHeight / 2 + padY + lineHeight / 2;
    } else if (verticalAlign === 'bottom') {
      startY = boxHeight / 2 - padY - lineHeight / 2 - (lineCount - 1) * lineHeight;
    } else {
      startY = -((lineCount - 1) * lineHeight) / 2;
    }

    ctx.save();
    ctx.globalAlpha *= extraOpacity;
    ctx.font = `bold ${fontSize}px ${fontFamily}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    lines.forEach((lineText, idx) => {
      const y = startY + idx * lineHeight;
      const txt = lineText || ' ';
      if ((st.strokeWidth || 0) > 0 && st.strokeColor && st.strokeColor !== 'transparent') {
        ctx.lineWidth = st.strokeWidth * 0.5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = st.strokeColor;
        ctx.strokeText(txt, lineX, y);
      }
      ctx.fillStyle = st.fillColor || '#ffffff';
      ctx.fillText(txt, lineX, y);
    });
    ctx.restore();
  }
}
