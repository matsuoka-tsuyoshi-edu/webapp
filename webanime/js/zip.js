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

export class SimpleZip {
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
