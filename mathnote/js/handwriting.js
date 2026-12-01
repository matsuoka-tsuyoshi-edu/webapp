// 外部依存ゼロのブラウザ内手書き文字・数字・横並び数式認識エンジン
// 16x16 空間特徴 + 4方向勾配特徴 + 手書き数字/記号テンプレート + Union-Find数式クラスタリング + 文脈幾何補正

const GRID = 16;
const RENDER_SIZE = 48;

const DIGIT_CHARS = '0123456789'.split('');
const SYMBOL_CHARS = ['+', '-', '×', '÷', '=', '.', '°', '(', ')', '∠', '△', '□', '%', '/'];
const MATH_ONLY_SYMBOLS = new Set(['+', '-', '×', '÷', '=', '.', '°', '(', ')', '%', '/']);
const UPPER_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const LOWER_CHARS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const HIRAGANA_CHARS = (
  'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほ' +
  'まみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ'
).split('');
const KATAKANA_CHARS = (
  'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ' +
  'マミムメモヤユヨラリルレロワヲン'
).split('');
const MATH_KANJI_CHARS = (
  '一二三四五六七八九十百千万億角辺点線面長高底面体積円周正等平行四台ひ形直頂中心半径倍割分秒時間年月日上下左右大小多少同組数式答図'
).split('');

// 手書き特有の書き癖を補う追加ベクターテンプレート (0〜1正規化座標のストローク群)
const HANDWRITTEN_TEMPLATES = [
  { char: '0', strokes: [[[0.5, 0.08], [0.22, 0.25], [0.18, 0.55], [0.3, 0.86], [0.55, 0.92], [0.8, 0.72], [0.82, 0.36], [0.68, 0.12], [0.5, 0.08]]], minS: 1, maxS: 1 },
  { char: '0', strokes: [[[0.52, 0.08], [0.78, 0.28], [0.8, 0.62], [0.62, 0.9], [0.32, 0.86], [0.2, 0.56], [0.28, 0.2], [0.52, 0.08]]], minS: 1, maxS: 1 },
  { char: '1', strokes: [[[0.5, 0.08], [0.5, 0.92]]], minS: 1, maxS: 1 },
  { char: '1', strokes: [[[0.34, 0.22], [0.52, 0.08], [0.52, 0.92]]], minS: 1, maxS: 2 },
  { char: '2', strokes: [[[0.2, 0.28], [0.38, 0.1], [0.7, 0.12], [0.8, 0.34], [0.55, 0.6], [0.18, 0.9], [0.85, 0.9]]], minS: 1, maxS: 1 },
  { char: '2', strokes: [[[0.18, 0.24], [0.46, 0.1], [0.76, 0.24], [0.7, 0.48], [0.2, 0.88], [0.86, 0.88]]], minS: 1, maxS: 1 },
  { char: '3', strokes: [[[0.22, 0.18], [0.55, 0.08], [0.78, 0.24], [0.65, 0.44], [0.38, 0.48], [0.72, 0.56], [0.82, 0.76], [0.58, 0.92], [0.2, 0.82]]], minS: 1, maxS: 1 },
  { char: '3', strokes: [[[0.2, 0.14], [0.8, 0.14], [0.44, 0.46], [0.76, 0.58], [0.76, 0.82], [0.45, 0.92], [0.2, 0.82]]], minS: 1, maxS: 1 },
  { char: '4', strokes: [[[0.62, 0.1], [0.15, 0.65], [0.88, 0.65]], [[0.65, 0.1], [0.65, 0.92]]], minS: 2, maxS: 2 },
  { char: '4', strokes: [[[0.24, 0.12], [0.22, 0.6], [0.86, 0.6]], [[0.68, 0.12], [0.68, 0.92]]], minS: 2, maxS: 2 },
  { char: '4', strokes: [[[0.65, 0.1], [0.16, 0.64], [0.88, 0.64], [0.65, 0.1], [0.65, 0.92]]], minS: 1, maxS: 1 },
  { char: '5', strokes: [[[0.78, 0.1], [0.25, 0.1], [0.22, 0.48], [0.58, 0.46], [0.82, 0.64], [0.68, 0.88], [0.24, 0.88]]], minS: 1, maxS: 1 },
  { char: '5', strokes: [[[0.26, 0.12], [0.22, 0.48], [0.6, 0.46], [0.82, 0.66], [0.64, 0.9], [0.22, 0.86]], [[0.26, 0.12], [0.82, 0.12]]], minS: 2, maxS: 2 },
  { char: '6', strokes: [[[0.68, 0.1], [0.35, 0.25], [0.18, 0.58], [0.24, 0.86], [0.58, 0.92], [0.82, 0.74], [0.72, 0.52], [0.38, 0.5], [0.2, 0.66]]], minS: 1, maxS: 1 },
  { char: '7', strokes: [[[0.18, 0.12], [0.82, 0.12], [0.42, 0.9]]], minS: 1, maxS: 1 },
  { char: '7', strokes: [[[0.18, 0.3], [0.18, 0.12], [0.82, 0.12], [0.45, 0.92]]], minS: 1, maxS: 2 },
  { char: '7', strokes: [[[0.18, 0.14], [0.82, 0.14]], [[0.82, 0.14], [0.42, 0.92]]], minS: 2, maxS: 2 },
  { char: '8', strokes: [[[0.5, 0.48], [0.24, 0.32], [0.28, 0.12], [0.72, 0.12], [0.76, 0.32], [0.5, 0.48], [0.2, 0.68], [0.28, 0.9], [0.72, 0.9], [0.8, 0.68], [0.5, 0.48]]], minS: 1, maxS: 2 },
  { char: '9', strokes: [[[0.78, 0.34], [0.65, 0.1], [0.3, 0.14], [0.2, 0.36], [0.4, 0.52], [0.75, 0.42], [0.78, 0.18], [0.66, 0.9]]], minS: 1, maxS: 2 },
  { char: '9', strokes: [[[0.74, 0.26], [0.56, 0.1], [0.28, 0.16], [0.22, 0.38], [0.44, 0.5], [0.74, 0.32], [0.56, 0.9]]], minS: 1, maxS: 2 },
  { char: '+', strokes: [[[0.5, 0.14], [0.5, 0.86]], [[0.14, 0.5], [0.86, 0.5]]], minS: 2, maxS: 2 },
  { char: '-', strokes: [[[0.12, 0.5], [0.88, 0.5]]], minS: 1, maxS: 1 },
  { char: '×', strokes: [[[0.16, 0.16], [0.84, 0.84]], [[0.84, 0.16], [0.16, 0.84]]], minS: 2, maxS: 2 },
  { char: '=', strokes: [[[0.14, 0.34], [0.86, 0.34]], [[0.14, 0.66], [0.86, 0.66]]], minS: 2, maxS: 2 },
  { char: '÷', strokes: [[[0.14, 0.5], [0.86, 0.5]], [[0.48, 0.2], [0.52, 0.2]], [[0.48, 0.8], [0.52, 0.8]]], minS: 3, maxS: 3 },
  { char: '(', strokes: [[[0.7, 0.08], [0.34, 0.3], [0.26, 0.5], [0.34, 0.7], [0.7, 0.92]]], minS: 1, maxS: 1 },
  { char: ')', strokes: [[[0.3, 0.08], [0.66, 0.3], [0.74, 0.5], [0.66, 0.7], [0.3, 0.92]]], minS: 1, maxS: 1 },
  { char: '%', strokes: [[[0.82, 0.14], [0.18, 0.86]], [[0.24, 0.18], [0.14, 0.28], [0.24, 0.38], [0.34, 0.28], [0.24, 0.18]], [[0.76, 0.62], [0.66, 0.72], [0.76, 0.82], [0.86, 0.72], [0.76, 0.62]]], minS: 3, maxS: 3 },
  { char: '/', strokes: [[[0.82, 0.12], [0.18, 0.88]]], minS: 1, maxS: 1 },
  { char: '∠', strokes: [[[0.84, 0.16], [0.16, 0.84], [0.88, 0.84]]], minS: 1, maxS: 2 },
  { char: '△', strokes: [[[0.5, 0.12], [0.12, 0.86], [0.88, 0.86], [0.5, 0.12]]], minS: 1, maxS: 3 },
  { char: '□', strokes: [[[0.14, 0.14], [0.86, 0.14], [0.86, 0.86], [0.14, 0.86], [0.14, 0.14]]], minS: 1, maxS: 4 }
];

let templateCache = null;

function ensureTemplates() {
  if (templateCache) return templateCache;
  templateCache = [];

  const canvas = document.createElement('canvas');
  canvas.width = RENDER_SIZE;
  canvas.height = RENDER_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const renderCharFeature = (ch, fontSpec, angleDeg = 0) => {
    ctx.clearRect(0, 0, RENDER_SIZE, RENDER_SIZE);
    ctx.save();
    ctx.translate(RENDER_SIZE / 2, RENDER_SIZE / 2);
    if (angleDeg) ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fontSpec;
    ctx.fillText(ch, 0, 1);
    ctx.restore();
    return extractFeaturesFromCanvas(ctx, RENDER_SIZE, RENDER_SIZE);
  };

  const renderStrokesFeature = (strokes) => {
    ctx.clearRect(0, 0, RENDER_SIZE, RENDER_SIZE);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pad = 6;
    const span = RENDER_SIZE - pad * 2;
    for (const s of strokes) {
      if (s.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(pad + s[0][0] * span, pad + s[0][1] * span);
      if (s.length === 1) {
        ctx.lineTo(pad + s[0][0] * span + 0.5, pad + s[0][1] * span + 0.5);
      } else {
        for (let i = 1; i < s.length; i++) {
          ctx.lineTo(pad + s[i][0] * span, pad + s[i][1] * span);
        }
      }
      ctx.stroke();
    }
    return extractFeaturesFromCanvas(ctx, RENDER_SIZE, RENDER_SIZE);
  };

  const addEntry = (ch, category, feat, extra = {}) => {
    if (!feat) return;
    templateCache.push({ char: ch, category, ...feat, ...extra });
  };

  for (const tpl of HANDWRITTEN_TEMPLATES) {
    const feat = renderStrokesFeature(tpl.strokes);
    const cat = DIGIT_CHARS.includes(tpl.char) ? 'digit' : 'symbol';
    addEntry(tpl.char, cat, feat, { minS: tpl.minS, maxS: tpl.maxS });
  }

  const registerGroup = (chars, category) => {
    for (const ch of chars) {
      const f1 = renderCharFeature(ch, '600 34px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif', 0);
      addEntry(ch, category, f1);
      if (category === 'digit' || category === 'upper') {
        const f2 = renderCharFeature(ch, '600 34px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif', -6);
        addEntry(ch, category, f2);
      }
    }
  };

  registerGroup(DIGIT_CHARS, 'digit');
  registerGroup(SYMBOL_CHARS, 'symbol');
  registerGroup(UPPER_CHARS, 'upper');
  registerGroup(LOWER_CHARS, 'lower');
  registerGroup(HIRAGANA_CHARS, 'hiragana');
  registerGroup(KATAKANA_CHARS, 'katakana');
  registerGroup(MATH_KANJI_CHARS, 'kanji');

  return templateCache;
}

function extractFeaturesFromCanvas(ctx, w, h) {
  const imgData = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = imgData[(y * w + x) * 4 + 3];
      if (a > 24) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;

  const bw = Math.max(1, maxX - minX + 1);
  const bh = Math.max(1, maxY - minY + 1);
  const aspect = bw / bh;
  const maxSide = Math.max(bw, bh);

  const grid = new Float32Array(GRID * GRID);
  const ox = (maxSide - bw) / 2;
  const oy = (maxSide - bh) / 2;

  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const sx = Math.floor(minX - ox + ((gx + 0.5) / GRID) * maxSide);
      const sy = Math.floor(minY - oy + ((gy + 0.5) / GRID) * maxSide);
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const px = sx + dx;
          const py = sy + dy;
          if (px >= 0 && px < w && py >= 0 && py < h) {
            const weight = (dx === 0 && dy === 0) ? 2 : 1;
            sum += (imgData[(py * w + px) * 4 + 3] / 255) * weight;
            cnt += weight;
          } else {
            cnt += 1;
          }
        }
      }
      grid[gy * GRID + gx] = sum / Math.max(1, cnt);
    }
  }

  let norm = 0;
  for (let i = 0; i < grid.length; i++) norm += grid[i] * grid[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < grid.length; i++) grid[i] /= norm;

  const dirHist = new Float32Array(4 * 4 * 4);
  for (let gy = 1; gy < GRID - 1; gy++) {
    for (let gx = 1; gx < GRID - 1; gx++) {
      const idx = gy * GRID + gx;
      const dx = grid[idx + 1] - grid[idx - 1];
      const dy = grid[idx + GRID] - grid[idx - GRID];
      const mag = Math.hypot(dx, dy);
      if (mag < 0.01) continue;
      const by = Math.floor(gy / 4);
      const bx = Math.floor(gx / 4);
      const base = (by * 4 + bx) * 4;
      const ang = ((Math.atan2(dy, dx) * 180) / Math.PI + 180) % 180;
      const bin = ang < 22.5 || ang >= 157.5 ? 0 : (ang < 67.5 ? 1 : (ang < 112.5 ? 2 : 3));
      dirHist[base + bin] += mag;
    }
  }
  let dNorm = 0;
  for (let i = 0; i < dirHist.length; i++) dNorm += dirHist[i] * dirHist[i];
  dNorm = Math.sqrt(dNorm) || 1;
  for (let i = 0; i < dirHist.length; i++) dirHist[i] /= dNorm;

  return { grid, dirHist, aspect };
}

function extractFeaturesFromStrokes(strokes) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of strokes) {
    for (const p of s) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  const bw = Math.max(4, maxX - minX);
  const bh = Math.max(4, maxY - minY);
  const maxSide = Math.max(bw, bh);

  const canvas = document.createElement('canvas');
  canvas.width = RENDER_SIZE;
  canvas.height = RENDER_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 4.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const pad = 6;
  const span = RENDER_SIZE - pad * 2;
  const ox = (maxSide - bw) / 2;
  const oy = (maxSide - bh) / 2;

  for (const s of strokes) {
    if (s.length === 0) continue;
    ctx.beginPath();
    const x0 = pad + ((s[0].x - minX + ox) / maxSide) * span;
    const y0 = pad + ((s[0].y - minY + oy) / maxSide) * span;
    ctx.moveTo(x0, y0);
    if (s.length === 1) {
      ctx.lineTo(x0 + 0.5, y0 + 0.5);
    } else {
      for (let i = 1; i < s.length; i++) {
        ctx.lineTo(
          pad + ((s[i].x - minX + ox) / maxSide) * span,
          pad + ((s[i].y - minY + oy) / maxSide) * span
        );
      }
    }
    ctx.stroke();
  }

  return extractFeaturesFromCanvas(ctx, RENDER_SIZE, RENDER_SIZE);
}

function analyzeStroke(s) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let length = 0;
  for (let i = 0; i < s.length; i++) {
    const p = s[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) length += Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const start = s[0];
  const end = s[s.length - 1];
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const chord = Math.hypot(dx, dy);
  const isLinear = chord > 6 && length <= chord * 1.45;
  const isDot = Math.max(w, h) <= 13 && length < 28;
  const isHoriz = isLinear && w >= 10 && Math.abs(dy) <= Math.abs(dx) * 0.42;
  const isVert = isLinear && h >= 12 && Math.abs(dx) <= Math.abs(dy) * 0.45;
  const absSlope = Math.abs(dx) > 1 ? Math.abs(dy / dx) : 99;
  const isSlash = isLinear && !isHoriz && !isVert && (dx * dy < 0) && absSlope >= 0.35 && absSlope <= 2.8;
  const isBackslash = isLinear && !isHoriz && !isVert && (dx * dy > 0) && absSlope >= 0.35 && absSlope <= 2.8;

  // 縦ストロークの中央湾曲度（'(' / ')' / '1' の判定用）
  const midPt = s[Math.floor(s.length / 2)];
  const endAvgX = (start.x + end.x) / 2;
  const bulgeX = h > 8 ? (midPt.x - endAvgX) / h : 0;

  return {
    s, minX, minY, maxX, maxY, w, h, cx, cy, length,
    isDot, isLinear, isHoriz, isVert, isSlash, isBackslash, bulgeX
  };
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/**
 * 1文字分のストローク群を認識して上位候補リストを返す
 * @param {Array<Array<{x:number, y:number}>>} strokes
 * @param {'all' | 'digit'} mode
 * @param {Object|null} ctxInfo
 * @returns {Array<{char: string, score: number}>}
 */
export function recognizeSingleChar(strokes, mode = 'all', ctxInfo = null) {
  if (!strokes || strokes.length === 0) return [];
  const inputFeat = extractFeaturesFromStrokes(strokes);
  if (!inputFeat) return [];

  const analyzed = strokes.map(analyzeStroke);
  let cMinX = Infinity, cMinY = Infinity, cMaxX = -Infinity, cMaxY = -Infinity;
  let totalLen = 0;
  for (const a of analyzed) {
    if (a.minX < cMinX) cMinX = a.minX;
    if (a.minY < cMinY) cMinY = a.minY;
    if (a.maxX > cMaxX) cMaxX = a.maxX;
    if (a.maxY > cMaxY) cMaxY = a.maxY;
    totalLen += a.length;
  }
  const cw = cMaxX - cMinX;
  const ch = cMaxY - cMinY;
  const cy = (cMinY + cMaxY) / 2;

  const lineH = ctxInfo?.lineH || Math.max(36, ch);
  const relY = ctxInfo ? (cy - ctxInfo.lineMinY) / Math.max(12, ctxInfo.lineH) : 0.5;
  const strokeCount = strokes.length;

  // 幾何構造ボーナス判定
  const structBonus = new Map();
  const addBonus = (chKey, val) => {
    structBonus.set(chKey, (structBonus.get(chKey) || 0) + val);
  };

  // 小さい点（小数点 '.' vs 角度 '°'）
  const isTinyCluster = strokeCount === 1 && cw <= lineH * 0.28 && ch <= lineH * 0.28 && totalLen <= Math.max(32, lineH * 0.72);
  if (isTinyCluster) {
    if (ctxInfo && relY < 0.42) {
      addBonus('°', 0.55);
      addBonus('.', -0.2);
    } else {
      addBonus('.', 0.65);
      addBonus('°', -0.2);
    }
    addBonus('-', -0.25);
    addBonus('1', -0.35);
    addBonus('0', -0.25);
  }

  // 単一水平線 ('-' / '一')
  if (strokeCount === 1 && analyzed[0].isHoriz && !isTinyCluster) {
    addBonus('-', 0.45);
    addBonus('一', mode === 'all' ? 0.35 : -0.5);
    addBonus('1', -0.4);
  }

  // '='（上下2本の水平線）
  if (strokeCount === 2 && analyzed[0].isHoriz && analyzed[1].isHoriz) {
    const dyCenters = Math.abs(analyzed[0].cy - analyzed[1].cy);
    if (dyCenters >= 4) {
      addBonus('=', 0.6);
      addBonus('2', -0.25);
      addBonus('z', -0.25);
      addBonus('Z', -0.25);
    }
  }

  // '+' vs '×'（2本の直線）
  if (strokeCount === 2) {
    const [a0, a1] = analyzed;
    if ((a0.isHoriz && a1.isVert) || (a1.isHoriz && a0.isVert)) {
      addBonus('+', 0.48);
      addBonus('×', -0.35);
      addBonus('t', -0.15);
    } else if ((a0.isSlash && a1.isBackslash) || (a1.isSlash && a0.isBackslash)) {
      addBonus('×', 0.48);
      addBonus('+', -0.35);
    }
  }

  // '÷'（水平バー1本 + 上下ドット2つ）
  if (strokeCount === 3) {
    const bar = analyzed.find((a) => a.isHoriz);
    const dots = analyzed.filter((a) => a !== bar && a.isDot);
    if (bar && dots.length === 2) {
      const above = dots.some((d) => d.cy < bar.cy);
      const below = dots.some((d) => d.cy > bar.cy);
      if (above && below) {
        addBonus('÷', 0.72);
      }
    }
    const slash = analyzed.find((a) => a.isSlash);
    const others = analyzed.filter((a) => a !== slash);
    if (slash && others.length === 2 && Math.max(others[0].w, others[0].h) < lineH * 0.45) {
      addBonus('%', 0.52);
    }
  }

  // '1' vs '(' vs ')' vs '/' の区別
  if (strokeCount === 1 && !isTinyCluster) {
    const a0 = analyzed[0];
    if (a0.isSlash) {
      addBonus('/', 0.35);
    } else {
      addBonus('/', -0.28);
    }
    if (inputFeat.aspect < 0.56 && ch >= lineH * 0.35) {
      if (a0.bulgeX <= -0.11) {
        addBonus('(', 0.44);
        addBonus(')', -0.35);
        addBonus('1', -0.18);
      } else if (a0.bulgeX >= 0.11) {
        addBonus(')', 0.44);
        addBonus('(', -0.35);
        addBonus('1', -0.18);
      } else if (a0.isVert || Math.abs(a0.bulgeX) < 0.09) {
        addBonus('1', 0.32);
        addBonus('(', -0.2);
        addBonus(')', -0.2);
      }
    }
  }

  const templates = ensureTemplates();
  const bestByChar = new Map();

  for (const tpl of templates) {
    if (mode === 'digit') {
      const isMathSym = tpl.category === 'symbol' && MATH_ONLY_SYMBOLS.has(tpl.char);
      if (tpl.category !== 'digit' && !isMathSym) continue;
    }

    const simGrid = dot(inputFeat.grid, tpl.grid);
    const simDir = dot(inputFeat.dirHist, tpl.dirHist);
    let score = simGrid * 0.60 + simDir * 0.40;

    const aspectDiff = Math.abs(Math.log((inputFeat.aspect + 0.15) / (tpl.aspect + 0.15)));
    score -= aspectDiff * 0.18;

    if (tpl.minS && strokeCount < tpl.minS) score -= 0.18;
    if (tpl.maxS && strokeCount > tpl.maxS) score -= 0.18;

    score += (structBonus.get(tpl.char) || 0);

    const prev = bestByChar.get(tpl.char);
    if (prev === undefined || score > prev) {
      bestByChar.set(tpl.char, score);
    }
  }

  const ranked = Array.from(bestByChar.entries())
    .map(([char, score]) => ({ char, score }))
    .sort((a, b) => b.score - a.score);

  return ranked.slice(0, 5);
}

/**
 * 横に続けて書かれた数字・数式・文字列のストロークを Union-Find で正確に1文字クラスタへ分割して認識する
 * @param {Array<Array<{x:number, y:number}>>} strokes
 * @param {'all' | 'digit'} mode
 * @returns {{ text: string, candidatesList: Array<Array<{char:string, score:number}>> }}
 */
export function recognizeHandwriting(strokes, mode = 'all') {
  if (!strokes || strokes.length === 0) return { text: '', candidatesList: [] };

  const items = strokes.map((s, idx) => ({ idx, ...analyzeStroke(s) }));

  // 行の高さ基準を算出（横線や極小ドットに引っ張られすぎない値）
  let globalMinY = Infinity, globalMaxY = -Infinity;
  const tallHeights = [];
  for (const b of items) {
    if (b.minY < globalMinY) globalMinY = b.minY;
    if (b.maxY > globalMaxY) globalMaxY = b.maxY;
    if (!b.isDot && !b.isHoriz && b.h >= 16) tallHeights.push(b.h);
  }
  let refH = globalMaxY - globalMinY;
  if (tallHeights.length > 0) {
    tallHeights.sort((a, b) => a - b);
    const p75 = tallHeights[Math.floor((tallHeights.length - 1) * 0.75)];
    refH = Math.max(refH * 0.75, p75);
  }
  const lineH = Math.max(34, refH);

  // Union-Find で同一文字に属するストローク同士を統合
  const parent = items.map((_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const unite = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i];
      const b = items[j];

      const xOverlap = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const minW = Math.max(8, Math.min(a.w, b.w));
      const gapX = Math.max(a.minX, b.minX) - Math.min(a.maxX, b.maxX);
      const yOverlap = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
      const minH = Math.max(8, Math.min(a.h, b.h));

      // 1. '=' などの上下に重なる2本水平線
      if (a.isHoriz && b.isHoriz) {
        const cxDiff = Math.abs(a.cx - b.cx);
        const cyDiff = Math.abs(a.cy - b.cy);
        if (cxDiff <= Math.max(a.w, b.w) * 0.65 && cyDiff >= 3 && cyDiff <= Math.max(lineH * 0.7, Math.max(a.w, b.w) * 0.95)) {
          unite(i, j);
          continue;
        }
      }

      // 2. '÷' のバーと上下ドット（または縦2点 ':' / '÷'）
      if ((a.isHoriz && b.isDot) || (b.isHoriz && a.isDot)) {
        const bar = a.isHoriz ? a : b;
        const dotItem = a.isDot ? a : b;
        if (
          dotItem.cx >= bar.minX - lineH * 0.14 &&
          dotItem.cx <= bar.maxX + lineH * 0.14 &&
          Math.abs(dotItem.cy - bar.cy) <= Math.max(lineH * 0.68, bar.w * 0.95)
        ) {
          unite(i, j);
          continue;
        }
      }
      if (a.isDot && b.isDot && Math.abs(a.cx - b.cx) <= lineH * 0.18 && Math.abs(a.cy - b.cy) <= lineH * 0.85) {
        unite(i, j);
        continue;
      }

      // 3. '%' の '/' と上下の小円
      if ((a.isSlash && b.h < lineH * 0.5 && b.w < lineH * 0.5) || (b.isSlash && a.h < lineH * 0.5 && a.w < lineH * 0.5)) {
        const sl = a.isSlash ? a : b;
        const sm = a.isSlash ? b : a;
        if (
          sm.cx >= sl.minX - lineH * 0.28 &&
          sm.cx <= sl.maxX + lineH * 0.28 &&
          sm.cy >= sl.minY - lineH * 0.22 &&
          sm.cy <= sl.maxY + lineH * 0.22
        ) {
          unite(i, j);
          continue;
        }
      }

      // 4. 横方向の十分な重なり（4, 5, 7, +, ×, A, H, あ 等）
      if (xOverlap > 0 && xOverlap / minW >= 0.26 && Math.abs(a.cy - b.cy) <= lineH * 0.95) {
        unite(i, j);
        continue;
      }
      if (xOverlap >= 0 && minW <= 12 && Math.abs(a.cx - b.cx) <= 10 && Math.abs(a.cy - b.cy) <= lineH * 0.9) {
        unite(i, j);
        continue;
      }

      // 5. 全文字モードのみ、かな・漢字の左右パーツ向けにごく狭い隙間（0.13*lineH以内）を統合
      if (
        mode === 'all' &&
        !a.isDot && !b.isDot &&
        !(a.isHoriz && b.h > lineH * 0.45) && !(b.isHoriz && a.h > lineH * 0.45) &&
        gapX >= 0 && gapX <= lineH * 0.13 &&
        yOverlap > minH * 0.38
      ) {
        unite(i, j);
      }
    }
  }

  const groupMap = new Map();
  for (let i = 0; i < items.length; i++) {
    const r = find(i);
    if (!groupMap.has(r)) groupMap.set(r, []);
    groupMap.get(r).push(items[i]);
  }

  const groups = Array.from(groupMap.values()).map((members) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const m of members) {
      if (m.minX < minX) minX = m.minX;
      if (m.maxX > maxX) maxX = m.maxX;
      if (m.minY < minY) minY = m.minY;
      if (m.maxY > maxY) maxY = m.maxY;
    }
    return {
      minX, maxX, minY, maxY,
      cx: (minX + maxX) / 2,
      strokes: members.map((m) => m.s)
    };
  });

  // 左から右の自然な読み順で並べる
  groups.sort((a, b) => a.cx - b.cx || a.minX - b.minX);

  const ctxBase = { lineMinY: globalMinY, lineMaxY: globalMaxY, lineH };
  let text = '';
  const candidatesList = [];
  for (const g of groups) {
    const cands = recognizeSingleChar(g.strokes, mode, ctxBase);
    if (cands.length > 0) {
      text += cands[0].char;
      candidatesList.push(cands);
    }
  }

  return { text, candidatesList };
}

/**
 * '12+5=' のような横書き四則計算の式が末尾 '=' で終わっている場合に計算結果文字列を返す（不正・除算0時は null）
 * @param {string} exprText
 * @returns {string|null}
 */
export function evaluateTrailingEquation(exprText) {
  if (!exprText || !exprText.endsWith('=')) return null;
  const raw = exprText.slice(0, -1).trim();
  if (!raw || !/^[0-9+\-×÷().]+$/.test(raw)) return null;
  const normalized = raw.replace(/×/g, '*').replace(/÷/g, '/');

  // トークン化 & 再帰下降パーサ（eval不使用）
  const tokens = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dots = 0;
      while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
        if (normalized[i] === '.') dots++;
        if (dots > 1) return null;
        numStr += normalized[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'num', val });
    } else if ('+-*/()'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i++;
    } else {
      return null;
    }
  }
  if (tokens.length === 0) return null;

  let pos = 0;
  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++] || null;

  function parseExpr() {
    let left = parseTerm();
    if (left === null) return null;
    while (peek() && peek().type === 'op' && (peek().val === '+' || peek().val === '-')) {
      const op = consume().val;
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseFactor();
    if (left === null) return null;
    while (peek() && peek().type === 'op' && (peek().val === '*' || peek().val === '/')) {
      const op = consume().val;
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/') {
        if (Math.abs(right) < 1e-12) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseFactor() {
    const t = peek();
    if (!t) return null;
    if (t.type === 'op' && (t.val === '+' || t.val === '-')) {
      consume();
      const v = parseFactor();
      return v === null ? null : (t.val === '-' ? -v : v);
    }
    if (t.type === 'op' && t.val === '(') {
      consume();
      const v = parseExpr();
      if (v === null || !peek() || peek().val !== ')') return null;
      consume();
      return v;
    }
    if (t.type === 'num') {
      consume();
      return t.val;
    }
    return null;
  }

  const res = parseExpr();
  if (res === null || pos !== tokens.length || !Number.isFinite(res)) return null;
  const rounded = Math.round(res * 1e6) / 1e6;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}
