/**
 * qr.js
 * 完全オフライン動作の標準 QRコード生成器（ISO/IEC 18004 / Byteモード / 誤り訂正レベル M / Version 1〜20）
 * 外部CDN・外部API不使用で、校内ネットワークやオフラインPWA環境でも確実にQRコードを描画します。
 */
window.TakakukeiApp = window.TakakukeiApp || {};

(function (App) {
  // Version 1〜20 誤り訂正レベル M の RSブロック定義 [個数, total_count, data_count, ...]
  const RS_BLOCKS_M = {
    1:  [[1, 26, 16]],
    2:  [[1, 44, 28]],
    3:  [[1, 70, 44]],
    4:  [[2, 50, 32]],
    5:  [[2, 67, 43]],
    6:  [[4, 43, 27]],
    7:  [[4, 49, 31]],
    8:  [[2, 60, 38], [2, 61, 39]],
    9:  [[3, 58, 36], [2, 59, 37]],
    10: [[4, 69, 43], [1, 70, 44]],
    11: [[1, 80, 50], [4, 81, 51]],
    12: [[6, 58, 36], [2, 59, 37]],
    13: [[8, 59, 37], [1, 60, 38]],
    14: [[4, 64, 40], [5, 65, 41]],
    15: [[5, 65, 41], [5, 66, 42]],
    16: [[7, 73, 45], [3, 74, 46]],
    17: [[10, 74, 46], [1, 75, 47]],
    18: [[9, 69, 43], [4, 70, 44]],
    19: [[3, 70, 44], [11, 71, 45]],
    20: [[3, 67, 41], [13, 68, 42]]
  };

  // アラインメントパターン中心座標（Version 1〜20）
  const PATTERN_POS = [
    [],
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90]
  ];

  // GF(256) テーブル (原始多項式 0x11d)
  const EXP_TABLE = new Array(256);
  const LOG_TABLE = new Array(256);
  for (let i = 0; i < 8; i++) EXP_TABLE[i] = 1 << i;
  for (let i = 8; i < 256; i++) {
    EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
  }
  for (let i = 0; i < 255; i++) LOG_TABLE[EXP_TABLE[i]] = i;

  function glog(n) {
    if (n < 1) throw new Error('glog(' + n + ')');
    return LOG_TABLE[n];
  }
  function gexp(n) {
    while (n < 0) n += 255;
    while (n >= 256) n -= 255;
    return EXP_TABLE[n];
  }

  function polyMultiply(a, b) {
    const num = new Array(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) {
        num[i + j] ^= gexp(glog(a[i]) + glog(b[j]));
      }
    }
    return num;
  }

  function polyMod(dividend, divisor) {
    if (dividend.length - divisor.length < 0) return dividend;
    const ratio = glog(dividend[0]) - glog(divisor[0]);
    const out = dividend.slice();
    for (let i = 0; i < divisor.length; i++) {
      out[i] ^= gexp(glog(divisor[i]) + ratio);
    }
    let offset = 0;
    while (offset < out.length && out[offset] === 0) offset++;
    const trimmed = offset === out.length ? [] : out.slice(offset);
    return polyMod(trimmed, divisor);
  }

  function getRsEcPoly(ecLen) {
    let a = [1];
    for (let i = 0; i < ecLen; i++) {
      a = polyMultiply(a, [1, gexp(i)]);
    }
    return a;
  }

  function expandRsBlocks(ver) {
    const spec = RS_BLOCKS_M[ver];
    const blocks = [];
    for (let i = 0; i < spec.length; i++) {
      const [count, totalCount, dataCount] = spec[i];
      for (let j = 0; j < count; j++) {
        blocks.push({ totalCount, dataCount });
      }
    }
    return blocks;
  }

  function encodeUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(String(str)));
    }
    const utf8 = unescape(encodeURIComponent(String(str)));
    const arr = [];
    for (let i = 0; i < utf8.length; i++) arr.push(utf8.charCodeAt(i));
    return arr;
  }

  function bchDigit(data) {
    let d = 0;
    while (data !== 0) {
      d++;
      data >>>= 1;
    }
    return d;
  }

  const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
  const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
  const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

  function getBCHTypeInfo(data) {
    let d = data << 10;
    while (bchDigit(d) - bchDigit(G15) >= 0) {
      d ^= G15 << (bchDigit(d) - bchDigit(G15));
    }
    return ((data << 10) | d) ^ G15_MASK;
  }

  function getBCHTypeNumber(data) {
    let d = data << 12;
    while (bchDigit(d) - bchDigit(G18) >= 0) {
      d ^= G18 << (bchDigit(d) - bchDigit(G18));
    }
    return (data << 12) | d;
  }

  function getMaskBit(pattern, i, j) {
    switch (pattern) {
      case 0: return (i + j) % 2 === 0;
      case 1: return i % 2 === 0;
      case 2: return j % 3 === 0;
      case 3: return (i + j) % 3 === 0;
      case 4: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
      case 5: return ((i * j) % 2) + ((i * j) % 3) === 0;
      case 6: return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
      case 7: return (((i * j) % 3) + ((i + j) % 2)) % 2 === 0;
      default: return false;
    }
  }

  function createBitBuffer() {
    const buf = [];
    let length = 0;
    return {
      putBit(bit) {
        const idx = Math.floor(length / 8);
        if (buf.length <= idx) buf.push(0);
        if (bit) buf[idx] |= 0x80 >>> (length % 8);
        length++;
      },
      put(num, len) {
        for (let i = 0; i < len; i++) {
          this.putBit(((num >>> (len - i - 1)) & 1) === 1);
        }
      },
      getLengthInBits() { return length; },
      getBuffer() { return buf; }
    };
  }

  function chooseVersionAndBuildData(bytes) {
    for (let ver = 1; ver <= 20; ver++) {
      const blocks = expandRsBlocks(ver);
      let totalDataCount = 0;
      for (let i = 0; i < blocks.length; i++) totalDataCount += blocks[i].dataCount;

      const countBits = ver < 10 ? 8 : 16;
      const neededBits = 4 + countBits + bytes.length * 8;
      if (neededBits <= totalDataCount * 8) {
        const bb = createBitBuffer();
        bb.put(4, 4); // 8bit Byte mode
        bb.put(bytes.length, countBits);
        for (let i = 0; i < bytes.length; i++) bb.put(bytes[i], 8);

        if (bb.getLengthInBits() + 4 <= totalDataCount * 8) bb.put(0, 4);
        while (bb.getLengthInBits() % 8 !== 0) bb.putBit(false);

        const buf = bb.getBuffer();
        while (buf.length < totalDataCount) {
          buf.push(0xEC);
          if (buf.length >= totalDataCount) break;
          buf.push(0x11);
        }

        // RSデータ分割・誤り訂正符号化・インタリーブ
        let offset = 0;
        let maxDcCount = 0;
        let maxEcCount = 0;
        const dcdata = [];
        const ecdata = [];

        for (let r = 0; r < blocks.length; r++) {
          const dcCount = blocks[r].dataCount;
          const ecCount = blocks[r].totalCount - dcCount;
          maxDcCount = Math.max(maxDcCount, dcCount);
          maxEcCount = Math.max(maxEcCount, ecCount);

          const d = buf.slice(offset, offset + dcCount);
          offset += dcCount;
          dcdata.push(d);

          const rsPoly = getRsEcPoly(ecCount);
          const rawPoly = d.concat(new Array(rsPoly.length - 1).fill(0));
          const modPoly = polyMod(rawPoly, rsPoly);
          const ec = new Array(rsPoly.length - 1).fill(0);
          for (let i = 0; i < ec.length; i++) {
            const modIndex = i + modPoly.length - ec.length;
            ec[i] = modIndex >= 0 ? modPoly[modIndex] : 0;
          }
          ecdata.push(ec);
        }

        const data = [];
        for (let i = 0; i < maxDcCount; i++) {
          for (let r = 0; r < blocks.length; r++) {
            if (i < dcdata[r].length) data.push(dcdata[r][i]);
          }
        }
        for (let i = 0; i < maxEcCount; i++) {
          for (let r = 0; r < blocks.length; r++) {
            if (i < ecdata[r].length) data.push(ecdata[r][i]);
          }
        }

        return { version: ver, data };
      }
    }
    throw new Error('URL が長すぎて QRコードに変換できません。');
  }

  function setupFinderPattern(modules, n, row, col) {
    for (let r = -1; r <= 7; r++) {
      if (row + r <= -1 || n <= row + r) continue;
      for (let c = -1; c <= 7; c++) {
        if (col + c <= -1 || n <= col + c) continue;
        const isDark =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        modules[row + r][col + c] = isDark;
      }
    }
  }

  function setupTimingPattern(modules, n) {
    for (let i = 8; i < n - 8; i++) {
      if (modules[i][6] === null) modules[i][6] = i % 2 === 0;
      if (modules[6][i] === null) modules[6][i] = i % 2 === 0;
    }
  }

  function setupAlignPatterns(modules, ver) {
    const pos = PATTERN_POS[ver];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const row = pos[i];
        const col = pos[j];
        if (modules[row][col] !== null) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            modules[row + r][col + c] =
              r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0);
          }
        }
      }
    }
  }

  function setupTypeNumber(modules, n, ver, test) {
    const bits = getBCHTypeNumber(ver);
    for (let i = 0; i < 18; i++) {
      const mod = !test && ((bits >> i) & 1) === 1;
      modules[Math.floor(i / 3)][(i % 3) + n - 8 - 3] = mod;
      modules[(i % 3) + n - 8 - 3][Math.floor(i / 3)] = mod;
    }
  }

  function setupTypeInfo(modules, n, maskPattern, test) {
    // 誤り訂正レベル M のフォーマットコードは 00 (0)
    const data = (0 << 3) | maskPattern;
    const bits = getBCHTypeInfo(data);
    for (let i = 0; i < 15; i++) {
      const mod = !test && ((bits >> i) & 1) === 1;
      if (i < 6) modules[i][8] = mod;
      else if (i < 8) modules[i + 1][8] = mod;
      else modules[n - 15 + i][8] = mod;

      if (i < 8) modules[8][n - i - 1] = mod;
      else if (i < 9) modules[8][15 - i - 1 + 1] = mod;
      else modules[8][15 - i - 1] = mod;
    }
    modules[n - 8][8] = !test;
  }

  function mapData(modules, n, data, maskPattern) {
    let inc = -1;
    let row = n - 1;
    let bitIndex = 7;
    let byteIndex = 0;

    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      while (true) {
        for (let c = 0; c < 2; c++) {
          if (modules[row][col - c] === null) {
            let dark = false;
            if (byteIndex < data.length) {
              dark = ((data[byteIndex] >>> bitIndex) & 1) === 1;
            }
            if (getMaskBit(maskPattern, row, col - c)) dark = !dark;
            modules[row][col - c] = dark;
            bitIndex--;
            if (bitIndex === -1) {
              byteIndex++;
              bitIndex = 7;
            }
          }
        }
        row += inc;
        if (row < 0 || n <= row) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  }

  function calcLostPoint(modules, n) {
    let lost = 0;
    // Level 1: 連続5モジュール以上の同色
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let same = 0;
        const dark = modules[r][c];
        for (let dr = -1; dr <= 1; dr++) {
          if (r + dr < 0 || n <= r + dr) continue;
          for (let dc = -1; dc <= 1; dc++) {
            if (c + dc < 0 || n <= c + dc || (dr === 0 && dc === 0)) continue;
            if (dark === modules[r + dr][c + dc]) same++;
          }
        }
        if (same > 5) lost += 3 + same - 5;
      }
    }
    // Level 2: 2x2 同色ブロック
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        let count = 0;
        if (modules[r][c]) count++;
        if (modules[r + 1][c]) count++;
        if (modules[r][c + 1]) count++;
        if (modules[r + 1][c + 1]) count++;
        if (count === 0 || count === 4) lost += 3;
      }
    }
    // Level 3: 1:1:3:1:1 パターン
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n - 6; c++) {
        if (
          modules[r][c] &&
          !modules[r][c + 1] &&
          modules[r][c + 2] &&
          modules[r][c + 3] &&
          modules[r][c + 4] &&
          !modules[r][c + 5] &&
          modules[r][c + 6]
        ) {
          lost += 40;
        }
      }
    }
    for (let c = 0; c < n; c++) {
      for (let r = 0; r < n - 6; r++) {
        if (
          modules[r][c] &&
          !modules[r + 1][c] &&
          modules[r + 2][c] &&
          modules[r + 3][c] &&
          modules[r + 4][c] &&
          !modules[r + 5][c] &&
          modules[r + 6][c]
        ) {
          lost += 40;
        }
      }
    }
    // Level 4: 黒比率の偏り
    let darkCount = 0;
    for (let c = 0; c < n; c++) {
      for (let r = 0; r < n; r++) {
        if (modules[r][c]) darkCount++;
      }
    }
    const ratio = Math.abs((100 * darkCount) / (n * n) - 50) / 5;
    lost += ratio * 10;
    return lost;
  }

  function buildMatrix(ver, data, maskPattern, test) {
    const n = ver * 4 + 17;
    const modules = Array.from({ length: n }, () => new Array(n).fill(null));
    setupFinderPattern(modules, n, 0, 0);
    setupFinderPattern(modules, n, n - 7, 0);
    setupFinderPattern(modules, n, 0, n - 7);
    setupAlignPatterns(modules, ver);
    setupTimingPattern(modules, n);
    setupTypeInfo(modules, n, maskPattern, test);
    if (ver >= 7) setupTypeNumber(modules, n, ver, test);
    mapData(modules, n, data, maskPattern);
    return modules;
  }

  App.encodeQR = function (text) {
    const bytes = encodeUtf8Bytes(text);
    const { version, data } = chooseVersionAndBuildData(bytes);
    const n = version * 4 + 17;

    let bestMask = 0;
    let minLost = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const m = buildMatrix(version, data, mask, true);
      const lost = calcLostPoint(m, n);
      if (lost < minLost) {
        minLost = lost;
        bestMask = mask;
      }
    }

    const modules = buildMatrix(version, data, bestMask, false);
    return { version, size: n, mask: bestMask, modules };
  };

  App.renderQRToCanvas = function (canvas, text, opts) {
    if (!canvas) return null;
    const qr = App.encodeQR(text);
    const quiet = (opts && opts.quietModules != null) ? opts.quietModules : 4;
    const targetSize = (opts && opts.size) || 260;
    const totalModules = qr.size + quiet * 2;
    const cellSize = Math.max(2, Math.floor(targetSize / totalModules));
    const drawSize = cellSize * totalModules;

    canvas.width = drawSize;
    canvas.height = drawSize;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, drawSize, drawSize);

    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + quiet) * cellSize, (r + quiet) * cellSize, cellSize, cellSize);
        }
      }
    }
    return qr;
  };
})(window.TakakukeiApp);
