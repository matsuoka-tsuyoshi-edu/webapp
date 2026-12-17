// js/shapes.js - 図形定義とモーフィング補間エンジン（矢印・爆発・バツ印対応）

export const SHAPE_TYPES = {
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
export const SHAPE_POINTS = {
  [SHAPE_TYPES.CIRCLE]: generateCirclePoints(),
  [SHAPE_TYPES.RECT]: generateRectPoints(),
  [SHAPE_TYPES.TRIANGLE]: generateTrianglePoints(),
  [SHAPE_TYPES.STAR]: generateStarPoints(),
  [SHAPE_TYPES.ARROW]: generateArrowPoints(),
  [SHAPE_TYPES.BURST]: generateBurstPoints(),
  [SHAPE_TYPES.CROSS]: generateCrossPoints()
};

// 2つの図形頂点リスト間の線形補間
export function interpolateShapePoints(shapeA, shapeB, progress) {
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
export function pointsToSvgPath(points, width, height) {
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
export function getShapeSvgPath(shapeType, width, height) {
  const pts = SHAPE_POINTS[shapeType] || SHAPE_POINTS[SHAPE_TYPES.RECT];
  return pointsToSvgPath(pts, width, height);
}

// === テキスト計測 ＆ 複数行自動折り返しユーティリティ ===
let textMeasureCanvas = null;
let textMeasureCtx = null;

export function measureTextWidth(text, fontSize = 24, fontFamily = 'sans-serif', fontWeight = 'bold') {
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

export function wrapTextLines(text, fontSize = 24, maxWidth = 180, fontFamily = 'sans-serif', fontWeight = 'bold') {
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

