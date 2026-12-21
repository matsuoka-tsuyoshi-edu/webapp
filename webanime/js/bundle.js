// === js/shapes.js ===
// js/shapes.js - 図形定義とモーフィング補間エンジン（矢印・爆発・バツ印対応）

const SHAPE_TYPES = {
  CIRCLE: 'circle',
  RECT: 'rect',
  TRIANGLE: 'triangle',
  STAR: 'star',
  ARROW: 'arrow',
  BURST: 'burst',
  CROSS: 'cross',
  TEXT: 'text',
  IMAGE: 'image'
};

const SAMPLE_POINTS = 64; // モーフィング用のサンプリング点数

// 円
function generateCirclePoints(count = SAMPLE_POINTS) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    points.push({ x: Math.cos(angle), y: Math.sin(angle) });
  }
  return points;
}

// 四角形
function generateRectPoints(count = SAMPLE_POINTS) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const scale = 1 / Math.max(Math.abs(cos), Math.abs(sin));
    points.push({ x: cos * scale, y: sin * scale });
  }
  return points;
}

// 三角形
function generateTrianglePoints(count = SAMPLE_POINTS) {
  const v = [
    { x: 0, y: -1.15 },
    { x: 1.0, y: 0.65 },
    { x: -1.0, y: 0.65 }
  ];
  const points = [];
  for (let i = 0; i < count; i++) {
    const progress = (i / count) * 3;
    const edge = Math.floor(progress);
    const t = progress - edge;
    const p1 = v[edge % 3];
    const p2 = v[(edge + 1) % 3];
    points.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  return points;
}

// 5芒星
function generateStarPoints(count = SAMPLE_POINTS) {
  const starVertices = [];
  for (let j = 0; j < 10; j++) {
    const a = (j / 10) * Math.PI * 2 - Math.PI / 2;
    const r = j % 2 === 0 ? 1.15 : 0.48;
    starVertices.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }

  const points = [];
  for (let i = 0; i < count; i++) {
    const progress = (i / count) * 10;
    const edge = Math.floor(progress);
    const t = progress - edge;
    const p1 = starVertices[edge % 10];
    const p2 = starVertices[(edge + 1) % 10];
    points.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  return points;
}

// 矢印（右向きのシャープな矢印）
function generateArrowPoints(count = SAMPLE_POINTS) {
  const v = [
    { x: 1.1, y: 0 },       // 先端
    { x: 0.2, y: -0.9 },    // 上の返し
    { x: 0.2, y: -0.35 },   // 上のくびれ
    { x: -1.0, y: -0.35 },  // 左上
    { x: -1.0, y: 0.35 },   // 左下
    { x: 0.2, y: 0.35 },    // 下のくびれ
    { x: 0.2, y: 0.9 }      // 下の返し
  ];
  const numV = v.length;
  const points = [];
  for (let i = 0; i < count; i++) {
    const progress = (i / count) * numV;
    const edge = Math.floor(progress);
    const t = progress - edge;
    const p1 = v[edge % numV];
    const p2 = v[(edge + 1) % numV];
    points.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  return points;
}

// 💥 爆発/バースト（12個のトゲを持つインパクトマーク）
function generateBurstPoints(count = SAMPLE_POINTS) {
  const burstVertices = [];
  const spikes = 12;
  for (let j = 0; j < spikes * 2; j++) {
    const a = (j / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = j % 2 === 0 ? 1.15 : 0.65;
    burstVertices.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }

  const numV = burstVertices.length;
  const points = [];
  for (let i = 0; i < count; i++) {
    const progress = (i / count) * numV;
    const edge = Math.floor(progress);
    const t = progress - edge;
    const p1 = burstVertices[edge % numV];
    const p2 = burstVertices[(edge + 1) % numV];
    points.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  return points;
}

// ❌ バツ印（Cross / X mark）
function generateCrossPoints(count = SAMPLE_POINTS) {
  const w = 0.32;
  const L = 1.0;
  const v = [
    { x: 0, y: -w },
    { x: L - w, y: -L },
    { x: L, y: -L + w },
    { x: w, y: 0 },
    { x: L, y: L - w },
    { x: L - w, y: L },
    { x: 0, y: w },
    { x: -L + w, y: L },
    { x: -L, y: L - w },
    { x: -w, y: 0 },
    { x: -L, y: -L + w },
    { x: -L + w, y: -L }
  ];
  const numV = v.length;
  const points = [];
  for (let i = 0; i < count; i++) {
    const progress = (i / count) * numV;
    const edge = Math.floor(progress);
    const t = progress - edge;
    const p1 = v[edge % numV];
    const p2 = v[(edge + 1) % numV];
    points.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  return points;
}

// 頂点キャッシュ
const SHAPE_POINTS = {
  [SHAPE_TYPES.CIRCLE]: generateCirclePoints(),
  [SHAPE_TYPES.RECT]: generateRectPoints(),
  [SHAPE_TYPES.TRIANGLE]: generateTrianglePoints(),
  [SHAPE_TYPES.STAR]: generateStarPoints(),
  [SHAPE_TYPES.ARROW]: generateArrowPoints(),
  [SHAPE_TYPES.BURST]: generateBurstPoints(),
  [SHAPE_TYPES.CROSS]: generateCrossPoints()
};

// 2つの図形頂点リスト間の線形補間
function interpolateShapePoints(shapeA, shapeB, progress) {
  const pointsA = SHAPE_POINTS[shapeA] || SHAPE_POINTS[SHAPE_TYPES.RECT];
  const pointsB = SHAPE_POINTS[shapeB] || SHAPE_POINTS[SHAPE_TYPES.RECT];
  const result = [];
  for (let i = 0; i < SAMPLE_POINTS; i++) {
    const pA = pointsA[i];
    const pB = pointsB[i];
    result.push({
      x: pA.x + (pB.x - pA.x) * progress,
      y: pA.y + (pB.y - pA.y) * progress
    });
  }
  return result;
}

// 補間済み頂点群からSVGパス文字列を生成
function pointsToSvgPath(points, width, height) {
  const rx = width / 2;
  const ry = height / 2;
  if (!points || points.length === 0) return '';
  let d = `M ${points[0].x * rx} ${points[0].y * ry}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x * rx} ${points[i].y * ry}`;
  }
  d += ' Z';
  return d;
}

// 図形の静的パス文字列を取得
function getShapeSvgPath(shapeType, width, height) {
  const pts = SHAPE_POINTS[shapeType] || SHAPE_POINTS[SHAPE_TYPES.RECT];
  return pointsToSvgPath(pts, width, height);
}

// === テキスト計測 ＆ 複数行自動折り返しユーティリティ ===
let textMeasureCanvas = null;
let textMeasureCtx = null;

function measureTextWidth(text, fontSize = 24, fontFamily = 'sans-serif', fontWeight = 'bold') {
  if (typeof document === 'undefined') {
    let w = 0;
    for (const ch of String(text)) {
      w += ch.charCodeAt(0) > 127 ? fontSize : fontSize * 0.55;
    }
    return w;
  }
  if (!textMeasureCtx) {
    textMeasureCanvas = document.createElement('canvas');
    textMeasureCtx = textMeasureCanvas.getContext('2d');
  }
  textMeasureCtx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  return textMeasureCtx.measureText(String(text)).width;
}

function wrapTextLines(text, fontSize = 24, maxWidth = 180, fontFamily = 'sans-serif', fontWeight = 'bold') {
  if (text === undefined || text === null) return [''];
  const str = String(text);
  const safeMaxWidth = Math.max(20, maxWidth);
  const paragraphs = str.split('\n');
  const resultLines = [];

  paragraphs.forEach(paragraph => {
    if (!paragraph) {
      resultLines.push('');
      return;
    }

    // 段落全体が枠幅に収まる場合はそのまま1行
    if (measureTextWidth(paragraph, fontSize, fontFamily, fontWeight) <= safeMaxWidth) {
      resultLines.push(paragraph);
      return;
    }

    // 収まらない場合はトークン単位（CJK文字または英数単語/空白）で折り返し
    const tokens = paragraph.match(/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\u3000-\u9fff\uac00-\ud7af\uff00-\uffef\s]+|\s+/g) || [paragraph];

    let currentLine = '';
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const testLine = currentLine + token;
      const testWidth = measureTextWidth(testLine, fontSize, fontFamily, fontWeight);

      if (testWidth > safeMaxWidth && currentLine.length > 0) {
        resultLines.push(currentLine.trimEnd());
        currentLine = token.trimStart();
      } else {
        currentLine = testLine;
      }
    }

    if (currentLine.length > 0) {
      resultLines.push(currentLine.trimEnd());
    }
  });

  return resultLines.length > 0 ? resultLines : [''];
}



// === js/animator.js ===
// js/animator.js - アニメーションエンジンと補間ロジック（ベジェ曲線・モーフィング・スタイル補間対応）
// イージング関数
const EASINGS = {
  linear: t => t,
  smooth: t => t * t * (3 - 2 * t),
  easeIn: t => t * t,
  easeOut: t => t * (2 - t),
  easeInOut: t => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  bounceOut: t => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) {
      return n1 * t * t;
    } else if (t < 2 / d1) {
      return n1 * (t -= 1.5 / d1) * t + 0.75;
    } else if (t < 2.5 / d1) {
      return n1 * (t -= 2.25 / d1) * t + 0.9375;
    } else {
      return n1 * (t -= 2.625 / d1) * t + 0.984375;
    }
  }
};

// ユーティリティ: 数値線形補間
function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ユーティリティ: カラー解析
function parseColor(color) {
  if (!color || color === 'transparent' || color === 'none') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  const s = String(color).trim().toLowerCase();
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  if (m) {
    return {
      r: Math.min(255, Math.max(0, parseInt(m[1], 10))),
      g: Math.min(255, Math.max(0, parseInt(m[2], 10))),
      b: Math.min(255, Math.max(0, parseInt(m[3], 10))),
      a: m[4] !== undefined ? Math.min(1, Math.max(0, parseFloat(m[4]))) : 1
    };
  }
  if (s.startsWith('#')) {
    let hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex.split('').map(c => c + c).join('');
    }
    if (hex.length === 6 || hex.length === 8) {
      const num = parseInt(hex.slice(0, 6), 16);
      if (!isNaN(num)) {
        const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        return {
          r: (num >> 16) & 255,
          g: (num >> 8) & 255,
          b: num & 255,
          a: isNaN(a) ? 1 : a
        };
      }
    }
  }
  const namedColors = {
    black: { r: 0, g: 0, b: 0, a: 1 },
    white: { r: 255, g: 255, b: 255, a: 1 },
    red: { r: 239, g: 68, b: 68, a: 1 },
    blue: { r: 37, g: 99, b: 235, a: 1 },
    green: { r: 22, g: 163, b: 74, a: 1 },
    yellow: { r: 234, g: 179, b: 8, a: 1 },
    cyan: { r: 6, g: 182, b: 212, a: 1 },
    purple: { r: 147, g: 51, b: 234, a: 1 }
  };
  if (namedColors[s]) return { ...namedColors[s] };
  return { r: 255, g: 255, b: 255, a: 1 };
}

function colorToHex(color) {
  if (!color || color === 'transparent' || color === 'none') return 'transparent';
  const c = parseColor(color);
  if (c.a === 0) return 'transparent';
  const r = c.r.toString(16).padStart(2, '0');
  const g = c.g.toString(16).padStart(2, '0');
  const b = c.b.toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

// カラー補間（HEXまたはRGB）
function interpolateColor(colorA, colorB, t) {
  try {
    if (!colorA || colorA === 'none' || colorA === 'transparent') return colorB;
    if (!colorB || colorB === 'none' || colorB === 'transparent') return colorA;

    if (colorA === colorB) return colorToHex(colorA);

    const cA = parseColor(colorA);
    const cB = parseColor(colorB);

    if (cA.r === cB.r && cA.g === cB.g && cA.b === cB.b && cA.a === cB.a) {
      return colorToHex(colorA);
    }

    const r = Math.min(255, Math.max(0, Math.round(lerp(cA.r, cB.r, t))));
    const g = Math.min(255, Math.max(0, Math.round(lerp(cA.g, cB.g, t))));
    const b = Math.min(255, Math.max(0, Math.round(lerp(cA.b, cB.b, t))));
    const a = lerp(cA.a, cB.a, t);

    if (a < 1) {
      return `rgba(${r}, ${g}, ${b}, ${parseFloat(a.toFixed(3))})`;
    }
    const hr = r.toString(16).padStart(2, '0');
    const hg = g.toString(16).padStart(2, '0');
    const hb = b.toString(16).padStart(2, '0');
    return `#${hr}${hg}${hb}`;
  } catch (e) {
    return colorB;
  }
}

// Catmull-Rom スプライン補間（滑らかな曲線軌跡）
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

// 任意時刻 currentTime におけるオブジェクトのプロパティを補間計算
function evaluateObjectAtTime(obj, time, pathType = 'bezier') {
  const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
  
  const defaultFill = colorToHex(obj.fillColor || obj.color || '#ef4444');
  const defaultStroke = colorToHex(obj.strokeColor || '#ffffff');
  const defaultStrokeWidth = obj.strokeWidth ?? 2;
  const defaultText = (obj.text !== undefined && obj.text !== null) ? obj.text : 'テキスト';
  const resolveText = (...candidates) => {
    for (const c of candidates) {
      if (c !== undefined && c !== null) return c;
    }
    return 'テキスト';
  };
  const defaultFontSize = obj.fontSize || 24;
  const defaultFontFamily = obj.fontFamily || "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";
  const defaultTextAlign = obj.textAlign || 'center';
  const defaultVerticalAlign = obj.verticalAlign || 'middle';
  const defaultTextBg = colorToHex(obj.textBgColor || 'transparent');
  const defaultTextBorder = colorToHex(obj.textBorderColor || 'transparent');
  const defaultTextBorderWidth = obj.textBorderWidth ?? 0;

  // キーフレームが0個の場合
  if (kfs.length === 0) {
    return {
      x: 400,
      y: 225,
      width: 80,
      height: 80,
      rotation: 0,
      skewX: 0,
      skewY: 0,
      opacity: 1,
      fillColor: defaultFill,
      strokeColor: defaultStroke,
      strokeWidth: defaultStrokeWidth,
      textBgColor: defaultTextBg,
      textBorderColor: defaultTextBorder,
      textBorderWidth: defaultTextBorderWidth,
      shape: obj.type || SHAPE_TYPES.RECT,
      text: defaultText,
      fontSize: defaultFontSize,
      fontFamily: defaultFontFamily,
      textAlign: defaultTextAlign,
      verticalAlign: defaultVerticalAlign,
      points: SHAPE_POINTS[obj.type] || SHAPE_POINTS[SHAPE_TYPES.RECT]
    };
  }

  // 先頭より前（開始キーフレームより前は「登場前」として非表示）
  if (time < kfs[0].time - 0.001) {
    const k = kfs[0];
    return {
      x: k.x,
      y: k.y,
      width: k.width,
      height: k.height,
      rotation: k.rotation || 0,
      skewX: k.skewX || 0,
      skewY: k.skewY || 0,
      opacity: 0,
      visible: false,
      fillColor: colorToHex(k.fillColor || k.color || defaultFill),
      strokeColor: colorToHex(k.strokeColor || defaultStroke),
      strokeWidth: k.strokeWidth ?? defaultStrokeWidth,
      textBgColor: colorToHex(k.textBgColor ?? defaultTextBg),
      textBorderColor: colorToHex(k.textBorderColor ?? defaultTextBorder),
      textBorderWidth: k.textBorderWidth ?? defaultTextBorderWidth,
      shape: k.shape || obj.type,
      text: resolveText(k.text, obj.text, defaultText),
      fontSize: k.fontSize || obj.fontSize || defaultFontSize,
      fontFamily: k.fontFamily || defaultFontFamily,
      textAlign: k.textAlign || defaultTextAlign,
      verticalAlign: k.verticalAlign || defaultVerticalAlign,
      points: SHAPE_POINTS[k.shape || obj.type] || SHAPE_POINTS[SHAPE_TYPES.RECT]
    };
  }

  // 末尾より後（2個以上のキーフレームがある場合、終了キーフレームより後は「消去後」として非表示）
  if (kfs.length >= 2 && time > kfs[kfs.length - 1].time + 0.001) {
    const k = kfs[kfs.length - 1];
    return {
      x: k.x,
      y: k.y,
      width: k.width,
      height: k.height,
      rotation: k.rotation || 0,
      skewX: k.skewX || 0,
      skewY: k.skewY || 0,
      opacity: 0,
      visible: false,
      fillColor: colorToHex(k.fillColor || k.color || defaultFill),
      strokeColor: colorToHex(k.strokeColor || defaultStroke),
      strokeWidth: k.strokeWidth ?? defaultStrokeWidth,
      textBgColor: colorToHex(k.textBgColor ?? defaultTextBg),
      textBorderColor: colorToHex(k.textBorderColor ?? defaultTextBorder),
      textBorderWidth: k.textBorderWidth ?? defaultTextBorderWidth,
      shape: k.shape || obj.type,
      text: resolveText(k.text, obj.text, defaultText),
      fontSize: k.fontSize || obj.fontSize || defaultFontSize,
      fontFamily: k.fontFamily || defaultFontFamily,
      textAlign: k.textAlign || defaultTextAlign,
      verticalAlign: k.verticalAlign || defaultVerticalAlign,
      points: SHAPE_POINTS[k.shape || obj.type] || SHAPE_POINTS[SHAPE_TYPES.RECT]
    };
  }

  // 単一キーフレームでその時刻以降は表示（追加のキーフレームで存在時間を指定する前の状態）
  if (kfs.length === 1) {
    const k = kfs[0];
    return {
      x: k.x,
      y: k.y,
      width: k.width,
      height: k.height,
      rotation: k.rotation || 0,
      skewX: k.skewX || 0,
      skewY: k.skewY || 0,
      opacity: k.opacity ?? 1,
      visible: true,
      fillColor: colorToHex(k.fillColor || k.color || defaultFill),
      strokeColor: colorToHex(k.strokeColor || defaultStroke),
      strokeWidth: k.strokeWidth ?? defaultStrokeWidth,
      textBgColor: colorToHex(k.textBgColor ?? defaultTextBg),
      textBorderColor: colorToHex(k.textBorderColor ?? defaultTextBorder),
      textBorderWidth: k.textBorderWidth ?? defaultTextBorderWidth,
      shape: k.shape || obj.type,
      text: resolveText(k.text, obj.text, defaultText),
      fontSize: k.fontSize || obj.fontSize || defaultFontSize,
      fontFamily: k.fontFamily || defaultFontFamily,
      textAlign: k.textAlign || defaultTextAlign,
      verticalAlign: k.verticalAlign || defaultVerticalAlign,
      points: SHAPE_POINTS[k.shape || obj.type] || SHAPE_POINTS[SHAPE_TYPES.RECT]
    };
  }

  // キーフレーム時刻ジャスト（0.001秒以内）の一致を判定（先頭・末尾・全中間キーフレーム）
  const exactKf = kfs.find(k => Math.abs(k.time - time) < 0.001);
  if (exactKf) {
    return {
      x: exactKf.x,
      y: exactKf.y,
      width: exactKf.width,
      height: exactKf.height,
      rotation: exactKf.rotation || 0,
      spinEffect: exactKf.spinEffect || obj.spinEffect || 'none',
      skewX: exactKf.skewX || 0,
      skewY: exactKf.skewY || 0,
      opacity: exactKf.opacity ?? 1,
      visible: true,
      fillColor: colorToHex(exactKf.fillColor || exactKf.color || defaultFill),
      strokeColor: colorToHex(exactKf.strokeColor || defaultStroke),
      strokeWidth: exactKf.strokeWidth ?? defaultStrokeWidth,
      textBgColor: colorToHex(exactKf.textBgColor ?? defaultTextBg),
      textBorderColor: colorToHex(exactKf.textBorderColor ?? defaultTextBorder),
      textBorderWidth: exactKf.textBorderWidth ?? defaultTextBorderWidth,
      shape: exactKf.shape || obj.type,
      text: resolveText(exactKf.text, obj.text, defaultText),
      fontSize: exactKf.fontSize || obj.fontSize || defaultFontSize,
      fontFamily: exactKf.fontFamily || defaultFontFamily,
      textAlign: exactKf.textAlign || defaultTextAlign,
      verticalAlign: exactKf.verticalAlign || defaultVerticalAlign,
      points: SHAPE_POINTS[exactKf.shape || obj.type] || SHAPE_POINTS[SHAPE_TYPES.RECT]
    };
  }

  // 途中の区間インデックスを探す
  let idx = 0;
  for (let i = 0; i < kfs.length - 1; i++) {
    if (time >= kfs[i].time && time <= kfs[i + 1].time) {
      idx = i;
      break;
    }
  }

  const prev = kfs[idx];
  const next = kfs[idx + 1];

  const duration = next.time - prev.time;
  const rawRatio = duration === 0 ? 0 : (time - prev.time) / duration;

  // 連続キーフレームで中間キーフレームでの不自然な一時停止を防ぐスムーズ補間
  // キーフレームが3個以上ある場合の中間区間は止まらずスムーズに通過
  const isIntermediate = (kfs.length >= 3) && (idx > 0 || idx + 1 < kfs.length - 1);
  let easingMode = next.easing || 'linear';
  if (isIntermediate && (easingMode === 'easeInOut' || !next.easing)) {
    // 中間ポイントでは速度ゼロに減速せず等速・滑らかに通過
    easingMode = 'linear';
  }
  const easingFn = EASINGS[easingMode] || EASINGS.linear;
  const t = easingFn(rawRatio);

  // 座標補間（ベジェ/スプライン曲線または直線）
  // 静止区間や登場/退場エフェクトの直前直後はスプラインによる余計な膨らみを防ぐ
  let posX, posY;
  const isStationarySegment = Math.abs(prev.x - next.x) < 0.5 && Math.abs(prev.y - next.y) < 0.5;
  if (pathType === 'bezier' && kfs.length >= 3 && !isStationarySegment && !prev._linearOut && !next._linearIn) {
    // Catmull-Rom スプライン制御点
    const p0 = idx > 0 ? kfs[idx - 1] : { x: 2 * prev.x - next.x, y: 2 * prev.y - next.y };
    const p1 = prev;
    const p2 = next;
    const p3 = idx + 2 < kfs.length ? kfs[idx + 2] : { x: 2 * next.x - prev.x, y: 2 * next.y - prev.y };

    posX = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
    posY = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
  } else {
    // 直線補間
    posX = lerp(prev.x, next.x, t);
    posY = lerp(prev.y, next.y, t);
  }

  // 移動効果（クルクル回転しながら進む: 右回り / 左回り・1回転/2回転対応）
  const spin = next.spinEffect || prev.spinEffect || obj.spinEffect || 'none';
  let spinAngle = 0;
  if (spin === 'cw2') {
    spinAngle = 720 * rawRatio;
  } else if (spin === 'ccw2') {
    spinAngle = -720 * rawRatio;
  } else if (spin === 'cw' || spin === 'cw1' || spin === 'right') {
    spinAngle = 360 * rawRatio;
  } else if (spin === 'ccw' || spin === 'ccw1' || spin === 'left') {
    spinAngle = -360 * rawRatio;
  }
  const baseRotation = lerp(prev.rotation || 0, next.rotation || 0, t);
  const calculatedRotation = baseRotation + spinAngle;

  const shapeA = prev.shape || obj.type;
  const shapeB = next.shape || obj.type;

  let points = null;
  if (obj.type !== SHAPE_TYPES.IMAGE && obj.type !== SHAPE_TYPES.TEXT) {
    if (shapeA === shapeB) {
      points = SHAPE_POINTS[shapeA] || SHAPE_POINTS[SHAPE_TYPES.RECT];
    } else {
      points = interpolateShapePoints(shapeA, shapeB, t);
    }
  }

  const textA = resolveText(prev.text, obj.text, defaultText);
  const textB = resolveText(next.text, obj.text, defaultText);
  const textTransition = obj.textTransition || next.textTransition || prev.textTransition || 'fade';
  let currentText;
  let textCrossfade = null;

  if (textA === textB) {
    currentText = textA;
    textCrossfade = null;
  } else if (textTransition === 'step' || textTransition === 'cut') {
    // パッと変わる（中間地点 t < 0.5 までは前のキーフレームの文字、t >= 0.5 からは次のキーフレームの文字に切り替え）
    currentText = t < 0.5 ? textA : textB;
    textCrossfade = null;
  } else {
    // フェードで変わる（ディゾルブ: 前の文字がフェードアウト、次の文字がフェードイン）
    currentText = t < 0.5 ? textA : textB;
    textCrossfade = {
      textA: textA,
      textB: textB,
      opacityA: Math.max(0, Math.min(1, 1 - t)),
      opacityB: Math.max(0, Math.min(1, t))
    };
  }

  return {
    x: posX,
    y: posY,
    width: lerp(prev.width, next.width, t),
    height: lerp(prev.height, next.height, t),
    rotation: calculatedRotation,
    spinEffect: spin,
    skewX: lerp(prev.skewX || 0, next.skewX || 0, t),
    skewY: lerp(prev.skewY || 0, next.skewY || 0, t),
    opacity: lerp(prev.opacity ?? 1, next.opacity ?? 1, t),
    visible: true,
    fillColor: interpolateColor(prev.fillColor || prev.color || defaultFill, next.fillColor || next.color || defaultFill, t),
    strokeColor: interpolateColor(prev.strokeColor || defaultStroke, next.strokeColor || defaultStroke, t),
    strokeWidth: lerp(prev.strokeWidth ?? defaultStrokeWidth, next.strokeWidth ?? defaultStrokeWidth, t),
    textBgColor: interpolateColor(prev.textBgColor ?? defaultTextBg, next.textBgColor ?? defaultTextBg, t),
    textBorderColor: interpolateColor(prev.textBorderColor ?? defaultTextBorder, next.textBorderColor ?? defaultTextBorder, t),
    textBorderWidth: lerp(prev.textBorderWidth ?? defaultTextBorderWidth, next.textBorderWidth ?? defaultTextBorderWidth, t),
    shape: t < 0.5 ? shapeA : shapeB,
    text: currentText,
    textCrossfade: textCrossfade,
    textTransition: textTransition,
    fontSize: lerp(prev.fontSize || defaultFontSize, next.fontSize || defaultFontSize, t),
    fontFamily: t < 0.5 ? (prev.fontFamily || defaultFontFamily) : (next.fontFamily || defaultFontFamily),
    textAlign: t < 0.5 ? (prev.textAlign || defaultTextAlign) : (next.textAlign || defaultTextAlign),
    verticalAlign: t < 0.5 ? (prev.verticalAlign || defaultVerticalAlign) : (next.verticalAlign || defaultVerticalAlign),
    points: points,
    prevKeyframe: prev,
    nextKeyframe: next,
    ratio: t
  };
}


// === js/zip.js ===
// js/zip.js - 軽量Pure JavaScript ZIP作成・展開ユーティリティ（外部ライブラリ不要で完全スタンドアロン動作）

// CRC32テーブル生成
const crcTable = (() => {
  let c;
  const table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0 ^ (-1);
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ crcTable[(crc ^ buf[i]) & 0xFF];
  }
  return (crc ^ (-1)) >>> 0;
}

class SimpleZip {
  constructor() {
    this.files = []; // { name: string, data: Uint8Array }
  }

  addText(name, text) {
    const encoder = new TextEncoder();
    this.files.push({ name, data: encoder.encode(text) });
  }

  addBinary(name, uint8Array) {
    this.files.push({ name, data: uint8Array });
  }

  // Base64 DataURL (e.g. data:image/png;base64,...) をバイナリとして追加
  addDataUrl(name, dataUrl) {
    const parts = dataUrl.split(',');
    const bstr = atob(parts[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    this.files.push({ name, data: u8arr });
  }

  // ZIPバイナリBlobを生成（STORE非圧縮モード・どの解凍ソフトでも互換性100%）
  generateBlob() {
    const encoder = new TextEncoder();
    let localHeadersSize = 0;
    let cdSize = 0;

    const fileEntries = this.files.map(file => {
      const nameBytes = encoder.encode(file.name);
      const crc = crc32(file.data);
      const size = file.data.length;
      return {
        name: file.name,
        nameBytes,
        data: file.data,
        crc,
        size
      };
    });

    // 各ファイルサイズ計算
    fileEntries.forEach(fe => {
      localHeadersSize += 30 + fe.nameBytes.length + fe.size;
      cdSize += 46 + fe.nameBytes.length;
    });

    const totalSize = localHeadersSize + cdSize + 22;
    const buffer = new Uint8Array(totalSize);
    const view = new DataView(buffer.buffer);

    let offset = 0;
    const localOffsets = [];

    // 1. ローカルファイルヘッダー + データ
    fileEntries.forEach(fe => {
      localOffsets.push(offset);

      // signature 0x04034b50
      view.setUint32(offset, 0x04034b50, true);
      view.setUint16(offset + 4, 20, true); // version needed
      view.setUint16(offset + 6, 0, true);  // flags
      view.setUint16(offset + 8, 0, true);  // compression = 0 (STORE)
      view.setUint16(offset + 10, 0, true); // mod time
      view.setUint16(offset + 12, 0, true); // mod date
      view.setUint32(offset + 14, fe.crc, true);
      view.setUint32(offset + 18, fe.size, true); // compressed size
      view.setUint32(offset + 22, fe.size, true); // uncompressed size
      view.setUint16(offset + 26, fe.nameBytes.length, true);
      view.setUint16(offset + 28, 0, true); // extra length

      offset += 30;
      buffer.set(fe.nameBytes, offset);
      offset += fe.nameBytes.length;
      buffer.set(fe.data, offset);
      offset += fe.size;
    });

    // 2. セントラルディレクトリ
    const cdOffset = offset;
    fileEntries.forEach((fe, idx) => {
      // signature 0x02014b50
      view.setUint32(offset, 0x02014b50, true);
      view.setUint16(offset + 4, 20, true); // version made by
      view.setUint16(offset + 6, 20, true); // version needed
      view.setUint16(offset + 8, 0, true);  // flags
      view.setUint16(offset + 10, 0, true); // compression = 0
      view.setUint16(offset + 12, 0, true); // mod time
      view.setUint16(offset + 14, 0, true); // mod date
      view.setUint32(offset + 16, fe.crc, true);
      view.setUint32(offset + 20, fe.size, true);
      view.setUint32(offset + 24, fe.size, true);
      view.setUint16(offset + 28, fe.nameBytes.length, true);
      view.setUint16(offset + 30, 0, true); // extra field
      view.setUint16(offset + 32, 0, true); // comment
      view.setUint16(offset + 34, 0, true); // disk start
      view.setUint16(offset + 36, 0, true); // internal attrs
      view.setUint32(offset + 38, 0, true); // external attrs
      view.setUint32(offset + 42, localOffsets[idx], true); // local header offset

      offset += 46;
      buffer.set(fe.nameBytes, offset);
      offset += fe.nameBytes.length;
    });

    // 3. エンドオブセントラルディレクトリ (EOCD)
    view.setUint32(offset, 0x06054b50, true);
    view.setUint16(offset + 4, 0, true); // disk num
    view.setUint16(offset + 6, 0, true); // cd disk num
    view.setUint16(offset + 8, fileEntries.length, true);  // disk entries
    view.setUint16(offset + 10, fileEntries.length, true); // total entries
    view.setUint32(offset + 12, cdSize, true); // cd size
    view.setUint32(offset + 16, cdOffset, true); // cd start offset
    view.setUint16(offset + 20, 0, true); // comment len

    return new Blob([buffer], { type: 'application/zip' });
  }

  // ZIPファイルの解凍・展開（ArrayBufferを受け取って各ファイルを抽出）
  static parseZip(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const decoder = new TextDecoder();
    const result = {};

    let pos = 0;
    while (pos < arrayBuffer.byteLength - 4) {
      const sig = view.getUint32(pos, true);
      if (sig === 0x04034b50) {
        // ローカルヘッダー
        const nameLen = view.getUint16(pos + 26, true);
        const extraLen = view.getUint16(pos + 28, true);
        const compSize = view.getUint32(pos + 18, true);

        const nameStart = pos + 30;
        const nameBytes = new Uint8Array(arrayBuffer, nameStart, nameLen);
        const name = decoder.decode(nameBytes);

        const dataStart = nameStart + nameLen + extraLen;
        const dataBytes = new Uint8Array(arrayBuffer, dataStart, compSize);

        result[name] = dataBytes;
        pos = dataStart + compSize;
      } else {
        pos++;
      }
    }
    return result;
  }
}


// === js/audio-engine.js ===
// js/audio-engine.js - ステージ横断オーディオ再生・録音・内蔵効果音エンジン（iPad Safari / Chrome 対応）

class AudioEngine {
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


// === js/video-exporter.js ===
// js/video-exporter.js - ブラウザ完結型 MP4 / WebM 動画書き出しエンジン（iPad Safari / Chrome 対応）
class VideoExporter {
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


// === js/stage-manager.js ===
// js/stage-manager.js - PowerPoint風シーン一覧管理コンポーネント（ミニプレビュー＆タッチ長押し対応）
class StageManager {
  constructor(containerEl, state, callbacks) {
    this.container = containerEl;
    this.state = state;
    this.callbacks = callbacks;

    this.contextMenuTargetId = null;
    this.longPressTimer = null;

    this.initDOM();
    this.setupEventListeners();
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="stage-strip-root vertical">
        <div class="stage-strip-header">
          <div class="stage-strip-title">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
              <line x1="8" y1="21" x2="16" y2="21"/>
              <line x1="12" y1="17" x2="12" y2="21"/>
            </svg>
            <span>シーン一覧</span>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" id="btn-add-stage-top" title="新しいシーンを追加する">
            + 追加
          </button>
        </div>

        <div class="stage-strip-scroll vertical allow-scroll-y" id="stage-cards-container">
          <!-- cards -->
        </div>

        <!-- コンテキストメニュー（右クリック・長押し・⋮ボタン） -->
        <div class="context-menu" id="stage-context-menu" style="display: none;">
          <div class="context-menu-item" data-action="continue">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
            <span>➡️ つづきから次を作る</span>
          </div>
          <div class="context-menu-item" data-action="duplicate">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg>
            <span>このシーンをふやす (コピー)</span>
          </div>
          <div class="context-menu-item" data-action="rename">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            <span>名前をかえる</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item" data-action="add-new">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            <span>新しいシーンを追加</span>
          </div>
          <div class="context-menu-divider"></div>
          <div class="context-menu-item danger" data-action="delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
            <span>このシーンをけす</span>
          </div>
        </div>
      </div>
    `;

    this.cardsContainer = this.container.querySelector('#stage-cards-container');
    this.contextMenu = this.container.querySelector('#stage-context-menu');
    this.btnAddTop = this.container.querySelector('#btn-add-stage-top');
  }

  setupEventListeners() {
    this.btnAddTop.addEventListener('click', () => {
      if (this.callbacks.onAddStage) this.callbacks.onAddStage();
    });

    window.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('#stage-context-menu') && !e.target.closest('.stage-more-btn')) {
        this.hideContextMenu();
      }
    });

    this.contextMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item || !this.contextMenuTargetId) return;

      const action = item.getAttribute('data-action');
      const stageId = this.contextMenuTargetId;
      this.hideContextMenu();

      if (action === 'continue' && this.callbacks.onContinueStage) {
        this.callbacks.onContinueStage(stageId);
      } else if (action === 'duplicate' && this.callbacks.onDuplicateStage) {
        this.callbacks.onDuplicateStage(stageId);
      } else if (action === 'rename' && this.callbacks.onRenameStage) {
        this.callbacks.onRenameStage(stageId);
      } else if (action === 'add-new' && this.callbacks.onAddStage) {
        this.callbacks.onAddStage();
      } else if (action === 'delete' && this.callbacks.onDeleteStage) {
        this.callbacks.onDeleteStage(stageId);
      }
    });
  }

  showContextMenu(x, y, stageId) {
    this.contextMenuTargetId = stageId;
    this.contextMenu.style.display = 'block';
    const menuW = this.contextMenu.offsetWidth || 200;
    const menuH = this.contextMenu.offsetHeight || 160;
    const posX = Math.max(8, Math.min(window.innerWidth - menuW - 8, x));
    const posY = Math.max(8, Math.min(window.innerHeight - menuH - 8, y));
    this.contextMenu.style.left = `${posX}px`;
    this.contextMenu.style.top = `${posY}px`;
  }

  hideContextMenu() {
    this.contextMenu.style.display = 'none';
    this.contextMenuTargetId = null;
  }

  buildMiniPreviewSvg(stage) {
    const sw = stage.width || 800;
    const sh = stage.height || 450;
    const objs = [...(stage.objects || [])].reverse();
    let inner = '';

    objs.forEach(obj => {
      if (!obj.visible) return;
      const previewTime = (obj.keyframes && obj.keyframes.length > 0) ? obj.keyframes[0].time : 0;
      const st = evaluateObjectAtTime(obj, previewTime, this.state.pathType);
      const transform = `translate(${st.x}, ${st.y}) rotate(${st.rotation || 0})`;
      if (obj.type === SHAPE_TYPES.TEXT) {
        const fs = Math.max(18, st.fontSize || 24);
        const bw = Math.max(st.width || 160, 40);
        const bh = Math.max(st.height || 48, 30);
        const bg = (st.textBgColor && st.textBgColor !== 'transparent' && st.textBgColor !== 'none') ? st.textBgColor : 'none';
        const bd = ((st.textBorderWidth || 0) > 0 && st.textBorderColor && st.textBorderColor !== 'transparent' && st.textBorderColor !== 'none') ? st.textBorderColor : 'none';
        const boxSvg = (bg !== 'none' || bd !== 'none')
          ? `<rect x="${-bw / 2}" y="${-bh / 2}" width="${bw}" height="${bh}" rx="8" fill="${bg}" stroke="${bd}" stroke-width="${st.textBorderWidth || 0}"/>`
          : '';
        inner += `<g transform="${transform}">${boxSvg}<text x="0" y="0" fill="${st.fillColor || '#000000'}" font-size="${fs}" font-family="${(st.fontFamily || 'sans-serif').replace(/"/g, '&quot;')}" font-weight="bold" text-anchor="middle" dominant-baseline="central">${String(st.text || 'T').slice(0, 10).replace(/[<>&]/g, '')}</text></g>`;
      } else if (obj.type === SHAPE_TYPES.IMAGE && obj.imageUrl) {
        inner += `<g transform="${transform}"><rect x="${-st.width / 2}" y="${-st.height / 2}" width="${st.width}" height="${st.height}" rx="6" fill="rgba(167,139,250,0.35)" stroke="#a78bfa" stroke-width="3"/></g>`;
      } else {
        const d = st.points ? pointsToSvgPath(st.points, st.width, st.height) : getShapeSvgPath(st.shape || obj.type, st.width, st.height);
        inner += `<g transform="${transform}"><path d="${d}" fill="${st.fillColor || '#2563eb'}" stroke="${st.strokeColor || '#ffffff'}" stroke-width="${Math.max(1, st.strokeWidth || 2)}"/></g>`;
      }
    });

    return `<svg class="stage-card-mini-svg" viewBox="0 0 ${sw} ${sh}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;
  }

  render() {
    const { stages, currentStageId, isPlayingAllStages } = this.state;
    this.cardsContainer.innerHTML = '';

    stages.forEach((stage, index) => {
      const isSelected = stage.id === currentStageId;
      const card = document.createElement('div');
      card.className = `stage-card vertical ${isSelected ? 'selected' : ''} ${isSelected && isPlayingAllStages ? 'playing' : ''}`;
      card.setAttribute('data-stage-id', stage.id);

      const bgStyle = stage.backgroundImage
        ? `background-color: ${stage.backgroundColor || '#ffffff'}; background-image: url(${stage.backgroundImage}); background-size: cover; background-position: center;`
        : `background-color: ${stage.backgroundColor || '#ffffff'};`;

      const miniSvg = this.buildMiniPreviewSvg(stage);

      card.innerHTML = `
        <div class="stage-card-thumb" style="${bgStyle}">
          ${miniSvg}
          <div class="stage-card-badge">${index + 1}</div>
          <div class="stage-card-preview-mini">
            <span class="preview-obj-count">${stage.objects.length} 個</span>
          </div>
          <div class="stage-duration-tag">${stage.duration.toFixed(1)}秒</div>
        </div>
        <div class="stage-card-footer">
          <span class="stage-card-name" title="${stage.name}">${stage.name}</span>
          <button type="button" class="stage-more-btn" title="メニューを開く">⋮</button>
        </div>
      `;

      let didLongPress = false;
      card.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.stage-more-btn')) return;
        didLongPress = false;
        clearTimeout(this.longPressTimer);
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
          this.longPressTimer = setTimeout(() => {
            didLongPress = true;
            this.showContextMenu(e.clientX, e.clientY, stage.id);
          }, 520);
        }
      });
      card.addEventListener('pointermove', () => clearTimeout(this.longPressTimer));
      card.addEventListener('pointerup', () => clearTimeout(this.longPressTimer));
      card.addEventListener('pointercancel', () => clearTimeout(this.longPressTimer));

      card.addEventListener('click', (e) => {
        if (didLongPress) {
          didLongPress = false;
          return;
        }
        if (e.target.closest('.stage-more-btn')) {
          e.stopPropagation();
          const rect = card.getBoundingClientRect();
          this.showContextMenu(rect.right - 10, rect.top, stage.id);
          return;
        }
        if (this.callbacks.onSelectStage) {
          this.callbacks.onSelectStage(stage.id);
        }
      });

      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.showContextMenu(e.clientX, e.clientY, stage.id);
      });

      this.cardsContainer.appendChild(card);
    });

    const addCard = document.createElement('div');
    addCard.className = 'stage-card add-card vertical';
    addCard.title = '新しいシーンを追加';
    addCard.innerHTML = `
      <div class="add-card-inner">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <line x1="12" y1="5" x2="12" y2="19"/>
          <line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        <span>新しいシーンを追加</span>
      </div>
    `;
    addCard.addEventListener('click', () => {
      if (this.callbacks.onAddStage) this.callbacks.onAddStage();
    });
    this.cardsContainer.appendChild(addCard);

    const contCard = document.createElement('div');
    contCard.className = 'stage-card add-card vertical';
    contCard.title = 'いまのシーンの最後の状態を引き継いで次のシーンを作る';
    contCard.innerHTML = `
      <div class="add-card-inner">
        <span style="font-size:15px;">➡️</span>
        <span>つづきから次へ</span>
      </div>
    `;
    contCard.addEventListener('click', () => {
      if (this.callbacks.onContinueStage) this.callbacks.onContinueStage(this.currentStageId);
    });
    this.cardsContainer.appendChild(contCard);
  }
}


// === js/timeline.js ===
// js/timeline.js - 横長高解像度タイムラインUIコンポーネント（タッチ・長押し・モバイル幅対応）
class Timeline {
  constructor(containerEl, state, callbacks) {
    this.container = containerEl;
    this.state = state;
    this.callbacks = callbacks;

    this.isScrubbing = false;
    this.isDraggingKf = false;
    this.draggedKfData = null;
    this.expandedGroups = new Set();
    this.longPressTimer = null;

    this.trackHeight = 34;
    this.headerWidth = this.computeHeaderWidth();

    this.initDOM();
    this.setupEventListeners();
  }

  computeHeaderWidth() {
    if (typeof window !== 'undefined') {
      if (window.innerWidth <= 600) return 132;
      if (window.innerWidth <= 960) return 152;
    }
    return 180;
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="timeline-root horizontal-layout">
        <!-- ルーラー部 -->
        <div class="timeline-header-row">
          <div class="timeline-corner" id="timeline-corner" style="width: ${this.headerWidth}px;">
            <span>パーツと重なり</span>
            <span class="track-count" id="track-count-badge">0</span>
          </div>
          <div class="timeline-ruler-container" id="ruler-container">
            <canvas id="ruler-canvas" height="28"></canvas>
            <div class="playhead-handle" id="playhead-handle">
              <div class="playhead-head"></div>
            </div>
          </div>
        </div>

        <!-- トラック一覧 -->
        <div class="timeline-body" id="timeline-body">
          <div class="timeline-tracks-header" id="tracks-header" style="width: ${this.headerWidth}px;">
            <div class="empty-tracks-msg" id="empty-tracks-msg">
              パーツを置くと、ここに<br>タイムラインが出るよ
            </div>
          </div>

          <div class="timeline-tracks-content allow-scroll-y" id="tracks-content">
            <div class="timeline-grid-bg" id="timeline-grid-bg"></div>
            <div class="tracks-container" id="tracks-container"></div>
            <div class="playhead-line" id="playhead-line"></div>
          </div>
        </div>
      </div>
    `;

    this.timelineCorner = this.container.querySelector('#timeline-corner');
    this.rulerContainer = this.container.querySelector('#ruler-container');
    this.rulerCanvas = this.container.querySelector('#ruler-canvas');
    this.tracksHeader = this.container.querySelector('#tracks-header');
    this.tracksContent = this.container.querySelector('#tracks-content');
    this.tracksContainer = this.container.querySelector('#tracks-container');
    this.playheadHandle = this.container.querySelector('#playhead-handle');
    this.playheadLine = this.container.querySelector('#playhead-line');
    this.emptyMsg = this.container.querySelector('#empty-tracks-msg');
    this.trackCountBadge = this.container.querySelector('#track-count-badge');

    const existingMenu = document.getElementById('timeline-context-menu');
    if (!existingMenu) {
      const menuDiv = document.createElement('div');
      menuDiv.id = 'timeline-context-menu';
      menuDiv.className = 'context-menu';
      menuDiv.style.cssText = 'display:none; position:fixed; z-index:10000;';
      menuDiv.innerHTML = `
        <div class="context-menu-item" data-action="kf-add">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
          </svg>
          <span id="timeline-menu-add-label">ここに動きの目印を追加</span>
        </div>
        <div class="context-menu-item danger" data-action="kf-delete">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
          </svg>
          <span>この目印をけす</span>
        </div>
        <div class="context-menu-divider"></div>
        <div class="context-menu-item" data-action="kf-fade-in">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
          </svg>
          <span>✨ じわっと登場を追加 (0.5秒)</span>
        </div>
        <div class="context-menu-item" data-action="kf-fade-out">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
          </svg>
          <span>💨 じわっと消えるを追加 (0.5秒)</span>
        </div>
      `;
      document.body.appendChild(menuDiv);
    }
  }

  getCurrentStage() {
    return this.state.stages.find(s => s.id === this.state.currentStageId) || this.state.stages[0];
  }

  setupEventListeners() {
    window.addEventListener('resize', () => {
      this.headerWidth = this.computeHeaderWidth();
      if (this.timelineCorner) this.timelineCorner.style.width = `${this.headerWidth}px`;
      if (this.tracksHeader) this.tracksHeader.style.width = `${this.headerWidth}px`;
      this.resizeCanvas();
      this.render();
    });

    this.handleKfMove = (e) => {
      if (this.isDraggingKf) {
        this.updateKeyframeDragFromEvent(e);
      }
    };

    this.handleKfUp = (e) => {
      if (this.isDraggingKf) {
        this.endKeyframeDrag(e);
      }
    };

    const handlePointerMove = (e) => {
      if (this.isScrubbing) {
        this.updateScrubFromEvent(e);
      }
    };

    const handlePointerUp = () => {
      if (this.isScrubbing) {
        this.isScrubbing = false;
      }
      clearTimeout(this.longPressTimer);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };

    const handleRulerPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      this.isScrubbing = true;
      this.updateScrubFromEvent(e);
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    };

    this.rulerContainer.addEventListener('pointerdown', handleRulerPointerDown);

    // ダブルタップ・ダブルクリックによる誤操作・誤ズームを抑止
    this.tracksContent.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    this.tracksContent.addEventListener('pointerup', () => {
      clearTimeout(this.longPressTimer);
    });

    this.tracksContent.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target.closest('.keyframe-marker') || e.target.closest('.btn-track-action') || e.target.closest('.context-menu')) return;

      // タッチ長押しでタイムラインメニュー表示
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        const trackRow = e.target.closest('.track-content-row');
        const objId = trackRow ? trackRow.getAttribute('data-track-obj-id') : this.state.selectedObjectIds[0];
        if (objId) {
          const rect = this.tracksContent.getBoundingClientRect();
          const relativeX = e.clientX - rect.left + this.tracksContent.scrollLeft;
          const time = Math.round(this.pixelsToTime(relativeX) * 20) / 20;
          clearTimeout(this.longPressTimer);
          this.longPressTimer = setTimeout(() => {
            this.isScrubbing = false;
            this.showTimelineContextMenu(e, objId, null, time);
          }, 550);
        }
      }

      this.isScrubbing = true;
      this.updateScrubFromEvent(e);
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    });

    this.tracksContent.addEventListener('pointermove', () => {
      clearTimeout(this.longPressTimer);
    });

    this.tracksContent.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const marker = e.target.closest('.keyframe-marker');
      if (marker) {
        const objId = marker.getAttribute('data-obj-id');
        const kfId = marker.getAttribute('data-kf-id');
        const stage = this.getCurrentStage();
        const obj = stage ? stage.objects.find(o => o.id === objId) : null;
        const kf = obj ? obj.keyframes.find(k => k.id === kfId) : null;
        if (obj && kf) {
          this.showTimelineContextMenu(e, obj.id, kf.id, kf.time);
          return;
        }
      }

      const trackRow = e.target.closest('.track-content-row');
      let objId = trackRow ? trackRow.getAttribute('data-track-obj-id') : null;
      if (!objId && this.state.selectedObjectIds.length > 0) {
        objId = this.state.selectedObjectIds[0];
      }

      if (objId) {
        const rect = this.tracksContent.getBoundingClientRect();
        const relativeX = e.clientX - rect.left + this.tracksContent.scrollLeft;
        const time = Math.round(this.pixelsToTime(relativeX) * 20) / 20;
        this.showTimelineContextMenu(e, objId, null, time);
      }
    });

    this.tracksContent.addEventListener('scroll', () => {
      this.rulerContainer.scrollLeft = this.tracksContent.scrollLeft;
      this.tracksHeader.scrollTop = this.tracksContent.scrollTop;
    });
    this.tracksHeader.addEventListener('scroll', () => {
      this.tracksContent.scrollTop = this.tracksHeader.scrollTop;
    });

    this.setupContextMenu();
  }

  resizeCanvas() {
    const rect = this.rulerContainer.getBoundingClientRect();
    const width = Math.max(rect.width, 100);
    const dpr = window.devicePixelRatio || 1;
    this.rulerCanvas.width = width * dpr;
    this.rulerCanvas.height = 28 * dpr;
    this.rulerCanvas.style.width = `${width}px`;
    this.rulerCanvas.style.height = `28px`;

    const ctx = this.rulerCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  timeToPixels(time) {
    const stage = this.getCurrentStage();
    const duration = stage ? stage.duration : 5;
    const contentWidth = this.tracksContent.clientWidth || 600;
    return (time / duration) * (contentWidth - 28) + 14;
  }

  pixelsToTime(px) {
    const stage = this.getCurrentStage();
    const duration = stage ? stage.duration : 5;
    const contentWidth = this.tracksContent.clientWidth || 600;
    const clampedPx = Math.max(14, Math.min(contentWidth - 14, px));
    const time = ((clampedPx - 14) / Math.max(1, contentWidth - 28)) * duration;
    return Math.round(time * 20) / 20;
  }

  updateScrubFromEvent(e) {
    const rect = this.tracksContent.getBoundingClientRect();
    const relativeX = e.clientX - rect.left + this.tracksContent.scrollLeft;
    const time = this.pixelsToTime(relativeX);
    if (this.callbacks.onSeek) {
      this.callbacks.onSeek(time);
    }
  }

  drawRuler() {
    const canvas = this.rulerCanvas;
    const ctx = canvas.getContext('2d');
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const stage = this.getCurrentStage();
    const duration = stage ? stage.duration : 5;

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = isLight ? '#eef2f6' : '#151722';
    ctx.fillRect(0, 0, width, height);

    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';

    const step = 0.5;
    const subStep = 0.1;

    for (let t = 0; t <= duration + 0.001; t += subStep) {
      const x = this.timeToPixels(t);
      const isSecond = Math.abs(t % 1.0) < 0.01;
      const isMajor = Math.abs(t % step) < 0.01;

      if (isSecond) {
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.lineTo(x, height - 12);
        ctx.stroke();

        ctx.fillStyle = isLight ? '#0f172a' : '#e2e8f0';
        ctx.textAlign = t < 0.05 ? 'left' : 'center';
        ctx.fillText(`${t.toFixed(0)}秒`, t < 0.05 ? x + 5 : x, height - 14);
        ctx.textAlign = 'center';
      } else if (isMajor) {
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.3)' : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.lineTo(x, height - 8);
        ctx.stroke();
      } else {
        ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.lineTo(x, height - 4);
        ctx.stroke();
      }
    }
  }

  toggleGroup(groupId) {
    if (this.expandedGroups.has(groupId)) {
      this.expandedGroups.delete(groupId);
    } else {
      this.expandedGroups.add(groupId);
    }
    this.render();
  }

  buildTrackList(objects) {
    const tracks = [];
    const processedGroupIds = new Set();

    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      if (obj.groupId) {
        if (!processedGroupIds.has(obj.groupId)) {
          processedGroupIds.add(obj.groupId);
          const members = objects.filter(o => o.groupId === obj.groupId);
          const leaderObj = members.find(m => m.id === m.groupLeaderId) || members[0];
          const isUnifiedGroup = members.some(m => !!m.groupLeaderId);
          tracks.push({
            type: 'group',
            groupId: obj.groupId,
            groupName: obj.groupName || 'グループ',
            members: members,
            leaderObj: leaderObj,
            isUnifiedGroup: isUnifiedGroup
          });
        }
      } else {
        tracks.push({
          type: 'object',
          object: obj
        });
      }
    }
    return tracks;
  }

  getObjectIconSvg(obj) {
    switch (obj.type) {
      case 'circle':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="${obj.fillColor || '#10b981'}"><circle cx="12" cy="12" r="10"/></svg>`;
      case 'triangle':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="${obj.fillColor || '#f59e0b'}"><polygon points="12,2 22,20 2,20"/></svg>`;
      case 'star':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="${obj.fillColor || '#ec4899'}"><polygon points="12,2 15,9 22,9 17,14 19,21 12,17 5,21 7,14 2,9 9,9"/></svg>`;
      case 'arrow':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${obj.fillColor || '#38bdf8'}" stroke-width="3"><path d="M5 12h14M12 5l7 7-7 7"/></svg>`;
      case 'burst':
        return `<span style="font-size:11px;">💥</span>`;
      case 'cross':
        return `<span style="font-size:11px; font-weight:bold; color:${obj.fillColor || '#ef4444'};">✕</span>`;
      case 'text':
        return `<span style="font-size:11px; font-weight:bold; color:${obj.fillColor || '#fff'};">T</span>`;
      case 'image':
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="${obj.fillColor || '#fff'}" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>`;
      default:
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="${obj.fillColor || '#3b82f6'}"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>`;
    }
  }

  render() {
    this.headerWidth = this.computeHeaderWidth();
    if (this.timelineCorner) this.timelineCorner.style.width = `${this.headerWidth}px`;
    if (this.tracksHeader) this.tracksHeader.style.width = `${this.headerWidth}px`;

    this.resizeCanvas();
    this.drawRuler();

    const stage = this.getCurrentStage();
    const objects = stage ? stage.objects : [];
    const currentTime = this.state.currentTime;

    const playheadPx = this.timeToPixels(currentTime);
    this.playheadHandle.style.transform = `translateX(${playheadPx}px)`;
    this.playheadLine.style.transform = `translateX(${playheadPx}px)`;

    const trackList = this.buildTrackList(objects);
    this.trackCountBadge.textContent = `${objects.length}個`;

    if (objects.length === 0) {
      this.emptyMsg.style.display = 'block';
      this.tracksHeader.innerHTML = '';
      this.tracksHeader.appendChild(this.emptyMsg);
      this.tracksContainer.innerHTML = '';
      return;
    }
    this.emptyMsg.style.display = 'none';

    if (!this.isDraggingKf) {
      this.renderTracksHeader(trackList);
      this.renderTracksContent(trackList);
    }
  }

  renderTracksHeader(trackList) {
    const { selectedObjectIds } = this.state;
    this.tracksHeader.innerHTML = '';

    trackList.forEach(track => {
      if (track.type === 'object') {
        const obj = track.object;
        const isSelected = selectedObjectIds.includes(obj.id);
        const row = document.createElement('div');
        row.className = `track-header-row ${isSelected ? 'selected' : ''}`;
        row.style.height = `${this.trackHeight}px`;

        const iconSvg = this.getObjectIconSvg(obj);

        row.innerHTML = `
          <div class="track-header-info">
            <span class="track-type-icon">${iconSvg}</span>
            <span class="track-name" title="${obj.name}">${obj.name}</span>
          </div>
          <div class="track-actions">
            <button type="button" class="btn-track-action order-btn" data-action="layer-up" title="前へ (上へ)">▲</button>
            <button type="button" class="btn-track-action order-btn" data-action="layer-down" title="後ろへ (下へ)">▼</button>
            <button type="button" class="btn-track-action add-kf-btn" data-action="add-kf" title="いまの時間に目印を追加">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="12 2 22 12 12 22 2 12"/>
              </svg>
            </button>
            <button type="button" class="btn-track-action ${obj.visible ? 'active' : ''}" data-action="toggle-visible" title="${obj.visible ? 'かくす' : '表示する'}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                ${obj.visible ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'}
              </svg>
            </button>
            <button type="button" class="btn-track-action danger" data-action="delete" title="このパーツをけす">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        `;

        row.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-action]');
          if (btn) {
            const action = btn.getAttribute('data-action');
            if (action === 'layer-up' && this.callbacks.onMoveLayerUp) {
              this.callbacks.onMoveLayerUp(obj.id);
            } else if (action === 'layer-down' && this.callbacks.onMoveLayerDown) {
              this.callbacks.onMoveLayerDown(obj.id);
            } else if (action === 'toggle-visible' && this.callbacks.onToggleVisible) {
              this.callbacks.onToggleVisible(obj.id);
            } else if (action === 'add-kf' && this.callbacks.onAddKeyframe) {
              this.callbacks.onAddKeyframe(obj.id);
            } else if (action === 'delete' && this.callbacks.onDeleteObject) {
              this.callbacks.onDeleteObject(obj.id);
            }
            return;
          }

          if (this.callbacks.onSelectionChanged) {
            if (e.shiftKey || this.state.touchMultiSelect) {
              const cur = this.state.selectedObjectIds;
              const next = cur.includes(obj.id) ? cur.filter(id => id !== obj.id) : [...cur, obj.id];
              this.callbacks.onSelectionChanged(next);
            } else {
              this.callbacks.onSelectionChanged([obj.id]);
            }
          }
        });

        this.tracksHeader.appendChild(row);

      } else if (track.type === 'group') {
        const isUnified = !!track.isUnifiedGroup;
        const isExpanded = !isUnified && this.expandedGroups.has(track.groupId);
        const memberIds = track.members.map(m => m.id);
        const orderedIds = track.leaderObj
          ? [track.leaderObj.id, ...memberIds.filter(id => id !== track.leaderObj.id)]
          : memberIds;
        const selectedCount = memberIds.filter(id => selectedObjectIds.includes(id)).length;
        const isAllSelected = selectedCount === memberIds.length && memberIds.length > 0;
        const isPartiallySelected = selectedCount > 0 && !isAllSelected;
        const allVisible = track.members.every(m => m.visible);

        const groupRow = document.createElement('div');
        groupRow.className = `track-header-row group-header ${isAllSelected ? 'selected' : (isPartiallySelected ? 'partially-selected' : '')}`;
        groupRow.style.height = `${this.trackHeight}px`;

        const collapseBtnHtml = isUnified
          ? `<span class="track-group-icon" title="グループ（1つのパーツとして動作）">🔗</span>`
          : `<button type="button" class="btn-group-toggle" data-action="toggle-collapse" title="${isExpanded ? 'グループを閉じる' : 'グループを開く'}"><span class="toggle-arrow">${isExpanded ? '▼' : '▶'}</span></button><span class="track-group-icon">📁</span>`;

        const addKfHtml = isUnified && track.leaderObj
          ? `<button type="button" class="btn-track-action add-kf-btn" data-action="group-add-kf" title="目印を追加"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 22 12 12 22 2 12"/></svg></button>`
          : '';

        groupRow.innerHTML = `
          <div class="track-header-info group-info">
            ${collapseBtnHtml}
            <span class="track-name group-name" title="${track.groupName}">${track.groupName}</span>
            <span class="group-count">(${track.members.length})</span>
          </div>
          <div class="track-actions group-actions">
            <button type="button" class="btn-track-action order-btn" data-action="group-layer-up" title="グループを前へ">▲</button>
            <button type="button" class="btn-track-action order-btn" data-action="group-layer-down" title="グループを後ろへ">▼</button>
            ${addKfHtml}
            <button type="button" class="btn-track-action ${allVisible ? 'active' : ''}" data-action="toggle-group-visible" title="${allVisible ? 'グループをかくす' : 'グループを表示'}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                ${allVisible ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'}
              </svg>
            </button>
            <button type="button" class="btn-track-action" data-action="ungroup" title="グループを解除">
              <span style="font-size:11px;">⧈</span>
            </button>
            <button type="button" class="btn-track-action danger" data-action="delete-group" title="グループをけす">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        `;

        groupRow.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-action]');
          if (btn) {
            const action = btn.getAttribute('data-action');
            if (action === 'toggle-collapse') {
              this.toggleGroup(track.groupId);
            } else if (action === 'group-add-kf' && track.leaderObj && this.callbacks.onAddKeyframe) {
              this.callbacks.onAddKeyframe(track.leaderObj.id);
            } else if (action === 'group-layer-up' && this.callbacks.onMoveGroupLayerUp) {
              this.callbacks.onMoveGroupLayerUp(track.groupId);
            } else if (action === 'group-layer-down' && this.callbacks.onMoveGroupLayerDown) {
              this.callbacks.onMoveGroupLayerDown(track.groupId);
            } else if (action === 'toggle-group-visible' && this.callbacks.onToggleGroupVisible) {
              this.callbacks.onToggleGroupVisible(track.groupId);
            } else if (action === 'ungroup' && this.callbacks.onUngroup) {
              this.callbacks.onUngroup(track.groupId);
            } else if (action === 'delete-group' && this.callbacks.onDeleteGroup) {
              this.callbacks.onDeleteGroup(track.groupId);
            }
            return;
          }

          if (this.callbacks.onSelectionChanged) {
            if (e.shiftKey || this.state.touchMultiSelect) {
              if (isAllSelected) {
                const next = selectedObjectIds.filter(id => !memberIds.includes(id));
                this.callbacks.onSelectionChanged(next);
              } else {
                const next = Array.from(new Set([...selectedObjectIds, ...orderedIds]));
                this.callbacks.onSelectionChanged(next);
              }
            } else {
              this.callbacks.onSelectionChanged(orderedIds);
            }
          }
        });

        groupRow.addEventListener('dblclick', (e) => {
          if (!e.target.closest('[data-action]')) {
            this.toggleGroup(track.groupId);
          }
        });

        this.tracksHeader.appendChild(groupRow);

        if (isExpanded) {
          track.members.forEach((childObj) => {
            const isChildSelected = selectedObjectIds.includes(childObj.id);
            const childRow = document.createElement('div');
            childRow.className = `track-header-row group-child ${isChildSelected ? 'selected' : ''}`;
            childRow.style.height = `${this.trackHeight}px`;

            const iconSvg = this.getObjectIconSvg(childObj);

            childRow.innerHTML = `
              <div class="track-header-info group-child-info">
                <span class="group-tree-line">└</span>
                <span class="track-type-icon">${iconSvg}</span>
                <span class="track-name" title="${childObj.name}">${childObj.name}</span>
              </div>
              <div class="track-actions">
                <button type="button" class="btn-track-action order-btn" data-action="layer-up" title="前へ">▲</button>
                <button type="button" class="btn-track-action order-btn" data-action="layer-down" title="後ろへ">▼</button>
                <button type="button" class="btn-track-action add-kf-btn" data-action="add-kf" title="目印を追加">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="12 2 22 12 12 22 2 12"/>
                  </svg>
                </button>
                <button type="button" class="btn-track-action ${childObj.visible ? 'active' : ''}" data-action="toggle-visible" title="${childObj.visible ? 'かくす' : '表示'}">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    ${childObj.visible ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'}
                  </svg>
                </button>
                <button type="button" class="btn-track-action danger" data-action="delete" title="けす">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                  </svg>
                </button>
              </div>
            `;

            childRow.addEventListener('click', (e) => {
              const btn = e.target.closest('[data-action]');
              if (btn) {
                const action = btn.getAttribute('data-action');
                if (action === 'layer-up' && this.callbacks.onMoveLayerUp) {
                  this.callbacks.onMoveLayerUp(childObj.id);
                } else if (action === 'layer-down' && this.callbacks.onMoveLayerDown) {
                  this.callbacks.onMoveLayerDown(childObj.id);
                } else if (action === 'toggle-visible' && this.callbacks.onToggleVisible) {
                  this.callbacks.onToggleVisible(childObj.id);
                } else if (action === 'add-kf' && this.callbacks.onAddKeyframe) {
                  this.callbacks.onAddKeyframe(childObj.id);
                } else if (action === 'delete' && this.callbacks.onDeleteObject) {
                  this.callbacks.onDeleteObject(childObj.id);
                }
                return;
              }

              if (this.callbacks.onSelectionChanged) {
                if (e.shiftKey || this.state.touchMultiSelect) {
                  const cur = this.state.selectedObjectIds;
                  const next = cur.includes(childObj.id) ? cur.filter(id => id !== childObj.id) : [...cur, childObj.id];
                  this.callbacks.onSelectionChanged(next);
                } else {
                  this.callbacks.onSelectionChanged([childObj.id]);
                }
              }
            });

            this.tracksHeader.appendChild(childRow);
          });
        }
      }
    });
  }

  createTrackMarkers(trackRow, obj, selectedKeyframeId) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);

    if (kfs.length > 1) {
      for (let i = 0; i < kfs.length - 1; i++) {
        const startX = this.timeToPixels(kfs[i].time);
        const endX = this.timeToPixels(kfs[i + 1].time);
        const bar = document.createElement('div');
        bar.className = 'tween-bar';
        bar.style.left = `${startX}px`;
        bar.style.width = `${Math.max(0, endX - startX)}px`;
        bar.title = '長押し・右クリック、または「◆ 目印を追加」で動きを追加';
        trackRow.appendChild(bar);
      }
    }

    kfs.forEach(kf => {
      const kfX = this.timeToPixels(kf.time);
      const marker = document.createElement('div');
      const isKfSelected = selectedKeyframeId === kf.id;
      marker.className = `keyframe-marker ${isKfSelected ? 'selected' : ''}`;
      marker.style.left = `${kfX}px`;
      marker.setAttribute('data-obj-id', obj.id);
      marker.setAttribute('data-kf-id', kf.id);
      marker.title = `${kf.time.toFixed(2)}秒 (${Math.round(kf.x)}, ${Math.round(kf.y)})`;
      marker.innerHTML = `<div class="diamond-shape"></div>`;

      marker.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();
        e.preventDefault();
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
          clearTimeout(this.longPressTimer);
          this.longPressTimer = setTimeout(() => {
            if (this.draggedKfData && !this.draggedKfData.hasMoved) {
              this.endKeyframeDrag(e);
              this.showTimelineContextMenu(e, obj.id, kf.id, kf.time);
            }
          }, 550);
        }
        this.startKeyframeDrag(obj.id, kf.id, marker, e);
      });

      marker.addEventListener('contextmenu', (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.showTimelineContextMenu(e, obj.id, kf.id, kf.time);
      });

      trackRow.appendChild(marker);
    });
  }

  renderTracksContent(trackList) {
    const { selectedObjectIds, selectedKeyframeId } = this.state;
    this.tracksContainer.innerHTML = '';

    trackList.forEach(track => {
      if (track.type === 'object') {
        const obj = track.object;
        const isSelected = selectedObjectIds.includes(obj.id);
        const trackRow = document.createElement('div');
        trackRow.className = `track-content-row ${isSelected ? 'selected' : ''}`;
        trackRow.style.height = `${this.trackHeight}px`;
        trackRow.setAttribute('data-track-obj-id', obj.id);

        this.createTrackMarkers(trackRow, obj, selectedKeyframeId);
        this.tracksContainer.appendChild(trackRow);

      } else if (track.type === 'group') {
        const isUnified = !!track.isUnifiedGroup && !!track.leaderObj;
        const isExpanded = !isUnified && this.expandedGroups.has(track.groupId);
        const memberIds = track.members.map(m => m.id);
        const isAllSelected = memberIds.every(id => selectedObjectIds.includes(id)) && memberIds.length > 0;

        const groupRow = document.createElement('div');
        groupRow.className = `track-content-row group-content-row ${isAllSelected ? 'selected' : ''}`;
        groupRow.style.height = `${this.trackHeight}px`;

        if (isUnified) {
          groupRow.setAttribute('data-track-obj-id', track.leaderObj.id);
          this.createTrackMarkers(groupRow, track.leaderObj, selectedKeyframeId);
          this.tracksContainer.appendChild(groupRow);
          return;
        }

        const timesSet = new Set();
        track.members.forEach(m => {
          (m.keyframes || []).forEach(kf => {
            timesSet.add(Math.round(kf.time * 20) / 20);
          });
        });
        const sortedTimes = Array.from(timesSet).sort((a, b) => a - b);

        if (sortedTimes.length > 1) {
          const startX = this.timeToPixels(sortedTimes[0]);
          const endX = this.timeToPixels(sortedTimes[sortedTimes.length - 1]);
          const bar = document.createElement('div');
          bar.className = 'tween-bar group-tween-bar';
          bar.style.left = `${startX}px`;
          bar.style.width = `${Math.max(0, endX - startX)}px`;
          groupRow.appendChild(bar);
        }

        sortedTimes.forEach(time => {
          const kfX = this.timeToPixels(time);
          const marker = document.createElement('div');
          marker.className = 'keyframe-marker group-keyframe-marker';
          marker.style.left = `${kfX}px`;
          marker.title = `${time.toFixed(2)}秒 (グループの目印)`;
          marker.innerHTML = `<div class="diamond-shape group-diamond"></div>`;

          marker.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            if (this.callbacks.onSeek) {
              this.callbacks.onSeek(time);
            }
          });

          groupRow.appendChild(marker);
        });

        this.tracksContainer.appendChild(groupRow);

        if (isExpanded) {
          track.members.forEach(childObj => {
            const isChildSelected = selectedObjectIds.includes(childObj.id);
            const childRow = document.createElement('div');
            childRow.className = `track-content-row group-child-content ${isChildSelected ? 'selected' : ''}`;
            childRow.style.height = `${this.trackHeight}px`;
            childRow.setAttribute('data-track-obj-id', childObj.id);

            this.createTrackMarkers(childRow, childObj, selectedKeyframeId);
            this.tracksContainer.appendChild(childRow);
          });
        }
      }
    });
  }

  startKeyframeDrag(objId, kfId, markerEl, e) {
    this.isDraggingKf = true;

    let minTime = 0;
    const stage = this.getCurrentStage();
    let maxTime = stage ? stage.duration : 5;
    const obj = stage ? stage.objects.find(o => o.id === objId) : null;
    let kfTime = 0;
    if (obj && obj.keyframes && obj.keyframes.length > 1) {
      const sortedKfs = [...obj.keyframes].sort((a, b) => a.time - b.time);
      const curIdx = sortedKfs.findIndex(k => k.id === kfId);
      if (curIdx !== -1) {
        kfTime = sortedKfs[curIdx].time;
        if (curIdx > 0) {
          minTime = Math.round((sortedKfs[curIdx - 1].time + 0.05) * 20) / 20;
        }
        if (curIdx < sortedKfs.length - 1) {
          maxTime = Math.round((sortedKfs[curIdx + 1].time - 0.05) * 20) / 20;
        }
      }
    } else if (obj && obj.keyframes && obj.keyframes.length === 1) {
      kfTime = obj.keyframes[0].time;
    }

    this.draggedKfData = {
      objId,
      kfId,
      markerEl,
      pointerId: e ? e.pointerId : undefined,
      startX: e ? e.clientX : 0,
      origTime: kfTime,
      minTime,
      maxTime,
      hasMoved: false
    };

    this.tracksContainer.querySelectorAll('.keyframe-marker.selected').forEach(m => m.classList.remove('selected'));
    if (markerEl) markerEl.classList.add('selected');
    this.state.selectedKeyframeId = kfId;
    this.state.selectedObjectIds = [objId];

    if (markerEl && markerEl.setPointerCapture && e && e.pointerId !== undefined) {
      try { markerEl.setPointerCapture(e.pointerId); } catch (err) {}
    }

    window.addEventListener('pointermove', this.handleKfMove, { passive: false });
    window.addEventListener('pointerup', this.handleKfUp, { passive: false });
    window.addEventListener('pointercancel', this.handleKfUp, { passive: false });

    if (e && e.preventDefault) e.preventDefault();
  }

  updateKeyframeDragFromEvent(e) {
    if (!this.isDraggingKf || !this.draggedKfData) return;
    if (e && e.preventDefault) e.preventDefault();

    if (Math.abs(e.clientX - this.draggedKfData.startX) > 4) {
      clearTimeout(this.longPressTimer);
    }

    const rect = this.tracksContent.getBoundingClientRect();
    const clientX = e ? e.clientX : 0;
    const relativeX = clientX - rect.left + this.tracksContent.scrollLeft;
    const rawTime = this.pixelsToTime(relativeX);

    const { minTime, maxTime, objId, kfId, markerEl } = this.draggedKfData;
    let clampedTime = rawTime;
    if (minTime <= maxTime) {
      clampedTime = Math.max(minTime, Math.min(maxTime, rawTime));
      clampedTime = Math.round(clampedTime * 20) / 20;
    } else {
      clampedTime = this.draggedKfData.origTime;
    }

    const stage = this.getCurrentStage();
    const obj = stage ? stage.objects.find(o => o.id === objId) : null;
    const kf = obj ? obj.keyframes.find(k => k.id === kfId) : null;
    if (!kf) return;

    if (Math.abs(kf.time - clampedTime) > 0.001) {
      this.draggedKfData.hasMoved = true;
      kf.autoEnd = false;
      kf.time = clampedTime;

      if (markerEl) {
        markerEl.style.left = `${this.timeToPixels(clampedTime)}px`;
        markerEl.title = `${clampedTime.toFixed(2)}秒 (${Math.round(kf.x)}, ${Math.round(kf.y)})`;
      }

      const trackRow = markerEl ? markerEl.closest('.track-content-row') : null;
      if (trackRow) {
        const sortedKfs = [...obj.keyframes].sort((a, b) => a.time - b.time);
        const bars = trackRow.querySelectorAll('.tween-bar');
        if (bars.length === sortedKfs.length - 1) {
          for (let i = 0; i < sortedKfs.length - 1; i++) {
            const startX = this.timeToPixels(sortedKfs[i].time);
            const endX = this.timeToPixels(sortedKfs[i + 1].time);
            bars[i].style.left = `${startX}px`;
            bars[i].style.width = `${Math.max(0, endX - startX)}px`;
          }
        }
      }

      this.state.currentTime = clampedTime;
      const playheadPx = this.timeToPixels(clampedTime);
      this.playheadHandle.style.transform = `translateX(${playheadPx}px)`;
      this.playheadLine.style.transform = `translateX(${playheadPx}px)`;
      this.drawRuler();

      if (this.callbacks.onSeekLive) {
        this.callbacks.onSeekLive(clampedTime);
      }
    }
  }

  endKeyframeDrag() {
    clearTimeout(this.longPressTimer);
    if (!this.isDraggingKf) return;
    window.removeEventListener('pointermove', this.handleKfMove);
    window.removeEventListener('pointerup', this.handleKfUp);
    window.removeEventListener('pointercancel', this.handleKfUp);

    const data = this.draggedKfData;
    if (data && data.markerEl && data.pointerId !== undefined) {
      try { data.markerEl.releasePointerCapture(data.pointerId); } catch (err) {}
    }

    this.isDraggingKf = false;
    this.draggedKfData = null;

    if (data && data.hasMoved) {
      const stage = this.getCurrentStage();
      const obj = stage ? stage.objects.find(o => o.id === data.objId) : null;
      if (obj) obj.keyframes.sort((a, b) => a.time - b.time);

      if (this.callbacks.onKeyframeDragEnd) {
        this.callbacks.onKeyframeDragEnd(data.objId, data.kfId);
      }
    } else if (data) {
      if (this.callbacks.onKeyframeSelected) {
        this.callbacks.onKeyframeSelected(data.objId, data.kfId);
      }
    }
  }

  setupContextMenu() {
    this.contextMenu = document.getElementById('timeline-context-menu');
    if (!this.contextMenu) return;

    this.contextMenuTarget = null;

    window.addEventListener('pointerdown', (e) => {
      if (this.contextMenu && !this.contextMenu.contains(e.target)) {
        this.hideContextMenu();
      }
    });

    this.contextMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item || item.classList.contains('disabled')) return;
      const action = item.getAttribute('data-action');
      const target = this.contextMenuTarget;
      this.hideContextMenu();
      if (!target) return;

      if (action === 'kf-add' && this.callbacks.onKeyframeAddAtTime) {
        this.callbacks.onKeyframeAddAtTime(target.objId, target.time);
      } else if (action === 'kf-delete' && this.callbacks.onKeyframeDelete && target.kfId) {
        this.callbacks.onKeyframeDelete(target.objId, target.kfId);
      } else if (action === 'kf-fade-in' && this.callbacks.onAddFadeIn) {
        this.callbacks.onAddFadeIn(target.objId);
      } else if (action === 'kf-fade-out' && this.callbacks.onAddFadeOut) {
        this.callbacks.onAddFadeOut(target.objId);
      }
    });
  }

  showTimelineContextMenu(e, objId, kfId, time) {
    if (!this.contextMenu) return;
    this.contextMenuTarget = { objId, kfId, time };

    const addItem = this.contextMenu.querySelector('[data-action="kf-add"]');
    const deleteItem = this.contextMenu.querySelector('[data-action="kf-delete"]');
    const addLabel = document.getElementById('timeline-menu-add-label');

    if (kfId) {
      if (addItem) addItem.style.display = 'none';
      if (deleteItem) deleteItem.style.display = 'flex';
    } else {
      if (addItem) {
        addItem.style.display = 'flex';
        if (addLabel) addLabel.textContent = `ここに動きの目印を追加 (${time.toFixed(2)}秒)`;
      }
      if (deleteItem) deleteItem.style.display = 'none';
    }

    this.contextMenu.style.display = 'block';
    const menuW = this.contextMenu.offsetWidth || 230;
    const menuH = this.contextMenu.offsetHeight || 160;
    let x = e.clientX;
    let y = e.clientY;
    if (x + menuW > window.innerWidth) x = window.innerWidth - menuW - 10;
    if (y + menuH > window.innerHeight) y = window.innerHeight - menuH - 10;
    this.contextMenu.style.left = `${Math.max(10, x)}px`;
    this.contextMenu.style.top = `${Math.max(10, y)}px`;
  }

  hideContextMenu() {
    if (this.contextMenu) {
      this.contextMenu.style.display = 'none';
      this.contextMenuTarget = null;
    }
  }
}


// === js/stage.js ===
// js/stage.js - ステージの描画・複数選択・グループ化外接枠・サイズ変更ハンドル・アンテナ回転ハンドル・背景画像対応
class Stage {
  constructor(containerEl, state, callbacks) {
    this.container = containerEl;
    this.state = state;
    this.callbacks = callbacks;
    this.onSelectKeyframePoint = callbacks?.onSelectKeyframePoint;
    this.onAddKeyframeOnPath = callbacks?.onAddKeyframeOnPath;
    this.onKeyframePositionChanged = callbacks?.onKeyframePositionChanged;
    this.kfDragData = null; // onObjectMoved, onObjectsMoved, onObjectsResized, onObjectsRotated, onSelectionChanged, onObjectAdded, onDuplicateObjects, onGroupSelected, onUngroupSelected, onDeleteSelected

    this.width = 800;
    this.height = 450;

    // インタラクションモード: 'none' | 'move' | 'resize' | 'rotate' | 'rubberband'
    this.mode = 'none';
    this.dragStartClientPos = null;
    this.dragStartPositions = new Map();
    this.activeGhosts = [];
    this.isCloneDrag = false;
    this.pendingDeselectId = null;

    // リサイズ用状態
    this.resizeHandleType = null; // 'nw', 'ne', 'se', 'sw', 'n', 's', 'e', 'w'
    this.resizeInitialBox = null;
    this.resizeInitialStates = new Map();

    // 回転用状態
    this.rotateCenter = null;
    this.rotateStartAngle = 0;
    this.rotateInitialAngles = new Map();
    this.currentRotationDegree = 0;

    // ラバーバンド用
    this.rubberBandStart = null;
    this.lastPointerUpTime = 0;
    this.lastPointerUpPos = { x: 0, y: 0 };

    // 表示倍率 (Zoom) ＆ パン
    this.zoomMode = 'fit'; // 'fit' | 'manual'
    this.zoomScale = 1.0;  // 1.0 = 100%
    this.isSpacePressed = false;

    // 押さえながら複数選択 ＆ フリーハンドパス描画状態
    this.primaryHoldState = null;
    this.multiTouchSelecting = false;
    this.isDrawingMotionPath = false;
    this.isPathPointerDown = false;
    this.pathDrawTargetId = null;
    this.pathDrawPoints = [];
    this.pathDrawMode = 'line';
    this.pathDragPointIdx = -1;

    this.initDOM();
    this.setupEventListeners();
    this.setupZoomControls();
    this.updateStageLayout();
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="stage-wrapper">
        <svg id="stage-svg" viewBox="0 0 ${this.width} ${this.height}" preserveAspectRatio="xMidYMid meet">
          <defs>
            <pattern id="smallGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.28)" stroke-width="1"/>
            </pattern>
            <pattern id="mainGrid" width="100" height="100" patternUnits="userSpaceOnUse">
              <rect width="100" height="100" fill="url(#smallGrid)"/>
              <path d="M 100 0 L 0 0 0 100" fill="none" stroke="rgba(148,163,184,0.5)" stroke-width="1.5"/>
            </pattern>
            <marker id="ghost-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#60a5fa" />
            </marker>
            <marker id="static-ghost-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
          </defs>

          <!-- 0. 背景レイヤー（色または画像） -->
          <g id="layer-background">
            <rect id="stage-bg-rect" width="${this.width}" height="${this.height}" fill="#ffffff"/>
            <image id="stage-bg-image" width="${this.width}" height="${this.height}" preserveAspectRatio="xMidYMid slice" style="display:none;"/>
            <rect id="stage-bg-grid" width="${this.width}" height="${this.height}" fill="url(#mainGrid)"/>
          </g>

          <!-- 1. 移動軌跡（モーションパス）レイヤー -->
          <g id="layer-motion-path"></g>

          <!-- 2. オニオンスキン / ゴーストレイヤー -->
          <g id="layer-ghost"></g>

          <!-- 3. オブジェクト描画レイヤー -->
          <g id="layer-objects"></g>

          <!-- 4. 選択枠 & マニピュレータ（回転・拡縮）レイヤー -->
          <g id="layer-selection"></g>

          <!-- 5. 一時ドラッグライン & フィードバック -->
          <g id="layer-drag-feedback"></g>

          <!-- 6. ラバーバンド範囲選択矩形 -->
          <rect id="rubber-band-rect" style="display:none;" fill="rgba(56, 189, 248, 0.15)" stroke="#38bdf8" stroke-width="1" stroke-dasharray="3,3" />
        </svg>

        <!-- ドロップ案内メッセージ -->
        <div class="empty-stage-hint" id="empty-stage-hint">
          <svg class="hint-icon" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          <p>「🧩 パーツ」リボンから図形や文字をタップ・ドラッグして置いてみよう！</p>
        </div>

        <!-- ステージ上メニュー（右クリック / 長押し / ⋯詳細：スクロール＆階層整列対応） -->
        <div class="context-menu" id="canvas-context-menu" style="display:none;">
          <button type="button" class="context-scroll-btn" id="ctx-scroll-up" style="display:none;" aria-label="上へスクロール">▲ 上へ</button>
          <div class="context-menu-scroll allow-scroll-y" id="canvas-context-menu-scroll">
            <div class="context-menu-item" data-action="edit-text" id="menu-item-edit-text">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
              </svg>
              <span>✏️ 文字を書き直す</span>
            </div>
            <div class="context-menu-item context-menu-has-submenu" data-action="text-transition-menu" id="menu-item-text-transition">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M4 7V4h16v3M9 20h6M12 4v16"/>
              </svg>
              <span>文字の変わり方</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
              <div class="context-submenu" id="text-transition-submenu">
                <div class="context-menu-item" data-action="set-text-transition" data-transition="fade">
                  <span>✨ じわっと変わる（フェード）</span>
                </div>
                <div class="context-menu-item" data-action="set-text-transition" data-transition="step">
                  <span>⚡ パッと切り替わる</span>
                </div>
              </div>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="rotate-90">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
              </svg>
              <span>右に90°まわす</span>
            </div>
            <div class="context-menu-item" data-action="rotate-free">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85.83 6.72 2.24L21 8"/>
                <polygon points="21 3 21 8 16 8"/>
              </svg>
              <span>自由に回転させる...</span>
            </div>
            <div class="context-menu-item" data-action="rotate-reset">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              <span>回転をもどす (0°)</span>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="skew-free">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="5 4 21 4 19 20 3 20"/>
              </svg>
              <span>ななめ変形（かたむける）...</span>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item context-menu-has-submenu" data-action="change-shape-menu" id="menu-item-change-shape">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
              <span>形のへんしん (モーフィング)</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
              <div class="context-submenu" id="change-shape-submenu">
                <div class="context-menu-item" data-action="set-shape" data-shape="rect"><span>□ しかく</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="circle"><span>◯ まる</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="triangle"><span>△ さんかく</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="star"><span>⭐ 星</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="arrow"><span>➡ やじるし</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="burst"><span>💥 爆発</span></div>
                <div class="context-menu-item" data-action="set-shape" data-shape="cross"><span>❌ バツ印</span></div>
              </div>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="bring-front"><span>⤊ いちばん前へ</span></div>
            <div class="context-menu-item" data-action="bring-forward"><span>↑ 1つ前へ</span></div>
            <div class="context-menu-item" data-action="send-backward"><span>↓ 1つ後ろへ</span></div>
            <div class="context-menu-item" data-action="send-back"><span>⤋ いちばん後ろへ</span></div>
            <div class="context-menu-divider"></div>
            <!-- 整列プルダウン（整列 → 横方向 / 縦方向 → 左・右・中央・均等） -->
            <div class="context-menu-item context-menu-has-submenu" data-action="align-menu" id="menu-item-align">
              <span>📐 整列（そろえる）</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
              <div class="context-submenu" id="align-main-submenu">
                <div class="context-menu-item context-menu-has-submenu" data-action="align-h-menu" id="menu-item-align-h">
                  <span>↔ 横方向</span>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>
                  <div class="context-submenu" id="align-h-submenu">
                    <div class="context-menu-item" data-action="align-left"><span>⇤ 左にそろえる</span></div>
                    <div class="context-menu-item" data-action="align-center-h"><span>↔ 中央（左右）にそろえる</span></div>
                    <div class="context-menu-item" data-action="align-right"><span>⇥ 右にそろえる</span></div>
                    <div class="context-menu-item" data-action="distribute-h"><span>⫼ 横を均等にならべる</span></div>
                  </div>
                </div>
                <div class="context-menu-item context-menu-has-submenu" data-action="align-v-menu" id="menu-item-align-v">
                  <span>↕ 縦方向</span>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-left:auto;">
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>
                  <div class="context-submenu" id="align-v-submenu">
                    <div class="context-menu-item" data-action="align-top"><span>⤒ 上（左端側）にそろえる</span></div>
                    <div class="context-menu-item" data-action="align-center-v"><span>↕ 中央（上下）にそろえる</span></div>
                    <div class="context-menu-item" data-action="align-bottom"><span>⤓ 下（右端側）にそろえる</span></div>
                    <div class="context-menu-item" data-action="distribute-v"><span>☰ 縦を均等にならべる</span></div>
                  </div>
                </div>
              </div>
            </div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="group"><span>⧉ グループにまとめる (Ctrl+G)</span></div>
            <div class="context-menu-item" data-action="ungroup"><span>⧈ グループをわける</span></div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="cut"><span>✂ 切り取り (Ctrl+X)</span></div>
            <div class="context-menu-item" data-action="copy"><span>📋 コピー (Ctrl+C)</span></div>
            <div class="context-menu-item" data-action="paste"><span>📥 貼り付け (Ctrl+V)</span></div>
            <div class="context-menu-divider"></div>
            <div class="context-menu-item" data-action="duplicate"><span>❏ ふやす (複製)</span></div>
            <div class="context-menu-item danger" data-action="delete"><span>🗑 けす (削除)</span></div>
          </div>
          <button type="button" class="context-scroll-btn" id="ctx-scroll-down" style="display:none;" aria-label="下へスクロール">▼ 下へ</button>
        </div>
      </div>
    `;

    this.svg = this.container.querySelector('#stage-svg');
    this.bgRect = this.svg.querySelector('#stage-bg-rect');
    this.bgImage = this.svg.querySelector('#stage-bg-image');
    this.bgGrid = this.svg.querySelector('#stage-bg-grid');
    this.layerMotion = this.svg.querySelector('#layer-motion-path');
    this.layerGhost = this.svg.querySelector('#layer-ghost');
    this.layerObjects = this.svg.querySelector('#layer-objects');
    this.layerSelection = this.svg.querySelector('#layer-selection');
    this.layerDrag = this.svg.querySelector('#layer-drag-feedback');
    this.rubberBandRect = this.svg.querySelector('#rubber-band-rect');
    this.emptyHint = this.container.querySelector('#empty-stage-hint');
    this.canvasMenu = this.container.querySelector('#canvas-context-menu');
    this.canvasMenuScroll = this.container.querySelector('#canvas-context-menu-scroll');
    this.ctxScrollUp = this.container.querySelector('#ctx-scroll-up');
    this.ctxScrollDown = this.container.querySelector('#ctx-scroll-down');
  }

  getSVGPoint(clientX, clientY) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = this.svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const transformed = pt.matrixTransform(ctm.inverse());
    return {
      x: Math.round(transformed.x),
      y: Math.round(transformed.y)
    };
  }

  getCurrentStage() {
    return this.state.stages.find(s => s.id === this.state.currentStageId) || this.state.stages[0];
  }

  getCurrentStageObjects() {
    const stage = this.getCurrentStage();
    return stage ? stage.objects : [];
  }

  setupEventListeners() {
    // HTML5 DnD ドロップ受け入れ
    this.svg.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      this.svg.classList.add('drag-over');
    });

    this.svg.addEventListener('dragleave', () => {
      this.svg.classList.remove('drag-over');
    });

    this.svg.addEventListener('drop', (e) => {
      e.preventDefault();
      this.svg.classList.remove('drag-over');
      const point = this.getSVGPoint(e.clientX, e.clientY);
      const rawData = e.dataTransfer.getData('application/json');
      if (rawData) {
        try {
          const itemData = JSON.parse(rawData);
          if (this.callbacks.onObjectAdded) {
            this.callbacks.onObjectAdded({
              ...itemData,
              x: Math.max(50, Math.min(this.width - 50, point.x)),
              y: Math.max(50, Math.min(this.height - 50, point.y))
            });
          }
        } catch (err) {
          console.error('Failed to parse dropped data:', err);
        }
      }
    });

    // 右クリックメニュー処理
    this.svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const targetObjEl = e.target.closest('[data-obj-id]');
      if (targetObjEl) {
        const objId = targetObjEl.getAttribute('data-obj-id');
        if (!this.state.selectedObjectIds.includes(objId)) {
          this.callbacks.onSelectionChanged([objId]);
        }
      }
      this.showCanvasMenu(e.clientX, e.clientY);
    });

    // ダブルタップ・ダブルクリックによる誤拡大・誤操作を厳格に抑止
    this.container.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    window.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('#canvas-context-menu') && !e.target.closest('#btn-quick-more')) {
        this.hideCanvasMenu();
      }
    });

    if (this.canvasMenuScroll) {
      this.canvasMenuScroll.addEventListener('scroll', () => this.updateCanvasMenuScrollButtons());
    }
    this.ctxScrollUp?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.canvasMenuScroll?.scrollBy({ top: -140, behavior: 'smooth' });
    });
    this.ctxScrollDown?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.canvasMenuScroll?.scrollBy({ top: 140, behavior: 'smooth' });
    });

    this.canvasMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = e.target.closest('[data-action]');
      if (!item) return;
      const action = item.getAttribute('data-action');

      if (action === 'change-shape-menu' || action === 'text-transition-menu' || action === 'align-menu' || action === 'align-h-menu' || action === 'align-v-menu') {
        item.classList.toggle('submenu-open');
        requestAnimationFrame(() => this.updateCanvasMenuScrollButtons());
        return; // サブメニュー親のクリックは閉じない
      }

      if (action === 'set-shape') {
        const shape = item.getAttribute('data-shape');
        this.hideCanvasMenu();
        if (this.callbacks.onChangeShape) {
          this.callbacks.onChangeShape(shape);
        }
        return;
      }

      if (action === 'edit-text') {
        this.hideCanvasMenu();
        const selIds = this.state.selectedObjectIds;
        const textObj = this.getCurrentStageObjects().find(o => selIds.includes(o.id) && o.type === SHAPE_TYPES.TEXT);
        if (textObj) {
          const el = this.layerObjects.querySelector(`[data-obj-id="${textObj.id}"]`);
          this.startInlineTextEdit(textObj, el);
        }
        return;
      }

      if (action === 'set-text-transition') {
        const trans = item.getAttribute('data-transition');
        this.hideCanvasMenu();
        if (this.callbacks.onChangeTextTransition) {
          this.callbacks.onChangeTextTransition(trans);
        }
        return;
      }

      this.hideCanvasMenu();

      if (action === 'rotate-90' && this.callbacks.onRotateRelative) {
        this.callbacks.onRotateRelative(90);
      } else if (action === 'rotate-free' && this.callbacks.onOpenRotateDialog) {
        this.callbacks.onOpenRotateDialog();
      } else if (action === 'rotate-reset' && this.callbacks.onRotateAbsolute) {
        this.callbacks.onRotateAbsolute(0);
      } else if (action === 'skew-free' && this.callbacks.onOpenSkewDialog) {
        this.callbacks.onOpenSkewDialog();
      } else if (action === 'bring-front' && this.callbacks.onBringToFront) {
        this.callbacks.onBringToFront();
      } else if (action === 'bring-forward' && this.callbacks.onBringForward) {
        this.callbacks.onBringForward();
      } else if (action === 'send-backward' && this.callbacks.onSendBackward) {
        this.callbacks.onSendBackward();
      } else if (action === 'send-back' && this.callbacks.onSendToBack) {
        this.callbacks.onSendToBack();
      } else if (action === 'align-left' && this.callbacks.onAlign) {
        this.callbacks.onAlign('left');
      } else if (action === 'align-center-h' && this.callbacks.onAlign) {
        this.callbacks.onAlign('center-h');
      } else if (action === 'align-right' && this.callbacks.onAlign) {
        this.callbacks.onAlign('right');
      } else if (action === 'align-top' && this.callbacks.onAlign) {
        this.callbacks.onAlign('top');
      } else if (action === 'align-center-v' && this.callbacks.onAlign) {
        this.callbacks.onAlign('center-v');
      } else if (action === 'align-bottom' && this.callbacks.onAlign) {
        this.callbacks.onAlign('bottom');
      } else if (action === 'distribute-h' && this.callbacks.onAlign) {
        this.callbacks.onAlign('distribute-h');
      } else if (action === 'distribute-v' && this.callbacks.onAlign) {
        this.callbacks.onAlign('distribute-v');
      } else if (action === 'cut' && this.callbacks.onCutSelected) {
        this.callbacks.onCutSelected();
      } else if (action === 'copy' && this.callbacks.onCopySelected) {
        this.callbacks.onCopySelected();
      } else if (action === 'paste' && this.callbacks.onPasteClipboard) {
        this.callbacks.onPasteClipboard();
      } else if (action === 'group' && this.callbacks.onGroupSelected) {
        this.callbacks.onGroupSelected();
      } else if (action === 'ungroup' && this.callbacks.onUngroupSelected) {
        this.callbacks.onUngroupSelected();
      } else if (action === 'duplicate' && this.callbacks.onDuplicateObjects) {
        this.callbacks.onDuplicateObjects();
      } else if (action === 'delete' && this.callbacks.onDeleteSelected) {
        this.callbacks.onDeleteSelected();
      }
    });

    // ドラッグ中にCtrlキーを押した/離した時の動的検知（リアルタイム複製バッジ切り替え）
    window.addEventListener('keydown', (e) => {
      if (this.mode === 'move') {
        if (e.key === 'Control' || e.ctrlKey || e.metaKey) {
          if (!this.isCloneDrag) {
            this.isCloneDrag = true;
            this.svg.style.cursor = 'copy';
            this.render();
          }
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.mode === 'move') {
        if (e.key === 'Control' || (!e.ctrlKey && !e.metaKey)) {
          if (this.isCloneDrag) {
            this.isCloneDrag = false;
            this.svg.style.cursor = 'move';
            this.render();
          }
        }
      }
    });

    // ポインターダウン（移動 / リサイズ / 回転 / ラバーバンド / パス描画 / 押さえながら複数選択）
    this.longPressTimer = null;
    this.didLongPress = false;
    this.longPressStartPos = null;

    this.svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      // パスライン描画モード中（直線ドラッグ / ベジェ点タップ / フリーハンド）
      if (this.isDrawingMotionPath) {
        if (e.isPrimary === false) return;
        e.preventDefault();
        e.stopPropagation();
        const pt = this.getSVGPoint(e.clientX, e.clientY);
        this.isPathPointerDown = true;

        if (this.pathDrawMode === 'line') {
          this.pathDrawPoints = [pt, { ...pt }];
        } else if (this.pathDrawMode === 'bezier') {
          const hitIdx = this.pathDrawPoints.findIndex(p => Math.hypot(p.x - pt.x, p.y - pt.y) <= 16);
          if (hitIdx >= 0) {
            this.pathDragPointIdx = hitIdx;
          } else {
            this.pathDrawPoints.push(pt);
            this.pathDragPointIdx = this.pathDrawPoints.length - 1;
          }
          this.updatePathDrawBannerUI();
        } else {
          this.pathDrawPoints = [pt];
        }
        this.render();
        return;
      }

      // 1本目の指でオブジェクトを押さえたまま、2本目の指で他オブジェクトをタップして複数選択
      if (e.isPrimary === false) {
        if (this.primaryHoldState && this.primaryHoldState.isStill) {
          const secondTargetEl = e.target.closest('[data-obj-id]');
          const secondObjId = secondTargetEl ? secondTargetEl.getAttribute('data-obj-id') : null;
          if (secondObjId) {
            e.preventDefault();
            e.stopPropagation();
            clearTimeout(this.longPressTimer);
            this.multiTouchSelecting = true;
            this.mode = 'none';
            this.currentDelta = null;
            this.activeGhosts = [];
            this.activeSnapGuides = null;
            document.getElementById('stage-quick-bar')?.classList.remove('is-dragging');

            const secondObj = this.getCurrentStageObjects().find(o => o.id === secondObjId);
            const targetIds = (secondObj && secondObj.groupId)
              ? this.getCurrentStageObjects().filter(o => o.groupId === secondObj.groupId).map(o => o.id)
              : [secondObjId];

            let nextSel = [...this.state.selectedObjectIds];
            const alreadyAll = targetIds.every(id => nextSel.includes(id));
            if (alreadyAll && nextSel.length > targetIds.length) {
              nextSel = nextSel.filter(id => !targetIds.includes(id));
            } else {
              nextSel = Array.from(new Set([...nextSel, ...targetIds]));
            }
            this.callbacks?.onSelectionChanged?.(nextSel);
          }
        }
        return;
      }

      this.didLongPress = false;
      this.multiTouchSelecting = false;
      clearTimeout(this.longPressTimer);

      const rotateHandle = e.target.closest('[data-rotate-handle]');
      const resizeHandle = e.target.closest('[data-resize-handle]');
      const targetObjEl = e.target.closest('[data-obj-id]');
      const selectionBoxEl = e.target.closest('[data-selection-box]');

      if (this.state.selectedObjectIds.length > 0) {
        this.lastActiveObjId = this.state.selectedObjectIds[0];
      }

      const isMotionPathClick = e.target.closest && (e.target.closest('.motion-path-kf-point') || e.target.closest('.motion-path-line') || e.target.closest('[data-motion-path-obj-id]'));
      if (isMotionPathClick) {
        return;
      }

      if (rotateHandle) {
        this.primaryHoldState = null;
        this.startRotate(e);
      } else if (resizeHandle) {
        this.primaryHoldState = null;
        const handleType = resizeHandle.getAttribute('data-resize-handle');
        this.startResize(e, handleType);
      } else if (targetObjEl || (selectionBoxEl && this.state.selectedObjectIds.length > 0)) {
        const objId = targetObjEl ? targetObjEl.getAttribute('data-obj-id') : null;
        const obj = objId ? this.getCurrentStageObjects().find(o => o.id === objId) : null;
        if (obj && obj.locked) return;

        let newSelection = [...this.state.selectedObjectIds];
        this.pendingDeselectId = null;
        const isMulti = e.shiftKey || !!this.state.touchMultiSelect;

        if (objId) {
          if (isMulti) {
            if (newSelection.includes(objId)) {
              this.pendingDeselectId = objId;
            } else {
              if (obj.groupId) {
                const groupMembers = this.getCurrentStageObjects().filter(o => o.groupId === obj.groupId).map(o => o.id);
                const leaderMember = this.getCurrentStageObjects().find(o => o.groupId === obj.groupId && o.id === o.groupLeaderId);
                const ordered = leaderMember ? [leaderMember.id, ...groupMembers.filter(id => id !== leaderMember.id)] : groupMembers;
                newSelection = Array.from(new Set([...newSelection, ...ordered]));
              } else {
                newSelection.push(objId);
              }
              if (this.callbacks.onSelectionChanged) {
                this.callbacks.onSelectionChanged(newSelection);
              }
            }
          } else {
            if (!newSelection.includes(objId)) {
              if (obj.groupId) {
                const groupMembers = this.getCurrentStageObjects().filter(o => o.groupId === obj.groupId).map(o => o.id);
                const leaderMember = this.getCurrentStageObjects().find(o => o.groupId === obj.groupId && o.id === o.groupLeaderId);
                newSelection = leaderMember ? [leaderMember.id, ...groupMembers.filter(id => id !== leaderMember.id)] : groupMembers;
              } else {
                newSelection = [objId];
              }
              if (this.callbacks.onSelectionChanged) {
                this.callbacks.onSelectionChanged(newSelection);
              }
            }
          }
        }

        this.primaryHoldState = {
          objId: objId || newSelection[0],
          pointerId: e.pointerId,
          clientX: e.clientX,
          clientY: e.clientY,
          isStill: true
        };

        // オブジェクト上の長押し（480ms）でサブメニューを真下に表示（タッチ・ペン・マウス対応）
        this.callbacks?.onHideQuickBar?.();
        this.longPressStartPos = { x: e.clientX, y: e.clientY };
        this.longPressTimer = setTimeout(() => {
          if (this.multiTouchSelecting) return;
          this.didLongPress = true;
          this.mode = 'none';
          this.currentDelta = null;
          this.dragStartGroupBox = null;
          this.activeSnapGuides = null;
          this.activeGhosts = [];
          document.getElementById('stage-quick-bar')?.classList.remove('is-dragging');
          this.render();
          this.callbacks?.onShowQuickBar?.();
        }, 480);

        this.startMove(e, newSelection);
      } else {
        this.primaryHoldState = null;
        this.callbacks?.onHideQuickBar?.();
        if (!e.shiftKey && !this.state.touchMultiSelect) {
          if (this.callbacks.onSelectionChanged) {
            this.callbacks.onSelectionChanged([]);
          }
        }
        this.startRubberBand(e);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.isDrawingMotionPath && this.isPathPointerDown && e.isPrimary !== false) {
        e.preventDefault();
        let pt = this.getSVGPoint(e.clientX, e.clientY);
        if (this.pathDrawMode === 'line' && this.pathDrawPoints.length >= 1) {
          if (e.shiftKey) pt = this._snapLineEndpoint(this.pathDrawPoints[0], pt);
          this.pathDrawPoints[1] = pt;
          this.render();
        } else if (this.pathDrawMode === 'bezier') {
          if (this.pathDragPointIdx >= 0 && this.pathDrawPoints[this.pathDragPointIdx]) {
            this.pathDrawPoints[this.pathDragPointIdx] = pt;
            this.render();
          }
        } else {
          const last = this.pathDrawPoints[this.pathDrawPoints.length - 1];
          if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 6) {
            this.pathDrawPoints.push(pt);
            this.render();
          }
        }
        return;
      }

      if (e.isPrimary === false) return;
      if (this.primaryHoldState && this.primaryHoldState.isStill) {
        if (Math.hypot(e.clientX - this.primaryHoldState.clientX, e.clientY - this.primaryHoldState.clientY) > 8) {
          this.primaryHoldState.isStill = false;
        }
      }
      if (this.longPressStartPos && Math.hypot(e.clientX - this.longPressStartPos.x, e.clientY - this.longPressStartPos.y) > 8) {
        clearTimeout(this.longPressTimer);
      }
      if (this.mode === 'move') {
        this.updateMove(e);
      } else if (this.mode === 'resize') {
        this.updateResize(e);
      } else if (this.mode === 'rotate') {
        this.updateRotate(e);
      } else if (this.mode === 'rubberband') {
        this.updateRubberBand(e);
      } else if (this.mode === 'kf-point-drag') {
        this.updateKeyframePointDrag(e);
      }
    });

    const finishPointerInteraction = (e) => {
      if (this.isDrawingMotionPath && this.isPathPointerDown && e.isPrimary !== false) {
        this.isPathPointerDown = false;
        let pt = this.getSVGPoint(e.clientX, e.clientY);

        if (this.pathDrawMode === 'line') {
          const p0 = this.pathDrawPoints[0];
          if (p0 && e.shiftKey) pt = this._snapLineEndpoint(p0, pt);
          if (!p0 || Math.hypot(pt.x - p0.x, pt.y - p0.y) < 12) {
            this.pathDrawPoints = [];
            this.render();
            return;
          }
          this._finishPathDraw('line', [p0, pt]);
          return;
        }

        if (this.pathDrawMode === 'bezier') {
          if (this.pathDragPointIdx >= 0 && this.pathDrawPoints[this.pathDragPointIdx]) {
            this.pathDrawPoints[this.pathDragPointIdx] = pt;
          }
          this.pathDragPointIdx = -1;
          this.updatePathDrawBannerUI();
          this.render();
          return;
        }

        const last = this.pathDrawPoints[this.pathDrawPoints.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2) {
          this.pathDrawPoints.push(pt);
        }
        this._finishPathDraw('freehand', [...this.pathDrawPoints]);
        return;
      }

      if (e.isPrimary === false) return;

      clearTimeout(this.longPressTimer);
      this.longPressStartPos = null;
      this.primaryHoldState = null;

      if (this.multiTouchSelecting) {
        this.multiTouchSelecting = false;
        this.pendingDeselectId = null;
        this.mode = 'none';
        return;
      }

      if (this.didLongPress) {
        this.didLongPress = false;
        this.mode = 'none';
        return;
      }

      const now = Date.now();
      const dt = now - this.lastPointerUpTime;
      const dist = Math.hypot(e.clientX - this.lastPointerUpPos.x, e.clientY - this.lastPointerUpPos.y);

      const wasInsideSvg = this.svg && this.svg.contains(e.target);
      if (wasInsideSvg) {
        this.lastPointerUpTime = now;
        this.lastPointerUpPos = { x: e.clientX, y: e.clientY };
      }

      if (this.mode === 'move') {
        this.endMove(e);
      } else if (this.mode === 'resize') {
        this.endResize(e);
      } else if (this.mode === 'rotate') {
        this.endRotate(e);
      } else if (this.mode === 'rubberband') {
        this.endRubberBand(e);
      } else if (this.mode === 'kf-point-drag') {
        this.endKeyframePointDrag(e);
      }
      this.mode = 'none';
    };
    window.addEventListener('pointerup', finishPointerInteraction);
    window.addEventListener('pointercancel', finishPointerInteraction);

    // 1. Ctrl + マウスホイールでステージ表示倍率をズーム変更
    this.container.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.88;
        this.setZoom(this.zoomScale * factor, false);
      }
    }, { passive: false });

    // 2. スペースキー押下中のパン（手のひらツール）モード
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) {
        this.isSpacePressed = true;
        if (!this.mode || this.mode === 'none') {
          this.container.style.cursor = 'grab';
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.isSpacePressed = false;
        if (this.container.style.cursor === 'grab') {
          this.container.style.cursor = '';
        }
      }
    });

    // 3. パン（マウス中ボタン または スペース+左ドラッグでキャンバス平行移動）
    let isPanning = false;
    let panStartX = 0, panStartY = 0;
    let scrollStartX = 0, scrollStartY = 0;

    this.container.addEventListener('pointerdown', (e) => {
      if (e.button === 1 || (e.button === 0 && this.isSpacePressed)) {
        isPanning = true;
        panStartX = e.clientX;
        panStartY = e.clientY;
        scrollStartX = this.container.scrollLeft;
        scrollStartY = this.container.scrollTop;
        this.container.style.cursor = 'grabbing';
        e.preventDefault();
        e.stopPropagation();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (isPanning) {
        const dx = e.clientX - panStartX;
        const dy = e.clientY - panStartY;
        this.container.scrollLeft = scrollStartX - dx;
        this.container.scrollTop = scrollStartY - dy;
      }
    });

    window.addEventListener('pointerup', () => {
      if (isPanning) {
        isPanning = false;
        this.container.style.cursor = this.isSpacePressed ? 'grab' : '';
      }
    });

    // 4. ウィンドウやスプリッターリサイズ時の自動フィット
    if (window.ResizeObserver) {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.zoomMode === 'fit') {
          this.updateStageLayout();
        }
      });
      this.resizeObserver.observe(this.container);
    }
  }

  // --- 表示倍率 (Zoom) 管理 ---
  updateStageLayout() {
    const wrapper = this.container.querySelector('.stage-wrapper');
    if (!wrapper) return;

    const baseW = this.width || 800;
    const baseH = this.height || 450;
    const padding = window.innerWidth <= 820 ? 18 : 34;

    const containerW = Math.max(150, this.container.clientWidth - padding);
    const containerH = Math.max(150, this.container.clientHeight - padding);

    let displayW, displayH;

    if (this.zoomMode === 'fit') {
      const scale = Math.min(containerW / baseW, containerH / baseH);
      this.zoomScale = Math.max(0.1, scale);
      displayW = Math.round(baseW * this.zoomScale);
      displayH = Math.round(baseH * this.zoomScale);
    } else {
      displayW = Math.round(baseW * this.zoomScale);
      displayH = Math.round(baseH * this.zoomScale);
    }

    wrapper.style.width = `${displayW}px`;
    wrapper.style.height = `${displayH}px`;
    wrapper.style.aspectRatio = `${baseW} / ${baseH}`;
    wrapper.scrollLeft = 0;
    wrapper.scrollTop = 0;

    // 文字入力エディタが開いている最中にiPadキーボード等でリサイズされた場合もフォント・位置を同期
    if (this._activeInlineEdit) {
      const { editor, state } = this._activeInlineEdit;
      if (editor && editor.style.display !== 'none' && state) {
        const scaleY = displayH / baseH;
        editor.style.fontSize = `${Math.max(12, (state.fontSize || 24) * scaleY)}px`;
      }
    }

    this.updateZoomUI();
    requestAnimationFrame(() => this.updateQuickBarPosition());
  }

  setZoom(newScale, isFit = false) {
    if (isFit) {
      this.zoomMode = 'fit';
    } else {
      this.zoomMode = 'manual';
      this.zoomScale = Math.min(5.0, Math.max(0.2, newScale));
    }
    this.updateStageLayout();
  }

  updateZoomUI() {
    const textEl = document.getElementById('zoom-level-text');
    if (!textEl) return;
    const pct = Math.round(this.zoomScale * 100);
    if (this.zoomMode === 'fit') {
      textEl.textContent = `フィット (${pct}%)`;
    } else {
      textEl.textContent = `${pct}%`;
    }
  }

  setupZoomControls() {
    const btnZoomOut = document.getElementById('btn-zoom-out');
    const btnZoomIn = document.getElementById('btn-zoom-in');
    const btnStageFocus = document.getElementById('btn-stage-focus-mode');
    const btnZoomMenu = document.getElementById('btn-zoom-preset-menu');
    const zoomMenu = document.getElementById('zoom-popup-menu');

    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setZoom(this.zoomScale * 0.85, false);
      });
    }

    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setZoom(this.zoomScale * 1.15, false);
      });
    }

    if (btnStageFocus) {
      btnStageFocus.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks?.onToggleStageFocusMode?.();
      });
    }

    if (btnZoomMenu && zoomMenu) {
      btnZoomMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        const isShown = zoomMenu.style.display === 'block';
        zoomMenu.style.display = isShown ? 'none' : 'block';
      });

      zoomMenu.addEventListener('click', (e) => {
        const item = e.target.closest('[data-zoom]');
        if (!item) return;
        const val = item.getAttribute('data-zoom');
        if (val === 'fit') {
          this.setZoom(1.0, true);
        } else {
          this.setZoom(parseFloat(val) || 1.0, false);
        }
        zoomMenu.style.display = 'none';
      });

      window.addEventListener('click', () => {
        zoomMenu.style.display = 'none';
      });
    }
  }

  showCanvasMenu(x, y) {
    const count = this.state.selectedObjectIds.length;
    const hasGroup = this.state.selectedObjectIds.some(id => {
      const obj = this.getCurrentStageObjects().find(o => o.id === id);
      return obj && obj.groupId;
    });

    const hasShape = this.state.selectedObjectIds.some(id => {
      const obj = this.getCurrentStageObjects().find(o => o.id === id);
      return obj && obj.type !== SHAPE_TYPES.IMAGE && obj.type !== SHAPE_TYPES.TEXT;
    });

    const hasText = this.state.selectedObjectIds.some(id => {
      const obj = this.getCurrentStageObjects().find(o => o.id === id);
      return obj && obj.type === SHAPE_TYPES.TEXT;
    });

    const itemMap = {
      'edit-text': count === 1 && hasText,
      'text-transition-menu': count >= 1 && hasText,
      'group': count >= 2,
      'ungroup': hasGroup,
      'align-menu': count >= 2,
      'align-h-menu': count >= 2,
      'align-v-menu': count >= 2,
      'align-left': count >= 2,
      'align-center-h': count >= 2,
      'align-right': count >= 2,
      'align-top': count >= 2,
      'align-center-v': count >= 2,
      'align-bottom': count >= 2,
      'distribute-h': count >= 3,
      'distribute-v': count >= 3,
      'rotate-90': count >= 1,
      'rotate-free': count >= 1,
      'rotate-reset': count >= 1,
      'skew-free': count >= 1,
      'change-shape-menu': count >= 1 && hasShape,
      'bring-front': count >= 1,
      'bring-forward': count >= 1,
      'send-backward': count >= 1,
      'send-back': count >= 1,
      'cut': count >= 1,
      'copy': count >= 1,
      'duplicate': count >= 1,
      'delete': count >= 1
    };

    Object.entries(itemMap).forEach(([action, enabled]) => {
      const el = this.canvasMenu.querySelector(`[data-action="${action}"]`);
      if (el) {
        el.classList.toggle('disabled', !enabled);
        if (!enabled) {
          if (action.startsWith('distribute')) el.title = '等間隔整列には3つ以上のオブジェクトが必要です';
          else if (action.startsWith('align') || action === 'group') el.title = '2つ以上のオブジェクトが必要です';
          else el.title = '';
        } else {
          el.title = '';
        }
      }
    });

    this.canvasMenu.querySelectorAll('.submenu-open').forEach(el => el.classList.remove('submenu-open'));
    this.canvasMenu.style.display = 'flex';
    if (this.canvasMenuScroll) this.canvasMenuScroll.scrollTop = 0;

    // 実寸を測って画面内に必ず収まる位置へ配置（下端で切れる場合は上へ逃がす）
    const rect = this.canvasMenu.getBoundingClientRect();
    const menuW = rect.width || 224;
    const menuH = rect.height || Math.min(460, window.innerHeight - 16);
    const posX = Math.max(8, Math.min(window.innerWidth - menuW - 8, x));
    const posY = Math.max(8, Math.min(window.innerHeight - menuH - 8, y));
    this.canvasMenu.style.left = `${Math.round(posX)}px`;
    this.canvasMenu.style.top = `${Math.round(posY)}px`;

    this.updateCanvasMenuScrollButtons();
  }

  updateCanvasMenuScrollButtons() {
    const s = this.canvasMenuScroll;
    if (!s) return;
    const canScroll = s.scrollHeight > s.clientHeight + 2;
    if (this.ctxScrollUp) {
      this.ctxScrollUp.style.display = (canScroll && s.scrollTop > 2) ? 'flex' : 'none';
    }
    if (this.ctxScrollDown) {
      this.ctxScrollDown.style.display = (canScroll && s.scrollTop + s.clientHeight < s.scrollHeight - 2) ? 'flex' : 'none';
    }
  }

  // テキストオブジェクトのインライン直接編集（SVG座標の%配置でiPadキーボード・ズーム時も完全一致）
  startInlineTextEdit(obj, targetObjEl) {
    if (this._finishInlineTextEdit) {
      this._finishInlineTextEdit(true);
    }

    const stageWrapper = this.container.querySelector('.stage-wrapper') || this.container;
    let editor = stageWrapper.querySelector('#stage-inline-text-editor');
    if (!editor) {
      editor = document.createElement('textarea');
      editor.id = 'stage-inline-text-editor';
      editor.className = 'stage-inline-text-editor';
      stageWrapper.appendChild(editor);
    }

    const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
    const baseW = this.width || 800;
    const baseH = this.height || 450;
    const rawW = Math.max(state.width || 160, 40);
    const rawH = Math.max(state.height || 48, 30);

    // .stage-wrapper は SVG と同一アスペクト比で100%一致するため、%指定により画面リサイズやiPadキー表示中も絶対にズレない
    const leftPct = ((state.x - rawW / 2) / baseW) * 100;
    const topPct = ((state.y - rawH / 2) / baseH) * 100;
    const widthPct = (rawW / baseW) * 100;
    const heightPct = (rawH / baseH) * 100;

    const svgRect = this.svg.getBoundingClientRect();
    const scaleY = (svgRect.height > 0 ? svgRect.height / baseH : (this.zoomScale || 1));

    const currentText = (state.text !== undefined && state.text !== null) ? state.text : 'テキスト';
    editor.value = currentText;
    editor.style.display = 'block';
    editor.style.left = `${leftPct}%`;
    editor.style.top = `${topPct}%`;
    editor.style.right = 'auto';
    editor.style.bottom = 'auto';
    editor.style.width = `${widthPct}%`;
    editor.style.height = `${heightPct}%`;
    editor.style.minWidth = '0px';
    editor.style.minHeight = '0px';
    editor.style.transformOrigin = 'center center';
    editor.style.transform = state.rotation ? `rotate(${state.rotation}deg)` : 'none';
    const effectiveFontSize = Math.max(12, (state.fontSize || 24) * scaleY);
    editor.style.fontSize = `${effectiveFontSize}px`;
    editor.style.fontFamily = state.fontFamily || "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";
    const isDarkTheme = document.documentElement.getAttribute('data-theme') === 'dark';
    editor.style.color = state.fillColor || (isDarkTheme ? '#ffffff' : '#000000');
    editor.style.background = (state.textBgColor && state.textBgColor !== 'transparent' && state.textBgColor !== 'none')
      ? state.textBgColor
      : 'transparent';
    editor.style.borderColor = (state.textBorderColor && state.textBorderColor !== 'transparent' && state.textBorderColor !== 'none')
      ? state.textBorderColor
      : '#38bdf8';
    editor.style.textAlign = state.textAlign || 'center';
    editor.placeholder = '文字を入力 (Enter: 改行 / 外側タップ or Ctrl+Enter: 確定)';
    editor.title = 'Enter: 改行 | 他の場所をタップ / Ctrl+Enter: 確定 | Esc: 取消';

    this._activeInlineEdit = { objId: obj.id, editor, state };

    const resetWrapperScroll = () => {
      stageWrapper.scrollLeft = 0;
      stageWrapper.scrollTop = 0;
      if (this.zoomMode === 'fit') {
        this.container.scrollLeft = 0;
        this.container.scrollTop = 0;
      }
      if (window.scrollX || window.scrollY) {
        window.scrollTo(0, 0);
      }
    };

    const textEl = targetObjEl ? (targetObjEl.querySelector('text') || targetObjEl) : null;
    if (textEl) textEl.style.opacity = '0';

    const openTime = Date.now();
    let isFinished = false;

    const finishEdit = (commit = true) => {
      if (isFinished) return;
      isFinished = true;
      editor.style.display = 'none';
      if (textEl) textEl.style.opacity = '1';
      this._activeInlineEdit = null;
      this._finishInlineTextEdit = null;

      editor.removeEventListener('keydown', onKeyDown);
      editor.removeEventListener('blur', onBlur);
      editor.removeEventListener('input', onInput);
      editor.removeEventListener('pointerdown', onEditorPointerDown);
      editor.removeEventListener('mousedown', onEditorPointerDown);
      window.removeEventListener('pointerdown', onOutsidePointerDown, true);

      if (commit) {
        let val = editor.value;
        if (!val.trim()) {
          val = 'テキスト';
        }
        if (this.callbacks.onTextChange) {
          this.callbacks.onTextChange(obj.id, val);
        }
      }
    };
    this._finishInlineTextEdit = finishEdit;

    const onOutsidePointerDown = (ev) => {
      if (Date.now() - openTime < 140) return;
      if (ev.target !== editor && !editor.contains(ev.target)) {
        finishEdit(true);
      }
    };

    const onKeyDown = (e) => {
      // Enter単体は改行（複数行対応）
      // Ctrl+Enter または Cmd+Enter で確定
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        finishEdit(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finishEdit(false);
      }
    };

    const onBlur = () => {
      // 起動直後350ms以内のblurはマウスアップ等による誤判定とみなし無視してフォーカス維持
      if (Date.now() - openTime < 350) {
        try { editor.focus({ preventScroll: true }); } catch (_) { editor.focus(); }
        resetWrapperScroll();
        return;
      }
      finishEdit(true);
    };

    const onInput = () => {
      if (editor.scrollHeight > editor.clientHeight + 2) {
        const wrapH = stageWrapper.clientHeight || baseH;
        editor.style.height = `${((editor.scrollHeight + 8) / wrapH) * 100}%`;
      }
      resetWrapperScroll();
    };

    const onEditorPointerDown = (e) => {
      e.stopPropagation();
    };

    editor.addEventListener('keydown', onKeyDown);
    editor.addEventListener('blur', onBlur);
    editor.addEventListener('input', onInput);
    editor.addEventListener('pointerdown', onEditorPointerDown);
    editor.addEventListener('mousedown', onEditorPointerDown);
    window.addEventListener('pointerdown', onOutsidePointerDown, true);

    resetWrapperScroll();
    try { editor.focus({ preventScroll: true }); } catch (_) { editor.focus(); }
    setTimeout(() => {
      if (isFinished) return;
      try {
        editor.focus({ preventScroll: true });
        editor.select();
      } catch (_) {}
      resetWrapperScroll();
    }, 30);
  }

  hideCanvasMenu() {
    this.canvasMenu.style.display = 'none';
  }

    // --- 0. 軌跡キーフレーム制御点ドラッグ (Motion Path Keyframe Drag) ---
  startKeyframePointDrag(e, objId, kfId) {
    const obj = this.getCurrentStageObjects().find(o => o.id === objId);
    if (!obj || !obj.keyframes) return;
    const kf = obj.keyframes.find(k => k.id === kfId);
    if (!kf) return;

    this.mode = 'kf-point-drag';
    this.kfDragData = {
      objId: obj.id,
      kfId: kf.id,
      kfTime: kf.time,
      startX: kf.x,
      startY: kf.y,
      currentX: kf.x,
      currentY: kf.y,
      startClientX: e.clientX,
      startClientY: e.clientY,
      hasMoved: false
    };

    // キーフレームを選択状態にし、再生ヘッドをこのキーフレームの時刻にシーク
    (this.callbacks?.onSelectKeyframePoint || this.onSelectKeyframePoint)?.(obj.id, kf.id, kf.time);

    this.svg.style.cursor = 'grabbing';

    // ドラッグ中のゴーストプレビュー（オブジェクトの形・色をマウスに追従表示）
    this.activeGhosts = [{
      objId: obj.id,
      x: kf.x,
      y: kf.y,
      width: kf.width || 60,
      height: kf.height || 60,
      rotation: kf.rotation || 0,
      fillColor: kf.fillColor || obj.fillColor || '#ef4444',
      strokeColor: kf.strokeColor || '#ffffff',
      strokeWidth: kf.strokeWidth || 2,
      shape: kf.shape || obj.type || 'rect',
      type: obj.type,
      text: kf.text || obj.text,
      fontSize: kf.fontSize || obj.fontSize,
      imageUrl: obj.imageUrl,
      points: kf.points
    }];

    this.render();
  }

  updateKeyframePointDrag(e) {
    if (!this.kfDragData) return;
    const obj = this.getCurrentStageObjects().find(o => o.id === this.kfDragData.objId);
    if (!obj || !obj.keyframes) return;
    const kf = obj.keyframes.find(k => k.id === this.kfDragData.kfId);
    if (!kf) return;

    const currentPoint = this.getSVGPoint(e.clientX, e.clientY);
    const dist = Math.hypot(e.clientX - this.kfDragData.startClientX, e.clientY - this.kfDragData.startClientY);
    if (dist > 5) {
      this.kfDragData.hasMoved = true;
    }
    if (!this.kfDragData.hasMoved) return;

    let newX = Math.round(currentPoint.x);
    let newY = Math.round(currentPoint.y);

    if (e.shiftKey) {
      const dx = Math.abs(newX - this.kfDragData.startX);
      const dy = Math.abs(newY - this.kfDragData.startY);
      if (dx > dy) newY = this.kfDragData.startY;
      else newX = this.kfDragData.startX;
    }

    kf.x = newX;
    kf.y = newY;
    this.kfDragData.currentX = newX;
    this.kfDragData.currentY = newY;

    if (this.activeGhosts && this.activeGhosts.length > 0) {
      this.activeGhosts[0].x = newX;
      this.activeGhosts[0].y = newY;
    }

    // インスペクターの座標数値をリアルタイム同期
    const inputX = document.getElementById('prop-pos-x');
    const inputY = document.getElementById('prop-pos-y');
    if (inputX) inputX.value = newX;
    if (inputY) inputY.value = newY;

    this.render();
  }

  endKeyframePointDrag(e) {
    if (!this.kfDragData) {
      this.mode = 'none';
      return;
    }

    const { objId, kfId, startX, startY, currentX, currentY, hasMoved, startClientX, startClientY } = this.kfDragData;
    this.mode = 'none';
    this.kfDragData = null;
    this.activeGhosts = [];
    this.svg.style.cursor = 'default';

    if (hasMoved && (startX !== currentX || startY !== currentY)) {
      if (this.callbacks?.onKeyframePositionChanged) {
        this.callbacks.onKeyframePositionChanged(objId, kfId, currentX, currentY);
      }
    } else if (!hasMoved) {
      const cx = (e && Number.isFinite(e.clientX)) ? e.clientX : startClientX;
      const cy = (e && Number.isFinite(e.clientY)) ? e.clientY : startClientY;
      this.callbacks?.onKeyframePointTapped?.(objId, kfId, cx, cy);
    }
    this.render();
  }

  // --- 1. 移動 (Move: スマートガイドライン ＆ グリッド吸着対応) ---
  computeMoveSnapping(rawDx, rawDy) {
    const box = this.dragStartGroupBox;
    if (!box) return { dx: rawDx, dy: rawDy, guides: { x: null, y: null } };

    const SNAP_THRESHOLD = 9;
    const GRID_SIZE = 20;
    const sw = this.width || 800;
    const sh = this.height || 450;
    const selectedIds = this.state.selectedObjectIds || [];
    const objects = this.getCurrentStageObjects();
    const { currentTime, pathType } = this.state;

    // ターゲット収集：ステージ中央 ＋ 周囲の他オブジェクト
    const xTargets = [{ pos: sw / 2, isCenter: true }];
    const yTargets = [{ pos: sh / 2, isCenter: true }];

    objects.forEach((obj) => {
      if (!obj.visible || selectedIds.includes(obj.id)) return;
      const st = evaluateObjectAtTime(obj, currentTime, pathType);
      if (st.visible === false || (st.opacity !== undefined && st.opacity <= 0.001)) return;
      const hw = (st.width || 40) / 2;
      const hh = (st.height || 40) / 2;
      xTargets.push({ pos: st.x }, { pos: st.x - hw }, { pos: st.x + hw });
      yTargets.push({ pos: st.y }, { pos: st.y - hh }, { pos: st.y + hh });
    });

    const candCx = box.cx + rawDx;
    const candMinX = box.minX + rawDx;
    const candMaxX = box.maxX + rawDx;

    let bestDx = rawDx;
    let minDiffX = SNAP_THRESHOLD + 0.001;
    let guideX = null;

    xTargets.forEach((t) => {
      const checks = t.isCenter ? [candCx] : [candCx, candMinX, candMaxX];
      checks.forEach((anchorVal) => {
        const diff = t.pos - anchorVal;
        if (Math.abs(diff) < minDiffX) {
          minDiffX = Math.abs(diff);
          bestDx = rawDx + diff;
          guideX = t.pos;
        }
      });
    });

    const candCy = box.cy + rawDy;
    const candMinY = box.minY + rawDy;
    const candMaxY = box.maxY + rawDy;

    let bestDy = rawDy;
    let minDiffY = SNAP_THRESHOLD + 0.001;
    let guideY = null;

    yTargets.forEach((t) => {
      const checks = t.isCenter ? [candCy] : [candCy, candMinY, candMaxY];
      checks.forEach((anchorVal) => {
        const diff = t.pos - anchorVal;
        if (Math.abs(diff) < minDiffY) {
          minDiffY = Math.abs(diff);
          bestDy = rawDy + diff;
          guideY = t.pos;
        }
      });
    });

    // スマートガイド未吸着の軸に、グリッド吸着がONなら「枠の左上」を20px単位で吸着
    if (this.state.gridSnapEnabled !== false) {
      if (guideX === null) {
        const snappedMinX = Math.round((box.minX + rawDx) / GRID_SIZE) * GRID_SIZE;
        bestDx = snappedMinX - box.minX;
      }
      if (guideY === null) {
        const snappedMinY = Math.round((box.minY + rawDy) / GRID_SIZE) * GRID_SIZE;
        bestDy = snappedMinY - box.minY;
      }
    }

    return {
      dx: Math.round(bestDx * 10) / 10,
      dy: Math.round(bestDy * 10) / 10,
      guides: { x: guideX, y: guideY }
    };
  }

  startMove(e, selectedIds) {
    if (selectedIds.length === 0) return;
    this.mode = 'move';
    this.dragStartClientPos = { x: e.clientX, y: e.clientY };
    this.dragStartGroupBox = this.calculateSelectionBoundingBox();
    this.activeSnapGuides = null;
    this.isCloneDrag = !!(e.ctrlKey || e.metaKey);
    this.svg.style.cursor = this.isCloneDrag ? 'copy' : 'move';
    document.getElementById('stage-quick-bar')?.classList.add('is-dragging');

    this.dragStartPositions.clear();
    this.activeGhosts = [];

    const objects = this.getCurrentStageObjects();
    selectedIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        this.dragStartPositions.set(id, { x: state.x, y: state.y, state: { ...state } });
        this.activeGhosts.push({
          objId: id,
          x: state.x,
          y: state.y,
          width: state.width,
          height: state.height,
          rotation: state.rotation,
          fillColor: state.fillColor,
          strokeColor: state.strokeColor,
          strokeWidth: state.strokeWidth,
          shape: state.shape,
          type: obj.type,
          text: state.text,
          fontSize: state.fontSize,
          imageUrl: obj.imageUrl,
          points: state.points
        });
      }
    });

    e.preventDefault();
  }

  updateMove(e) {
    const currentPoint = this.getSVGPoint(e.clientX, e.clientY);
    const startPoint = this.getSVGPoint(this.dragStartClientPos.x, this.dragStartClientPos.y);
    let dx = currentPoint.x - startPoint.x;
    let dy = currentPoint.y - startPoint.y;

    if (e.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }

    const snapped = this.computeMoveSnapping(dx, dy);
    dx = snapped.dx;
    dy = snapped.dy;
    this.activeSnapGuides = snapped.guides;

    this.isCloneDrag = !!(e.ctrlKey || e.metaKey);
    this.svg.style.cursor = this.isCloneDrag ? 'copy' : 'move';

    this.currentDelta = { dx, dy };
    this.render();
  }

  endMove(e) {
    const delta = this.currentDelta || { dx: 0, dy: 0 };
    const dist = Math.hypot(delta.dx, delta.dy);
    const wasClone = this.isCloneDrag || (e && (e.ctrlKey || e.metaKey));
    this.currentDelta = null;
    this.dragStartGroupBox = null;
    this.activeSnapGuides = null;
    this.isCloneDrag = false;
    this.activeGhosts = [];
    this.mode = 'none';
    this.svg.style.cursor = 'default';
    document.getElementById('stage-quick-bar')?.classList.remove('is-dragging');

    if (dist > 2) {
      this.pendingDeselectId = null;
      if (wasClone && this.callbacks.onDuplicateObjects) {
        this.callbacks.onDuplicateObjects(delta.dx, delta.dy);
      } else if (this.callbacks.onObjectsMoved) {
        this.callbacks.onObjectsMoved(Array.from(this.dragStartPositions.keys()), delta.dx, delta.dy);
      }
    } else {
      // 移動距離が極小（クリックと判定）で、かつShiftクリックで解除待ちだった場合
      if (this.pendingDeselectId) {
        const newSelection = this.state.selectedObjectIds.filter(id => id !== this.pendingDeselectId);
        this.pendingDeselectId = null;
        if (this.callbacks.onSelectionChanged) {
          this.callbacks.onSelectionChanged(newSelection);
        }
      } else {
        // テキストオブジェクト専用のダブルタップ（ダブルクリック）文字編集起動
        if (this.state.selectedObjectIds.length === 1 && e) {
          const selObj = this.getCurrentStageObjects().find(o => o.id === this.state.selectedObjectIds[0]);
          if (selObj && selObj.type === SHAPE_TYPES.TEXT) {
            const nowTap = Date.now();
            const isDoubleTap = this.lastTextTap &&
              this.lastTextTap.objId === selObj.id &&
              (nowTap - this.lastTextTap.time) < 420 &&
              Math.hypot((e.clientX || 0) - this.lastTextTap.x, (e.clientY || 0) - this.lastTextTap.y) < 32;
            if (isDoubleTap) {
              this.lastTextTap = null;
              const targetEl = this.layerObjects?.querySelector(`[data-obj-id="${selObj.id}"]`);
              this.startInlineTextEdit(selObj, targetEl);
              return;
            }
            this.lastTextTap = { objId: selObj.id, time: nowTap, x: e.clientX || 0, y: e.clientY || 0 };
          } else {
            this.lastTextTap = null;
          }
        } else {
          this.lastTextTap = null;
        }
        this.render();
      }
    }
  }

  // --- 2. リサイズ (Resize: 対角・対面ハンドルを基準にしたオートシェイプ拡縮) ---
  startResize(e, handleType) {
    this.mode = 'resize';
    this.resizeHandleType = handleType;
    this.dragStartClientPos = { x: e.clientX, y: e.clientY };

    const selectedIds = this.state.selectedObjectIds;
    const objects = this.getCurrentStageObjects();
    this.resizeInitialStates.clear();
    this.currentResizeTransform = new Map();

    selectedIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        this.resizeInitialStates.set(id, { ...state });
      }
    });

    this.resizeInitialBox = this.calculateSelectionBoundingBox();
    e.preventDefault();
    e.stopPropagation();
  }

  updateResize(e) {
    if (!this.resizeInitialBox || this.resizeInitialStates.size === 0) return;

    const currentPoint = this.getSVGPoint(e.clientX, e.clientY);
    const startPoint = this.getSVGPoint(this.dragStartClientPos.x, this.dragStartClientPos.y);
    const dx = currentPoint.x - startPoint.x;
    const dy = currentPoint.y - startPoint.y;

    const selectedIds = this.state.selectedObjectIds;
    const isSingle = selectedIds.length === 1;

    this.currentResizeTransform = new Map();

    if (isSingle) {
      // 単一オブジェクト（回転している場合も考慮したローカル座標系アンカー計算）
      const objId = selectedIds[0];
      const initState = this.resizeInitialStates.get(objId);
      if (!initState) return;

      const rot = (initState.rotation || 0);
      const rad = rot * Math.PI / 180;
      const cosT = Math.cos(rad);
      const sinT = Math.sin(rad);

      // ワールド変位をオブジェクトローカル座標系へ変換
      const localDx = dx * cosT + dy * sinT;
      const localDy = -dx * sinT + dy * cosT;

      const W0 = initState.width;
      const H0 = initState.height;
      const minSize = 15;

      let newW = W0;
      let newH = H0;
      let deltaLocalX = 0;
      let deltaLocalY = 0;

      const isKeepAspect = e.shiftKey; // Shiftキーで縦横比維持（Office標準）

      switch (this.resizeHandleType) {
        case 'se': // 右下ドラッグ -> 左上が固定
          newW = Math.max(minSize, W0 + localDx);
          newH = Math.max(minSize, H0 + localDy);
          if (isKeepAspect) {
            const ratio = W0 / H0;
            if (newW / ratio > newH) newH = newW / ratio;
            else newW = newH * ratio;
          }
          deltaLocalX = (newW - W0) / 2;
          deltaLocalY = (newH - H0) / 2;
          break;

        case 'nw': // 左上ドラッグ -> 右下が固定
          newW = Math.max(minSize, W0 - localDx);
          newH = Math.max(minSize, H0 - localDy);
          if (isKeepAspect) {
            const ratio = W0 / H0;
            if (newW / ratio > newH) newH = newW / ratio;
            else newW = newH * ratio;
          }
          deltaLocalX = -(newW - W0) / 2;
          deltaLocalY = -(newH - H0) / 2;
          break;

        case 'ne': // 右上ドラッグ -> 左下が固定
          newW = Math.max(minSize, W0 + localDx);
          newH = Math.max(minSize, H0 - localDy);
          if (isKeepAspect) {
            const ratio = W0 / H0;
            if (newW / ratio > newH) newH = newW / ratio;
            else newW = newH * ratio;
          }
          deltaLocalX = (newW - W0) / 2;
          deltaLocalY = -(newH - H0) / 2;
          break;

        case 'sw': // 左下ドラッグ -> 右上が固定
          newW = Math.max(minSize, W0 - localDx);
          newH = Math.max(minSize, H0 + localDy);
          if (isKeepAspect) {
            const ratio = W0 / H0;
            if (newW / ratio > newH) newH = newW / ratio;
            else newW = newH * ratio;
          }
          deltaLocalX = -(newW - W0) / 2;
          deltaLocalY = (newH - H0) / 2;
          break;

        case 'e': // 右中央ドラッグ -> 左端が固定
          newW = Math.max(minSize, W0 + localDx);
          newH = H0;
          deltaLocalX = (newW - W0) / 2;
          deltaLocalY = 0;
          break;

        case 'w': // 左中央ドラッグ -> 右端が固定
          newW = Math.max(minSize, W0 - localDx);
          newH = H0;
          deltaLocalX = -(newW - W0) / 2;
          deltaLocalY = 0;
          break;

        case 's': // 下中央ドラッグ -> 上端が固定
          newW = W0;
          newH = Math.max(minSize, H0 + localDy);
          deltaLocalX = 0;
          deltaLocalY = (newH - H0) / 2;
          break;

        case 'n': // 上中央ドラッグ -> 下端が固定
          newW = W0;
          newH = Math.max(minSize, H0 - localDy);
          deltaLocalX = 0;
          deltaLocalY = -(newH - H0) / 2;
          break;
      }

      // ローカル中心移動量をワールド座標へ回転
      const deltaWorldX = deltaLocalX * cosT - deltaLocalY * sinT;
      const deltaWorldY = deltaLocalX * sinT + deltaLocalY * cosT;

      this.currentResizeTransform.set(objId, {
        x: initState.x + deltaWorldX,
        y: initState.y + deltaWorldY,
        width: newW,
        height: newH
      });

    } else {
      // 複数選択・グループ全体の外接枠に対する対角・対面アンカー拡縮
      const box = this.resizeInitialBox;
      const minSize = 15;
      let newBoxW = box.width;
      let newBoxH = box.height;
      let anchorX = box.minX;
      let anchorY = box.minY;

      const isKeepAspect = e.shiftKey;

      switch (this.resizeHandleType) {
        case 'se': // 右下 -> 左上固定
          anchorX = box.minX;
          anchorY = box.minY;
          newBoxW = Math.max(minSize, box.width + dx);
          newBoxH = Math.max(minSize, box.height + dy);
          if (isKeepAspect) {
            const ratio = box.width / box.height;
            if (newBoxW / ratio > newBoxH) newBoxH = newBoxW / ratio;
            else newBoxW = newBoxH * ratio;
          }
          break;

        case 'nw': // 左上 -> 右下固定
          anchorX = box.maxX;
          anchorY = box.maxY;
          newBoxW = Math.max(minSize, box.width - dx);
          newBoxH = Math.max(minSize, box.height - dy);
          if (isKeepAspect) {
            const ratio = box.width / box.height;
            if (newBoxW / ratio > newBoxH) newBoxH = newBoxW / ratio;
            else newBoxW = newBoxH * ratio;
          }
          break;

        case 'ne': // 右上 -> 左下固定
          anchorX = box.minX;
          anchorY = box.maxY;
          newBoxW = Math.max(minSize, box.width + dx);
          newBoxH = Math.max(minSize, box.height - dy);
          if (isKeepAspect) {
            const ratio = box.width / box.height;
            if (newBoxW / ratio > newBoxH) newBoxH = newBoxW / ratio;
            else newBoxW = newBoxH * ratio;
          }
          break;

        case 'sw': // 左下 -> 右上固定
          anchorX = box.maxX;
          anchorY = box.minY;
          newBoxW = Math.max(minSize, box.width - dx);
          newBoxH = Math.max(minSize, box.height + dy);
          if (isKeepAspect) {
            const ratio = box.width / box.height;
            if (newBoxW / ratio > newBoxH) newBoxH = newBoxW / ratio;
            else newBoxW = newBoxH * ratio;
          }
          break;

        case 'e': // 右中央 -> 左端固定
          anchorX = box.minX;
          anchorY = null;
          newBoxW = Math.max(minSize, box.width + dx);
          newBoxH = box.height;
          break;

        case 'w': // 左中央 -> 右端固定
          anchorX = box.maxX;
          anchorY = null;
          newBoxW = Math.max(minSize, box.width - dx);
          newBoxH = box.height;
          break;

        case 's': // 下中央 -> 上端固定
          anchorX = null;
          anchorY = box.minY;
          newBoxW = box.width;
          newBoxH = Math.max(minSize, box.height + dy);
          break;

        case 'n': // 上中央 -> 下端固定
          anchorX = null;
          anchorY = box.maxY;
          newBoxW = box.width;
          newBoxH = Math.max(minSize, box.height - dy);
          break;
      }

      const scaleX = newBoxW / box.width;
      const scaleY = newBoxH / box.height;

      this.resizeInitialStates.forEach((initState, id) => {
        let newX = initState.x;
        let newY = initState.y;
        let newW = Math.max(minSize, initState.width * scaleX);
        let newH = Math.max(minSize, initState.height * scaleY);

        if (anchorX !== null) {
          newX = anchorX + (initState.x - anchorX) * scaleX;
        }
        if (anchorY !== null) {
          newY = anchorY + (initState.y - anchorY) * scaleY;
        }

        this.currentResizeTransform.set(id, {
          x: newX,
          y: newY,
          width: newW,
          height: newH
        });
      });
    }

    this.render();
  }

  endResize(e) {
    if (this.currentResizeTransform && this.currentResizeTransform.size > 0 && this.callbacks.onObjectsResized) {
      this.callbacks.onObjectsResized(this.currentResizeTransform);
    }
    this.currentResizeTransform = null;
    this.resizeInitialStates.clear();
    this.resizeInitialBox = null;
    this.mode = 'none';
    this.render();
  }

  // --- 3. アンテナ回転 (Rotate: グループ公転＋自転対応) ---
  startRotate(e) {
    this.mode = 'rotate';
    const box = this.calculateSelectionBoundingBox();
    if (!box) return;

    this.rotateCenter = { x: box.cx, y: box.cy };
    const pt = this.getSVGPoint(e.clientX, e.clientY);
    this.rotateStartAngle = Math.atan2(pt.y - this.rotateCenter.y, pt.x - this.rotateCenter.x);

    this.rotateInitialStates = new Map();
    const objects = this.getCurrentStageObjects();
    this.state.selectedObjectIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        this.rotateInitialStates.set(id, {
          x: state.x,
          y: state.y,
          rotation: state.rotation || 0
        });
      }
    });

    e.preventDefault();
    e.stopPropagation();
  }

  updateRotate(e) {
    if (!this.rotateCenter) return;
    const pt = this.getSVGPoint(e.clientX, e.clientY);
    const curAngle = Math.atan2(pt.y - this.rotateCenter.y, pt.x - this.rotateCenter.x);
    let deltaRad = curAngle - this.rotateStartAngle;
    let deltaDeg = Math.round((deltaRad * 180) / Math.PI);

    // Shiftキーで15度スナップ
    if (e.shiftKey) {
      deltaDeg = Math.round(deltaDeg / 15) * 15;
    }

    this.currentRotateDeltaDeg = deltaDeg;
    this.render();
  }

  endRotate(e) {
    if (this.currentRotateDeltaDeg !== undefined && this.callbacks.onObjectsRotated) {
      this.callbacks.onObjectsRotated(this.state.selectedObjectIds, this.currentRotateDeltaDeg, this.rotateCenter);
    }
    this.currentRotateDeltaDeg = 0;
    this.rotateCenter = null;
    this.rotateInitialStates = new Map();
    this.mode = 'none';
    this.render();
  }

  // --- 4. ラバーバンド範囲選択 ---
  startRubberBand(e) {
    this.mode = 'rubberband';
    this.rubberBandStart = this.getSVGPoint(e.clientX, e.clientY);
    this.rubberBandRect.setAttribute('x', this.rubberBandStart.x);
    this.rubberBandRect.setAttribute('y', this.rubberBandStart.y);
    this.rubberBandRect.setAttribute('width', 0);
    this.rubberBandRect.setAttribute('height', 0);
    this.rubberBandRect.style.display = 'block';
  }

  updateRubberBand(e) {
    const pt = this.getSVGPoint(e.clientX, e.clientY);
    const x = Math.min(this.rubberBandStart.x, pt.x);
    const y = Math.min(this.rubberBandStart.y, pt.y);
    const w = Math.abs(pt.x - this.rubberBandStart.x);
    const h = Math.abs(pt.y - this.rubberBandStart.y);
    this.rubberBandRect.setAttribute('x', x);
    this.rubberBandRect.setAttribute('y', y);
    this.rubberBandRect.setAttribute('width', w);
    this.rubberBandRect.setAttribute('height', h);
  }

  endRubberBand(e) {
    this.rubberBandRect.style.display = 'none';
    const pt = this.getSVGPoint(e.clientX, e.clientY);
    const rx1 = Math.min(this.rubberBandStart.x, pt.x);
    const ry1 = Math.min(this.rubberBandStart.y, pt.y);
    const rx2 = Math.max(this.rubberBandStart.x, pt.x);
    const ry2 = Math.max(this.rubberBandStart.y, pt.y);

    if (rx2 - rx1 > 5 && ry2 - ry1 > 5) {
      const objects = this.getCurrentStageObjects();
      const hits = [];
      objects.forEach(obj => {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        const halfW = state.width / 2;
        const halfH = state.height / 2;
        if (state.x + halfW >= rx1 && state.x - halfW <= rx2 &&
            state.y + halfH >= ry1 && state.y - halfH <= ry2) {
          hits.push(obj.id);
        }
      });
      if (this.callbacks.onSelectionChanged) {
        this.callbacks.onSelectionChanged(hits);
      }
    }
  }

  // 選択中オブジェクト（またはグループ）全体のバウンディングボックスを計算
  calculateSelectionBoundingBox() {
    const selectedIds = this.state.selectedObjectIds;
    if (selectedIds.length === 0) return null;

    const objects = this.getCurrentStageObjects();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    selectedIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        let state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        if (state.visible === false || (state.opacity !== undefined && state.opacity <= 0.001)) {
          return; // 登場前または消去後のオブジェクトはステージ選択枠を描画しない
        }
        if (this.mode === 'resize' && this.currentResizeTransform?.has(id)) {
          const trans = this.currentResizeTransform.get(id);
          state = { ...state, ...trans };
        }
        const halfW = state.width / 2;
        const halfH = state.height / 2;
        minX = Math.min(minX, state.x - halfW);
        maxX = Math.max(maxX, state.x + halfW);
        minY = Math.min(minY, state.y - halfH);
        maxY = Math.max(maxY, state.y + halfH);
      }
    });

    if (minX === Infinity) return null;

    const w = maxX - minX;
    const h = maxY - minY;
    return {
      minX, minY, maxX, maxY,
      width: w,
      height: h,
      cx: minX + w / 2,
      cy: minY + h / 2
    };
  }

  setDimensions(width, height) {
    this.width = width;
    this.height = height;
    if (this.svg) {
      this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    }
    if (this.bgRect) {
      this.bgRect.setAttribute('width', width);
      this.bgRect.setAttribute('height', height);
    }
    if (this.bgGrid) {
      this.bgGrid.setAttribute('width', width);
      this.bgGrid.setAttribute('height', height);
    }
    if (this.bgImage) {
      this.bgImage.setAttribute('width', width);
      this.bgImage.setAttribute('height', height);
    }
    this.updateStageLayout();
    this.render();
  }

  // --- 再描画 ---
  render() {
    const stage = this.getCurrentStage();
    const objects = this.getCurrentStageObjects();
    const { currentTime, selectedObjectIds, onionSkinEnabled, motionPathEnabled, pathType } = this.state;

    // 0. 背景の更新（色または画像）と解像度・アスペクト比の動的反映
    if (stage) {
      const sw = stage.width || 800;
      const sh = stage.height || 450;
      if (this.width !== sw || this.height !== sh) {
        this.width = sw;
        this.height = sh;
        this.svg.setAttribute('viewBox', `0 0 ${sw} ${sh}`);
        this.bgRect.setAttribute('width', sw);
        this.bgRect.setAttribute('height', sh);
        if (this.bgGrid) {
          this.bgGrid.setAttribute('width', sw);
          this.bgGrid.setAttribute('height', sh);
        }
        this.updateStageLayout();
      }
      if (this.bgGrid) {
        this.bgGrid.style.opacity = this.state.gridSnapEnabled !== false ? '1' : '0.32';
      }
      this.bgRect.setAttribute('fill', stage.backgroundColor || '#ffffff');
      if (stage.backgroundImage) {
        this.bgImage.setAttribute('href', stage.backgroundImage);
        this.bgImage.setAttribute('width', sw);
        this.bgImage.setAttribute('height', sh);
        this.bgImage.style.display = 'block';
      } else {
        this.bgImage.style.display = 'none';
      }
    }

    if (this.emptyHint) {
      this.emptyHint.style.display = objects.length === 0 ? 'flex' : 'none';
    }

    this.layerMotion.innerHTML = '';
    this.layerGhost.innerHTML = '';
    this.layerObjects.innerHTML = '';
    this.layerSelection.innerHTML = '';
    this.layerDrag.innerHTML = '';

    const delta = this.currentDelta || { dx: 0, dy: 0 };
        const rotateDeg = this.currentRotateDeltaDeg || 0;

    // 1. モーションパス
    if (motionPathEnabled) {
      selectedObjectIds.forEach(id => {
        const obj = objects.find(o => o.id === id);
        if (obj && obj.keyframes.length > 1) {
          this.renderMotionPath(obj, pathType);
        }
      });
    }

    // 2. オニオンスキン / ゴースト
    if (onionSkinEnabled) {
      const isDragging = this.mode === 'move' && this.activeGhosts.length > 0 && Math.hypot(delta.dx, delta.dy) > 3;
      if (isDragging) {
        const isMulti = this.activeGhosts.length > 1;
        // 個々の図形をゴースト描画（複数選択時は個別のテキストタグは非表示にしてスッキリ！）
        this.activeGhosts.forEach(g => {
          this.drawGhostInstance(this.layerGhost, g, isMulti ? null : '移動元', true);
        });

        // 複数選択・グループ移動時は、グループ全体に対して代表の「移動元」バッジを1つだけ表示
        if (isMulti) {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          this.activeGhosts.forEach(g => {
            const hw = g.width / 2;
            const hh = g.height / 2;
            minX = Math.min(minX, g.x - hw);
            maxX = Math.max(maxX, g.x + hw);
            minY = Math.min(minY, g.y - hh);
            maxY = Math.max(maxY, g.y + hh);
          });
          const sampleObj = objects.find(o => selectedObjectIds.includes(o.id) && o.groupId);
          const isSameGroup = sampleObj && selectedObjectIds.every(id => {
            const o = objects.find(x => x.id === id);
            return o && o.groupId === sampleObj.groupId;
          });
          const groupLabel = isSameGroup ? `${sampleObj.groupName} (移動元)` : `移動元 (${this.activeGhosts.length}個)`;
          this.drawGroupGhostBadge(this.layerGhost, (minX + maxX) / 2, minY - 10, groupLabel);
        }
      } else {
        selectedObjectIds.forEach(id => {
          const obj = objects.find(o => o.id === id);
          if (obj) this.renderStaticGhost(obj);
        });
      }
    }

    // 3. 各オブジェクト本体の描画 (最背面から最前面の順でSVGに追加)
    const renderOrder = [...objects].reverse();
    renderOrder.forEach(obj => {
      if (!obj.visible) return;
      let state = evaluateObjectAtTime(obj, currentTime, pathType);

      // 移動中
      if (this.mode === 'move' && selectedObjectIds.includes(obj.id)) {
        if (this.isCloneDrag) {
          // クローン元（オリジナル）を元の位置に薄く残して表示
          this.renderObject(obj, { ...state, opacity: (state.opacity || 1) * 0.7 });
          state.x += delta.dx;
          state.y += delta.dy;
        } else {
          state.x += delta.dx;
          state.y += delta.dy;
        }
      }
      // リサイズ中 (対角・対面アンカー拡縮をプレビューに反映)
      if (this.mode === 'resize' && this.currentResizeTransform?.has(obj.id)) {
        const trans = this.currentResizeTransform.get(obj.id);
        state.x = trans.x;
        state.y = trans.y;
        state.width = trans.width;
        state.height = trans.height;
      }
      // 回転中 (グループ公転＋自転対応)
      if (this.mode === 'rotate' && selectedObjectIds.includes(obj.id)) {
        if (this.rotateCenter && this.rotateInitialStates?.has(obj.id)) {
          const init = this.rotateInitialStates.get(obj.id);
          const rad = (rotateDeg * Math.PI) / 180;
          const dx = init.x - this.rotateCenter.x;
          const dy = init.y - this.rotateCenter.y;
          state.x = this.rotateCenter.x + dx * Math.cos(rad) - dy * Math.sin(rad);
          state.y = this.rotateCenter.y + dx * Math.sin(rad) + dy * Math.cos(rad);
          state.rotation = ((init.rotation || 0) + rotateDeg) % 360;
        } else {
          state.rotation = ((state.rotation || 0) + rotateDeg) % 360;
        }
      }

      this.renderObject(obj, state);
    });

    // 4. 選択枠 ＆ ハンドルの描画（グループ化対応でスッキリ！）
    this.renderUnifiedSelectionBox();

    // 5. ドラッグフィードバック（移動線や回転角度バッジ）
    if (this.mode === 'move' && this.activeGhosts.length > 0) {
      const isMulti = this.activeGhosts.length > 1;

      if (isMulti) {
        // 複数・グループ選択時は、グループ全体の中央から1本だけ代表の矢印線を描画！
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        this.activeGhosts.forEach(g => {
          minX = Math.min(minX, g.x);
          maxX = Math.max(maxX, g.x);
          minY = Math.min(minY, g.y);
          maxY = Math.max(maxY, g.y);
        });
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const dist = Math.hypot(delta.dx, delta.dy);

        if (dist > 4) {
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', cx);
          line.setAttribute('y1', cy);
          line.setAttribute('x2', cx + delta.dx);
          line.setAttribute('y2', cy + delta.dy);
          line.setAttribute('stroke', this.isCloneDrag ? '#a855f7' : '#60a5fa');
          line.setAttribute('stroke-width', '2.5');
          line.setAttribute('stroke-dasharray', '5,4');
          line.setAttribute('marker-end', 'url(#ghost-arrow)');
          this.layerDrag.appendChild(line);

          if (this.isCloneDrag) {
            const badge = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            badge.setAttribute('x', cx + delta.dx);
            badge.setAttribute('y', cy + delta.dy - 16);
            badge.setAttribute('fill', '#c084fc');
            badge.setAttribute('font-size', '11');
            badge.setAttribute('font-weight', 'bold');
            badge.setAttribute('text-anchor', 'middle');
            const sampleCloneObj = objects.find(o => selectedObjectIds.includes(o.id) && o.groupId);
            const isSameCloneGroup = sampleCloneObj && selectedObjectIds.every(id => {
              const o = objects.find(x => x.id === id);
              return o && o.groupId === sampleCloneObj.groupId;
            });
            badge.textContent = `+ 複製中 (${isSameCloneGroup ? sampleCloneObj.groupName : this.activeGhosts.length + '個'})`;
            this.layerDrag.appendChild(badge);
          }
        }
      } else {
        // 単一オブジェクト移動時はそのオブジェクトの矢印線を描画
        this.activeGhosts.forEach(g => {
          const x1 = g.x;
          const y1 = g.y;
          const x2 = g.x + delta.dx;
          const y2 = g.y + delta.dy;
          const dist = Math.hypot(delta.dx, delta.dy);

          if (dist > 4) {
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            line.setAttribute('x1', x1);
            line.setAttribute('y1', y1);
            line.setAttribute('x2', x2);
            line.setAttribute('y2', y2);
            line.setAttribute('stroke', this.isCloneDrag ? '#a855f7' : '#60a5fa');
            line.setAttribute('stroke-width', '2');
            line.setAttribute('stroke-dasharray', '4,4');
            line.setAttribute('marker-end', 'url(#ghost-arrow)');
            this.layerDrag.appendChild(line);

            if (this.isCloneDrag) {
              const badge = document.createElementNS('http://www.w3.org/2000/svg', 'text');
              badge.setAttribute('x', x2);
              badge.setAttribute('y', y2 - 12);
              badge.setAttribute('fill', '#c084fc');
              badge.setAttribute('font-size', '10');
              badge.setAttribute('font-weight', 'bold');
              badge.setAttribute('text-anchor', 'middle');
              badge.textContent = '+ 複製中';
              this.layerDrag.appendChild(badge);
            }
          }
        });
      }
    } else if (this.mode === 'rotate' && this.rotateCenter) {
      // 回転中の角度ビジュアル表示！
      const badge = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      badge.setAttribute('transform', `translate(${this.rotateCenter.x}, ${this.rotateCenter.y - 45})`);

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', '-40');
      rect.setAttribute('y', '-14');
      rect.setAttribute('width', '80');
      rect.setAttribute('height', '24');
      rect.setAttribute('rx', '5');
      rect.setAttribute('fill', 'rgba(15, 23, 42, 0.95)');
      rect.setAttribute('stroke', '#38bdf8');
      rect.setAttribute('stroke-width', '1.5');
      badge.appendChild(rect);

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', '0');
      text.setAttribute('y', '3');
      text.setAttribute('fill', '#38bdf8');
      text.setAttribute('font-size', '12');
      text.setAttribute('font-weight', 'bold');
      text.setAttribute('text-anchor', 'middle');
      text.textContent = `⟳ ${Math.round(rotateDeg)}°`;
      badge.appendChild(text);

      this.layerDrag.appendChild(badge);
    }

    // 6. スマートガイドライン（薄い赤色の点線：中央または周囲オブジェクトとの位置合わせ）
    if (this.mode === 'move' && this.activeSnapGuides) {
      const { x: gx, y: gy } = this.activeSnapGuides;
      if (gx !== null && gx !== undefined) {
        const lineX = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        lineX.setAttribute('x1', gx);
        lineX.setAttribute('y1', 0);
        lineX.setAttribute('x2', gx);
        lineX.setAttribute('y2', this.height);
        lineX.setAttribute('stroke', 'rgba(239, 68, 68, 0.72)');
        lineX.setAttribute('stroke-width', '1.5');
        lineX.setAttribute('stroke-dasharray', '5,4');
        this.layerDrag.appendChild(lineX);
      }
      if (gy !== null && gy !== undefined) {
        const lineY = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        lineY.setAttribute('x1', 0);
        lineY.setAttribute('y1', gy);
        lineY.setAttribute('x2', this.width);
        lineY.setAttribute('y2', gy);
        lineY.setAttribute('stroke', 'rgba(239, 68, 68, 0.72)');
        lineY.setAttribute('stroke-width', '1.5');
        lineY.setAttribute('stroke-dasharray', '5,4');
        this.layerDrag.appendChild(lineY);
      }
    }

    this.updateQuickBarPosition();

    // 7. パスライン描画プレビュー（直線 / ベジェ曲線 / フリーハンド）
    if (this.isDrawingMotionPath && this.pathDrawPoints && this.pathDrawPoints.length >= 1) {
      const pts = this.pathDrawPoints;
      if (this.pathDrawMode === 'bezier' && pts.length >= 2) {
        let pathD = `M ${pts[0].x} ${pts[0].y}`;
        if (pts.length === 2) {
          pathD += ` L ${pts[1].x} ${pts[1].y}`;
        } else {
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = i > 0 ? pts[i - 1] : { x: 2 * pts[i].x - pts[i + 1].x, y: 2 * pts[i].y - pts[i + 1].y };
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const p3 = i + 2 < pts.length ? pts[i + 2] : { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
            const steps = 16;
            for (let s = 1; s <= steps; s++) {
              const t = s / steps;
              const cx = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
              const cy = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
              pathD += ` L ${cx} ${cy}`;
            }
          }
        }
        const curveEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        curveEl.setAttribute('d', pathD);
        curveEl.setAttribute('fill', 'none');
        curveEl.setAttribute('stroke', '#8b5cf6');
        curveEl.setAttribute('stroke-width', '3.5');
        curveEl.setAttribute('stroke-linecap', 'round');
        curveEl.setAttribute('stroke-dasharray', '6,4');
        this.layerDrag.appendChild(curveEl);
      } else if (pts.length >= 2) {
        const ptsAttr = pts.map(p => `${p.x},${p.y}`).join(' ');
        const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        poly.setAttribute('points', ptsAttr);
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', '#2563eb');
        poly.setAttribute('stroke-width', '3.5');
        poly.setAttribute('stroke-linecap', 'round');
        poly.setAttribute('stroke-linejoin', 'round');
        if (this.pathDrawMode !== 'line') poly.setAttribute('stroke-dasharray', '6,4');
        this.layerDrag.appendChild(poly);
      }

      const drawDots = (this.pathDrawMode === 'bezier') ? pts : [pts[0], pts[pts.length - 1]];
      drawDots.forEach((p, idx) => {
        if (!p) return;
        const isFirst = idx === 0;
        const isLast = idx === drawDots.length - 1 && drawDots.length > 1;
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', p.x);
        dot.setAttribute('cy', p.y);
        dot.setAttribute('r', this.pathDrawMode === 'bezier' ? '8' : '6');
        dot.setAttribute('fill', isFirst ? '#16a34a' : (isLast ? '#ef4444' : '#f59e0b'));
        dot.setAttribute('stroke', '#ffffff');
        dot.setAttribute('stroke-width', '2');
        this.layerDrag.appendChild(dot);
      });
    }
  }

  _snapLineEndpoint(p0, p1) {
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return p1;
    const angle = Math.atan2(dy, dx);
    const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    return {
      x: Math.round(p0.x + Math.cos(snapped) * dist),
      y: Math.round(p0.y + Math.sin(snapped) * dist)
    };
  }

  setPathDrawMode(mode) {
    if (mode !== 'line' && mode !== 'bezier' && mode !== 'freehand') return;
    this.pathDrawMode = mode;
    this.isPathPointerDown = false;
    this.pathDragPointIdx = -1;
    this.pathDrawPoints = [];
    this.updatePathDrawBannerUI();
    this.render();
  }

  updatePathDrawBannerUI() {
    const hintEl = document.getElementById('path-draw-hint');
    const undoBtn = document.getElementById('btn-path-undo-pt');
    const commitBtn = document.getElementById('btn-path-commit');
    document.querySelectorAll('#stage-path-draw-banner [data-path-draw-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-path-draw-mode') === this.pathDrawMode);
    });
    if (hintEl) {
      if (this.pathDrawMode === 'line') {
        hintEl.textContent = '始点から終点までドラッグして真っ直ぐ引いてね';
      } else if (this.pathDrawMode === 'bezier') {
        const cnt = this.pathDrawPoints.length;
        hintEl.textContent = cnt < 2
          ? `通る点をタップ (${cnt}点) → 2点以上で「✅ 決定」`
          : `${cnt}点をなめらか曲線でつなぎます（ドラッグで調整可）`;
      } else {
        hintEl.textContent = '始点から終点まで指やマウスでなぞってね（手ブレ自動補正）';
      }
    }
    if (undoBtn) {
      undoBtn.style.display = (this.pathDrawMode === 'bezier' && this.pathDrawPoints.length > 0) ? 'inline-flex' : 'none';
    }
    if (commitBtn) {
      commitBtn.style.display = (this.pathDrawMode === 'bezier') ? 'inline-flex' : 'none';
      commitBtn.disabled = this.pathDrawPoints.length < 2;
    }
  }

  undoLastPathPoint() {
    if (!this.isDrawingMotionPath || this.pathDrawMode !== 'bezier' || this.pathDrawPoints.length === 0) return;
    this.pathDrawPoints.pop();
    this.updatePathDrawBannerUI();
    this.render();
  }

  getPathDrawTiming() {
    const startSel = document.getElementById('path-draw-start-select');
    const durSel = document.getElementById('path-draw-dur-select');
    return {
      startMode: startSel?.value === 'current' ? 'current' : 'zero',
      durMode: durSel?.value || 'end'
    };
  }

  _finishPathDraw(mode, drawnPts) {
    const targetId = this.pathDrawTargetId;
    const timing = this.getPathDrawTiming();
    this.cancelPathDrawMode();
    this.callbacks?.onMotionPathDrawn?.(targetId, drawnPts, mode, timing);
  }

  commitPathDraw() {
    if (!this.isDrawingMotionPath || this.pathDrawPoints.length < 2) return;
    this._finishPathDraw(this.pathDrawMode, [...this.pathDrawPoints]);
  }

  startPathDrawMode(objId) {
    if (!objId) return;
    this.isDrawingMotionPath = true;
    this.isPathPointerDown = false;
    this.pathDragPointIdx = -1;
    this.pathDrawTargetId = objId;
    this.pathDrawPoints = [];
    this.mode = 'none';
    this.container?.classList.add('stage-drawing-path');

    const startSel = document.getElementById('path-draw-start-select');
    if (startSel) {
      const stageObj = (this.state.stages || []).find(s => s.id === this.state.currentStageId);
      const dur = Math.max(0.5, stageObj?.duration || 5.0);
      const curT = Math.max(0, Math.round((this.state.currentTime || 0) * 20) / 20);
      const curOpt = startSel.querySelector('option[value="current"]');
      const canStartCurrent = curT >= 0.05 && curT < dur - 0.15;
      if (curOpt) {
        curOpt.textContent = `今の時間 (${curT.toFixed(1)}秒) から`;
        curOpt.disabled = curT >= dur - 0.15;
      }
      startSel.value = canStartCurrent ? 'current' : 'zero';
    }

    const banner = document.getElementById('stage-path-draw-banner');
    if (banner) banner.style.display = 'flex';
    this.updatePathDrawBannerUI();
    this.render();
  }

  cancelPathDrawMode() {
    this.isDrawingMotionPath = false;
    this.isPathPointerDown = false;
    this.pathDragPointIdx = -1;
    this.pathDrawTargetId = null;
    this.pathDrawPoints = [];
    this.container?.classList.remove('stage-drawing-path');
    const banner = document.getElementById('stage-path-draw-banner');
    if (banner) banner.style.display = 'none';
    this.render();
  }

  // 選択中オブジェクトの「真下」にサブメニュー（#stage-quick-bar）を配置
  updateQuickBarPosition() {
    const quickBar = document.getElementById('stage-quick-bar');
    if (!quickBar || !this.svg) return;
    if (this.state.selectedObjectIds.length === 0 || this.state.isPlaying) return;

    const wrap = this.container?.closest('.stage-viewport-wrap');
    if (!wrap) return;

    const box = this.calculateSelectionBoundingBox();
    if (!box) return;

    const wrapRect = wrap.getBoundingClientRect();
    const svgRect = this.svg.getBoundingClientRect();
    if (wrapRect.width <= 0 || svgRect.width <= 0) return;

    const scaleX = svgRect.width / (this.width || 800);
    const scaleY = svgRect.height / (this.height || 450);

    const moveDx = this.mode === 'move' ? (this.currentDelta?.dx || 0) : 0;
    const moveDy = this.mode === 'move' ? (this.currentDelta?.dy || 0) : 0;

    const objCenterX = svgRect.left - wrapRect.left + (box.cx + moveDx) * scaleX;
    const objTopY = svgRect.top - wrapRect.top + (box.minY + moveDy) * scaleY;
    const objBottomY = svgRect.top - wrapRect.top + (box.maxY + moveDy) * scaleY;

    const barW = quickBar.offsetWidth || 260;
    const barH = quickBar.offsetHeight || 36;

    const clampedLeft = Math.max(8, Math.min(wrapRect.width - barW - 8, objCenterX - barW / 2));

    // 原則オブジェクトの真下に配置（画面下端のツールバーに重なるときだけ上側へ回避）
    const bottomReserve = 52;
    let topPos = objBottomY + 14;
    if (topPos + barH > wrapRect.height - bottomReserve) {
      const aboveTop = objTopY - barH - 28;
      if (aboveTop >= 8) {
        topPos = aboveTop;
      } else {
        topPos = Math.max(8, wrapRect.height - barH - bottomReserve);
      }
    }

    quickBar.style.left = `${Math.round(clampedLeft)}px`;
    quickBar.style.top = `${Math.round(topPos)}px`;
    quickBar.style.transform = 'none';
  }

  // 統合された選択枠 ＆ アンテナ回転ハンドル ＆ 拡縮ハンドル
  renderUnifiedSelectionBox() {
    const selectedIds = this.state.selectedObjectIds;
    if (selectedIds.length === 0) return;

    const objects = this.getCurrentStageObjects();
    const box = this.calculateSelectionBoundingBox();
    if (!box) return;

    const isGroup = selectedIds.length > 1;
    const g = this.layerSelection;

    // 単一オブジェクトの場合はオブジェクトの回転角を適用
    let rot = 0;
    if (!isGroup) {
      const obj = objects.find(o => o.id === selectedIds[0]);
      if (obj) {
        const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
        rot = (state.rotation || 0) + (this.currentRotateDeltaDeg || 0);
      }
    }

    const groupEl = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const moveDx = (this.mode === 'move' ? (this.currentDelta?.dx || 0) : 0);
    const moveDy = (this.mode === 'move' ? (this.currentDelta?.dy || 0) : 0);
    groupEl.setAttribute('transform', `translate(${box.cx + moveDx}, ${box.cy + moveDy}) rotate(${rot})`);

    const halfW = box.width / 2 + 6;
    const halfH = box.height / 2 + 6;

    // 1. 外接矩形（グループなら紫、単一ならシアン）
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', -halfW);
    rect.setAttribute('y', -halfH);
    rect.setAttribute('width', halfW * 2);
    rect.setAttribute('height', halfH * 2);
    rect.setAttribute('fill', 'none');
    rect.setAttribute('stroke', isGroup ? '#a855f7' : '#38bdf8');
    rect.setAttribute('stroke-width', '1.5');
    rect.setAttribute('stroke-dasharray', '4,3');
    rect.setAttribute('pointer-events', 'stroke');
    rect.setAttribute('data-selection-box', 'true');
    rect.style.cursor = 'move';
    groupEl.appendChild(rect);

    // グループまたは複数選択時は、枠上部にタイトルバッジを表示（例: 📁 グループ 1）
    if (isGroup) {
      const sampleObj = objects.find(o => selectedIds.includes(o.id) && o.groupId);
      const isSameGroup = sampleObj && selectedIds.every(id => {
        const o = objects.find(x => x.id === id);
        return o && o.groupId === sampleObj.groupId;
      });
      const label = isSameGroup ? `📁 ${sampleObj.groupName}` : `⧉ 複数選択 (${selectedIds.length}個)`;

      const badgeG = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      badgeG.setAttribute('class', 'selection-group-badge');
      badgeG.setAttribute('pointer-events', 'none');
      const badgeW = Math.max(76, label.length * 9.5 + 24);
      const badgeH = 20;
      // アンテナ（中央）や回転ノブと重ならないよう、選択枠の左上にスマート配置
      const badgeX = -halfW;
      const badgeY = -halfH - 26;

      const badgeRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      badgeRect.setAttribute('x', badgeX);
      badgeRect.setAttribute('y', badgeY);
      badgeRect.setAttribute('width', badgeW);
      badgeRect.setAttribute('height', badgeH);
      badgeRect.setAttribute('rx', '4');
      badgeRect.setAttribute('fill', isSameGroup ? 'rgba(88, 28, 135, 0.95)' : 'rgba(30, 41, 59, 0.95)');
      badgeRect.setAttribute('stroke', isSameGroup ? '#c084fc' : '#38bdf8');
      badgeRect.setAttribute('stroke-width', '1.2');
      badgeG.appendChild(badgeRect);

      const badgeText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      badgeText.setAttribute('x', badgeX + badgeW / 2);
      badgeText.setAttribute('y', badgeY + 14);
      badgeText.setAttribute('fill', isSameGroup ? '#f3e8ff' : '#bae6fd');
      badgeText.setAttribute('font-size', '11');
      badgeText.setAttribute('font-weight', 'bold');
      badgeText.setAttribute('text-anchor', 'middle');
      badgeText.setAttribute('font-family', 'sans-serif');
      badgeText.textContent = label;
      badgeG.appendChild(badgeText);

      groupEl.appendChild(badgeG);
    }

    // Ctrlキー複製ドラッグ中の「＋」マークバッジをオブジェクト右上に表示
    if (this.mode === 'move' && this.isCloneDrag) {
      const plusBadgeGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      plusBadgeGroup.setAttribute('class', 'clone-plus-badge');

      const bx = halfW + 4;
      const by = -halfH - 4;

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', bx);
      circle.setAttribute('cy', by);
      circle.setAttribute('r', '11');
      circle.setAttribute('fill', '#10b981'); // 鮮やかなエメラルドグリーン
      circle.setAttribute('stroke', '#ffffff');
      circle.setAttribute('stroke-width', '2');
      circle.style.filter = 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))';
      plusBadgeGroup.appendChild(circle);

      const plusText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      plusText.setAttribute('x', bx);
      plusText.setAttribute('y', by + 4.5);
      plusText.setAttribute('fill', '#ffffff');
      plusText.setAttribute('font-size', '15');
      plusText.setAttribute('font-weight', '900');
      plusText.setAttribute('text-anchor', 'middle');
      plusText.setAttribute('font-family', 'sans-serif');
      plusText.textContent = '+';
      plusBadgeGroup.appendChild(plusText);

      groupEl.appendChild(plusBadgeGroup);
    }

    // 2. アンテナ回転ハンドル（上辺中央から上へ伸びる線と●）
    const antennaStem = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    antennaStem.setAttribute('x1', 0);
    antennaStem.setAttribute('y1', -halfH);
    antennaStem.setAttribute('x2', 0);
    antennaStem.setAttribute('y2', -halfH - 24);
    antennaStem.setAttribute('stroke', isGroup ? '#a855f7' : '#38bdf8');
    antennaStem.setAttribute('stroke-width', '1.5');
    groupEl.appendChild(antennaStem);

    // 回転ハンドル円（●）＋ タッチ用拡大ヒットエリア
    const rotateHit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    rotateHit.setAttribute('cx', 0);
    rotateHit.setAttribute('cy', -halfH - 24);
    rotateHit.setAttribute('r', '18');
    rotateHit.setAttribute('fill', 'transparent');
    rotateHit.setAttribute('data-rotate-handle', 'true');
    rotateHit.style.cursor = 'grab';
    groupEl.appendChild(rotateHit);

    const rotateKnob = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    rotateKnob.setAttribute('cx', 0);
    rotateKnob.setAttribute('cy', -halfH - 24);
    rotateKnob.setAttribute('r', '7');
    rotateKnob.setAttribute('fill', '#0f172a');
    rotateKnob.setAttribute('stroke', isGroup ? '#c084fc' : '#38bdf8');
    rotateKnob.setAttribute('stroke-width', '2');
    rotateKnob.setAttribute('data-rotate-handle', 'true');
    rotateKnob.style.cursor = 'grab';
    groupEl.appendChild(rotateKnob);

    // 3. リサイズハンドル（四隅 ＆ 四辺中央 ＋ タッチ用透明ヒット領域）
    const handles = [
      { type: 'nw', x: -halfW, y: -halfH, cursor: 'nwse-resize' },
      { type: 'ne', x: halfW, y: -halfH, cursor: 'nesw-resize' },
      { type: 'se', x: halfW, y: halfH, cursor: 'nwse-resize' },
      { type: 'sw', x: -halfW, y: halfH, cursor: 'nesw-resize' },
      { type: 'n', x: 0, y: -halfH, cursor: 'ns-resize' },
      { type: 's', x: 0, y: halfH, cursor: 'ns-resize' },
      { type: 'w', x: -halfW, y: 0, cursor: 'ew-resize' },
      { type: 'e', x: halfW, y: 0, cursor: 'ew-resize' }
    ];

    handles.forEach(h => {
      const hitRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hitRect.setAttribute('x', h.x - 11);
      hitRect.setAttribute('y', h.y - 11);
      hitRect.setAttribute('width', '22');
      hitRect.setAttribute('height', '22');
      hitRect.setAttribute('fill', 'transparent');
      hitRect.setAttribute('data-resize-handle', h.type);
      hitRect.style.cursor = h.cursor;
      groupEl.appendChild(hitRect);

      const handleRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      handleRect.setAttribute('x', h.x - 4.5);
      handleRect.setAttribute('y', h.y - 4.5);
      handleRect.setAttribute('width', '9');
      handleRect.setAttribute('height', '9');
      handleRect.setAttribute('rx', '1.5');
      handleRect.setAttribute('fill', '#ffffff');
      handleRect.setAttribute('stroke', isGroup ? '#9333ea' : '#0284c7');
      handleRect.setAttribute('stroke-width', '1.5');
      handleRect.setAttribute('data-resize-handle', h.type);
      handleRect.style.cursor = h.cursor;
      groupEl.appendChild(handleRect);
    });

    g.appendChild(groupEl);
  }

  // モーションパス
  renderMotionPath(obj, pathType) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    if (kfs.length < 2) return;

    const g = this.layerMotion;

    let pathD = `M ${kfs[0].x} ${kfs[0].y}`;
    if (pathType === 'bezier' && kfs.length >= 3) {
      const totalSteps = 40;
      for (let i = 0; i < kfs.length - 1; i++) {
        const p0 = i > 0 ? kfs[i - 1] : { x: 2 * kfs[i].x - kfs[i + 1].x, y: 2 * kfs[i].y - kfs[i + 1].y };
        const p1 = kfs[i];
        const p2 = kfs[i + 1];
        const p3 = i + 2 < kfs.length ? kfs[i + 2] : { x: 2 * kfs[i + 1].x - kfs[i].x, y: 2 * kfs[i + 1].y - kfs[i].y };

        for (let s = 1; s <= totalSteps; s++) {
          const t = s / totalSteps;
          const cx = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
          const cy = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
          pathD += ` L ${cx} ${cy}`;
        }
      }
    } else {
      for (let i = 1; i < kfs.length; i++) pathD += ` L ${kfs[i].x} ${kfs[i].y}`;
    }

    // 表示用パスライン
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathD);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', pathType === 'bezier' ? '#a78bfa' : 'rgba(167, 139, 250, 0.7)');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-dasharray', '4,4');
    g.appendChild(path);

    // 表示用パスライン
    path.setAttribute('class', 'motion-path-line');
    path.setAttribute('data-motion-path-obj-id', obj.id);

    // 軌跡上のダブルクリック用太線ヒット判定エリア（クリックしやすくする）
    const hitPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hitPath.setAttribute('d', pathD);
    hitPath.setAttribute('fill', 'none');
    hitPath.setAttribute('stroke', 'transparent');
    hitPath.setAttribute('stroke-width', '24');
    hitPath.setAttribute('class', 'motion-path-line');
    hitPath.setAttribute('data-motion-path-obj-id', obj.id);
    hitPath.style.cursor = 'crosshair';
    hitPath.style.pointerEvents = 'stroke';
    hitPath.setAttribute('title', 'ダブルクリックで軌跡上にキーフレームを追加');

    hitPath.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      e.preventDefault();
    });
    g.appendChild(hitPath);

    // 軌跡上のキーフレームポイント（丸 ○）＋ タッチ用拡大ヒットエリア
    kfs.forEach(kf => {
      const hitCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      hitCircle.setAttribute('cx', kf.x);
      hitCircle.setAttribute('cy', kf.y);
      hitCircle.setAttribute('r', '16');
      hitCircle.setAttribute('fill', 'transparent');
      hitCircle.style.cursor = 'grab';
      hitCircle.style.pointerEvents = 'all';
      hitCircle.setAttribute('class', 'motion-path-kf-point');
      hitCircle.setAttribute('data-obj-id', obj.id);
      hitCircle.setAttribute('data-kf-id', kf.id);
      hitCircle.setAttribute('data-time', kf.time);

      const isSelectedKf = this.state.selectedKeyframeId === kf.id;
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', kf.x);
      circle.setAttribute('cy', kf.y);
      circle.setAttribute('r', isSelectedKf ? '9.5' : '7.5');
      circle.setAttribute('fill', isSelectedKf ? '#f59e0b' : '#a78bfa');
      circle.setAttribute('stroke', '#ffffff');
      circle.setAttribute('stroke-width', '2');
      circle.style.pointerEvents = 'none';

      hitCircle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();
        e.preventDefault();
        this.startKeyframePointDrag(e, obj.id, kf.id);
      });

      hitCircle.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });

      g.appendChild(circle);
      g.appendChild(hitCircle);
    });
  }

  // 軌跡上のクリック点 (clickX, clickY) から最も近い時刻 (time) を高精度に算出
  findPathTimeAtPoint(obj, clickX, clickY, pathType) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    if (kfs.length < 2) {
      const stage = this.state.stages.find(s => s.id === this.state.currentStageId);
      const stageDuration = stage ? stage.duration : 5.0;
      if (this.state.currentTime > (kfs[0]?.time || 0) + 0.1) {
        return Math.round(this.state.currentTime * 20) / 20;
      }
      return Math.min(stageDuration, Math.round(((kfs[0]?.time || 0) + 1.0) * 20) / 20);
    }

    let bestTime = kfs[0].time;
    let minDistSq = Infinity;
    const stepsPerSegment = 50;

    for (let i = 0; i < kfs.length - 1; i++) {
      const p1 = kfs[i];
      const p2 = kfs[i + 1];
      const dur = p2.time - p1.time;
      if (dur <= 0) continue;

      if (pathType === 'bezier' && kfs.length >= 3) {
        const p0 = i > 0 ? kfs[i - 1] : { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
        const p3 = i + 2 < kfs.length ? kfs[i + 2] : { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };

        for (let s = 0; s <= stepsPerSegment; s++) {
          const t = s / stepsPerSegment;
          const cx = catmullRom(p0.x, p1.x, p2.x, p3.x, t);
          const cy = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
          const distSq = (cx - clickX) ** 2 + (cy - clickY) ** 2;
          if (distSq < minDistSq) {
            minDistSq = distSq;
            bestTime = p1.time + dur * t;
          }
        }
      } else {
        for (let s = 0; s <= stepsPerSegment; s++) {
          const t = s / stepsPerSegment;
          const cx = p1.x + (p2.x - p1.x) * t;
          const cy = p1.y + (p2.y - p1.y) * t;
          const distSq = (cx - clickX) ** 2 + (cy - clickY) ** 2;
          if (distSq < minDistSq) {
            minDistSq = distSq;
            bestTime = p1.time + dur * t;
          }
        }
      }
    }

    return Math.round(bestTime * 100) / 100;
  }

  // 静止時オニオンスキン
  renderStaticGhost(obj) {
    const kfs = (obj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    const currentTime = this.state.currentTime;
    let prevKf = null;

    for (let i = 0; i < kfs.length; i++) {
      if (kfs[i].time < currentTime) prevKf = kfs[i];
    }

    if (prevKf) {
      const cur = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
      const dist = Math.hypot(prevKf.x - cur.x, prevKf.y - cur.y);
      if (dist > 8) {
        this.drawGhostInstance(this.layerGhost, {
          x: prevKf.x,
          y: prevKf.y,
          width: prevKf.width,
          height: prevKf.height,
          rotation: prevKf.rotation,
          fillColor: prevKf.fillColor || obj.fillColor,
          strokeColor: prevKf.strokeColor || obj.strokeColor,
          strokeWidth: prevKf.strokeWidth ?? obj.strokeWidth,
          shape: prevKf.shape || obj.type,
          type: obj.type,
          text: prevKf.text || obj.text,
          fontSize: prevKf.fontSize || obj.fontSize,
          imageUrl: obj.imageUrl
        }, this.state.selectedObjectIds.length <= 1 ? `前フレーム (${prevKf.time.toFixed(1)}s)` : null, false);

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', prevKf.x);
        line.setAttribute('y1', prevKf.y);
        line.setAttribute('x2', cur.x);
        line.setAttribute('y2', cur.y);
        line.setAttribute('stroke', '#38bdf8');
        line.setAttribute('stroke-width', '1.8');
        line.setAttribute('stroke-dasharray', '4,4');
        line.setAttribute('marker-end', 'url(#static-ghost-arrow)');
        line.setAttribute('opacity', '0.6');
        this.layerGhost.appendChild(line);
      }
    }
  }

  // ゴースト描画
  drawGhostInstance(container, data, labelText, isOriginalSource = false) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('transform', `translate(${data.x}, ${data.y}) rotate(${data.rotation || 0})`);
    group.setAttribute('opacity', isOriginalSource ? '0.45' : '0.28');
    group.setAttribute('pointer-events', 'none');

    if (data.type === SHAPE_TYPES.TEXT) {
      this.renderSvgTextContent(group, data, data.text || 'テキスト', 1);
    } else if (data.type === SHAPE_TYPES.IMAGE && data.imageUrl) {
      const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      img.setAttribute('href', data.imageUrl);
      img.setAttribute('x', -data.width / 2);
      img.setAttribute('y', -data.height / 2);
      img.setAttribute('width', data.width);
      img.setAttribute('height', data.height);
      img.setAttribute('filter', 'grayscale(60%)');
      group.appendChild(img);
    } else {
      let pathD = data.points ? pointsToSvgPath(data.points, data.width, data.height) : getShapeSvgPath(data.shape || SHAPE_TYPES.RECT, data.width, data.height);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', pathD);
      path.setAttribute('fill', data.fillColor || '#3b82f6');
      path.setAttribute('stroke', data.strokeColor || '#60a5fa');
      path.setAttribute('stroke-width', data.strokeWidth || 2);
      path.setAttribute('stroke-dasharray', '4,4');
      group.appendChild(path);
    }

    if (labelText) {
      const badge = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      badge.setAttribute('transform', `translate(0, ${-data.height / 2 - 10})`);
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', '-50');
      rect.setAttribute('y', '-12');
      rect.setAttribute('width', '100');
      rect.setAttribute('height', '18');
      rect.setAttribute('rx', '4');
      rect.setAttribute('fill', 'rgba(15, 23, 42, 0.9)');
      rect.setAttribute('stroke', '#60a5fa');
      rect.setAttribute('stroke-width', '1');
      badge.appendChild(rect);

      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', '0');
      t.setAttribute('y', '1');
      t.setAttribute('fill', '#93c5fd');
      t.setAttribute('font-size', '9.5');
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-weight', '500');
      t.textContent = labelText;
      badge.appendChild(t);
      group.appendChild(badge);
    }

    container.appendChild(group);
  }

  // 複数・グループ用の一括ゴーストバッジ
  drawGroupGhostBadge(container, x, y, labelText) {
    const badge = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    badge.setAttribute('transform', `translate(${x}, ${y})`);
    badge.setAttribute('pointer-events', 'none');

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', '-65');
    rect.setAttribute('y', '-12');
    rect.setAttribute('width', '130');
    rect.setAttribute('height', '20');
    rect.setAttribute('rx', '4');
    rect.setAttribute('fill', 'rgba(15, 23, 42, 0.95)');
    rect.setAttribute('stroke', '#c084fc');
    rect.setAttribute('stroke-width', '1.2');
    badge.appendChild(rect);

    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', '0');
    t.setAttribute('y', '2');
    t.setAttribute('fill', '#e9d5ff');
    t.setAttribute('font-size', '10');
    t.setAttribute('font-weight', 'bold');
    t.setAttribute('text-anchor', 'middle');
    t.textContent = labelText;
    badge.appendChild(t);

    container.appendChild(badge);
  }

  // SVGテキスト描画（複数行・枠自動折り返し・水平＆垂直揃え対応）
  renderSvgTextContent(container, state, textStr, opacity = 1) {
    const fontSize = state.fontSize || 24;
    const rawText = (textStr !== undefined && textStr !== null) ? textStr : (state.text || 'テキスト');
    const boxWidth = Math.max(state.width || 180, 40);
    const boxHeight = Math.max(state.height || 60, 30);
    const padX = 8;
    const padY = 6;
    const maxWidth = Math.max(20, boxWidth - padX * 2);

    const textAlign = state.textAlign || 'center'; // 'left' | 'center' | 'right'
    const verticalAlign = state.verticalAlign || 'middle'; // 'top' | 'middle' | 'bottom'

    const fontFamily = state.fontFamily || "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";
    const lines = wrapTextLines(rawText, fontSize, maxWidth, fontFamily, 'bold');
    const lineHeight = Math.round(fontSize * 1.28);
    const lineCount = Math.max(1, lines.length);

    // 水平アンカー & X 座標
    let textAnchor = 'middle';
    let lineX = 0;
    if (textAlign === 'left') {
      textAnchor = 'start';
      lineX = -boxWidth / 2 + padX;
    } else if (textAlign === 'right') {
      textAnchor = 'end';
      lineX = boxWidth / 2 - padX;
    } else {
      textAnchor = 'middle';
      lineX = 0;
    }

    // 垂直開始 Y 座標 (dominant-baseline="central")
    let startY = 0;
    if (verticalAlign === 'top') {
      startY = -boxHeight / 2 + padY + lineHeight / 2;
    } else if (verticalAlign === 'bottom') {
      startY = boxHeight / 2 - padY - lineHeight / 2 - (lineCount - 1) * lineHeight;
    } else {
      startY = -((lineCount - 1) * lineHeight) / 2;
    }

    const textEl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    textEl.setAttribute('dominant-baseline', 'central');
    textEl.setAttribute('text-anchor', textAnchor);
    textEl.setAttribute('fill', state.fillColor || '#ffffff');
    textEl.setAttribute('stroke', state.strokeColor || '#ffffff');
    textEl.setAttribute('stroke-width', state.strokeWidth > 0 ? (state.strokeWidth * 0.5) : 0);
    textEl.setAttribute('font-size', fontSize);
    textEl.setAttribute('font-weight', 'bold');
    textEl.setAttribute('font-family', fontFamily);
    textEl.setAttribute('opacity', opacity);

    lines.forEach((lineText, idx) => {
      const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
      tspan.textContent = lineText || ' ';
      tspan.setAttribute('x', lineX);
      tspan.setAttribute('y', startY + idx * lineHeight);
      tspan.setAttribute('dominant-baseline', 'central');
      tspan.setAttribute('text-anchor', textAnchor);
      textEl.appendChild(tspan);
    });

    container.appendChild(textEl);
    return textEl;
  }

  // 単一オブジェクト描画
  renderObject(obj, state) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('data-obj-id', obj.id);
    let transformStr = `translate(${state.x}, ${state.y}) rotate(${state.rotation || 0})`;
    if (state.skewX || state.skewY) {
      transformStr += ` skewX(${state.skewX || 0}) skewY(${state.skewY || 0})`;
    }
    group.setAttribute('transform', transformStr);
    group.setAttribute('opacity', state.opacity);
    if (state.visible === false || (state.opacity !== undefined && state.opacity <= 0.001)) {
      group.setAttribute('display', 'none');
      group.style.pointerEvents = 'none';
    }
    group.style.cursor = obj.locked ? 'not-allowed' : 'move';

    if (obj.type === SHAPE_TYPES.TEXT) {
      // 1. 当たり判定 ＆ テキストボックス背景・枠矩形
      const boxW = Math.max(state.width || 160, 40);
      const boxH = Math.max(state.height || 48, 30);
      const hasBoxBg = state.textBgColor && state.textBgColor !== 'transparent' && state.textBgColor !== 'none';
      const hasBoxBorder = (state.textBorderWidth || 0) > 0 && state.textBorderColor && state.textBorderColor !== 'transparent' && state.textBorderColor !== 'none';
      const hitRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hitRect.setAttribute('x', -boxW / 2);
      hitRect.setAttribute('y', -boxH / 2);
      hitRect.setAttribute('width', boxW);
      hitRect.setAttribute('height', boxH);
      hitRect.setAttribute('rx', '8');
      hitRect.setAttribute('ry', '8');
      hitRect.setAttribute('fill', hasBoxBg ? state.textBgColor : 'rgba(0, 0, 0, 0.001)');
      hitRect.setAttribute('stroke', hasBoxBorder ? state.textBorderColor : 'none');
      hitRect.setAttribute('stroke-width', hasBoxBorder ? state.textBorderWidth : 0);
      hitRect.setAttribute('pointer-events', 'all');
      hitRect.style.cursor = obj.locked ? 'not-allowed' : 'move';
      group.appendChild(hitRect);

      // 2. テキスト描画（複数行・自動折り返し・揃え・クロスフェード対応）
      if (state.textCrossfade && state.textCrossfade.textA !== state.textCrossfade.textB) {
        if (state.textCrossfade.opacityA > 0.005) {
          this.renderSvgTextContent(group, state, state.textCrossfade.textA, state.textCrossfade.opacityA);
        }
        if (state.textCrossfade.opacityB > 0.005) {
          this.renderSvgTextContent(group, state, state.textCrossfade.textB, state.textCrossfade.opacityB);
        }
      } else {
        this.renderSvgTextContent(group, state, state.text, 1);
      }
    } else if (obj.type === SHAPE_TYPES.IMAGE && obj.imageUrl) {
      const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      img.setAttribute('href', obj.imageUrl);
      img.setAttribute('x', -state.width / 2);
      img.setAttribute('y', -state.height / 2);
      img.setAttribute('width', state.width);
      img.setAttribute('height', state.height);
      img.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      group.appendChild(img);
    } else {
      let pathD = state.points ? pointsToSvgPath(state.points, state.width, state.height) : getShapeSvgPath(state.shape || obj.type, state.width, state.height);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', pathD);
      path.setAttribute('fill', state.fillColor);
      path.setAttribute('stroke', state.strokeColor);
      path.setAttribute('stroke-width', state.strokeWidth);
      path.setAttribute('stroke-linejoin', 'round');
      group.appendChild(path);
    }

    this.layerObjects.appendChild(group);
  }
}


// === js/app.js ===
// js/app.js - メインアプリケーション統括（背景も8色パレット対応）
// 基本8色パレット（黒、青、赤、紫、緑、水色、黄色、白）
const CLASSIC_8_COLORS = [
  { name: '黒', value: '#000000', border: '#475569' },
  { name: '青', value: '#2563eb', border: '#1d4ed8' },
  { name: '赤', value: '#ef4444', border: '#b91c1c' },
  { name: '紫', value: '#9333ea', border: '#7e22ce' },
  { name: '緑', value: '#16a34a', border: '#15803d' },
  { name: '水色', value: '#06b6d4', border: '#0e7490' },
  { name: '黄色', value: '#eab308', border: '#a16207' },
  { name: '白', value: '#ffffff', border: '#94a3b8' }
];

function normalizeColor(col) {
  if (!col || col === 'transparent' || col === 'none') return 'transparent';
  col = String(col).trim().toLowerCase();
  if (col.startsWith('#')) {
    if (col.length === 4) {
      return '#' + col[1] + col[1] + col[2] + col[2] + col[3] + col[3];
    }
    return col;
  }
  const match = col.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (match) {
    const r = Math.min(255, Math.max(0, parseInt(match[1], 10))).toString(16).padStart(2, '0');
    const g = Math.min(255, Math.max(0, parseInt(match[2], 10))).toString(16).padStart(2, '0');
    const b = Math.min(255, Math.max(0, parseInt(match[3], 10))).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }
  const named = {
    black: '#000000',
    white: '#ffffff',
    red: '#ef4444',
    blue: '#2563eb',
    green: '#16a34a',
    yellow: '#eab308',
    cyan: '#06b6d4',
    purple: '#9333ea'
  };
  if (named[col]) return named[col];
  return col;
}

class WebAnimationKit {
  constructor() {
    this.state = {
      stages: [
        {
          id: 'stage_1',
          name: 'シーン 1',
          duration: 5.0,
          backgroundColor: '#ffffff', // 初期背景は白
          backgroundImage: null,
          objects: []
        }
      ],
      currentStageId: 'stage_1',
      currentTime: 0.0,
      isPlaying: false,
      isPlayingAllStages: false,
      isLooping: false,
      playbackRate: 1.0,
      selectedObjectIds: [],
      selectedKeyframeId: null,
      onionSkinEnabled: true,
      motionPathEnabled: true,
      pathType: 'bezier',
      touchMultiSelect: false,
      gridSnapEnabled: true,
      projectName: 'アニメ作品',
      audioTracks: [],
      uiMode: (() => {
        try {
          const saved = localStorage.getItem('wak_ui_mode');
          return saved === 'detail' ? 'detail' : 'simple';
        } catch (e) { return 'simple'; }
      })()
    };

    this.deferredInstallPrompt = null;
    this.isFullscreenPlaying = false;
    this.quickBarOpen = false;
    this.videoExportMode = 'all';
    this.exportedStageVideos = [];

    this.lastFrameTime = null;
    this.animationFrameId = null;
    this.audioEngine = new AudioEngine();
    this.isRecordingMic = false;

    // Undo / Redo 履歴スタック (Ctrl+Z / Ctrl+Y)
    this.undoStack = [];
    this.redoStack = [];
    this.maxHistory = 50;

    // クリップボード (Ctrl+C, Ctrl+X, Ctrl+V)
    this.clipboard = null;
    this.pasteCount = 0;

    this.toastTimer = null;

    this.init();
  }

  init() {
    this.setupPlatformAndTouchGuards();
    this.setupUI();
    this.setupStage();
    this.setupTimeline();
    this.setupStageManager();
    this.setupSplitters();
    this.setupPalette();
    this.setupTransport();
    this.setupInspector();
    this.setupBackgroundControls();
    this.setupExportImport();
    this.setupKeyboardShortcuts();
    this.setupResponsiveAndModals();
    this.setupTextStyleBindings();
    this.setupEffectPresetControls();
    this.setupAudioControls();
    this.setupSimpleUI();
    this.setUiMode(this.state.uiMode, true);

    this.render();
    requestAnimationFrame(() => {
      if (this.stage && this.stage.updateStageLayout) {
        this.stage.updateStageLayout();
      }
      if (this.state.uiMode === 'simple') {
        this.renderSimpleTimeline();
      }
    });
  }

  setupPlatformAndTouchGuards() {
    // 1. Service Worker (PWA対応・キャッシュ常時無効化)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
      navigator.serviceWorker.register('sw.js?v=3.9.0', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
    }

    // 2. Android / Chrome PWA インストールバナー制御
    const btnInstall = document.getElementById('btn-install-pwa');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e;
      if (btnInstall) btnInstall.style.display = 'inline-flex';
    });
    if (btnInstall) {
      btnInstall.addEventListener('click', async () => {
        if (!this.deferredInstallPrompt) return;
        this.deferredInstallPrompt.prompt();
        const choice = await this.deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          this.showToast('📲 ホーム画面に追加されました！');
        }
        this.deferredInstallPrompt = null;
        btnInstall.style.display = 'none';
      });
    }

    // 3. iPad Safari アドレスバー・タブバー対応 (visualViewport 追従)
    const syncViewportHeight = () => {
      const vv = window.visualViewport;
      const h = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty('--app-height', `${Math.round(h)}px`);
      // 万一ブラウザが拡大倍率を上げてしまった場合は即リセットして画面を戻す
      if (vv && vv.scale && vv.scale > 1.02) {
        const vpMeta = document.querySelector('meta[name="viewport"]');
        if (vpMeta) {
          vpMeta.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
        }
      }
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
      if (this.stage && this.stage.updateStageLayout) {
        this.stage.updateStageLayout();
      }
      if (this.timeline && this.timeline.resizeCanvas && this.timeline.render) {
        this.timeline.resizeCanvas();
        this.timeline.render();
      }
    };
    syncViewportHeight();
    window.addEventListener('resize', syncViewportHeight);
    window.addEventListener('orientationchange', () => {
      setTimeout(syncViewportHeight, 120);
      setTimeout(syncViewportHeight, 350);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewportHeight);
      window.visualViewport.addEventListener('scroll', syncViewportHeight);
    }

    // 4. タブレットのピンチイン・アウト、ダブルタップ拡大、不用意なスワイプを厳格に禁止
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evtName) => {
      document.addEventListener(evtName, (e) => {
        e.preventDefault();
      }, { passive: false });
    });

    document.addEventListener('dblclick', (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
      }
    }, { capture: true, passive: false });

    let lastTouchEndTime = 0;
    let lastTouchEndPos = { x: 0, y: 0 };
    document.addEventListener('touchend', (e) => {
      if (!e.changedTouches || e.changedTouches.length === 0) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const touch = e.changedTouches[0];
      const now = Date.now();
      const dt = now - lastTouchEndTime;
      const dist = Math.hypot(touch.clientX - lastTouchEndPos.x, touch.clientY - lastTouchEndPos.y);
      lastTouchEndTime = now;
      lastTouchEndPos = { x: touch.clientX, y: touch.clientY };

      // 連続タップ時はブラウザ側のダブルタップ拡大を厳格に無効化
      if (dt > 0 && dt < 420 && dist < 48) {
        e.preventDefault();
        // UIボタン連打が効かなくなるのを防ぐためボタン類はクリックのみ通す
        const clickable = e.target && e.target.closest
          ? e.target.closest('button, .btn, .ribbon-tab-btn, .palette-item, .quick-pill-btn, .touch-tool-pill, .zoom-btn, .zoom-level-btn, .btn-transport, .seg-pill, .toggle-btn, .stage-card, .timeline-collapse-btn, .btn-stop-banner, .video-mode-btn, .dock-tab-btn, .mobile-menu-item, .simple-tool-btn, .simple-pill-step, .simple-pill-add, .simple-pill-label, .simple-drawer-close, .simple-scene-row, .simple-tl-kf-diamond, .path-mode-btn, .btn-path-commit, .btn-path-action, .context-scroll-btn, .btn-size-preset, .context-menu-item')
          : null;
        if (clickable && !clickable.disabled) {
          clickable.click();
        }
      }
    }, { passive: false });

    document.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 1) {
        // オブジェクト押さえながら別オブジェクトをタップする複数選択中は、2本目のタップを阻害しない
        const isHoldingObj = this.stage?.primaryHoldState?.isStill;
        const t1Target = e.touches[1]?.target;
        if (isHoldingObj && t1Target && t1Target.closest && t1Target.closest('#stage-svg [data-obj-id]')) {
          return;
        }
        e.preventDefault();
      }
    }, { passive: false });

    let lastTouchY = 0;
    let touchStartPt = { x: 0, y: 0 };
    document.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) {
        lastTouchY = e.touches[0].clientY;
        touchStartPt = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
        return;
      }
      const scrollable = e.target && e.target.closest ? e.target.closest('.allow-scroll-y') : null;
      const horizScroll = e.target && e.target.closest ? e.target.closest('.ribbon-bar, .ribbon-tabs, .stage-quick-bar, .fs-controls-inner, .simple-tl-track') : null;
      if (horizScroll) return;

      // ボタンタップ時のわずかな指ブレ(12px未満)ではpreventDefaultせずclickイベントを確実に通す
      const tapTarget = e.target && e.target.closest
        ? e.target.closest('button, .btn, .fs-ctrl-btn, .ribbon-tab-btn, .palette-item, .quick-pill-btn, .touch-tool-pill, .zoom-btn, .zoom-level-btn, .btn-transport, .seg-pill, .toggle-btn, .timeline-collapse-btn, .btn-stop-banner, .video-mode-btn, .dock-tab-btn, .mobile-menu-item, .btn-exit-stage-focus, .simple-tool-btn, .simple-pill-step, .simple-pill-add, .simple-pill-label, .simple-drawer-close, .simple-scene-row, .simple-tl-kf-diamond, .path-mode-btn, .btn-path-commit, .btn-path-action, .context-scroll-btn, .btn-size-preset, .context-menu-item')
        : null;
      if (tapTarget && e.touches && e.touches.length === 1) {
        const moveDist = Math.hypot(e.touches[0].clientX - touchStartPt.x, e.touches[0].clientY - touchStartPt.y);
        if (moveDist < 12) return;
      }

      if (!scrollable) {
        e.preventDefault();
        return;
      }

      // スクロール可能領域でも上下端でのページ全体バウンススクロールを防止
      const curY = e.touches[0].clientY;
      const dy = curY - lastTouchY;
      lastTouchY = curY;
      const atTop = scrollable.scrollTop <= 0;
      const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
      if ((atTop && dy > 0) || (atBottom && dy < 0)) {
        e.preventDefault();
      }
    }, { passive: false });

    // PCでのブラウザ拡大(Ctrl+Wheel)をステージ外で防止
    document.addEventListener('wheel', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.target.closest('#stage-container')) {
        e.preventDefault();
      }
    }, { passive: false });
  }

  toggleFullscreen() {
    const docEl = document.documentElement;
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (!isFs) {
      const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
      if (req) {
        Promise.resolve(req.call(docEl)).then(() => {
          this.showToast('⛶ 全画面表示にしました');
        }).catch(() => {
          this.showToast('📱 Safariの共有ボタン →「ホーム画面に追加」で全画面アプリとして使えます！', 3200);
        });
      } else {
        this.showToast('📱 Safariの共有ボタン →「ホーム画面に追加」で全画面アプリとして使えます！', 3200);
      }
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) Promise.resolve(exit.call(document)).catch(() => {});
    }
  }

  async forceClearCachesAndReload() {
    if (!confirm('キャッシュを削除して最新バージョンを読み込み直しますか？\n（作成中の作品がある場合は先に「保存」してください）')) {
      return;
    }
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (e) {}
    const url = new URL(location.href);
    url.searchParams.set('_nocache', Date.now().toString());
    location.replace(url.toString());
  }

  setupResponsiveAndModals() {
    // 縦画面・スマホ用の下部タブ切り替え（デフォルトはタイムライン）
    document.body.dataset.mobileTab = document.body.dataset.mobileTab || 'timeline';
    const dockBtns = document.querySelectorAll('.dock-tab-btn');
    dockBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-dock-tab');
        document.body.dataset.mobileTab = tab;
        dockBtns.forEach((b) => b.classList.toggle('active', b === btn));
        requestAnimationFrame(() => {
          this.stage?.updateStageLayout();
          this.timeline?.render();
        });
      });
    });

    // テーマ適用（初期値：ライト / ダーク切替可）
    const initialTheme = document.documentElement.getAttribute('data-theme') || 'light';
    this.setTheme(initialTheme, true);

    const btnThemeToggle = document.getElementById('btn-theme-toggle');
    if (btnThemeToggle) {
      btnThemeToggle.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') || 'light';
        this.setTheme(cur === 'light' ? 'dark' : 'light');
      });
    }
    document.getElementById('btn-theme-dark')?.addEventListener('click', () => this.setTheme('dark'));
    document.getElementById('btn-theme-light')?.addEventListener('click', () => this.setTheme('light'));

    // 上部タブ式リボンの切り替え ＆ 折りたたみ
    this.switchRibbonTab = (tabName) => {
      document.querySelectorAll('.ribbon-tab-btn').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-ribbon-tab') === tabName);
      });
      document.querySelectorAll('.ribbon-panel').forEach((p) => {
        p.classList.toggle('active', p.getAttribute('data-ribbon-panel') === tabName);
      });
      const shell = document.getElementById('ribbon-shell');
      if (shell) {
        shell.classList.toggle('style-active', tabName === 'style');
        if (shell.classList.contains('collapsed')) {
          shell.classList.remove('collapsed');
          const cBtn = document.getElementById('btn-toggle-ribbon');
          if (cBtn) cBtn.textContent = '▲';
          requestAnimationFrame(() => this.stage?.updateStageLayout());
        }
      }
    };
    document.querySelectorAll('.ribbon-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.switchRibbonTab(btn.getAttribute('data-ribbon-tab'));
      });
    });
    const btnToggleRibbon = document.getElementById('btn-toggle-ribbon');
    if (btnToggleRibbon) {
      btnToggleRibbon.addEventListener('click', () => {
        const shell = document.getElementById('ribbon-shell');
        if (!shell) return;
        const collapsed = shell.classList.toggle('collapsed');
        btnToggleRibbon.textContent = collapsed ? '▼' : '▲';
        requestAnimationFrame(() => this.stage?.updateStageLayout());
      });
    }

    // 最新版に更新（ヘルプリボン）
    document.getElementById('btn-ribbon-refresh')?.addEventListener('click', () => this.forceClearCachesAndReload());

    // 動画書き出し ＆ ロイロノート共有モーダル
    this.setupVideoExportModal();
    document.getElementById('btn-export-video')?.addEventListener('click', () => this.openVideoExportModal());

    // タブレット・PC横画面の左右ペイン折りたたみ
    const btnToggleScenes = document.getElementById('btn-toggle-scenes');
    if (btnToggleScenes) {
      btnToggleScenes.addEventListener('click', () => {
        document.body.classList.toggle('collapse-scenes');
        btnToggleScenes.classList.toggle('active-toggle', !document.body.classList.contains('collapse-scenes'));
        requestAnimationFrame(() => {
          this.stage?.updateStageLayout();
          this.timeline?.render();
        });
      });
    }
    const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
    if (btnToggleSidebar) {
      btnToggleSidebar.addEventListener('click', () => {
        document.body.classList.toggle('collapse-sidebar');
        btnToggleSidebar.classList.toggle('active-toggle', !document.body.classList.contains('collapse-sidebar'));
        requestAnimationFrame(() => {
          this.stage?.updateStageLayout();
          this.timeline?.render();
        });
      });
    }

    // 全画面プレゼン再生ボタン
    document.getElementById('btn-fullscreen-play')?.addEventListener('click', () => this.openFullscreenPlay());
    document.getElementById('btn-stage-stop-playback')?.addEventListener('click', () => this.pause());
    const bindTapSafe = (el, handler) => {
      if (!el) return;
      let lastHandledAt = 0;
      let pDownPt = null;
      const run = (e) => {
        const now = Date.now();
        if (now - lastHandledAt < 280) return;
        lastHandledAt = now;
        handler(e);
      };
      el.addEventListener('pointerdown', (e) => {
        pDownPt = { x: e.clientX, y: e.clientY };
        e.stopPropagation();
      });
      el.addEventListener('pointerup', (e) => {
        e.stopPropagation();
        if (pDownPt && Math.hypot(e.clientX - pDownPt.x, e.clientY - pDownPt.y) < 28) {
          pDownPt = null;
          run(e);
        } else {
          pDownPt = null;
        }
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        run(e);
      });
    };

    bindTapSafe(document.getElementById('fs-btn-restart'), () => {
      if (this.state.stages.length > 0) {
        this.state.currentStageId = this.state.stages[0].id;
        this.state.currentTime = 0;
        this.play(true);
      }
    });
    bindTapSafe(document.getElementById('fs-btn-play-pause'), () => {
      if (this.state.isPlaying) {
        this.pause();
      } else {
        this.play(true);
      }
    });
    bindTapSafe(document.getElementById('fs-btn-loop'), () => {
      this.state.isLooping = !this.state.isLooping;
      this.btnLoop?.classList.toggle('active', this.state.isLooping);
      document.getElementById('btn-ribbon-loop')?.classList.toggle('active', this.state.isLooping);
      document.getElementById('fs-btn-loop')?.classList.toggle('active', this.state.isLooping);
    });
    bindTapSafe(document.getElementById('fs-btn-exit'), () => this.closeFullscreenPlay());

    const onFullscreenExitSync = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (!fsEl && this.isFullscreenPlaying) {
        this.closeFullscreenPlay();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenExitSync);
    document.addEventListener('webkitfullscreenchange', onFullscreenExitSync);

    // 全画面ボタン（もし存在する場合）
    const btnFullscreen = document.getElementById('btn-fullscreen');
    if (btnFullscreen) {
      btnFullscreen.addEventListener('click', () => this.toggleFullscreen());
    }

    // はじめてガイドモーダル
    const guideOverlay = document.getElementById('modal-guide-overlay');
    const openGuideBtn = document.getElementById('btn-open-guide');
    const closeGuideBtn = document.getElementById('btn-close-guide-modal');
    const okGuideBtn = document.getElementById('btn-ok-guide-modal');
    const forceRefreshBtn = document.getElementById('btn-force-refresh');
    if (openGuideBtn && guideOverlay) {
      openGuideBtn.addEventListener('click', () => { guideOverlay.style.display = 'flex'; });
      if (closeGuideBtn) closeGuideBtn.addEventListener('click', () => { guideOverlay.style.display = 'none'; });
      if (okGuideBtn) okGuideBtn.addEventListener('click', () => { guideOverlay.style.display = 'none'; });
      guideOverlay.addEventListener('click', (e) => {
        if (e.target === guideOverlay) guideOverlay.style.display = 'none';
      });
    }
    if (forceRefreshBtn) {
      forceRefreshBtn.addEventListener('click', () => this.forceClearCachesAndReload());
    }

    // 狭い画面用メニューモーダル
    const mmOverlay = document.getElementById('modal-mobile-menu-overlay');
    const btnMobileMore = document.getElementById('btn-mobile-more');
    const btnCloseMm = document.getElementById('btn-close-mobile-menu');
    const closeMm = () => { if (mmOverlay) mmOverlay.style.display = 'none'; };
    if (btnMobileMore && mmOverlay) {
      btnMobileMore.addEventListener('click', () => { mmOverlay.style.display = 'flex'; });
      if (btnCloseMm) btnCloseMm.addEventListener('click', closeMm);
      mmOverlay.addEventListener('click', (e) => { if (e.target === mmOverlay) closeMm(); });
    }
    document.getElementById('mm-export-video')?.addEventListener('click', () => {
      closeMm();
      this.openVideoExportModal();
    });
    document.getElementById('mm-guide')?.addEventListener('click', () => {
      closeMm();
      if (guideOverlay) guideOverlay.style.display = 'flex';
    });
    document.getElementById('mm-load')?.addEventListener('click', () => {
      closeMm();
      document.getElementById('project-file-input')?.click();
    });
    document.getElementById('mm-save')?.addEventListener('click', () => {
      closeMm();
      this.exportProjectZip();
    });
    document.getElementById('mm-sample-marching')?.addEventListener('click', () => {
      closeMm();
      if (confirm('いま作っている内容は消えてしまいます。「見本：マーチング移動」を開きますか？')) {
        this.loadMarchingBandDemo();
      }
    });
    document.getElementById('mm-sample-morph')?.addEventListener('click', () => {
      closeMm();
      if (confirm('いま作っている内容は消えてしまいます。「見本：形のへんしん」を開きますか？')) {
        this.loadMorphDemo();
      }
    });
    document.getElementById('mm-theme')?.addEventListener('click', () => {
      closeMm();
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      this.setTheme(cur === 'light' ? 'dark' : 'light');
    });
    document.getElementById('mm-fullscreen-play')?.addEventListener('click', () => {
      closeMm();
      this.openFullscreenPlay();
    });
    document.getElementById('mm-refresh')?.addEventListener('click', () => {
      closeMm();
      this.forceClearCachesAndReload();
    });
    document.getElementById('mm-clear')?.addEventListener('click', () => {
      closeMm();
      if (confirm('すべてのシーンとパーツを消して、最初から作り直しますか？')) {
        this.resetProject();
      }
    });

    // タッチ複数選択トグル
    const btnMulti = document.getElementById('btn-touch-multiselect');
    if (btnMulti) {
      btnMulti.addEventListener('click', () => {
        this.state.touchMultiSelect = !this.state.touchMultiSelect;
        btnMulti.classList.toggle('active', this.state.touchMultiSelect);
        this.showToast(this.state.touchMultiSelect ? '☑️ 複数えらぶモード ON（タップで追加できるよ）' : '複数えらぶモード OFF');
      });
    }

    // グリッド吸着トグル（デフォルトON）
    const btnGridSnap = document.getElementById('btn-touch-grid-snap');
    if (btnGridSnap) {
      btnGridSnap.classList.toggle('active', this.state.gridSnapEnabled !== false);
      btnGridSnap.addEventListener('click', () => {
        this.state.gridSnapEnabled = !this.state.gridSnapEnabled;
        btnGridSnap.classList.toggle('active', this.state.gridSnapEnabled);
        this.stage?.render();
        this.showToast(this.state.gridSnapEnabled ? '⊞ グリッド吸着 ON（枠の左上がマス目の線に沿うよ）' : '⊞ グリッド吸着 OFF（自由に置けるよ）');
      });
    }

    // ステージだけの全画面編集集中モード戻るボタン
    document.getElementById('btn-exit-stage-focus')?.addEventListener('click', () => this.toggleStageFocusMode(false));

    // タイムライン折りたたみボタン（再生バー右端）
    const btnToggleTimeline = document.getElementById('btn-toggle-timeline');
    if (btnToggleTimeline) {
      btnToggleTimeline.addEventListener('click', () => {
        const collapsed = document.body.classList.toggle('collapse-timeline');
        btnToggleTimeline.classList.toggle('active', collapsed);
        btnToggleTimeline.textContent = collapsed ? '▲ タイムライン' : '▼ タイムライン';
        requestAnimationFrame(() => {
          this.stage?.updateStageLayout();
          if (!collapsed) this.timeline?.render();
        });
      });
    }

    // 選択中クイック操作バー（長押しで出現）
    document.getElementById('btn-quick-add-kf')?.addEventListener('click', () => {
      if (this.state.selectedObjectIds.length === 0) return;
      this.state.selectedObjectIds.forEach((id) => this.addKeyframeAtCurrentTime(id));
      this.hideQuickBar();
    });
    document.getElementById('btn-quick-style-tab')?.addEventListener('click', () => {
      if (this.state.uiMode === 'simple') {
        this.openSimpleDrawer('style');
      } else {
        this.switchRibbonTab?.('style');
      }
      this.hideQuickBar();
    });
    document.getElementById('btn-quick-edit-text')?.addEventListener('click', () => {
      const obj = this.getPrimarySelectedObject();
      if (obj && obj.type === SHAPE_TYPES.TEXT && this.stage) {
        const el = this.stage.layerObjects.querySelector(`[data-obj-id="${obj.id}"]`);
        this.stage.startInlineTextEdit(obj, el);
      }
      this.hideQuickBar();
    });
    document.getElementById('btn-quick-duplicate')?.addEventListener('click', () => {
      this.duplicateSelected(24, 24);
      this.hideQuickBar();
    });
    document.getElementById('btn-quick-group')?.addEventListener('click', () => {
      this.groupSelected();
      this.hideQuickBar();
    });
    document.getElementById('btn-quick-ungroup')?.addEventListener('click', () => {
      this.ungroupSelected();
      this.hideQuickBar();
    });
    document.getElementById('btn-quick-delete')?.addEventListener('click', () => {
      this.deleteSelected();
      this.hideQuickBar();
    });
    document.getElementById('btn-quick-more')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      this.hideQuickBar();
      this.stage?.showCanvasMenu(rect.left, rect.bottom + 6);
    });

    // トランスポートバーの「目印を追加」ボタン
    document.getElementById('btn-transport-add-kf')?.addEventListener('click', () => {
      if (this.state.selectedObjectIds.length === 0) {
        this.showToast('先にステージ上のパーツを1つタップしてえらんでね！');
        return;
      }
      this.state.selectedObjectIds.forEach((id) => this.addKeyframeAtCurrentTime(id));
    });
  }

  getCurrentStage() {
    return this.state.stages.find(s => s.id === this.state.currentStageId) || this.state.stages[0];
  }

  setupUI() {
    this.timeDisplay = document.getElementById('time-display');
    this.btnPlay = document.getElementById('btn-play');
    this.btnPlayAll = document.getElementById('btn-play-all');
    this.btnRewind = document.getElementById('btn-rewind');
    this.btnStop = document.getElementById('btn-stop');
    this.btnPrevKf = document.getElementById('btn-prev-kf');
    this.btnNextKf = document.getElementById('btn-next-kf');
    this.btnLoop = document.getElementById('btn-loop');
    this.durationInput = document.getElementById('duration-input');
    this.toggleOnionSkin = document.getElementById('toggle-onion-skin');
    this.toggleMotionPath = document.getElementById('toggle-motion-path');
    this.togglePathType = document.getElementById('toggle-path-type');

    // 履歴 Undo / Redo ボタン
    this.btnUndo = document.getElementById('btn-undo');
    this.btnRedo = document.getElementById('btn-redo');
    if (this.btnUndo) {
      this.btnUndo.addEventListener('click', () => this.undo());
    }
    if (this.btnRedo) {
      this.btnRedo.addEventListener('click', () => this.redo());
    }

    // ステージサイズ クイックセレクター
    this.stageAspectSelect = document.getElementById('stage-aspect-select');
    if (this.stageAspectSelect) {
      this.stageAspectSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        const chkApplyAll = document.getElementById('chk-apply-all-stages');
        const applyAll = chkApplyAll ? chkApplyAll.checked : true;
        if (val === '16:9') {
          this.setStageDimensions(800, 450, '16:9', applyAll);
        } else if (val === '9:16') {
          this.setStageDimensions(450, 800, '9:16', applyAll);
        } else if (val === '1:1') {
          this.setStageDimensions(600, 600, '1:1', applyAll);
        } else if (val === '4:3') {
          this.setStageDimensions(800, 600, '4:3', applyAll);
        }
      });
    }

    // ヘルプリボンの見本ボタン
    const btnSampleMarch = document.getElementById('btn-sample-marching');
    if (btnSampleMarch) {
      btnSampleMarch.addEventListener('click', () => {
        if (confirm('いま作っている内容は消えてしまいます。「見本：マーチング移動」を開きますか？')) {
          this.loadMarchingBandDemo();
        }
      });
    }

    const btnSampleMorph = document.getElementById('btn-sample-morph');
    if (btnSampleMorph) {
      btnSampleMorph.addEventListener('click', () => {
        if (confirm('いま作っている内容は消えてしまいます。「見本：形の変形」を開きますか？')) {
          this.loadMorphDemo();
        }
      });
    }

    // 全クリアボタン
    const btnClearAll = document.getElementById('btn-clear-all');
    if (btnClearAll) {
      btnClearAll.addEventListener('click', () => {
        if (confirm('すべてのシーンとパーツを消して、最初から作り直しますか？')) {
          this.resetProject();
        }
      });
    }
  }

  resetProject() {
    this.pause();
    this.state.stages = [
      {
        id: `stage_${Date.now()}`,
        name: 'シーン 1',
        duration: 5.0,
        backgroundColor: '#ffffff',
        backgroundImage: null,
        objects: []
      }
    ];
    this.state.audioTracks = [];
    this.setProjectName('アニメ作品');
    this.state.currentStageId = this.state.stages[0].id;
    this.state.currentTime = 0;
    this.state.selectedObjectIds = [];
    this.state.selectedKeyframeId = null;
    if (this.durationInput) this.durationInput.value = 5.0;
    this.showToast('🗑 新しいプロジェクトにしました');
    this.render();
  }

  setupStage() {
    const stageContainer = document.getElementById('stage-container');
    this.stage = new Stage(stageContainer, this.state, {
      onObjectAdded: (data) => this.addObject(data),
      onSelectionChanged: (ids) => this.setSelection(ids),
      onObjectsMoved: (ids, dx, dy) => this.handleObjectsMoved(ids, dx, dy),
      onObjectsResized: (transformMap) => this.handleObjectsResized(transformMap),
      onObjectsRotated: (ids, deltaDeg, center) => this.handleObjectsRotated(ids, deltaDeg, center),
      onRotateRelative: (deltaDeg) => this.handleRotateRelative(deltaDeg),
      onRotateAbsolute: (deg) => this.handleRotateAbsolute(deg),
      onOpenRotateDialog: () => this.openRotateDialog(),
      onOpenSkewDialog: () => this.openSkewDialog(),
      onDuplicateObjects: (dx, dy) => this.duplicateSelected(dx, dy),
      onCutSelected: () => this.cutSelected(),
      onCopySelected: () => this.copySelected(),
      onPasteClipboard: () => this.pasteClipboard(),
      onBringToFront: () => this.bringToFront(),
      onBringForward: () => this.bringForward(),
      onSendBackward: () => this.sendBackward(),
      onSendToBack: () => this.sendToBack(),
      onAlign: (type) => this.alignSelectedObjects(type),
      onGroupSelected: () => this.groupSelected(),
      onUngroupSelected: () => this.ungroupSelected(),
      onDeleteSelected: () => this.deleteSelected(),
      onChangeShape: (shape) => this.changeShape(shape),
      onTextChange: (objId, text) => this.handleTextChange(objId, text),
      onChangeTextTransition: (transition) => this.handleTextTransitionChange(transition),
      onSelectKeyframePoint: (objId, kfId, time) => {
        const stObj = this.getCurrentStage()?.objects.find(o => o.id === objId);
        if (stObj && stObj.groupId && stObj.groupLeaderId) {
          const members = this.getCurrentStage().objects.filter(o => o.groupId === stObj.groupId);
          const leader = members.find(m => m.id === m.groupLeaderId);
          this.state.selectedObjectIds = leader
            ? [leader.id, ...members.filter(m => m.id !== leader.id).map(m => m.id)]
            : members.map(m => m.id);
        } else {
          this.state.selectedObjectIds = [objId];
        }
        this.state.selectedKeyframeId = kfId;
        this.seekTo(time);
      },
      onKeyframePointTapped: (objId, kfId, clientX, clientY) => {
        this.openKfPointPopover(objId, kfId, clientX, clientY);
      },
      onAddKeyframeOnPath: (objId, time, x, y) => {
        this.addKeyframeAtTime(objId, time, x, y);
        this.showToast(`✨ 軌跡上にキーフレーム (${time.toFixed(2)}秒) を追加しました`);
      },
      onKeyframePositionChanged: (objId, kfId, x, y) => this.handleKeyframePositionChanged(objId, kfId, x, y),
      onToggleStageFocusMode: () => this.toggleStageFocusMode(),
      onShowQuickBar: () => this.showQuickBar(),
      onHideQuickBar: () => this.hideQuickBar(),
      onMotionPathDrawn: (objId, points, drawMode, timingOpts) => this.handleMotionPathDrawn(objId, points, drawMode, timingOpts)
    });
  }

  showQuickBar() {
    if (this.state.selectedObjectIds.length === 0 || this.state.isPlaying) return;
    this.quickBarOpen = true;
    this.updateInspector();
  }

  hideQuickBar() {
    this.quickBarOpen = false;
    const qb = document.getElementById('stage-quick-bar');
    if (qb) qb.style.display = 'none';
  }

  toggleStageFocusMode(forceState = null) {
    const isNext = forceState === null
      ? !document.body.classList.contains('stage-edit-fullscreen')
      : !!forceState;
    document.body.classList.toggle('stage-edit-fullscreen', isNext);

    const btnFocus = document.getElementById('btn-stage-focus-mode');
    const btnExit = document.getElementById('btn-exit-stage-focus');
    if (btnFocus) btnFocus.classList.toggle('active', isNext);
    if (btnExit) btnExit.style.display = isNext ? 'inline-flex' : 'none';

    this.stage?.setZoom(1.0, true);
    requestAnimationFrame(() => {
      this.stage?.updateStageLayout();
      if (!isNext) this.timeline?.render();
    });
    this.showToast(isNext ? '⛶ ステージだけの編集集中モード（右上で戻れます）' : '編集画面に戻りました');
  }

  setupTimeline() {
    const timelineContainer = document.getElementById('timeline-container');
    this.timeline = new Timeline(timelineContainer, this.state, {
      onSeek: (time) => this.seekTo(time),
      onSeekLive: (time) => {
        const stage = this.getCurrentStage();
        this.state.currentTime = Math.max(0, Math.min(stage.duration, time));
        this.stage.render();
        this.updateInspector();
      },
      onSelectionChanged: (ids) => this.setSelection(ids),
      onKeyframeSelected: (objId, kfId) => this.selectKeyframe(objId, kfId),
      onKeyframeDragEnd: (objId, kfId) => {
        this.saveHistory('キーフレーム移動');
        const obj = this.getCurrentStage()?.objects.find(o => o.id === objId);
        if (obj && obj.groupId) this.syncGroupFromLeader(obj.groupId);
        this.render();
      },
      onKeyframeAddAtTime: (objId, time) => this.addKeyframeAtTime(objId, time),
      onAddKeyframeRequested: (objId, time) => {
        this.addKeyframeAtTime(objId, time);
        this.showToast(`✨ タイムラインにキーフレーム (${time.toFixed(2)}秒) を追加しました`);
      },
      onKeyframeDelete: (objId, kfId) => this.deleteKeyframe(objId, kfId),
      onAddFadeIn: (objId) => this.addFadeIn(objId),
      onAddFadeOut: (objId) => this.addFadeOut(objId),
      onMoveLayerUp: (id) => this.moveObjectLayerUp(id),
      onMoveLayerDown: (id) => this.moveObjectLayerDown(id),
      onToggleVisible: (id) => this.toggleObjectVisible(id),
      onToggleLock: (id) => this.toggleObjectLock(id),
      onAddKeyframe: (id) => this.addKeyframeAtCurrentTime(id),
      onDeleteObject: (id) => this.deleteObject(id),
      onToggleGroupVisible: (gid) => this.toggleGroupVisible(gid),
      onDeleteGroup: (gid) => this.deleteGroup(gid),
      onUngroup: (gid) => this.ungroupSelected(gid),
      onMoveGroupLayerUp: (gid) => this.moveGroupLayerUp(gid),
      onMoveGroupLayerDown: (gid) => this.moveGroupLayerDown(gid)
    });
  }

  setupStageManager() {
    const stripContainer = document.getElementById('stage-strip-container');
    this.stageManager = new StageManager(stripContainer, this.state, {
      onSelectStage: (id) => this.switchStage(id),
      onAddStage: () => this.addNewStage(),
      onContinueStage: (id) => this.addContinuationStage(id),
      onDuplicateStage: (id) => this.duplicateStage(id),
      onDeleteStage: (id) => this.deleteStage(id),
      onRenameStage: (id) => this.renameStage(id)
    });
  }

  setupSplitters() {
    const leftSplitter = document.getElementById('splitter-left');
    const leftPanel = document.getElementById('stage-strip-container');
    if (leftSplitter && leftPanel) {
      let isDragging = false;
      let startX = 0, startW = 0;
      leftSplitter.addEventListener('pointerdown', (e) => {
        isDragging = true;
        startX = e.clientX;
        startW = leftPanel.offsetWidth;
        leftSplitter.classList.add('active');
        try { leftSplitter.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      window.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const newW = Math.max(140, Math.min(360, startW + (e.clientX - startX)));
        leftPanel.style.width = `${newW}px`;
      });
      const endLeftDrag = () => {
        if (isDragging) {
          isDragging = false;
          leftSplitter.classList.remove('active');
          this.stage?.updateStageLayout();
        }
      };
      window.addEventListener('pointerup', endLeftDrag);
      window.addEventListener('pointercancel', endLeftDrag);
    }

    const hSplitter = document.getElementById('splitter-horizontal');
    const timelinePanel = document.getElementById('timeline-panel');
    if (hSplitter && timelinePanel) {
      let isDragging = false;
      let startY = 0, startH = 0;
      hSplitter.addEventListener('pointerdown', (e) => {
        isDragging = true;
        startY = e.clientY;
        startH = timelinePanel.offsetHeight;
        hSplitter.classList.add('active');
        try { hSplitter.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      window.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const newH = Math.max(100, Math.min(480, startH - (e.clientY - startY)));
        timelinePanel.style.height = `${newH}px`;
        this.timeline.render();
      });
      const endHDrag = () => {
        if (isDragging) {
          isDragging = false;
          hSplitter.classList.remove('active');
          this.stage?.updateStageLayout();
        }
      };
      window.addEventListener('pointerup', endHDrag);
      window.addEventListener('pointercancel', endHDrag);
    }

    const rightSplitter = document.getElementById('splitter-right');
    const rightPanel = document.getElementById('sidebar-panel');
    if (rightSplitter && rightPanel) {
      let isDragging = false;
      let startX = 0, startW = 0;
      rightSplitter.addEventListener('pointerdown', (e) => {
        isDragging = true;
        startX = e.clientX;
        startW = rightPanel.offsetWidth;
        rightSplitter.classList.add('active');
        try { rightSplitter.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      window.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const newW = Math.max(220, Math.min(450, startW - (e.clientX - startX)));
        rightPanel.style.width = `${newW}px`;
      });
      const endRightDrag = () => {
        if (isDragging) {
          isDragging = false;
          rightSplitter.classList.remove('active');
          this.stage?.updateStageLayout();
        }
      };
      window.addEventListener('pointerup', endRightDrag);
      window.addEventListener('pointercancel', endRightDrag);
    }
  }

  // 背景色（基本8色＋自由色）および背景画像のセットアップ
  setupBackgroundControls() {
    this.stageBgColorInput = document.getElementById('stage-bg-color');
    this.bgSwatchesContainer = document.getElementById('bg-swatches');
    this.sidebarBgSwatchesContainer = document.getElementById('sidebar-bg-swatches');
    this.sidebarBgColorInput = document.getElementById('prop-custom-scene-bg');
    this.btnUploadStageBg = document.getElementById('btn-upload-stage-bg');
    this.stageBgFileInput = document.getElementById('stage-bg-file-input');
    this.btnClearStageBg = document.getElementById('btn-clear-stage-bg');
    this.btnSidebarUploadBg = document.getElementById('btn-sidebar-upload-bg');
    this.btnSidebarClearBg = document.getElementById('btn-sidebar-clear-bg');
    this.propSceneName = document.getElementById('prop-scene-name');
    this.propSceneDuration = document.getElementById('prop-scene-duration');

    // 背景色変更の共通関数
    const setBackgroundColor = (colorVal, clearImage = false) => {
      this.saveHistory('背景色変更');
      const stage = this.getCurrentStage();
      stage.backgroundColor = colorVal;
      if (clearImage || stage.backgroundSampleType === 'bw-track') {
        stage.backgroundImage = null;
        delete stage.backgroundSampleType;
      }
      if (this.stageBgColorInput) this.stageBgColorInput.value = colorVal;
      if (this.sidebarBgColorInput) this.sidebarBgColorInput.value = colorVal;
      const simpleBgColor = document.getElementById('simple-bg-color');
      if (simpleBgColor) simpleBgColor.value = colorVal;
      this.updateBgSwatchesActive(colorVal);
      this.render();
    };
    this._setStageBackgroundColor = setBackgroundColor;

    // 1. トランスポートバーの背景用8色スウォッチ
    if (this.bgSwatchesContainer) {
      this.bgSwatchesContainer.innerHTML = '';
      CLASSIC_8_COLORS.forEach(c => {
        const btn = document.createElement('button');
        btn.className = 'color-swatch-btn bg-swatch-btn';
        btn.style.backgroundColor = c.value;
        btn.style.borderColor = c.border;
        btn.dataset.color = c.value.toLowerCase();
        btn.title = `背景色: ${c.name} (${c.value})`;
        btn.addEventListener('click', () => setBackgroundColor(c.value));
        this.bgSwatchesContainer.appendChild(btn);
      });
    }

    // 2. サイドバーインスペクターの背景用8色スウォッチ
    if (this.sidebarBgSwatchesContainer) {
      this.sidebarBgSwatchesContainer.innerHTML = '';
      CLASSIC_8_COLORS.forEach(c => {
        const btn = document.createElement('button');
        btn.className = 'color-swatch-btn';
        btn.style.backgroundColor = c.value;
        btn.style.borderColor = c.border;
        btn.dataset.color = c.value.toLowerCase();
        btn.title = `背景色: ${c.name} (${c.value})`;
        btn.addEventListener('click', () => setBackgroundColor(c.value));
        this.sidebarBgSwatchesContainer.appendChild(btn);
      });
    }

    // 自由色ピッカー（トランスポートバー＆サイドバー）
    if (this.stageBgColorInput) {
      this.stageBgColorInput.addEventListener('input', (e) => setBackgroundColor(e.target.value));
    }
    if (this.sidebarBgColorInput) {
      this.sidebarBgColorInput.addEventListener('input', (e) => setBackgroundColor(e.target.value));
    }

    // 背景画像アップロード処理
    const handleImageFile = (file) => {
      if (file) {
        this.saveHistory('背景画像設定');
        const reader = new FileReader();
        reader.onload = (event) => {
          const stage = this.getCurrentStage();
          stage.backgroundImage = event.target.result;
          delete stage.backgroundSampleType;
          this.render();
        };
        reader.readAsDataURL(file);
      }
    };

    if (this.btnUploadStageBg && this.stageBgFileInput) {
      this.btnUploadStageBg.addEventListener('click', () => this.stageBgFileInput.click());
      this.stageBgFileInput.addEventListener('change', (e) => {
        handleImageFile(e.target.files[0]);
        e.target.value = '';
      });
    }

    if (this.btnSidebarUploadBg && this.stageBgFileInput) {
      this.btnSidebarUploadBg.addEventListener('click', () => this.stageBgFileInput.click());
    }

    // 背景画像の解除
    const clearBgImage = () => {
      const stage = this.getCurrentStage();
      if (!stage) return;
      this.saveHistory('背景画像解除');
      stage.backgroundImage = null;
      delete stage.backgroundSampleType;
      this.render();
      this.showToast('🗑 背景画像・運動場を外しました');
    };

    if (this.btnClearStageBg) {
      this.btnClearStageBg.addEventListener('click', clearBgImage);
    }
    if (this.btnSidebarClearBg) {
      this.btnSidebarClearBg.addEventListener('click', clearBgImage);
    }

    // 白黒・運動場トラック背景サンプルの適用
    const applyTrackSampleBg = () => {
      const stage = this.getCurrentStage();
      if (!stage) return;
      this.saveHistory('運動場背景設定');
      const sw = stage.width || 800;
      const sh = stage.height || 450;
      stage.backgroundColor = '#ffffff';
      stage.backgroundImage = this.generateBwTrackDataUrl(sw, sh);
      stage.backgroundSampleType = 'bw-track';
      if (this.stageBgColorInput) this.stageBgColorInput.value = '#ffffff';
      if (this.sidebarBgColorInput) this.sidebarBgColorInput.value = '#ffffff';
      this.updateBgSwatchesActive('#ffffff');
      this.render();
      this.showToast('🏟 白黒の運動場トラックを背景にセットしました');
    };
    document.getElementById('btn-bg-sample-track')?.addEventListener('click', applyTrackSampleBg);
    document.getElementById('btn-sidebar-bg-track')?.addEventListener('click', applyTrackSampleBg);

    // サイドバーのシーン名変更
    if (this.propSceneName) {
      this.propSceneName.addEventListener('input', (e) => {
        const stage = this.getCurrentStage();
        stage.name = e.target.value || 'シーン';
        this.stageManager.render();
      });
    }

    // サイドバーのシーン再生時間変更（0.5〜30秒）
    if (this.propSceneDuration) {
      this.propSceneDuration.addEventListener('change', (e) => {
        const val = parseFloat(e.target.value);
        if (!isNaN(val) && val >= 0.5) {
          this.updateCurrentStageDuration(Math.min(30, Math.max(0.5, val)));
        }
      });
    }
    document.querySelectorAll('.btn-scene-dur-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        const sec = parseFloat(btn.getAttribute('data-scene-dur'));
        if (!isNaN(sec)) {
          this.updateCurrentStageDuration(sec);
          this.showToast(`⏱ シーンの長さを ${sec}秒 にしました`);
        }
      });
    });
  }

  syncSceneDurationUI(durVal) {
    const val = Math.round(Math.min(30, Math.max(0.5, parseFloat(durVal) || 5)) * 2) / 2;
    if (this.durationInput && document.activeElement !== this.durationInput) this.durationInput.value = val;
    if (this.propSceneDuration && document.activeElement !== this.propSceneDuration) this.propSceneDuration.value = val;
    const sDur = document.getElementById('simple-scene-duration');
    if (sDur && document.activeElement !== sDur) sDur.value = val;
    document.querySelectorAll('.btn-scene-dur-preset').forEach(btn => {
      const target = parseFloat(btn.getAttribute('data-scene-dur'));
      btn.classList.toggle('active', Math.abs(target - val) < 0.01);
    });
  }

  updateCurrentStageDuration(rawVal) {
    const stage = this.getCurrentStage();
    if (!stage) return;
    const val = Math.round(Math.min(30, Math.max(0.5, parseFloat(rawVal) || 5)) * 2) / 2;
    const oldDur = Math.max(0.5, stage.duration || 5.0);
    if (Math.abs(oldDur - val) < 0.01) {
      this.syncSceneDurationUI(val);
      return;
    }

    this.saveHistory('シーン長さ変更');
    stage.duration = val;

    (stage.objects || []).forEach(obj => {
      if (!obj.keyframes || obj.keyframes.length === 0) return;
      obj.keyframes.sort((a, b) => a.time - b.time);
      const firstKf = obj.keyframes[0];

      // 末尾の退場効果があれば新しい終了時刻へ追従
      const exitEnd = obj.keyframes.find(k => k._effectRole === 'exit-end' && !k._effectEarlyEnd);
      const exitStart = obj.keyframes.find(k => k._effectRole === 'exit-start');
      if (exitEnd) {
        const effDur = exitStart ? Math.max(0.2, exitEnd.time - exitStart.time) : (obj.effectDuration || 0.5);
        exitEnd.time = val;
        if (exitStart) {
          exitStart.time = Math.max(firstKf.time, Math.round((val - effDur) * 20) / 20);
        }
      }

      obj.keyframes.forEach(k => {
        if (k.autoEnd) {
          k.time = val;
        } else if (k.time > val) {
          k.time = val;
        }
      });
      obj.keyframes.sort((a, b) => a.time - b.time);
    });

    if (this.state.currentTime > val) {
      this.state.currentTime = val;
    }
    this.syncSceneDurationUI(val);
    this.render();
    this.renderSimpleScenesList?.();
  }

  updateBgSwatchesActive(colorVal) {
    const norm = normalizeColor(colorVal || '#ffffff');
    if (this.bgSwatchesContainer) {
      Array.from(this.bgSwatchesContainer.children).forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.color === norm);
      });
    }
    if (this.sidebarBgSwatchesContainer) {
      Array.from(this.sidebarBgSwatchesContainer.children).forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.color === norm);
      });
    }
    const simpleBgSwatches = document.getElementById('simple-bg-swatches');
    if (simpleBgSwatches) {
      Array.from(simpleBgSwatches.children).forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.color === norm);
      });
    }
  }

  // 保存（ZIP/JSONエクスポート）と読込（インポート）
  setupExportImport() {
    const btnSaveZip = document.getElementById('btn-save-project');
    const btnLoadProject = document.getElementById('btn-load-project');
    const projectFileInput = document.getElementById('project-file-input');

    document.querySelectorAll('.project-name-input').forEach(input => {
      input.addEventListener('input', (e) => {
        this.setProjectName(e.target.value, e.target);
      });
    });

    if (btnSaveZip) {
      btnSaveZip.addEventListener('click', () => this.exportProjectZip());
    }

    if (btnLoadProject && projectFileInput) {
      btnLoadProject.addEventListener('click', () => projectFileInput.click());
      projectFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
          this.importProjectFile(file);
          e.target.value = '';
        }
      });
    }
  }

  sanitizeFileName(rawName, fallback = 'アニメ作品') {
    const cleaned = String(rawName || '')
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\.+$/g, '');
    return cleaned || fallback;
  }

  getProjectFileBaseName() {
    return this.sanitizeFileName(this.state.projectName, 'アニメ作品');
  }

  getVideoFileBaseName() {
    const vidInput = document.getElementById('video-filename-input');
    const raw = vidInput ? vidInput.value : this.state.projectName;
    return this.sanitizeFileName(raw, this.getProjectFileBaseName());
  }

  setProjectName(rawName, skipEl = null) {
    const val = String(rawName ?? '');
    this.state.projectName = val;
    document.querySelectorAll('.project-name-input').forEach(el => {
      if (el !== skipEl && el.value !== val) el.value = val;
    });
  }

  exportProjectZip() {
    const zip = new SimpleZip();
    const baseName = this.getProjectFileBaseName();
    const projectData = JSON.parse(JSON.stringify({
      version: '1.2',
      projectName: baseName,
      exportedAt: new Date().toISOString(),
      stages: this.state.stages,
      audioTracks: this.state.audioTracks || [],
      pathType: this.state.pathType
    }));

    let imgCounter = 1;
    let audioCounter = 1;
    const imageMap = new Map();

    projectData.stages.forEach(stage => {
      if (stage.backgroundImage && stage.backgroundImage.startsWith('data:image')) {
        let imgName = imageMap.get(stage.backgroundImage);
        if (!imgName) {
          imgName = `images/bg_stage_${stage.id}_${imgCounter++}.png`;
          imageMap.set(stage.backgroundImage, imgName);
          zip.addDataUrl(imgName, stage.backgroundImage);
        }
        stage.backgroundImage = imgName;
      }

      stage.objects.forEach(obj => {
        if (obj.imageUrl && obj.imageUrl.startsWith('data:image')) {
          let imgName = imageMap.get(obj.imageUrl);
          if (!imgName) {
            imgName = `images/obj_${obj.id}_${imgCounter++}.png`;
            imageMap.set(obj.imageUrl, imgName);
            zip.addDataUrl(imgName, obj.imageUrl);
          }
          obj.imageUrl = imgName;
        }
      });
    });

    (projectData.audioTracks || []).forEach(tr => {
      if (tr.dataUrl && tr.dataUrl.startsWith('data:')) {
        const isWav = tr.dataUrl.startsWith('data:audio/wav');
        const ext = isWav ? 'wav' : (tr.dataUrl.includes('mp4') ? 'm4a' : (tr.dataUrl.includes('webm') ? 'webm' : 'mp3'));
        const audName = `audio/track_${tr.id}_${audioCounter++}.${ext}`;
        zip.addDataUrl(audName, tr.dataUrl);
        tr.dataUrl = audName;
      }
    });

    zip.addText('project.json', JSON.stringify(projectData, null, 2));

    const blob = zip.generateBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.showToast(`💾 「${baseName}.zip」を保存しました`);
  }

  bytesToDataUrl(bytes, fallbackMime = 'image/png') {
    let mime = fallbackMime;
    if (bytes && bytes.length >= 4) {
      if (bytes[0] === 0xFF && bytes[1] === 0xD8) mime = 'image/jpeg';
      else if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) mime = 'image/gif';
      else if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
        mime = (bytes.length >= 12 && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45)
          ? 'audio/wav'
          : 'image/webp';
      } else if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) mime = 'audio/mpeg';
      else if (bytes[0] === 0x4F && bytes[1] === 0x67 && bytes[2] === 0x67) mime = 'audio/ogg';
      else if (bytes[0] === 0x1A && bytes[1] === 0x45 && bytes[2] === 0xDF && bytes[3] === 0xA3) mime = 'audio/webm';
      else if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) mime = 'audio/mp4';
    }
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return `data:${mime};base64,${btoa(binary)}`;
  }

  importProjectFile(file) {
    if (!confirm('いま作っている内容は消えてしまいます。この作品ファイルを読み込みますか？')) {
      return;
    }

    const reader = new FileReader();

    if (file.name.endsWith('.json')) {
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          if (!data.projectName && file.name) {
            data.projectName = file.name.replace(/\.(zip|json)$/i, '');
          }
          this.applyImportedProject(data);
        } catch (err) {
          alert('JSONファイルの読み込みに失敗しました: ' + err.message);
        }
      };
      reader.readAsText(file);
    } else {
      reader.onload = (e) => {
        try {
          const zipFiles = SimpleZip.parseZip(e.target.result);
          const projectJsonBytes = zipFiles['project.json'];
          if (!projectJsonBytes) {
            throw new Error('ZIPの中に project.json が見つかりませんでした。');
          }

          const decoder = new TextDecoder();
          const projectData = JSON.parse(decoder.decode(projectJsonBytes));

          projectData.stages.forEach(stage => {
            if (stage.backgroundImage && zipFiles[stage.backgroundImage]) {
              stage.backgroundImage = this.bytesToDataUrl(zipFiles[stage.backgroundImage]);
            }
            stage.objects.forEach(obj => {
              if (obj.imageUrl && zipFiles[obj.imageUrl]) {
                obj.imageUrl = this.bytesToDataUrl(zipFiles[obj.imageUrl]);
              }
            });
          });

          (projectData.audioTracks || []).forEach(tr => {
            if (tr.dataUrl && zipFiles[tr.dataUrl]) {
              const fb = tr.dataUrl.endsWith('.wav') ? 'audio/wav' : (tr.dataUrl.endsWith('.m4a') ? 'audio/mp4' : 'audio/mpeg');
              tr.dataUrl = this.bytesToDataUrl(zipFiles[tr.dataUrl], fb);
            }
          });

          if (!projectData.projectName && file.name) {
            projectData.projectName = file.name.replace(/\.(zip|json)$/i, '');
          }
          this.applyImportedProject(projectData);
          this.showToast('📂 作品を開きました！');
        } catch (err) {
          alert('ZIPファイルの読み込みに失敗しました: ' + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    }
  }

  applyImportedProject(projectData) {
    if (!projectData.stages || projectData.stages.length === 0) {
      alert('有効なステージデータが見つかりませんでした。');
      return;
    }

    this.pause();
    this.state.stages = projectData.stages;
    this.setProjectName(this.sanitizeFileName(projectData.projectName, 'アニメ作品'));
    this.state.audioTracks = Array.isArray(projectData.audioTracks) ? projectData.audioTracks : [];
    this.audioEngine.preloadTracks(this.state.audioTracks);
    this.state.currentStageId = projectData.stages[0].id;
    this.state.currentTime = 0;
    this.state.selectedObjectIds = [];
    this.state.selectedKeyframeId = null;
    if (projectData.pathType) this.state.pathType = projectData.pathType;

    const stage = this.getCurrentStage();
    if (this.durationInput && stage) this.durationInput.value = stage.duration;
    if (this.stageBgColorInput && stage) this.stageBgColorInput.value = stage.backgroundColor || '#ffffff';

    if (stage) {
      const sw = stage.width || 800;
      const sh = stage.height || 450;
      const wrapper = document.querySelector('.stage-wrapper');
      if (wrapper) {
        wrapper.style.setProperty('--stage-aspect-ratio', `${sw} / ${sh}`);
      }
      this.updateStageDimensionUI(sw, sh, stage.aspectPreset);
    }

    this.render();
  }

  setupPalette() {
    const paletteItems = document.querySelectorAll('.palette-item');
    paletteItems.forEach(item => {
      const shapeType = item.getAttribute('data-shape');
      if (!shapeType) return;

      item.addEventListener('dragstart', (e) => {
        const defaultColor = item.getAttribute('data-color') || '#2563eb';
        const itemData = {
          type: shapeType,
          name: item.getAttribute('data-name') || '図形',
          fillColor: defaultColor,
          strokeColor: '#ffffff',
          strokeWidth: 2
        };
        e.dataTransfer.setData('application/json', JSON.stringify(itemData));
        e.dataTransfer.effectAllowed = 'copy';
      });

      // タブレット/スマホ向け：指でのドラッグ＆ドロップ配置にも対応
      let touchDragState = null;
      item.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        touchDragState = {
          startX: e.clientX,
          startY: e.clientY,
          isDragging: false,
          ghost: null
        };

        const onMove = (ev) => {
          if (!touchDragState) return;
          const dist = Math.hypot(ev.clientX - touchDragState.startX, ev.clientY - touchDragState.startY);
          if (!touchDragState.isDragging && dist > 12) {
            touchDragState.isDragging = true;
            const ghost = document.createElement('div');
            ghost.className = 'touch-drag-ghost';
            ghost.innerHTML = item.innerHTML;
            document.body.appendChild(ghost);
            touchDragState.ghost = ghost;
          }
          if (touchDragState.isDragging && touchDragState.ghost) {
            touchDragState.ghost.style.left = `${ev.clientX}px`;
            touchDragState.ghost.style.top = `${ev.clientY}px`;
          }
        };

        const onUp = (ev) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          if (!touchDragState) return;
          const wasDragging = touchDragState.isDragging;
          if (touchDragState.ghost) {
            touchDragState.ghost.remove();
          }
          touchDragState = null;

          if (wasDragging && this.stage && this.stage.svg) {
            const svgRect = this.stage.svg.getBoundingClientRect();
            if (ev.clientX >= svgRect.left && ev.clientX <= svgRect.right &&
                ev.clientY >= svgRect.top && ev.clientY <= svgRect.bottom) {
              const pt = this.stage.getSVGPoint(ev.clientX, ev.clientY);
              const isText = shapeType === SHAPE_TYPES.TEXT;
              const defaultColor = isText
                ? this.getThemeDefaultTextColor()
                : (item.getAttribute('data-color') || '#2563eb');
              this.addObject({
                type: shapeType,
                name: item.getAttribute('data-name') || 'パーツ',
                fillColor: defaultColor,
                strokeColor: '#ffffff',
                strokeWidth: isText ? 0 : 2,
                textBgColor: 'transparent',
                textBorderColor: 'transparent',
                textBorderWidth: 0,
                x: Math.max(40, Math.min(this.stage.width - 40, pt.x)),
                y: Math.max(40, Math.min(this.stage.height - 40, pt.y))
              });
              this.showToast('✨ ステージにおきました！');
            }
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const isText = shapeType === SHAPE_TYPES.TEXT;
        const defaultColor = isText
          ? this.getThemeDefaultTextColor()
          : (item.getAttribute('data-color') || '#2563eb');
        const labelName = item.getAttribute('data-name') || 'パーツ';
        this.openPaletteMatrixPopover(item, {
          type: shapeType,
          name: labelName,
          fillColor: defaultColor,
          strokeColor: '#ffffff',
          strokeWidth: isText ? 0 : 2,
          textBgColor: 'transparent',
          textBorderColor: 'transparent',
          textBorderWidth: 0
        });
      });
    });

    this.setupPaletteMatrixPopover();

    const imgUploadInput = document.getElementById('image-upload-input');
    const btnUpload = document.getElementById('btn-upload-image');
    const btnUploadMobile = document.getElementById('btn-upload-image-mobile');
    this._lastUploadAnchorBtn = null;
    if (btnUploadMobile && imgUploadInput) {
      btnUploadMobile.addEventListener('click', () => {
        this._lastUploadAnchorBtn = btnUploadMobile;
        imgUploadInput.click();
      });
    }
    if (btnUpload && imgUploadInput) {
      btnUpload.addEventListener('click', () => {
        if (!this._lastUploadAnchorBtn || !this._lastUploadAnchorBtn.isConnected) {
          this._lastUploadAnchorBtn = btnUpload;
        }
        imgUploadInput.click();
      });
      imgUploadInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (event) => {
            const imgSpec = {
              type: SHAPE_TYPES.IMAGE,
              name: (file.name ? file.name.replace(/\.[^.]+$/, '').substring(0, 10) : '') || '画像',
              imageUrl: event.target.result,
              width: 120,
              height: 120,
              strokeWidth: 0
            };
            this.openPaletteMatrixPopover(this._lastUploadAnchorBtn, imgSpec);
          };
          reader.readAsDataURL(file);
          e.target.value = '';
        }
      });
    }
  }

  /**
   * 運動場（両端半円・中央長方形・白背景黒ライン・外側/内側＋境界の垂直線）PNG DataURLを生成
   */
  generateBwTrackDataUrl(sw = 800, sh = 450) {
    const scale = 2;
    const w = Math.max(400, sw);
    const h = Math.max(225, sh);
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const marginX = w * 0.08;
    const marginY = h * 0.13;
    const outerH = h - marginY * 2;
    const outerR = outerH / 2;
    const straightW = Math.max(60, (w - marginX * 2) - outerH);
    const leftCx = (w - straightW) / 2;
    const rightCx = (w + straightW) / 2;
    const cy = h / 2;
    const innerR = outerR * 0.56;

    const strokeStadium = (r, lineWidth) => {
      if (r <= 4) return;
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.moveTo(leftCx, cy - r);
      ctx.lineTo(rightCx, cy - r);
      ctx.arc(rightCx, cy, r, -Math.PI / 2, Math.PI / 2, false);
      ctx.lineTo(leftCx, cy + r);
      ctx.arc(leftCx, cy, r, Math.PI / 2, -Math.PI / 2, false);
      ctx.closePath();
      ctx.stroke();
    };

    ctx.strokeStyle = '#111111';
    strokeStadium(outerR, 2.6);
    strokeStadium(innerR, 2.2);

    // 半円と中央長方形が合わさる境界の垂直線（上下の外枠を結ぶ）
    [leftCx, rightCx].forEach(cx => {
      ctx.beginPath();
      ctx.lineWidth = 1.8;
      ctx.moveTo(cx, cy - outerR);
      ctx.lineTo(cx, cy + outerR);
      ctx.stroke();
    });

    return canvas.toDataURL('image/png');
  }

  setupPaletteMatrixPopover() {
    this._paletteMatrixPopover = document.getElementById('palette-matrix-popover');
    this._pmRows = document.getElementById('pm-rows');
    this._pmCols = document.getElementById('pm-cols');
    this._pmHint = document.getElementById('pm-hint');
    this._btnPmInsert = document.getElementById('btn-pm-insert');
    this._btnPmClose = document.getElementById('btn-pm-close');
    this._pendingPaletteSpec = null;

    if (!this._paletteMatrixPopover) return;

    const updateHint = () => {
      const r = Math.max(1, Math.min(10, parseInt(this._pmRows?.value || '1', 10) || 1));
      const c = Math.max(1, Math.min(10, parseInt(this._pmCols?.value || '1', 10) || 1));
      const total = r * c;
      if (this._pmHint) {
        this._pmHint.textContent = total === 1
          ? '合計 1個（1つだけ配置）'
          : `合計 ${total}個（最適な大きさでグループ化して配置）`;
      }
    };

    if (this._pmRows) this._pmRows.addEventListener('change', updateHint);
    if (this._pmCols) this._pmCols.addEventListener('change', updateHint);
    if (this._btnPmClose) {
      this._btnPmClose.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closePaletteMatrixPopover();
      });
    }
    if (this._btnPmInsert) {
      this._btnPmInsert.addEventListener('click', (e) => {
        e.stopPropagation();
        this.insertPaletteMatrix();
      });
    }

    document.addEventListener('pointerdown', (e) => {
      if (!this._paletteMatrixPopover || this._paletteMatrixPopover.style.display === 'none') return;
      if (this._paletteMatrixPopover.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.palette-item')) return;
      this.closePaletteMatrixPopover();
    });
  }

  openPaletteMatrixPopover(anchorEl, spec) {
    if (!this._paletteMatrixPopover) {
      this.addObject(spec);
      return;
    }
    this._pendingPaletteSpec = spec;
    const pmTitle = document.getElementById('pm-title');
    if (pmTitle) pmTitle.textContent = `🧩 ${spec.name} を挿入`;
    if (this._pmRows) this._pmRows.value = '1';
    if (this._pmCols) this._pmCols.value = '1';
    if (this._pmHint) {
      this._pmHint.textContent = `${spec.name}: 縦×横を選んで「挿入」を押してね`;
    }

    this._paletteMatrixPopover.style.display = 'flex';
    const popW = this._paletteMatrixPopover.offsetWidth || Math.min(280, window.innerWidth - 16);
    const popH = this._paletteMatrixPopover.offsetHeight || 160;
    const rect = anchorEl ? anchorEl.getBoundingClientRect() : null;
    if (rect && (rect.width > 0 || rect.height > 0)) {
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
      const top = (rect.bottom + 8 + popH > window.innerHeight - 8)
        ? Math.max(8, rect.top - popH - 8)
        : rect.bottom + 8;
      this._paletteMatrixPopover.style.left = `${Math.round(left)}px`;
      this._paletteMatrixPopover.style.top = `${Math.round(top)}px`;
    } else {
      this._paletteMatrixPopover.style.left = `${Math.round((window.innerWidth - popW) / 2)}px`;
      this._paletteMatrixPopover.style.top = `${Math.round((window.innerHeight - popH) / 2)}px`;
    }
  }

  closePaletteMatrixPopover() {
    if (this._paletteMatrixPopover) {
      this._paletteMatrixPopover.style.display = 'none';
    }
    this._pendingPaletteSpec = null;
  }

  insertPaletteMatrix() {
    const spec = this._pendingPaletteSpec;
    if (!spec) {
      this.closePaletteMatrixPopover();
      return;
    }
    const rows = Math.max(1, Math.min(10, parseInt(this._pmRows?.value || '1', 10) || 1));
    const cols = Math.max(1, Math.min(10, parseInt(this._pmCols?.value || '1', 10) || 1));
    this.closePaletteMatrixPopover();

    const stage = this.getCurrentStage();
    if (!stage) return;
    const sw = stage.width || 800;
    const sh = stage.height || 450;
    const total = rows * cols;

    this.closeSimpleDrawerIfAuto?.();

    if (total === 1) {
      this.addObject({
        ...spec,
        x: Math.round(sw / 2),
        y: Math.round(sh / 2)
      });
      this.showToast(`✨ ${spec.name} をステージに配置しました！`);
      return;
    }

    this.saveHistory(`${spec.name} ${rows}×${cols} 一括配置`);

    const availW = sw * 0.85;
    const availH = sh * 0.85;
    const isText = spec.type === SHAPE_TYPES.TEXT;
    const baseSize = Math.max(16, Math.min(40, Math.floor(Math.min(availW / cols, availH / rows))));
    const objW = isText ? Math.max(28, Math.min(80, Math.floor(availW / cols))) : baseSize;
    const objH = isText ? Math.max(20, Math.min(40, Math.floor(availH / rows))) : baseSize;
    const fontSize = isText ? Math.max(11, Math.min(22, Math.floor(objH * 0.52))) : 24;

    // グループ挿入時のデフォルト間隔は隙間なくぴったりくっつく配置（色・形メニューで広げられる）
    const stepX = cols > 1 ? objW : 0;
    const stepY = rows > 1 ? objH : 0;
    const startX = sw / 2 - ((cols - 1) * stepX) / 2;
    const startY = sh / 2 - ((rows - 1) * stepY) / 2;

    const createdObjs = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = Math.round(startX + c * stepX);
        const cy = Math.round(startY + r * stepY);
        const created = this.addObject({
          ...spec,
          x: cx,
          y: cy,
          width: objW,
          height: objH,
          fontSize: fontSize
        }, { skipHistory: true, skipSelect: true });
        if (created) createdObjs.push(created);
      }
    }

    if (createdObjs.length >= 2) {
      const groupId = `group_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const leader = createdObjs[0];
      const lk0 = leader.keyframes[0];
      const groupName = `${spec.name} (${rows}×${cols})`;
      createdObjs.forEach((m) => {
        const mk0 = m.keyframes[0];
        m.groupId = groupId;
        m.groupName = groupName;
        m.groupLeaderId = leader.id;
        m.groupOffsetX = Math.round((mk0.x - lk0.x) * 10) / 10;
        m.groupOffsetY = Math.round((mk0.y - lk0.y) * 10) / 10;
      });
      this.syncGroupFromLeader(groupId);
      this.setSelection(createdObjs.map(o => o.id));
    } else if (createdObjs.length === 1) {
      this.setSelection([createdObjs[0].id]);
    }
    this.showToast(`✨ ${spec.name} を ${rows}×${cols} (${total}個) グループ配置しました`);
  }

  /**
   * 手描きの手ブレを抑え、重要点だけを残すスムージング＆間引き処理
   */
  _smoothAndSimplifyFreehandPoints(rawPoints) {
    if (!rawPoints || rawPoints.length < 3) return rawPoints || [];

    // 1. 重み付き移動平均で手ブレ・小刻みな揺らぎを3パス補正（始点・終点は固定）
    let smoothed = rawPoints.map(p => ({ x: p.x, y: p.y }));
    for (let pass = 0; pass < 3; pass++) {
      const next = [smoothed[0]];
      for (let i = 1; i < smoothed.length - 1; i++) {
        next.push({
          x: 0.25 * smoothed[i - 1].x + 0.5 * smoothed[i].x + 0.25 * smoothed[i + 1].x,
          y: 0.25 * smoothed[i - 1].y + 0.5 * smoothed[i].y + 0.25 * smoothed[i + 1].y
        });
      }
      next.push(smoothed[smoothed.length - 1]);
      smoothed = next;
    }

    // 2. Ramer-Douglas-Peucker 間引き（揺らぎのない滑らかな制御点列を抽出）
    const perpDist = (pt, a, b) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
      const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
      return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
    };
    const rdp = (pts, eps) => {
      if (pts.length <= 2) return pts;
      let maxD = 0, idx = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const d = perpDist(pts[i], pts[0], pts[pts.length - 1]);
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > eps) {
        const left = rdp(pts.slice(0, idx + 1), eps);
        const right = rdp(pts.slice(idx), eps);
        return [...left.slice(0, -1), ...right];
      }
      return [pts[0], pts[pts.length - 1]];
    };

    const simplified = rdp(smoothed, 8);
    if (simplified.length <= 2) {
      const a = simplified[0];
      const b = simplified[simplified.length - 1];
      return [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b];
    }
    return simplified.slice(0, 12);
  }

  syncPathTypeButtons() {
    const isBezier = this.state.pathType === 'bezier';
    if (this.togglePathType) {
      this.togglePathType.classList.toggle('active', isBezier);
      const labelSpan = this.togglePathType.querySelector('span:last-child');
      if (labelSpan) labelSpan.textContent = isBezier ? 'なめらかカーブ' : 'まっすぐ移動';
    }
    const sbPath = document.getElementById('simple-btn-path-type');
    if (sbPath) {
      sbPath.classList.toggle('active', isBezier);
      sbPath.textContent = isBezier ? '〰 なめらかカーブ' : '📏 まっすぐ移動';
    }
  }

  /**
   * ステージ上で描かれたパスライン（直線 / ベジェ曲線 / 補正フリーハンド）からキーフレーム群を自動生成
   */
  _makeKeyframe(base, obj, time, overrides = {}) {
    return {
      id: `kf_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
      time: Math.max(0, Math.round(time * 20) / 20),
      x: base.x,
      y: base.y,
      width: base.width ?? 40,
      height: base.height ?? 40,
      rotation: base.rotation || 0,
      skewX: base.skewX || 0,
      skewY: base.skewY || 0,
      opacity: base.opacity ?? 1,
      fillColor: normalizeColor(base.fillColor || obj.fillColor || '#2563eb'),
      strokeColor: normalizeColor(base.strokeColor || obj.strokeColor || '#ffffff'),
      strokeWidth: base.strokeWidth ?? obj.strokeWidth ?? 2,
      textBgColor: normalizeColor(base.textBgColor ?? obj.textBgColor ?? 'transparent'),
      textBorderColor: normalizeColor(base.textBorderColor ?? obj.textBorderColor ?? 'transparent'),
      textBorderWidth: base.textBorderWidth ?? obj.textBorderWidth ?? 0,
      shape: base.shape || obj.type || SHAPE_TYPES.CIRCLE,
      text: base.text ?? obj.text ?? 'テキスト',
      fontSize: base.fontSize ?? obj.fontSize ?? 24,
      fontFamily: base.fontFamily ?? obj.fontFamily,
      textAlign: base.textAlign || obj.textAlign || 'center',
      verticalAlign: base.verticalAlign || obj.verticalAlign || 'middle',
      textTransition: base.textTransition || obj.textTransition || 'fade',
      spinEffect: base.spinEffect || obj.spinEffect || 'none',
      easing: base.easing || 'linear',
      ...overrides
    };
  }

  handleMotionPathDrawn(objId, rawPoints, drawMode = 'freehand', timingOpts = null) {
    const stage = this.getCurrentStage();
    if (!stage || !rawPoints || rawPoints.length < 2) {
      this.showToast('⚠️ もう少し長い線を描いてください');
      return;
    }

    const rawObj = stage.objects.find(o => o.id === objId);
    if (!rawObj) return;
    const targetObj = (rawObj.groupId && rawObj.groupLeaderId)
      ? (stage.objects.find(o => o.id === rawObj.groupLeaderId) || rawObj)
      : rawObj;

    let waypoints = [];
    if (drawMode === 'line') {
      const p0 = rawPoints[0];
      const p1 = rawPoints[rawPoints.length - 1];
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 12) {
        this.showToast('⚠️ もう少し長くドラッグして直線を引いてください');
        return;
      }
      waypoints = [{ x: Math.round(p0.x), y: Math.round(p0.y) }, { x: Math.round(p1.x), y: Math.round(p1.y) }];
    } else if (drawMode === 'bezier') {
      waypoints = rawPoints.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    } else {
      const cleaned = this._smoothAndSimplifyFreehandPoints(rawPoints);
      waypoints = cleaned.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
    }

    // 累積弧長で自然な等速タイムスタンプを割り当て
    const cumDist = [0];
    for (let i = 1; i < waypoints.length; i++) {
      cumDist.push(cumDist[i - 1] + Math.hypot(waypoints[i].x - waypoints[i - 1].x, waypoints[i].y - waypoints[i - 1].y));
    }
    const totalLen = cumDist[cumDist.length - 1];
    if (totalLen < 12) {
      this.showToast('⚠️ もう少し長い線を描いてください');
      return;
    }

    this.saveHistory('パスライン設定');

    const duration = Math.max(0.5, stage.duration || 5.0);
    const startMode = timingOpts?.startMode === 'current' ? 'current' : 'zero';
    const rawDurMode = timingOpts?.durMode || 'end';

    let startTime = startMode === 'current'
      ? Math.max(0, Math.min(duration - 0.15, Math.round((this.state.currentTime || 0) * 20) / 20))
      : 0;
    if (startTime < 0.05) startTime = 0;

    let moveDur = (rawDurMode === 'end')
      ? (duration - startTime)
      : Math.min(duration - startTime, Math.max(0.15, parseFloat(rawDurMode) || (duration - startTime)));
    const endTime = Math.min(duration, Math.round((startTime + moveDur) * 20) / 20);
    const span = Math.max(0.1, endTime - startTime);

    const existingKfs = (targetObj.keyframes || []).slice().sort((a, b) => a.time - b.time);
    const evalStart = evaluateObjectAtTime(targetObj, startTime, this.state.pathType);
    const baseKf = {
      ...evalStart,
      opacity: (evalStart.opacity && evalStart.opacity > 0.05) ? evalStart.opacity : 1
    };

    // 直線描画なら「まっすぐ移動」、ベジェ/フリーハンドなら「なめらかカーブ」へ自動切替
    this.state.pathType = drawMode === 'line' ? 'linear' : 'bezier';
    this.syncPathTypeButtons();

    let prevT = startTime;
    const lastIdx = waypoints.length - 1;
    const isEndingAtDuration = endTime >= duration - 0.02;
    const pathKfs = waypoints.map((pt, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === lastIdx;
      let t = startTime;
      if (isLast) {
        t = endTime;
      } else if (!isFirst) {
        const rawT = startTime + Math.round(((cumDist[idx] / totalLen) * span) * 20) / 20;
        t = Math.max(prevT + 0.05, Math.min(endTime - 0.05 * (lastIdx - idx), rawT));
        prevT = t;
      }
      return this._makeKeyframe(baseKf, targetObj, t, {
        autoEnd: isLast && isEndingAtDuration,
        x: pt.x,
        y: pt.y,
        _linearIn: isFirst,
        _linearOut: isLast,
        easing: 'linear'
      });
    });

    // 開始時刻より前の既存キーフレーム（登場アニメや前半の動き）を維持
    const beforeKfs = startTime > 0.02
      ? existingKfs.filter(k => k.time < startTime - 0.02)
      : [];

    // 前半に待機期間がある場合は移動開始直前まで元位置を保持
    if (beforeKfs.length > 0) {
      const prevAnchor = beforeKfs[beforeKfs.length - 1];
      const holdTime = Math.max(prevAnchor.time + 0.02, Math.round((startTime - 0.05) * 20) / 20);
      if (startTime - prevAnchor.time > 0.08 && Math.hypot(prevAnchor.x - waypoints[0].x, prevAnchor.y - waypoints[0].y) > 2) {
        beforeKfs.push(this._makeKeyframe(prevAnchor, targetObj, holdTime, {
          autoEnd: false,
          _linearOut: true,
          easing: 'linear'
        }));
      }
    }

    // 終了時刻より後の既存キーフレーム（退場アニメ等）を維持。無ければ末尾まで目的地で静止保持
    let afterKfs = !isEndingAtDuration
      ? existingKfs.filter(k => k.time > endTime + 0.02 && !k.autoEnd)
      : [];
    if (!isEndingAtDuration && afterKfs.length === 0) {
      const destPt = waypoints[lastIdx];
      afterKfs = [this._makeKeyframe(baseKf, targetObj, duration, {
        autoEnd: true,
        x: destPt.x,
        y: destPt.y,
        _linearIn: true,
        easing: 'linear'
      })];
    }

    targetObj.keyframes = [...beforeKfs, ...pathKfs, ...afterKfs].sort((a, b) => a.time - b.time);

    if (targetObj.groupId && targetObj.groupLeaderId) {
      this.syncGroupFromLeader(targetObj.groupId);
    }

    this.state.currentTime = startTime > 0.02 ? startTime : 0;
    this.render();
    const modeLabel = drawMode === 'line'
      ? '直線'
      : (drawMode === 'bezier' ? `${waypoints.length}点・ベジェ` : `${waypoints.length}点・フリーハンド`);
    this.showToast(`✨ ${targetObj.name}: ${startTime.toFixed(1)}秒〜${endTime.toFixed(1)}秒（${modeLabel}）を設定しました`);
  }

  setupTransport() {
    this.btnPlay.addEventListener('click', () => this.togglePlay(false));
    if (this.btnPlayAll) {
      this.btnPlayAll.addEventListener('click', () => {
        if (this.state.isPlaying) {
          this.pause();
          this.showToast('⏹ 再生をとめました');
        } else {
          this.playAllFromBeginning();
        }
      });
    }
    this.btnRewind.addEventListener('click', () => this.rewind());
    this.btnStop.addEventListener('click', () => this.stop());

    this.btnPrevKf.addEventListener('click', () => this.jumpToNeighborKeyframe(-1));
    this.btnNextKf.addEventListener('click', () => this.jumpToNeighborKeyframe(1));

    const toggleLoopState = () => {
      this.state.isLooping = !this.state.isLooping;
      this.btnLoop?.classList.toggle('active', this.state.isLooping);
      document.getElementById('btn-ribbon-loop')?.classList.toggle('active', this.state.isLooping);
      document.getElementById('fs-btn-loop')?.classList.toggle('active', this.state.isLooping);
    };
    this.btnLoop.addEventListener('click', toggleLoopState);
    document.getElementById('btn-ribbon-loop')?.addEventListener('click', toggleLoopState);
    document.getElementById('btn-ribbon-play-scene')?.addEventListener('click', () => this.togglePlay(false));
    document.getElementById('btn-ribbon-stop')?.addEventListener('click', () => this.stop());
    document.getElementById('btn-ribbon-rewind')?.addEventListener('click', () => this.rewind());

    this.durationInput.addEventListener('change', (e) => {
      let val = parseFloat(e.target.value);
      if (isNaN(val) || val < 0.5) val = 0.5;
      if (val > 30) val = 30;
      this.updateCurrentStageDuration(val);
    });

    this.toggleOnionSkin.addEventListener('click', () => {
      this.state.onionSkinEnabled = !this.state.onionSkinEnabled;
      this.toggleOnionSkin.classList.toggle('active', this.state.onionSkinEnabled);
      this.render();
    });

    this.toggleMotionPath.addEventListener('click', () => {
      this.state.motionPathEnabled = !this.state.motionPathEnabled;
      this.toggleMotionPath.classList.toggle('active', this.state.motionPathEnabled);
      this.render();
    });

    if (this.togglePathType) {
      this.togglePathType.addEventListener('click', () => {
        this.state.pathType = this.state.pathType === 'bezier' ? 'linear' : 'bezier';
        this.syncPathTypeButtons();
        this.render();
      });
    }
  }

  setupInspector() {
    this.inspectorPanel = document.getElementById('inspector-panel');
    this.sceneInspectorForm = document.getElementById('scene-inspector-form');
    this.objectInspectorForm = document.getElementById('object-inspector-form');
    this.propName = document.getElementById('prop-name');
    this.propPosX = document.getElementById('prop-pos-x');
    this.propPosY = document.getElementById('prop-pos-y');
    this.propWidth = document.getElementById('prop-width');
    this.propHeight = document.getElementById('prop-height');
    this.propRotation = document.getElementById('prop-rotation');
    this.propOpacity = document.getElementById('prop-opacity');
    this.propStrokeWidth = document.getElementById('prop-stroke-width');
    this.propText = document.getElementById('prop-text');
    this.propFontSize = document.getElementById('prop-font-size');
    this.propShape = document.getElementById('prop-shape');
    this.propEasing = document.getElementById('prop-easing');
    this.propSpinEffect = document.getElementById('prop-spin-effect');
    this.motionSpinSelect = document.getElementById('motion-spin-select');

    this.fillSwatchesContainer = document.getElementById('fill-swatches');
    this.strokeSwatchesContainer = document.getElementById('stroke-swatches');
    this.propCustomFill = document.getElementById('prop-custom-fill');
    this.propCustomStroke = document.getElementById('prop-custom-stroke');

    this.btnGroup = document.getElementById('btn-group-action');
    this.btnUngroup = document.getElementById('btn-ungroup-action');
    this.btnDeleteKf = document.getElementById('btn-delete-keyframe');
    this.btnInspectAddKf = document.getElementById('btn-inspect-add-kf');

    this.renderColorSwatches();

    const updateCurrentKfProp = (field, val) => {
      const obj = this.getPrimarySelectedObject();
      if (!obj) return;
      const kf = this.getSelectedOrActiveKeyframe(obj);
      if (!kf) return;
      kf[field] = val;
      this.syncAutoEndKeyframe(obj, kf.time);
      this.render();
    };

    if (this.propName) {
      this.propName.addEventListener('input', (e) => {
        const obj = this.getPrimarySelectedObject();
        if (obj) { obj.name = e.target.value; this.render(); }
      });
    }
    if (this.propPosX) this.propPosX.addEventListener('input', (e) => updateCurrentKfProp('x', parseFloat(e.target.value) || 0));
    if (this.propPosY) this.propPosY.addEventListener('input', (e) => updateCurrentKfProp('y', parseFloat(e.target.value) || 0));
    if (this.propWidth) this.propWidth.addEventListener('input', (e) => updateCurrentKfProp('width', parseFloat(e.target.value) || 20));
    if (this.propHeight) this.propHeight.addEventListener('input', (e) => updateCurrentKfProp('height', parseFloat(e.target.value) || 20));
    if (this.propRotation) this.propRotation.addEventListener('input', (e) => updateCurrentKfProp('rotation', parseFloat(e.target.value) || 0));
    const propSkewX = document.getElementById('prop-skew-x');
    if (propSkewX) propSkewX.addEventListener('input', (e) => updateCurrentKfProp('skewX', parseFloat(e.target.value) || 0));
    const propSkewY = document.getElementById('prop-skew-y');
    if (propSkewY) propSkewY.addEventListener('input', (e) => updateCurrentKfProp('skewY', parseFloat(e.target.value) || 0));
    if (this.propOpacity) this.propOpacity.addEventListener('input', (e) => updateCurrentKfProp('opacity', parseFloat(e.target.value)));

    // 動き方リボン：パスライン設定（直線 / ベジェ曲線 / フリーハンド切替対応） ＆ 操作
    document.getElementById('btn-draw-motion-path')?.addEventListener('click', () => {
      if (this.state.selectedObjectIds.length === 0) {
        this.showToast('先に動かしたいパーツをステージでタップしてえらんでね！');
        return;
      }
      const targetId = this.state.selectedObjectIds[0];
      this.hideQuickBar();
      this.stage?.startPathDrawMode(targetId);
      this.showToast('📏 上のバーで「直線・ベジェ曲線・フリーハンド」を選んでね');
    });
    document.querySelectorAll('#stage-path-draw-banner [data-path-draw-mode]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.stage?.setPathDrawMode(btn.getAttribute('data-path-draw-mode'));
      });
    });
    document.getElementById('btn-path-undo-pt')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stage?.undoLastPathPoint();
    });
    document.getElementById('btn-path-commit')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stage?.commitPathDraw();
    });
    document.getElementById('btn-cancel-path-draw')?.addEventListener('click', () => {
      this.stage?.cancelPathDrawMode();
    });
    ['path-draw-start-select', 'path-draw-dur-select'].forEach(selId => {
      const sel = document.getElementById(selId);
      if (sel) {
        sel.addEventListener('pointerdown', (e) => e.stopPropagation());
        sel.addEventListener('mousedown', (e) => e.stopPropagation());
      }
    });

    if (this.propCustomFill) {
      this.propCustomFill.addEventListener('input', (e) => this.applyColorToSelected('fillColor', e.target.value));
    }
    if (this.propCustomStroke) {
      this.propCustomStroke.addEventListener('input', (e) => this.applyColorToSelected('strokeColor', e.target.value));
    }

    if (this.propStrokeWidth) {
      this.propStrokeWidth.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value) || 0;
        this.state.selectedObjectIds.forEach(id => {
          const o = this.getCurrentStage().objects.find(x => x.id === id);
          if (o) {
            o.strokeWidth = val;
            const kf = this.getSelectedOrActiveKeyframe(o);
            if (kf) {
              kf.strokeWidth = val;
              this.syncAutoEndKeyframe(o, kf.time);
            }
          }
        });
        this.render();
      });
    }

    if (this.propText) {
      this.propText.addEventListener('input', (e) => {
        const obj = this.getPrimarySelectedObject();
        if (obj && obj.type === SHAPE_TYPES.TEXT) {
          const val = e.target.value;
          obj.text = val;
          const kf = this.getSelectedOrActiveKeyframe(obj);
          if (kf) kf.text = val;
          this.render();
        }
      });

      this.propText.addEventListener('blur', () => {
        const obj = this.getPrimarySelectedObject();
        if (obj && obj.type === SHAPE_TYPES.TEXT) {
          if (!this.propText.value.trim()) {
            const defaultText = 'テキスト';
            this.propText.value = defaultText;
            obj.text = defaultText;
            const kf = this.getSelectedOrActiveKeyframe(obj);
            if (kf) kf.text = defaultText;
            this.render();
          }
        }
      });

      this.propText.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          const obj = this.getPrimarySelectedObject();
          if (obj && obj.type === SHAPE_TYPES.TEXT) {
            if (!this.propText.value.trim()) {
              const defaultText = 'テキスト';
              this.propText.value = defaultText;
              obj.text = defaultText;
              const kf = this.getSelectedOrActiveKeyframe(obj);
              if (kf) kf.text = defaultText;
              this.render();
            }
          }
          this.propText.blur();
        }
      });
    }

    // 文字サイズは setupTextStyleBindings() 内の .text-font-size-input で一括連動

    const propTextTransition = document.getElementById('prop-text-transition');
    if (propTextTransition) {
      propTextTransition.addEventListener('change', (e) => {
        const obj = this.getPrimarySelectedObject();
        if (obj && obj.type === SHAPE_TYPES.TEXT) {
          const val = e.target.value;
          this.saveHistory('文字変化方法の変更');
          obj.textTransition = val;
          (obj.keyframes || []).forEach(k => { k.textTransition = val; });
          this.render();
          this.showToast(val === 'fade' ? '✨ 文字変化: フェードに設定' : '⚡ 文字変化: パッと切り替えに設定');
        }
      });
    }

    // テキスト水平揃え (左 / 中央 / 右)
    const alignHGroup = document.getElementById('btn-group-text-align-h');
    if (alignHGroup) {
      alignHGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-align-h]');
        if (!btn) return;
        this.setTextAlign(btn.getAttribute('data-align-h'));
      });
    }

    // テキスト垂直揃え (上 / 中央 / 下)
    const alignVGroup = document.getElementById('btn-group-text-align-v');
    if (alignVGroup) {
      alignVGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-align-v]');
        if (!btn) return;
        this.setVerticalAlign(btn.getAttribute('data-align-v'));
      });
    }

    if (this.propShape) this.propShape.addEventListener('change', (e) => this.changeShape(e.target.value));
    if (this.propEasing) this.propEasing.addEventListener('change', (e) => updateCurrentKfProp('easing', e.target.value));

    const handleSpinEffectChange = (spin) => {
      if (this.state.selectedObjectIds.length === 0) return;
      this.saveHistory('移動効果変更');
      const stage = this.getCurrentStage();
      this.state.selectedObjectIds.forEach(id => {
        const obj = stage.objects.find(o => o.id === id);
        if (!obj) return;
        obj.spinEffect = spin;
        const kf = this.getSelectedOrActiveKeyframe(obj);
        if (kf) {
          kf.spinEffect = spin;
        }
      });
      if (this.propSpinEffect) this.propSpinEffect.value = spin;
      if (this.motionSpinSelect) this.motionSpinSelect.value = spin;
      const label = spin === 'cw' ? '↷ 右回りスピン (時計回り)' : spin === 'ccw' ? '↶ 左回りスピン (反時計回り)' : 'そのまま進む (通常)';
      this.showToast(`🌀 移動効果: ${label} に設定`);
      this.render();
    };

    if (this.propSpinEffect) {
      this.propSpinEffect.addEventListener('change', (e) => handleSpinEffectChange(e.target.value));
    }
    if (this.motionSpinSelect) {
      this.motionSpinSelect.addEventListener('change', (e) => handleSpinEffectChange(e.target.value));
    }

    if (this.btnGroup) this.btnGroup.addEventListener('click', () => this.groupSelected());
    if (this.btnUngroup) this.btnUngroup.addEventListener('click', () => this.ungroupSelected());
    if (this.btnDeleteKf) {
      this.btnDeleteKf.addEventListener('click', () => {
        const obj = this.getPrimarySelectedObject();
        if (obj && this.state.selectedKeyframeId) {
          this.deleteKeyframe(obj.id, this.state.selectedKeyframeId);
        }
      });
    }
    if (this.btnInspectAddKf) {
      this.btnInspectAddKf.addEventListener('click', () => {
        this.state.selectedObjectIds.forEach(id => this.addKeyframeAtCurrentTime(id));
      });
    }

    const btnFadeIn = document.getElementById('btn-add-fade-in');
    if (btnFadeIn) {
      btnFadeIn.addEventListener('click', () => {
        if (this.state.selectedObjectIds.length === 0) {
          this.showToast('オブジェクトを選択してください');
          return;
        }
        this.state.selectedObjectIds.forEach(id => this.addFadeIn(id));
      });
    }

    const btnFadeOut = document.getElementById('btn-add-fade-out');
    if (btnFadeOut) {
      btnFadeOut.addEventListener('click', () => {
        if (this.state.selectedObjectIds.length === 0) {
          this.showToast('オブジェクトを選択してください');
          return;
        }
        this.state.selectedObjectIds.forEach(id => this.addFadeOut(id));
      });
    }

    // 重なり順（配置）ボタン
    const btnBringFront = document.getElementById('btn-bring-front');
    const btnBringForward = document.getElementById('btn-bring-forward');
    const btnSendBackward = document.getElementById('btn-send-backward');
    const btnSendBack = document.getElementById('btn-send-back');

    if (btnBringFront) btnBringFront.addEventListener('click', () => this.bringToFront());
    if (btnBringForward) btnBringForward.addEventListener('click', () => this.bringForward());
    if (btnSendBackward) btnSendBackward.addEventListener('click', () => this.sendBackward());
    if (btnSendBack) btnSendBack.addEventListener('click', () => this.sendToBack());

    // 整列ボタン
    const alignBindings = [
      { id: 'btn-align-left', type: 'left' },
      { id: 'btn-align-center-h', type: 'center-h' },
      { id: 'btn-align-right', type: 'right' },
      { id: 'btn-distribute-h', type: 'distribute-h' },
      { id: 'btn-align-top', type: 'top' },
      { id: 'btn-align-center-v', type: 'center-v' },
      { id: 'btn-align-bottom', type: 'bottom' },
      { id: 'btn-distribute-v', type: 'distribute-v' }
    ];

    alignBindings.forEach(b => {
      const el = document.getElementById(b.id);
      if (el) {
        el.addEventListener('click', () => this.alignSelectedObjects(b.type));
      }
    });

    // シーン設定: ステージサイズ テンプレートボタン
    const aspectPresetBtns = document.querySelectorAll('[data-aspect-preset]');
    aspectPresetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = btn.getAttribute('data-aspect-preset');
        const chkApplyAll = document.getElementById('chk-apply-all-stages');
        const applyAll = chkApplyAll ? chkApplyAll.checked : true;
        if (preset === '16:9') this.setStageDimensions(800, 450, '16:9', applyAll);
        else if (preset === '9:16') this.setStageDimensions(450, 800, '9:16', applyAll);
        else if (preset === '1:1') this.setStageDimensions(600, 600, '1:1', applyAll);
        else if (preset === '4:3') this.setStageDimensions(800, 600, '4:3', applyAll);
      });
    });

    // シーン設定: カスタム幅・高さ「適用」ボタン
    const btnApplyStageDim = document.getElementById('btn-apply-stage-dim');
    if (btnApplyStageDim) {
      btnApplyStageDim.addEventListener('click', () => {
        const w = parseInt(document.getElementById('prop-stage-width')?.value) || 800;
        const h = parseInt(document.getElementById('prop-stage-height')?.value) || 450;
        const chkApplyAll = document.getElementById('chk-apply-all-stages');
        const applyAll = chkApplyAll ? chkApplyAll.checked : true;
        this.setStageDimensions(w, h, 'custom', applyAll);
      });
    }

    // 上部リボンの「色・形」「動き方」「画面デザイン」コントロールの連携
    document.getElementById('ribbon-custom-fill')?.addEventListener('input', (e) => this.applyColorToSelected('fillColor', e.target.value));
    document.getElementById('ribbon-custom-stroke')?.addEventListener('input', (e) => this.applyColorToSelected('strokeColor', e.target.value));
    document.getElementById('ribbon-stroke-width')?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value) || 0;
      this.state.selectedObjectIds.forEach(id => {
        const o = this.getCurrentStage().objects.find(x => x.id === id);
        if (o) {
          o.strokeWidth = val;
          const kf = this.getSelectedOrActiveKeyframe(o);
          if (kf) kf.strokeWidth = val;
        }
      });
      this.render();
    });
    document.getElementById('ribbon-prop-shape')?.addEventListener('change', (e) => this.changeShape(e.target.value));
    document.getElementById('ribbon-btn-edit-text')?.addEventListener('click', () => {
      const obj = this.getPrimarySelectedObject();
      if (obj && obj.type === SHAPE_TYPES.TEXT && this.stage) {
        const el = this.stage.layerObjects.querySelector(`[data-obj-id="${obj.id}"]`);
        this.stage.startInlineTextEdit(obj, el);
      }
    });
    document.getElementById('ribbon-btn-rot-90')?.addEventListener('click', () => this.handleRotateRelative(90));
    document.getElementById('ribbon-btn-rot-free')?.addEventListener('click', () => this.openRotateDialog());
    document.getElementById('ribbon-btn-skew')?.addEventListener('click', () => this.openSkewDialog());
    document.getElementById('ribbon-btn-fade-in')?.addEventListener('click', () => {
      this.state.selectedObjectIds.forEach(id => this.addFadeIn(id));
    });
    document.getElementById('ribbon-btn-fade-out')?.addEventListener('click', () => {
      this.state.selectedObjectIds.forEach(id => this.addFadeOut(id));
    });
    document.getElementById('ribbon-btn-front')?.addEventListener('click', () => this.bringToFront());
    document.getElementById('ribbon-btn-back')?.addEventListener('click', () => this.sendToBack());
    document.getElementById('ribbon-btn-gap-x-minus')?.addEventListener('click', () => this.adjustGroupSpacing('x', -12));
    document.getElementById('ribbon-btn-gap-x-plus')?.addEventListener('click', () => this.adjustGroupSpacing('x', 12));
    document.getElementById('ribbon-btn-gap-y-minus')?.addEventListener('click', () => this.adjustGroupSpacing('y', -12));
    document.getElementById('ribbon-btn-gap-y-plus')?.addEventListener('click', () => this.adjustGroupSpacing('y', 12));

    document.getElementById('ribbon-prop-easing')?.addEventListener('change', (e) => {
      const obj = this.getPrimarySelectedObject();
      if (!obj) return;
      const kf = this.getSelectedOrActiveKeyframe(obj);
      if (kf) {
        kf.easing = e.target.value;
        this.render();
      }
    });
    document.getElementById('ribbon-btn-add-kf')?.addEventListener('click', () => {
      if (this.state.selectedObjectIds.length === 0) {
        this.showToast('先にステージ上のパーツを1つタップしてえらんでね！');
        return;
      }
      this.state.selectedObjectIds.forEach(id => this.addKeyframeAtCurrentTime(id));
    });
    document.getElementById('ribbon-btn-del-kf')?.addEventListener('click', () => {
      const obj = this.getPrimarySelectedObject();
      if (obj && this.state.selectedKeyframeId) {
        this.deleteKeyframe(obj.id, this.state.selectedKeyframeId);
      }
    });

    document.getElementById('ribbon-scene-name')?.addEventListener('input', (e) => {
      const stage = this.getCurrentStage();
      if (stage) {
        stage.name = e.target.value || 'シーン';
        this.stageManager.render();
      }
    });
    document.getElementById('btn-ribbon-apply-dim')?.addEventListener('click', () => {
      const w = parseInt(document.getElementById('ribbon-stage-width')?.value) || 800;
      const h = parseInt(document.getElementById('ribbon-stage-height')?.value) || 450;
      const chkApplyAll = document.getElementById('chk-apply-all-stages');
      const applyAll = chkApplyAll ? chkApplyAll.checked : true;
      this.setStageDimensions(w, h, 'custom', applyAll);
    });
  }

  setTheme(theme, silent = false) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('wak_theme', t); } catch (e) {}

    const iconEl = document.getElementById('theme-toggle-icon');
    if (iconEl) iconEl.textContent = t === 'light' ? '🌙' : '☀️';

    document.getElementById('btn-theme-dark')?.classList.toggle('active', t === 'dark');
    document.getElementById('btn-theme-light')?.classList.toggle('active', t === 'light');

    if (this.timeline && this.timeline.render) {
      this.timeline.render();
    }
    if (!silent) {
      this.showToast(t === 'light' ? '☀️ ライトテーマにしました' : '🌙 ダークテーマにしました');
    }
  }

  openFullscreenPlay() {
    const overlay = document.getElementById('fullscreen-player-overlay');
    const host = document.getElementById('fs-stage-host');
    if (!overlay || !host || !this.stage || !this.stage.svg) return;

    this.isFullscreenPlaying = true;
    overlay.style.display = 'flex';

    // 補助レイヤー（選択枠・軌跡・残像）を一時非表示にして作品だけ美しく再生
    if (this.stage.layerSelection) this.stage.layerSelection.style.display = 'none';
    if (this.stage.layerMotion) this.stage.layerMotion.style.display = 'none';
    if (this.stage.layerGhost) this.stage.layerGhost.style.display = 'none';
    if (this.stage.emptyHint) this.stage.emptyHint.style.display = 'none';

    host.appendChild(this.stage.svg);

    document.getElementById('fs-btn-loop')?.classList.toggle('active', this.state.isLooping);

    // タブバー・アドレスバーを隠せる端末（PC Chrome・Android・対応iPadOS Safari）ではネイティブ全画面も同期リクエスト
    const docEl = document.documentElement;
    const reqFs = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (reqFs) {
      try { Promise.resolve(reqFs.call(docEl)).catch(() => {}); } catch (e) {}
    }

    if (this.state.stages.length > 0) {
      this.state.currentStageId = this.state.stages[0].id;
      this.state.currentTime = 0;
    }
    this.play(true);
  }

  closeFullscreenPlay() {
    const overlay = document.getElementById('fullscreen-player-overlay');
    if (!this.isFullscreenPlaying && (!overlay || overlay.style.display === 'none')) return;
    this.isFullscreenPlaying = false;

    try {
      this.pause();
    } catch (e) {}

    if (overlay) overlay.style.display = 'none';

    try {
      const wrapper = this.stage?.container?.querySelector('.stage-wrapper');
      if (wrapper && this.stage && this.stage.svg && this.stage.svg.parentNode !== wrapper) {
        wrapper.insertBefore(this.stage.svg, wrapper.firstChild);
      }
      if (this.stage?.layerSelection) this.stage.layerSelection.style.display = '';
      if (this.stage?.layerMotion) this.stage.layerMotion.style.display = '';
      if (this.stage?.layerGhost) this.stage.layerGhost.style.display = '';
    } catch (e) {}

    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) {
      const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
      if (exitFs) {
        try { Promise.resolve(exitFs.call(document)).catch(() => {}); } catch (e) {}
      }
    }

    this.render();
    requestAnimationFrame(() => this.stage?.updateStageLayout());
  }

  // --- 動画ファイル書き出し ＆ ロイロノート共有（まとめて / シーン別対応） ---
  setupVideoExportModal() {
    const overlay = document.getElementById('modal-video-export-overlay');
    if (!overlay) return;

    document.getElementById('btn-close-video-modal')?.addEventListener('click', () => this.closeVideoExportModal());
    document.getElementById('btn-cancel-video-modal')?.addEventListener('click', () => this.closeVideoExportModal());
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.closeVideoExportModal();
    });

    document.querySelectorAll('.video-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (this.activeVideoExportCancel) return;
        const mode = btn.getAttribute('data-video-mode') || 'all';
        this.setVideoExportMode(mode);
      });
    });

    document.getElementById('btn-start-video-export')?.addEventListener('click', () => this.startVideoExport());
    document.getElementById('chk-video-include-grid')?.addEventListener('change', () => {
      const canvasEl = document.getElementById('video-export-canvas');
      const firstStage = this.state.stages[0];
      if (canvasEl && firstStage && canvasEl.style.display !== 'none') {
        const w = canvasEl.width || 800;
        const h = canvasEl.height || 450;
        const includeGrid = !!document.getElementById('chk-video-include-grid')?.checked;
        VideoExporter.drawStageFrame(canvasEl.getContext('2d'), firstStage, 0, w, h, this.state.pathType, new Map(), { includeGrid });
      }
    });

    document.getElementById('btn-download-video')?.addEventListener('click', () => {
      const vidBase = this.getVideoFileBaseName();
      if (this.videoExportMode === 'per-stage' && this.exportedStageVideos.length > 0) {
        this.exportedStageVideos.forEach((item, idx) => {
          setTimeout(() => {
            this.downloadSingleVideoBlob(item.url, item.extension, `${vidBase}_${idx + 1}_${item.stageName}`);
          }, idx * 250);
        });
        this.showToast(`💾 ${this.exportedStageVideos.length}本の動画ファイルを「${vidBase}_...」で順番に保存します`);
        return;
      }
      if (!this.exportedVideoUrl || !this.exportedVideoResult) return;
      const ext = this.exportedVideoResult.extension || 'mp4';
      this.downloadSingleVideoBlob(this.exportedVideoUrl, ext, vidBase);
      this.showToast(`💾 「${vidBase}.${ext}」を保存しました`);
    });

    document.getElementById('btn-share-video')?.addEventListener('click', async () => {
      if (!this.exportedVideoResult || !this.exportedVideoResult.blob) return;
      await this.shareSingleVideoFile(
        this.exportedVideoResult.blob,
        this.exportedVideoResult.mimeType,
        this.exportedVideoResult.extension,
        this.getVideoFileBaseName(),
        this.exportedVideoUrl
      );
    });
  }

  downloadSingleVideoBlob(url, extension, filenameBase) {
    if (!url) return;
    const ext = extension || 'mp4';
    const safeName = String(filenameBase || 'アニメ作品').replace(/[\\/:*?"<>|]/g, '_');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  async shareSingleVideoFile(blob, mimeType, extension, filenameBase, fallbackUrl) {
    const ext = extension || 'mp4';
    const mime = mimeType || (ext === 'mp4' ? 'video/mp4' : 'video/webm');
    const safeName = String(filenameBase || 'アニメ作品').replace(/[\\/:*?"<>|]/g, '_');
    const file = new File([blob], `${safeName}.${ext}`, { type: mime });

    if (navigator.share) {
      try {
        // ロイロノートに不要な文字カードを作らせないため、files のみを渡す
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });
          this.showToast('📤 動画ファイルを共有しました！');
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    this.downloadSingleVideoBlob(fallbackUrl || URL.createObjectURL(blob), ext, safeName);
    this.showToast('ℹ️ このブラウザは直接共有に非対応のため、動画ファイルを保存しました');
  }

  setVideoExportMode(mode) {
    this.videoExportMode = mode === 'per-stage' ? 'per-stage' : 'all';
    document.querySelectorAll('.video-mode-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-video-mode') === this.videoExportMode);
    });
    const extHint = document.getElementById('video-filename-ext-hint');
    if (extHint) {
      extHint.textContent = this.videoExportMode === 'per-stage' ? '_1_シーン名.mp4' : '.mp4';
    }

    const previewBox = document.getElementById('video-preview-box');
    const perStageList = document.getElementById('video-per-stage-list');
    const btnDownload = document.getElementById('btn-download-video');
    const btnShare = document.getElementById('btn-share-video');
    const shareTip = document.getElementById('video-share-tip');
    const btnStart = document.getElementById('btn-start-video-export');

    this.revokeExportedVideo();
    if (previewBox) previewBox.style.display = this.videoExportMode === 'all' ? 'flex' : 'none';
    if (perStageList) {
      perStageList.innerHTML = '';
      perStageList.style.display = 'none';
    }
    const canvasEl = document.getElementById('video-export-canvas');
    const playerEl = document.getElementById('video-preview-player');
    if (canvasEl) canvasEl.style.display = 'block';
    if (playerEl) {
      playerEl.pause();
      playerEl.style.display = 'none';
    }
    if (btnDownload) {
      btnDownload.style.display = 'none';
      btnDownload.textContent = '💾 動画ファイルを保存';
    }
    if (btnShare) btnShare.style.display = 'none';
    if (shareTip) shareTip.style.display = 'none';
    if (btnStart) {
      btnStart.disabled = false;
      btnStart.textContent = this.videoExportMode === 'per-stage'
        ? `🎬 シーン別(${this.state.stages.length}本)を作成`
        : '🎬 動画を作成する';
    }
  }

  openVideoExportModal() {
    if (this.state.isPlaying) this.pause();

    const overlay = document.getElementById('modal-video-export-overlay');
    const canvasEl = document.getElementById('video-export-canvas');
    const progressWrap = document.getElementById('video-progress-wrap');
    const progressFill = document.getElementById('video-export-progress-fill');
    const statusEl = document.getElementById('video-export-status');

    if (!overlay || !canvasEl) return;

    this.setVideoExportMode(this.videoExportMode || 'all');

    const vidNameInput = document.getElementById('video-filename-input');
    if (vidNameInput) {
      vidNameInput.value = this.getProjectFileBaseName();
    }

    if (progressWrap) progressWrap.style.display = 'none';
    if (progressFill) progressFill.style.width = '0%';
    if (statusEl) statusEl.textContent = '準備中...';

    // シーン1の先頭フレームをプレビュー表示
    const firstStage = this.state.stages[0];
    if (firstStage) {
      const w = Math.max(200, Math.round((firstStage.width || 800) / 2) * 2);
      const h = Math.max(200, Math.round((firstStage.height || 450) / 2) * 2);
      canvasEl.width = w;
      canvasEl.height = h;
      const ctx = canvasEl.getContext('2d');
      const includeGrid = !!document.getElementById('chk-video-include-grid')?.checked;
      VideoExporter.drawStageFrame(ctx, firstStage, 0, w, h, this.state.pathType, new Map(), { includeGrid });
    }

    overlay.style.display = 'flex';
  }

  closeVideoExportModal() {
    if (this.activeVideoExportCancel) {
      this.activeVideoExportCancel();
      this.activeVideoExportCancel = null;
    }
    const overlay = document.getElementById('modal-video-export-overlay');
    const playerEl = document.getElementById('video-preview-player');
    if (playerEl) playerEl.pause();
    if (overlay) overlay.style.display = 'none';
    this.revokeExportedVideo();
  }

  revokeExportedVideo() {
    if (this.exportedVideoUrl) {
      URL.revokeObjectURL(this.exportedVideoUrl);
      this.exportedVideoUrl = null;
    }
    this.exportedVideoResult = null;
    if (Array.isArray(this.exportedStageVideos)) {
      this.exportedStageVideos.forEach(v => {
        if (v && v.url) URL.revokeObjectURL(v.url);
      });
    }
    this.exportedStageVideos = [];
  }

  async startVideoExport() {
    const canvasEl = document.getElementById('video-export-canvas');
    const previewBox = document.getElementById('video-preview-box');
    const playerEl = document.getElementById('video-preview-player');
    const perStageList = document.getElementById('video-per-stage-list');
    const progressWrap = document.getElementById('video-progress-wrap');
    const progressFill = document.getElementById('video-export-progress-fill');
    const statusEl = document.getElementById('video-export-status');
    const shareTip = document.getElementById('video-share-tip');
    const btnStart = document.getElementById('btn-start-video-export');
    const btnDownload = document.getElementById('btn-download-video');
    const btnShare = document.getElementById('btn-share-video');

    if (!canvasEl) return;

    if (this.activeVideoExportCancel) {
      this.activeVideoExportCancel();
      this.activeVideoExportCancel = null;
    }
    this.revokeExportedVideo();

    if (btnDownload) btnDownload.style.display = 'none';
    if (btnShare) btnShare.style.display = 'none';
    if (shareTip) shareTip.style.display = 'none';
    if (progressWrap) progressWrap.style.display = 'flex';
    if (progressFill) progressFill.style.width = '0%';
    if (statusEl) statusEl.textContent = '動画の録画を準備しています...';
    if (btnStart) {
      btnStart.disabled = true;
      btnStart.textContent = '⏳ 動画を作成中...';
    }

    try {
      const includeGrid = !!document.getElementById('chk-video-include-grid')?.checked;
      this.audioEngine?.unlock();
      if ((this.state.audioTracks || []).length > 0) {
        await this.audioEngine.preloadTracks(this.state.audioTracks);
      }
      const { map: stageOffsets, totalDuration } = this.audioEngine.computeStageOffsets(this.state.stages);

      if (this.videoExportMode === 'per-stage') {
        if (previewBox) previewBox.style.display = 'none';
        if (perStageList) {
          perStageList.innerHTML = '';
          perStageList.style.display = 'flex';
        }
        const total = this.state.stages.length;
        for (let i = 0; i < total; i++) {
          const stg = this.state.stages[i];
          const off = stageOffsets.get(stg.id);
          const audioSchedule = off
            ? this.audioEngine.buildSchedule(this.state.stages, this.state.audioTracks, off.start, off.end, 1.0)
            : [];
          const job = await VideoExporter.exportAllStages(
            [stg],
            this.state.pathType,
            canvasEl,
            (ratio, _s, _t, elapsed, totalDur) => {
              const overall = ((i + ratio) / total) * 100;
              if (progressFill) progressFill.style.width = `${Math.round(overall)}%`;
              if (statusEl) {
                statusEl.textContent = `録画中 (${i + 1}/${total})：${stg.name || `シーン ${i + 1}`} (${elapsed.toFixed(1)}秒 / ${totalDur.toFixed(1)}秒)`;
              }
            },
            { includeGrid, audioSchedule }
          );
          this.activeVideoExportCancel = job.cancel;
          const result = await job.promise;
          this.activeVideoExportCancel = null;

          const url = URL.createObjectURL(result.blob);
          const item = {
            stageName: stg.name || `シーン ${i + 1}`,
            duration: stg.duration || 5.0,
            blob: result.blob,
            mimeType: result.mimeType,
            extension: result.extension,
            url
          };
          this.exportedStageVideos.push(item);

          if (perStageList) {
            const kb = Math.max(1, Math.round(result.blob.size / 1024));
            const card = document.createElement('div');
            card.className = 'video-stage-card';
            card.innerHTML = `
              <video class="video-stage-thumb" src="${url}" controls playsinline muted></video>
              <div class="video-stage-meta">
                <div class="video-stage-title">${i + 1}. ${item.stageName}</div>
                <div class="video-stage-sub">${item.duration.toFixed(1)}秒 ・ .${item.extension.toUpperCase()} ・ 約${kb} KB</div>
              </div>
              <div class="video-stage-actions">
                <button type="button" class="btn btn-secondary btn-xs btn-stage-vid-save">💾 保存</button>
                <button type="button" class="btn btn-present btn-xs btn-stage-vid-share">📤 ロイロへ</button>
              </div>
            `;
            card.querySelector('.btn-stage-vid-save')?.addEventListener('click', () => {
              const name = `${this.getVideoFileBaseName()}_${i + 1}_${item.stageName}`;
              this.downloadSingleVideoBlob(item.url, item.extension, name);
              this.showToast(`💾 「${name}.${item.extension}」を保存しました`);
            });
            card.querySelector('.btn-stage-vid-share')?.addEventListener('click', () => {
              const name = `${this.getVideoFileBaseName()}_${i + 1}_${item.stageName}`;
              this.shareSingleVideoFile(item.blob, item.mimeType, item.extension, name, item.url);
            });
            perStageList.appendChild(card);
          }
        }

        if (progressFill) progressFill.style.width = '100%';
        if (statusEl) {
          statusEl.textContent = `✅ 全 ${total} シーンの動画が完成しました！個別に保存・ロイロノート共有できます。`;
        }
        if (btnDownload) {
          btnDownload.textContent = `💾 すべて保存 (${total}本)`;
          btnDownload.style.display = 'inline-flex';
        }
        if (shareTip) shareTip.style.display = 'block';
        if (btnStart) {
          btnStart.disabled = false;
          btnStart.textContent = '🔄 作り直す';
        }
        this.showToast(`🎬 シーン別の動画(${total}本)が完成しました！`);
      } else {
        if (previewBox) previewBox.style.display = 'flex';
        if (perStageList) perStageList.style.display = 'none';
        canvasEl.style.display = 'block';
        if (playerEl) {
          playerEl.pause();
          playerEl.style.display = 'none';
        }

        const audioSchedule = this.audioEngine.buildSchedule(this.state.stages, this.state.audioTracks, 0, totalDuration, 1.0);
        const job = await VideoExporter.exportAllStages(
          this.state.stages,
          this.state.pathType,
          canvasEl,
          (ratio, sceneNum, totalScenes, elapsed, totalDur) => {
            if (progressFill) progressFill.style.width = `${Math.round(ratio * 100)}%`;
            if (statusEl) {
              statusEl.textContent = `録画中... シーン ${sceneNum}/${totalScenes} (${elapsed.toFixed(1)}秒 / ${totalDur.toFixed(1)}秒)`;
            }
          },
          { includeGrid, audioSchedule }
        );
        this.activeVideoExportCancel = job.cancel;
        const result = await job.promise;
        this.activeVideoExportCancel = null;

        this.exportedVideoResult = result;
        this.exportedVideoUrl = URL.createObjectURL(result.blob);

        canvasEl.style.display = 'none';
        if (playerEl) {
          playerEl.src = this.exportedVideoUrl;
          playerEl.style.display = 'block';
          playerEl.load();
        }
        if (progressFill) progressFill.style.width = '100%';
        if (statusEl) {
          const kb = Math.max(1, Math.round(result.blob.size / 1024));
          statusEl.textContent = `✅ 動画が完成しました！ (.${result.extension.toUpperCase()} / 約${kb} KB)`;
        }
        if (btnDownload) {
          btnDownload.textContent = '💾 動画ファイルを保存';
          btnDownload.style.display = 'inline-flex';
        }
        if (btnShare) btnShare.style.display = 'inline-flex';
        if (shareTip) shareTip.style.display = 'block';
        if (btnStart) {
          btnStart.disabled = false;
          btnStart.textContent = '🔄 動画を作り直す';
        }
        this.showToast('🎬 動画が完成しました！保存やロイロノート共有ができます');
      }
    } catch (err) {
      this.activeVideoExportCancel = null;
      if (err && err.message === 'CANCELLED') return;
      if (statusEl) {
        statusEl.textContent = `⚠️ 書き出しできませんでした: ${err?.message || err}`;
      }
      if (btnStart) {
        btnStart.disabled = false;
        btnStart.textContent = this.videoExportMode === 'per-stage'
          ? `🎬 シーン別(${this.state.stages.length}本)を作成`
          : '🎬 動画を作成する';
      }
      this.showToast('⚠️ 動画の作成に失敗しました');
    }
  }

  // --- ステージサイズ管理 ---
  setStageDimensions(width, height, preset = 'custom', applyAll = true) {
    width = Math.max(200, Math.min(3840, parseInt(width) || 800));
    height = Math.max(200, Math.min(2160, parseInt(height) || 450));

    this.saveHistory(`サイズ変更 (${width}×${height})`);

    if (applyAll) {
      this.state.stages.forEach(s => {
        s.width = width;
        s.height = height;
        s.aspectPreset = preset;
      });
    } else {
      const cur = this.getCurrentStage();
      if (cur) {
        cur.width = width;
        cur.height = height;
        cur.aspectPreset = preset;
      }
    }

    const wrapper = document.querySelector('.stage-wrapper');
    if (wrapper) {
      wrapper.style.setProperty('--stage-aspect-ratio', `${width} / ${height}`);
    }

    this.updateStageDimensionUI(width, height, preset);
    this.showToast(`📺 ステージサイズを ${width} × ${height} に変更しました`);
    this.render();
  }

  updateStageDimensionUI(width, height, preset) {
    const stage = this.getCurrentStage();
    const w = width ?? (stage?.width || 800);
    const h = height ?? (stage?.height || 450);
    const p = preset ?? (stage?.aspectPreset || '16:9');

    const stageAspectSelect = document.getElementById('stage-aspect-select');
    if (stageAspectSelect) {
      stageAspectSelect.value = p || 'custom';
    }
    const propStageWidth = document.getElementById('prop-stage-width');
    const propStageHeight = document.getElementById('prop-stage-height');
    if (propStageWidth) propStageWidth.value = w;
    if (propStageHeight) propStageHeight.value = h;
    const ribStageWidth = document.getElementById('ribbon-stage-width');
    const ribStageHeight = document.getElementById('ribbon-stage-height');
    if (ribStageWidth) ribStageWidth.value = w;
    if (ribStageHeight) ribStageHeight.value = h;

    const presetBtns = document.querySelectorAll('[data-aspect-preset]');
    presetBtns.forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-aspect-preset') === p);
    });
  }

  updateHistoryButtons() {
    if (this.btnUndo) {
      this.btnUndo.disabled = this.undoStack.length === 0;
      const lastAction = this.undoStack.length > 0 ? this.undoStack[this.undoStack.length - 1].actionName : '';
      this.btnUndo.title = lastAction ? `元に戻す: ${lastAction} (Ctrl+Z)` : '元に戻す (Ctrl+Z)';
    }
    if (this.btnRedo) {
      this.btnRedo.disabled = this.redoStack.length === 0;
      const nextAction = this.redoStack.length > 0 ? this.redoStack[this.redoStack.length - 1].actionName : '';
      this.btnRedo.title = nextAction ? `やり直し: ${nextAction} (Ctrl+Y)` : 'やり直し (Ctrl+Y)';
    }
  }

  renderColorSwatches() {
    const ribFill = document.getElementById('ribbon-fill-swatches');
    const ribStroke = document.getElementById('ribbon-stroke-swatches');

    if (this.fillSwatchesContainer) this.fillSwatchesContainer.innerHTML = '';
    if (this.strokeSwatchesContainer) this.strokeSwatchesContainer.innerHTML = '';
    if (ribFill) ribFill.innerHTML = '';
    if (ribStroke) ribStroke.innerHTML = '';

    CLASSIC_8_COLORS.forEach(c => {
      if (this.fillSwatchesContainer) {
        const fillBtn = document.createElement('button');
        fillBtn.className = 'color-swatch-btn';
        fillBtn.style.backgroundColor = c.value;
        fillBtn.style.borderColor = c.border;
        fillBtn.dataset.color = c.value.toLowerCase();
        fillBtn.title = `中の色: ${c.name}`;
        fillBtn.addEventListener('click', () => this.applyColorToSelected('fillColor', c.value));
        this.fillSwatchesContainer.appendChild(fillBtn);
      }
      if (this.strokeSwatchesContainer) {
        const strokeBtn = document.createElement('button');
        strokeBtn.className = 'color-swatch-btn';
        strokeBtn.style.backgroundColor = c.value;
        strokeBtn.style.borderColor = c.border;
        strokeBtn.dataset.color = c.value.toLowerCase();
        strokeBtn.title = `ふち色: ${c.name}`;
        strokeBtn.addEventListener('click', () => this.applyColorToSelected('strokeColor', c.value));
        this.strokeSwatchesContainer.appendChild(strokeBtn);
      }
      if (ribFill) {
        const rfBtn = document.createElement('button');
        rfBtn.type = 'button';
        rfBtn.className = 'bg-swatch-btn';
        rfBtn.style.backgroundColor = c.value;
        rfBtn.style.borderColor = c.border;
        rfBtn.dataset.color = c.value.toLowerCase();
        rfBtn.title = `中の色: ${c.name}`;
        rfBtn.addEventListener('click', () => this.applyColorToSelected('fillColor', c.value));
        ribFill.appendChild(rfBtn);
      }
      if (ribStroke) {
        const rsBtn = document.createElement('button');
        rsBtn.type = 'button';
        rsBtn.className = 'bg-swatch-btn';
        rsBtn.style.backgroundColor = c.value;
        rsBtn.style.borderColor = c.border;
        rsBtn.dataset.color = c.value.toLowerCase();
        rsBtn.title = `ふち色: ${c.name}`;
        rsBtn.addEventListener('click', () => this.applyColorToSelected('strokeColor', c.value));
        ribStroke.appendChild(rsBtn);
      }
    });
  }

  applyColorToSelected(field, colorValue) {
    if (this.state.selectedObjectIds.length === 0) return;
    this.saveHistory('色変更');
    const normColor = normalizeColor(colorValue);
    this.state.selectedObjectIds.forEach(id => {
      const o = this.getCurrentStage().objects.find(x => x.id === id);
      if (o) {
        o[field] = normColor;
        const kf = this.getSelectedOrActiveKeyframe(o);
        if (kf) {
          kf[field] = normColor;
          this.syncAutoEndKeyframe(o, kf.time);
        }
      }
    });
    this.render();
  }

  // --- トースト通知 ---
  showToast(text, duration = 1600) {
    if (!this.toastEl) this.toastEl = document.getElementById('toast-message');
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.style.display = 'flex';
    requestAnimationFrame(() => this.toastEl.classList.add('show'));
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
      setTimeout(() => {
        if (!this.toastEl.classList.contains('show')) {
          this.toastEl.style.display = 'none';
        }
      }, 200);
    }, duration);
  }

  // --- Undo / Redo 履歴管理 ---
  saveHistory(actionName = '操作') {
    const snapshot = {
      actionName,
      stages: JSON.parse(JSON.stringify(this.state.stages)),
      currentStageId: this.state.currentStageId,
      selectedObjectIds: [...this.state.selectedObjectIds],
      currentTime: this.state.currentTime,
      pathType: this.state.pathType
    };
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this.updateHistoryButtons();
  }

  undo() {
    if (this.undoStack.length === 0) {
      this.showToast('これ以上元に戻せません');
      return;
    }
    const current = {
      stages: JSON.parse(JSON.stringify(this.state.stages)),
      currentStageId: this.state.currentStageId,
      selectedObjectIds: [...this.state.selectedObjectIds],
      currentTime: this.state.currentTime,
      pathType: this.state.pathType
    };
    this.redoStack.push(current);

    const prev = this.undoStack.pop();
    this.restoreSnapshot(prev);
    this.showToast(`↶ 元に戻しました: ${prev.actionName || ''}`);
  }

  redo() {
    if (this.redoStack.length === 0) {
      this.showToast('これ以上やり直せません');
      return;
    }
    const current = {
      stages: JSON.parse(JSON.stringify(this.state.stages)),
      currentStageId: this.state.currentStageId,
      selectedObjectIds: [...this.state.selectedObjectIds],
      currentTime: this.state.currentTime,
      pathType: this.state.pathType
    };
    this.undoStack.push(current);

    const next = this.redoStack.pop();
    this.restoreSnapshot(next);
    this.showToast('↷ やり直しました');
  }

  restoreSnapshot(snap) {
    this.state.stages = snap.stages;
    this.state.currentStageId = snap.currentStageId;
    this.state.selectedObjectIds = snap.selectedObjectIds || [];
    this.state.currentTime = snap.currentTime ?? 0;
    if (snap.pathType) this.state.pathType = snap.pathType;

    const stage = this.getCurrentStage();
    if (this.durationInput && stage) this.durationInput.value = stage.duration;
    if (this.stageBgColorInput && stage) this.stageBgColorInput.value = stage.backgroundColor || '#ffffff';
    if (this.sidebarBgColorInput && stage) this.sidebarBgColorInput.value = stage.backgroundColor || '#ffffff';

    if (stage) {
      const sw = stage.width || 800;
      const sh = stage.height || 450;
      const wrapper = document.querySelector('.stage-wrapper');
      if (wrapper) {
        wrapper.style.setProperty('--stage-aspect-ratio', `${sw} / ${sh}`);
      }
      this.updateStageDimensionUI(sw, sh, stage.aspectPreset);
    }

    this.updateHistoryButtons();
    this.render();
  }

  // --- クリップボード (Ctrl+C, Ctrl+X, Ctrl+V) ---
  copySelected() {
    const ids = this.state.selectedObjectIds;
    if (ids.length === 0) {
      this.showToast('コピーするオブジェクトを選択してください');
      return;
    }
    const stage = this.getCurrentStage();
    const objs = stage.objects.filter(o => ids.includes(o.id));
    if (objs.length === 0) return;

    this.clipboard = JSON.parse(JSON.stringify(objs));
    this.pasteCount = 0;
    this.showToast(`📋 コピーしました (${objs.length}個)`);
  }

  cutSelected() {
    const ids = this.state.selectedObjectIds;
    if (ids.length === 0) {
      this.showToast('切り取るオブジェクトを選択してください');
      return;
    }
    const stage = this.getCurrentStage();
    const objs = stage.objects.filter(o => ids.includes(o.id));
    if (objs.length === 0) return;

    this.saveHistory('切り取り');
    this.clipboard = JSON.parse(JSON.stringify(objs));
    this.pasteCount = 0;

    stage.objects = stage.objects.filter(o => !ids.includes(o.id));
    this.state.selectedObjectIds = [];
    this.state.selectedKeyframeId = null;
    this.showToast(`✂️ 切り取りました (${objs.length}個)`);
    this.render();
  }

  pasteClipboard() {
    if (!this.clipboard || this.clipboard.length === 0) {
      this.showToast('クリップボードは空です');
      return;
    }

    this.saveHistory('貼り付け');
    this.pasteCount = (this.pasteCount || 0) + 1;
    const offset = 20 * (this.pasteCount % 10);

    const stage = this.getCurrentStage();
    const newIds = [];

    this.clipboard.forEach(item => {
      const clone = JSON.parse(JSON.stringify(item));
      clone.id = `obj_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      clone.name = `${item.name} コピー`;
      clone.groupId = null;

      clone.keyframes.forEach(kf => {
        kf.id = `kf_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
        kf.x += offset;
        kf.y += offset;
      });

      stage.objects.push(clone);
      newIds.push(clone.id);
    });

    this.setSelection(newIds);
    this.showToast(`📋 貼り付けました (${newIds.length}個)`);
  }

  // --- 再生ショートカット制御 ---
  playAllFromBeginning() {
    this.pause();
    if (this.state.stages.length > 0) {
      this.state.currentStageId = this.state.stages[0].id;
      this.state.currentTime = 0;
      this.play(true);
      this.showToast('▶ 最初から全シーン通し再生 (Shift+Space)');
    }
  }

  togglePlayCurrentStage() {
    if (this.state.isPlaying) {
      this.pause();
      this.showToast('⏸ 一時停止 (Space)');
    } else {
      const stage = this.getCurrentStage();
      if (this.state.currentTime >= stage.duration) {
        this.state.currentTime = 0;
      }
      this.play(false);
      this.showToast('▶ 現在位置から再生 (Space)');
    }
  }

  setupKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

      // 0. 矢印キーによる微調整移動 (1px / Shift併用で10px)
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (this.state.selectedObjectIds.length > 0) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          let dx = 0, dy = 0;
          if (e.code === 'ArrowUp') dy = -step;
          else if (e.code === 'ArrowDown') dy = step;
          else if (e.code === 'ArrowLeft') dx = -step;
          else if (e.code === 'ArrowRight') dx = step;
          this.nudgeSelectedObjects(dx, dy);
          return;
        }
      }

      // 1. Space / Shift + Space
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.shiftKey) {
          // Shift + Space: 一番最初のスライドの一番最初のフレームから全シーン再生
          this.playAllFromBeginning();
        } else {
          // Space: 今再生ヘッドがあるところから現在のシーンを再生/一時停止
          this.togglePlayCurrentStage();
        }
        return;
      }

      // 2. Escape: 全画面再生終了、再生中は停止、または選択解除
      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.stage?.isDrawingMotionPath) {
          this.stage.cancelPathDrawMode();
        } else if (this._kfPointPopover && this._kfPointPopover.style.display !== 'none') {
          this.closeKfPointPopover();
        } else if (this._simpleDrawer && this._simpleDrawer.style.display !== 'none') {
          this.closeSimpleDrawer();
        } else if (this.isFullscreenPlaying) {
          this.closeFullscreenPlay();
        } else if (document.body.classList.contains('stage-edit-fullscreen')) {
          this.toggleStageFocusMode(false);
        } else if (this.state.isPlaying || this.state.isPlayingAllStages) {
          this.pause();
          this.showToast('⏹ 再生を停止しました');
        } else {
          this.setSelection([]);
        }
        return;
      }

      // 3. Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y
      const isZ = e.code === 'KeyZ' || e.key?.toLowerCase() === 'z';
      const isY = e.code === 'KeyY' || e.key?.toLowerCase() === 'y';

      if ((e.ctrlKey || e.metaKey) && isZ) {
        e.preventDefault();
        if (e.shiftKey) {
          this.redo();
        } else {
          this.undo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && isY) {
        e.preventDefault();
        this.redo();
        return;
      }

      // 4. Ctrl+C: コピー
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyC') {
        e.preventDefault();
        this.copySelected();
        return;
      }

      // 5. Ctrl+X: カット
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyX') {
        e.preventDefault();
        this.cutSelected();
        return;
      }

      // 6. Ctrl+V: 貼り付け
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyV') {
        e.preventDefault();
        this.pasteClipboard();
        return;
      }

      // 7. Delete / Backspace: 選択中オブジェクト または シーン削除
      if (e.code === 'Delete' || e.code === 'Backspace') {
        e.preventDefault();
        if (this.state.selectedKeyframeId && this.state.selectedObjectIds.length === 1) {
          this.deleteKeyframe(this.state.selectedObjectIds[0], this.state.selectedKeyframeId);
        } else if (this.state.selectedObjectIds.length > 0) {
          this.deleteSelected();
        } else {
          // オブジェクト未選択時: 現在のシーン（ステージ）を削除
          if (this.state.stages.length > 1) {
            const currentStage = this.getCurrentStage();
            if (confirm(`現在のシーン「${currentStage.name}」を削除しますか？`)) {
              this.deleteStage(this.state.currentStageId);
            }
          } else {
            this.showToast('シーンは最低1つ必要です');
          }
        }
        return;
      }

      // 8. 重なり順 (Z-Order) ショートカット
      if ((e.ctrlKey || e.metaKey) && (e.code === 'BracketRight' || e.key === ']')) {
        e.preventDefault();
        if (e.shiftKey) this.bringToFront();
        else this.bringForward();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.code === 'BracketLeft' || e.key === '[')) {
        e.preventDefault();
        if (e.shiftKey) this.sendToBack();
        else this.sendBackward();
        return;
      }

      // 9. Ctrl+G / Ctrl+Shift+G: グループ化 / 解除
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyG') {
        e.preventDefault();
        if (e.shiftKey) this.ungroupSelected();
        else this.groupSelected();
        return;
      }

      // 9. Ctrl+D: 複製
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyD') {
        e.preventDefault();
        this.duplicateSelected(25, 25);
        return;
      }

      // 10. Ctrl+S: ZIP保存
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') {
        e.preventDefault();
        this.exportProjectZip();
        return;
      }

      // 11. Home: 最初に戻る
      if (e.code === 'Home') {
        e.preventDefault();
        this.rewind();
        return;
      }
    });

    window.addEventListener('keyup', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.isNudging = false;
      }
    });
  }

  // --- 矢印キーによる微調整移動 (Nudge) ---
  nudgeSelectedObjects(dx, dy) {
    const ids = this.state.selectedObjectIds;
    if (ids.length === 0 || (dx === 0 && dy === 0)) return;

    if (!this.isNudging) {
      this.saveHistory('位置微調整');
      this.isNudging = true;
    }
    clearTimeout(this.nudgeTimer);
    this.nudgeTimer = setTimeout(() => {
      this.isNudging = false;
    }, 450);

    const objects = this.getCurrentStage().objects;
    const currentTime = this.state.currentTime;

    ids.forEach(objId => {
      const obj = objects.find(o => o.id === objId);
      if (!obj || obj.locked) return;

      const curState = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
      const newX = Math.round(curState.x + dx);
      const newY = Math.round(curState.y + dy);

      const hasZeroKf = obj.keyframes.some(k => Math.abs(k.time) < 0.01);
      if (!hasZeroKf && currentTime > 0.05) {
        obj.keyframes.push({
          id: `kf_${Date.now()}_0_${objId}`,
          time: 0.0,
          x: curState.x,
          y: curState.y,
          width: curState.width,
          height: curState.height,
          rotation: curState.rotation || 0,
          opacity: curState.opacity ?? 1,
          fillColor: curState.fillColor,
          strokeColor: curState.strokeColor,
          strokeWidth: curState.strokeWidth,
          shape: curState.shape,
          text: curState.text,
          fontSize: curState.fontSize,
          spinEffect: obj.spinEffect || 'none',
          easing: 'linear'
        });
      }

      const existingKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
      if (existingKf) {
        existingKf.x = newX;
        existingKf.y = newY;
      } else {
        obj.keyframes.push({
          id: `kf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          time: currentTime,
          x: newX,
          y: newY,
          width: curState.width,
          height: curState.height,
          rotation: curState.rotation || 0,
          opacity: curState.opacity ?? 1,
          fillColor: curState.fillColor,
          strokeColor: curState.strokeColor,
          strokeWidth: curState.strokeWidth,
          shape: curState.shape,
          text: curState.text,
          fontSize: curState.fontSize,
          easing: 'easeInOut'
        });
        obj.keyframes.sort((a, b) => a.time - b.time);
      }
    });

    this.render();
  }

  switchStage(stageId) {
    if (this.state.currentStageId === stageId) return;
    this.pause();
    this.state.currentStageId = stageId;
    this.state.currentTime = 0;
    this.state.selectedObjectIds = [];
    this.state.selectedKeyframeId = null;

    const stage = this.getCurrentStage();
    if (this.durationInput) this.durationInput.value = stage.duration;
    if (this.stageBgColorInput) this.stageBgColorInput.value = stage.backgroundColor || '#ffffff';

    this.render();
  }

  addNewStage() {
    this.saveHistory('シーン追加');
    const newIdx = this.state.stages.length + 1;
    const newStage = {
      id: `stage_${Date.now()}`,
      name: `シーン ${newIdx}`,
      duration: 5.0,
      backgroundColor: '#ffffff',
      backgroundImage: null,
      objects: []
    };
    this.state.stages.push(newStage);
    this.switchStage(newStage.id);
  }

  addContinuationStage(sourceStageId = this.state.currentStageId) {
    const sourceIdx = this.state.stages.findIndex(s => s.id === sourceStageId);
    const sourceStage = sourceIdx >= 0 ? this.state.stages[sourceIdx] : this.getCurrentStage();
    if (!sourceStage) return;

    this.saveHistory('つづきからシーン作成');
    const endTime = Math.max(0.5, sourceStage.duration || 5.0);
    const newDur = Math.min(30, Math.max(0.5, endTime));
    const idMap = new Map();
    const groupIdMap = new Map();
    const continuedObjects = [];

    (sourceStage.objects || []).forEach((obj, idx) => {
      const endState = evaluateObjectAtTime(obj, endTime, this.state.pathType);
      if (endState.visible === false || (endState.opacity !== undefined && endState.opacity <= 0.02)) {
        return;
      }

      const newObjId = `obj_${Date.now()}_${idx}_${Math.floor(Math.random() * 10000)}`;
      idMap.set(obj.id, newObjId);

      let newGroupId = null;
      if (obj.groupId) {
        if (!groupIdMap.has(obj.groupId)) {
          groupIdMap.set(obj.groupId, `grp_${Date.now()}_${groupIdMap.size + 1}`);
        }
        newGroupId = groupIdMap.get(obj.groupId);
      }

      const initKf = this._makeKeyframe(endState, obj, 0, {
        opacity: endState.opacity ?? 1,
        easing: 'linear'
      });
      const autoEndKf = this._makeKeyframe(endState, obj, newDur, {
        opacity: endState.opacity ?? 1,
        autoEnd: true,
        easing: 'linear'
      });

      continuedObjects.push({
        id: newObjId,
        name: obj.name,
        type: obj.type,
        imageUrl: obj.imageUrl || null,
        visible: obj.visible !== false,
        locked: !!obj.locked,
        fillColor: initKf.fillColor,
        strokeColor: initKf.strokeColor,
        strokeWidth: initKf.strokeWidth,
        text: initKf.text,
        fontSize: initKf.fontSize,
        fontFamily: initKf.fontFamily,
        textAlign: initKf.textAlign,
        verticalAlign: initKf.verticalAlign,
        textBgColor: initKf.textBgColor,
        textBorderColor: initKf.textBorderColor,
        textBorderWidth: initKf.textBorderWidth,
        textTransition: obj.textTransition || 'fade',
        spinEffect: obj.spinEffect || 'none',
        groupId: newGroupId,
        groupName: obj.groupName || null,
        _oldLeaderId: obj.groupLeaderId || null,
        groupOffsetX: obj.groupOffsetX || 0,
        groupOffsetY: obj.groupOffsetY || 0,
        keyframes: [initKf, autoEndKf]
      });
    });

    // グループ代表IDを新しいシーン内の生存オブジェクトへ付け替え
    const byGroup = new Map();
    continuedObjects.forEach(o => {
      if (o.groupId) {
        if (!byGroup.has(o.groupId)) byGroup.set(o.groupId, []);
        byGroup.get(o.groupId).push(o);
      }
    });
    byGroup.forEach(members => {
      if (members.length < 2) {
        members.forEach(m => {
          m.groupId = null;
          m.groupName = null;
          m.groupLeaderId = null;
          m.groupOffsetX = 0;
          m.groupOffsetY = 0;
          delete m._oldLeaderId;
        });
        return;
      }
      const mappedLeaderId = idMap.get(members[0]._oldLeaderId);
      const leader = members.find(m => m.id === mappedLeaderId) || members[0];
      const lx = leader.keyframes[0].x;
      const ly = leader.keyframes[0].y;
      members.forEach(m => {
        m.groupLeaderId = leader.id;
        m.groupOffsetX = Math.round((m.keyframes[0].x - lx) * 10) / 10;
        m.groupOffsetY = Math.round((m.keyframes[0].y - ly) * 10) / 10;
        delete m._oldLeaderId;
      });
    });
    continuedObjects.forEach(o => { delete o._oldLeaderId; });

    const newIdx = this.state.stages.length + 1;
    const newStage = {
      id: `stage_${Date.now()}`,
      name: `シーン ${newIdx}`,
      duration: newDur,
      width: sourceStage.width || 800,
      height: sourceStage.height || 450,
      aspectPreset: sourceStage.aspectPreset || '16:9',
      backgroundColor: sourceStage.backgroundColor || '#ffffff',
      backgroundImage: sourceStage.backgroundImage || null,
      gridVisible: sourceStage.gridVisible !== false,
      objects: continuedObjects
    };

    const insertIdx = sourceIdx >= 0 ? sourceIdx + 1 : this.state.stages.length;
    this.state.stages.splice(insertIdx, 0, newStage);
    this.switchStage(newStage.id);
    this.renderSimpleScenesList?.();
    this.showToast(`➡️ 最後の状態（${continuedObjects.length}個）を引き継いで「${newStage.name}」を作りました`);
  }

  duplicateStage(stageId) {
    const target = this.state.stages.find(s => s.id === stageId);
    if (!target) return;

    this.saveHistory('シーン複製');
    const clonedObjects = JSON.parse(JSON.stringify(target.objects));
    clonedObjects.forEach(obj => {
      obj.id = `obj_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      obj.keyframes.forEach(kf => {
        kf.id = `kf_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      });
    });

    const newStage = {
      id: `stage_${Date.now()}`,
      name: `${target.name} (複製)`,
      duration: target.duration,
      backgroundColor: target.backgroundColor,
      backgroundImage: target.backgroundImage,
      objects: clonedObjects
    };

    const targetIdx = this.state.stages.findIndex(s => s.id === stageId);
    this.state.stages.splice(targetIdx + 1, 0, newStage);
    this.switchStage(newStage.id);
  }

  deleteStage(stageId) {
    if (this.state.stages.length <= 1) {
      alert('シーンは最低1つ必要です。');
      return;
    }
    if (confirm('このシーンをけしますか？')) {
      this.saveHistory('シーン削除');
      const idx = this.state.stages.findIndex(s => s.id === stageId);
      this.state.stages = this.state.stages.filter(s => s.id !== stageId);
      const nextIdx = Math.max(0, idx - 1);
      this.switchStage(this.state.stages[nextIdx].id);
    }
  }

  renameStage(stageId) {
    const stage = this.state.stages.find(s => s.id === stageId);
    if (!stage) return;
    const newName = prompt('シーンの新しい名前を入力してください:', stage.name);
    if (newName && newName.trim()) {
      this.saveHistory('シーン名変更');
      stage.name = newName.trim();
      this.render();
    }
  }

  setSelection(ids) {
    this.quickBarOpen = false;
    this.state.selectedObjectIds = ids;
    this.state.selectedKeyframeId = null;
    this.render();
  }

  getExistingGroupCount() {
    const objects = this.getCurrentStage().objects;
    const names = new Set(objects.map(o => o.groupName).filter(Boolean));
    return names.size;
  }

  flattenTracks(tracks) {
    const res = [];
    tracks.forEach(t => {
      if (t.type === 'object') res.push(t.object);
      else if (t.type === 'group') res.push(...t.members);
    });
    return res;
  }

  moveGroupLayerUp(groupId) {
    const stage = this.getCurrentStage();
    const tracks = this.timeline ? this.timeline.buildTrackList(stage.objects) : [];
    const trackIdx = tracks.findIndex(t => t.type === 'group' && t.groupId === groupId);
    if (trackIdx <= 0) return;
    this.saveHistory('グループを前面へ移動');
    const temp = tracks[trackIdx];
    tracks[trackIdx] = tracks[trackIdx - 1];
    tracks[trackIdx - 1] = temp;
    stage.objects = this.flattenTracks(tracks);
    this.showToast('↑ グループを前面へ移動しました');
    this.render();
  }

  moveGroupLayerDown(groupId) {
    const stage = this.getCurrentStage();
    const tracks = this.timeline ? this.timeline.buildTrackList(stage.objects) : [];
    const trackIdx = tracks.findIndex(t => t.type === 'group' && t.groupId === groupId);
    if (trackIdx === -1 || trackIdx >= tracks.length - 1) return;
    this.saveHistory('グループを背面へ移動');
    const temp = tracks[trackIdx];
    tracks[trackIdx] = tracks[trackIdx + 1];
    tracks[trackIdx + 1] = temp;
    stage.objects = this.flattenTracks(tracks);
    this.showToast('↓ グループを背面へ移動しました');
    this.render();
  }

  moveObjectLayerUp(objId) {
    const stage = this.getCurrentStage();
    const tracks = this.timeline ? this.timeline.buildTrackList(stage.objects) : [];
    let insideGroup = null;
    let childIdx = -1;
    for (const t of tracks) {
      if (t.type === 'group') {
        const idx = t.members.findIndex(m => m.id === objId);
        if (idx !== -1) {
          insideGroup = t;
          childIdx = idx;
          break;
        }
      }
    }
    if (insideGroup) {
      if (childIdx > 0) {
        this.saveHistory('オブジェクトを前面へ移動');
        const temp = insideGroup.members[childIdx];
        insideGroup.members[childIdx] = insideGroup.members[childIdx - 1];
        insideGroup.members[childIdx - 1] = temp;
        stage.objects = this.flattenTracks(tracks);
        this.showToast('↑ オブジェクトを前面へ移動しました');
        this.render();
      }
      return;
    }
    const trackIdx = tracks.findIndex(t => t.type === 'object' && t.object.id === objId);
    if (trackIdx > 0) {
      this.saveHistory('オブジェクトを前面へ移動');
      const temp = tracks[trackIdx];
      tracks[trackIdx] = tracks[trackIdx - 1];
      tracks[trackIdx - 1] = temp;
      stage.objects = this.flattenTracks(tracks);
      this.showToast('↑ オブジェクトを前面へ移動しました');
      this.render();
    }
  }

  moveObjectLayerDown(objId) {
    const stage = this.getCurrentStage();
    const tracks = this.timeline ? this.timeline.buildTrackList(stage.objects) : [];
    let insideGroup = null;
    let childIdx = -1;
    for (const t of tracks) {
      if (t.type === 'group') {
        const idx = t.members.findIndex(m => m.id === objId);
        if (idx !== -1) {
          insideGroup = t;
          childIdx = idx;
          break;
        }
      }
    }
    if (insideGroup) {
      if (childIdx < insideGroup.members.length - 1) {
        this.saveHistory('オブジェクトを背面へ移動');
        const temp = insideGroup.members[childIdx];
        insideGroup.members[childIdx] = insideGroup.members[childIdx + 1];
        insideGroup.members[childIdx + 1] = temp;
        stage.objects = this.flattenTracks(tracks);
        this.showToast('↓ オブジェクトを背面へ移動しました');
        this.render();
      }
      return;
    }
    const trackIdx = tracks.findIndex(t => t.type === 'object' && t.object.id === objId);
    if (trackIdx !== -1 && trackIdx < tracks.length - 1) {
      this.saveHistory('オブジェクトを背面へ移動');
      const temp = tracks[trackIdx];
      tracks[trackIdx] = tracks[trackIdx + 1];
      tracks[trackIdx + 1] = temp;
      stage.objects = this.flattenTracks(tracks);
      this.showToast('↓ オブジェクトを背面へ移動しました');
      this.render();
    }
  }

  groupSelected() {
    const ids = this.state.selectedObjectIds;
    if (ids.length < 2) return;
    this.saveHistory('グループ化');
    const newGroupId = `group_${Date.now()}`;
    const groupNum = this.getExistingGroupCount() + 1;
    const groupName = `グループ ${groupNum}`;
    const stage = this.getCurrentStage();
    const objects = stage.objects;
    const currentTime = this.state.currentTime;

    let minIdx = objects.length;
    ids.forEach(id => {
      const idx = objects.findIndex(o => o.id === id);
      if (idx !== -1 && idx < minIdx) minIdx = idx;
    });

    const leaderId = ids[0];
    const leaderObj = objects.find(o => o.id === leaderId);
    const leaderState = leaderObj ? evaluateObjectAtTime(leaderObj, currentTime, this.state.pathType) : { x: 0, y: 0 };

    const selectedObjs = [];
    ids.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        const st = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
        obj.groupId = newGroupId;
        obj.groupName = groupName;
        obj.groupLeaderId = leaderId;
        obj.groupOffsetX = id === leaderId ? 0 : Math.round((st.x - leaderState.x) * 10) / 10;
        obj.groupOffsetY = id === leaderId ? 0 : Math.round((st.y - leaderState.y) * 10) / 10;
        selectedObjs.push(obj);
      }
    });

    const remaining = objects.filter(o => !ids.includes(o.id));
    remaining.splice(minIdx, 0, ...selectedObjs);
    stage.objects = remaining;

    this.syncGroupFromLeader(newGroupId);

    if (this.timeline && this.timeline.expandedGroups) {
      this.timeline.expandedGroups.delete(newGroupId);
    }

    this.showToast(`🔗 ${groupName} にまとめました (${ids.length}個・1つの動きとして連動)`);
    this.render();
  }

  // 先頭（最初に選んだ）オブジェクトのタイムライン・動きに合わせてメンバー全員を同期
  syncGroupFromLeader(groupId) {
    if (!groupId) return;
    const stage = this.getCurrentStage();
    if (!stage) return;
    const members = (stage.objects || []).filter(o => o.groupId === groupId);
    if (members.length < 2) return;

    const leader = members.find(m => m.id === m.groupLeaderId);
    if (!leader || !leader.keyframes || leader.keyframes.length === 0) return;

    leader.keyframes.sort((a, b) => a.time - b.time);

    members.forEach((m) => {
      if (m.id === leader.id) return;
      if (m.groupOffsetX === undefined || m.groupOffsetY === undefined) {
        const mk0 = m.keyframes && m.keyframes[0];
        const lk0 = leader.keyframes[0];
        m.groupOffsetX = mk0 ? Math.round((mk0.x - lk0.x) * 10) / 10 : 0;
        m.groupOffsetY = mk0 ? Math.round((mk0.y - lk0.y) * 10) / 10 : 0;
      }

      const baseKf = (m.keyframes && m.keyframes[0]) || {};
      const baseW = baseKf.width ?? 40;
      const baseH = baseKf.height ?? 40;
      const baseFill = baseKf.fillColor || m.fillColor || '#2563eb';
      const baseStroke = baseKf.strokeColor || m.strokeColor || '#ffffff';
      const baseStrokeW = baseKf.strokeWidth ?? m.strokeWidth ?? 2;
      const baseShape = baseKf.shape || m.type || 'rect';
      const baseText = baseKf.text ?? m.text ?? 'テキスト';
      const baseFontSize = baseKf.fontSize ?? m.fontSize ?? 24;

      m.keyframes = leader.keyframes.map((lkf, idx) => ({
        id: `kf_${Date.now()}_${idx}_${Math.floor(Math.random() * 10000)}`,
        time: lkf.time,
        autoEnd: !!lkf.autoEnd,
        x: Math.round((lkf.x + m.groupOffsetX) * 10) / 10,
        y: Math.round((lkf.y + m.groupOffsetY) * 10) / 10,
        width: m.keyframes?.[idx]?.width ?? baseW,
        height: m.keyframes?.[idx]?.height ?? baseH,
        rotation: lkf.rotation || 0,
        skewX: lkf.skewX || 0,
        skewY: lkf.skewY || 0,
        opacity: lkf.opacity ?? 1,
        fillColor: m.keyframes?.[idx]?.fillColor || baseFill,
        strokeColor: m.keyframes?.[idx]?.strokeColor || baseStroke,
        strokeWidth: m.keyframes?.[idx]?.strokeWidth ?? baseStrokeW,
        textBgColor: m.keyframes?.[idx]?.textBgColor ?? m.textBgColor ?? 'transparent',
        textBorderColor: m.keyframes?.[idx]?.textBorderColor ?? m.textBorderColor ?? 'transparent',
        textBorderWidth: m.keyframes?.[idx]?.textBorderWidth ?? m.textBorderWidth ?? 0,
        fontFamily: m.keyframes?.[idx]?.fontFamily ?? m.fontFamily,
        shape: m.keyframes?.[idx]?.shape || baseShape,
        text: m.keyframes?.[idx]?.text ?? baseText,
        fontSize: m.keyframes?.[idx]?.fontSize ?? baseFontSize,
        textAlign: m.textAlign || 'center',
        verticalAlign: m.verticalAlign || 'middle',
        textTransition: m.textTransition || 'fade',
        spinEffect: lkf.spinEffect || 'none',
        easing: lkf.easing || 'linear'
      }));
    });
  }

  ungroupSelected(targetGroupId = null) {
    const ids = this.state.selectedObjectIds;
    const objects = this.getCurrentStage().objects;
    this.saveHistory('グループ解除');

    if (targetGroupId) {
      objects.forEach(o => {
        if (o.groupId === targetGroupId) {
          o.groupId = null;
          o.groupName = null;
          o.groupLeaderId = null;
          delete o.groupOffsetX;
          delete o.groupOffsetY;
        }
      });
      if (this.timeline && this.timeline.expandedGroups) {
        this.timeline.expandedGroups.delete(targetGroupId);
      }
      this.showToast('⧈ グループ解除しました');
    } else {
      if (ids.length === 0) return;
      const removedGroupIds = new Set();
      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        if (obj && obj.groupId) {
          removedGroupIds.add(obj.groupId);
          obj.groupId = null;
          obj.groupName = null;
          obj.groupLeaderId = null;
          delete obj.groupOffsetX;
          delete obj.groupOffsetY;
        }
      });
      if (this.timeline && this.timeline.expandedGroups) {
        removedGroupIds.forEach(gid => this.timeline.expandedGroups.delete(gid));
      }
      this.showToast('⧈ グループ解除しました');
    }
    this.render();
  }

  toggleGroupVisible(groupId) {
    const objects = this.getCurrentStage().objects;
    const members = objects.filter(o => o.groupId === groupId);
    if (members.length === 0) return;
    const nextVis = !members.every(m => m.visible);
    members.forEach(m => m.visible = nextVis);
    this.render();
  }

  deleteGroup(groupId) {
    this.saveHistory('グループ削除');
    const stage = this.getCurrentStage();
    stage.objects = stage.objects.filter(o => o.groupId !== groupId);
    this.state.selectedObjectIds = this.state.selectedObjectIds.filter(id => {
      return stage.objects.some(o => o.id === id);
    });
    if (this.timeline && this.timeline.expandedGroups) {
      this.timeline.expandedGroups.delete(groupId);
    }
    this.showToast('🗑 グループを削除しました');
    this.render();
  }

  duplicateSelected(dx = 20, dy = 20) {
    const ids = this.state.selectedObjectIds;
    if (ids.length === 0) return;

    this.saveHistory('複製');
    const objects = this.getCurrentStage().objects;
    const newIds = [];

    ids.forEach(id => {
      const src = objects.find(o => o.id === id);
      if (src) {
        const clone = JSON.parse(JSON.stringify(src));
        clone.id = `obj_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
        clone.name = `${src.name} コピー`;
        clone.groupId = null;

        clone.keyframes.forEach(kf => {
          kf.id = `kf_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
          kf.x += dx;
          kf.y += dy;
        });

        objects.push(clone);
        newIds.push(clone.id);
      }
    });

    this.setSelection(newIds);
    this.showToast(`📋 複製しました (${newIds.length}個)`);
  }

  deleteSelected() {
    const ids = this.state.selectedObjectIds;
    if (ids.length === 0) return;

    this.saveHistory('削除');
    const stage = this.getCurrentStage();
    stage.objects = stage.objects.filter(o => !ids.includes(o.id));
    this.state.selectedObjectIds = [];
    this.state.selectedKeyframeId = null;
    this.showToast(`🗑️ 削除しました (${ids.length}個)`);
    this.render();
  }

  // --- オブジェクトの整列 (Alignment) ---
  getAlignName(type) {
    const names = {
      'left': '左揃え',
      'center-h': '水平中央揃え',
      'right': '右揃え',
      'distribute-h': '水平均等配置',
      'top': '上揃え',
      'center-v': '垂直中央揃え',
      'bottom': '下揃え',
      'distribute-v': '垂直均等配置'
    };
    return names[type] || '整列';
  }

  alignSelectedObjects(type) {
    const ids = this.state.selectedObjectIds;
    if (ids.length < 2) {
      this.showToast('整列には2つ以上のオブジェクトを選択してください');
      return;
    }

    const objects = this.getCurrentStage().objects;
    const currentTime = this.state.currentTime;
    const pathType = this.state.pathType;

    // 1. 各オブジェクトの現在位置・境界ボックスを取得
    const rawItems = ids.map(id => {
      const obj = objects.find(o => o.id === id);
      if (!obj) return null;
      const state = evaluateObjectAtTime(obj, currentTime, pathType);
      return {
        id,
        obj,
        state,
        left: state.x - state.width / 2,
        right: state.x + state.width / 2,
        top: state.y - state.height / 2,
        bottom: state.y + state.height / 2,
        cx: state.x,
        cy: state.y,
        width: state.width,
        height: state.height,
        groupId: obj.groupId || null
      };
    }).filter(Boolean);

    if (rawItems.length < 2) return;

    // 2. グループ単位（ユニット）への集約（グループ化されているものは1つのユニットとして扱う）
    let units = [];
    const groupMap = new Map();

    rawItems.forEach(item => {
      if (item.groupId) {
        if (!groupMap.has(item.groupId)) {
          const u = {
            isGroup: true,
            groupId: item.groupId,
            items: [],
            left: Infinity,
            right: -Infinity,
            top: Infinity,
            bottom: -Infinity
          };
          groupMap.set(item.groupId, u);
          units.push(u);
        }
        const u = groupMap.get(item.groupId);
        u.items.push(item);
        u.left = Math.min(u.left, item.left);
        u.right = Math.max(u.right, item.right);
        u.top = Math.min(u.top, item.top);
        u.bottom = Math.max(u.bottom, item.bottom);
      } else {
        units.push({
          isGroup: false,
          groupId: null,
          items: [item],
          left: item.left,
          right: item.right,
          top: item.top,
          bottom: item.bottom,
          cx: item.cx,
          cy: item.cy,
          width: item.width,
          height: item.height
        });
      }
    });

    // 選択された全オブジェクトが単一のグループに属している場合（units.length <= 1 && rawItems.length >= 2）は、
    // ユーザーは「グループ内の各オブジェクトを相互に整列したい」意図であるため、個々のオブジェクトをユニットとして扱う！
    if (units.length <= 1 && rawItems.length >= 2) {
      units = rawItems.map(item => ({
        isGroup: false,
        groupId: null,
        items: [item],
        left: item.left,
        right: item.right,
        top: item.top,
        bottom: item.bottom,
        cx: item.cx,
        cy: item.cy,
        width: item.width,
        height: item.height
      }));
    }

    units.forEach(u => {
      u.cx = (u.left + u.right) / 2;
      u.cy = (u.top + u.bottom) / 2;
      u.width = u.right - u.left;
      u.height = u.bottom - u.top;
    });

    const minLeft = Math.min(...units.map(i => i.left));
    const maxRight = Math.max(...units.map(i => i.right));
    const minTop = Math.min(...units.map(i => i.top));
    const maxBottom = Math.max(...units.map(i => i.bottom));
    const boundsCenterX = (minLeft + maxRight) / 2;
    const boundsCenterY = (minTop + maxBottom) / 2;

    const newPositions = [];

    if (type === 'left') {
      units.forEach(u => {
        const dx = minLeft - u.left;
        u.items.forEach(it => newPositions.push({ id: it.id, newX: it.cx + dx, newY: it.cy }));
      });
    } else if (type === 'center-h') {
      units.forEach(u => {
        const dx = boundsCenterX - u.cx;
        u.items.forEach(it => newPositions.push({ id: it.id, newX: it.cx + dx, newY: it.cy }));
      });
    } else if (type === 'right') {
      units.forEach(u => {
        const dx = maxRight - u.right;
        u.items.forEach(it => newPositions.push({ id: it.id, newX: it.cx + dx, newY: it.cy }));
      });
    } else if (type === 'top') {
      units.forEach(u => {
        const dy = minTop - u.top;
        u.items.forEach(it => newPositions.push({ id: it.id, newX: it.cx, newY: it.cy + dy }));
      });
    } else if (type === 'center-v') {
      units.forEach(u => {
        const dy = boundsCenterY - u.cy;
        u.items.forEach(it => newPositions.push({ id: it.id, newX: it.cx, newY: it.cy + dy }));
      });
    } else if (type === 'bottom') {
      units.forEach(u => {
        const dy = maxBottom - u.bottom;
        u.items.forEach(it => newPositions.push({ id: it.id, newX: it.cx, newY: it.cy + dy }));
      });
    } else if (type === 'distribute-h') {
      // 水平等間隔整列: 列（Column）をスマート検出
      const sortedByX = [...units].sort((a, b) => a.cx - b.cx);
      const cols = [];

      sortedByX.forEach(u => {
        if (cols.length === 0) {
          cols.push({ cx: u.cx, units: [u] });
        } else {
          const lastCol = cols[cols.length - 1];
          const threshold = Math.max(u.width * 0.6, 25);
          if (Math.abs(u.cx - lastCol.cx) <= threshold) {
            lastCol.units.push(u);
            lastCol.cx = lastCol.units.reduce((s, un) => s + un.cx, 0) / lastCol.units.length;
          } else {
            cols.push({ cx: u.cx, units: [u] });
          }
        }
      });

      if (cols.length < 3) {
        this.showToast('水平方向の列が2列以下のため、列間隔を維持しました');
        return;
      }

      const firstColX = cols[0].cx;
      const lastColX = cols[cols.length - 1].cx;
      const stepX = (lastColX - firstColX) / (cols.length - 1);

      cols.forEach((col, idx) => {
        const targetColX = firstColX + stepX * idx;
        const dx = targetColX - col.cx;
        col.units.forEach(u => {
          u.items.forEach(it => {
            newPositions.push({ id: it.id, newX: it.cx + dx, newY: it.cy });
          });
        });
      });
    } else if (type === 'distribute-v') {
      // 垂直等間隔整列: 行（Row）をスマート検出
      const sortedByY = [...units].sort((a, b) => a.cy - b.cy);
      const rows = [];

      sortedByY.forEach(u => {
        if (rows.length === 0) {
          rows.push({ cy: u.cy, units: [u] });
        } else {
          const lastRow = rows[rows.length - 1];
          const threshold = Math.max(u.height * 0.6, 25);
          if (Math.abs(u.cy - lastRow.cy) <= threshold) {
            lastRow.units.push(u);
            lastRow.cy = lastRow.units.reduce((s, un) => s + un.cy, 0) / lastRow.units.length;
          } else {
            rows.push({ cy: u.cy, units: [u] });
          }
        }
      });

      if (rows.length < 3) {
        this.showToast('垂直方向の行が2行以下のため、行間隔を維持しました');
        return;
      }

      const firstRowY = rows[0].cy;
      const lastRowY = rows[rows.length - 1].cy;
      const stepY = (lastRowY - firstRowY) / (rows.length - 1);

      rows.forEach((row, idx) => {
        const targetRowY = firstRowY + stepY * idx;
        const dy = targetRowY - row.cy;
        row.units.forEach(u => {
          u.items.forEach(it => {
            newPositions.push({ id: it.id, newX: it.cx, newY: it.cy + dy });
          });
        });
      });
    }

    if (newPositions.length === 0) return;

    this.saveHistory('整列 (' + this.getAlignName(type) + ')');

    newPositions.forEach(({ id, newX, newY }) => {
      const obj = objects.find(o => o.id === id);
      if (!obj) return;
      const curState = evaluateObjectAtTime(obj, currentTime, pathType);
      const rx = Math.round(newX);
      const ry = Math.round(newY);

      const existingKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
      if (existingKf) {
        existingKf.x = rx;
        existingKf.y = ry;
      } else {
        const hasZeroKf = obj.keyframes.some(k => Math.abs(k.time) < 0.01);
        if (!hasZeroKf && currentTime > 0.05) {
          obj.keyframes.push({
            id: `kf_${Date.now()}_0_${id}`,
            time: 0.0,
            x: curState.x,
            y: curState.y,
            width: curState.width,
            height: curState.height,
            rotation: curState.rotation || 0,
            opacity: curState.opacity ?? 1,
            fillColor: curState.fillColor,
            strokeColor: curState.strokeColor,
            strokeWidth: curState.strokeWidth,
            shape: curState.shape,
            text: curState.text,
            fontSize: curState.fontSize,
            easing: 'easeInOut'
          });
        }
        obj.keyframes.push({
          id: `kf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          time: currentTime,
          x: rx,
          y: ry,
          width: curState.width,
          height: curState.height,
          rotation: curState.rotation || 0,
          opacity: curState.opacity ?? 1,
          fillColor: curState.fillColor,
          strokeColor: curState.strokeColor,
          strokeWidth: curState.strokeWidth,
          shape: curState.shape,
          text: curState.text,
          fontSize: curState.fontSize,
          easing: 'easeInOut'
        });
        obj.keyframes.sort((a, b) => a.time - b.time);
      }
      this.syncAutoEndKeyframe(obj, currentTime);
    });

    const alignedGroups = new Set();
    newPositions.forEach(({ id }) => {
      const o = objects.find(x => x.id === id);
      if (o && o.groupId && o.groupLeaderId) alignedGroups.add(o.groupId);
    });
    alignedGroups.forEach(gid => {
      const members = objects.filter(o => o.groupId === gid);
      const leader = members.find(m => m.id === m.groupLeaderId);
      if (leader) {
        const lState = evaluateObjectAtTime(leader, currentTime, pathType);
        members.forEach(m => {
          if (m.id === leader.id) return;
          const mState = evaluateObjectAtTime(m, currentTime, pathType);
          m.groupOffsetX = Math.round((mState.x - lState.x) * 10) / 10;
          m.groupOffsetY = Math.round((mState.y - lState.y) * 10) / 10;
        });
        this.syncGroupFromLeader(gid);
      }
    });

    this.showToast(`📐 ${this.getAlignName(type)}に整列しました`);
    this.render();
  }

  // --- オブジェクトの重なり順 (Z-Order) ---
  bringToFront(targetIds = null) {
    const ids = targetIds || this.state.selectedObjectIds;
    if (!ids || ids.length === 0) return;
    this.saveHistory('最前面へ移動');
    const stage = this.getCurrentStage();
    const selected = stage.objects.filter(o => ids.includes(o.id));
    const unselected = stage.objects.filter(o => !ids.includes(o.id));
    stage.objects = [...selected, ...unselected]; // index 0 is topmost
    this.showToast('⤊ 最前面へ移動しました');
    this.render();
  }

  bringForward(targetIds = null) {
    const ids = targetIds || this.state.selectedObjectIds;
    if (!ids || ids.length === 0) return;
    this.saveHistory('前面へ移動');
    const stage = this.getCurrentStage();
    for (let i = 1; i < stage.objects.length; i++) {
      if (ids.includes(stage.objects[i].id) && !ids.includes(stage.objects[i - 1].id)) {
        const temp = stage.objects[i];
        stage.objects[i] = stage.objects[i - 1];
        stage.objects[i - 1] = temp;
      }
    }
    this.showToast('↑ 前面へ移動しました');
    this.render();
  }

  sendBackward(targetIds = null) {
    const ids = targetIds || this.state.selectedObjectIds;
    if (!ids || ids.length === 0) return;
    this.saveHistory('背面へ移動');
    const stage = this.getCurrentStage();
    for (let i = stage.objects.length - 2; i >= 0; i--) {
      if (ids.includes(stage.objects[i].id) && !ids.includes(stage.objects[i + 1].id)) {
        const temp = stage.objects[i];
        stage.objects[i] = stage.objects[i + 1];
        stage.objects[i + 1] = temp;
      }
    }
    this.showToast('↓ 背面へ移動しました');
    this.render();
  }

  sendToBack(targetIds = null) {
    const ids = targetIds || this.state.selectedObjectIds;
    if (!ids || ids.length === 0) return;
    this.saveHistory('最背面へ移動');
    const stage = this.getCurrentStage();
    const selected = stage.objects.filter(o => ids.includes(o.id));
    const unselected = stage.objects.filter(o => !ids.includes(o.id));
    stage.objects = [...unselected, ...selected]; // last index is bottom-most
    this.showToast('⤋ 最背面へ移動しました');
    this.render();
  }

  getThemeDefaultTextColor() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? '#ffffff' : '#000000';
  }

  addObject(data, options = {}) {
    if (!options.skipHistory) this.saveHistory('図形追加');
    const stage = this.getCurrentStage();
    const stageW = stage.width || 800;
    const stageH = stage.height || 450;
    const id = `obj_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const x = data.x ?? Math.round(stageW / 2);
    const y = data.y ?? Math.round(stageH / 2);
    const width = data.width ?? (data.type === SHAPE_TYPES.TEXT ? 160 : 40);
    const height = data.height ?? (data.type === SHAPE_TYPES.TEXT ? 48 : 40);
    const textAlign = data.textAlign || 'center';
    const verticalAlign = data.verticalAlign || 'middle';
    const type = data.type || SHAPE_TYPES.RECT;
    const defaultFill = type === SHAPE_TYPES.TEXT ? this.getThemeDefaultTextColor() : '#2563eb';
    const fill = normalizeColor(data.fillColor || data.color || defaultFill);
    const stroke = normalizeColor(data.strokeColor || (fill === '#ffffff' ? '#475569' : '#ffffff'));
    const strokeW = data.strokeWidth ?? (type === SHAPE_TYPES.TEXT ? 0 : 2);
    const textBgColor = normalizeColor(data.textBgColor || 'transparent');
    const textBorderColor = normalizeColor(data.textBorderColor || 'transparent');
    const textBorderWidth = data.textBorderWidth ?? 0;
    const fontFamily = data.fontFamily || "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";

    const baseName = data.name || 'オブジェクト';
    const sameTypeCount = stage.objects.filter(o => o.name && o.name.startsWith(baseName)).length;
    const finalName = `${baseName} ${sameTypeCount + 1}`;

    // 追加時は0秒とタイムライン末尾にキーフレームを作成し、最初から端まで存在させる
    const stageDuration = stage.duration || 5.0;
    const initialKf = {
      id: `kf_${Date.now()}_1_${Math.floor(Math.random() * 10000)}`,
      time: 0.0,
      x: x,
      y: y,
      width: width,
      height: height,
      rotation: 0,
      skewX: 0,
      skewY: 0,
      opacity: 1,
      fillColor: fill,
      strokeColor: stroke,
      strokeWidth: strokeW,
      textBgColor: textBgColor,
      textBorderColor: textBorderColor,
      textBorderWidth: textBorderWidth,
      shape: type,
      text: data.text || 'テキスト',
      fontSize: data.fontSize || 24,
      fontFamily: fontFamily,
      textAlign: textAlign,
      verticalAlign: verticalAlign,
      textTransition: data.textTransition || 'fade',
      spinEffect: 'none',
      easing: 'linear'
    };

    const autoEndKf = {
      ...initialKf,
      id: `kf_${Date.now()}_end_${Math.floor(Math.random() * 10000)}`,
      time: stageDuration,
      autoEnd: true
    };

    const newObj = {
      id: id,
      groupId: null,
      name: finalName,
      type: type,
      imageUrl: data.imageUrl || null,
      text: data.text || 'テキスト',
      fontSize: data.fontSize || 24,
      fontFamily: fontFamily,
      textAlign: textAlign,
      verticalAlign: verticalAlign,
      textTransition: data.textTransition || 'fade',
      textBgColor: textBgColor,
      textBorderColor: textBorderColor,
      textBorderWidth: textBorderWidth,
      visible: true,
      locked: false,
      spinEffect: 'none',
      fillColor: fill,
      strokeColor: stroke,
      strokeWidth: strokeW,
      keyframes: [initialKf, autoEndKf]
    };

    stage.objects.push(newObj);
    if (!options.skipSelect) {
      this.setSelection([id]);
      if (this.state.uiMode === 'simple' && this._activeSimpleDrawer === 'parts') {
        this.closeSimpleDrawerIfAuto?.();
      }
    }
    return newObj;
  }

  // 自動生成された末尾キーフレームを編集内容と同期（ユーザーが明示的に末尾を操作するまで端まで存在・維持）
  syncAutoEndKeyframe(obj, editedTime = null) {
    if (!obj || !obj.keyframes || obj.keyframes.length < 2) return;
    obj.keyframes.sort((a, b) => a.time - b.time);
    const lastKf = obj.keyframes[obj.keyframes.length - 1];
    if (!lastKf.autoEnd) return;

    if (editedTime !== null && editedTime >= lastKf.time - 0.05) {
      lastKf.autoEnd = false;
      return;
    }

    const srcKf = obj.keyframes[obj.keyframes.length - 2];
    if (!srcKf) return;
    lastKf.x = srcKf.x;
    lastKf.y = srcKf.y;
    lastKf.width = srcKf.width;
    lastKf.height = srcKf.height;
    lastKf.rotation = srcKf.rotation || 0;
    lastKf.skewX = srcKf.skewX || 0;
    lastKf.skewY = srcKf.skewY || 0;
    lastKf.opacity = srcKf.opacity ?? 1;
    lastKf.fillColor = srcKf.fillColor;
    lastKf.strokeColor = srcKf.strokeColor;
    lastKf.strokeWidth = srcKf.strokeWidth;
    lastKf.textBgColor = srcKf.textBgColor;
    lastKf.textBorderColor = srcKf.textBorderColor;
    lastKf.textBorderWidth = srcKf.textBorderWidth;
    lastKf.shape = srcKf.shape;
    lastKf.text = srcKf.text;
    lastKf.fontSize = srcKf.fontSize;
    lastKf.fontFamily = srcKf.fontFamily;
    lastKf.textAlign = srcKf.textAlign;
    lastKf.verticalAlign = srcKf.verticalAlign;
  }

  handleObjectsMoved(ids, dx, dy) {
    if (ids.length === 0 || (dx === 0 && dy === 0)) return;
    this.saveHistory('移動');
    const objects = this.getCurrentStage().objects;
    const currentTime = this.state.currentTime;
    let createdNewKf = false;

    ids.forEach(objId => {
      const obj = objects.find(o => o.id === objId);
      if (!obj) return;

      const curState = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
      const newX = curState.x + dx;
      const newY = curState.y + dy;

      const hasZeroKf = obj.keyframes.some(k => Math.abs(k.time) < 0.01);
      if (!hasZeroKf && currentTime > 0.05) {
        obj.keyframes.push({
          id: `kf_${Date.now()}_0_${objId}`,
          time: 0.0,
          x: curState.x,
          y: curState.y,
          width: curState.width,
          height: curState.height,
          rotation: curState.rotation,
          opacity: curState.opacity,
          fillColor: curState.fillColor,
          strokeColor: curState.strokeColor,
          strokeWidth: curState.strokeWidth,
          shape: curState.shape,
          text: curState.text,
          fontSize: curState.fontSize,
          easing: 'easeInOut'
        });
      }

      const existingKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
      if (existingKf) {
        existingKf.x = newX;
        existingKf.y = newY;
      } else {
        createdNewKf = true;
        const prevKf = [...obj.keyframes].filter(k => k.time <= currentTime).pop() || obj.keyframes[0];
        obj.keyframes.push({
          id: `kf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          time: currentTime,
          x: newX,
          y: newY,
          width: curState.width,
          height: curState.height,
          rotation: curState.rotation,
          opacity: curState.opacity,
          fillColor: normalizeColor(prevKf?.fillColor || obj.fillColor || curState.fillColor),
          strokeColor: normalizeColor(prevKf?.strokeColor || obj.strokeColor || curState.strokeColor),
          strokeWidth: prevKf?.strokeWidth ?? obj.strokeWidth ?? curState.strokeWidth,
          shape: prevKf?.shape || obj.type || curState.shape,
          text: prevKf?.text || obj.text || curState.text,
          fontSize: prevKf?.fontSize || obj.fontSize || curState.fontSize,
          spinEffect: prevKf?.spinEffect || obj.spinEffect || 'none',
          easing: 'linear'
        });
      }
      obj.keyframes.sort((a, b) => a.time - b.time);
      this.syncAutoEndKeyframe(obj, currentTime);
    });

    const movedGroups = new Set();
    ids.forEach((objId) => {
      const obj = objects.find(o => o.id === objId);
      if (obj && obj.groupId && obj.groupLeaderId) movedGroups.add(obj.groupId);
    });
    movedGroups.forEach(gid => this.syncGroupFromLeader(gid));

    if (createdNewKf && currentTime > 0.05) {
      this.showToast(`✨ ${currentTime.toFixed(2)}秒の動きの目印を自動でつくりました！`);
    }
    this.render();
  }

  handleObjectsResized(transformMap) {
    if (!transformMap || transformMap.size === 0) return;
    this.saveHistory('サイズ変更');
    const objects = this.getCurrentStage().objects;
    const currentTime = this.state.currentTime;

    transformMap.forEach((trans, objId) => {
      const obj = objects.find(o => o.id === objId);
      if (!obj) return;

      const curState = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
      const newX = Math.round(trans.x);
      const newY = Math.round(trans.y);
      const newW = Math.round(Math.max(15, trans.width));
      const newH = Math.round(Math.max(15, trans.height));

      const existingKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
      if (existingKf) {
        existingKf.x = newX;
        existingKf.y = newY;
        existingKf.width = newW;
        existingKf.height = newH;
      } else {
        const prevKf = [...obj.keyframes].filter(k => k.time <= currentTime).pop() || obj.keyframes[0];
        obj.keyframes.push({
          id: `kf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          time: currentTime,
          x: newX,
          y: newY,
          width: newW,
          height: newH,
          rotation: curState.rotation,
          opacity: curState.opacity,
          fillColor: normalizeColor(prevKf?.fillColor || obj.fillColor || curState.fillColor),
          strokeColor: normalizeColor(prevKf?.strokeColor || obj.strokeColor || curState.strokeColor),
          strokeWidth: prevKf?.strokeWidth ?? obj.strokeWidth ?? curState.strokeWidth,
          shape: prevKf?.shape || obj.type || curState.shape,
          text: prevKf?.text || obj.text || curState.text,
          fontSize: prevKf?.fontSize || obj.fontSize || curState.fontSize,
          spinEffect: prevKf?.spinEffect || obj.spinEffect || 'none',
          easing: 'linear'
        });
      }
      obj.keyframes.sort((a, b) => a.time - b.time);
      this.syncAutoEndKeyframe(obj, currentTime);
    });

    const resizedGroups = new Set();
    transformMap.forEach((trans, objId) => {
      const obj = objects.find(o => o.id === objId);
      if (obj && obj.groupId && obj.groupLeaderId) resizedGroups.add(obj.groupId);
    });
    resizedGroups.forEach(gid => {
      const members = objects.filter(o => o.groupId === gid);
      const leader = members.find(m => m.id === m.groupLeaderId);
      if (leader) {
        const lState = evaluateObjectAtTime(leader, currentTime, this.state.pathType);
        members.forEach(m => {
          if (m.id === leader.id || !transformMap.has(m.id)) return;
          const t = transformMap.get(m.id);
          m.groupOffsetX = Math.round((t.x - lState.x) * 10) / 10;
          m.groupOffsetY = Math.round((t.y - lState.y) * 10) / 10;
        });
        this.syncGroupFromLeader(gid);
      }
    });

    this.render();
  }

  handleObjectsRotated(ids, deltaDeg, center = null) {
    if (ids.length === 0 || deltaDeg === 0) return;
    this.saveHistory('回転');
    const objects = this.getCurrentStage().objects;
    const currentTime = this.state.currentTime;

    // 複数オブジェクトまたはグループ選択時、回転中心が未指定の場合はバウンディングボックス中心を計算
    let rotCenter = center;
    if (!rotCenter && ids.length > 1) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        if (obj) {
          const s = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
          minX = Math.min(minX, s.x - s.width / 2);
          maxX = Math.max(maxX, s.x + s.width / 2);
          minY = Math.min(minY, s.y - s.height / 2);
          maxY = Math.max(maxY, s.y + s.height / 2);
        }
      });
      if (minX !== Infinity) {
        rotCenter = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      }
    }

    const rad = (deltaDeg * Math.PI) / 180;

    ids.forEach(objId => {
      const obj = objects.find(o => o.id === objId);
      if (!obj) return;

      const curState = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
      let newX = curState.x;
      let newY = curState.y;

      // グループ回転の場合、グループ中心の周りを公転
      if (rotCenter && ids.length > 1) {
        const dx = curState.x - rotCenter.x;
        const dy = curState.y - rotCenter.y;
        newX = rotCenter.x + dx * Math.cos(rad) - dy * Math.sin(rad);
        newY = rotCenter.y + dx * Math.sin(rad) + dy * Math.cos(rad);
      }

      const newRot = Math.round(((curState.rotation || 0) + deltaDeg) % 360);

      const existingKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
      if (existingKf) {
        existingKf.x = Math.round(newX);
        existingKf.y = Math.round(newY);
        existingKf.rotation = newRot;
      } else {
        const prevKf = [...obj.keyframes].filter(k => k.time <= currentTime).pop() || obj.keyframes[0];
        obj.keyframes.push({
          id: `kf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          time: currentTime,
          x: Math.round(newX),
          y: Math.round(newY),
          width: curState.width,
          height: curState.height,
          rotation: newRot,
          skewX: curState.skewX || 0,
          skewY: curState.skewY || 0,
          opacity: curState.opacity,
          fillColor: normalizeColor(prevKf?.fillColor || obj.fillColor || curState.fillColor),
          strokeColor: normalizeColor(prevKf?.strokeColor || obj.strokeColor || curState.strokeColor),
          strokeWidth: prevKf?.strokeWidth ?? obj.strokeWidth ?? curState.strokeWidth,
          shape: prevKf?.shape || obj.type || curState.shape,
          text: prevKf?.text || obj.text || curState.text,
          fontSize: prevKf?.fontSize || obj.fontSize || curState.fontSize,
          easing: 'easeInOut'
        });
      }
      obj.keyframes.sort((a, b) => a.time - b.time);
      this.syncAutoEndKeyframe(obj, currentTime);
    });

    const rotatedGroups = new Set();
    ids.forEach(objId => {
      const obj = objects.find(o => o.id === objId);
      if (obj && obj.groupId && obj.groupLeaderId) rotatedGroups.add(obj.groupId);
    });
    rotatedGroups.forEach(gid => {
      const members = objects.filter(o => o.groupId === gid);
      const leader = members.find(m => m.id === m.groupLeaderId);
      if (leader) {
        const lState = evaluateObjectAtTime(leader, currentTime, this.state.pathType);
        members.forEach(m => {
          if (m.id === leader.id || !ids.includes(m.id)) return;
          const mState = evaluateObjectAtTime(m, currentTime, this.state.pathType);
          m.groupOffsetX = Math.round((mState.x - lState.x) * 10) / 10;
          m.groupOffsetY = Math.round((mState.y - lState.y) * 10) / 10;
        });
        this.syncGroupFromLeader(gid);
      }
    });

    this.render();
  }

  handleRotateRelative(deltaDeg) {
    this.handleObjectsRotated(this.state.selectedObjectIds, deltaDeg);
  }

  handleRotateAbsolute(deg) {
    if (this.state.selectedObjectIds.length === 0) return;
    this.saveHistory('回転リセット');
    const objects = this.getCurrentStage().objects;
    const rotGroups = new Set();
    this.state.selectedObjectIds.forEach(objId => {
      const obj = objects.find(o => o.id === objId);
      if (!obj) return;
      const kf = this.getSelectedOrActiveKeyframe(obj);
      if (kf) {
        kf.rotation = deg;
        this.syncAutoEndKeyframe(obj, kf.time);
      }
      if (obj.groupId && obj.groupLeaderId) rotGroups.add(obj.groupId);
    });
    rotGroups.forEach(gid => this.syncGroupFromLeader(gid));
    this.render();
  }

  /**
   * 複数選択／グループ化されたパーツ同士の横または縦の間隔を広げる・狭める
   */
  adjustGroupSpacing(axis, deltaPx) {
    const stage = this.getCurrentStage();
    if (!stage) return;
    const ids = new Set(this.state.selectedObjectIds || []);
    const objects = (stage.objects || []).filter(o => ids.has(o.id));
    if (objects.length < 2) {
      this.showToast('⚠️ 2個以上のグループまたは複数パーツを選んでください');
      return;
    }

    const currentTime = this.state.currentTime;
    const items = objects.map(obj => ({
      obj,
      st: evaluateObjectAtTime(obj, currentTime, this.state.pathType)
    }));

    const coordKey = axis === 'x' ? 'x' : 'y';
    const sizeKey = axis === 'x' ? 'width' : 'height';
    const avgExtent = items.reduce((sum, it) => sum + (it.st[sizeKey] || 40), 0) / items.length;
    const clusterTol = Math.max(8, avgExtent * 0.3);

    const sorted = [...items].sort((a, b) => a.st[coordKey] - b.st[coordKey]);
    const clusters = [];
    sorted.forEach(it => {
      const v = it.st[coordKey];
      const last = clusters[clusters.length - 1];
      if (!last || Math.abs(v - last.pos) > clusterTol) {
        clusters.push({ pos: v, items: [it] });
      } else {
        last.items.push(it);
        last.pos = last.items.reduce((s, m) => s + m.st[coordKey], 0) / last.items.length;
      }
    });

    if (clusters.length < 2) {
      this.showToast(`⚠️ ${axis === 'x' ? '横' : '縦'}方向に並んだ列が1列だけのため調整できません`);
      return;
    }

    // 縮小時に隣接列が逆転・重なりすぎないよう最小列間隔を確保
    const minColGap = 14;
    let effectiveDelta = deltaPx;
    if (deltaPx < 0) {
      for (let i = 1; i < clusters.length; i++) {
        const curGap = clusters[i].pos - clusters[i - 1].pos;
        const maxShrink = Math.min(0, -(curGap - minColGap));
        if (effectiveDelta < maxShrink) effectiveDelta = maxShrink;
      }
      if (Math.abs(effectiveDelta) < 0.5) {
        this.showToast('⚠️ これ以上間隔を狭くできません');
        return;
      }
    }

    this.saveHistory(`${axis === 'x' ? '横' : '縦'}の間隔調整`);
    const centerIdx = (clusters.length - 1) / 2;
    const newPosMap = new Map();
    clusters.forEach((col, idx) => {
      const shift = (idx - centerIdx) * effectiveDelta;
      col.items.forEach(it => {
        newPosMap.set(it.obj.id, Math.round((it.st[coordKey] + shift) * 10) / 10);
      });
    });

    const unifiedGroups = new Set();
    items.forEach(it => {
      if (it.obj.groupId && it.obj.groupLeaderId) unifiedGroups.add(it.obj.groupId);
    });

    if (unifiedGroups.size > 0) {
      unifiedGroups.forEach(gid => {
        const members = (stage.objects || []).filter(o => o.groupId === gid);
        const leader = members.find(m => m.id === m.groupLeaderId);
        if (!leader) return;
        const lState = evaluateObjectAtTime(leader, currentTime, this.state.pathType);
        const leaderOld = lState[coordKey];
        const leaderNew = newPosMap.get(leader.id) ?? leaderOld;
        const leaderDelta = Math.round((leaderNew - leaderOld) * 10) / 10;

        if (leaderDelta !== 0 && leader.keyframes) {
          leader.keyframes.forEach(kf => {
            kf[coordKey] = Math.round(((kf[coordKey] ?? 0) + leaderDelta) * 10) / 10;
          });
        }

        members.forEach(m => {
          if (m.id === leader.id) return;
          const mState = evaluateObjectAtTime(m, currentTime, this.state.pathType);
          const mNew = newPosMap.get(m.id) ?? mState[coordKey];
          if (axis === 'x') {
            m.groupOffsetX = Math.round((mNew - leaderNew) * 10) / 10;
          } else {
            m.groupOffsetY = Math.round((mNew - leaderNew) * 10) / 10;
          }
        });
        this.syncGroupFromLeader(gid);
      });
    } else {
      items.forEach(({ obj, st }) => {
        const newVal = newPosMap.get(obj.id);
        if (newVal === undefined) return;
        const existingKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
        if (existingKf) {
          existingKf[coordKey] = Math.round(newVal);
        } else {
          const prevKf = [...obj.keyframes].filter(k => k.time <= currentTime).pop() || obj.keyframes[0];
          obj.keyframes.push({
            id: `kf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            time: currentTime,
            x: axis === 'x' ? Math.round(newVal) : st.x,
            y: axis === 'y' ? Math.round(newVal) : st.y,
            width: st.width,
            height: st.height,
            rotation: st.rotation,
            skewX: st.skewX || 0,
            skewY: st.skewY || 0,
            opacity: st.opacity,
            fillColor: normalizeColor(prevKf?.fillColor || obj.fillColor || st.fillColor),
            strokeColor: normalizeColor(prevKf?.strokeColor || obj.strokeColor || st.strokeColor),
            strokeWidth: prevKf?.strokeWidth ?? obj.strokeWidth ?? st.strokeWidth,
            shape: prevKf?.shape || obj.type || st.shape,
            text: prevKf?.text || obj.text || st.text,
            fontSize: prevKf?.fontSize || obj.fontSize || st.fontSize,
            spinEffect: prevKf?.spinEffect || obj.spinEffect || 'none',
            easing: 'linear'
          });
        }
        obj.keyframes.sort((a, b) => a.time - b.time);
        this.syncAutoEndKeyframe(obj, currentTime);
      });
    }

    this.render();
  }

  /**
   * 選択中のパーツ（またはグループ全体）の大きさを factor 倍（0.5 = 1/2倍, 2.0 = 2倍）に拡縮する
   */
  scaleSelectedObjects(factor = 1.0) {
    const stage = this.getCurrentStage();
    if (!stage || !factor || Math.abs(factor - 1.0) < 0.01) return;
    const selectedIds = new Set(this.state.selectedObjectIds || []);
    const objects = (stage.objects || []).filter(o => selectedIds.has(o.id));
    if (objects.length === 0) {
      this.showToast('先に大きさを変えたいパーツをえらんでね！');
      return;
    }

    this.saveHistory(`大きさ変更 (×${factor === 0.5 ? '1/2' : factor})`);
    const currentTime = this.state.currentTime || 0;
    const label = factor < 1 ? '×1/2（半分）' : '×2（2倍）';

    const ensureKfAtCurrent = (obj) => {
      if (!obj.keyframes || obj.keyframes.length === 0) return null;
      obj.keyframes.sort((a, b) => a.time - b.time);
      let kf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
      if (!kf) {
        const st = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
        kf = this._makeKeyframe(st, obj, currentTime, {
          autoEnd: false,
          easing: 'linear'
        });
        obj.keyframes.push(kf);
        obj.keyframes.sort((a, b) => a.time - b.time);
      }
      return kf;
    };

    const scaleMemberKf = (obj, kf) => {
      if (!kf) return;
      const newW = Math.max(12, Math.min(2400, Math.round((kf.width || 40) * factor)));
      const newH = Math.max(12, Math.min(2400, Math.round((kf.height || 40) * factor)));
      kf.width = newW;
      kf.height = newH;
      if (obj.type === SHAPE_TYPES.TEXT) {
        const newFs = Math.max(8, Math.min(200, Math.round((kf.fontSize || obj.fontSize || 24) * factor)));
        kf.fontSize = newFs;
        if (obj.keyframes.length <= 2 && Math.abs(kf.time) < 0.05) {
          obj.fontSize = newFs;
        }
      }
    };

    const handledGroupIds = new Set();
    const ungrouped = [];

    objects.forEach(obj => {
      if (obj.groupId && obj.groupLeaderId) {
        if (handledGroupIds.has(obj.groupId)) return;
        handledGroupIds.add(obj.groupId);

        const members = (stage.objects || []).filter(m => m.groupId === obj.groupId);
        if (members.length < 2) {
          ungrouped.push(obj);
          return;
        }
        const leader = members.find(m => m.id === m.groupLeaderId) || members[0];
        const evaluated = members.map(m => ({ m, st: evaluateObjectAtTime(m, currentTime, this.state.pathType) }));
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        evaluated.forEach(({ st }) => {
          const hw = (st.width || 40) / 2;
          const hh = (st.height || 40) / 2;
          minX = Math.min(minX, st.x - hw);
          maxX = Math.max(maxX, st.x + hw);
          minY = Math.min(minY, st.y - hh);
          maxY = Math.max(maxY, st.y + hh);
        });
        const gcx = (minX + maxX) / 2;
        const gcy = (minY + maxY) / 2;

        // リーダー位置を中心基準で拡縮し、各メンバーのオフセット・サイズも同時に拡縮
        const leaderKf = ensureKfAtCurrent(leader);
        if (leaderKf) {
          leaderKf.x = Math.round(gcx + (leaderKf.x - gcx) * factor);
          leaderKf.y = Math.round(gcy + (leaderKf.y - gcy) * factor);
          scaleMemberKf(leader, leaderKf);
          this.syncAutoEndKeyframe(leader, currentTime);
        }

        members.forEach(m => {
          if (m.id === leader.id) return;
          m.groupOffsetX = Math.round((m.groupOffsetX || 0) * factor * 10) / 10;
          m.groupOffsetY = Math.round((m.groupOffsetY || 0) * factor * 10) / 10;
          const mkf = ensureKfAtCurrent(m);
          if (mkf) {
            scaleMemberKf(m, mkf);
            this.syncAutoEndKeyframe(m, currentTime);
          }
        });
        this.syncGroupFromLeader(obj.groupId);
      } else {
        ungrouped.push(obj);
      }
    });

    ungrouped.forEach(obj => {
      const kf = ensureKfAtCurrent(obj);
      if (kf) {
        scaleMemberKf(obj, kf);
        this.syncAutoEndKeyframe(obj, currentTime);
      }
    });

    this.render();
    this.showToast(`🔍 大きさを ${label} にしました`);
  }

  seekTo(time) {
    const stage = this.getCurrentStage();
    const clampedTime = Math.max(0, Math.min(stage.duration, time));
    this.state.currentTime = Math.round(clampedTime * 100) / 100;
    if (this.state.isPlaying) {
      this.audioEngine?.startPlayback(
        this.state.stages,
        this.state.audioTracks,
        this.state.currentStageId,
        this.state.currentTime,
        this.state.isPlayingAllStages,
        this.state.playbackRate
      );
    }
    this.render();
  }

  togglePlay(allStages = false) {
    if (this.state.isPlaying) {
      this.pause();
    } else {
      this.play(allStages);
    }
  }

  play(allStages = false) {
    const stage = this.getCurrentStage();
    if (this.state.currentTime >= stage.duration) {
      this.state.currentTime = 0;
    }
    this.state.isPlaying = true;
    this.state.isPlayingAllStages = allStages;

    this.btnPlay.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
      </svg>
    `;
    if (this.btnPlayAll) {
      this.btnPlayAll.classList.toggle('playing-active', true);
      const iconAll = document.getElementById('icon-play-all');
      const lblFull = document.getElementById('label-play-all');
      const lblShort = document.getElementById('label-play-all-short');
      if (iconAll) iconAll.innerHTML = '<rect x="5" y="5" width="14" height="14" rx="2"/>';
      if (lblFull) lblFull.textContent = '停止する';
      if (lblShort) lblShort.textContent = '停止';
    }

    const stopBanner = document.getElementById('stage-play-stop-banner');
    if (stopBanner && !this.isFullscreenPlaying) {
      stopBanner.style.display = 'flex';
    }
    const simplePlayAll = document.getElementById('btn-simple-play-all');
    if (simplePlayAll) {
      simplePlayAll.textContent = allStages ? '⏸ 停止' : '▶ 全シーン';
      simplePlayAll.classList.toggle('playing-active', allStages);
    }
    const fsBtnPP = document.getElementById('fs-btn-play-pause');
    if (fsBtnPP) fsBtnPP.textContent = '⏸ 一時停止';

    this.lastFrameTime = performance.now();
    this.audioEngine?.startPlayback(
      this.state.stages,
      this.state.audioTracks,
      this.state.currentStageId,
      this.state.currentTime,
      allStages,
      this.state.playbackRate
    );
    this.loop();
  }

  pause() {
    this.audioEngine?.stopPlayback();
    this.state.isPlaying = false;
    this.state.isPlayingAllStages = false;
    this.btnPlay.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <polygon points="5 3 19 12 5 21 5 3"/>
      </svg>
    `;
    if (this.btnPlayAll) {
      this.btnPlayAll.classList.remove('playing-active');
      const iconAll = document.getElementById('icon-play-all');
      const lblFull = document.getElementById('label-play-all');
      const lblShort = document.getElementById('label-play-all-short');
      if (iconAll) iconAll.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"/>';
      if (lblFull) lblFull.textContent = '全シーン再生';
      if (lblShort) lblShort.textContent = '全再生';
    }

    const stopBanner = document.getElementById('stage-play-stop-banner');
    if (stopBanner) stopBanner.style.display = 'none';
    const simplePlayAll = document.getElementById('btn-simple-play-all');
    if (simplePlayAll) {
      simplePlayAll.textContent = '▶ 全シーン';
      simplePlayAll.classList.remove('playing-active');
    }
    const fsBtnPP = document.getElementById('fs-btn-play-pause');
    if (fsBtnPP) fsBtnPP.textContent = '▶ 再生する';

    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.updateInspector();
  }

  stop() {
    this.pause();
    this.rewind();
  }

  rewind() {
    this.seekTo(0);
  }

  loop() {
    if (!this.state.isPlaying) return;

    const now = performance.now();
    const delta = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;

    const currentStage = this.getCurrentStage();
    let nextTime = this.state.currentTime + delta * this.state.playbackRate;

    if (nextTime >= currentStage.duration) {
      if (this.state.isPlayingAllStages) {
        const curIdx = this.state.stages.findIndex(s => s.id === this.state.currentStageId);
        if (curIdx < this.state.stages.length - 1) {
          this.state.currentStageId = this.state.stages[curIdx + 1].id;
          nextTime = 0;
        } else {
          if (this.state.isLooping) {
            this.state.currentStageId = this.state.stages[0].id;
            nextTime = 0;
            this.audioEngine?.startPlayback(
              this.state.stages, this.state.audioTracks,
              this.state.currentStageId, 0, true, this.state.playbackRate
            );
          } else {
            nextTime = currentStage.duration;
            this.pause();
          }
        }
      } else {
        if (this.state.isLooping) {
          nextTime = 0;
          this.audioEngine?.startPlayback(
            this.state.stages, this.state.audioTracks,
            this.state.currentStageId, 0, false, this.state.playbackRate
          );
        } else {
          nextTime = currentStage.duration;
          this.pause();
        }
      }
    }

    this.state.currentTime = nextTime;
    this.render();

    if (this.state.isPlaying) {
      this.animationFrameId = requestAnimationFrame(() => this.loop());
    }
  }

  jumpToNeighborKeyframe(direction) {
    const objects = this.getCurrentStage().objects;
    const allTimes = new Set();
    objects.forEach(o => {
      (o.keyframes || []).forEach(k => allTimes.add(Math.round(k.time * 100) / 100));
    });

    const times = Array.from(allTimes).sort((a, b) => a - b);
    if (times.length === 0) return;

    const current = Math.round(this.state.currentTime * 100) / 100;
    if (direction < 0) {
      const prev = times.filter(t => t < current - 0.02).pop();
      this.seekTo(prev !== undefined ? prev : 0);
    } else {
      const next = times.find(t => t > current + 0.02);
      this.seekTo(next !== undefined ? next : this.getCurrentStage().duration);
    }
  }

  selectKeyframe(objId, kfId) {
    this.state.selectedObjectIds = [objId];
    this.state.selectedKeyframeId = kfId;

    const obj = this.getCurrentStage().objects.find(o => o.id === objId);
    if (obj) {
      const kf = obj.keyframes.find(k => k.id === kfId);
      if (kf) this.seekTo(kf.time);
    }
    this.render();
  }

  moveKeyframe(objId, kfId, newTime) {
    const obj = this.getCurrentStage().objects.find(o => o.id === objId);
    if (!obj) return;
    const kf = obj.keyframes.find(k => k.id === kfId);
    if (!kf) return;

    kf.time = Math.max(0, Math.min(this.getCurrentStage().duration, newTime));
    obj.keyframes.sort((a, b) => a.time - b.time);
    this.seekTo(kf.time);
    this.render();
  }

  // --- 図形変更 (モーフィング) ---
  getShapeName(type) {
    const names = {
      rect: '四角形',
      circle: '円',
      triangle: '三角形',
      star: '星',
      arrow: '矢印',
      burst: '爆発',
      cross: 'バツ印',
      text: '文字',
      image: '画像'
    };
    return names[type] || type;
  }

  changeShape(newShape) {
    if (this.state.selectedObjectIds.length === 0) return;
    this.saveHistory('図形変更');
    const currentTime = this.state.currentTime;

    this.state.selectedObjectIds.forEach(id => {
      const obj = this.getCurrentStage().objects.find(o => o.id === id);
      if (!obj || obj.type === SHAPE_TYPES.IMAGE || obj.type === SHAPE_TYPES.TEXT) return;

      // 選択中または現在時刻（±0.05s）に既存キーフレームがあるか判定
      let targetKf = null;
      if (this.state.selectedKeyframeId) {
        targetKf = obj.keyframes.find(k => k.id === this.state.selectedKeyframeId);
      }
      if (!targetKf) {
        targetKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
      }

      if (targetKf) {
        targetKf.shape = newShape;
        if ((obj.keyframes.length === 1 || (obj.keyframes.length === 2 && obj.keyframes[1].autoEnd)) && Math.abs(targetKf.time) < 0.05) {
          obj.type = newShape;
        }
        this.syncAutoEndKeyframe(obj, targetKf.time);
      } else {
        // 現在時刻にキーフレームがない場合：現在時刻にキーフレームを追加して形状変更（モーフィング生成）
        this.addKeyframeAtTime(obj.id, currentTime);
        const addedKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
        if (addedKf) {
          addedKf.shape = newShape;
        }
        this.syncAutoEndKeyframe(obj, currentTime);
      }
    });

    this.showToast(`✨ 図形を「${this.getShapeName(newShape)}」に変更しました（モーフィング対応）`);
    this.render();
  }

  // テキストオブジェクトの更新ハンドラ
  handleTextChange(objId, newText) {
    const obj = this.getCurrentStage().objects.find(o => o.id === objId);
    if (!obj || obj.type !== SHAPE_TYPES.TEXT) return;

    this.saveHistory('テキスト編集');
    obj.text = newText;
    const kf = this.getSelectedOrActiveKeyframe(obj);
    if (kf) {
      kf.text = newText;
      this.syncAutoEndKeyframe(obj, kf.time);
    }
    if (this.propText) {
      this.propText.value = newText;
    }
    this.showToast('✏️ テキストを更新しました');
    this.render();
  }

  // テキスト水平揃え（左寄せ / 中央揃え / 右寄せ）
  setTextAlign(align) {
    const obj = this.getPrimarySelectedObject();
    if (!obj || obj.type !== SHAPE_TYPES.TEXT) return;
    this.saveHistory('文字揃え(横)変更');
    obj.textAlign = align;
    const kf = this.getSelectedOrActiveKeyframe(obj);
    if (kf) kf.textAlign = align;
    this.render();
    const names = { left: '左寄せ', center: '中央揃え', right: '右寄せ' };
    this.showToast(`テキスト横揃え: ${names[align] || align}`);
  }

  // テキスト垂直揃え（上揃え / 上下中央揃え / 下揃え）
  setVerticalAlign(align) {
    const obj = this.getPrimarySelectedObject();
    if (!obj || obj.type !== SHAPE_TYPES.TEXT) return;
    this.saveHistory('文字揃え(縦)変更');
    obj.verticalAlign = align;
    const kf = this.getSelectedOrActiveKeyframe(obj);
    if (kf) kf.verticalAlign = align;
    this.render();
    const names = { top: '上揃え', middle: '上下中央揃え', bottom: '下揃え' };
    this.showToast(`テキスト縦揃え: ${names[align] || align}`);
  }

  // 文字変化方法（フェード／ステップ切替）ハンドラ
  handleTextTransitionChange(transition) {
    const obj = this.getPrimarySelectedObject();
    if (!obj || obj.type !== SHAPE_TYPES.TEXT) return;

    this.saveHistory('文字変化方法の変更');
    obj.textTransition = transition;
    (obj.keyframes || []).forEach(k => { k.textTransition = transition; });
    const propTextTransition = document.getElementById('prop-text-transition');
    if (propTextTransition) {
      propTextTransition.value = transition;
    }
    this.showToast(transition === 'fade' ? '✨ 文字変化: フェードに設定しました' : '⚡ 文字変化: パッと切り替えに設定しました');
    this.render();
  }

  addKeyframeAtCurrentTime(objId) {
    this.addKeyframeAtTime(objId, this.state.currentTime);
  }

  deleteKeyframe(objId, kfId) {
    const obj = this.getCurrentStage().objects.find(o => o.id === objId);
    if (!obj) return;
    if (obj.keyframes.length <= 1) {
      this.showToast('⚠️ オブジェクトには最低1つのキーフレームが必要です');
      return;
    }
    this.saveHistory('キーフレーム削除');
    obj.keyframes = obj.keyframes.filter(k => k.id !== kfId);
    if (obj.groupId) this.syncGroupFromLeader(obj.groupId);
    if (this.state.selectedKeyframeId === kfId) {
      this.state.selectedKeyframeId = obj.keyframes[0]?.id || null;
    }
    this.showToast('🗑️ キーフレームを削除しました');
    this.render();
  }

  handleKeyframePositionChanged(objId, kfId, x, y) {
    this.saveHistory('キーフレーム位置変更');
    const stage = this.getCurrentStage();
    const obj = stage.objects.find(o => o.id === objId);
    if (!obj || !obj.keyframes) return;
    const kf = obj.keyframes.find(k => k.id === kfId);
    if (kf) {
      kf.x = x;
      kf.y = y;
    }
    if (obj.groupId) this.syncGroupFromLeader(obj.groupId);
    this.showToast(`🎯 キーフレーム位置を変更しました (X: ${x}, Y: ${y})`);
    this.render();
  }

  addKeyframeAtTime(objId, time, customX = null, customY = null) {
    const now = Date.now();
    if (this._lastAddKfTime && now - this._lastAddKfTime < 350) return;
    this._lastAddKfTime = now;

    const obj = this.getCurrentStage().objects.find(o => o.id === objId);
    if (!obj || !obj.keyframes || obj.keyframes.length === 0) return;

    this.saveHistory('キーフレーム追加');
    const stageDuration = this.getCurrentStage().duration || 5.0;
    const clampedTime = Math.max(0, Math.min(stageDuration, Math.round(time * 20) / 20));

    obj.keyframes.sort((a, b) => a.time - b.time);
    const firstKf = obj.keyframes[0];
    const lastKf = obj.keyframes[obj.keyframes.length - 1];

    const existingKf = obj.keyframes.find(k => Math.abs(k.time - clampedTime) <= 0.04);
    if (existingKf) {
      if (customX !== null && customY !== null) {
        existingKf.x = Math.round(customX);
        existingKf.y = Math.round(customY);
      }
      this.state.selectedKeyframeId = existingKf.id;
      this.seekTo(clampedTime);
      this.render();
      return;
    }

    // 直前のキーフレームの設定を完全に引き継ぐ
    const prevKf = [...obj.keyframes].filter(k => k.time <= clampedTime).pop() || firstKf;

    const inheritedShape = prevKf.shape || obj.type || 'rect';
    const inheritedFill = normalizeColor(prevKf.fillColor || obj.fillColor || '#ef4444');
    const inheritedStroke = normalizeColor(prevKf.strokeColor || obj.strokeColor || '#ffffff');
    const inheritedStrokeWidth = prevKf.strokeWidth ?? obj.strokeWidth ?? 2;
    const inheritedText = prevKf.text || obj.text || 'テキスト';
    const inheritedFontSize = prevKf.fontSize || obj.fontSize || 24;
    const inheritedTextAlign = prevKf.textAlign || obj.textAlign || 'center';
    const inheritedVerticalAlign = prevKf.verticalAlign || obj.verticalAlign || 'middle';
    const inheritedTextTransition = prevKf.textTransition || obj.textTransition || 'fade';
    const inheritedSpinEffect = prevKf.spinEffect || obj.spinEffect || 'none';

    let kfProps;

    if (clampedTime > lastKf.time) {
      kfProps = {
        x: customX !== null ? Math.round(customX) : lastKf.x,
        y: customY !== null ? Math.round(customY) : lastKf.y,
        width: lastKf.width,
        height: lastKf.height,
        rotation: lastKf.rotation || 0,
        spinEffect: inheritedSpinEffect,
        skewX: lastKf.skewX || 0,
        skewY: lastKf.skewY || 0,
        opacity: (lastKf.opacity !== undefined && lastKf.opacity > 0) ? lastKf.opacity : 1.0,
        fillColor: inheritedFill,
        strokeColor: inheritedStroke,
        strokeWidth: inheritedStrokeWidth,
        shape: inheritedShape,
        text: inheritedText,
        fontSize: inheritedFontSize,
        textAlign: inheritedTextAlign,
        verticalAlign: inheritedVerticalAlign,
        textTransition: inheritedTextTransition,
        easing: 'linear'
      };
      if (lastKf.opacity === 0) {
        lastKf.opacity = 1.0;
      }
    } else if (clampedTime < firstKf.time) {
      kfProps = {
        x: customX !== null ? Math.round(customX) : firstKf.x,
        y: customY !== null ? Math.round(customY) : firstKf.y,
        width: firstKf.width,
        height: firstKf.height,
        rotation: firstKf.rotation || 0,
        spinEffect: inheritedSpinEffect,
        skewX: firstKf.skewX || 0,
        skewY: firstKf.skewY || 0,
        opacity: (firstKf.opacity !== undefined && firstKf.opacity > 0) ? firstKf.opacity : 1.0,
        fillColor: inheritedFill,
        strokeColor: inheritedStroke,
        strokeWidth: inheritedStrokeWidth,
        shape: inheritedShape,
        text: inheritedText,
        fontSize: inheritedFontSize,
        textAlign: inheritedTextAlign,
        verticalAlign: inheritedVerticalAlign,
        textTransition: inheritedTextTransition,
        easing: 'linear'
      };
      if (firstKf.opacity === 0) {
        firstKf.opacity = 1.0;
      }
    } else {
      const cur = evaluateObjectAtTime(obj, clampedTime, this.state.pathType);
      kfProps = {
        x: customX !== null ? Math.round(customX) : Math.round(cur.x),
        y: customY !== null ? Math.round(customY) : Math.round(cur.y),
        width: cur.width,
        height: cur.height,
        rotation: cur.rotation || 0,
        spinEffect: inheritedSpinEffect,
        skewX: cur.skewX || 0,
        skewY: cur.skewY || 0,
        opacity: (cur.opacity !== undefined && cur.opacity > 0) ? cur.opacity : 1.0,
        fillColor: inheritedFill,
        strokeColor: inheritedStroke,
        strokeWidth: inheritedStrokeWidth,
        shape: inheritedShape,
        text: inheritedText,
        fontSize: inheritedFontSize,
        textAlign: inheritedTextAlign,
        verticalAlign: inheritedVerticalAlign,
        textTransition: inheritedTextTransition,
        easing: 'linear'
      };
    }

    const newKf = {
      id: `kf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      time: clampedTime,
      ...kfProps
    };

    obj.keyframes.push(newKf);
    obj.keyframes.sort((a, b) => a.time - b.time);
    if (obj.groupId) this.syncGroupFromLeader(obj.groupId);
    this.state.selectedKeyframeId = newKf.id;
    if (obj.groupId && obj.groupLeaderId) {
      this.state.selectedObjectIds = this.getCurrentStage().objects.filter(o => o.groupId === obj.groupId).map(o => o.id);
    } else {
      this.state.selectedObjectIds = [objId];
    }

    this.seekTo(clampedTime);
    this.showToast(`➕ ${clampedTime.toFixed(2)}秒にキーフレームを追加しました`);
    this.render();
  }

  _getEffectPresetSpec(effectType, basePose, isEnter) {
    const w = basePose.width ?? 40;
    const h = basePose.height ?? 40;
    const fs = basePose.fontSize ?? 24;
    const rot = basePose.rotation || 0;
    const specs = {
      fade: { label: 'じわっと', patch: { opacity: 0 }, easing: 'easeInOut' },
      zoom: {
        label: 'ズーム',
        patch: {
          width: Math.max(6, Math.round(w * 0.12)),
          height: Math.max(6, Math.round(h * 0.12)),
          fontSize: Math.max(4, Math.round(fs * 0.15)),
          opacity: 0
        },
        easing: isEnter ? 'easeOut' : 'easeIn'
      },
      bounce: {
        label: 'ポンッと弾む',
        patch: {
          width: Math.max(6, Math.round(w * 0.15)),
          height: Math.max(6, Math.round(h * 0.15)),
          fontSize: Math.max(4, Math.round(fs * 0.2)),
          opacity: 0
        },
        easing: isEnter ? 'bounceOut' : 'easeIn'
      },
      'slide-left': { label: '左スライド', patch: { x: Math.round(basePose.x - 160), opacity: 0 }, easing: isEnter ? 'easeOut' : 'easeIn' },
      'slide-right': { label: '右スライド', patch: { x: Math.round(basePose.x + 160), opacity: 0 }, easing: isEnter ? 'easeOut' : 'easeIn' },
      'slide-up': { label: '上スライド', patch: { y: Math.round(basePose.y - 140), opacity: 0 }, easing: isEnter ? 'easeOut' : 'easeIn' },
      'slide-down': { label: '下スライド', patch: { y: Math.round(basePose.y + 140), opacity: 0 }, easing: isEnter ? 'easeOut' : 'easeIn' },
      spin: {
        label: '回転',
        patch: {
          rotation: rot + (isEnter ? -360 : 360),
          width: Math.max(6, Math.round(w * 0.25)),
          height: Math.max(6, Math.round(h * 0.25)),
          fontSize: Math.max(4, Math.round(fs * 0.28)),
          opacity: 0
        },
        easing: isEnter ? 'easeOut' : 'easeIn'
      }
    };
    return specs[effectType] || specs.fade;
  }

  _stripEffectRole(obj, kind, stageDur) {
    if (!obj || !obj.keyframes) return {};
    obj.keyframes.sort((a, b) => a.time - b.time);

    if (kind === 'enter') {
      const kStart = obj.keyframes.find(k => k._effectRole === 'enter-start');
      const kEnd = obj.keyframes.find(k => k._effectRole === 'enter-end');
      const prevTime = kStart ? kStart.time : null;
      const wasDelayed = !!kStart?._effectDelayedStart;
      if (kStart && kEnd) {
        Object.assign(kStart, {
          x: kEnd.x, y: kEnd.y, width: kEnd.width, height: kEnd.height,
          rotation: kEnd.rotation || 0, fontSize: kEnd.fontSize, opacity: 1
        });
        delete kStart._effectRole;
        delete kStart._linearOut;
        delete kStart._effectDelayedStart;
        if (kEnd._effectCreated) {
          obj.keyframes = obj.keyframes.filter(k => k !== kEnd);
        } else {
          delete kEnd._effectRole;
          delete kEnd._linearIn;
        }
      } else if (kStart) {
        kStart.opacity = 1;
        delete kStart._effectRole;
        delete kStart._linearOut;
        delete kStart._effectDelayedStart;
      }
      obj.keyframes.sort((a, b) => a.time - b.time);
      return { prevTime, wasDelayed };
    }

    const kStart = obj.keyframes.find(k => k._effectRole === 'exit-start');
    const kEnd = obj.keyframes.find(k => k._effectRole === 'exit-end');
    const prevEndTime = kEnd ? kEnd.time : null;
    const wasEarly = !!kEnd?._effectEarlyEnd;
    if (kEnd && kStart) {
      Object.assign(kEnd, {
        x: kStart.x, y: kStart.y, width: kStart.width, height: kStart.height,
        rotation: kStart.rotation || 0, fontSize: kStart.fontSize, opacity: 1
      });
      delete kEnd._effectRole;
      delete kEnd._linearIn;
      delete kEnd._effectEarlyEnd;
      if (kStart._effectCreated) {
        obj.keyframes = obj.keyframes.filter(k => k !== kStart);
      } else {
        delete kStart._effectRole;
        delete kStart._linearOut;
      }
    } else if (kEnd) {
      kEnd.opacity = 1;
      delete kEnd._effectRole;
      delete kEnd._linearIn;
      delete kEnd._effectEarlyEnd;
    }
    obj.keyframes.sort((a, b) => a.time - b.time);
    return { prevEndTime, wasEarly, stageDur };
  }

  _resolveTargetObjectIds(rawIds) {
    const stage = this.getCurrentStage();
    if (!stage) return [];
    const seen = new Set();
    const out = [];
    rawIds.forEach(id => {
      const o = stage.objects.find(x => x.id === id);
      if (!o) return;
      const leaderId = (o.groupId && o.groupLeaderId) ? o.groupLeaderId : o.id;
      if (!seen.has(leaderId)) {
        seen.add(leaderId);
        out.push(leaderId);
      }
    });
    return out;
  }

  applyEnterEffect(rawIds, effectType = 'fade', durSec = 0.5, fromCurrentTime = false) {
    const stage = this.getCurrentStage();
    const ids = this._resolveTargetObjectIds(Array.isArray(rawIds) ? rawIds : [rawIds]);
    if (!stage || ids.length === 0) return;

    const stageDur = Math.max(0.5, stage.duration || 5.0);
    const dur = Math.max(0.2, Math.min(stageDur * 0.75, parseFloat(durSec) || 0.5));
    const historyLabel = effectType === 'none' ? '登場効果の解除' : '登場効果の設定';
    this.saveHistory(historyLabel);

    let lastLabel = '効果なし';
    ids.forEach(id => {
      const obj = stage.objects.find(o => o.id === id);
      if (!obj || !obj.keyframes || obj.keyframes.length === 0) return;

      const { prevTime, wasDelayed } = this._stripEffectRole(obj, 'enter', stageDur);
      obj.keyframes.sort((a, b) => a.time - b.time);

      if (effectType === 'none') {
        obj.enterEffect = 'none';
        if (wasDelayed && obj.keyframes[0]) {
          obj.keyframes[0].time = 0;
        }
        this.syncAutoEndKeyframe(obj, 0);
        if (obj.groupId && obj.groupLeaderId) this.syncGroupFromLeader(obj.groupId);
        return;
      }

      const firstKf = obj.keyframes[0];
      let startTime = fromCurrentTime
        ? Math.round(Math.max(0, Math.min(stageDur - 0.25, this.state.currentTime || 0)) * 20) / 20
        : (prevTime !== null ? prevTime : firstKf.time);
      if (startTime < 0.04) startTime = 0;

      const isDelayed = startTime > 0.04;
      if (fromCurrentTime && firstKf.time < startTime - 0.04) {
        // 開始前が静止状態のみなら最初のキーフレームごと開始時刻へ寄せて登場前を非表示にする
        const hasEarlyCustom = obj.keyframes.some((k, i) => i > 0 && k.time < startTime - 0.04 && !k.autoEnd);
        if (!hasEarlyCustom) {
          firstKf.time = startTime;
        }
      }

      const endTime = Math.min(stageDur, Math.round((startTime + dur) * 20) / 20);
      if (endTime <= startTime + 0.05) return;

      // 登場完了時点の本来の姿（位置・大きさ・角度）を取得
      const rawPose = evaluateObjectAtTime(obj, endTime, this.state.pathType);
      const basePose = {
        ...rawPose,
        opacity: 1,
        fontSize: rawPose.fontSize || obj.fontSize || 24
      };
      const spec = this._getEffectPresetSpec(effectType, basePose, true);
      lastLabel = spec.label;

      obj.enterEffect = effectType;
      obj.effectDuration = dur;

      // enter-start キーフレーム設定
      let startKf = obj.keyframes.find(k => Math.abs(k.time - startTime) <= 0.04);
      if (startKf) {
        Object.assign(startKf, spec.patch, {
          _effectRole: 'enter-start',
          _linearOut: true,
          _effectDelayedStart: isDelayed
        });
      } else {
        startKf = this._makeKeyframe(basePose, obj, startTime, {
          ...spec.patch,
          _effectRole: 'enter-start',
          _effectCreated: true,
          _linearOut: true,
          _effectDelayedStart: isDelayed
        });
        obj.keyframes.push(startKf);
      }

      // enter-end キーフレーム設定
      let endKf = obj.keyframes.find(k => Math.abs(k.time - endTime) <= 0.04);
      if (endKf) {
        endKf.opacity = 1;
        endKf.easing = spec.easing;
        endKf._effectRole = 'enter-end';
        endKf._linearIn = true;
      } else {
        endKf = this._makeKeyframe(basePose, obj, endTime, {
          opacity: 1,
          easing: spec.easing,
          _effectRole: 'enter-end',
          _effectCreated: true,
          _linearIn: true
        });
        obj.keyframes.push(endKf);
      }

      obj.keyframes.sort((a, b) => a.time - b.time);
      this.syncAutoEndKeyframe(obj, startTime);
      if (obj.groupId && obj.groupLeaderId) this.syncGroupFromLeader(obj.groupId);
    });

    this.render();
    if (effectType === 'none') {
      this.showToast('✨ 登場効果を解除しました');
    } else {
      this.showToast(`✨ 登場効果「${lastLabel} (${dur}秒)」を設定しました`);
    }
  }

  applyExitEffect(rawIds, effectType = 'fade', durSec = 0.5, atCurrentTime = false) {
    const stage = this.getCurrentStage();
    const ids = this._resolveTargetObjectIds(Array.isArray(rawIds) ? rawIds : [rawIds]);
    if (!stage || ids.length === 0) return;

    const stageDur = Math.max(0.5, stage.duration || 5.0);
    const dur = Math.max(0.2, Math.min(stageDur * 0.75, parseFloat(durSec) || 0.5));
    const historyLabel = effectType === 'none' ? '退場効果の解除' : '退場効果の設定';
    this.saveHistory(historyLabel);

    let lastLabel = '効果なし';
    ids.forEach(id => {
      const obj = stage.objects.find(o => o.id === id);
      if (!obj || !obj.keyframes || obj.keyframes.length === 0) return;

      const { prevEndTime, wasEarly } = this._stripEffectRole(obj, 'exit', stageDur);
      obj.keyframes.sort((a, b) => a.time - b.time);

      if (effectType === 'none') {
        obj.exitEffect = 'none';
        const lastKf = obj.keyframes[obj.keyframes.length - 1];
        if (lastKf) {
          if (wasEarly) lastKf.time = stageDur;
          lastKf.opacity = 1;
          lastKf.autoEnd = Math.abs(lastKf.time - stageDur) < 0.05;
        }
        if (obj.groupId && obj.groupLeaderId) this.syncGroupFromLeader(obj.groupId);
        return;
      }

      const firstKf = obj.keyframes[0];
      const minEnd = Math.min(stageDur, Math.max(0.25, firstKf.time + 0.25));
      let exitEndTime = atCurrentTime
        ? Math.round(Math.max(minEnd, Math.min(stageDur, this.state.currentTime || stageDur)) * 20) / 20
        : (prevEndTime !== null ? prevEndTime : Math.max(minEnd, obj.keyframes[obj.keyframes.length - 1].time));
      if (exitEndTime > stageDur - 0.04) exitEndTime = stageDur;
      const isEarly = exitEndTime < stageDur - 0.04;

      if (atCurrentTime) {
        obj.keyframes = obj.keyframes.filter(k => k.time <= exitEndTime + 0.04);
      }

      if (obj.keyframes.length === 1) {
        const k0 = obj.keyframes[0];
        obj.keyframes.push(this._makeKeyframe(k0, obj, exitEndTime, { autoEnd: false }));
      }
      obj.keyframes.sort((a, b) => a.time - b.time);

      const exitStartTime = Math.max(firstKf.time, Math.round((exitEndTime - dur) * 20) / 20);
      const rawPose = evaluateObjectAtTime(obj, exitStartTime, this.state.pathType);
      const basePose = {
        ...rawPose,
        opacity: 1,
        fontSize: rawPose.fontSize || obj.fontSize || 24
      };
      const spec = this._getEffectPresetSpec(effectType, basePose, false);
      lastLabel = spec.label;

      obj.exitEffect = effectType;
      obj.effectDuration = dur;

      // exit-start キーフレーム設定
      let startKf = obj.keyframes.find(k => Math.abs(k.time - exitStartTime) <= 0.04);
      if (startKf) {
        startKf.opacity = 1;
        startKf._effectRole = 'exit-start';
        startKf._linearOut = true;
      } else {
        startKf = this._makeKeyframe(basePose, obj, exitStartTime, {
          opacity: 1,
          _effectRole: 'exit-start',
          _effectCreated: true,
          _linearOut: true
        });
        obj.keyframes.push(startKf);
      }

      // exit-end キーフレーム設定
      obj.keyframes.sort((a, b) => a.time - b.time);
      let endKf = obj.keyframes.find(k => Math.abs(k.time - exitEndTime) <= 0.04);
      if (endKf) {
        Object.assign(endKf, spec.patch, {
          time: exitEndTime,
          autoEnd: false,
          easing: spec.easing,
          _effectRole: 'exit-end',
          _linearIn: true,
          _effectEarlyEnd: isEarly
        });
      } else {
        endKf = this._makeKeyframe(basePose, obj, exitEndTime, {
          ...spec.patch,
          autoEnd: false,
          easing: spec.easing,
          _effectRole: 'exit-end',
          _effectCreated: true,
          _linearIn: true,
          _effectEarlyEnd: isEarly
        });
        obj.keyframes.push(endKf);
      }

      obj.keyframes.sort((a, b) => a.time - b.time);
      if (obj.groupId && obj.groupLeaderId) this.syncGroupFromLeader(obj.groupId);
    });

    this.render();
    if (effectType === 'none') {
      this.showToast('💨 退場効果を解除しました');
    } else {
      this.showToast(`💨 退場効果「${lastLabel} (${dur}秒)」を設定しました`);
    }
  }

  addFadeIn(objId) {
    this.applyEnterEffect([objId], 'fade', 0.5, false);
  }

  addFadeOut(objId) {
    this.applyExitEffect([objId], 'fade', 0.5, false);
  }

  toggleObjectVisible(id) {
    const obj = this.getCurrentStage().objects.find(o => o.id === id);
    if (obj) { obj.visible = !obj.visible; this.render(); }
  }

  toggleObjectLock(id) {
    const obj = this.getCurrentStage().objects.find(o => o.id === id);
    if (obj) { obj.locked = !obj.locked; this.render(); }
  }

  deleteObject(id) {
    const stage = this.getCurrentStage();
    stage.objects = stage.objects.filter(o => o.id !== id);
    this.state.selectedObjectIds = this.state.selectedObjectIds.filter(i => i !== id);
    this.render();
  }

  getPrimarySelectedObject() {
    if (this.state.selectedObjectIds.length === 0) return null;
    const firstId = this.state.selectedObjectIds[0];
    return this.getCurrentStage().objects.find(o => o.id === firstId) || null;
  }

  getSelectedOrActiveKeyframe(obj) {
    if (!obj) return null;
    if (this.state.selectedKeyframeId) {
      const kf = obj.keyframes.find(k => k.id === this.state.selectedKeyframeId);
      if (kf) return kf;
    }
    const currentTime = this.state.currentTime;
    let closest = obj.keyframes[0];
    let minDiff = 999;
    obj.keyframes.forEach(k => {
      const diff = Math.abs(k.time - currentTime);
      if (diff < minDiff) { minDiff = diff; closest = k; }
    });
    return closest;
  }


  // === モーダルダイアログ: 自由に回転 ===
  openRotateDialog() {
    const ids = this.state.selectedObjectIds;
    if (ids.length === 0) return;

    const overlay = document.getElementById('modal-rotate-overlay');
    const slider = document.getElementById('input-rotate-slider');
    const numInput = document.getElementById('input-rotate-number');
    const closeBtn = document.getElementById('btn-close-rotate-modal');
    const cancelBtn = document.getElementById('btn-cancel-rotate-modal');
    const applyBtn = document.getElementById('btn-apply-rotate-modal');
    const presetBtns = overlay.querySelectorAll('.preset-rotate-btn');

    // 初期状態のスナップショット（プレビュー＆キャンセル用）
    const objects = this.getCurrentStage().objects;
    const initialStates = new Map();
    ids.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        initialStates.set(id, JSON.parse(JSON.stringify(obj.keyframes)));
      }
    });

    // 初期化
    slider.value = 0;
    numInput.value = 0;
    overlay.style.display = 'flex';

    // バウンディングボックス中心
    let rotCenter = null;
    if (ids.length > 1) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        if (obj) {
          const s = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
          minX = Math.min(minX, s.x - s.width / 2);
          maxX = Math.max(maxX, s.x + s.width / 2);
          minY = Math.min(minY, s.y - s.height / 2);
          maxY = Math.max(maxY, s.y + s.height / 2);
        }
      });
      if (minX !== Infinity) rotCenter = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
    }

    const preview = (deg) => {
      const deltaDeg = parseInt(deg, 10) || 0;
      const rad = (deltaDeg * Math.PI) / 180;
      const currentTime = this.state.currentTime;

      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        if (!obj) return;
        const initKfs = initialStates.get(id);
        if (!initKfs) return;
        // 一時復元
        obj.keyframes = JSON.parse(JSON.stringify(initKfs));

        const curState = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
        let newX = curState.x;
        let newY = curState.y;

        if (rotCenter && ids.length > 1) {
          const dx = curState.x - rotCenter.x;
          const dy = curState.y - rotCenter.y;
          newX = rotCenter.x + dx * Math.cos(rad) - dy * Math.sin(rad);
          newY = rotCenter.y + dx * Math.sin(rad) + dy * Math.cos(rad);
        }

        const newRot = Math.round(((curState.rotation || 0) + deltaDeg) % 360);

        const existingKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
        if (existingKf) {
          existingKf.x = Math.round(newX);
          existingKf.y = Math.round(newY);
          existingKf.rotation = newRot;
        } else {
          obj.keyframes.push({
            id: `kf_${Date.now()}_${id}`,
            time: currentTime,
            x: Math.round(newX),
            y: Math.round(newY),
            width: curState.width,
            height: curState.height,
            rotation: newRot,
            skewX: curState.skewX || 0,
            skewY: curState.skewY || 0,
            opacity: curState.opacity,
            fillColor: curState.fillColor,
            strokeColor: curState.strokeColor,
            strokeWidth: curState.strokeWidth,
            shape: curState.shape,
            text: curState.text,
            fontSize: curState.fontSize,
            easing: 'easeInOut'
          });
        }
        obj.keyframes.sort((a, b) => a.time - b.time);
      });
      this.render();
    };

    const cleanup = () => {
      overlay.style.display = 'none';
      slider.oninput = null;
      numInput.oninput = null;
      closeBtn.onclick = null;
      cancelBtn.onclick = null;
      applyBtn.onclick = null;
      presetBtns.forEach(btn => btn.onclick = null);
      window.removeEventListener('keydown', handleKey);
    };

    const revert = () => {
      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        const initKfs = initialStates.get(id);
        if (obj && initKfs) {
          obj.keyframes = JSON.parse(JSON.stringify(initKfs));
        }
      });
      this.render();
      cleanup();
    };

    const apply = () => {
      const finalDeg = parseInt(slider.value, 10) || 0;
      // 初期状態に戻してからhandleObjectsRotatedを呼び出し（履歴を正しく1件保存）
      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        const initKfs = initialStates.get(id);
        if (obj && initKfs) {
          obj.keyframes = JSON.parse(JSON.stringify(initKfs));
        }
      });
      cleanup();
      if (finalDeg !== 0) {
        this.handleObjectsRotated(ids, finalDeg, rotCenter);
        this.showToast(`↻ 角度 ${finalDeg > 0 ? '+' : ''}${finalDeg}° 回転しました`);
      }
    };

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        revert();
      } else if (e.key === 'Enter') {
        apply();
      }
    };

    slider.oninput = () => {
      numInput.value = slider.value;
      preview(slider.value);
    };
    numInput.oninput = () => {
      slider.value = numInput.value;
      preview(numInput.value);
    };
    presetBtns.forEach(btn => {
      btn.onclick = () => {
        const a = btn.getAttribute('data-angle');
        slider.value = a;
        numInput.value = a;
        preview(a);
      };
    });

    closeBtn.onclick = revert;
    cancelBtn.onclick = revert;
    applyBtn.onclick = apply;
    overlay.onclick = (e) => { if (e.target === overlay) revert(); };
    window.addEventListener('keydown', handleKey);
  }

  // === モーダルダイアログ: 自由に変形 (傾斜/シアー) ===
  openSkewDialog() {
    const ids = this.state.selectedObjectIds;
    if (ids.length === 0) return;

    const overlay = document.getElementById('modal-skew-overlay');
    const sliderX = document.getElementById('input-skew-x-slider');
    const numX = document.getElementById('input-skew-x-number');
    const sliderY = document.getElementById('input-skew-y-slider');
    const numY = document.getElementById('input-skew-y-number');
    const closeBtn = document.getElementById('btn-close-skew-modal');
    const cancelBtn = document.getElementById('btn-cancel-skew-modal');
    const applyBtn = document.getElementById('btn-apply-skew-modal');
    const presetBtns = overlay.querySelectorAll('.preset-skew-btn');

    // 初期状態のスナップショット
    const objects = this.getCurrentStage().objects;
    const initialStates = new Map();
    ids.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (obj) {
        initialStates.set(id, JSON.parse(JSON.stringify(obj.keyframes)));
      }
    });

    // 選択オブジェクトの現在のskewX, skewYを取得
    const firstObj = objects.find(o => o.id === ids[0]);
    const firstState = firstObj ? evaluateObjectAtTime(firstObj, this.state.currentTime, this.state.pathType) : null;
    const initSkewX = Math.round(firstState?.skewX || 0);
    const initSkewY = Math.round(firstState?.skewY || 0);

    sliderX.value = initSkewX;
    numX.value = initSkewX;
    sliderY.value = initSkewY;
    numY.value = initSkewY;
    overlay.style.display = 'flex';

    const preview = (sx, sy) => {
      const curSx = parseInt(sx, 10) || 0;
      const curSy = parseInt(sy, 10) || 0;
      const currentTime = this.state.currentTime;

      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        if (!obj) return;
        const initKfs = initialStates.get(id);
        if (!initKfs) return;
        obj.keyframes = JSON.parse(JSON.stringify(initKfs));

        const curState = evaluateObjectAtTime(obj, currentTime, this.state.pathType);
        const existingKf = obj.keyframes.find(k => Math.abs(k.time - currentTime) <= 0.05);
        if (existingKf) {
          existingKf.skewX = curSx;
          existingKf.skewY = curSy;
        } else {
          obj.keyframes.push({
            id: `kf_${Date.now()}_${id}`,
            time: currentTime,
            x: curState.x,
            y: curState.y,
            width: curState.width,
            height: curState.height,
            rotation: curState.rotation,
            skewX: curSx,
            skewY: curSy,
            opacity: curState.opacity,
            fillColor: curState.fillColor,
            strokeColor: curState.strokeColor,
            strokeWidth: curState.strokeWidth,
            shape: curState.shape,
            text: curState.text,
            fontSize: curState.fontSize,
            easing: 'easeInOut'
          });
        }
        obj.keyframes.sort((a, b) => a.time - b.time);
      });
      this.render();
    };

    const cleanup = () => {
      overlay.style.display = 'none';
      sliderX.oninput = null;
      numX.oninput = null;
      sliderY.oninput = null;
      numY.oninput = null;
      closeBtn.onclick = null;
      cancelBtn.onclick = null;
      applyBtn.onclick = null;
      presetBtns.forEach(btn => btn.onclick = null);
      window.removeEventListener('keydown', handleKey);
    };

    const revert = () => {
      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        const initKfs = initialStates.get(id);
        if (obj && initKfs) {
          obj.keyframes = JSON.parse(JSON.stringify(initKfs));
        }
      });
      this.render();
      cleanup();
    };

    const apply = () => {
      const finalSx = parseInt(sliderX.value, 10) || 0;
      const finalSy = parseInt(sliderY.value, 10) || 0;
      // 初期状態に戻してから履歴を保存（Undo/Redoが正確に機能）
      ids.forEach(id => {
        const obj = objects.find(o => o.id === id);
        const initKfs = initialStates.get(id);
        if (obj && initKfs) {
          obj.keyframes = JSON.parse(JSON.stringify(initKfs));
        }
      });
      this.saveHistory('自由変形 (傾斜)');
      preview(finalSx, finalSy);
      cleanup();
      this.showToast(`▱ 傾斜変形 (X: ${finalSx}°, Y: ${finalSy}°) を適用しました`);
    };

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        revert();
      } else if (e.key === 'Enter') {
        apply();
      }
    };

    sliderX.oninput = () => {
      numX.value = sliderX.value;
      preview(sliderX.value, sliderY.value);
    };
    numX.oninput = () => {
      sliderX.value = numX.value;
      preview(numX.value, sliderY.value);
    };
    sliderY.oninput = () => {
      numY.value = sliderY.value;
      preview(sliderX.value, sliderY.value);
    };
    numY.oninput = () => {
      sliderY.value = numY.value;
      preview(sliderX.value, numY.value);
    };

    presetBtns.forEach(btn => {
      btn.onclick = () => {
        const sx = btn.getAttribute('data-sx');
        const sy = btn.getAttribute('data-sy');
        sliderX.value = sx;
        numX.value = sx;
        sliderY.value = sy;
        numY.value = sy;
        preview(sx, sy);
      };
    });

    closeBtn.onclick = revert;
    cancelBtn.onclick = revert;
    applyBtn.onclick = apply;
    overlay.onclick = (e) => { if (e.target === overlay) revert(); };
    window.addEventListener('keydown', handleKey);
  }

  updateInspector() {
    const obj = this.getPrimarySelectedObject();
    const count = this.state.selectedObjectIds.length;
    const stage = this.getCurrentStage();

    const countBadge = document.getElementById('selected-count-badge');
    const kfBadge = document.getElementById('selected-kf-badge');

    // 長押し時のみ表示されるフローティング操作バーの更新
    const quickBar = document.getElementById('stage-quick-bar');
    if (quickBar) {
      if (count > 0 && !this.state.isPlaying && this.quickBarOpen) {
        quickBar.style.display = 'flex';
        const btnEditTxt = document.getElementById('btn-quick-edit-text');
        const btnQGroup = document.getElementById('btn-quick-group');
        const btnQUngroup = document.getElementById('btn-quick-ungroup');
        const hasGrouped = this.state.selectedObjectIds.some(id => {
          const o = stage?.objects?.find(x => x.id === id);
          return o && o.groupId;
        });
        if (btnEditTxt) btnEditTxt.style.display = (count === 1 && obj && obj.type === SHAPE_TYPES.TEXT) ? 'inline-flex' : 'none';
        if (btnQGroup) btnQGroup.style.display = count >= 2 ? 'inline-flex' : 'none';
        if (btnQUngroup) btnQUngroup.style.display = hasGrouped ? 'inline-flex' : 'none';
        this.stage?.updateQuickBarPosition();
        requestAnimationFrame(() => this.stage?.updateQuickBarPosition());
      } else {
        quickBar.style.display = 'none';
      }
    }

    if (this.btnGroup) this.btnGroup.disabled = count < 2;
    if (this.btnUngroup) this.btnUngroup.disabled = !obj || !obj.groupId;

    // 整列ツールの有効・無効切り替え
    const alignToolsRow = document.getElementById('align-tools-row');
    if (alignToolsRow) {
      const alignBtns = alignToolsRow.querySelectorAll('.btn-align');
      alignBtns.forEach(btn => {
        const isDist = btn.id.includes('distribute');
        btn.disabled = isDist ? count < 3 : count < 2;
      });
    }

    // 重なり順ボタンの有効・無効切り替え
    const layerBtns = document.querySelectorAll('.layer-order-btn-group button');
    layerBtns.forEach(btn => {
      btn.disabled = count === 0;
    });

    // リボンのコンテキストタブ（「🎨 色・形」選択時のみ表示）「デザイン」状態の同期
    const ribStyleEmpty = document.getElementById('ribbon-style-empty');
    const ribStyleControls = document.getElementById('ribbon-style-controls');
    const ribStyleTab = document.getElementById('ribbon-tab-style');
    const ribSceneName = document.getElementById('ribbon-scene-name');
    if (ribSceneName && stage && document.activeElement !== ribSceneName) {
      ribSceneName.value = stage.name;
    }
    if (ribStyleTab) {
      if (count > 0) {
        ribStyleTab.style.display = 'inline-flex';
      } else {
        if (ribStyleTab.classList.contains('active')) {
          this.switchRibbonTab?.('parts');
        }
        ribStyleTab.style.display = 'none';
      }
    }

    // 未選択時はシーン＆背景設定を表示
    if (!obj) {
      if (ribStyleEmpty) ribStyleEmpty.style.display = 'block';
      if (ribStyleControls) ribStyleControls.style.display = 'none';
      const ribDelKf = document.getElementById('ribbon-btn-del-kf');
      if (ribDelKf) ribDelKf.disabled = true;

      if (this.sceneInspectorForm) this.sceneInspectorForm.style.display = 'flex';
      if (this.objectInspectorForm) this.objectInspectorForm.style.display = 'none';

      if (countBadge) {
        countBadge.textContent = `${stage ? stage.name : 'シーン'} (背景・設定)`;
      }
      if (kfBadge) {
        kfBadge.textContent = 'シーン';
        kfBadge.className = 'badge';
      }

      if (this.propSceneName && stage) this.propSceneName.value = stage.name;
      if (stage) this.syncSceneDurationUI(stage.duration);
      if (this.sidebarBgColorInput && stage) this.sidebarBgColorInput.value = stage.backgroundColor || '#ffffff';
      if (this.stageBgColorInput && stage) this.stageBgColorInput.value = stage.backgroundColor || '#ffffff';

      this.updateBgSwatchesActive(stage ? stage.backgroundColor : '#ffffff');
      return;
    }

    // オブジェクト選択時はオブジェクトプロパティを表示
    if (ribStyleEmpty) ribStyleEmpty.style.display = 'none';
    if (ribStyleControls) ribStyleControls.style.display = 'flex';
    if (this.sceneInspectorForm) this.sceneInspectorForm.style.display = 'none';
    if (this.objectInspectorForm) this.objectInspectorForm.style.display = 'flex';

    if (countBadge) {
      countBadge.textContent = count > 1 ? `${count} 個選択中` : obj.name;
    }

    const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
    const kf = this.getSelectedOrActiveKeyframe(obj);

    if (this.propName) this.propName.value = count > 1 ? `複数選択 (${count})` : obj.name;
    if (this.propPosX) this.propPosX.value = Math.round(state.x);
    if (this.propPosY) this.propPosY.value = Math.round(state.y);
    if (this.propWidth) this.propWidth.value = Math.round(state.width);
    if (this.propHeight) this.propHeight.value = Math.round(state.height);
    if (this.propRotation) this.propRotation.value = Math.round(state.rotation || 0);
    if (this.propOpacity) this.propOpacity.value = state.opacity.toFixed(2);
    if (!this.propSkewX) this.propSkewX = document.getElementById('prop-skew-x');
    if (!this.propSkewY) this.propSkewY = document.getElementById('prop-skew-y');
    if (this.propSkewX) this.propSkewX.value = Math.round(state.skewX || 0);
    if (this.propSkewY) this.propSkewY.value = Math.round(state.skewY || 0);
    if (this.propStrokeWidth) this.propStrokeWidth.value = Math.round(state.strokeWidth);

    const normFill = normalizeColor(state.fillColor);
    const normStroke = normalizeColor(state.strokeColor);
    if (this.propCustomFill) this.propCustomFill.value = normFill.startsWith('#') && normFill.length === 7 ? normFill : '#ef4444';
    if (this.propCustomStroke) this.propCustomStroke.value = normStroke.startsWith('#') && normStroke.length === 7 ? normStroke : '#ffffff';

    const ribCustomFill = document.getElementById('ribbon-custom-fill');
    const ribCustomStroke = document.getElementById('ribbon-custom-stroke');
    const ribStrokeWidth = document.getElementById('ribbon-stroke-width');
    const ribEditText = document.getElementById('ribbon-btn-edit-text');
    if (ribCustomFill) ribCustomFill.value = normFill.startsWith('#') && normFill.length === 7 ? normFill : '#ef4444';
    if (ribCustomStroke) ribCustomStroke.value = normStroke.startsWith('#') && normStroke.length === 7 ? normStroke : '#ffffff';
    if (ribStrokeWidth) ribStrokeWidth.value = Math.round(state.strokeWidth);
    if (ribEditText) ribEditText.style.display = (count === 1 && obj.type === SHAPE_TYPES.TEXT) ? 'inline-flex' : 'none';
    const ribSpacingWrap = document.getElementById('ribbon-group-spacing-wrap');
    if (ribSpacingWrap) ribSpacingWrap.style.display = count >= 2 ? 'inline-flex' : 'none';
    const ribTextStyleWrap = document.getElementById('ribbon-text-style-wrap');
    if (ribTextStyleWrap) ribTextStyleWrap.style.display = obj.type === SHAPE_TYPES.TEXT ? 'inline-flex' : 'none';
    this.syncTextStyleControls(obj, state);

    this.updateSwatchHighlights(normFill, normStroke);

    const textGroup = document.getElementById('text-props-group');
    const textTransGroup = document.getElementById('text-transition-group');
    if (textGroup) {
      textGroup.style.display = obj.type === SHAPE_TYPES.TEXT ? 'flex' : 'none';
      if (this.propText && document.activeElement !== this.propText) {
        this.propText.value = (state.text !== undefined && state.text !== null) ? state.text : 'テキスト';
      }
      if (this.propFontSize) this.propFontSize.value = Math.round(state.fontSize || 24);

      // 横揃えボタンのアクティブ更新
      const curAlignH = (kf && kf.textAlign) || state.textAlign || 'center';
      document.querySelectorAll('#btn-group-text-align-h [data-align-h]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-align-h') === curAlignH);
      });

      // 縦揃えボタンのアクティブ更新
      const curAlignV = (kf && kf.verticalAlign) || state.verticalAlign || 'middle';
      document.querySelectorAll('#btn-group-text-align-v [data-align-v]').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-align-v') === curAlignV);
      });
    }
    if (textTransGroup) {
      textTransGroup.style.display = obj.type === SHAPE_TYPES.TEXT ? 'flex' : 'none';
      const propTextTransition = document.getElementById('prop-text-transition');
      if (propTextTransition) {
        propTextTransition.value = (kf && kf.textTransition) || obj.textTransition || 'fade';
      }
    }

    if (this.propShape) {
      this.propShape.value = kf?.shape || obj.type || 'rect';
      this.propShape.disabled = obj.type === SHAPE_TYPES.IMAGE || obj.type === SHAPE_TYPES.TEXT;
    }
    const ribPropShape = document.getElementById('ribbon-prop-shape');
    if (ribPropShape) {
      ribPropShape.value = kf?.shape || obj.type || 'rect';
      ribPropShape.disabled = obj.type === SHAPE_TYPES.IMAGE || obj.type === SHAPE_TYPES.TEXT;
    }
    if (this.propEasing) {
      this.propEasing.value = kf?.easing || 'linear';
    }
    const ribPropEasing = document.getElementById('ribbon-prop-easing');
    if (ribPropEasing) {
      ribPropEasing.value = kf?.easing || 'linear';
    }
    const currentSpin = kf?.spinEffect || obj?.spinEffect || 'none';
    if (this.propSpinEffect) {
      this.propSpinEffect.value = currentSpin;
    }
    if (this.motionSpinSelect) {
      this.motionSpinSelect.value = currentSpin;
    }
    this.syncEffectPresetUI(obj);

    const ribDelKf = document.getElementById('ribbon-btn-del-kf');
    if (kfBadge) {
      if (kf && Math.abs(kf.time - this.state.currentTime) < 0.05) {
        kfBadge.textContent = `目印 (${kf.time.toFixed(2)}秒)`;
        kfBadge.className = 'badge active';
        if (this.btnDeleteKf) this.btnDeleteKf.disabled = obj.keyframes.length <= 1;
        if (ribDelKf) ribDelKf.disabled = obj.keyframes.length <= 1;
      } else {
        kfBadge.textContent = `つながる途中 (${this.state.currentTime.toFixed(2)}秒)`;
        kfBadge.className = 'badge';
        if (this.btnDeleteKf) this.btnDeleteKf.disabled = true;
        if (ribDelKf) ribDelKf.disabled = true;
      }
    }
    this.syncSimpleUI?.();
  }

  updateSwatchHighlights(fillColor, strokeColor) {
    const normFill = normalizeColor(fillColor);
    const normStroke = normalizeColor(strokeColor);

    if (this.fillSwatchesContainer) {
      Array.from(this.fillSwatchesContainer.children).forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.color === normFill);
      });
    }
    if (this.strokeSwatchesContainer) {
      Array.from(this.strokeSwatchesContainer.children).forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.color === normStroke);
      });
    }
    const ribFill = document.getElementById('ribbon-fill-swatches');
    if (ribFill) {
      Array.from(ribFill.children).forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.color === normFill);
      });
    }
    const ribStroke = document.getElementById('ribbon-stroke-swatches');
    if (ribStroke) {
      Array.from(ribStroke.children).forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.color === normStroke);
      });
    }

    // 背景スウォッチのハイライト
    const stage = this.getCurrentStage();
    this.updateBgSwatchesActive(stage ? stage.backgroundColor : '#ffffff');
  }

  updateTimeDisplay() {
    const cur = this.state.currentTime;
    const stage = this.getCurrentStage();
    const dur = stage.duration;
    const formatSec = (s) => {
      const mins = Math.floor(s / 60);
      const secs = (s % 60).toFixed(2);
      return `${mins.toString().padStart(2, '0')}:${secs.padStart(5, '0')}`;
    };
    this.timeDisplay.textContent = `${formatSec(cur)} / ${formatSec(dur)}`;

    const stageIdx = Math.max(0, this.state.stages.findIndex(s => s.id === stage.id)) + 1;
    const totalStages = this.state.stages.length;
    const bannerStatus = document.getElementById('play-banner-status');
    if (bannerStatus) {
      bannerStatus.textContent = this.state.isPlayingAllStages
        ? `▶ ぜんぶ再生中 (シーン ${stageIdx}/${totalStages})`
        : `▶ 再生中 (${cur.toFixed(1)}秒)`;
    }
    const fsStatus = document.getElementById('fs-status-text');
    if (fsStatus) {
      fsStatus.textContent = `シーン ${stageIdx}/${totalStages} ・ ${cur.toFixed(2)}s / ${dur.toFixed(1)}s`;
    }

    const simplePlayhead = document.getElementById('simple-tl-playhead');
    if (simplePlayhead && dur > 0) {
      const pct = Math.max(0, Math.min(100, (cur / dur) * 100));
      simplePlayhead.style.left = `${pct}%`;
    }
  }

  render() {
    this.updateTimeDisplay();
    this.updateInspector();
    this.stage.render();
    this.timeline.render();
    this.renderSimpleTimeline();
    this.stageManager.render();
    this.updateHistoryButtons();
    this.updateStageDimensionUI();
    this.syncSimpleUI?.();
  }

  // =========================================================================
  // v3.0.0 かんたん表示モード（大きいステージ＋左ツールバー＋1本タイムライン＋軌跡タップ編集）
  // =========================================================================
  setUiMode(mode, silent = false) {
    const next = mode === 'detail' ? 'detail' : 'simple';
    this.state.uiMode = next;
    try { localStorage.setItem('wak_ui_mode', next); } catch (e) {}

    document.body.classList.toggle('ui-simple-mode', next === 'simple');
    document.body.dataset.uiMode = next;

    const btnMode = document.getElementById('btn-toggle-ui-mode');
    if (btnMode) {
      btnMode.textContent = next === 'simple' ? '🎛 くわしく編集' : '✨ かんたん表示';
      btnMode.classList.toggle('in-detail', next === 'detail');
    }

    this.closeSimpleDrawer();
    this.closeKfPointPopover();

    requestAnimationFrame(() => {
      this.stage?.updateStageLayout();
      if (next === 'detail') {
        this.timeline?.resizeCanvas();
        this.timeline?.render();
      } else {
        this.renderSimpleTimeline();
      }
      this.syncSimpleUI();
    });

    if (!silent) {
      this.showToast(next === 'simple'
        ? '✨ かんたん表示（大きいステージ＋1本タイムライン）にしました'
        : '🎛 くわしく編集（複数タイムライン）に切り替えました');
    }
  }

  setupSimpleUI() {
    this._simpleDrawer = document.getElementById('simple-tool-drawer');
    this._simpleDrawerTitle = document.getElementById('simple-drawer-title');
    this._activeSimpleDrawer = null;
    this._kfPointPopover = document.getElementById('kf-point-popover');
    this._activeKfPopTarget = null;

    document.getElementById('btn-toggle-ui-mode')?.addEventListener('click', () => {
      this.setUiMode(this.state.uiMode === 'simple' ? 'detail' : 'simple');
    });

    // シーン移動・一覧・追加ピル
    document.getElementById('btn-simple-prev-scene')?.addEventListener('click', () => {
      const idx = this.state.stages.findIndex(s => s.id === this.state.currentStageId);
      if (idx > 0) this.switchStage(this.state.stages[idx - 1].id);
    });
    document.getElementById('btn-simple-next-scene')?.addEventListener('click', () => {
      const idx = this.state.stages.findIndex(s => s.id === this.state.currentStageId);
      if (idx >= 0 && idx < this.state.stages.length - 1) this.switchStage(this.state.stages[idx + 1].id);
    });
    document.getElementById('btn-simple-scene-list')?.addEventListener('click', () => {
      this.openSimpleDrawer('scenes');
    });
    document.getElementById('btn-simple-add-scene')?.addEventListener('click', () => {
      this.addNewStage();
    });
    document.getElementById('simple-btn-add-scene-panel')?.addEventListener('click', () => {
      this.addNewStage();
      this.renderSimpleScenesList();
    });
    document.getElementById('simple-btn-continue-scene')?.addEventListener('click', () => {
      this.addContinuationStage();
    });

    // 再生・全画面ボタン（かんたんモード用）
    document.getElementById('btn-simple-play-all')?.addEventListener('click', () => {
      this.togglePlay(true);
    });
    document.getElementById('btn-simple-fullscreen')?.addEventListener('click', () => {
      this.openFullscreenPlay();
    });

    // 左縦ツールバーボタン
    document.querySelectorAll('.simple-tool-btn[data-simple-drawer]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const name = btn.getAttribute('data-simple-drawer');
        if (this._floatingWindows?.has(name)) {
          const entry = this._floatingWindows.get(name);
          this._bringFloatingWindowToFront(entry.win);
          this.syncSimpleUI();
          return;
        }
        if (this._activeSimpleDrawer === name && this._simpleDrawer?.style.display !== 'none') {
          this.closeSimpleDrawer();
        } else {
          this.openSimpleDrawer(name);
        }
      });
    });

    document.getElementById('btn-close-simple-drawer')?.addEventListener('click', () => {
      this.closeSimpleDrawer();
    });

    // 1クリック系ボタンの共通委譲（既存リボン・サイドバー処理を再利用）
    document.querySelectorAll('#simple-tool-drawer [data-proxy-click]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-proxy-click');
        if (targetId === 'btn-upload-image') {
          this._lastUploadAnchorBtn = btn;
        }
        document.getElementById(targetId)?.click();
        if (targetId === 'btn-export-video' || targetId === 'btn-open-guide' || targetId === 'btn-sample-marching' || targetId === 'btn-sample-morph' || targetId === 'btn-load-project') {
          this.closeSimpleDrawer();
        }
      });
    });

    // パスライン設定ボタンは即ドロワーを閉じて描きやすくする
    document.getElementById('simple-btn-draw-motion-path')?.addEventListener('click', () => {
      this.closeSimpleDrawer();
      document.getElementById('btn-draw-motion-path')?.click();
    });

    // 整列・複製・削除
    document.querySelectorAll('#simple-tool-drawer [data-proxy-align]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.alignSelectedObjects(btn.getAttribute('data-proxy-align'));
      });
    });
    document.getElementById('simple-btn-duplicate')?.addEventListener('click', () => this.duplicateSelected(24, 24));
    document.getElementById('simple-btn-delete-obj')?.addEventListener('click', () => {
      this.deleteSelected();
      this.closeSimpleDrawerIfAuto();
    });
    document.querySelectorAll('.btn-scale-half').forEach(btn => {
      btn.addEventListener('click', () => this.scaleSelectedObjects(0.5));
    });
    document.querySelectorAll('.btn-scale-double').forEach(btn => {
      btn.addEventListener('click', () => this.scaleSelectedObjects(2.0));
    });

    // カラースウォッチ生成（中の色・縁の色・背景色）
    const sFill = document.getElementById('simple-fill-swatches');
    const sStroke = document.getElementById('simple-stroke-swatches');
    const sBg = document.getElementById('simple-bg-swatches');
    CLASSIC_8_COLORS.forEach(c => {
      if (sFill) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bg-swatch-btn';
        b.style.backgroundColor = c.value;
        b.style.borderColor = c.border;
        b.dataset.color = c.value.toLowerCase();
        b.title = `中の色: ${c.name}`;
        b.addEventListener('click', () => this.applyColorToSelected('fillColor', c.value));
        sFill.appendChild(b);
      }
      if (sStroke) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bg-swatch-btn';
        b.style.backgroundColor = c.value;
        b.style.borderColor = c.border;
        b.dataset.color = c.value.toLowerCase();
        b.title = `縁の色: ${c.name}`;
        b.addEventListener('click', () => this.applyColorToSelected('strokeColor', c.value));
        sStroke.appendChild(b);
      }
      if (sBg) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bg-swatch-btn';
        b.style.backgroundColor = c.value;
        b.style.borderColor = c.border;
        b.dataset.color = c.value.toLowerCase();
        b.title = `背景色: ${c.name}`;
        b.addEventListener('click', () => this._setStageBackgroundColor?.(c.value));
        sBg.appendChild(b);
      }
    });

    // スタイル・動き・シーン入力連動
    document.getElementById('simple-custom-fill')?.addEventListener('input', (e) => this.applyColorToSelected('fillColor', e.target.value));
    document.getElementById('simple-custom-stroke')?.addEventListener('input', (e) => this.applyColorToSelected('strokeColor', e.target.value));
    document.getElementById('simple-bg-color')?.addEventListener('input', (e) => this._setStageBackgroundColor?.(e.target.value));
    document.getElementById('simple-btn-bg-white')?.addEventListener('click', () => {
      this._setStageBackgroundColor?.('#ffffff', true);
      this.showToast('⬜ 背景を白（画像なし）にしました');
    });
    document.getElementById('simple-btn-bg-black')?.addEventListener('click', () => {
      this._setStageBackgroundColor?.('#000000', true);
      this.showToast('⬛ 背景を黒（画像なし）にしました');
    });
    document.getElementById('simple-stroke-width')?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value) || 0;
      this.state.selectedObjectIds.forEach(id => {
        const o = this.getCurrentStage()?.objects.find(x => x.id === id);
        if (o) {
          o.strokeWidth = val;
          const kf = this.getSelectedOrActiveKeyframe(o);
          if (kf) kf.strokeWidth = val;
        }
      });
      this.render();
    });
    document.getElementById('simple-prop-shape')?.addEventListener('change', (e) => this.changeShape(e.target.value));
    document.getElementById('simple-prop-easing')?.addEventListener('change', (e) => {
      const obj = this.getPrimarySelectedObject();
      const kf = obj && this.getSelectedOrActiveKeyframe(obj);
      if (kf) { kf.easing = e.target.value; this.render(); }
    });
    document.getElementById('simple-spin-effect')?.addEventListener('change', (e) => {
      if (this.motionSpinSelect) {
        this.motionSpinSelect.value = e.target.value;
        this.motionSpinSelect.dispatchEvent(new Event('change'));
      }
    });
    document.getElementById('simple-scene-duration')?.addEventListener('change', (e) => {
      const val = parseFloat(e.target.value);
      if (!isNaN(val)) {
        this.updateCurrentStageDuration(val);
        this.showToast(`⏱ シーンの長さを ${Math.round(Math.min(30, Math.max(0.5, val)) * 2) / 2}秒 にしました`);
      }
    });
    document.getElementById('simple-aspect-ratio')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val === '16:9') this.setStageDimensions(800, 450, '16:9', true);
      else if (val === '9:16') this.setStageDimensions(450, 800, '9:16', true);
      else if (val === '1:1') this.setStageDimensions(600, 600, '1:1', true);
      else if (val === '4:3') this.setStageDimensions(800, 600, '4:3', true);
    });

    // パレット外の通常タップ・ポインタダウンでドック版ドロワーのみ閉じる（切り離した複数ウィンドウは閉じない）
    document.addEventListener('pointerdown', (e) => {
      if (this._simpleDrawer && this._simpleDrawer.style.display !== 'none') {
        const inDrawer = this._simpleDrawer.contains(e.target);
        const inFloating = e.target.closest && e.target.closest('.floating-pane-win');
        const inToolbar = e.target.closest && e.target.closest('#simple-side-toolbar, #simple-scene-pill, #palette-matrix-popover');
        if (!inDrawer && !inFloating && !inToolbar) this.closeSimpleDrawerIfAuto();
      }
      if (this._kfPointPopover && this._kfPointPopover.style.display !== 'none') {
        const inKfPop = this._kfPointPopover.contains(e.target);
        const onKfTarget = e.target.closest && e.target.closest('.motion-path-kf-point, .simple-tl-kf-diamond');
        if (!inKfPop && !onKfTarget) this.closeKfPointPopover();
      }
    });

    // 軌跡・1本タイムラインの目印タップポップオーバー
    document.getElementById('btn-kf-pop-close')?.addEventListener('click', () => this.closeKfPointPopover());
    document.getElementById('btn-kf-pop-style')?.addEventListener('click', () => {
      this.closeKfPointPopover();
      if (this.state.uiMode === 'simple') this.openSimpleDrawer('style');
      else this.switchRibbonTab?.('style');
    });
    document.getElementById('btn-kf-pop-fadein')?.addEventListener('click', () => {
      const target = this._activeKfPopTarget;
      this.closeKfPointPopover();
      if (target) this.addFadeIn(target.objId);
    });
    document.getElementById('btn-kf-pop-fadeout')?.addEventListener('click', () => {
      const target = this._activeKfPopTarget;
      this.closeKfPointPopover();
      if (target) this.addFadeOut(target.objId);
    });
    document.getElementById('btn-kf-pop-delete')?.addEventListener('click', () => {
      const target = this._activeKfPopTarget;
      this.closeKfPointPopover();
      if (target) this.deleteKeyframe(target.objId, target.kfId);
    });

    this.setupSimpleTimelineEvents();
    this.setupSimpleDrawerWindow();
  }

  _getSimpleDrawerTitles() {
    return {
      parts: '🧩 パーツを追加',
      style: '🎨 色・形・向き・間隔',
      motion: '🚀 動き方・パスライン',
      audio: '🔊 音声・BGM・効果音',
      scenes: '🎬 シーンの切り替え・設定',
      bg: '🖼 ステージの背景',
      file: '📁 動画保存・ロイロ共有・ZIP',
      help: '❓ 使い方・見本・更新'
    };
  }

  _getWorkspaceBounds() {
    const ws = document.getElementById('workspace') || this._simpleDrawer?.parentElement;
    return ws ? ws.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  }

  _syncSimpleDrawerWindowState() {
    this._syncToolbarFloatingBadges();
  }

  _syncToolbarFloatingBadges() {
    document.querySelectorAll('#simple-side-toolbar .simple-tool-btn').forEach(btn => {
      const name = btn.getAttribute('data-simple-drawer');
      const isFloating = !!this._floatingWindows?.has(name);
      const isDockedActive = this._activeSimpleDrawer === name && this._simpleDrawer?.style.display !== 'none';
      btn.classList.toggle('is-floating', isFloating);
      btn.classList.toggle('active', isDockedActive || isFloating);
    });
  }

  _bringFloatingWindowToFront(win) {
    if (!win) return;
    this._floatingZ = (this._floatingZ || 155) + 1;
    document.querySelectorAll('.floating-pane-win.is-top').forEach(el => el.classList.remove('is-top'));
    win.style.zIndex = String(this._floatingZ);
    win.classList.add('is-top');
  }

  _clampFloatingWindow(win) {
    if (!win) return;
    const ws = this._getWorkspaceBounds();
    const rect = win.getBoundingClientRect();
    const curW = Math.min(rect.width || 278, Math.max(230, ws.width - 8));
    const curLeft = parseFloat(win.style.left) || (rect.left - ws.left);
    const curTop = parseFloat(win.style.top) || (rect.top - ws.top);
    const maxLeft = Math.max(4, ws.width - curW - 4);
    const maxTop = Math.max(4, ws.height - Math.min(rect.height || 180, 48) - 4);
    win.style.left = `${Math.round(Math.max(4, Math.min(maxLeft, curLeft)))}px`;
    win.style.top = `${Math.round(Math.max(4, Math.min(maxTop, curTop)))}px`;
    if (win.style.width && parseFloat(win.style.width) > ws.width - 8) {
      win.style.width = `${Math.max(230, Math.round(ws.width - 8))}px`;
    }
    if (win.style.height && parseFloat(win.style.height) > ws.height - 8) {
      win.style.height = `${Math.max(180, Math.round(ws.height - 8))}px`;
    }
  }

  tearOffActiveDrawerPane(geom = null) {
    const name = this._activeSimpleDrawer;
    const dock = this._simpleDrawer;
    if (!name || !dock || this._floatingWindows.has(name)) return null;

    const dockBody = dock.querySelector('.simple-drawer-body');
    const pane = dockBody?.querySelector(`.simple-drawer-pane[data-simple-pane="${name}"]`);
    if (!pane) return null;

    const ws = this._getWorkspaceBounds();
    const dockRect = dock.getBoundingClientRect();
    const cascade = (this._floatingWindows.size % 5) * 24;
    const left = geom?.left !== undefined ? geom.left : Math.min(Math.max(4, ws.width - 284), Math.round((dockRect.left - ws.left) + cascade + 12));
    const top = geom?.top !== undefined ? geom.top : Math.min(Math.max(4, ws.height - 120), Math.round((dockRect.top - ws.top) + cascade));
    const width = geom?.width !== undefined ? geom.width : Math.round(dockRect.width || 278);
    const height = geom?.height !== undefined ? geom.height : Math.round(dockRect.height || 300);

    const titles = this._getSimpleDrawerTitles();
    const win = document.createElement('aside');
    win.className = 'simple-tool-drawer is-detached is-pinned floating-pane-win';
    win.setAttribute('data-floating-pane', name);
    win.setAttribute('aria-label', titles[name] || 'ツールウィンドウ');
    win.style.left = `${Math.round(left)}px`;
    win.style.top = `${Math.round(top)}px`;
    win.style.width = `${Math.max(230, Math.round(width))}px`;
    win.style.height = `${Math.max(180, Math.round(height))}px`;
    win.style.maxHeight = 'none';

    win.innerHTML = `
      <div class="simple-drawer-header" title="ドラッグして好きな場所へ移動できます">
        <div class="simple-drawer-header-left">
          <span class="simple-drawer-drag-grip" aria-hidden="true">⋮⋮</span>
          <span class="floating-pane-title"></span>
        </div>
        <div class="simple-drawer-actions">
          <button type="button" class="simple-drawer-icon-btn btn-floating-dock" title="元の位置に戻す">↩</button>
          <button type="button" class="simple-drawer-close btn-floating-close" aria-label="閉じる">&times;</button>
        </div>
      </div>
      <div class="simple-drawer-body allow-scroll-y"></div>
      <div class="simple-drawer-resize-handle" title="ドラッグしてウィンドウの大きさを変えます"></div>
    `;
    win.querySelector('.floating-pane-title').textContent = titles[name] || 'メニュー';
    const winBody = win.querySelector('.simple-drawer-body');

    // DOMノードごと移動することで全ID・イベントリスナーを100%保持
    pane.style.display = 'block';
    winBody.appendChild(pane);

    const workspaceEl = document.getElementById('workspace') || dock.parentElement;
    workspaceEl.appendChild(win);

    this._floatingWindows.set(name, { win, pane });
    this._wireFloatingWindowInteractions(win, name);
    this._bringFloatingWindowToFront(win);
    this._clampFloatingWindow(win);

    // ドックを空にして隠すことで、左バーから次のメニューを並べて開ける
    dock.style.display = 'none';
    this._activeSimpleDrawer = null;
    this._syncToolbarFloatingBadges();
    this.syncSimpleUI();
    return win;
  }

  _wireFloatingWindowInteractions(win, name) {
    const header = win.querySelector('.simple-drawer-header');
    const resizeHandle = win.querySelector('.simple-drawer-resize-handle');
    const dockBtn = win.querySelector('.btn-floating-dock');
    const closeBtn = win.querySelector('.btn-floating-close');

    win.addEventListener('pointerdown', () => {
      this._bringFloatingWindowToFront(win);
    });

    if (dockBtn) {
      dockBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dockFloatingWindow(name, true);
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.dockFloatingWindow(name, false);
      });
    }

    if (header) {
      header.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        this._bringFloatingWindowToFront(win);

        const ws = this._getWorkspaceBounds();
        const rect = win.getBoundingClientRect();
        const startLeft = rect.left - ws.left;
        const startTop = rect.top - ws.top;
        const startX = e.clientX;
        const startY = e.clientY;
        const curW = rect.width || 278;
        const curH = rect.height || 300;
        win.classList.add('is-dragging');

        const onMove = (ev) => {
          const latestWs = this._getWorkspaceBounds();
          const maxLeft = Math.max(4, latestWs.width - curW - 4);
          const maxTop = Math.max(4, latestWs.height - Math.min(curH, 48) - 4);
          win.style.left = `${Math.round(Math.max(4, Math.min(maxLeft, startLeft + (ev.clientX - startX))))}px`;
          win.style.top = `${Math.round(Math.max(4, Math.min(maxTop, startTop + (ev.clientY - startY))))}px`;
        };
        const onUp = () => {
          win.classList.remove('is-dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }

    if (resizeHandle) {
      resizeHandle.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        this._bringFloatingWindowToFront(win);

        const ws = this._getWorkspaceBounds();
        const rect = win.getBoundingClientRect();
        const curLeft = rect.left - ws.left;
        const curTop = rect.top - ws.top;
        const startW = rect.width || 278;
        const startH = rect.height || 300;
        const startX = e.clientX;
        const startY = e.clientY;

        const onMove = (ev) => {
          const latestWs = this._getWorkspaceBounds();
          const maxW = Math.max(230, Math.min(560, latestWs.width - curLeft - 6));
          const maxH = Math.max(180, latestWs.height - curTop - 6);
          win.style.width = `${Math.round(Math.max(230, Math.min(maxW, startW + (ev.clientX - startX))))}px`;
          win.style.height = `${Math.round(Math.max(180, Math.min(maxH, startH + (ev.clientY - startY))))}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }
  }

  dockFloatingWindow(name, reopenDocked = true) {
    const entry = this._floatingWindows?.get(name);
    if (!entry) return;
    const dockBody = this._simpleDrawer?.querySelector('.simple-drawer-body');
    if (dockBody && entry.pane) {
      entry.pane.style.display = 'none';
      dockBody.appendChild(entry.pane);
    }
    entry.win.remove();
    this._floatingWindows.delete(name);
    if (reopenDocked) {
      this.openSimpleDrawer(name);
    } else {
      this._syncToolbarFloatingBadges();
    }
  }

  dockSimpleDrawer() {
    this._syncToolbarFloatingBadges();
  }

  setupSimpleDrawerWindow() {
    const d = this._simpleDrawer;
    const header = document.getElementById('simple-drawer-header');
    const resizeHandle = document.getElementById('simple-drawer-resize-handle');
    const pinBtn = document.getElementById('btn-pin-simple-drawer');
    const dockBtn = document.getElementById('btn-dock-simple-drawer');
    if (!d) return;

    this._floatingWindows = new Map();
    this._floatingZ = 155;

    if (pinBtn) {
      pinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const name = this._activeSimpleDrawer;
        const titles = this._getSimpleDrawerTitles();
        const win = this.tearOffActiveDrawerPane();
        if (win) {
          this.showToast(`📌「${titles[name] || 'メニュー'}」を独立ウィンドウにしました（他のメニューも並べて開けます）`);
        }
      });
    }

    if (dockBtn) {
      dockBtn.style.display = 'none';
    }

    // ドックのヘッダードラッグ → そのままそのパネルを切り離して移動
    if (header) {
      header.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();

        const ws = this._getWorkspaceBounds();
        const rect = d.getBoundingClientRect();
        const startLeft = rect.left - ws.left;
        const startTop = rect.top - ws.top;
        const startX = e.clientX;
        const startY = e.clientY;
        const curW = rect.width || 278;
        const curH = rect.height || 320;
        let floatingWin = null;

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          if (!floatingWin && Math.hypot(dx, dy) < 4) return;
          if (!floatingWin) {
            floatingWin = this.tearOffActiveDrawerPane({
              left: startLeft + dx,
              top: startTop + dy,
              width: curW,
              height: curH
            });
            if (!floatingWin) return;
            floatingWin.classList.add('is-dragging');
          }
          const latestWs = this._getWorkspaceBounds();
          const maxLeft = Math.max(4, latestWs.width - curW - 4);
          const maxTop = Math.max(4, latestWs.height - Math.min(curH, 48) - 4);
          floatingWin.style.left = `${Math.round(Math.max(4, Math.min(maxLeft, startLeft + dx)))}px`;
          floatingWin.style.top = `${Math.round(Math.max(4, Math.min(maxTop, startTop + dy)))}px`;
        };

        const onUp = () => {
          floatingWin?.classList.remove('is-dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }

    // ドックのリサイズハンドル → そのままそのパネルを切り離してサイズ変更
    if (resizeHandle) {
      resizeHandle.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();

        const ws = this._getWorkspaceBounds();
        const rect = d.getBoundingClientRect();
        const curLeft = rect.left - ws.left;
        const curTop = rect.top - ws.top;
        const startW = rect.width || 278;
        const startH = rect.height || 300;
        const startX = e.clientX;
        const startY = e.clientY;

        const floatingWin = this.tearOffActiveDrawerPane({
          left: curLeft,
          top: curTop,
          width: startW,
          height: startH
        });
        if (!floatingWin) return;

        const onMove = (ev) => {
          const latestWs = this._getWorkspaceBounds();
          const maxW = Math.max(230, Math.min(560, latestWs.width - curLeft - 6));
          const maxH = Math.max(180, latestWs.height - curTop - 6);
          floatingWin.style.width = `${Math.round(Math.max(230, Math.min(maxW, startW + (ev.clientX - startX))))}px`;
          floatingWin.style.height = `${Math.round(Math.max(180, Math.min(maxH, startH + (ev.clientY - startY))))}px`;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }

    window.addEventListener('resize', () => {
      this._floatingWindows?.forEach(({ win }) => this._clampFloatingWindow(win));
    });
    this._syncToolbarFloatingBadges();
  }

  closeSimpleDrawerIfAuto() {
    this.closeSimpleDrawer();
  }

  openSimpleDrawer(name) {
    if (!this._simpleDrawer) return;
    if (this._floatingWindows?.has(name)) {
      this._bringFloatingWindowToFront(this._floatingWindows.get(name).win);
      this.syncSimpleUI();
      return;
    }
    const titles = this._getSimpleDrawerTitles();
    this._activeSimpleDrawer = name;
    if (this._simpleDrawerTitle) this._simpleDrawerTitle.textContent = titles[name] || 'メニュー';
    const dockBody = this._simpleDrawer.querySelector('.simple-drawer-body');
    if (dockBody) {
      dockBody.querySelectorAll('.simple-drawer-pane').forEach(p => {
        p.style.display = p.getAttribute('data-simple-pane') === name ? 'block' : 'none';
      });
    }
    this._simpleDrawer.style.display = 'flex';
    this._syncToolbarFloatingBadges();
    this.syncSimpleUI();
  }

  closeSimpleDrawer() {
    if (this._simpleDrawer) this._simpleDrawer.style.display = 'none';
    this._activeSimpleDrawer = null;
    this._syncToolbarFloatingBadges();
  }

  syncSimpleUI() {
    const stage = this.getCurrentStage();
    const stages = this.state.stages || [];
    const curIdx = Math.max(0, stages.findIndex(s => s.id === stage?.id)) + 1;
    const sceneLbl = document.getElementById('simple-scene-label');
    if (sceneLbl && stage) {
      sceneLbl.textContent = `シーン ${curIdx}/${stages.length} (${Number(stage.duration || 5).toFixed(1)}秒)`;
    }

    const count = this.state.selectedObjectIds.length;
    document.getElementById('simple-nav-style')?.classList.toggle('has-selection', count > 0);

    const obj = this.getPrimarySelectedObject();
    const sEmpty = document.getElementById('simple-style-empty');
    const sCtrls = document.getElementById('simple-style-controls');
    if (sEmpty) sEmpty.style.display = obj ? 'none' : 'block';
    if (sCtrls) sCtrls.style.display = obj ? 'flex' : 'none';
    if (sCtrls) sCtrls.style.flexDirection = 'column';

    if (obj) {
      const state = evaluateObjectAtTime(obj, this.state.currentTime, this.state.pathType);
      const kf = this.getSelectedOrActiveKeyframe(obj);
      const badge = document.getElementById('simple-style-badge');
      if (badge) {
        badge.textContent = (obj.groupId && obj.groupLeaderId)
          ? `🔗 ${obj.groupName || obj.name} (${count}個)`
          : (count > 1 ? `複数選択 (${count}個)` : obj.name);
      }
      const normFill = normalizeColor(state.fillColor);
      const normStroke = normalizeColor(state.strokeColor);
      const sFill = document.getElementById('simple-fill-swatches');
      const sStroke = document.getElementById('simple-stroke-swatches');
      if (sFill) Array.from(sFill.children).forEach(b => b.classList.toggle('selected', b.dataset.color === normFill));
      if (sStroke) Array.from(sStroke.children).forEach(b => b.classList.toggle('selected', b.dataset.color === normStroke));

      const cf = document.getElementById('simple-custom-fill');
      const cs = document.getElementById('simple-custom-stroke');
      const sw = document.getElementById('simple-stroke-width');
      const sh = document.getElementById('simple-prop-shape');
      const et = document.getElementById('simple-btn-edit-text');
      const gw = document.getElementById('simple-group-actions-wrap');
      if (cf && normFill.startsWith('#') && normFill.length === 7) cf.value = normFill;
      if (cs && normStroke.startsWith('#') && normStroke.length === 7) cs.value = normStroke;
      if (sw) sw.value = Math.round(state.strokeWidth);
      if (sh) {
        sh.value = kf?.shape || obj.type || 'rect';
        sh.disabled = obj.type === SHAPE_TYPES.IMAGE || obj.type === SHAPE_TYPES.TEXT;
      }
      if (et) et.style.display = (count === 1 && obj.type === SHAPE_TYPES.TEXT) ? 'inline-flex' : 'none';
      const sTextWrap = document.getElementById('simple-text-style-wrap');
      if (sTextWrap) sTextWrap.style.display = obj.type === SHAPE_TYPES.TEXT ? 'flex' : 'none';
      if (gw) gw.style.display = count >= 2 ? 'flex' : 'none';

      const sEasing = document.getElementById('simple-prop-easing');
      const sSpin = document.getElementById('simple-spin-effect');
      if (sEasing) sEasing.value = kf?.easing || 'linear';
      if (sSpin) sSpin.value = kf?.spinEffect || obj.spinEffect || 'none';
      const sDelKf = document.getElementById('simple-btn-del-kf');
      if (sDelKf) sDelKf.disabled = !(kf && Math.abs(kf.time - this.state.currentTime) < 0.05 && obj.keyframes.length > 1);
    }
    this.syncEffectPresetUI(obj);

    // 動きトグル同期
    const sbPath = document.getElementById('simple-btn-path-type');
    if (sbPath) {
      const isBezier = this.state.pathType === 'bezier';
      sbPath.classList.toggle('active', isBezier);
      sbPath.textContent = isBezier ? '〰 なめらかカーブ' : '📏 まっすぐ移動';
    }
    document.getElementById('simple-btn-onion')?.classList.toggle('active', !!this.state.onionSkinEnabled);
    document.getElementById('simple-btn-motion-paths')?.classList.toggle('active', !!this.state.motionPathEnabled);

    // 背景・シーン入力同期
    if (stage) {
      const sBgCol = document.getElementById('simple-bg-color');
      if (sBgCol) sBgCol.value = normalizeColor(stage.backgroundColor || '#ffffff').slice(0, 7);
      this.syncSceneDurationUI(stage.duration || 5);
      const sRatio = document.getElementById('simple-aspect-ratio');
      if (sRatio) sRatio.value = stage.aspectPreset || '16:9';
    }
    const pwaSimple = document.getElementById('simple-btn-install-pwa');
    const pwaOrig = document.getElementById('btn-install-pwa');
    if (pwaSimple && pwaOrig) pwaSimple.style.display = pwaOrig.style.display;

    if (this._activeSimpleDrawer === 'scenes' || this._floatingWindows?.has('scenes')) {
      this.renderSimpleScenesList();
    }
    this.renderAudioTracksUI();
  }

  renderSimpleScenesList() {
    const listEl = document.getElementById('simple-scenes-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    (this.state.stages || []).forEach((st, idx) => {
      const row = document.createElement('div');
      row.className = `simple-scene-row ${st.id === this.state.currentStageId ? 'active' : ''}`;
      const title = document.createElement('span');
      title.className = 'simple-scene-row-title';
      title.textContent = `${idx + 1}. ${st.name}`;
      const meta = document.createElement('span');
      meta.className = 'simple-scene-row-meta';
      meta.textContent = `${st.duration}秒 (${(st.objects || []).length}個)`;
      const acts = document.createElement('div');
      acts.className = 'simple-scene-row-actions';
      const contBtn = document.createElement('button');
      contBtn.type = 'button';
      contBtn.className = 'btn btn-secondary btn-xs';
      contBtn.textContent = 'つづき';
      contBtn.title = 'このシーンの最後の状態を引き継いで次のシーンを作る';
      contBtn.addEventListener('click', (e) => { e.stopPropagation(); this.addContinuationStage(st.id); });
      acts.appendChild(contBtn);
      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'btn btn-secondary btn-xs';
      dupBtn.textContent = '複製';
      dupBtn.addEventListener('click', (e) => { e.stopPropagation(); this.duplicateStage(st.id); });
      acts.appendChild(dupBtn);
      if (this.state.stages.length > 1) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger-outline btn-xs';
        delBtn.textContent = '削除';
        delBtn.addEventListener('click', (e) => { e.stopPropagation(); this.deleteStage(st.id); });
        acts.appendChild(delBtn);
      }
      row.addEventListener('click', () => {
        this.switchStage(st.id);
        this.renderSimpleScenesList();
      });
      row.append(title, meta, acts);
      listEl.appendChild(row);
    });
  }

  getSimpleTimelineTargetObj() {
    const stage = this.getCurrentStage();
    const obj = this.getPrimarySelectedObject();
    if (!stage || !obj) return null;
    if (obj.groupId && obj.groupLeaderId) {
      return stage.objects.find(o => o.id === obj.groupLeaderId) || obj;
    }
    return obj;
  }

  renderSimpleTimeline() {
    const wrap = document.getElementById('simple-timeline-wrap');
    const rulerEl = document.getElementById('simple-tl-ruler');
    const spanEl = document.getElementById('simple-tl-span');
    const kfsEl = document.getElementById('simple-tl-keyframes');
    const targetPill = document.getElementById('simple-tl-target-pill');
    const playhead = document.getElementById('simple-tl-playhead');
    if (!wrap || !rulerEl || !spanEl || !kfsEl) return;

    const stage = this.getCurrentStage();
    const dur = Math.max(0.5, stage?.duration || 5.0);
    const cur = this.state.currentTime || 0;
    if (playhead) {
      playhead.style.left = `${Math.max(0, Math.min(100, (cur / dur) * 100))}%`;
    }

    // ルーラー目盛り生成
    rulerEl.innerHTML = '';
    const tickStep = dur <= 4 ? 0.5 : (dur <= 12 ? 1 : (dur <= 30 ? 2 : 5));
    for (let t = 0; t <= dur + 0.001; t += tickStep) {
      const pct = (Math.min(dur, t) / dur) * 100;
      const tick = document.createElement('div');
      tick.className = 'simple-tl-tick';
      tick.style.left = `${pct}%`;
      if (t < dur - 0.15 || Math.abs(t - dur) < 0.05) {
        const lbl = document.createElement('span');
        lbl.className = 'simple-tl-tick-label';
        lbl.textContent = `${Number.isInteger(t) ? t : t.toFixed(1)}秒`;
        if (pct > 92) lbl.style.left = '-22px';
        tick.appendChild(lbl);
      }
      rulerEl.appendChild(tick);
    }

    kfsEl.innerHTML = '';
    const targetObj = this.getSimpleTimelineTargetObj();
    if (!targetObj || !targetObj.keyframes || targetObj.keyframes.length === 0) {
      if (targetPill) targetPill.textContent = '👆 パーツを選ぶと目印表示';
      spanEl.style.display = 'none';
      return;
    }

    const kfs = targetObj.keyframes.slice().sort((a, b) => a.time - b.time);
    if (targetPill) {
      const isGrp = !!(targetObj.groupId && targetObj.groupLeaderId);
      const label = isGrp ? `🔗 ${targetObj.groupName || targetObj.name}` : targetObj.name;
      targetPill.textContent = `${label} (目印 ${kfs.length}個)`;
    }

    const minT = kfs[0].time;
    const maxT = kfs[kfs.length - 1].time;
    spanEl.style.display = 'block';
    spanEl.style.left = `${(minT / dur) * 100}%`;
    spanEl.style.width = `${Math.max(0.5, ((maxT - minT) / dur) * 100)}%`;

    kfs.forEach(kf => {
      const d = document.createElement('div');
      d.className = 'simple-tl-kf-diamond';
      if (this.state.selectedKeyframeId === kf.id) d.classList.add('active');
      if (kf.autoEnd) d.classList.add('auto-end');
      d.style.left = `${Math.max(0, Math.min(100, (kf.time / dur) * 100))}%`;
      d.dataset.objId = targetObj.id;
      d.dataset.kfId = kf.id;
      d.dataset.time = String(kf.time);
      d.title = `${kf.time.toFixed(2)}秒 の目印（ドラッグで時間変更／タップで編集）`;
      kfsEl.appendChild(d);
    });
  }

  setupSimpleTimelineEvents() {
    const track = document.getElementById('simple-tl-track');
    if (!track) return;

    const getTimeAtClientX = (clientX) => {
      const rect = track.getBoundingClientRect();
      const dur = Math.max(0.5, this.getCurrentStage()?.duration || 5.0);
      const ratio = rect.width > 0 ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0;
      return Math.round(ratio * dur * 20) / 20;
    };

    track.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      const diamond = e.target.closest ? e.target.closest('.simple-tl-kf-diamond') : null;
      const startX = e.clientX;
      const startY = e.clientY;
      let hasMoved = false;

      if (diamond) {
        const objId = diamond.dataset.objId;
        const kfId = diamond.dataset.kfId;
        const targetObj = this.getCurrentStage()?.objects.find(o => o.id === objId);
        const kf = targetObj?.keyframes?.find(k => k.id === kfId);
        if (!targetObj || !kf) return;
        this.state.selectedKeyframeId = kfId;
        this.seekTo(kf.time);

        const onMove = (ev) => {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 5) hasMoved = true;
          if (!hasMoved) return;
          const nextT = getTimeAtClientX(ev.clientX);
          kf.time = nextT;
          kf.autoEnd = false;
          targetObj.keyframes.sort((a, b) => a.time - b.time);
          this.state.currentTime = nextT;
          this.stage.render();
          this.updateTimeDisplay();
          this.renderSimpleTimeline();
        };
        const onUp = (ev) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          if (hasMoved) {
            this.saveHistory('目印の時間移動');
            if (targetObj.groupId) this.syncGroupFromLeader(targetObj.groupId);
            this.render();
          } else {
            this.openKfPointPopover(objId, kfId, ev.clientX || startX, ev.clientY || startY);
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        return;
      }

      // トラック背景ドラッグで時間シーク
      const liveSeek = (clientX) => {
        const t = getTimeAtClientX(clientX);
        this.state.currentTime = t;
        this.stage.render();
        this.updateTimeDisplay();
        this.updateInspector();
      };
      liveSeek(e.clientX);

      const onMove = (ev) => liveSeek(ev.clientX);
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        this.render();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  openKfPointPopover(objId, kfId, clientX, clientY) {
    if (!this._kfPointPopover) return;
    const stage = this.getCurrentStage();
    const rawObj = stage?.objects.find(o => o.id === objId);
    const obj = (rawObj?.groupId && rawObj?.groupLeaderId)
      ? (stage.objects.find(o => o.id === rawObj.groupLeaderId) || rawObj)
      : rawObj;
    const kf = obj?.keyframes?.find(k => k.id === kfId);
    if (!obj || !kf) return;

    this._activeKfPopTarget = { objId: obj.id, kfId: kf.id };
    const titleEl = document.getElementById('kf-pop-title');
    if (titleEl) {
      const tag = kf.autoEnd ? '（終了位置）' : (kf.time <= 0.01 ? '（スタート）' : '');
      titleEl.textContent = `🎯 ${kf.time.toFixed(2)}秒 の目印 ${tag}`;
    }
    const delBtn = document.getElementById('btn-kf-pop-delete');
    if (delBtn) delBtn.disabled = obj.keyframes.length <= 1;

    this._kfPointPopover.style.display = 'flex';
    const popW = this._kfPointPopover.offsetWidth || 225;
    const popH = this._kfPointPopover.offsetHeight || 130;
    const left = Math.max(8, Math.min((clientX || window.innerWidth / 2) - popW / 2, window.innerWidth - popW - 8));
    const top = (clientY + 14 + popH > window.innerHeight - 10)
      ? Math.max(8, clientY - popH - 14)
      : Math.max(8, clientY + 14);
    this._kfPointPopover.style.left = `${Math.round(left)}px`;
    this._kfPointPopover.style.top = `${Math.round(top)}px`;
  }

  closeKfPointPopover() {
    if (this._kfPointPopover) this._kfPointPopover.style.display = 'none';
    this._activeKfPopTarget = null;
  }

  _getEffectDurationSeconds() {
    const sel = document.querySelector('.effect-duration-select');
    return Math.max(0.2, parseFloat(sel?.value || '0.5') || 0.5);
  }

  syncEffectPresetUI(obj) {
    const enterVal = obj?.enterEffect || 'none';
    const exitVal = obj?.exitEffect || 'none';
    const durVal = String(obj?.effectDuration || 0.5);
    document.querySelectorAll('.enter-effect-select').forEach(s => { s.value = enterVal; });
    document.querySelectorAll('.exit-effect-select').forEach(s => { s.value = exitVal; });
    document.querySelectorAll('.effect-duration-select').forEach(s => {
      if (Array.from(s.options).some(o => o.value === durVal)) s.value = durVal;
    });
  }

  setupAudioControls() {
    const fileInput = document.getElementById('audio-file-input');
    document.querySelectorAll('.btn-audio-upload').forEach(btn => {
      btn.addEventListener('click', () => {
        this.audioEngine?.unlock();
        fileInput?.click();
      });
    });

    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const dataUrl = ev.target?.result;
          if (!dataUrl) return;
          this.audioEngine?.unlock();
          const buf = await this.audioEngine.decodeDataUrl(dataUrl);
          if (!buf) {
            this.showToast('⚠️ この音声ファイルは読み込めませんでした（MP3 / M4A / WAV対応）');
            return;
          }
          const cleanName = file.name.replace(/\.[^.]+$/, '') || '音声ファイル';
          this.addAudioClip(cleanName, dataUrl, buf.duration);
        };
        reader.readAsDataURL(file);
      });
    }

    document.querySelectorAll('.btn-audio-mic').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!this.isRecordingMic) {
          try {
            this.audioEngine?.unlock();
            await this.audioEngine.startMicRecording();
            this.isRecordingMic = true;
            document.querySelectorAll('.btn-audio-mic').forEach(b => {
              b.classList.add('recording');
              b.textContent = '⏹ 録音をとめる';
            });
            this.showToast('🎙 録音中... 話し終わったら「録音をとめる」を押してね');
          } catch (err) {
            this.showToast(`⚠️ ${err?.message || 'マイクを使えませんでした'}`);
          }
        } else {
          try {
            const res = await this.audioEngine.stopMicRecording();
            this.isRecordingMic = false;
            document.querySelectorAll('.btn-audio-mic').forEach(b => {
              b.classList.remove('recording');
              b.textContent = b.closest('#ribbon-panel-audio') ? '🎙 録音' : '🎙 マイク録音';
            });
            if (res?.dataUrl) {
              const buf = await this.audioEngine.decodeDataUrl(res.dataUrl);
              const dur = buf ? buf.duration : 2.0;
              const recNum = (this.state.audioTracks?.length || 0) + 1;
              this.addAudioClip(`🎙 録音 ${recNum}`, res.dataUrl, dur);
            }
          } catch (err) {
            this.isRecordingMic = false;
            this.showToast('⚠️ 録音の保存に失敗しました');
          }
        }
      });
    });

    document.querySelectorAll('.btn-audio-sample').forEach(btn => {
      btn.addEventListener('click', async () => {
        this.audioEngine?.unlock();
        const key = btn.getAttribute('data-audio-sample') || 'sparkle';
        const label = btn.getAttribute('data-audio-label') || '効果音';
        const sample = this.audioEngine.createBuiltInSampleDataUrl(key);
        await this.audioEngine.decodeDataUrl(sample.dataUrl);
        this.addAudioClip(label, sample.dataUrl, sample.duration);
      });
    });

    this.renderAudioTracksUI();
  }

  addAudioClip(name, dataUrl, durationSec = 2.0) {
    const stage = this.getCurrentStage();
    if (!stage) return;
    if (!Array.isArray(this.state.audioTracks)) this.state.audioTracks = [];

    const startTime = Math.round(Math.max(0, Math.min((stage.duration || 5) - 0.1, this.state.currentTime || 0)) * 20) / 20;
    const track = {
      id: `aud_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      name,
      dataUrl,
      duration: Math.max(0.2, Math.round(durationSec * 100) / 100),
      startStageId: stage.id,
      startTimeInStage: startTime,
      spanMode: 'across-stages',
      volume: 0.85
    };
    this.state.audioTracks.push(track);
    this.renderAudioTracksUI();
    this.showToast(`🔊「${name}」を ${stage.name} の ${startTime.toFixed(1)}秒から追加（ステージ跨ぎON）`);
  }

  renderAudioTracksUI() {
    const tracks = this.state.audioTracks || [];
    const curStage = this.getCurrentStage();
    const curTime = this.state.currentTime || 0;

    const badge = document.getElementById('simple-audio-badge');
    if (badge) {
      badge.textContent = String(tracks.length);
      badge.style.display = tracks.length > 0 ? 'inline-flex' : 'none';
    }

    const hintEl = document.getElementById('simple-audio-insert-hint');
    if (hintEl && curStage) {
      hintEl.textContent = `📍 いまの位置（${curStage.name} の ${curTime.toFixed(1)}秒）から音を入れます`;
    }

    const simpleList = document.getElementById('simple-audio-list');
    const ribbonList = document.getElementById('ribbon-audio-list');

    if (simpleList) {
      simpleList.innerHTML = '';
      if (tracks.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'simple-drawer-empty';
        empty.textContent = 'まだ音声がありません。上のボタンから追加または試せます。';
        simpleList.appendChild(empty);
      } else {
        tracks.forEach(tr => {
          const stIdx = (this.state.stages || []).findIndex(s => s.id === tr.startStageId);
          const stObj = stIdx >= 0 ? this.state.stages[stIdx] : null;
          const card = document.createElement('div');
          card.className = 'audio-track-card';

          const head = document.createElement('div');
          head.className = 'audio-card-head';
          const title = document.createElement('span');
          title.className = 'audio-card-title';
          title.textContent = `${tr.name} (${Number(tr.duration || 1).toFixed(1)}秒)`;
          const headBtns = document.createElement('div');
          headBtns.style.display = 'flex';
          headBtns.style.gap = '4px';
          const playBtn = document.createElement('button');
          playBtn.type = 'button';
          playBtn.className = 'btn btn-secondary btn-xs';
          playBtn.textContent = '▶ 試聴';
          playBtn.addEventListener('click', () => this.audioEngine.previewTrack(tr));
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn btn-danger-outline btn-xs';
          delBtn.textContent = '削除';
          delBtn.addEventListener('click', () => {
            this.audioEngine.stopPlayback();
            this.state.audioTracks = (this.state.audioTracks || []).filter(x => x.id !== tr.id);
            this.renderAudioTracksUI();
            this.showToast(`🗑「${tr.name}」を削除しました`);
          });
          headBtns.append(playBtn, delBtn);
          head.append(title, headBtns);

          const meta = document.createElement('div');
          meta.className = 'audio-card-meta';
          const posLbl = document.createElement('span');
          posLbl.textContent = `開始: ${stObj ? stObj.name : '不明'} / ${(tr.startTimeInStage || 0).toFixed(1)}秒〜`;
          const moveBtn = document.createElement('button');
          moveBtn.type = 'button';
          moveBtn.className = 'btn btn-secondary btn-xs';
          moveBtn.textContent = '📍 今の位置へ';
          moveBtn.addEventListener('click', () => {
            const cur = this.getCurrentStage();
            if (!cur) return;
            tr.startStageId = cur.id;
            tr.startTimeInStage = Math.round(Math.max(0, Math.min((cur.duration || 5) - 0.1, this.state.currentTime || 0)) * 20) / 20;
            this.renderAudioTracksUI();
            this.showToast(`📍 開始位置を ${cur.name} の ${tr.startTimeInStage.toFixed(1)}秒 に変更しました`);
          });
          meta.append(posLbl, moveBtn);

          const row = document.createElement('div');
          row.className = 'audio-card-row';
          const spanSel = document.createElement('select');
          spanSel.className = 'select-transport audio-span-select';
          spanSel.innerHTML = `
            <option value="across-stages">🌐 ステージをまたいで続ける</option>
            <option value="stage-only">🎬 このシーンで止める</option>
            <option value="loop-all">🔁 最後までくりかえす</option>
          `;
          spanSel.value = tr.spanMode || 'across-stages';
          spanSel.addEventListener('change', (e) => {
            tr.spanMode = e.target.value;
            this.renderAudioTracksUI();
          });
          const vol = document.createElement('input');
          vol.type = 'range';
          vol.min = '0';
          vol.max = '100';
          vol.value = String(Math.round((tr.volume ?? 0.85) * 100));
          vol.className = 'audio-vol-slider';
          vol.title = '音量';
          vol.addEventListener('input', (e) => {
            tr.volume = Math.max(0, Math.min(1, parseInt(e.target.value, 10) / 100));
          });
          row.append(spanSel, vol);

          card.append(head, meta, row);
          simpleList.appendChild(card);
        });
      }
    }

    if (ribbonList) {
      ribbonList.innerHTML = '';
      if (tracks.length === 0) {
        const tip = document.createElement('span');
        tip.className = 'ribbon-mini-label';
        tip.textContent = '音声なし（左のボタンから追加できます）';
        ribbonList.appendChild(tip);
      } else {
        tracks.forEach(tr => {
          const stObj = (this.state.stages || []).find(s => s.id === tr.startStageId);
          const pill = document.createElement('div');
          pill.className = 'ribbon-audio-pill';
          const lbl = document.createElement('span');
          lbl.textContent = `${tr.name} (${stObj ? stObj.name : ''} ${(tr.startTimeInStage || 0).toFixed(1)}s〜)`;
          const sel = document.createElement('select');
          sel.className = 'select-transport';
          sel.innerHTML = `
            <option value="across-stages">🌐 ステージ跨ぎ</option>
            <option value="stage-only">🎬 シーン内</option>
            <option value="loop-all">🔁 繰返し</option>
          `;
          sel.value = tr.spanMode || 'across-stages';
          sel.addEventListener('change', (e) => {
            tr.spanMode = e.target.value;
            this.renderAudioTracksUI();
          });
          const pBtn = document.createElement('button');
          pBtn.type = 'button';
          pBtn.className = 'btn btn-secondary btn-xs';
          pBtn.textContent = '▶';
          pBtn.addEventListener('click', () => this.audioEngine.previewTrack(tr));
          const dBtn = document.createElement('button');
          dBtn.type = 'button';
          dBtn.className = 'btn btn-danger-outline btn-xs';
          dBtn.textContent = '✕';
          dBtn.addEventListener('click', () => {
            this.audioEngine.stopPlayback();
            this.state.audioTracks = (this.state.audioTracks || []).filter(x => x.id !== tr.id);
            this.renderAudioTracksUI();
          });
          pill.append(lbl, sel, pBtn, dBtn);
          ribbonList.appendChild(pill);
        });
      }
    }
  }

  setupEffectPresetControls() {
    const requireSelection = () => {
      if (this.state.selectedObjectIds.length === 0) {
        this.showToast('先にステージ上のパーツを1つタップしてえらんでね！');
        this.syncEffectPresetUI(null);
        return false;
      }
      return true;
    };

    document.querySelectorAll('.enter-effect-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        if (!requireSelection()) return;
        this.applyEnterEffect(this.state.selectedObjectIds, e.target.value, this._getEffectDurationSeconds(), false);
      });
    });

    document.querySelectorAll('.exit-effect-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        if (!requireSelection()) return;
        this.applyExitEffect(this.state.selectedObjectIds, e.target.value, this._getEffectDurationSeconds(), false);
      });
    });

    document.querySelectorAll('.effect-duration-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const val = e.target.value;
        document.querySelectorAll('.effect-duration-select').forEach(s => { s.value = val; });
        const obj = this.getPrimarySelectedObject();
        if (!obj) return;
        const dur = Math.max(0.2, parseFloat(val) || 0.5);
        if (obj.enterEffect && obj.enterEffect !== 'none') {
          this.applyEnterEffect(this.state.selectedObjectIds, obj.enterEffect, dur, false);
        }
        if (obj.exitEffect && obj.exitEffect !== 'none') {
          this.applyExitEffect(this.state.selectedObjectIds, obj.exitEffect, dur, false);
        }
      });
    });

    document.getElementById('simple-btn-enter-now')?.addEventListener('click', () => {
      if (!requireSelection()) return;
      const obj = this.getPrimarySelectedObject();
      const sel = document.getElementById('simple-enter-effect');
      const eff = (sel?.value && sel.value !== 'none') ? sel.value : (obj?.enterEffect && obj.enterEffect !== 'none' ? obj.enterEffect : 'fade');
      this.applyEnterEffect(this.state.selectedObjectIds, eff, this._getEffectDurationSeconds(), true);
    });

    document.getElementById('simple-btn-exit-now')?.addEventListener('click', () => {
      if (!requireSelection()) return;
      const obj = this.getPrimarySelectedObject();
      const sel = document.getElementById('simple-exit-effect');
      const eff = (sel?.value && sel.value !== 'none') ? sel.value : (obj?.exitEffect && obj.exitEffect !== 'none' ? obj.exitEffect : 'fade');
      this.applyExitEffect(this.state.selectedObjectIds, eff, this._getEffectDurationSeconds(), true);
    });
  }

  setupTextStyleBindings() {
    document.querySelectorAll('.text-font-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        this.applyTextStyleProp('fontFamily', e.target.value);
      });
    });
    document.querySelectorAll('.text-bg-picker').forEach(inp => {
      inp.addEventListener('input', (e) => {
        this.applyTextStyleProp('textBgColor', e.target.value);
      });
    });
    document.querySelectorAll('.btn-text-bg-clear').forEach(btn => {
      btn.addEventListener('click', () => {
        this.applyTextStyleProp('textBgColor', 'transparent');
      });
    });
    document.querySelectorAll('.text-border-picker').forEach(inp => {
      inp.addEventListener('input', (e) => {
        this.applyTextStyleProp('textBorderColor', e.target.value);
      });
    });
    document.querySelectorAll('.btn-text-border-clear').forEach(btn => {
      btn.addEventListener('click', () => {
        this.applyTextStyleProp('textBorderColor', 'transparent');
      });
    });
    document.querySelectorAll('.text-border-width-input').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const val = Math.max(0, Math.min(20, parseFloat(e.target.value) || 0));
        this.applyTextStyleProp('textBorderWidth', val);
      });
    });
    document.querySelectorAll('.btn-size-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        const sz = Math.max(8, Math.min(120, parseInt(btn.getAttribute('data-font-size'), 10) || 24));
        this.applyTextStyleProp('fontSize', sz);
      });
    });
    document.querySelectorAll('.text-font-size-input').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const raw = parseFloat(e.target.value);
        if (isNaN(raw)) return;
        const sz = Math.max(8, Math.min(120, raw));
        this.applyTextStyleProp('fontSize', sz, { skipHistory: true });
      });
      inp.addEventListener('change', (e) => {
        const sz = Math.max(8, Math.min(120, parseFloat(e.target.value) || 24));
        this.applyTextStyleProp('fontSize', sz);
      });
    });
  }

  applyTextStyleProp(propName, value, options = {}) {
    if (this.state.selectedObjectIds.length === 0) return;
    const objects = this.getCurrentStage()?.objects || [];
    if (!options.skipHistory) this.saveHistory('文字スタイル変更');

    this.state.selectedObjectIds.forEach(id => {
      const obj = objects.find(o => o.id === id);
      if (!obj || obj.type !== SHAPE_TYPES.TEXT) return;

      if (propName === 'fontFamily') {
        obj.fontFamily = value;
        (obj.keyframes || []).forEach(k => { k.fontFamily = value; });
        return;
      }

      obj[propName] = value;
      const kf = this.getSelectedOrActiveKeyframe(obj);
      if (kf) {
        kf[propName] = value;
      }

      if (propName === 'textBorderColor' && value !== 'transparent' && (obj.textBorderWidth || 0) === 0) {
        obj.textBorderWidth = 2;
        if (kf) kf.textBorderWidth = 2;
      } else if (propName === 'textBorderColor' && value === 'transparent') {
        obj.textBorderWidth = 0;
        if (kf) kf.textBorderWidth = 0;
      }
      if (kf) this.syncAutoEndKeyframe(obj, kf.time);
    });

    this.render();
  }

  syncTextStyleControls(obj, state) {
    if (!obj || obj.type !== SHAPE_TYPES.TEXT || !state) return;
    const fontVal = state.fontFamily || obj.fontFamily || "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Meiryo', sans-serif";
    const fontSz = Math.round(state.fontSize || obj.fontSize || 24);
    const bgVal = normalizeColor(state.textBgColor || obj.textBgColor || 'transparent');
    const borderVal = normalizeColor(state.textBorderColor || obj.textBorderColor || 'transparent');
    const borderW = Math.round(state.textBorderWidth ?? obj.textBorderWidth ?? 0);

    document.querySelectorAll('.text-font-select').forEach(sel => {
      if (sel.value !== fontVal) sel.value = fontVal;
    });
    document.querySelectorAll('.text-font-size-input').forEach(inp => {
      if (document.activeElement !== inp) inp.value = fontSz;
    });
    document.querySelectorAll('.btn-size-preset').forEach(btn => {
      const targetSz = parseInt(btn.getAttribute('data-font-size'), 10);
      btn.classList.toggle('active', Math.abs(fontSz - targetSz) <= 1);
    });
    document.querySelectorAll('.text-bg-picker').forEach(inp => {
      if (bgVal.startsWith('#') && bgVal.length === 7) inp.value = bgVal;
    });
    document.querySelectorAll('.btn-text-bg-clear').forEach(btn => {
      btn.classList.toggle('active', bgVal === 'transparent');
    });
    document.querySelectorAll('.text-border-picker').forEach(inp => {
      if (borderVal.startsWith('#') && borderVal.length === 7) inp.value = borderVal;
    });
    document.querySelectorAll('.btn-text-border-clear').forEach(btn => {
      btn.classList.toggle('active', borderVal === 'transparent' || borderW === 0);
    });
    document.querySelectorAll('.text-border-width-input').forEach(inp => {
      if (document.activeElement !== inp) inp.value = borderW;
    });
  }

  loadMarchingBandDemo() {
    this.state.stages = [
      {
        id: 'stage_march_1',
        name: 'シーン 1: 横列からV字へ (ベジェ曲線)',
        duration: 4.0,
        backgroundColor: '#16a34a', // 芝生グラウンド風グリーン
        backgroundImage: null,
        objects: this.createMarchingObjectsStage1()
      },
      {
        id: 'stage_march_2',
        name: 'シーン 2: 円形隊形へ回転展開',
        duration: 4.5,
        backgroundColor: '#16a34a',
        backgroundImage: null,
        objects: this.createMarchingObjectsStage2()
      }
    ];

    this.state.currentStageId = 'stage_march_1';
    this.state.currentTime = 0;
    this.state.pathType = 'bezier';
    if (this.durationInput) this.durationInput.value = this.getCurrentStage().duration;
    this.setSelection([]);
    this.render();
  }

  createMarchingObjectsStage1() {
    const count = 7;
    const colors = ['#ef4444', '#eab308', '#2563eb', '#9333ea', '#06b6d4', '#ffffff', '#000000'];
    const names = ['Flute 1', 'Clarinet 2', 'Trumpet 3', 'Horn 4', 'Trombone 5', 'Euph 6', 'Tuba 7'];
    const objs = [];

    objs.push({
      id: 'txt_title_1',
      name: 'タイトル',
      type: SHAPE_TYPES.TEXT,
      text: 'Formation A: Line → V-Shape',
      fontSize: 22,
      visible: true,
      locked: true,
      fillColor: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 2,
      keyframes: [
        { id: 'kf_t1_0', time: 0.0, x: 400, y: 45, width: 320, height: 40, rotation: 0, opacity: 1, fillColor: '#ffffff', strokeColor: '#000000', strokeWidth: 2, text: 'Formation A: Line → V-Shape', fontSize: 22, easing: 'easeInOut' }
      ]
    });

    const startY = 150;
    const startXOffset = 180;
    const spacing = 75;

    for (let i = 0; i < count; i++) {
      const startX = startXOffset + i * spacing;
      const vOffset = Math.abs(i - 3);
      const endX = 220 + i * 60;
      const endY = 220 + vOffset * 50;
      const midX = (startX + endX) / 2 + (i < 3 ? -30 : 30);
      const midY = (startY + endY) / 2 + 40;

      objs.push({
        id: `march_m_${i}`,
        groupId: 'march_group_1',
        name: names[i],
        type: SHAPE_TYPES.CIRCLE,
        fillColor: colors[i],
        strokeColor: '#ffffff',
        strokeWidth: 2.5,
        visible: true,
        locked: false,
        keyframes: [
          { id: `kf_m1_${i}_0`, time: 0.0, x: startX, y: startY, width: 44, height: 44, rotation: 0, opacity: 1, fillColor: colors[i], strokeColor: '#ffffff', strokeWidth: 2, shape: 'circle', easing: 'easeInOut' },
          { id: `kf_m1_${i}_1`, time: 2.0, x: midX, y: midY, width: 46, height: 46, rotation: 180, opacity: 1, fillColor: colors[i], strokeColor: '#ffffff', strokeWidth: 2.5, shape: 'circle', easing: 'easeInOut' },
          { id: `kf_m1_${i}_2`, time: 4.0, x: endX, y: endY, width: 48, height: 48, rotation: 360, opacity: 1, fillColor: colors[i], strokeColor: '#ffffff', strokeWidth: 3, shape: 'circle', easing: 'easeInOut' }
        ]
      });
    }

    return objs;
  }

  createMarchingObjectsStage2() {
    const count = 7;
    const colors = ['#ef4444', '#eab308', '#2563eb', '#9333ea', '#06b6d4', '#ffffff', '#000000'];
    const names = ['Flute 1', 'Clarinet 2', 'Trumpet 3', 'Horn 4', 'Trombone 5', 'Euph 6', 'Tuba 7'];
    const objs = [];

    objs.push({
      id: 'txt_title_2',
      name: 'タイトル',
      type: SHAPE_TYPES.TEXT,
      text: 'Formation B: Circle Rotation',
      fontSize: 22,
      visible: true,
      locked: true,
      fillColor: '#ffffff',
      strokeColor: '#000000',
      strokeWidth: 2,
      keyframes: [
        { id: 'kf_t2_0', time: 0.0, x: 400, y: 45, width: 320, height: 40, rotation: 0, opacity: 1, fillColor: '#ffffff', strokeColor: '#000000', strokeWidth: 2, text: 'Formation B: Circle Rotation', fontSize: 22, easing: 'easeInOut' }
      ]
    });

    const centerX = 400;
    const centerY = 260;
    const radius = 120;

    for (let i = 0; i < count; i++) {
      const vOffset = Math.abs(i - 3);
      const startX = 220 + i * 60;
      const startY = 220 + vOffset * 50;

      const angle = (i / count) * Math.PI * 2;
      const endX = centerX + Math.cos(angle) * radius;
      const endY = centerY + Math.sin(angle) * radius;

      objs.push({
        id: `march_m2_${i}`,
        groupId: 'march_group_2',
        name: names[i],
        type: SHAPE_TYPES.CIRCLE,
        fillColor: colors[i],
        strokeColor: '#ffffff',
        strokeWidth: 2.5,
        visible: true,
        locked: false,
        keyframes: [
          { id: `kf_m2_${i}_0`, time: 0.0, x: startX, y: startY, width: 48, height: 48, rotation: 0, opacity: 1, fillColor: colors[i], strokeColor: '#ffffff', strokeWidth: 2, shape: 'circle', easing: 'easeInOut' },
          { id: `kf_m2_${i}_1`, time: 2.2, x: (startX + endX) / 2, y: (startY + endY) / 2 - 30, width: 50, height: 50, rotation: 180, opacity: 1, fillColor: colors[i], strokeColor: '#ffffff', strokeWidth: 2.5, shape: 'star', easing: 'easeInOut' },
          { id: `kf_m2_${i}_2`, time: 4.5, x: endX, y: endY, width: 52, height: 52, rotation: 360, opacity: 1, fillColor: colors[i], strokeColor: '#ffffff', strokeWidth: 3, shape: 'circle', easing: 'easeInOut' }
        ]
      });
    }

    return objs;
  }

  loadMorphDemo() {
    this.state.stages = [
      {
        id: 'stage_morph_demo',
        name: 'シーン 1: 形状モーフィング',
        duration: 5.0,
        backgroundColor: '#000000',
        backgroundImage: null,
        objects: [
          {
            id: 'demo_morph_obj',
            name: '変形オブジェクト',
            type: SHAPE_TYPES.BURST,
            fillColor: '#ef4444',
            strokeColor: '#ffffff',
            strokeWidth: 3,
            visible: true,
            locked: false,
            keyframes: [
              { id: 'kf_m_0', time: 0.0, x: 200, y: 225, width: 90, height: 90, rotation: 0, opacity: 1, fillColor: '#ef4444', strokeColor: '#ffffff', strokeWidth: 3, shape: 'burst', easing: 'easeInOut' },
              { id: 'kf_m_1', time: 1.6, x: 400, y: 150, width: 110, height: 110, rotation: 90, opacity: 1, fillColor: '#9333ea', strokeColor: '#ffffff', strokeWidth: 3, shape: 'arrow', easing: 'easeInOut' },
              { id: 'kf_m_2', time: 3.3, x: 600, y: 225, width: 100, height: 100, rotation: 180, opacity: 1, fillColor: '#eab308', strokeColor: '#ffffff', strokeWidth: 3, shape: 'cross', easing: 'easeInOut' },
              { id: 'kf_m_3', time: 5.0, x: 400, y: 310, width: 120, height: 120, rotation: 360, opacity: 1, fillColor: '#16a34a', strokeColor: '#ffffff', strokeWidth: 4, shape: 'star', easing: 'easeInOut' }
            ]
          }
        ]
      }
    ];
    this.state.currentStageId = 'stage_morph_demo';
    this.state.currentTime = 0;
    this.setSelection(['demo_morph_obj']);
    this.render();
  }

  evaluateObject(obj, time, pathType = null) {
    return evaluateObjectAtTime(obj, time, pathType || this.state.pathType);
  }
}

window.evaluateObjectAtTime = evaluateObjectAtTime;
window.addEventListener('DOMContentLoaded', () => {
  window.app = new WebAnimationKit();
});
