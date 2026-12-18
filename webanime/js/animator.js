// js/animator.js - アニメーションエンジンと補間ロジック（ベジェ曲線・モーフィング・スタイル補間対応）
import { interpolateShapePoints, SHAPE_POINTS, SHAPE_TYPES } from './shapes.js';

// イージング関数
export const EASINGS = {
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
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ユーティリティ: カラー解析
export function parseColor(color) {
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

export function colorToHex(color) {
  if (!color || color === 'transparent' || color === 'none') return 'transparent';
  const c = parseColor(color);
  if (c.a === 0) return 'transparent';
  const r = c.r.toString(16).padStart(2, '0');
  const g = c.g.toString(16).padStart(2, '0');
  const b = c.b.toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

// カラー補間（HEXまたはRGB）
export function interpolateColor(colorA, colorB, t) {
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
export function catmullRom(p0, p1, p2, p3, t) {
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
export function evaluateObjectAtTime(obj, time, pathType = 'bezier') {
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
