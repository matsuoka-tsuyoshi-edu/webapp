/* ============================================================
 * KAND zip-docx.js — 外部ライブラリゼロの .docx 読み込み・書き出し
 * 仕組み:
 *   読み込み: ZIP (STORE / DEFLATE via DecompressionStream) を展開し
 *             word/document.xml を DOMParser でHTML化
 *   書き出し: OOXML 各XMLを生成し CRC32 + STORE ZIP として Blob 出力
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  // CRC32 テーブル生成
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function readU16(view, off) {
    return view.getUint16(off, true);
  }
  function readU32(view, off) {
    return view.getUint32(off, true);
  }

  function concatBytes(chunks) {
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  }

  // DEFLATE RAW 解凍（ブラウザ標準 DecompressionStream）
  async function inflateRaw(compressedBytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('お使いのブラウザは圧縮 .docx の展開に対応していません。');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const reader = ds.readable.getReader();
    const chunks = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    return concatBytes(chunks);
  }

  // ZIP ファイル読み込み（エントリ名 -> Uint8Array）
  async function readZip(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const decoder = new TextDecoder('utf-8');

    // End of Central Directory (EOCD) 探索
    let eocdOffset = -1;
    const minOff = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minOff; i--) {
      if (readU32(view, i) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) {
      throw new Error('正しい .docx (ZIP) ファイルではありません。');
    }

    const totalEntries = readU16(view, eocdOffset + 10);
    const cdOffset = readU32(view, eocdOffset + 16);
    const files = new Map();

    let ptr = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
      if (readU32(view, ptr) !== 0x02014b50) break;
      const method = readU16(view, ptr + 10);
      const compSize = readU32(view, ptr + 20);
      const nameLen = readU16(view, ptr + 28);
      const extraLen = readU16(view, ptr + 30);
      const commentLen = readU16(view, ptr + 32);
      const localOff = readU32(view, ptr + 42);
      const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));

      // ローカルヘッダからデータ開始位置を取得
      if (readU32(view, localOff) === 0x04034b50) {
        const lhNameLen = readU16(view, localOff + 26);
        const lhExtraLen = readU16(view, localOff + 28);
        const dataStart = localOff + 30 + lhNameLen + lhExtraLen;
        const compData = bytes.subarray(dataStart, dataStart + compSize);

        if (name === 'word/document.xml' || name === 'word/styles.xml') {
          let raw;
          if (method === 0) {
            raw = compData;
          } else if (method === 8) {
            raw = await inflateRaw(compData);
          } else {
            throw new Error('未対応の圧縮形式です (method=' + method + ')');
          }
          files.set(name, decoder.decode(raw));
        }
      }
      ptr += 46 + nameLen + extraLen + commentLen;
    }
    return files;
  }

  // XML ヘルパー
  function childByLocal(el, localName) {
    if (!el || !el.childNodes) return null;
    for (const n of el.childNodes) {
      if (n.nodeType === 1 && n.localName === localName) return n;
    }
    return null;
  }

  function childrenByLocal(el, localName) {
    const res = [];
    if (!el || !el.childNodes) return res;
    for (const n of el.childNodes) {
      if (n.nodeType === 1 && n.localName === localName) res.push(n);
    }
    return res;
  }

  function attrVal(el, localName) {
    if (!el || !el.attributes) return null;
    for (const a of el.attributes) {
      if (a.localName === localName) return a.value;
    }
    return null;
  }

  // run (<w:r>) -> HTML
  function runToHtml(rEl) {
    const rPr = childByLocal(rEl, 'rPr');
    let bold = false;
    let underline = false;
    let color = '';
    let fontSize = '';

    if (rPr) {
      const bEl = childByLocal(rPr, 'b');
      if (bEl && attrVal(bEl, 'val') !== '0' && attrVal(bEl, 'val') !== 'false') {
        bold = true;
      }
      const uEl = childByLocal(rPr, 'u');
      if (uEl && attrVal(uEl, 'val') !== 'none') {
        underline = true;
      }
      const cEl = childByLocal(rPr, 'color');
      if (cEl) {
        const cv = attrVal(cEl, 'val');
        if (cv && /^[0-9a-fA-F]{6}$/.test(cv) && cv.toLowerCase() !== 'auto') {
          color = '#' + cv;
        }
      }
      const szEl = childByLocal(rPr, 'sz');
      if (szEl) {
        const halfPt = parseInt(attrVal(szEl, 'val'), 10);
        if (!isNaN(halfPt) && halfPt >= 14 && halfPt <= 120) {
          fontSize = Math.round(halfPt * 0.66) + 'px';
        }
      }
    }

    let textHtml = '';
    for (const n of rEl.childNodes) {
      if (n.nodeType !== 1) continue;
      if (n.localName === 't') {
        textHtml += KAND.escapeHtml(n.textContent || '');
      } else if (n.localName === 'br') {
        textHtml += '<br>';
      } else if (n.localName === 'tab') {
        textHtml += '　';
      }
    }
    if (!textHtml) return '';

    const styles = [];
    if (color) styles.push('color:' + color);
    if (fontSize) styles.push('font-size:' + fontSize);
    if (styles.length > 0) {
      textHtml = '<span style="' + styles.join(';') + '">' + textHtml + '</span>';
    }
    if (underline) textHtml = '<u>' + textHtml + '</u>';
    if (bold) textHtml = '<strong>' + textHtml + '</strong>';
    return textHtml;
  }

  // paragraph (<w:p>) -> HTML
  function paragraphToHtml(pEl) {
    const pPr = childByLocal(pEl, 'pPr');
    let tag = 'p';
    let align = '';
    let isList = false;

    if (pPr) {
      const pStyle = childByLocal(pPr, 'pStyle');
      const styleVal = pStyle ? String(attrVal(pStyle, 'val') || '').toLowerCase() : '';
      if (styleVal.includes('heading1') || styleVal === '1' || styleVal === 'title') {
        tag = 'h1';
      } else if (styleVal.includes('heading2') || styleVal === '2' || styleVal === 'subtitle') {
        tag = 'h2';
      }
      const jc = childByLocal(pPr, 'jc');
      if (jc) {
        const jv = attrVal(jc, 'val');
        if (jv === 'center') align = 'center';
        else if (jv === 'right' || jv === 'end') align = 'right';
      }
      if (childByLocal(pPr, 'numPr')) {
        isList = true;
      }
    }

    let inner = '';
    for (const n of pEl.childNodes) {
      if (n.nodeType !== 1) continue;
      if (n.localName === 'r') {
        inner += runToHtml(n);
      } else if (n.localName === 'hyperlink') {
        for (const hr of childrenByLocal(n, 'r')) {
          inner += runToHtml(hr);
        }
      }
    }

    if (!inner.trim()) return { html: '<p><br></p>', isList: false };
    const styleAttr = align ? ' style="text-align:' + align + ';"' : '';
    if (isList) return { html: '<li' + styleAttr + '>' + inner + '</li>', isList: true };
    return { html: '<' + tag + styleAttr + '>' + inner + '</' + tag + '>', isList: false };
  }

  // table (<w:tbl>) -> HTML
  function tableToHtml(tblEl) {
    const rows = childrenByLocal(tblEl, 'tr');
    if (!rows.length) return '';
    let out = '<table>';
    rows.forEach((tr, ri) => {
      out += '<tr>';
      const cells = childrenByLocal(tr, 'tc');
      cells.forEach((tc) => {
        const cellTag = ri === 0 ? 'th' : 'td';
        const ps = childrenByLocal(tc, 'p');
        const cellHtml = ps.map((p) => {
          let s = '';
          for (const r of childrenByLocal(p, 'r')) s += runToHtml(r);
          return s;
        }).filter(Boolean).join('<br>');
        out += '<' + cellTag + '>' + (cellHtml || '<br>') + '</' + cellTag + '>';
      });
      out += '</tr>';
    });
    out += '</table>';
    return out;
  }

  // .docx -> HTML 変換
  KAND.importDocx = async function (file) {
    const buf = await file.arrayBuffer();
    const files = await readZip(buf);
    const docXml = files.get('word/document.xml');
    if (!docXml) {
      throw new Error('word/document.xml が見つかりません。');
    }

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(docXml, 'application/xml');
    const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0] || xmlDoc.getElementsByTagName('w:body')[0];
    if (!body) {
      throw new Error('本文データ（body）が見つかりません。');
    }

    const parts = [];
    let inList = false;

    for (const node of body.childNodes) {
      if (node.nodeType !== 1) continue;
      if (node.localName === 'p') {
        const p = paragraphToHtml(node);
        if (p.isList) {
          if (!inList) {
            parts.push('<ul>');
            inList = true;
          }
          parts.push(p.html);
        } else {
          if (inList) {
            parts.push('</ul>');
            inList = false;
          }
          parts.push(p.html);
        }
      } else if (node.localName === 'tbl') {
        if (inList) {
          parts.push('</ul>');
          inList = false;
        }
        parts.push(tableToHtml(node));
      }
    }
    if (inList) parts.push('</ul>');

    return parts.join('\n');
  };

  // ============================================================
  // STORE ZIP 生成（外部依存ゼロ・全Word環境互換）
  // ============================================================
  function buildZip(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes)
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); // signature
      lv.setUint16(4, 20, true); // version needed
      lv.setUint16(6, 0x0800, true); // UTF-8 flag
      lv.setUint16(8, 0, true); // method: STORE
      lv.setUint16(10, 0, true); // mod time
      lv.setUint16(12, 0x5621, true); // mod date
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, dataBytes);

      // Central directory header (46 bytes)
      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); // UTF-8
      cv.setUint16(10, 0, true); // STORE
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5621, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + dataBytes.length;
    }

    const cdBytes = concatBytes(centralParts);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdBytes.length, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const full = concatBytes([...localParts, cdBytes, eocd]);
    return new Blob([full], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }

  function xmlEscape(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function cssColorToHex(c) {
    if (!c) return '';
    if (c.startsWith('#') && c.length === 7) return c.slice(1).toUpperCase();
    const m = c.match(/rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)/i);
    if (m) {
      return [m[1], m[2], m[3]]
        .map((n) => Number(n).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    }
    return '';
  }

  function inlineNodesToRunsXml(node, fmt) {
    let xml = '';
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        const txt = child.nodeValue || '';
        if (!txt) continue;
        let rPr = '';
        if (fmt.bold) rPr += '<w:b/>';
        if (fmt.underline) rPr += '<w:u w:val="single"/>';
        if (fmt.color) rPr += '<w:color w:val="' + fmt.color + '"/>';
        if (fmt.size) rPr += '<w:sz w:val="' + fmt.size + '"/><w:szCs w:val="' + fmt.size + '"/>';
        xml += '<w:r>' + (rPr ? '<w:rPr>' + rPr + '</w:rPr>' : '') +
          '<w:t xml:space="preserve">' + xmlEscape(txt) + '</w:t></w:r>';
      } else if (child.nodeType === 1) {
        const tag = child.tagName.toUpperCase();
        if (tag === 'BR') {
          xml += '<w:r><w:br/></w:r>';
          continue;
        }
        const nextFmt = Object.assign({}, fmt);
        if (tag === 'STRONG' || tag === 'B') nextFmt.bold = true;
        if (tag === 'U') nextFmt.underline = true;
        if (child.style) {
          const hex = cssColorToHex(child.style.color);
          if (hex) nextFmt.color = hex;
          if (child.style.fontSize) {
            const px = parseFloat(child.style.fontSize);
            if (!isNaN(px) && px > 8) nextFmt.size = Math.round(px * 1.5);
          }
          if (child.style.fontWeight === 'bold' || parseInt(child.style.fontWeight, 10) >= 600) {
            nextFmt.bold = true;
          }
        }
        xml += inlineNodesToRunsXml(child, nextFmt);
      }
    }
    return xml;
  }

  function blockToDocxParagraph(el, opts) {
    const tag = el.tagName ? el.tagName.toUpperCase() : 'P';
    let pPr = '';
    if (tag === 'H1') pPr += '<w:pStyle w:val="Heading1"/>';
    else if (tag === 'H2') pPr += '<w:pStyle w:val="Heading2"/>';
    if (opts && opts.list) {
      pPr += '<w:ind w:left="360"/>';
    }
    if (el.style && el.style.textAlign) {
      const a = el.style.textAlign;
      if (a === 'center' || a === 'right') {
        pPr += '<w:jc w:val="' + a + '"/>';
      }
    }
    const baseFmt = tag === 'H1'
      ? { bold: true, size: 36 }
      : tag === 'H2'
        ? { bold: true, size: 28 }
        : { size: 22 };

    let runs = '';
    if (opts && opts.list) {
      runs += '<w:r><w:t xml:space="preserve">・ </w:t></w:r>';
    }
    runs += inlineNodesToRunsXml(el, baseFmt);
    return '<w:p>' + (pPr ? '<w:pPr>' + pPr + '</w:pPr>' : '') + runs + '</w:p>';
  }

  function tableToDocxXml(tblEl) {
    let xml = '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>' +
      '<w:tblBorders>' +
      '<w:top w:val="single" w:sz="4" w:color="334155"/>' +
      '<w:left w:val="single" w:sz="4" w:color="334155"/>' +
      '<w:bottom w:val="single" w:sz="4" w:color="334155"/>' +
      '<w:right w:val="single" w:sz="4" w:color="334155"/>' +
      '<w:insideH w:val="single" w:sz="4" w:color="64748B"/>' +
      '<w:insideV w:val="single" w:sz="4" w:color="64748B"/>' +
      '</w:tblBorders></w:tblPr>';
    for (const tr of tblEl.querySelectorAll('tr')) {
      xml += '<w:tr>';
      for (const cell of tr.children) {
        const isHead = cell.tagName.toUpperCase() === 'TH';
        xml += '<w:tc><w:tcPr>' +
          (isHead ? '<w:shd w:val="clear" w:fill="E2E8F0"/>' : '') +
          '</w:tcPr><w:p>' +
          inlineNodesToRunsXml(cell, { bold: isHead, size: 21 }) +
          '</w:p></w:tc>';
      }
      xml += '</w:tr>';
    }
    xml += '</w:tbl>';
    return xml;
  }

  // ドキュメント -> .docx Blob 書き出し
  KAND.exportDocx = function (doc) {
    let bodyXml = '';
    const isLandscape = doc.meta.orientation === 'landscape';

    if (doc.meta.mode === 'genkou' && doc.genkou) {
      const gk = doc.genkou;
      if (gk.title) {
        bodyXml += '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>' +
          xmlEscape(gk.title) + '</w:t></w:r></w:p>';
      }
      if (gk.author) {
        bodyXml += '<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t xml:space="preserve">' +
          xmlEscape(gk.author) + '</w:t></w:r></w:p>';
      }
      for (const line of String(gk.body || '').split('\n')) {
        bodyXml += '<w:p><w:r><w:t xml:space="preserve">' + xmlEscape(line) + '</w:t></w:r></w:p>';
      }
    } else if (doc.meta.mode === 'word' && doc.wordHtml) {
      const wrap = document.createElement('div');
      wrap.innerHTML = doc.wordHtml;

      for (const node of wrap.childNodes) {
        if (node.nodeType === 3) {
          const t = (node.nodeValue || '').trim();
          if (t) {
            bodyXml += '<w:p><w:r><w:t xml:space="preserve">' + xmlEscape(t) + '</w:t></w:r></w:p>';
          }
        } else if (node.nodeType === 1) {
          const tag = node.tagName.toUpperCase();
          if (tag === 'UL' || tag === 'OL') {
            for (const li of node.querySelectorAll('li')) {
              bodyXml += blockToDocxParagraph(li, { list: true });
            }
          } else if (tag === 'TABLE') {
            bodyXml += tableToDocxXml(node);
          } else {
            bodyXml += blockToDocxParagraph(node);
          }
        }
      }
    } else {
      // DTPモードのテキスト・かざり文字を順に出力
      bodyXml += '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>' +
        xmlEscape(doc.meta.title || 'KAND 文書') + '</w:t></w:r></w:p>';
      const sorted = (doc.objects || []).slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
      for (const obj of sorted) {
        if (obj.type === 'wordart' && obj.data && obj.data.text) {
          bodyXml += '<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="30"/></w:rPr><w:t>' +
            xmlEscape(obj.data.text) + '</w:t></w:r></w:p>';
        } else if (obj.type === 'text' && obj.data && obj.data.text) {
          for (const line of String(obj.data.text).split('\n')) {
            bodyXml += '<w:p><w:r><w:t xml:space="preserve">' + xmlEscape(line) + '</w:t></w:r></w:p>';
          }
        }
      }
    }

    if (!bodyXml) {
      bodyXml = '<w:p><w:r><w:t xml:space="preserve"> </w:t></w:r></w:p>';
    }

    // A4 ページサイズ (twips): 11906 x 16838
    const pgSz = isLandscape
      ? '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>'
      : '<w:pgSz w:w="11906" w:h="16838"/>';

    const contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>';

    const rels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';

    const docRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    const stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>' +
      '</w:styles>';

    const documentXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body>' + bodyXml +
      '<w:sectPr>' + pgSz +
      '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>' +
      '</w:sectPr></w:body></w:document>';

    return buildZip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: 'word/_rels/document.xml.rels', data: docRels },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml }
    ]);
  };
})(window);
