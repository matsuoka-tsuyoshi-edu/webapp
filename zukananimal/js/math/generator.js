/**
 * generator.js — 小学1年生 算数問題ジェネレータ（1つ穴埋め・シンプル設計）
 *
 * 出題ルール:
 *   - こうげき（normal）: 相手の種族（animal.mathType）に応じた1タイプを出題
 *       - sakuranbo  : さくらんぼ（かずのぶんかい：`9 は 3 と ◯` の1つ穴埋め）
 *       - add_noc    : くり上がりなしの たしざん
 *       - add_carry  : くり上がりありの たしざん
 *       - sub_nob    : くり下がりなしの ひきざん
 *       - sub_borrow : くり下がりありの ひきざん
 *       - mix        : 全5タイプミックス（ラスボス用）
 *
 *   - とくぎ（skill）: 大ダメージ！ むずかしめ3種のミックス
 *       - sakuranbo / add_carry / sub_borrow からランダム出題
 */

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

let seq = 1;
function makeId() {
  return `q_${Date.now()}_${seq++}`;
}

/**
 * さくらんぼ（かずのぶんかい）: total は known と ◯（または ◯ と known）
 */
function genSakuranbo(worldId, mode) {
  // 前半ワールドは10以下中心、後半は10も多めに混ぜる
  const total = worldId <= 1
    ? (Math.random() < 0.4 ? 10 : randInt(5, 9))
    : (Math.random() < 0.55 ? 10 : randInt(6, 10));
  const known = randInt(1, total - 1);
  const ans = total - known;
  const missingPos = Math.random() < 0.7 ? 'right' : 'left';
  return {
    id: makeId(),
    worldId,
    mode,
    mathType: 'sakuranbo',
    type: 'sakuranbo',
    total,
    known,
    missingPos,
    label: missingPos === 'left' ? `${total} は ◯ と ${known}` : `${total} は ${known} と ◯`,
    answer: ans,
    hintText: `${total}こ の なかで、${known}こ に いくつ たすと ${total}こ に なるかな？`,
    visualHint: { kind: 'ten_frame', total, filled: known },
  };
}

/**
 * くり上がりなしの たしざん
 */
function genAddNoCarry(worldId, mode) {
  let a, b;
  if (worldId >= 3 && Math.random() < 0.45) {
    // 10 + n などくり上がりなしの少し大きめ
    a = 10 + randInt(1, 6);
    b = randInt(1, 19 - a);
  } else {
    a = randInt(1, 8);
    b = randInt(1, Math.min(10 - a, 8));
  }
  const ans = a + b;
  return {
    id: makeId(),
    worldId,
    mode,
    mathType: 'add_noc',
    type: 'simple',
    op: '+',
    a, b,
    label: `${a} + ${b} = ?`,
    answer: ans,
    hintText: `${a} の つぎから、${b} こ かぞえて みよう！`,
    visualHint: { kind: 'dots_add', a, b },
  };
}

/**
 * くり上がりありの たしざん
 */
function genAddCarry(worldId, mode) {
  const a = randInt(4, 9);
  const minB = 11 - a;
  const b = randInt(minB, 9);
  const ans = a + b;
  return {
    id: makeId(),
    worldId,
    mode,
    mathType: 'add_carry',
    type: 'simple',
    op: '+',
    a, b,
    label: `${a} + ${b} = ?`,
    answer: ans,
    hintText: `${a} は あと いくつで 10に なるかな？ 10と のこりを あわせよう！`,
    visualHint: { kind: 'dots_add_ten', a, b },
  };
}

/**
 * くり下がりなしの ひきざん
 */
function genSubNoBorrow(worldId, mode) {
  let a, b;
  if (worldId >= 3 && Math.random() < 0.45) {
    a = randInt(12, 19);
    const ones = a % 10;
    b = randInt(1, Math.max(1, ones));
  } else {
    a = randInt(3, 10);
    b = randInt(1, a - 1);
  }
  const ans = a - b;
  return {
    id: makeId(),
    worldId,
    mode,
    mathType: 'sub_nob',
    type: 'simple',
    op: '−',
    a, b,
    label: `${a} − ${b} = ?`,
    answer: ans,
    hintText: `${a} こから ${b} こ とると、いくつ のこるかな？`,
    visualHint: { kind: 'dots_sub', a, b },
  };
}

/**
 * くり下がりありの ひきざん
 */
function genSubBorrow(worldId, mode) {
  const a = randInt(11, 18);
  const ones = a - 10;
  const b = randInt(ones + 1, 9);
  const ans = a - b;
  return {
    id: makeId(),
    worldId,
    mode,
    mathType: 'sub_borrow',
    type: 'simple',
    op: '−',
    a, b,
    label: `${a} − ${b} = ?`,
    answer: ans,
    hintText: `10 から ${b} を ひいて、ばらの ${ones} と あわせて みよう！`,
    visualHint: { kind: 'dots_sub_ten', a, b, ones },
  };
}

function genByType(type, worldId, mode) {
  switch (type) {
    case 'sakuranbo': return genSakuranbo(worldId, mode);
    case 'add_noc': return genAddNoCarry(worldId, mode);
    case 'add_carry': return genAddCarry(worldId, mode);
    case 'sub_nob': return genSubNoBorrow(worldId, mode);
    case 'sub_borrow': return genSubBorrow(worldId, mode);
    case 'mirror_mix':
      // ミラーワールド専用: くり上がりありのたし算 と くり下がりありのひき算 の両方！
      return Math.random() < 0.5 ? genAddCarry(worldId, mode) : genSubBorrow(worldId, mode);
    case 'mix':
    default:
      return genByType(pick(['sakuranbo', 'add_noc', 'add_carry', 'sub_nob', 'sub_borrow']), worldId, mode);
  }
}

/**
 * バトル問題を生成する
 * @param {number} worldId
 * @param {'normal'|'skill'} mode
 * @param {string} enemyMathType どうぶつの得意タイプ
 */
export function generateQuestion(worldId, mode = 'normal', enemyMathType = 'add_noc') {
  if (mode === 'skill') {
    // ミラーワールドのとくぎは「くりありたし・くりありひき」に集中！
    if (enemyMathType === 'mirror_mix') {
      return genByType(pick(['add_carry', 'sub_borrow']), worldId, 'skill');
    }
    // 通常ワールドのとくぎ: さくらんぼ・くり上がりたし算・くり下がりひき算の3種ミックス！
    const skillType = pick(['sakuranbo', 'add_carry', 'sub_borrow']);
    return genByType(skillType, worldId, 'skill');
  }
  return genByType(enemyMathType, worldId, 'normal');
}
