/**
 * pixel.js — 16×16 ドット絵レンダラー（外部画像不要・拡大してもくっきり）
 */

export const PALETTE = {
  '.': null, // transparent
  'K': '#1d1b27', // outline / deep black
  'W': '#ffffff', // pure white
  'Q': '#e8eef5', // off white / ice white
  'S': '#b4c2d4', // light slate gray
  'A': '#728096', // mid gray
  'Z': '#444e61', // dark gray

  // Browns / Oranges / Creams
  'B': '#7d4d2c', // medium brown
  'b': '#52301a', // dark brown
  'T': '#b57b4a', // tan / light brown
  'C': '#f2d9b6', // cream
  'c': '#dcc094', // shade cream
  'O': '#f08c2e', // orange
  'o': '#c76419', // dark orange
  'Y': '#ffd942', // bright yellow / gold
  'y': '#d6a418', // amber gold

  // Greens
  'G': '#56c257', // bright green
  'g': '#2d8a3c', // dark green
  'L': '#9ee067', // lime green
  'l': '#1f5e2c', // deep forest green

  // Blues / Cyans / Purples
  'U': '#3d99f5', // sky blue
  'u': '#1e63b8', // deep blue
  'I': '#99d5ff', // ice light blue
  'i': '#5cc8d7', // cyan / teal
  'P': '#f78fa7', // pink
  'p': '#d95377', // deep pink
  'V': '#9a6be0', // violet / purple
  'v': '#5b3794', // dark purple

  // Reds
  'R': '#eb4034', // bright red
  'r': '#a62019', // dark red
};

/**
 * 文字列配列(16x16)からくっきりSVG文字列を生成する
 */
export function spriteToSVG(rows, palette = PALETTE, className = 'pixel-sprite') {
  const h = rows.length;
  const w = rows[0] ? rows[0].length : 16;
  let rects = '';
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) {
        x++;
        continue;
      }
      // 同じ色を横にまとめて軽量化
      let len = 1;
      while (x + len < row.length && row[x + len] === ch) {
        len++;
      }
      rects += `<rect x="${x}" y="${y}" width="${len}" height="1" fill="${color}"/>`;
      x += len;
    }
  }
  return `<svg class="${className}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

/**
 * Canvas 2Dコンテキストにスプライトを描画する
 */
export function drawSpriteToCanvas(ctx, rows, x, y, size, palette = PALETTE) {
  const h = rows.length;
  const w = rows[0] ? rows[0].length : 16;
  const pxW = size / w;
  const pxH = size / h;
  for (let ry = 0; ry < h; ry++) {
    const row = rows[ry];
    for (let rx = 0; rx < row.length; rx++) {
      const color = palette[row[rx]];
      if (!color) continue;
      ctx.fillStyle = color;
      // 隙間が出ないよう切り上げ幅で描画
      ctx.fillRect(
        Math.floor(x + rx * pxW),
        Math.floor(y + ry * pxH),
        Math.ceil(pxW),
        Math.ceil(pxH)
      );
    }
  }
}

/**
 * アニマルカードのドット絵アイコン
 */
export const CARD_SPRITE = [
  '..KKKKKKKKKKKK..',
  '.KYYYYYYYYYYYYK.',
  'KYWWWWWUUWWWWWYK',
  'KYWWWWUIIUWWWWYK',
  'KYWWWUIRRIUWWWYK',
  'KYWWUIRWWRUWWWYK',
  'KYWUIROOOORUWWYK',
  'KYWUIROYYORUWWYK',
  'KYWWUIRWWRUWWWYK',
  'KYWWWUIRRIUWWWYK',
  'KYWWWWUIIUWWWWYK',
  'KYWWWWWUUWWWWWYK',
  'KYGGGGYYYYGGGGYK',
  '.KYYYYYYYYYYYYK.',
  '..KKKKKKKKKKKK..',
  '................',
];

/**
 * いきものきょうかい 保護ロボ（エンブレム）
 */
export const RESCUE_SPRITE = [
  '....KKKKKKKK....',
  '...KWWWWWWWWK...',
  '..KWWWRRRRWWWK..',
  '.KWWWRRRRRRWWWK.',
  '.KWWWRRWWWRRWWK.',
  'KWWWWWWWWWWWWWWK',
  'KWWUUUUUUUUUUWWK',
  'KWUUWWWWWWWWUUWK',
  'KWUWKWWWWWWKWUWK',
  'KWUWWWRRRRWWWUWK',
  'KWUUWWWWWWWWUUWK',
  'KWWUUUUUUUUUUWWK',
  '.KWWWRRWWWRRWWK.',
  '.KWWWWWWWWWWWWK.',
  '..KKKKKKKKKKKK..',
  '................',
];
