/**
 * password.js — 端末IDハッシュ付き「ふっかつのじゅもん」（清音ひらがな10文字）
 *
 * kukuquest の仕組みを参考に設計:
 *  - localStorage に端末ごとのランダムID（zukan_device_id_v1 / 16進8桁）を保存
 *  - 文字テーブル: 濁点・半濁点・小文字なしの清音ひらがな32文字（5bit/文字）
 *  - 新形式 10文字 = 50ビット（表示は「あいうえお かきくけこ」の5-5区切り）:
 *      - bit  0..29 (30bit): ずかん30体の封印ビットマスク (id 1..30)
 *      - bit 30..32 ( 3bit): 解放ワールド (1..5)
 *      - bit 33..34 ( 2bit): 最初の相棒ID (0:いぬ, 1:ねこ, 2:うさぎ, 3:ふくろう)
 *      - bit 35..39 ( 5bit): レベル (1..31)
 *      - bit 40..44 ( 5bit): データ整合チェックサム（入力ミス検出）
 *      - bit 45..49 ( 5bit): 端末IDハッシュ付きチェックサム（他端末コピー検出）
 *
 *  - 判定結果:
 *      - ok: true, sameDevice: true  → 同じ端末！即ふっかつ
 *      - ok: false, otherDevice: true → 別の端末のじゅもん！3問とっぱチャレンジへ案内
 *      - ok: false, otherDevice: false → 入力ミス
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
const DEVICE_KEY = 'zukan_device_id_v1';
const SCRAMBLE = [19, 7, 29, 11, 23, 5, 17, 13, 21, 9, 27, 3];
const MIRROR_MAGIC = 27; // 11011: ミラー専用12文字じゅもん識別子

/**
 * 端末固有ID（16進8桁）を取得／初回生成して localStorage に保存する
 */
export function getDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id || !/^[0-9A-F]{8}$/.test(id)) {
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        const buf = new Uint32Array(1);
        window.crypto.getRandomValues(buf);
        id = buf[0].toString(16).toUpperCase().padStart(8, '0');
      } else {
        id = Math.floor(Math.random() * 0xffffffff).toString(16).toUpperCase().padStart(8, '0');
      }
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch (_) {
    return 'LOCAL001';
  }
}

/**
 * 表示用の短い端末タグ（先頭4桁）
 */
export function getDeviceTag() {
  return getDeviceId().slice(0, 4);
}

/**
 * FNV-1a 32bit ハッシュを 5bit (0..31) に畳み込む（kukuquest方式）
 */
function deviceHash5(seed = 0) {
  const id = getDeviceId();
  let h = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h & 31;
}

function computeDataChecksum(bits40) {
  let c = 0x15;
  for (let i = 0; i < 40; i++) {
    if (bits40[i]) {
      c = ((c * 3 + i + 7) & 31);
    } else {
      c = ((c ^ ((i * 5 + 3) & 31)) & 31);
    }
  }
  return c & 31;
}

function computeDeviceChecksum(bits40) {
  let c = (13 + deviceHash5(1)) & 31;
  const h2 = deviceHash5(2);
  for (let i = 0; i < 40; i++) {
    if (bits40[i]) {
      c = ((c + (i + 3) * 2 + h2) & 31);
    } else {
      c = ((c ^ ((i * 3 + h2) & 31)) & 31);
    }
  }
  return c & 31;
}

// 旧8文字互換チェックサム
function computeLegacyChecksum(bits35) {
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
 * 状態から10文字（5-5区切り）の端末ハッシュ付き「ふっかつのじゅもん」を生成する
 */
export function encodePassword({ sealedIds = [], unlockedWorld = 1, starterId = 'p_dog', level = 1 }) {
  const bits = new Array(50).fill(0);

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

  // bit 35..39: level (1..31)
  const lv = Math.max(1, Math.min(31, Math.floor(level || 1)));
  for (let b = 0; b < 5; b++) {
    bits[35 + b] = (lv >> b) & 1;
  }

  // bit 40..44: データ整合チェックサム
  const dataChk = computeDataChecksum(bits.slice(0, 40));
  for (let b = 0; b < 5; b++) {
    bits[40 + b] = (dataChk >> b) & 1;
  }

  // bit 45..49: 端末ハッシュ付きチェックサム
  const devChk = computeDeviceChecksum(bits.slice(0, 40));
  for (let b = 0; b < 5; b++) {
    bits[45 + b] = (devChk >> b) & 1;
  }

  let out = '';
  for (let i = 0; i < 10; i++) {
    let val = 0;
    for (let b = 0; b < 5; b++) {
      val |= (bits[i * 5 + b] << b);
    }
    const prevMask = i === 0 ? 0 : (out.charCodeAt(i - 1) & 3);
    const enc = (val ^ SCRAMBLE[i] ^ prevMask) & 31;
    out += KANA_TABLE[enc];
  }
  return out;
}

/**
 * 表示用に5-5スペース区切りに整形する
 */
export function formatPasswordDisplay(raw) {
  const clean = (raw || '').replace(/\s+/g, '');
  if (clean.length === 10) {
    return `${clean.slice(0, 5)} ${clean.slice(5, 10)}`;
  }
  if (clean.length === 12) {
    return `${clean.slice(0, 4)} ${clean.slice(4, 8)} ${clean.slice(8, 12)}`;
  }
  return clean;
}

/**
 * ミラーワールド専用「ミラージュもん」（12文字・4-4-4区切り／60bit）を生成する
 */
export function encodeMirrorPassword({ sealedIds = [], starterId = 'p_dog', level = 1 }) {
  const bits = new Array(60).fill(0);

  // bit 0..4: MIRROR_MAGIC
  for (let b = 0; b < 5; b++) bits[b] = (MIRROR_MAGIC >> b) & 1;

  // bit 5..14: ミラー10体マスク (id 31..40)
  const set = new Set(sealedIds);
  for (let i = 0; i < 10; i++) {
    bits[5 + i] = set.has(31 + i) ? 1 : 0;
  }

  // bit 15..16: starterIdx (0..3)
  let sIdx = STARTER_IDS.indexOf(starterId);
  if (sIdx < 0) sIdx = 0;
  bits[15] = sIdx & 1;
  bits[16] = (sIdx >> 1) & 1;

  // bit 17..21: level (1..31)
  const lv = Math.max(1, Math.min(31, Math.floor(level || 1)));
  for (let b = 0; b < 5; b++) bits[17 + b] = (lv >> b) & 1;

  // bit 50..54: データ整合チェックサム（50bit分）
  const dataChk = computeMirrorDataChk(bits.slice(0, 50));
  for (let b = 0; b < 5; b++) bits[50 + b] = (dataChk >> b) & 1;

  // bit 55..59: 端末ハッシュチェックサム
  const devChk = computeMirrorDevChk(bits.slice(0, 50));
  for (let b = 0; b < 5; b++) bits[55 + b] = (devChk >> b) & 1;

  let out = '';
  for (let i = 0; i < 12; i++) {
    let val = 0;
    for (let b = 0; b < 5; b++) val |= (bits[i * 5 + b] << b);
    const prevMask = i === 0 ? 0 : (out.charCodeAt(i - 1) & 3);
    const enc = (val ^ SCRAMBLE[i] ^ prevMask) & 31;
    out += KANA_TABLE[enc];
  }
  return out;
}

function computeMirrorDataChk(bits50) {
  let c = 0x1b;
  for (let i = 0; i < 50; i++) {
    c = bits50[i] ? ((c * 3 + i + 11) & 31) : ((c ^ ((i * 7 + 5) & 31)) & 31);
  }
  return c & 31;
}

function computeMirrorDevChk(bits50) {
  let c = (19 + deviceHash5(3)) & 31;
  const h2 = deviceHash5(4);
  for (let i = 0; i < 50; i++) {
    c = bits50[i] ? ((c + (i + 5) * 2 + h2) & 31) : ((c ^ ((i * 3 + h2) & 31)) & 31);
  }
  return c & 31;
}

export function decodeMirrorPassword(clean) {
  if (clean.length !== 12) {
    return { ok: false, otherDevice: false, error: 'ミラージュもんは 12もじ で いれてね！' };
  }
  const bits = new Array(60).fill(0);
  for (let i = 0; i < 12; i++) {
    const ch = clean[i];
    const enc = KANA_TABLE.indexOf(ch);
    if (enc < 0) return { ok: false, otherDevice: false, error: `「${ch}」は つかえない もじ だよ。` };
    const prevMask = i === 0 ? 0 : (clean.charCodeAt(i - 1) & 3);
    const val = (enc ^ SCRAMBLE[i] ^ prevMask) & 31;
    for (let b = 0; b < 5; b++) bits[i * 5 + b] = (val >> b) & 1;
  }
  let magic = 0;
  for (let b = 0; b < 5; b++) magic |= (bits[b] << b);
  if (magic !== MIRROR_MAGIC) {
    return { ok: false, otherDevice: false, error: 'じゅもんが ちがうみたい。もういちど たしかめてね！' };
  }
  const expData = computeMirrorDataChk(bits.slice(0, 50));
  let actData = 0;
  for (let b = 0; b < 5; b++) actData |= (bits[50 + b] << b);
  if (expData !== actData) {
    return { ok: false, otherDevice: false, error: 'じゅもんが ちがうみたい。もういちど たしかめてね！' };
  }

  const mirrorSealedIds = [];
  for (let i = 0; i < 10; i++) if (bits[5 + i]) mirrorSealedIds.push(31 + i);
  const sIdx = bits[15] | (bits[16] << 1);
  let level = 0;
  for (let b = 0; b < 5; b++) level |= (bits[17 + b] << b);
  if (level < 1) level = 1;

  const data = {
    isMirror: true,
    sealedIds: mirrorSealedIds,
    unlockedWorld: 5,
    unlockedMirror: true,
    starterId: STARTER_IDS[sIdx] || 'p_dog',
    level,
  };

  const expDev = computeMirrorDevChk(bits.slice(0, 50));
  let actDev = 0;
  for (let b = 0; b < 5; b++) actDev |= (bits[55 + b] << b);
  if (expDev !== actDev) {
    return {
      ok: false,
      otherDevice: true,
      data,
      error: 'べつの たんまつの ミラージュもん だよ！ 3もん とっぱチャレンジで ふっかつ できるよ。',
    };
  }
  return { ok: true, sameDevice: true, data };
}

/**
 * 「ふっかつのじゅもん」を復元する（新10文字・旧8文字互換）
 */
export function decodePassword(raw) {
  const clean = (raw || '').replace(/\s+/g, '');

  // 旧8文字じゅもん互換（他端末扱いにして3問とっぱチャレンジへ誘導）
  if (clean.length === 8) {
    const bits = new Array(40).fill(0);
    for (let i = 0; i < 8; i++) {
      const ch = clean[i];
      const enc = KANA_TABLE.indexOf(ch);
      if (enc < 0) return { ok: false, otherDevice: false, error: `「${ch}」は つかえない もじ だよ。` };
      const prevMask = i === 0 ? 0 : (clean.charCodeAt(i - 1) & 3);
      const val = (enc ^ SCRAMBLE[i] ^ prevMask) & 31;
      for (let b = 0; b < 5; b++) bits[i * 5 + b] = (val >> b) & 1;
    }
    const exp = computeLegacyChecksum(bits.slice(0, 35));
    let act = 0;
    for (let b = 0; b < 5; b++) act |= (bits[35 + b] << b);
    if (exp !== act) {
      return { ok: false, otherDevice: false, error: 'じゅもんが ちがうみたい。もういちど たしかめてね！' };
    }
    const sealedIds = [];
    for (let id = 1; id <= 30; id++) if (bits[id - 1]) sealedIds.push(id);
    let unlockedWorld = 0;
    for (let b = 0; b < 3; b++) unlockedWorld |= (bits[30 + b] << b);
    if (unlockedWorld < 1 || unlockedWorld > 5) {
      return { ok: false, otherDevice: false, error: 'じゅもんが ちがうみたい。' };
    }
    const sIdx = bits[33] | (bits[34] << 1);
    const data = {
      sealedIds,
      unlockedWorld,
      starterId: STARTER_IDS[sIdx] || 'p_dog',
      level: Math.max(1, Math.min(31, 1 + Math.floor(sealedIds.length * 0.6))),
      legacy: true,
    };
    return { ok: false, otherDevice: true, data, error: 'ふるい じゅもんか、べつの たんまつの じゅもん だよ！' };
  }

  // 12文字はミラーワールド専用「ミラージュもん」として判定
  if (clean.length === 12) {
    return decodeMirrorPassword(clean);
  }

  if (clean.length !== 10) {
    return { ok: false, otherDevice: false, error: 'じゅもんは 10もじ（ミラーは 12もじ）で いれてね！' };
  }

  const bits = new Array(50).fill(0);
  for (let i = 0; i < 10; i++) {
    const ch = clean[i];
    const enc = KANA_TABLE.indexOf(ch);
    if (enc < 0) {
      return { ok: false, otherDevice: false, error: `「${ch}」は つかえない もじ だよ。` };
    }
    const prevMask = i === 0 ? 0 : (clean.charCodeAt(i - 1) & 3);
    const val = (enc ^ SCRAMBLE[i] ^ prevMask) & 31;
    for (let b = 0; b < 5; b++) {
      bits[i * 5 + b] = (val >> b) & 1;
    }
  }

  // 1. データ整合チェックサム検証（入力ミス検出）
  const expectedData = computeDataChecksum(bits.slice(0, 40));
  let actualData = 0;
  for (let b = 0; b < 5; b++) actualData |= (bits[40 + b] << b);
  if (expectedData !== actualData) {
    return { ok: false, otherDevice: false, error: 'じゅもんが ちがうみたい。もういちど たしかめてね！' };
  }

  // データ展開
  const sealedIds = [];
  for (let id = 1; id <= 30; id++) {
    if (bits[id - 1]) sealedIds.push(id);
  }
  let unlockedWorld = 0;
  for (let b = 0; b < 3; b++) unlockedWorld |= (bits[30 + b] << b);
  if (unlockedWorld < 1 || unlockedWorld > 5) {
    return { ok: false, otherDevice: false, error: 'じゅもんが ちがうみたい。' };
  }
  const sIdx = bits[33] | (bits[34] << 1);
  const starterId = STARTER_IDS[sIdx] || 'p_dog';
  let level = 0;
  for (let b = 0; b < 5; b++) level |= (bits[35 + b] << b);
  if (level < 1) level = 1;

  const data = { sealedIds, unlockedWorld, starterId, level };

  // 2. 端末IDハッシュ付きチェックサム検証（他端末コピー検出）
  const expectedDev = computeDeviceChecksum(bits.slice(0, 40));
  let actualDev = 0;
  for (let b = 0; b < 5; b++) actualDev |= (bits[45 + b] << b);
  if (expectedDev !== actualDev) {
    return {
      ok: false,
      otherDevice: true,
      data,
      error: 'べつの たんまつの じゅもん だよ！ 3もん とっぱチャレンジで ふっかつ できるよ。',
    };
  }

  return { ok: true, sameDevice: true, data };
}
