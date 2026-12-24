/**
 * KirariPick Pure Vanilla JS QR Code Generator (ISO/IEC 18004)
 * 外部ライブラリ・CDN一切不要。Byteモード (UTF-8) / ECC Level L / Version 1〜10 対応。
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  /* GF(256) 演算テーブル (多項式 0x11d) */
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      EXP[i] = EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(ecCount) {
    let poly = [1];
    for (let i = 0; i < ecCount; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  /* Version 1..10, ECC Level L: [dataCodewords, ecPerBlock, blocksG1, dcG1, blocksG2, dcG2, alignPos[]] */
  const VERSION_SPECS_L = [
    null,
    [19,  7, 1, 19, 0, 0, []],
    [34,  10, 1, 34, 0, 0, [6, 18]],
    [55,  15, 1, 55, 0, 0, [6, 22]],
    [80,  20, 1, 80, 0, 0, [6, 26]],
    [108, 26, 1, 108, 0, 0, [6, 30]],
    [136, 18, 2, 68, 0, 0, [6, 34]],
    [156, 20, 2, 78, 0, 0, [6, 22, 38]],
    [194, 24, 2, 97, 0, 0, [6, 24, 42]],
    [232, 30, 2, 116, 0, 0, [6, 26, 46]],
    [274, 18, 2, 68, 2, 69, [6, 28, 50]]
  ];

  /* BCH (15,5) format info for ECC-L (indicator = 01) + mask 0..7 */
  const FORMAT_INFO_L = [
    0x77c4, 0x72f3, 0x7daa, 0x789d,
    0x662f, 0x6318, 0x6c41, 0x6976
  ];

  /* BCH (18,6) version info for versions 7..10 */
  const VERSION_INFO = {
    7: 0x07c94,
    8: 0x085bc,
    9: 0x09a99,
    10: 0x0a4d3
  };

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const cap = VERSION_SPECS_L[v][0];
      const countBits = v <= 9 ? 8 : 16;
      const neededBits = 4 + countBits + byteLen * 8;
      if (neededBits <= cap * 8) return v;
    }
    return 0;
  }

  function buildCodewords(bytes, version) {
    const spec = VERSION_SPECS_L[version];
    const totalData = spec[0];
    const countBits = version <= 9 ? 8 : 16;
    const bits = [];

    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    }

    /* Byte mode indicator 0100 */
    pushBits(0b0100, 4);
    pushBits(bytes.length, countBits);
    for (let i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }

    const maxBits = totalData * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }

    const padBytes = [0xec, 0x11];
    let p = 0;
    while (data.length < totalData) {
      data.push(padBytes[p & 1]);
      p++;
    }

    /* RS blocks & interleave */
    const ecPerBlock = spec[1];
    const g1Blocks = spec[2];
    const g1Size = spec[3];
    const g2Blocks = spec[4];
    const g2Size = spec[5];

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (let i = 0; i < g1Blocks; i++) {
      const blk = data.slice(offset, offset + g1Size);
      offset += g1Size;
      dataBlocks.push(blk);
      ecBlocks.push(Array.from(rsEncode(blk, ecPerBlock)));
    }
    for (let i = 0; i < g2Blocks; i++) {
      const blk = data.slice(offset, offset + g2Size);
      offset += g2Size;
      dataBlocks.push(blk);
      ecBlocks.push(Array.from(rsEncode(blk, ecPerBlock)));
    }

    const finalCW = [];
    const maxDataLen = Math.max(g1Size, g2Size || 0);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) finalCW.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        finalCW.push(ecBlocks[b][i]);
      }
    }
    return finalCW;
  }

  function createMatrix(size) {
    const m = [];
    const reserved = [];
    for (let r = 0; r < size; r++) {
      m.push(new Int8Array(size).fill(-1));
      reserved.push(new Uint8Array(size));
    }
    return { m, reserved, size };
  }

  function setMod(mat, r, c, val, isReserved) {
    if (r < 0 || c < 0 || r >= mat.size || c >= mat.size) return;
    mat.m[r][c] = val ? 1 : 0;
    if (isReserved) mat.reserved[r][c] = 1;
  }

  function drawFinder(mat, top, left) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || cc < 0 || rr >= mat.size || cc >= mat.size) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inOuter &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setMod(mat, rr, cc, dark ? 1 : 0, true);
      }
    }
  }

  function drawAlignment(mat, cr, cc) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dist = Math.max(Math.abs(r), Math.abs(c));
        setMod(mat, cr + r, cc + c, dist !== 1 ? 1 : 0, true);
      }
    }
  }

  function reserveFormatAndVersion(mat, version) {
    const s = mat.size;
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        mat.reserved[8][i] = 1;
        mat.reserved[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      mat.reserved[8][s - 1 - i] = 1;
      mat.reserved[s - 1 - i][8] = 1;
    }
    /* Dark module */
    setMod(mat, 4 * version + 9, 8, 1, true);

    if (version >= 7 && VERSION_INFO[version]) {
      const info = VERSION_INFO[version];
      for (let i = 0; i < 18; i++) {
        const bit = (info >>> i) & 1;
        const r = Math.floor(i / 3);
        const c = s - 11 + (i % 3);
        setMod(mat, r, c, bit, true);
        setMod(mat, c, r, bit, true);
      }
    }
  }

  function drawFormatInfo(mat, maskId) {
    const info = FORMAT_INFO_L[maskId];
    const s = mat.size;
    const coordsA = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (info >>> (14 - i)) & 1;
      const [r1, c1] = coordsA[i];
      setMod(mat, r1, c1, bit, true);
      if (i < 7) {
        setMod(mat, s - 1 - i, 8, bit, true);
      } else {
        setMod(mat, 8, s - 15 + i, bit, true);
      }
    }
  }

  function maskBit(maskId, r, c) {
    switch (maskId) {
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

  function placeData(mat, codewords, maskId) {
    const s = mat.size;
    const bits = [];
    for (let i = 0; i < codewords.length; i++) {
      for (let b = 7; b >= 0; b--) {
        bits.push((codewords[i] >>> b) & 1);
      }
    }
    let bitIdx = 0;
    let up = true;
    for (let col = s - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < s; step++) {
        const row = up ? s - 1 - step : step;
        for (let k = 0; k < 2; k++) {
          const c = col - k;
          if (mat.reserved[row][c]) continue;
          let bit = bitIdx < bits.length ? bits[bitIdx++] : 0;
          if (maskBit(maskId, row, c)) bit ^= 1;
          mat.m[row][c] = bit;
        }
      }
      up = !up;
    }
  }

  function penaltyScore(mat) {
    const s = mat.size;
    const g = mat.m;
    let score = 0;

    /* Rule 1: 連続5モジュール以上 */
    for (let r = 0; r < s; r++) {
      let runColor = g[r][0], runLen = 1;
      for (let c = 1; c < s; c++) {
        if (g[r][c] === runColor) runLen++;
        else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runColor = g[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }
    for (let c = 0; c < s; c++) {
      let runColor = g[0][c], runLen = 1;
      for (let r = 1; r < s; r++) {
        if (g[r][c] === runColor) runLen++;
        else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runColor = g[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }

    /* Rule 2: 2x2 同色ブロック */
    for (let r = 0; r < s - 1; r++) {
      for (let c = 0; c < s - 1; c++) {
        const v = g[r][c];
        if (v === g[r][c + 1] && v === g[r + 1][c] && v === g[r + 1][c + 1]) {
          score += 3;
        }
      }
    }

    /* Rule 4: 黒モジュール比率 */
    let dark = 0;
    for (let r = 0; r < s; r++) {
      for (let c = 0; c < s; c++) dark += g[r][c] ? 1 : 0;
    }
    const pct = (dark * 100) / (s * s);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text) {
    const bytes = utf8Bytes(String(text || ''));
    const version = pickVersion(bytes.length);
    if (!version) {
      return null;
    }
    const size = 17 + version * 4;
    const codewords = buildCodewords(bytes, version);
    const alignPos = VERSION_SPECS_L[version][6];

    let bestMat = null;
    let bestScore = Infinity;

    for (let mask = 0; mask < 8; mask++) {
      const mat = createMatrix(size);
      drawFinder(mat, 0, 0);
      drawFinder(mat, 0, size - 7);
      drawFinder(mat, size - 7, 0);

      /* Timing patterns */
      for (let i = 8; i < size - 8; i++) {
        const val = i % 2 === 0 ? 1 : 0;
        if (!mat.reserved[6][i]) setMod(mat, 6, i, val, true);
        if (!mat.reserved[i][6]) setMod(mat, i, 6, val, true);
      }

      /* Alignment patterns */
      for (let i = 0; i < alignPos.length; i++) {
        for (let j = 0; j < alignPos.length; j++) {
          const r = alignPos[i];
          const c = alignPos[j];
          if (mat.reserved[r][c]) continue;
          drawAlignment(mat, r, c);
        }
      }

      reserveFormatAndVersion(mat, version);
      placeData(mat, codewords, mask);
      drawFormatInfo(mat, mask);

      const sc = penaltyScore(mat);
      if (sc < bestScore) {
        bestScore = sc;
        bestMat = mat;
      }
    }
    return bestMat ? bestMat.m : null;
  }

  function renderToCanvas(canvas, text, options) {
    const opts = Object.assign({ size: 240, margin: 4, fg: '#1F2437', bg: '#FFFFFF' }, options || {});
    const matrix = encode(text);
    if (!matrix) return false;

    const count = matrix.length;
    const total = count + opts.margin * 2;
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    canvas.width = opts.size * dpr;
    canvas.height = opts.size * dpr;
    canvas.style.width = opts.size + 'px';
    canvas.style.height = opts.size + 'px';

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = opts.bg;
    ctx.fillRect(0, 0, opts.size, opts.size);

    const cell = opts.size / total;
    ctx.fillStyle = opts.fg;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (matrix[r][c]) {
          const x = Math.floor((c + opts.margin) * cell);
          const y = Math.floor((r + opts.margin) * cell);
          const w = Math.ceil((c + opts.margin + 1) * cell) - x;
          const h = Math.ceil((r + opts.margin + 1) * cell) - y;
          ctx.fillRect(x, y, w, h);
        }
      }
    }
    return true;
  }

  KP.qrcode = {
    encode,
    renderToCanvas
  };
})(window);
