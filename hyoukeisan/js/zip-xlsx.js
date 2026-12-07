/**
 * ゼロ依存 Pure JS Excel(.xlsx) & CSV 入出力モジュール
 * - ZIP (Central Directory解析 + DecompressionStream / Pure-JS RFC1951 Inflate フォールバック)
 * - OpenXML (.xlsx) 複数シート・数式・書式・列幅の読み込み／書き出し
 * - CSV (UTF-8 BOM / Shift_JIS 自動判定読み込み、UTF-8 BOM 書き出し)
 */
(function (global) {
  'use strict';

  /* =========================================================================
     CRC32 テーブル
     ========================================================================= */
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  /* =========================================================================
     Pure JS RFC 1951 Inflate フォールバック（古いSafari等向け）
     ========================================================================= */
  function inflateRawFallback(src) {
    let pos = 0;
    let bitBuf = 0;
    let bitCnt = 0;

    function needBits(n) {
      while (bitCnt < n) {
        if (pos >= src.length) throw new Error('Unexpected EOF in deflate stream');
        bitBuf |= src[pos++] << bitCnt;
        bitCnt += 8;
      }
    }

    function readBits(n) {
      needBits(n);
      const val = bitBuf & ((1 << n) - 1);
      bitBuf >>>= n;
      bitCnt -= n;
      return val;
    }

    function buildHuffman(lengths) {
      const maxLen = Math.max(0, ...lengths);
      const count = new Int32Array(maxLen + 1);
      for (const l of lengths) if (l > 0) count[l]++;
      const nextCode = new Int32Array(maxLen + 1);
      let code = 0;
      for (let bits = 1; bits <= maxLen; bits++) {
        code = (code + count[bits - 1]) << 1;
        nextCode[bits] = code;
      }
      const map = new Map();
      for (let sym = 0; sym < lengths.length; sym++) {
        const len = lengths[sym];
        if (len > 0) {
          map.set((len << 16) | nextCode[len], sym);
          nextCode[len]++;
        }
      }
      return { map, maxLen };
    }

    function decodeSymbol(tree) {
      let code = 0;
      for (let len = 1; len <= tree.maxLen; len++) {
        code = (code << 1) | readBits(1);
        const sym = tree.map.get((len << 16) | code);
        if (sym !== undefined) return sym;
      }
      throw new Error('Invalid Huffman code');
    }

    const fixedLitLen = new Int32Array(288);
    for (let i = 0; i <= 143; i++) fixedLitLen[i] = 8;
    for (let i = 144; i <= 255; i++) fixedLitLen[i] = 9;
    for (let i = 256; i <= 279; i++) fixedLitLen[i] = 7;
    for (let i = 280; i <= 287; i++) fixedLitLen[i] = 8;
    const fixedDistLen = new Int32Array(32).fill(5);
    const fixedLitTree = buildHuffman(fixedLitLen);
    const fixedDistTree = buildHuffman(fixedDistLen);

    const lenBase = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
    const lenExtra = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
    const distBase = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
    const distExtra = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
    const clOrder = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

    const out = [];
    let bfinal = 0;
    do {
      bfinal = readBits(1);
      const btype = readBits(2);
      if (btype === 0) {
        bitBuf = 0;
        bitCnt = 0;
        const len = src[pos] | (src[pos + 1] << 8);
        pos += 4;
        for (let i = 0; i < len; i++) out.push(src[pos++]);
      } else {
        let litTree = fixedLitTree;
        let distTree = fixedDistTree;
        if (btype === 2) {
          const hlit = readBits(5) + 257;
          const hdist = readBits(5) + 1;
          const hclen = readBits(4) + 4;
          const clLens = new Int32Array(19);
          for (let i = 0; i < hclen; i++) clLens[clOrder[i]] = readBits(3);
          const clTree = buildHuffman(clLens);
          const allLens = new Int32Array(hlit + hdist);
          let idx = 0;
          while (idx < hlit + hdist) {
            const sym = decodeSymbol(clTree);
            if (sym < 16) {
              allLens[idx++] = sym;
            } else if (sym === 16) {
              const rep = readBits(2) + 3;
              const prev = allLens[idx - 1];
              for (let r = 0; r < rep; r++) allLens[idx++] = prev;
            } else if (sym === 17) {
              const rep = readBits(3) + 3;
              idx += rep;
            } else {
              const rep = readBits(7) + 11;
              idx += rep;
            }
          }
          litTree = buildHuffman(allLens.slice(0, hlit));
          distTree = buildHuffman(allLens.slice(hlit));
        }

        while (true) {
          const sym = decodeSymbol(litTree);
          if (sym < 256) {
            out.push(sym);
          } else if (sym === 256) {
            break;
          } else {
            const li = sym - 257;
            const length = lenBase[li] + readBits(lenExtra[li]);
            const di = decodeSymbol(distTree);
            const dist = distBase[di] + readBits(distExtra[di]);
            for (let k = 0; k < length; k++) {
              out.push(out[out.length - dist]);
            }
          }
        }
      }
    } while (!bfinal);

    return new Uint8Array(out);
  }

  async function deflateRaw(bytes) {
    if (typeof CompressionStream !== 'undefined') {
      try {
        const cs = new CompressionStream('deflate-raw');
        const writer = cs.writable.getWriter();
        writer.write(bytes);
        writer.close();
        const buf = await new Response(cs.readable).arrayBuffer();
        return { method: 8, data: new Uint8Array(buf) };
      } catch (_) {
        // Fallback to Store
      }
    }
    return { method: 0, data: bytes };
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(bytes);
        writer.close();
        const buf = await new Response(ds.readable).arrayBuffer();
        return new Uint8Array(buf);
      } catch (_) {
        // Fallback to Pure JS
      }
    }
    return inflateRawFallback(bytes);
  }

  /* =========================================================================
     ZIP アーカイブ読み込み・構築
     ========================================================================= */
  async function unzip(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const dec = new TextDecoder('utf-8');

    // End of Central Directory (0x06054b50) を後ろから検索
    let eocdOffset = -1;
    const minOffset = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= minOffset; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) throw new Error('有効なZIP/Excelファイルではありません');

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);

    const files = new Map();
    for (let idx = 0; idx < totalEntries; idx++) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOffset + 10, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localHeaderOffset = view.getUint32(cdOffset + 42, true);

      const name = dec.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;

      if (name.endsWith('/')) continue;

      const lNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const compressed = bytes.subarray(dataStart, dataStart + compSize);

      if (method === 0) {
        files.set(name, compressed);
      } else if (method === 8) {
        files.set(name, await inflateRaw(compressed));
      } else {
        throw new Error(`未対応のZIP圧縮方式です (method=${method})`);
      }
    }
    return files;
  }

  async function buildZip(entries) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = enc.encode(entry.name);
      const rawBytes = typeof entry.content === 'string' ? enc.encode(entry.content) : entry.content;
      const crc = crc32(rawBytes);
      const { method, data: compBytes } = await deflateRaw(rawBytes);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 flag
      lv.setUint16(8, method, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, compBytes.length, true);
      lv.setUint32(22, rawBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, compBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, method, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, compBytes.length, true);
      cv.setUint32(24, rawBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + compBytes.length;
    }

    const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  /* =========================================================================
     XML ヘルパー
     ========================================================================= */
  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function parseXml(bytes) {
    const text = new TextDecoder('utf-8').decode(bytes);
    return new DOMParser().parseFromString(text, 'application/xml');
  }

  function normalizeHexColor(rgb) {
    if (!rgb) return null;
    const hex = rgb.trim().replace(/^#/, '');
    if (hex.length === 8) return `#${hex.slice(2)}`;
    if (hex.length === 6) return `#${hex}`;
    return null;
  }

  function toArgbHex(cssHex) {
    if (!cssHex) return null;
    const clean = cssHex.trim().replace(/^#/, '').toUpperCase();
    if (clean.length === 6) return `FF${clean}`;
    if (clean.length === 3) {
      return `FF${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`;
    }
    return null;
  }

  /* =========================================================================
     XLSX 読み込み
     ========================================================================= */
  async function readXlsx(arrayBuffer) {
    const files = await unzip(arrayBuffer);
    const getFile = (path) => files.get(path.replace(/^\/+/, ''));

    // Shared Strings
    const sharedStrings = [];
    const sstBytes = getFile('xl/sharedStrings.xml');
    if (sstBytes) {
      const sstDoc = parseXml(sstBytes);
      const siNodes = sstDoc.getElementsByTagName('si');
      for (let i = 0; i < siNodes.length; i++) {
        const tNodes = siNodes[i].getElementsByTagName('t');
        let str = '';
        for (let j = 0; j < tNodes.length; j++) {
          str += tNodes[j].textContent || '';
        }
        sharedStrings.push(str);
      }
    }

    // Styles (最低限の太字・背景色・文字色・配置・表示形式)
    const styles = { fonts: [], fills: [], xfs: [], numFmts: {} };
    const styleBytes = getFile('xl/styles.xml');
    if (styleBytes) {
      const sDoc = parseXml(styleBytes);
      const nfNodes = sDoc.getElementsByTagName('numFmt');
      for (let i = 0; i < nfNodes.length; i++) {
        const nf = nfNodes[i];
        const id = parseInt(nf.getAttribute('numFmtId') || '0', 10);
        const code = nf.getAttribute('formatCode') || '';
        if (id && code) styles.numFmts[id] = code;
      }
      const fontNodes = sDoc.getElementsByTagName('font');
      for (let i = 0; i < fontNodes.length; i++) {
        const f = fontNodes[i];
        const bold = f.getElementsByTagName('b').length > 0;
        const colorEl = f.getElementsByTagName('color')[0];
        const color = colorEl ? normalizeHexColor(colorEl.getAttribute('rgb')) : null;
        const szEl = f.getElementsByTagName('sz')[0];
        const szVal = szEl ? parseFloat(szEl.getAttribute('val') || '11') : 11;
        const size = (Number.isFinite(szVal) && szVal !== 11) ? Math.max(9, Math.min(48, Math.round(szVal))) : null;
        styles.fonts.push({ bold, color, size });
      }
      const fillNodes = sDoc.getElementsByTagName('fill');
      for (let i = 0; i < fillNodes.length; i++) {
        const pf = fillNodes[i].getElementsByTagName('patternFill')[0];
        let bg = null;
        if (pf && pf.getAttribute('patternType') === 'solid') {
          const fg = pf.getElementsByTagName('fgColor')[0];
          if (fg) bg = normalizeHexColor(fg.getAttribute('rgb'));
        }
        styles.fills.push({ bg });
      }
      const cellXfs = sDoc.getElementsByTagName('cellXfs')[0];
      if (cellXfs) {
        const xfNodes = cellXfs.getElementsByTagName('xf');
        for (let i = 0; i < xfNodes.length; i++) {
          const xf = xfNodes[i];
          const fontId = parseInt(xf.getAttribute('fontId') || '0', 10);
          const fillId = parseInt(xf.getAttribute('fillId') || '0', 10);
          const numFmtId = parseInt(xf.getAttribute('numFmtId') || '0', 10);
          const alignEl = xf.getElementsByTagName('alignment')[0];
          const align = alignEl ? alignEl.getAttribute('horizontal') : null;
          styles.xfs.push({ fontId, fillId, numFmtId, align });
        }
      }
    }

    // Workbook & Relationships
    const relMap = new Map();
    const relBytes = getFile('xl/_rels/workbook.xml.rels');
    if (relBytes) {
      const relDoc = parseXml(relBytes);
      const rels = relDoc.getElementsByTagName('Relationship');
      for (let i = 0; i < rels.length; i++) {
        const r = rels[i];
        relMap.set(r.getAttribute('Id'), r.getAttribute('Target'));
      }
    }

    const sheetsMeta = [];
    const wbBytes = getFile('xl/workbook.xml');
    if (wbBytes) {
      const wbDoc = parseXml(wbBytes);
      const sheetNodes = wbDoc.getElementsByTagName('sheet');
      for (let i = 0; i < sheetNodes.length; i++) {
        const s = sheetNodes[i];
        const name = s.getAttribute('name') || `Sheet${i + 1}`;
        const rId = s.getAttribute('r:id') || s.getAttribute('id');
        let target = relMap.get(rId) || `worksheets/sheet${i + 1}.xml`;
        if (!target.startsWith('xl/')) target = `xl/${target.replace(/^\/+/, '')}`;
        sheetsMeta.push({ name, target });
      }
    }
    if (sheetsMeta.length === 0) {
      sheetsMeta.push({ name: 'Sheet1', target: 'xl/worksheets/sheet1.xml' });
    }

    const sheets = [];
    for (const meta of sheetsMeta) {
      const wsBytes = getFile(meta.target);
      if (!wsBytes) continue;
      const wsDoc = parseXml(wsBytes);
      const cells = {};
      const colWidths = {};
      let maxCol = 50;
      let maxRow = 1000;

      const colNodes = wsDoc.getElementsByTagName('col');
      for (let i = 0; i < colNodes.length; i++) {
        const c = colNodes[i];
        const min = parseInt(c.getAttribute('min') || '1', 10) - 1;
        const max = parseInt(c.getAttribute('max') || '1', 10) - 1;
        const w = parseFloat(c.getAttribute('width') || '10');
        const px = Math.max(54, Math.min(320, Math.round(w * 8.5)));
        for (let colIdx = min; colIdx <= max && colIdx < 50; colIdx++) {
          colWidths[colIdx] = px;
        }
      }

      const cNodes = wsDoc.getElementsByTagName('c');
      for (let i = 0; i < cNodes.length; i++) {
        const cEl = cNodes[i];
        const ref = cEl.getAttribute('r');
        const parsed = ref ? global.FormulaEngine.parseCellRef(ref) : null;
        if (!parsed) continue;
        maxCol = Math.max(maxCol, parsed.col + 1);
        maxRow = Math.max(maxRow, parsed.row + 1);

        const t = cEl.getAttribute('t') || 'n';
        const sIdx = parseInt(cEl.getAttribute('s') || '-1', 10);
        const fEl = cEl.getElementsByTagName('f')[0];
        const vEl = cEl.getElementsByTagName('v')[0];
        const isEl = cEl.getElementsByTagName('is')[0];

        let raw = '';
        let isText = false;

        if (fEl && fEl.textContent) {
          raw = fEl.textContent.startsWith('=') ? fEl.textContent : `=${fEl.textContent}`;
        } else if (t === 's' && vEl) {
          const idx = parseInt(vEl.textContent || '0', 10);
          raw = sharedStrings[idx] ?? '';
          isText = true;
        } else if (t === 'inlineStr' && isEl) {
          const tEls = isEl.getElementsByTagName('t');
          let txt = '';
          for (let k = 0; k < tEls.length; k++) txt += tEls[k].textContent || '';
          raw = txt;
          isText = true;
        } else if (t === 'str' && vEl) {
          raw = vEl.textContent || '';
          isText = true;
        } else if (t === 'b' && vEl) {
          raw = vEl.textContent === '1' ? 'TRUE' : 'FALSE';
        } else if (vEl && vEl.textContent !== '') {
          raw = vEl.textContent;
        }

        const styleObj = {};
        if (sIdx >= 0 && styles.xfs[sIdx]) {
          const xf = styles.xfs[sIdx];
          const font = styles.fonts[xf.fontId];
          const fill = styles.fills[xf.fillId];
          if (font?.bold) styleObj.bold = true;
          if (font?.size) styleObj.fontSize = font.size;
          if (font?.color && font.color.toUpperCase() !== '#000000') styleObj.color = font.color;
          if (fill?.bg) styleObj.bg = fill.bg;
          if (xf.align === 'center' || xf.align === 'right' || xf.align === 'left') {
            styleObj.align = xf.align;
          }
          if (xf.numFmtId === 9 || xf.numFmtId === 10) {
            styleObj.numFmt = 'percent';
          } else if (xf.numFmtId === 1) {
            styleObj.numFmt = 'int';
            styleObj.decimals = 0;
          } else if (xf.numFmtId === 2) {
            styleObj.numFmt = 'dec2';
            styleObj.decimals = 2;
          } else if (styles.numFmts[xf.numFmtId]) {
            const code = styles.numFmts[xf.numFmtId];
            const decMatch = /\.(0+)(%?)/.exec(code);
            if (code.includes('%')) {
              styleObj.numFmt = 'percent';
              if (decMatch) styleObj.decimals = decMatch[1].length;
            } else if (decMatch) {
              const d = decMatch[1].length;
              styleObj.decimals = d;
              if (d === 1) styleObj.numFmt = 'dec1';
              else if (d === 2) styleObj.numFmt = 'dec2';
            }
          }
        }

        if (raw !== '' || Object.keys(styleObj).length > 0) {
          cells[`${parsed.col},${parsed.row}`] = {
            raw,
            isText,
            style: styleObj
          };
        }
      }

      sheets.push({
        name: meta.name,
        cols: Math.min(100, Math.max(50, maxCol)),
        rows: Math.min(2000, Math.max(1000, maxRow)),
        colWidths,
        cells
      });
    }

    return sheets;
  }

  /* =========================================================================
     XLSX 書き出し
     ========================================================================= */
  async function writeXlsx(sheets) {
    const sharedStrings = [];
    const ssMap = new Map();
    function internString(str) {
      const s = String(str);
      if (ssMap.has(s)) return ssMap.get(s);
      const idx = sharedStrings.length;
      sharedStrings.push(s);
      ssMap.set(s, idx);
      return idx;
    }

    // スタイルテーブル管理
    const fonts = [{ bold: false, color: null, size: 11 }];
    const fontMap = new Map([['0||11', 0]]);
    const fills = [{ bg: null }, { bg: 'gray125' }];
    const fillMap = new Map([['', 0]]);
    const xfs = [{ fontId: 0, fillId: 0, numFmtId: 0, borderId: 0, align: null }];
    const xfMap = new Map([['0|0|0|0|', 0]]);
    const customNumFmts = [];
    const customNumFmtMap = new Map();

    function getCustomNumFmtId(formatCode) {
      if (customNumFmtMap.has(formatCode)) return customNumFmtMap.get(formatCode);
      const id = 164 + customNumFmts.length;
      customNumFmts.push({ id, code: formatCode });
      customNumFmtMap.set(formatCode, id);
      return id;
    }

    function getStyleIndex(style = {}) {
      const bold = style.bold ? 1 : 0;
      const color = style.color ? toArgbHex(style.color) : '';
      const size = style.fontSize ? Math.round(style.fontSize) : 11;
      const fontKey = `${bold}|${color || ''}|${size}`;
      let fontId = fontMap.get(fontKey);
      if (fontId === undefined) {
        fontId = fonts.length;
        fonts.push({ bold: Boolean(bold), color, size });
        fontMap.set(fontKey, fontId);
      }

      const bg = style.bg ? toArgbHex(style.bg) : '';
      let fillId = fillMap.get(bg || '');
      if (fillId === undefined) {
        fillId = fills.length;
        fills.push({ bg });
        fillMap.set(bg || '', fillId);
      }

      let numFmtId = 0;
      const hasDec = typeof style.decimals === 'number';
      if (style.numFmt === 'percent') {
        if (!hasDec || style.decimals === 2) numFmtId = 10;
        else if (style.decimals === 0) numFmtId = 9;
        else numFmtId = getCustomNumFmtId(`0.${'0'.repeat(style.decimals)}%`);
      } else if (style.numFmt === 'yen') {
        numFmtId = hasDec && style.decimals > 0
          ? getCustomNumFmtId(`"¥"#,##0.${'0'.repeat(style.decimals)}`)
          : 3;
      } else if (hasDec) {
        if (style.decimals === 0) numFmtId = 1;
        else if (style.decimals === 2) numFmtId = 2;
        else numFmtId = getCustomNumFmtId(`#,##0.${'0'.repeat(style.decimals)}`);
      } else if (style.numFmt === 'int') {
        numFmtId = 1;
      } else if (style.numFmt === 'dec1') {
        numFmtId = getCustomNumFmtId('#,##0.0');
      } else if (style.numFmt === 'dec2') {
        numFmtId = 2;
      }

      const borderId = style.border ? 1 : 0;
      const align = style.align || '';
      const xfKey = `${fontId}|${fillId}|${numFmtId}|${borderId}|${align}`;
      let xfId = xfMap.get(xfKey);
      if (xfId === undefined) {
        xfId = xfs.length;
        xfs.push({ fontId, fillId, numFmtId, borderId, align: align || null });
        xfMap.set(xfKey, xfId);
      }
      return xfId;
    }

    const entries = [];

    // 各シートXMLの生成
    const sheetXmls = sheets.map((sheet) => {
      const rowMap = new Map();
      for (const [key, cell] of Object.entries(sheet.cells || {})) {
        const hasVal = cell.raw !== '' && cell.raw !== undefined && cell.raw !== null;
        const hasStyle = cell.style && Object.keys(cell.style).length > 0;
        if (!hasVal && !hasStyle) continue;
        const [col, row] = key.split(',').map(Number);
        if (!rowMap.has(row)) rowMap.set(row, []);
        rowMap.get(row).push({ col, row, cell });
      }

      const sortedRows = Array.from(rowMap.keys()).sort((a, b) => a - b);

      // 列幅
      let colsXml = '';
      const colKeys = Object.keys(sheet.colWidths || {}).map(Number).sort((a, b) => a - b);
      if (colKeys.length > 0) {
        colsXml = '<cols>';
        for (const c of colKeys) {
          const w = ((sheet.colWidths[c] || 96) / 8.5).toFixed(2);
          colsXml += `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`;
        }
        colsXml += '</cols>';
      }

      let sheetDataXml = '<sheetData>';
      for (const r of sortedRows) {
        const cells = rowMap.get(r).sort((a, b) => a.col - b.col);
        sheetDataXml += `<row r="${r + 1}">`;
        for (const item of cells) {
          const ref = global.FormulaEngine.formatCellAddress(item.col, item.row);
          const sIdx = getStyleIndex(item.cell.style);
          const sAttr = sIdx > 0 ? ` s="${sIdx}"` : '';
          const rawStr = String(item.cell.raw ?? '');

          if (rawStr.startsWith('=')) {
            const formulaBody = escapeXml(rawStr.slice(1));
            const val = item.cell.value;
            if (typeof val === 'number' && Number.isFinite(val)) {
              sheetDataXml += `<c r="${ref}"${sAttr}><f>${formulaBody}</f><v>${val}</v></c>`;
            } else if (typeof val === 'string' && val !== '') {
              sheetDataXml += `<c r="${ref}" t="str"${sAttr}><f>${formulaBody}</f><v>${escapeXml(val)}</v></c>`;
            } else {
              sheetDataXml += `<c r="${ref}"${sAttr}><f>${formulaBody}</f></c>`;
            }
          } else if (rawStr === '') {
            sheetDataXml += `<c r="${ref}"${sAttr}/>`;
          } else if (!item.cell.isText && global.FormulaEngine.isNumericValue(rawStr) && !rawStr.endsWith('%')) {
            const num = global.FormulaEngine.toNumber(rawStr);
            sheetDataXml += `<c r="${ref}"${sAttr}><v>${num}</v></c>`;
          } else {
            const ssIdx = internString(rawStr);
            sheetDataXml += `<c r="${ref}" t="s"${sAttr}><v>${ssIdx}</v></c>`;
          }
        }
        sheetDataXml += '</row>';
      }
      sheetDataXml += '</sheetData>';

      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
${colsXml}${sheetDataXml}
</worksheet>`;
    });

    // [Content_Types].xml
    const sheetOverrides = sheets
      .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
      .join('');
    entries.push({
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
${sheetOverrides}
</Types>`
    });

    entries.push({
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    });

    const wbSheets = sheets
      .map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('');
    entries.push({
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${wbSheets}</sheets>
</workbook>`
    });

    const wbRels = sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join('');
    const styleRelId = sheets.length + 1;
    const ssRelId = sheets.length + 2;
    entries.push({
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${wbRels}
<Relationship Id="rId${styleRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId${ssRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`
    });

    // styles.xml
    const fontsXml = fonts
      .map((f) => `<font>${f.bold ? '<b/>' : ''}<sz val="${f.size || 11}"/>${f.color ? `<color rgb="${f.color}"/>` : '<color theme="1"/>'}<name val="Yu Gothic"/></font>`)
      .join('');
    const fillsXml = fills
      .map((f) => {
        if (!f.bg) return '<fill><patternFill patternType="none"/></fill>';
        if (f.bg === 'gray125') return '<fill><patternFill patternType="gray125"/></fill>';
        return `<fill><patternFill patternType="solid"><fgColor rgb="${f.bg}"/><bgColor indexed="64"/></patternFill></fill>`;
      })
      .join('');
    const numFmtsXml = customNumFmts.length > 0
      ? `<numFmts count="${customNumFmts.length}">${customNumFmts.map((nf) => `<numFmt numFmtId="${nf.id}" formatCode="${escapeXml(nf.code)}"/>`).join('')}</numFmts>`
      : '';
    const xfsXml = xfs
      .map((x) => {
        const alignXml = x.align ? `<alignment horizontal="${x.align}" vertical="center"/>` : '';
        return `<xf numFmtId="${x.numFmtId}" fontId="${x.fontId}" fillId="${x.fillId}" borderId="${x.borderId}" xfId="0"${x.numFmtId ? ' applyNumberFormat="1"' : ''}${x.fontId ? ' applyFont="1"' : ''}${x.fillId ? ' applyFill="1"' : ''}${x.borderId ? ' applyBorder="1"' : ''}${x.align ? ' applyAlignment="1"' : ''}>${alignXml}</xf>`;
      })
      .join('');

    entries.push({
      name: 'xl/styles.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
${numFmtsXml}<fonts count="${fonts.length}">${fontsXml}</fonts>
<fills count="${fills.length}">${fillsXml}</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfsXml}</cellXfs>
</styleSheet>`
    });

    const sstItems = sharedStrings
      .map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`)
      .join('');
    entries.push({
      name: 'xl/sharedStrings.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">${sstItems}</sst>`
    });

    sheetXmls.forEach((xml, i) => {
      entries.push({
        name: `xl/worksheets/sheet${i + 1}.xml`,
        content: xml
      });
    });

    return buildZip(entries);
  }

  /* =========================================================================
     CSV 読み込み・書き出し
     ========================================================================= */
  function decodeCsvBuffer(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    // UTF-8 BOM
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (_) {
      return new TextDecoder('shift_jis').decode(bytes);
    }
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field);
          field = '';
        } else if (ch === '\r' && text[i + 1] === '\n') {
          row.push(field);
          rows.push(row);
          row = [];
          field = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(field);
          rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    if (field !== '' || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    const cells = {};
    let maxCol = 50;
    let maxRow = 1000;
    rows.forEach((r, rIdx) => {
      maxRow = Math.max(maxRow, rIdx + 1);
      r.forEach((val, cIdx) => {
        maxCol = Math.max(maxCol, cIdx + 1);
        if (val !== '') {
          cells[`${cIdx},${rIdx}`] = { raw: val, isText: false, style: {} };
        }
      });
    });

    return [{
      name: 'シート1',
      cols: Math.min(100, Math.max(50, maxCol)),
      rows: Math.min(2000, Math.max(1000, maxRow)),
      colWidths: {},
      cells
    }];
  }

  function writeCsv(sheet) {
    let maxR = 0;
    let maxC = 0;
    for (const key of Object.keys(sheet.cells || {})) {
      const [c, r] = key.split(',').map(Number);
      const cell = sheet.cells[key];
      if (cell && cell.raw !== '' && cell.raw !== undefined) {
        maxC = Math.max(maxC, c);
        maxR = Math.max(maxR, r);
      }
    }

    const lines = [];
    for (let r = 0; r <= maxR; r++) {
      const cols = [];
      for (let c = 0; c <= maxC; c++) {
        const cell = sheet.cells[`${c},${r}`];
        const val = cell ? (cell.value !== undefined && cell.value !== '' ? String(cell.value) : String(cell.raw ?? '')) : '';
        if (/[",\r\n]/.test(val)) {
          cols.push(`"${val.replace(/"/g, '""')}"`);
        } else {
          cols.push(val);
        }
      }
      lines.push(cols.join(','));
    }

    const csvText = '\uFEFF' + lines.join('\r\n');
    return new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  }

  global.ZipXlsx = {
    readXlsx,
    writeXlsx,
    decodeCsvBuffer,
    parseCsv,
    writeCsv
  };
})(window);
