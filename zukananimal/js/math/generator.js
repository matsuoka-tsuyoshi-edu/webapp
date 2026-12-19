/**
 * generator.js — 小学1年生 算数問題ジェネレータ
 *
 * ワールドごとの出題範囲:
 *   World 1: くり上がり・くり下がりなしの たしざん・ひきざん（通常） / 少し大きめ（とくぎ）
 *   World 2: 10のまとまり・かずのぶんかい（例：9 は 3 と ◯）
 *   World 3: さくらんぼけいさん（くり上がりのある たしざん、ステップ式穴埋め）
 *   World 4: くり下がりのある ひきざん（通常: ひきざん / とくぎ: さくらんぼステップ）
 *   World 5: 全範囲ミックス（まとめ・そうふくしゅう）
 *
 * 各問題オブジェクト:
 * {
 *   id: string,
 *   worldId: number,
 *   mode: 'normal' | 'skill',
 *   type: 'simple' | 'decompose' | 'sakuranbo_add' | 'sakuranbo_sub',
 *   label: string,          // 記録用・表示用の式テキスト（例: "8 + 5 = ?"）
 *   promptHtml: string,     // 画面に表示するわかりやすい問題
 *   answer: number,         // 最終（または現在ステップの）答え
 *   steps?: Array<{ ... }>  // さくらんぼ計算などのステップ配列
 *   hintSteps: string[],    // 間違えた時に出す段階的ヒント
 *   visualHint?: object,    // 図解（ドット/さくらんぼ/10のかたまり）用データ
 * }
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
 * ワールド1: くり上がり・くり下がりなしの たしざん・ひきざん
 */
function genNoCarry(mode) {
  const isAdd = Math.random() < 0.55;
  if (isAdd) {
    let a, b;
    if (mode === 'skill') {
      // 少し大きめ（答え10以下、または 10+n / 12+3 などくり上がりなし）
      if (Math.random() < 0.5) {
        a = 10 + randInt(1, 7);
        b = randInt(1, 19 - a);
      } else {
        a = randInt(4, 9);
        b = randInt(1, 10 - a);
      }
    } else {
      a = randInt(1, 8);
      b = randInt(1, Math.min(9 - a, 8));
      if (a + b > 10) b = 10 - a;
    }
    const ans = a + b;
    return {
      id: makeId(),
      worldId: 1,
      mode,
      type: 'simple',
      op: '+',
      a, b,
      label: `${a} + ${b} = ?`,
      answer: ans,
      hintText: `${a} の つぎから、${b} こ かぞえて みよう！`,
      visualHint: { kind: 'dots_add', a, b },
    };
  } else {
    let a, b;
    if (mode === 'skill') {
      if (Math.random() < 0.5) {
        a = randInt(12, 19);
        const ones = a % 10;
        b = randInt(1, Math.max(1, ones));
      } else {
        a = randInt(7, 10);
        b = randInt(2, a - 1);
      }
    } else {
      a = randInt(3, 10);
      b = randInt(1, a - 1);
    }
    const ans = a - b;
    return {
      id: makeId(),
      worldId: 1,
      mode,
      type: 'simple',
      op: '-',
      a, b,
      label: `${a} - ${b} = ?`,
      answer: ans,
      hintText: `${a} こから ${b} こ とると、いくつ のこるかな？`,
      visualHint: { kind: 'dots_sub', a, b },
    };
  }
}

/**
 * ワールド2: 10のまとまり・かずのぶんかい（例: 9 は 3 と ◯）
 */
function genDecompose(mode) {
  if (mode === 'skill') {
    // 10といくつ / 10をつくる 3つのかず もふくむ
    const style = randInt(0, 2);
    if (style === 0) {
      // 10 は ◯ と b
      const b = randInt(1, 9);
      const ans = 10 - b;
      return {
        id: makeId(),
        worldId: 2,
        mode,
        type: 'decompose',
        total: 10,
        known: b,
        missingPos: 'left',
        label: `10 は ◯ と ${b}`,
        answer: ans,
        hintText: `10こ まるを ならべて、${b}こ を かくして みよう！`,
        visualHint: { kind: 'ten_frame', total: 10, filled: b },
      };
    } else if (style === 1) {
      // 10 と k で ◯
      const k = randInt(1, 9);
      const ans = 10 + k;
      return {
        id: makeId(),
        worldId: 2,
        mode,
        type: 'simple',
        op: '+',
        a: 10,
        b: k,
        label: `10 + ${k} = ?`,
        answer: ans,
        hintText: `10の まとまりが 1こ と、ばら が ${k}こ だね！`,
        visualHint: { kind: 'dots_add', a: 10, b: k },
      };
    } else {
      // n は a と ◯
      const total = randInt(6, 10);
      const known = randInt(1, total - 1);
      const ans = total - known;
      return {
        id: makeId(),
        worldId: 2,
        mode,
        type: 'decompose',
        total,
        known,
        missingPos: 'right',
        label: `${total} は ${known} と ◯`,
        answer: ans,
        hintText: `${total}こ を ${known}こ と のこり に わけて みよう！`,
        visualHint: { kind: 'ten_frame', total, filled: known },
      };
    }
  } else {
    // 基本: 10をつくる・6〜9をわける
    const total = Math.random() < 0.5 ? 10 : randInt(5, 9);
    const known = randInt(1, total - 1);
    const ans = total - known;
    return {
      id: makeId(),
      worldId: 2,
      mode,
      type: 'decompose',
      total,
      known,
      missingPos: 'right',
      label: `${total} は ${known} と ◯`,
      answer: ans,
      hintText: `${known} に いくつ たすと ${total} に なるかな？`,
      visualHint: { kind: 'ten_frame', total, filled: known },
    };
  }
}

/**
 * ワールド3: さくらんぼけいさん（くり上がりのある たしざん）
 */
function genCarryAdd(mode) {
  // a + b > 10, 1 <= a,b <= 9
  const a = randInt(5, 9);
  const minB = 11 - a;
  const b = randInt(minB, 9);
  const part1 = 10 - a; // a + part1 = 10
  const part2 = b - part1; // b = part1 + part2
  const sum = a + b;

  if (mode === 'skill') {
    // ステップ式さくらんぼ計算
    return {
      id: makeId(),
      worldId: 3,
      mode,
      type: 'sakuranbo_add',
      a, b, part1, part2,
      label: `${a} + ${b} = ?`,
      answer: sum,
      hintText: `${a} は あと ${part1} で 10に なるよ！ ${b} を ${part1} と ${part2} に わけよう！`,
      steps: [
        {
          prompt: `${a} と ◯ で 10！`,
          answer: part1,
          hint: `${a} に いくつ たすと 10 に なるかな？`,
          slot: 'part1',
        },
        {
          prompt: `${b} は ${part1} と ◯！`,
          answer: part2,
          hint: `${b} から ${part1} を とると、いくつ のこるかな？`,
          slot: 'part2',
        },
        {
          prompt: `10 と ${part2} で ◯！`,
          answer: sum,
          hint: `10 の まとまり と ${part2} を あわせて みよう！`,
          slot: 'sum',
        },
      ],
      visualHint: { kind: 'sakuranbo_add', a, b, part1, part2 },
    };
  } else {
    // 通常攻撃: 答えを直接入力（でも間違えたらさくらんぼ図解ヒントを表示！）
    return {
      id: makeId(),
      worldId: 3,
      mode,
      type: 'simple',
      op: '+',
      a, b,
      label: `${a} + ${b} = ?`,
      answer: sum,
      hintText: `さくらんぼで 10を つくろう！ ${b} を ${part1} と ${part2} に わけて、10 と ${part2} で？`,
      visualHint: { kind: 'sakuranbo_add', a, b, part1, part2 },
    };
  }
}

/**
 * ワールド4: くり下がりのある ひきざん（減加法）
 */
function genBorrowSub(mode) {
  // 11 <= a <= 18, b > a - 10, b <= 9
  const a = randInt(11, 18);
  const ones = a - 10;
  const b = randInt(ones + 1, 9);
  const remFromTen = 10 - b;
  const ans = a - b;

  if (mode === 'skill') {
    // ステップ式ひきざん（10からひいて、のこりをたす）
    return {
      id: makeId(),
      worldId: 4,
      mode,
      type: 'sakuranbo_sub',
      a, b, ones, remFromTen,
      label: `${a} - ${b} = ?`,
      answer: ans,
      hintText: `${a} を 10 と ${ones} に わけよう！ 10 - ${b} = ${remFromTen}、それに ${ones} を たすよ！`,
      steps: [
        {
          prompt: `10 - ${b} は ◯！`,
          answer: remFromTen,
          hint: `10 から ${b} を ひくと いくつかな？`,
          slot: 'rem',
        },
        {
          prompt: `${remFromTen} と ${ones} で ◯！`,
          answer: ans,
          hint: `${remFromTen} に のこりの ${ones} を たして みよう！`,
          slot: 'ans',
        },
      ],
      visualHint: { kind: 'sakuranbo_sub', a, b, ones, remFromTen },
    };
  } else {
    return {
      id: makeId(),
      worldId: 4,
      mode,
      type: 'simple',
      op: '-',
      a, b,
      label: `${a} - ${b} = ?`,
      answer: ans,
      hintText: `10から ${b} を ひくと ${remFromTen}。それに ${ones} を たすと？`,
      visualHint: { kind: 'sakuranbo_sub', a, b, ones, remFromTen },
    };
  }
}

/**
 * ワールドに応じた問題を生成する
 */
export function generateQuestion(worldId, mode = 'normal') {
  switch (worldId) {
    case 1:
      return genNoCarry(mode);
    case 2:
      return genDecompose(mode);
    case 3:
      return genCarryAdd(mode);
    case 4:
      return genBorrowSub(mode);
    case 5: {
      // 全範囲ミックス！
      const fn = pick([genNoCarry, genDecompose, genCarryAdd, genBorrowSub]);
      const q = fn(mode);
      q.worldId = 5;
      return q;
    }
    default:
      return genNoCarry(mode);
  }
}
