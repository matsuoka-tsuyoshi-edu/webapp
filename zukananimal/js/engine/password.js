/**
 * password.js — 清音ひらがな8文字「ふっかつのじゅもん」エンコード／デコード
 *
 * 仕様:
 *  - 文字テーブル: 濁点・半濁点・小文字なしの清音ひらがな32文字（5bit/文字）
 *  - 8文字 = 40ビット
 *      - bit 0..29  (30bit): ずかん30体の封印ビットマスク (id 1..30)
 *      - bit 30..32 ( 3bit): 解放ワールド (1..5)
 *      - bit 33..34 ( 2bit): 最初の相棒ID (0:いぬ, 1:ねこ, 2:うさぎ, 3:ふくろう)
 *      - bit 35..39 ( 5bit): チェックサム（入力ミス検出）
 *  - 簡単なXORマスクで見栄えを「じゅもん」らしくする
 */

export const KANA_TABLE = [
  'あ', 'い', 'う', 'え', 'お',
  'か', 'き', 'く', 'け', 'こ',
  'さ', 'し', 'す', 'せ', 'そ',
  'た', 'ち', 'つ', 'て', 'と',
  'な', 'に', 'ぬ', 'ね', 'の',
  'は', 'ひ', 'ふ', 'へ', 'ほ',
  'ま', 'み',
];

const STARTER_IDS = ['p_dog', 'p_cat', 'p_rabbit', 'p_owl'];

// 40bit XORマスク（各5bit値）
const SCRAMBLE = [19, 7, 29, 11, 23, 5, 17, 13];

function computeChecksum(bits35) {
  let c = 0x15;
  for (let i = 0; i < 35; i++) {
    if (bits35[i]) {
      c = ((c * 3 + i + 7) & 31);
    } else {
      c = ((c ^ ((i * 5 + 3) & 31)) & 31);
    }
  }
  return c & 31;
}

/**
 * 状態から8文字の「ふっかつのじゅもん」を生成する
 * @param {object} state { sealedIds: number[], unlockedWorld: number, starterId: string }
 * @returns {string} 清音ひらがな8文字
 */
export function encodePassword({ sealedIds = [], unlockedWorld = 1, starterId = 'p_dog' }) {
  const bits = new Array(40).fill(0);

  // bit 0..29: 封印マスク
  const set = new Set(sealedIds);
  for (let id = 1; id <= 30; id++) {
    bits[id - 1] = set.has(id) ? 1 : 0;
  }

  // bit 30..32: unlockedWorld (1..5)
  const w = Math.max(1, Math.min(5, unlockedWorld));
  for (let b = 0; b < 3; b++) {
    bits[30 + b] = (w >> b) & 1;
  }

  // bit 33..34: starterIdx (0..3)
  let sIdx = STARTER_IDS.indexOf(starterId);
  if (sIdx < 0) sIdx = 0;
  bits[33] = sIdx & 1;
  bits[34] = (sIdx >> 1) & 1;

  // bit 35..39: checksum (5bit)
  const chk = computeChecksum(bits.slice(0, 35));
  for (let b = 0; b < 5; b++) {
    bits[35 + b] = (chk >> b) & 1;
  }

  // 8文字(5bitずつ)に変換＋スクランブル
  let out = '';
  for (let i = 0; i < 8; i++) {
    let val = 0;
    for (let b = 0; b < 5; b++) {
      val |= (bits[i * 5 + b] << b);
    }
    // 位置依存の軽い撹拌
    const enc = (val ^ SCRAMBLE[i] ^ (i === 0 ? 0 : (out.charCodeAt(i - 1) & 3))) & 31;
    out += KANA_TABLE[enc];
  }
  return out;
}

/**
 * 8文字の「ふっかつのじゅもん」を復元する
 * @param {string} raw
 * @returns {{ ok: boolean, error?: string, data?: { sealedIds: number[], unlockedWorld: number, starterId: string } }}
 */
export function decodePassword(raw) {
  const clean = (raw || '').replace(/\s+/g, '');
  if (clean.length !== 8) {
    return { ok: false, error: 'じゅもんは 8もじ で いれてね！' };
  }

  const bits = new Array(40).fill(0);
  for (let i = 0; i < 8; i++) {
    const ch = clean[i];
    const enc = KANA_TABLE.indexOf(ch);
    if (enc < 0) {
      return { ok: false, error: `「${ch}」は つかえない もじ だよ。` };
    }
    const prevMask = i === 0 ? 0 : (clean.charCodeAt(i - 1) & 3);
    const val = (enc ^ SCRAMBLE[i] ^ prevMask) & 31;
    for (let b = 0; b < 5; b++) {
      bits[i * 5 + b] = (val >> b) & 1;
    }
  }

  // チェックサム検証
  const expected = computeChecksum(bits.slice(0, 35));
  let actual = 0;
  for (let b = 0; b < 5; b++) {
    actual |= (bits[35 + b] << b);
  }
  if (expected !== actual) {
    return { ok: false, error: 'じゅもんが ちがうみたい。もういちど たしかめてね！' };
  }

  const sealedIds = [];
  for (let id = 1; id <= 30; id++) {
    if (bits[id - 1]) sealedIds.push(id);
  }

  let unlockedWorld = 0;
  for (let b = 0; b < 3; b++) {
    unlockedWorld |= (bits[30 + b] << b);
  }
  if (unlockedWorld < 1 || unlockedWorld > 5) {
    return { ok: false, error: 'じゅもんが ちがうみたい。' };
  }

  const sIdx = bits[33] | (bits[34] << 1);
  const starterId = STARTER_IDS[sIdx] || 'p_dog';

  return {
    ok: true,
    data: {
      sealedIds,
      unlockedWorld,
      starterId,
    },
  };
}
