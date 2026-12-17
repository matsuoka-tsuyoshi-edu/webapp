/**
 * images.js
 * ■枠モード / イラスト・自作画像モード管理（アップロード・リサイズ・localStorage保存）
 */
window.YoukaiApp = window.YoukaiApp || {};

window.YoukaiApp.createImageManager = function () {
  const STORAGE_KEY = 'youkaishoot_images_v1';
  const MODE_KEY = 'youkaishoot_rendermode_v1';

  const SLOTS = [
    { id: 'player', label: '自機（お札使い）', sub: '青■枠 ／ プレイヤー', defaultColor: '#38bdf8' },
    { id: 'ofuda', label: 'お札（弾）', sub: '黄■枠 ／ 飛ばすお札', defaultColor: '#fef08a' },
    { id: 'youkai1', label: '妖怪A（前列）', sub: '赤■枠 ／ 前列の妖怪', defaultColor: '#f87171' },
    { id: 'youkai2', label: '妖怪B（後列）', sub: '紫■枠 ／ 後列の妖怪', defaultColor: '#c084fc' },
    { id: 'rare', label: 'レア妖怪（上空）', sub: '金■枠 ／ ボーナス妖怪', defaultColor: '#facc15' }
  ];

  let customDataUrls = {};
  let loadedImages = {};
  let renderMode = 'box'; // 'box'（最初は■枠） | 'image'（イラスト・自作画像）

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      customDataUrls = saved;
    }
    const savedMode = localStorage.getItem(MODE_KEY);
    if (savedMode === 'box' || savedMode === 'image') {
      renderMode = savedMode;
    }
  } catch (e) {}

  function preloadSlot(slotId) {
    const url = customDataUrls[slotId];
    if (!url) {
      delete loadedImages[slotId];
      return;
    }
    const img = new Image();
    img.onload = () => {
      loadedImages[slotId] = img;
    };
    img.src = url;
  }

  SLOTS.forEach((s) => preloadSlot(s.id));

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customDataUrls));
      localStorage.setItem(MODE_KEY, renderMode);
    } catch (e) {
      // 容量超過時はアラート
      alert('画像の保存容量がいっぱいです。不要な画像を減らすか、小さめの画像を選んでください。');
    }
  }

  function setRenderMode(mode) {
    renderMode = mode === 'image' ? 'image' : 'box';
    save();
  }

  function getRenderMode() {
    return renderMode;
  }

  function toggleRenderMode() {
    setRenderMode(renderMode === 'box' ? 'image' : 'box');
    return renderMode;
  }

  function loadImageFile(slotId, file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('ファイルがありません'));
      const useObjectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

      function processImageSrc(srcUrl, revokeAfter) {
        const img = new Image();
        img.onload = () => {
          try {
            // 128x128 にリサイズして透過を維持したPNGデータとして保存
            const size = 128;
            const off = document.createElement('canvas');
            off.width = size;
            off.height = size;
            const ctx = off.getContext('2d');
            ctx.clearRect(0, 0, size, size);

            const scale = Math.min(size / img.width, size / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

            const dataUrl = off.toDataURL('image/png');
            customDataUrls[slotId] = dataUrl;
            preloadSlot(slotId);
            // 自作画像を読み込んだら自動的に画像モードへ切替
            renderMode = 'image';
            save();
            resolve(dataUrl);
          } finally {
            if (revokeAfter) URL.revokeObjectURL(srcUrl);
          }
        };
        img.onerror = () => {
          if (revokeAfter) URL.revokeObjectURL(srcUrl);
          reject(new Error('画像を読み込めませんでした'));
        };
        img.src = srcUrl;
      }

      if (useObjectUrl) {
        const objectUrl = URL.createObjectURL(file);
        processImageSrc(objectUrl, true);
      } else {
        const reader = new FileReader();
        reader.onload = () => processImageSrc(String(reader.result), false);
        reader.onerror = () => reject(new Error('ファイル読み込みに失敗しました'));
        reader.readAsDataURL(file);
      }
    });
  }

  function clearSlot(slotId) {
    delete customDataUrls[slotId];
    delete loadedImages[slotId];
    save();
  }

  function clearAll() {
    customDataUrls = {};
    loadedImages = {};
    renderMode = 'box';
    save();
  }

  function getCustomImage(slotId) {
    return loadedImages[slotId] || null;
  }

  function getCustomDataUrl(slotId) {
    return customDataUrls[slotId] || '';
  }

  /**
   * デフォルトの和風イラスト描画（自作画像が未設定かつimageモード時）
   */
  function drawDefaultArt(ctx, slotId, w, h, tick) {
    ctx.save();
    if (slotId === 'player') {
      // お札使いユニット（藍色の台座＋白いお札ランチャー）
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h * 0.15, w, h * 0.65, 6);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.58);
      ctx.lineTo(w * 0.24, -h * 0.12);
      ctx.lineTo(-w * 0.24, -h * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (slotId === 'ofuda') {
      // 和風お札
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-1.5, -h * 0.3, 3, h * 0.6);
    } else if (slotId === 'youkai1' || slotId === 'youkai2') {
      // コミカルな妖怪（ツノ＋ひとつ目／ふた目）
      const bodyCol = slotId === 'youkai1' ? '#ef4444' : '#a855f7';
      const bob = Math.sin((tick || 0) * 0.12) * 1.5;
      ctx.translate(0, bob);
      // ツノ
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-w * 0.28, -h * 0.35);
      ctx.lineTo(-w * 0.14, -h * 0.62);
      ctx.lineTo(-w * 0.04, -h * 0.35);
      ctx.moveTo(w * 0.28, -h * 0.35);
      ctx.lineTo(w * 0.14, -h * 0.62);
      ctx.lineTo(w * 0.04, -h * 0.35);
      ctx.fill();
      // 本体
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h * 0.38, w, h * 0.78, 7);
      ctx.fill();
      // 目
      ctx.fillStyle = '#ffffff';
      if (slotId === 'youkai1') {
        ctx.beginPath();
        ctx.arc(-w * 0.18, -h * 0.04, w * 0.13, 0, Math.PI * 2);
        ctx.arc(w * 0.18, -h * 0.04, w * 0.13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-w * 0.18, -h * 0.04, w * 0.06, 0, Math.PI * 2);
        ctx.arc(w * 0.18, -h * 0.04, w * 0.06, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // ひとつ目小僧風
        ctx.beginPath();
        ctx.arc(0, -h * 0.06, w * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, -h * 0.06, w * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
      // 口
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-w * 0.18, h * 0.2);
      ctx.lineTo(0, h * 0.14);
      ctx.lineTo(w * 0.18, h * 0.2);
      ctx.stroke();
    } else if (slotId === 'rare') {
      // レア妖怪（光るUFO提灯妖怪）
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.55, h * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7c3aed';
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.14, w * 0.3, h * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-w * 0.22, h * 0.06, 2.5, 0, Math.PI * 2);
      ctx.arc(0, h * 0.1, 2.5, 0, Math.PI * 2);
      ctx.arc(w * 0.22, h * 0.06, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * 指定エンティティを現在のモード（■枠 or 自作画像/イラスト）で描画
   */
  function drawEntity(ctx, slotId, cx, cy, w, h, angleDeg, tick, label) {
    ctx.save();
    ctx.translate(cx, cy);
    if (angleDeg) {
      ctx.rotate((angleDeg * Math.PI) / 180);
    }

    if (renderMode === 'box') {
      const colors = {
        player: { fill: 'rgba(56, 189, 248, 0.28)', stroke: '#38bdf8', text: '#bae6fd' },
        ofuda: { fill: 'rgba(254, 240, 138, 0.85)', stroke: '#f59e0b', text: '#78350f' },
        youkai1: { fill: 'rgba(248, 113, 113, 0.25)', stroke: '#f87171', text: '#fecaca' },
        youkai2: { fill: 'rgba(192, 132, 252, 0.25)', stroke: '#c084fc', text: '#e9d5ff' },
        rare: { fill: 'rgba(250, 204, 21, 0.28)', stroke: '#facc15', text: '#fef08a' }
      }[slotId] || { fill: 'rgba(255,255,255,0.2)', stroke: '#ffffff', text: '#ffffff' };

      ctx.fillStyle = colors.fill;
      ctx.strokeStyle = colors.stroke;
      ctx.lineWidth = 2.2;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);

      // 中心点・向きマーク
      if (slotId === 'player') {
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(-4, -h / 2 - 5, 8, 6);
      }
      if (label) {
        ctx.fillStyle = colors.text;
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 0);
      }
    } else {
      const customImg = loadedImages[slotId];
      if (customImg) {
        ctx.drawImage(customImg, -w / 2, -h / 2, w, h);
      } else {
        drawDefaultArt(ctx, slotId, w, h, tick);
      }
    }

    ctx.restore();
  }

  return {
    SLOTS,
    getRenderMode,
    setRenderMode,
    toggleRenderMode,
    loadImageFile,
    clearSlot,
    clearAll,
    getCustomImage,
    getCustomDataUrl,
    drawEntity
  };
};
