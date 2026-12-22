/* Minimal zero-dependency QR Code generator (Model 2, Byte mode, ECC Level M, Versions 1–10)
 * Part of kukutsumu Project (MIT License)
 */
(function (global) {
  'use strict';

  // ISO/IEC 18004 ECC Level M specification for Versions 1..10
  // [totalDataBytes, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
  var RS_M_TABLE = {
    1:  [16,  10, 1, 16, 0,  0],
    2:  [28,  16, 1, 28, 0,  0],
    3:  [44,  26, 1, 44, 0,  0],
    4:  [64,  18, 2, 32, 0,  0],
    5:  [86,  24, 2, 43, 0,  0],
    6:  [108, 16, 4, 27, 0,  0],
    7:  [124, 18, 4, 31, 0,  0],
    8:  [154, 22, 2, 38, 2, 39],
    9:  [182, 22, 3, 36, 2, 37],
    10: [216, 26, 4, 43, 1, 44]
  };

  var ALIGN_POS = {
    1:  [],
    2:  [6, 18],
    3:  [6, 22],
    4:  [6, 26],
    5:  [6, 30],
    6:  [6, 34],
    7:  [6, 22, 38],
    8:  [6, 24, 42],
    9:  [6, 26, 46],
    10: [6, 28, 50]
  };

  // GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
  var GF_EXP = new Array(512);
  var GF_LOG = new Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) {
      GF_EXP[j] = GF_EXP[j - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function polyMul(p, q) {
    var res = new Array(p.length + q.length - 1);
    for (var k = 0; k < res.length; k++) res[k] = 0;
    for (var i = 0; i < p.length; i++) {
      for (var j = 0; j < q.length; j++) {
        res[i + j] ^= gfMul(p[i], q[j]);
      }
    }
    return res;
  }

  function rsGeneratorPoly(deg) {
    var g = [1];
    for (var i = 0; i < deg; i++) {
      g = polyMul(g, [1, GF_EXP[i]]);
    }
    return g;
  }

  function rsRemainder(data, ecLen) {
    var gen = rsGeneratorPoly(ecLen);
    var msg = data.slice();
    for (var z = 0; z < ecLen; z++) msg.push(0);
    for (var i = 0; i < data.length; i++) {
      var coef = msg[i];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) {
          msg[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return msg.slice(data.length);
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.prototype.slice.call(new TextEncoder().encode(str));
    }
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(
          0xf0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3f),
          0x80 | ((cp >> 6) & 0x3f),
          0x80 | (cp & 0x3f)
        );
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function chooseVersion(byteLen) {
    for (var v = 1; v <= 10; v++) {
      var cap = RS_M_TABLE[v][0];
      var countBits = v <= 9 ? 8 : 16;
      var neededBits = 4 + countBits + byteLen * 8;
      if (neededBits <= cap * 8) return v;
    }
    return 0;
  }

  function buildCodewords(bytes, version) {
    var spec = RS_M_TABLE[version];
    var totalData = spec[0];
    var ecPerBlock = spec[1];
    var g1Blocks = spec[2];
    var g1Data = spec[3];
    var g2Blocks = spec[4];
    var g2Data = spec[5];

    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) {
        bits.push((val >> i) & 1);
      }
    }

    // Mode indicator: Byte mode = 0100
    pushBits(0x4, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }

    var maxBits = totalData * 8;
    var term = Math.min(4, maxBits - bits.length);
    for (var t = 0; t < term; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    var data = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var k = 0; k < 8; k++) byte = (byte << 1) | bits[b + k];
      data.push(byte);
    }

    var pad = [0xec, 0x11];
    var pIdx = 0;
    while (data.length < totalData) {
      data.push(pad[pIdx % 2]);
      pIdx++;
    }

    // Split into RS blocks
    var dataBlocks = [];
    var ecBlocks = [];
    var offset = 0;
    var i1, i2, slice;
    for (i1 = 0; i1 < g1Blocks; i1++) {
      slice = data.slice(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, ecPerBlock));
    }
    for (i2 = 0; i2 < g2Blocks; i2++) {
      slice = data.slice(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, ecPerBlock));
    }

    // Interleave data codewords, then EC codewords
    var result = [];
    var maxDataLen = Math.max(g1Data, g2Data);
    for (var d = 0; d < maxDataLen; d++) {
      for (var bi = 0; bi < dataBlocks.length; bi++) {
        if (d < dataBlocks[bi].length) result.push(dataBlocks[bi][d]);
      }
    }
    for (var e = 0; e < ecPerBlock; e++) {
      for (var bj = 0; bj < ecBlocks.length; bj++) {
        result.push(ecBlocks[bj][e]);
      }
    }
    return result;
  }

  function bchFormatInfo(mask) {
    // ECC Level M = 00 (2 bits), mask = 3 bits
    var data = (0 << 3) | mask;
    var d = data << 10;
    var poly = 0x537;
    for (var i = 14; i >= 10; i--) {
      if ((d >> i) & 1) d ^= poly << (i - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersionInfo(version) {
    var d = version << 12;
    var poly = 0x1f25;
    for (var i = 17; i >= 12; i--) {
      if ((d >> i) & 1) d ^= poly << (i - 12);
    }
    return (version << 12) | d;
  }

  function makeMatrix(size) {
    var m = new Array(size);
    for (var r = 0; r < size; r++) {
      m[r] = new Array(size);
      for (var c = 0; c < size; c++) m[r][c] = null;
    }
    return m;
  }

  function placeFinder(mat, isFunc, top, left) {
    var size = mat.length;
    for (var r = -1; r <= 7; r++) {
      for (var c = -1; c <= 7; c++) {
        var rr = top + r;
        var cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        var dark = (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
                   (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
                   (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        mat[rr][cc] = dark ? 1 : 0;
        isFunc[rr][cc] = true;
      }
    }
  }

  function placeAlignment(mat, isFunc, cr, cc) {
    for (var r = -2; r <= 2; r++) {
      for (var c = -2; c <= 2; c++) {
        var dark = (Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0));
        mat[cr + r][cc + c] = dark ? 1 : 0;
        isFunc[cr + r][cc + c] = true;
      }
    }
  }

  function placeFormat(mat, mask) {
    var size = mat.length;
    var fmt = bchFormatInfo(mask);
    for (var i = 0; i < 15; i++) {
      var bit = (fmt >> i) & 1;
      // Vertical strip
      if (i < 6) mat[i][8] = bit;
      else if (i < 8) mat[i + 1][8] = bit;
      else mat[size - 15 + i][8] = bit;
      // Horizontal strip
      if (i < 8) mat[8][size - i - 1] = bit;
      else if (i < 9) mat[8][15 - i] = bit;
      else mat[8][14 - i] = bit;
    }
  }

  function placeVersion(mat, isFunc, version) {
    if (version < 7) return;
    var size = mat.length;
    var vi = bchVersionInfo(version);
    for (var i = 0; i < 18; i++) {
      var bit = (vi >> i) & 1;
      var a = Math.floor(i / 3);
      var b = (i % 3) + size - 11;
      mat[a][b] = bit;
      isFunc[a][b] = true;
      mat[b][a] = bit;
      isFunc[b][a] = true;
    }
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    }
    return false;
  }

  function calcPenalty(mat) {
    var size = mat.length;
    var penalty = 0;
    var r, c, run, prev, darkCount = 0;

    // Rule 1: horizontal & vertical runs >= 5
    for (r = 0; r < size; r++) {
      run = 1;
      prev = mat[r][0];
      for (c = 1; c < size; c++) {
        if (mat[r][c] === prev) {
          run++;
        } else {
          if (run >= 5) penalty += 3 + (run - 5);
          prev = mat[r][c];
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }
    for (c = 0; c < size; c++) {
      run = 1;
      prev = mat[0][c];
      for (r = 1; r < size; r++) {
        if (mat[r][c] === prev) {
          run++;
        } else {
          if (run >= 5) penalty += 3 + (run - 5);
          prev = mat[r][c];
          run = 1;
        }
      }
      if (run >= 5) penalty += 3 + (run - 5);
    }

    // Rule 2: 2x2 blocks
    for (r = 0; r < size - 1; r++) {
      for (c = 0; c < size - 1; c++) {
        var v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // Rule 3: finder-like patterns
    var p1 = '10111010000';
    var p2 = '00001011101';
    for (r = 0; r < size; r++) {
      var rs = mat[r].join('');
      for (var i = 0; i <= size - 11; i++) {
        var sub = rs.substr(i, 11);
        if (sub === p1 || sub === p2) penalty += 40;
      }
    }
    for (c = 0; c < size; c++) {
      var cs = '';
      for (r = 0; r < size; r++) cs += mat[r][c];
      for (var j = 0; j <= size - 11; j++) {
        var subc = cs.substr(j, 11);
        if (subc === p1 || subc === p2) penalty += 40;
      }
    }

    // Rule 4: dark ratio
    for (r = 0; r < size; r++) {
      for (c = 0; c < size; c++) {
        if (mat[r][c]) darkCount++;
      }
    }
    var pct = (darkCount * 100) / (size * size);
    var k = Math.floor(Math.abs(pct - 50) / 5);
    penalty += k * 10;

    return penalty;
  }

  function encode(text) {
    var bytes = utf8Bytes(String(text || ''));
    var version = chooseVersion(bytes.length);
    if (!version) {
      throw new Error('QR data too long (max 216 bytes for ECC-M V10)');
    }
    var size = 17 + version * 4;
    var codewords = buildCodewords(bytes, version);

    var base = makeMatrix(size);
    var isFunc = makeMatrix(size);

    placeFinder(base, isFunc, 0, 0);
    placeFinder(base, isFunc, 0, size - 7);
    placeFinder(base, isFunc, size - 7, 0);

    // Alignment patterns
    var pos = ALIGN_POS[version];
    for (var pi = 0; pi < pos.length; pi++) {
      for (var pj = 0; pj < pos.length; pj++) {
        var ar = pos[pi];
        var ac = pos[pj];
        if (isFunc[ar][ac]) continue;
        placeAlignment(base, isFunc, ar, ac);
      }
    }

    // Timing patterns
    for (var ti = 8; ti < size - 8; ti++) {
      var tbit = ti % 2 === 0 ? 1 : 0;
      if (!isFunc[6][ti]) { base[6][ti] = tbit; isFunc[6][ti] = true; }
      if (!isFunc[ti][6]) { base[ti][6] = tbit; isFunc[ti][6] = true; }
    }

    // Dark module
    base[4 * version + 9][8] = 1;
    isFunc[4 * version + 9][8] = true;

    // Reserve format info area
    for (var fi = 0; fi < 9; fi++) {
      if (base[8][fi] === null) base[8][fi] = 0;
      isFunc[8][fi] = true;
      if (base[fi][8] === null) base[fi][8] = 0;
      isFunc[fi][8] = true;
    }
    for (var fj = 0; fj < 8; fj++) {
      if (base[8][size - 1 - fj] === null) base[8][size - 1 - fj] = 0;
      isFunc[8][size - 1 - fj] = true;
      if (base[size - 1 - fj][8] === null) base[size - 1 - fj][8] = 0;
      isFunc[size - 1 - fj][8] = true;
    }

    placeVersion(base, isFunc, version);

    // Place data bits zig-zag
    var dataBits = [];
    for (var cw = 0; cw < codewords.length; cw++) {
      for (var b = 7; b >= 0; b--) {
        dataBits.push((codewords[cw] >> b) & 1);
      }
    }

    var bitIdx = 0;
    var upward = true;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        var r = upward ? (size - 1 - vert) : vert;
        for (var dx = 0; dx < 2; dx++) {
          var c = right - dx;
          if (isFunc[r][c]) continue;
          base[r][c] = bitIdx < dataBits.length ? dataBits[bitIdx++] : 0;
        }
      }
      upward = !upward;
    }

    // Choose best mask
    var bestMask = 0;
    var bestPenalty = Infinity;
    var bestMat = null;

    for (var m = 0; m < 8; m++) {
      var cand = makeMatrix(size);
      for (var rr = 0; rr < size; rr++) {
        for (var cc = 0; cc < size; cc++) {
          var val = base[rr][cc] ? 1 : 0;
          if (!isFunc[rr][cc] && maskBit(m, rr, cc)) val ^= 1;
          cand[rr][cc] = val;
        }
      }
      placeFormat(cand, m);
      var pen = calcPenalty(cand);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestMask = m;
        bestMat = cand;
      }
    }

    return { size: size, version: version, mask: bestMask, modules: bestMat };
  }

  /**
   * Render a crisp scannable QR code onto a <canvas> with 4-module white quiet zone.
   */
  function drawToCanvas(canvas, text, targetPx) {
    var qr = encode(text);
    var quiet = 4;
    var totalMods = qr.size + quiet * 2;
    var dpr = Math.min(2.5, global.devicePixelRatio || 1);
    var cssSize = Math.max(160, targetPx || 240);
    var pxPerMod = Math.max(4, Math.floor((cssSize * dpr) / totalMods));
    var actualPx = pxPerMod * totalMods;

    canvas.width = actualPx;
    canvas.height = actualPx;
    canvas.style.width = cssSize + 'px';
    canvas.style.height = cssSize + 'px';

    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, actualPx, actualPx);

    ctx.fillStyle = '#1E1A16';
    for (var r = 0; r < qr.size; r++) {
      for (var c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + quiet) * pxPerMod, (r + quiet) * pxPerMod, pxPerMod, pxPerMod);
        }
      }
    }
    return qr;
  }

  global.KukuTsumu = global.KukuTsumu || {};
  global.KukuTsumu.QRCode = {
    encode: encode,
    drawToCanvas: drawToCanvas
  };
})(window);
