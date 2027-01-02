/* ============================================================
 * KAND storage.js — 自動保存 (localStorage)・JSON入出力・Undo/Redo履歴
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  // 自動保存読み込み
  KAND.loadFromStorage = function () {
    try {
      const raw = localStorage.getItem(KAND.STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.meta && Array.isArray(parsed.objects)) {
        return parsed;
      }
    } catch (e) {
      console.warn('loadFromStorage failed:', e);
    }
    return null;
  };

  // 自動保存書き込み（カード単体編集中は正規A4座標へ戻したコピーを保存して破損防止）
  KAND.saveToStorage = function (doc) {
    try {
      const target = (KAND.getNormalizedDoc && typeof KAND.getNormalizedDoc === 'function')
        ? KAND.getNormalizedDoc(doc)
        : doc;
      target.meta.updatedAt = new Date().toISOString();
      localStorage.setItem(KAND.STORAGE_KEY, JSON.stringify(target));
      return { ok: true };
    } catch (e) {
      console.warn('saveToStorage failed:', e);
      return { ok: false, error: e };
    }
  };

  // ダウンロード補助
  KAND.downloadBlob = function (blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  // JSONファイル保存
  KAND.exportJson = function (doc) {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    KAND.downloadBlob(blob, KAND.safeFileName(doc.meta.title, 'json'));
  };

  // JSONファイル読み込み
  KAND.importJson = async function (file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !parsed.meta) {
      throw new Error('KAND形式のJSONファイルではありません。');
    }
    parsed.objects = Array.isArray(parsed.objects) ? parsed.objects : [];
    parsed.wordHtml = typeof parsed.wordHtml === 'string' ? parsed.wordHtml : '';
    return parsed;
  };

  // 画像ファイルのData URL化（適度にリサイズして容量・速度を最適化）
  KAND.readImageAsDataUrl = function (file, maxEdge) {
    maxEdge = maxEdge || 1400;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('画像の読み込みに失敗しました。'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('画像データを開けませんでした。'));
        img.onload = () => {
          let w = img.naturalWidth;
          let h = img.naturalHeight;
          if (w > maxEdge || h > maxEdge) {
            const ratio = Math.min(maxEdge / w, maxEdge / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const isPng = /png|webp|gif/i.test(file.type || '');
          const dataUrl = isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86);
          resolve({ dataUrl, width: w, height: h });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  // Undo / Redo スナップショット履歴マネージャ
  KAND.History = function (maxSteps) {
    this.maxSteps = maxSteps || 40;
    this.stack = [];
    this.index = -1;
  };

  KAND.History.prototype.reset = function (doc) {
    this.stack = [JSON.stringify(doc)];
    this.index = 0;
  };

  KAND.History.prototype.push = function (doc) {
    const snap = JSON.stringify(doc);
    if (this.index >= 0 && this.stack[this.index] === snap) return false;
    if (this.index < this.stack.length - 1) {
      this.stack = this.stack.slice(0, this.index + 1);
    }
    this.stack.push(snap);
    if (this.stack.length > this.maxSteps) {
      this.stack.shift();
    } else {
      this.index += 1;
    }
    return true;
  };

  KAND.History.prototype.canUndo = function () {
    return this.index > 0;
  };

  KAND.History.prototype.canRedo = function () {
    return this.index >= 0 && this.index < this.stack.length - 1;
  };

  KAND.History.prototype.undo = function () {
    if (!this.canUndo()) return null;
    this.index -= 1;
    return JSON.parse(this.stack[this.index]);
  };

  KAND.History.prototype.redo = function () {
    if (!this.canRedo()) return null;
    this.index += 1;
    return JSON.parse(this.stack[this.index]);
  };
})(window);
