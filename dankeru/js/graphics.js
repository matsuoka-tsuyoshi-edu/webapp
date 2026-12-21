/**
 * だんける (Dunkel) - 2Dグラフィック & スプライトエンジン (480×360)
 *
 * - 背景描画用オフスクリーンCanvas（図形・線・塗りつぶし・画像貼付）と
 *   スプライトレイヤーを分離し、スプライト移動時に背景を消さずに再描画可能
 * - スキャンライン・フラッドフィルによる本物の「塗りつぶす(x, y, 色)」
 * - 内蔵プリセット画像（dunkel, ほし, ボール, ロケット, ハート, コイン, おばけ, りんご）＋ローカル画像読込
 */

export const GFX_WIDTH = 480;
export const GFX_HEIGHT = 360;

export const COLOR_PALETTE = [
  '#090d16', // 0: 黒
  '#2563eb', // 1: 青
  '#ef4444', // 2: 赤
  '#d946ef', // 3: 紫（マゼンタ）
  '#22c55e', // 4: 緑
  '#06b6d4', // 5: 水色（シアン）
  '#facc15', // 6: 黄
  '#f8fafc', // 7: 白
];

const PRESET_ALIAS = {
  'だんける': 'dunkel',
  'フクロウ': 'dunkel',
  'dunkel': 'dunkel',
  'ほし': 'star',
  '星': 'star',
  'star': 'star',
  'ボール': 'ball',
  'ball': 'ball',
  'ロケット': 'ship',
  'ship': 'ship',
  'ハート': 'heart',
  'heart': 'heart',
  'コイン': 'coin',
  'coin': 'coin',
  'おばけ': 'enemy',
  'てき': 'enemy',
  'enemy': 'enemy',
  'りんご': 'apple',
  'apple': 'apple',
};

function svgToDataUrl(svg) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const PRESET_SVG_URLS = {
  star: svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><polygon points="32,4 40,22 60,24 45,38 49,58 32,48 15,58 19,38 4,24 24,22" fill="#facc15" stroke="#ca8a04" stroke-width="3" stroke-linejoin="round"/></svg>`
  ),
  ball: svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="g" cx="35%" cy="30%"><stop offset="0%" stop-color="#93c5fd"/><stop offset="65%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient></defs><circle cx="32" cy="32" r="28" fill="url(#g)" stroke="#ffffff" stroke-width="2"/></svg>`
  ),
  ship: svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><polygon points="32,4 54,48 32,40 10,48" fill="#38bdf8" stroke="#0284c7" stroke-width="3" stroke-linejoin="round"/><circle cx="32" cy="26" r="6" fill="#fef08a"/><polygon points="24,46 32,60 40,46" fill="#f97316"/></svg>`
  ),
  heart: svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 56 C12 42 4 30 4 19 A14 14 0 0 1 32 15 A14 14 0 0 1 60 19 C60 30 52 42 32 56 Z" fill="#ef4444" stroke="#991b1b" stroke-width="3"/></svg>`
  ),
  coin: svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="#fbbf24" stroke="#b45309" stroke-width="4"/><rect x="27" y="18" width="10" height="28" rx="4" fill="#fef3c7"/></svg>`
  ),
  enemy: svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M12 56 L12 28 A20 20 0 0 1 52 28 L52 56 L42 48 L32 56 L22 48 Z" fill="#d946ef" stroke="#701a75" stroke-width="3"/><circle cx="24" cy="28" r="5" fill="#ffffff"/><circle cx="40" cy="28" r="5" fill="#ffffff"/><circle cx="25" cy="28" r="2.5" fill="#0f172a"/><circle cx="41" cy="28" r="2.5" fill="#0f172a"/></svg>`
  ),
  apple: svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M32 18 C20 12 10 22 12 36 C14 50 24 58 32 54 C40 58 50 50 52 36 C54 22 44 12 32 18 Z" fill="#ef4444" stroke="#991b1b" stroke-width="2.5"/><path d="M32 18 Q34 8 42 6" stroke="#78350f" stroke-width="3" fill="none"/><ellipse cx="40" cy="11" rx="7" ry="4" fill="#22c55e" transform="rotate(-20 40 11)"/></svg>`
  ),
};

export function resolveColor(colorArg, fallback = '#f8fafc') {
  if (colorArg === undefined || colorArg === null) return fallback;
  if (typeof colorArg === 'number') {
    const idx = Math.trunc(colorArg);
    if (idx >= 0 && idx < COLOR_PALETTE.length) return COLOR_PALETTE[idx];
    return fallback;
  }
  if (typeof colorArg === 'string' && colorArg.trim() !== '') {
    return colorArg.trim();
  }
  return fallback;
}

function parseHexToRgba(hex) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = hex;
  const computed = ctx.fillStyle;
  if (computed.startsWith('#')) {
    const h = computed.slice(1);
    const full =
      h.length === 3
        ? h
            .split('')
            .map((c) => c + c)
            .join('')
        : h;
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
      255,
    ];
  }
  const m = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (m) {
    return [
      Number(m[1]),
      Number(m[2]),
      Number(m[3]),
      m[4] !== undefined ? Math.round(Number(m[4]) * 255) : 255,
    ];
  }
  return [255, 255, 255, 255];
}

export class GraphicsEngine {
  /**
   * @param {HTMLCanvasElement|null} displayCanvas
   * @param {{ onActivated?: () => void }} [hooks]
   */
  constructor(displayCanvas = null, hooks = {}) {
    this.displayCanvas = displayCanvas;
    this.displayCtx = displayCanvas ? displayCanvas.getContext('2d') : null;
    this.onActivated = typeof hooks.onActivated === 'function' ? hooks.onActivated : () => {};

    // 背景描画用オフスクリーンCanvas
    this.drawCanvas = document.createElement('canvas');
    this.drawCanvas.width = GFX_WIDTH;
    this.drawCanvas.height = GFX_HEIGHT;
    this.drawCtx = this.drawCanvas.getContext('2d', { willReadFrequently: true });

    this.bgColor = COLOR_PALETTE[0];
    this.drawColor = COLOR_PALETTE[7];
    this.activated = false;

    this.imageSlots = new Map(); // slotId -> HTMLImageElement
    this.customAssets = new Map(); // name -> HTMLImageElement
    this.presetCache = new Map(); // key -> HTMLImageElement
    this.sprites = new Map(); // spriteId -> { img, x, y, w, h, visible }

    this.preloadPresets();
    this.clear(0, false);
  }

  preloadPresets() {
    const load = (key, src) => {
      const img = new Image();
      img.onload = () => {
        if (this.activated) this.renderFrame();
      };
      img.src = src;
      this.presetCache.set(key, img);
    };

    load('dunkel', new URL('../assets/dunkel-icon.png', import.meta.url).href);
    for (const [k, url] of Object.entries(PRESET_SVG_URLS)) {
      load(k, url);
    }
  }

  registerCustomImage(name, dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.customAssets.set(name, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      img.src = dataUrl;
    });
  }

  getCustomAssetNames() {
    return Array.from(this.customAssets.keys());
  }

  markUsed() {
    if (!this.activated) {
      this.activated = true;
      this.onActivated();
    }
  }

  resetForNewRun() {
    this.activated = false;
    this.drawColor = COLOR_PALETTE[7];
    this.sprites.clear();
    this.imageSlots.clear();
    this.clear(0, false);
  }

  clear(colorArg = 0, activate = true) {
    if (activate) this.markUsed();
    this.bgColor = resolveColor(colorArg, COLOR_PALETTE[0]);
    this.drawCtx.fillStyle = this.bgColor;
    this.drawCtx.fillRect(0, 0, GFX_WIDTH, GFX_HEIGHT);
    this.renderFrame();
  }

  setBackground(colorArg) {
    this.clear(colorArg, true);
  }

  setDrawColor(colorArg) {
    this.markUsed();
    this.drawColor = resolveColor(colorArg, COLOR_PALETTE[7]);
  }

  drawPixel(x, y, colorArg) {
    this.markUsed();
    this.drawCtx.fillStyle = resolveColor(colorArg, this.drawColor);
    this.drawCtx.fillRect(Math.round(x), Math.round(y), 2, 2);
    this.renderFrame();
  }

  drawLine(x1, y1, x2, y2, colorArg, width = 2) {
    this.markUsed();
    const ctx = this.drawCtx;
    ctx.strokeStyle = resolveColor(colorArg, this.drawColor);
    ctx.lineWidth = Math.max(1, width);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    this.renderFrame();
  }

  drawRect(x, y, w, h, colorArg, filled = false) {
    this.markUsed();
    const ctx = this.drawCtx;
    const col = resolveColor(colorArg, this.drawColor);
    if (filled) {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    } else {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
    }
    this.renderFrame();
  }

  drawCircle(x, y, r, colorArg, filled = false) {
    this.markUsed();
    const ctx = this.drawCtx;
    const col = resolveColor(colorArg, this.drawColor);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    if (filled) {
      ctx.fillStyle = col;
      ctx.fill();
    } else {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    this.renderFrame();
  }

  drawText(x, y, text, colorArg, size = 18) {
    this.markUsed();
    const ctx = this.drawCtx;
    ctx.fillStyle = resolveColor(colorArg, this.drawColor);
    ctx.font = `bold ${Math.max(8, Math.min(120, size))}px sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(String(text), x, y);
    this.renderFrame();
  }

  floodFill(startX, startY, colorArg) {
    this.markUsed();
    const sx = Math.round(startX);
    const sy = Math.round(startY);
    if (sx < 0 || sx >= GFX_WIDTH || sy < 0 || sy >= GFX_HEIGHT) return;

    const fillHex = resolveColor(colorArg, this.drawColor);
    const [fr, fg, fb, fa] = parseHexToRgba(fillHex);

    const imgData = this.drawCtx.getImageData(0, 0, GFX_WIDTH, GFX_HEIGHT);
    const data = imgData.data;
    const baseIdx = (sy * GFX_WIDTH + sx) * 4;
    const tr = data[baseIdx];
    const tg = data[baseIdx + 1];
    const tb = data[baseIdx + 2];
    const ta = data[baseIdx + 3];

    // すでに同じ色なら何もしない
    if (
      Math.abs(tr - fr) <= 4 &&
      Math.abs(tg - fg) <= 4 &&
      Math.abs(tb - fb) <= 4 &&
      Math.abs(ta - fa) <= 4
    ) {
      return;
    }

    const tolerance = 32;
    const matchesTarget = (p) =>
      Math.abs(data[p] - tr) <= tolerance &&
      Math.abs(data[p + 1] - tg) <= tolerance &&
      Math.abs(data[p + 2] - tb) <= tolerance &&
      Math.abs(data[p + 3] - ta) <= tolerance;

    const visited = new Uint8Array(GFX_WIDTH * GFX_HEIGHT);
    const stack = [sx, sy];

    while (stack.length > 0) {
      const y = stack.pop();
      const x = stack.pop();
      let lx = x;
      while (lx >= 0 && !visited[y * GFX_WIDTH + lx] && matchesTarget((y * GFX_WIDTH + lx) * 4)) {
        lx -= 1;
      }
      lx += 1;

      let spanAbove = false;
      let spanBelow = false;
      for (let cx = lx; cx < GFX_WIDTH; cx++) {
        const cell = y * GFX_WIDTH + cx;
        if (visited[cell] || !matchesTarget(cell * 4)) break;
        visited[cell] = 1;
        const p = cell * 4;
        data[p] = fr;
        data[p + 1] = fg;
        data[p + 2] = fb;
        data[p + 3] = fa;

        if (y > 0) {
          const upCell = (y - 1) * GFX_WIDTH + cx;
          const upMatch = !visited[upCell] && matchesTarget(upCell * 4);
          if (!spanAbove && upMatch) {
            stack.push(cx, y - 1);
            spanAbove = true;
          } else if (spanAbove && !upMatch) {
            spanAbove = false;
          }
        }

        if (y < GFX_HEIGHT - 1) {
          const downCell = (y + 1) * GFX_WIDTH + cx;
          const downMatch = !visited[downCell] && matchesTarget(downCell * 4);
          if (!spanBelow && downMatch) {
            stack.push(cx, y + 1);
            spanBelow = true;
          } else if (spanBelow && !downMatch) {
            spanBelow = false;
          }
        }
      }
    }

    this.drawCtx.putImageData(imgData, 0, 0);
    this.renderFrame();
  }

  resolveImageSource(nameOrSlot) {
    if (typeof nameOrSlot === 'number') {
      return this.imageSlots.get(Math.trunc(nameOrSlot)) || null;
    }
    const key = String(nameOrSlot).trim();
    if (this.customAssets.has(key)) {
      return this.customAssets.get(key);
    }
    const presetKey = PRESET_ALIAS[key] || PRESET_ALIAS[key.toLowerCase()];
    if (presetKey && this.presetCache.has(presetKey)) {
      return this.presetCache.get(presetKey);
    }
    return null;
  }

  loadImageSlot(slotId, name) {
    this.markUsed();
    const img = this.resolveImageSource(name);
    if (!img) return false;
    this.imageSlots.set(Math.trunc(slotId), img);
    return true;
  }

  drawImageSlot(slotOrName, x, y, w = null, h = null) {
    this.markUsed();
    const img = this.resolveImageSource(slotOrName);
    if (!img) return false;
    if (img.complete && img.naturalWidth > 0) {
      const dw = w !== null ? w : Math.min(96, img.naturalWidth || 48);
      const dh = h !== null ? h : Math.min(96, img.naturalHeight || 48);
      this.drawCtx.drawImage(img, x, y, dw, dh);
      this.renderFrame();
    }
    return true;
  }

  createSprite(spriteId, slotOrName, w = 48, h = 48) {
    this.markUsed();
    const img = this.resolveImageSource(slotOrName);
    if (!img) return false;
    const id = Math.trunc(spriteId);
    const prev = this.sprites.get(id);
    this.sprites.set(id, {
      img,
      x: prev ? prev.x : 0,
      y: prev ? prev.y : 0,
      w: Math.max(4, w),
      h: Math.max(4, h),
      visible: true,
    });
    this.renderFrame();
    return true;
  }

  moveSprite(spriteId, x, y) {
    this.markUsed();
    const sp = this.sprites.get(Math.trunc(spriteId));
    if (!sp) return false;
    sp.x = x;
    sp.y = y;
    this.renderFrame();
    return true;
  }

  resizeSprite(spriteId, w, h) {
    this.markUsed();
    const sp = this.sprites.get(Math.trunc(spriteId));
    if (!sp) return false;
    sp.w = Math.max(4, w);
    sp.h = Math.max(4, h);
    this.renderFrame();
    return true;
  }

  setSpriteVisible(spriteId, visible = true) {
    this.markUsed();
    const sp = this.sprites.get(Math.trunc(spriteId));
    if (!sp) return false;
    sp.visible = Boolean(visible);
    this.renderFrame();
    return true;
  }

  deleteSprite(spriteId) {
    this.markUsed();
    const deleted = this.sprites.delete(Math.trunc(spriteId));
    this.renderFrame();
    return deleted;
  }

  clearSprites() {
    this.markUsed();
    this.sprites.clear();
    this.renderFrame();
  }

  getSpritePos(spriteId) {
    const sp = this.sprites.get(Math.trunc(spriteId));
    return sp ? { x: sp.x, y: sp.y } : null;
  }

  checkSpriteCollision(idA, idB) {
    const a = this.sprites.get(Math.trunc(idA));
    const b = this.sprites.get(Math.trunc(idB));
    if (!a || !b || !a.visible || !b.visible) return false;
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  renderFrame() {
    if (!this.displayCtx) return;
    const ctx = this.displayCtx;
    ctx.clearRect(0, 0, GFX_WIDTH, GFX_HEIGHT);
    ctx.drawImage(this.drawCanvas, 0, 0);

    // 番号順にスプライトを描画
    const ids = Array.from(this.sprites.keys()).sort((a, b) => a - b);
    for (const id of ids) {
      const sp = this.sprites.get(id);
      if (!sp || !sp.visible || !sp.img) continue;
      if (sp.img.complete && sp.img.naturalWidth > 0) {
        ctx.drawImage(sp.img, sp.x, sp.y, sp.w, sp.h);
      }
    }
  }
}
