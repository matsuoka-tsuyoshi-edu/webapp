/**
 * qrcode.js — 外部通信不要・純粋JS QRコード生成モジュール（ISO/IEC 18004準拠）
 * Byteモード / 誤り訂正レベル M / バージョン 1〜10（最大213バイトのURLまで対応）
 */

// GF(256) 対数・指数テーブル（原始多項式 0x11d）
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function polyMul(p, q) {
  const res = new Uint8Array(p.length + q.length - 1);
  for (let i = 0; i < p.length; i++) {
    for (let j = 0; j < q.length; j++) {
      res[i + j] ^= gfMul(p[i], q[j]);
    }
  }
  return res;
}

function rsGeneratorPoly(ecLen) {
  let g = new Uint8Array([1]);
  for (let i = 0; i < ecLen; i++) {
    g = polyMul(g, new Uint8Array([1, EXP[i]]));
  }
  return g;
}

function rsEncode(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const msg = new Uint8Array(data.length + ecLen);
  msg.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = msg[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return msg.slice(data.length);
}

// Level M スペック表: [totalDataBytes, ecBytesPerBlock, numBlocksG1, dataPerG1, numBlocksG2, dataPerG2]
const VERSION_SPECS_M = {
  1:  [16,  10, 1, 16, 0, 0],
  2:  [28,  16, 1, 28, 0, 0],
  3:  [44,  26, 1, 44, 0, 0],
  4:  [64,  18, 2, 32, 0, 0],
  5:  [86,  24, 2, 43, 0, 0],
  6:  [108, 16, 4, 27, 0, 0],
  7:  [124, 18, 4, 31, 0, 0],
  8:  [154, 22, 2, 38, 2, 39],
  9:  [182, 22, 3, 36, 2, 37],
  10: [216, 26, 4, 43, 1, 44],
};

// アライメントパターン中心座標
const ALIGN_POS = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

function selectVersion(byteLen) {
  for (let v = 1; v <= 10; v++) {
    const cap = VERSION_SPECS_M[v][0];
    const headerBits = 4 + (v <= 9 ? 8 : 16);
    const maxBytes = Math.floor((cap * 8 - headerBits) / 8);
    if (byteLen <= maxBytes) return v;
  }
  return -1;
}

function encodeDataBits(bytes, version) {
  const capBytes = VERSION_SPECS_M[version][0];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  // Byte mode indicator (0100)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  // Terminator (up to 4 zeros)
  const totalBits = capBytes * 8;
  const term = Math.min(4, totalBits - bits.length);
  pushBits(0, term);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  // Convert to bytes
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }

  // Pad codewords 0xEC, 0x11
  let toggle = true;
  while (data.length < capBytes) {
    data.push(toggle ? 0xec : 0x11);
    toggle = !toggle;
  }
  return new Uint8Array(data);
}

function buildCodewords(data, version) {
  const [, ecLen, b1, d1, b2, d2] = VERSION_SPECS_M[version];
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;

  for (let i = 0; i < b1; i++) {
    const blk = data.slice(offset, offset + d1);
    offset += d1;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecLen));
  }
  for (let i = 0; i < b2; i++) {
    const blk = data.slice(offset, offset + d2);
    offset += d2;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecLen));
  }

  const out = [];
  const maxD = Math.max(d1, d2);
  for (let i = 0; i < maxD; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < ecLen; i++) {
    for (const blk of ecBlocks) out.push(blk[i]);
  }
  return out;
}

function bchFormatInfo(ecLevelBits, maskIdx) {
  const data = (ecLevelBits << 3) | maskIdx;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= (poly << (i - 10));
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function bchVersionInfo(version) {
  let rem = version << 12;
  const poly = 0b1111100100101;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) rem ^= (poly << (i - 12));
  }
  return (version << 12) | rem;
}

function createMatrix(version) {
  const size = 17 + version * 4;
  // null = unreserved, 0/1 = light/dark
  const mat = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));

  const setModule = (r, c, dark, isRes = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    mat[r][c] = dark ? 1 : 0;
    if (isRes) reserved[r][c] = true;
  };

  // Finder patterns (7×7 + separator)
  const placeFinder = (sr, sc) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = sr + dr;
        const c = sc + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        let dark = false;
        if (inOuter) {
          const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          dark = border || inner;
        }
        setModule(r, c, dark, true);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setModule(6, i, i % 2 === 0, true);
    setModule(i, 6, i % 2 === 0, true);
  }

  // Alignment patterns
  const pos = ALIGN_POS[version];
  for (const ar of pos) {
    for (const ac of pos) {
      if ((ar === 6 && ac === 6) ||
          (ar === 6 && ac === pos[pos.length - 1]) ||
          (ar === pos[pos.length - 1] && ac === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setModule(ar + dr, ac + dc, dark, true);
        }
      }
    }
  }

  // Dark module
  setModule(4 * version + 9, 8, true, true);

  // Reserve format info slots
  for (let i = 0; i <= 8; i++) {
    if (!reserved[8][i]) { reserved[8][i] = true; mat[8][i] = 0; }
    if (!reserved[i][8]) { reserved[i][8] = true; mat[i][8] = 0; }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true; mat[8][size - 1 - i] = 0;
    if (i < 7) { reserved[size - 1 - i][8] = true; mat[size - 1 - i][8] = 0; }
  }

  // Version info (version >= 7)
  if (version >= 7) {
    const vInfo = bchVersionInfo(version);
    for (let i = 0; i < 18; i++) {
      const bit = (vInfo >> i) & 1;
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      setModule(r, c, bit === 1, true);
      setModule(c, r, bit === 1, true);
    }
  }

  return { size, mat, reserved };
}

function placeData(mat, reserved, size, codewords) {
  const bits = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
  }
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--; // skip timing column
    for (let step = 0; step < size; step++) {
      const r = upward ? (size - 1 - step) : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          mat[r][c] = bitIdx < bits.length ? bits[bitIdx++] : 0;
        }
      }
    }
    upward = !upward;
  }
}

function maskBit(maskIdx, r, c) {
  switch (maskIdx) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function applyFormatInfo(mat, size, maskIdx) {
  // Error correction level M = 00
  const fmt = bchFormatInfo(0b00, maskIdx);
  for (let i = 0; i <= 5; i++) mat[8][i] = (fmt >> (14 - i)) & 1;
  mat[8][7] = (fmt >> 8) & 1;
  mat[8][8] = (fmt >> 7) & 1;
  mat[7][8] = (fmt >> 6) & 1;
  for (let i = 9; i < 15; i++) mat[14 - i][8] = (fmt >> (14 - i)) & 1;

  for (let i = 0; i < 8; i++) mat[8][size - 1 - i] = (fmt >> i) & 1;
  for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = (fmt >> (14 - i)) & 1;
}

function computePenalty(mat, size) {
  let score = 0;
  // Rule 1: runs of 5+
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (mat[r][c] === mat[r][c - 1]) run++;
      else { if (run >= 5) score += run - 2; run = 1; }
    }
    if (run >= 5) score += run - 2;
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (mat[r][c] === mat[r - 1][c]) run++;
      else { if (run >= 5) score += run - 2; run = 1; }
    }
    if (run >= 5) score += run - 2;
  }
  // Rule 2: 2×2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = mat[r][c];
      if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  return score;
}

/**
 * テキスト（URLなど）からQRマトリクスを生成する
 * @param {string} text
 * @returns {{ size: number, modules: number[][] }}
 */
export function generateQRMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  const version = selectVersion(bytes.length);
  if (version < 0) {
    throw new Error('URL が ながすぎます');
  }
  const data = encodeDataBits(bytes, version);
  const codewords = buildCodewords(data, version);

  let bestScore = Infinity;
  let bestMat = null;
  let matSize = 0;

  for (let maskIdx = 0; maskIdx < 8; maskIdx++) {
    const { size, mat, reserved } = createMatrix(version);
    matSize = size;
    placeData(mat, reserved, size, codewords);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && maskBit(maskIdx, r, c)) {
          mat[r][c] ^= 1;
        }
      }
    }
    applyFormatInfo(mat, size, maskIdx);
    const p = computePenalty(mat, size);
    if (p < bestScore) {
      bestScore = p;
      bestMat = mat;
    }
  }
  return { size: matSize, modules: bestMat };
}

/**
 * Canvas要素にQRコードを描画する（quiet zone 4モジュール付き）
 */
export function drawQRToCanvas(canvas, text, pxSize = 220) {
  const { size, modules } = generateQRMatrix(text);
  const quiet = 4;
  const totalModules = size + quiet * 2;
  const scale = Math.max(4, Math.floor(pxSize / totalModules));
  const dim = totalModules * scale;

  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, dim, dim);

  ctx.fillStyle = '#0d1226';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
}
