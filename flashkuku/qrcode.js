/**
 * Minimal Zero-Dependency QR Code Generator (ISO/IEC 18004 Model 2)
 * Byte mode (UTF-8), Error Correction Level M, Versions 1..10 (up to 213 bytes).
 * Outputs crisp scalable <svg> with 4-module quiet zone.
 * MIT License — Copyright (c) 2026 matsuoka-tsuyoshi-edu
 */
(function (global) {
  'use strict';

  // GF(256) with primitive polynomial 0x11D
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
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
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

  function rsComputeRemainder(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const rem = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecCount - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecCount; j++) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  // ISO/IEC 18004 Level M parameters for Versions 1..10:
  // [totalCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCenters]
  const VERSION_SPECS = [
    null,
    [26, 10, 1, 16, 0, 0, []],                  // V1  (14 byte max)
    [44, 16, 1, 28, 0, 0, [6, 18]],             // V2  (26 byte max)
    [70, 26, 1, 44, 0, 0, [6, 22]],             // V3  (42 byte max)
    [100, 18, 2, 32, 0, 0, [6, 26]],            // V4  (62 byte max)
    [134, 24, 2, 43, 0, 0, [6, 30]],            // V5  (84 byte max)
    [172, 16, 4, 27, 0, 0, [6, 34]],            // V6  (106 byte max)
    [196, 18, 4, 31, 0, 0, [6, 22, 38]],        // V7  (122 byte max)
    [242, 22, 2, 38, 2, 39, [6, 24, 42]],       // V8  (152 byte max)
    [292, 22, 3, 36, 2, 37, [6, 26, 46]],       // V9  (180 byte max)
    [346, 26, 4, 43, 1, 44, [6, 28, 50]],       // V10 (213 byte max)
  ];

  // Format info generator: BCH(15,5) masked with 0x5412 (ECC Level M => indicator 00)
  function computeFormatBits(maskId) {
    const data = (0b00 << 3) | (maskId & 7);
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  // Version info generator: BCH(18,6) for Versions >= 7
  function computeVersionBits(version) {
    let rem = version << 12;
    for (let i = 17; i >= 12; i--) {
      if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    return (version << 12) | rem;
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    const encoded = unescape(encodeURIComponent(str));
    const out = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i++) out[i] = encoded.charCodeAt(i);
    return out;
  }

  function chooseVersion(byteLen) {
    for (let v = 1; v < VERSION_SPECS.length; v++) {
      const spec = VERSION_SPECS[v];
      const dataCW = spec[2] * spec[3] + spec[4] * spec[5];
      const countBits = v <= 9 ? 8 : 16;
      const neededBits = 4 + countBits + byteLen * 8;
      if (neededBits <= dataCW * 8) return v;
    }
    throw new Error('QR payload too long (max 213 UTF-8 bytes).');
  }

  function buildDataCodewords(bytes, version) {
    const spec = VERSION_SPECS[version];
    const dataCW = spec[2] * spec[3] + spec[4] * spec[5];
    const countBits = version <= 9 ? 8 : 16;

    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }

    pushBits(0b0100, 4);            // Byte mode
    pushBits(bytes.length, countBits);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const maxBits = dataCW * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      codewords.push(b);
    }

    let padIdx = 0;
    const pads = [0xec, 0x11];
    while (codewords.length < dataCW) {
      codewords.push(pads[padIdx & 1]);
      padIdx++;
    }
    return codewords;
  }

  function interleaveWithEC(dataCodewords, version) {
    const [, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = VERSION_SPECS[version];
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (let i = 0; i < g1Blocks; i++) {
      const blk = dataCodewords.slice(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, ecPerBlock));
    }
    for (let i = 0; i < g2Blocks; i++) {
      const blk = dataCodewords.slice(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, ecPerBlock));
    }

    const maxDataLen = Math.max(g1Data, g2Blocks > 0 ? g2Data : 0);
    const out = [];
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) out.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        out.push(ecBlocks[b][i]);
      }
    }
    return out;
  }

  function makeMatrix(size) {
    return Array.from({ length: size }, () => new Uint8Array(size));
  }

  function setFinder(modules, isFunc, r0, c0, size) {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const r = r0 + dy;
        const c = c0 + dx;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
        const onBorder = dy === 0 || dy === 6 || dx === 0 || dx === 6;
        const inCenter = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4;
        modules[r][c] = inOuter && (onBorder || inCenter) ? 1 : 0;
        isFunc[r][c] = 1;
      }
    }
  }

  function setAlignment(modules, isFunc, rc, cc) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const onBorder = Math.abs(dy) === 2 || Math.abs(dx) === 2;
        const center = dy === 0 && dx === 0;
        modules[rc + dy][cc + dx] = onBorder || center ? 1 : 0;
        isFunc[rc + dy][cc + dx] = 1;
      }
    }
  }

  function placeFormatBits(modules, isFunc, size, maskId) {
    const bits = computeFormatBits(maskId);
    const getBit = (i) => (bits >> i) & 1;

    // Copy 1: around top-left finder (ISO/IEC 18004)
    for (let i = 0; i <= 5; i++) { modules[i][8] = getBit(i); isFunc[i][8] = 1; }
    modules[7][8] = getBit(6); isFunc[7][8] = 1;
    modules[8][8] = getBit(7); isFunc[8][8] = 1;
    modules[8][7] = getBit(8); isFunc[8][7] = 1;
    for (let i = 9; i <= 14; i++) { modules[8][14 - i] = getBit(i); isFunc[8][14 - i] = 1; }

    // Copy 2: top-right horizontal & bottom-left vertical + dark module
    for (let i = 0; i <= 7; i++) { modules[8][size - 1 - i] = getBit(i); isFunc[8][size - 1 - i] = 1; }
    for (let i = 8; i <= 14; i++) { modules[size - 15 + i][8] = getBit(i); isFunc[size - 15 + i][8] = 1; }
    modules[size - 8][8] = 1; isFunc[size - 8][8] = 1; // Dark module
  }

  function placeVersionBits(modules, isFunc, size, version) {
    if (version < 7) return;
    const bits = computeVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (bits >> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      modules[a][b] = bit; isFunc[a][b] = 1;
      modules[b][a] = bit; isFunc[b][a] = 1;
    }
  }

  function maskBit(maskId, r, c) {
    switch (maskId) {
      case 0: return ((r + c) & 1) === 0;
      case 1: return (r & 1) === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return ((Math.floor(r / 2) + Math.floor(c / 3)) & 1) === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) & 1) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) & 1) === 0;
      default: return false;
    }
  }

  function computePenalty(modules, size) {
    let score = 0;

    // Rule 1: Runs of >= 5 same-color modules in rows/cols
    for (let r = 0; r < size; r++) {
      let runColor = modules[r][0];
      let runLen = 1;
      for (let c = 1; c < size; c++) {
        if (modules[r][c] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runColor = modules[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }
    for (let c = 0; c < size; c++) {
      let runColor = modules[0][c];
      let runLen = 1;
      for (let r = 1; r < size; r++) {
        if (modules[r][c] === runColor) {
          runLen++;
        } else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runColor = modules[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }

    // Rule 2: 2x2 solid blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = modules[r][c];
        if (modules[r][c + 1] === v && modules[r + 1][c] === v && modules[r + 1][c + 1] === v) {
          score += 3;
        }
      }
    }

    // Rule 3: Finder-like 1:1:3:1:1 patterns
    const patA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const patB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c <= size - 11; c++) {
        let matchA = true;
        let matchB = true;
        for (let k = 0; k < 11; k++) {
          if (modules[r][c + k] !== patA[k]) matchA = false;
          if (modules[r][c + k] !== patB[k]) matchB = false;
        }
        if (matchA || matchB) score += 40;
      }
    }
    for (let c = 0; c < size; c++) {
      for (let r = 0; r <= size - 11; r++) {
        let matchA = true;
        let matchB = true;
        for (let k = 0; k < 11; k++) {
          if (modules[r + k][c] !== patA[k]) matchA = false;
          if (modules[r + k][c] !== patB[k]) matchB = false;
        }
        if (matchA || matchB) score += 40;
      }
    }

    // Rule 4: Balance of dark modules
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) dark += modules[r][c];
    }
    const pct = (dark * 100) / (size * size);
    const prev = Math.floor(pct / 5) * 5;
    const next = prev + 5;
    score += Math.min(Math.abs(prev - 50) / 5, Math.abs(next - 50) / 5) * 10;

    return score;
  }

  function buildMatrix(text, forcedVersion, forcedMask) {
    const bytes = encodeUtf8(String(text));
    const version = forcedVersion || chooseVersion(bytes.length);
    const size = 17 + version * 4;
    const modules = makeMatrix(size);
    const isFunc = makeMatrix(size);

    // 1. Finder patterns + separators
    setFinder(modules, isFunc, 0, 0, size);
    setFinder(modules, isFunc, 0, size - 7, size);
    setFinder(modules, isFunc, size - 7, 0, size);

    // 2. Alignment patterns
    const centers = VERSION_SPECS[version][6];
    for (let i = 0; i < centers.length; i++) {
      for (let j = 0; j < centers.length; j++) {
        const r = centers[i];
        const c = centers[j];
        if (isFunc[r][c]) continue;
        setAlignment(modules, isFunc, r, c);
      }
    }

    // 3. Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const val = i % 2 === 0 ? 1 : 0;
      modules[6][i] = val; isFunc[6][i] = 1;
      modules[i][6] = val; isFunc[i][6] = 1;
    }

    // 4. Reserve format & version info modules
    placeFormatBits(modules, isFunc, size, 0);
    placeVersionBits(modules, isFunc, size, version);

    // 5. Place data + EC bits in standard zigzag
    const dataCW = buildDataCodewords(bytes, version);
    const fullCW = interleaveWithEC(dataCW, version);
    let bitIdx = 0;
    const totalBits = fullCW.length * 8;
    let upward = true;

    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        const r = upward ? size - 1 - vert : vert;
        for (let lr = 0; lr < 2; lr++) {
          const c = right - lr;
          if (!isFunc[r][c]) {
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (fullCW[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            }
            modules[r][c] = bit;
            bitIdx++;
          }
        }
      }
      upward = !upward;
    }

    // 6. Pick best mask (or forcedMask for testing)
    let bestMask = 0;
    let bestScore = Infinity;
    let bestGrid = null;
    const maskList = typeof forcedMask === 'number' ? [forcedMask] : [0, 1, 2, 3, 4, 5, 6, 7];

    for (const m of maskList) {
      const cand = modules.map((row) => row.slice());
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && maskBit(m, r, c)) {
            cand[r][c] ^= 1;
          }
        }
      }
      placeFormatBits(cand, makeMatrix(size), size, m);
      const score = computePenalty(cand, size);
      if (score < bestScore) {
        bestScore = score;
        bestMask = m;
        bestGrid = cand;
      }
    }

    return { version, size, mask: bestMask, modules: bestGrid };
  }

  function toSvg(text, quietZone = 4) {
    const qr = buildMatrix(text);
    const total = qr.size + quietZone * 2;
    const parts = [];
    for (let r = 0; r < qr.size; r++) {
      let c = 0;
      while (c < qr.size) {
        if (qr.modules[r][c]) {
          const start = c;
          while (c < qr.size && qr.modules[r][c]) c++;
          parts.push(`M${start + quietZone},${r + quietZone}h${c - start}v1h-${c - start}z`);
        } else {
          c++;
        }
      }
    }
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
      `role="img" aria-label="アプリのQRコード" shape-rendering="crispEdges">` +
      `<rect width="${total}" height="${total}" fill="#ffffff"/>` +
      `<path d="${parts.join('')}" fill="#0f172a"/>` +
      `</svg>`
    );
  }

  global.MiniQR = {
    buildMatrix,
    toSvg,
  };
})(window);
