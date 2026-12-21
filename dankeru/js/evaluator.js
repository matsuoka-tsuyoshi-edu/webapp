/**
 * だんける (Dunkel) - チュートリアル正誤判定エンジン (Evaluator)
 *
 * - 現在のコードでの実行結果＋変数チェック
 * - ハードコーディング防止のための隠しテストケース（初期値の差し替え再実行）
 * - 全角/半角・空白ゆらぎを吸収した柔軟な出力判定
 */

import { tokenize } from './engine/lexer.js?v=20261221-03';
import { parse } from './engine/parser.js?v=20261221-03';
import { createInterpreter } from './engine/interpreter.js?v=20261221-03';
import { DnclError } from './engine/errors.js?v=20261221-03';

/**
 * 比較用に文字列の空白や全角記号をゆるやかに正規化する
 */
function normalizeText(str) {
  return String(str)
    .replace(/\u3000/g, ' ')
    .replace(/[！!]/g, '!')
    .replace(/[，、]/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactText(str) {
  return normalizeText(str).replace(/\s+/g, '');
}

/**
 * プログラムをヘッドレス実行する（チュートリアルでは新DNCL標準の0始まりで実行）
 */
export function runHeadless(code, options = {}) {
  const tokens = tokenize(code);
  const ast = parse(tokens);
  const gen = createInterpreter(ast, {
    indexBase: options.indexBase ?? 0,
    maxSteps: options.maxSteps ?? 10000,
  });

  let res = gen.next();
  let lastVal = res.value;
  while (!res.done) {
    lastVal = res.value;
    if (lastVal && lastVal.waitInput) {
      throw new DnclError(
        'チュートリアルの答え合わせでは「入力する()」は使えません。',
        lastVal.line || 1,
        'runtime'
      );
    }
    res = gen.next();
  }
  return res.value || lastVal;
}

function getVar(result, name) {
  const found = (result.variables || []).find((v) => v.name === name);
  return found ? found.rawValue : undefined;
}

/**
 * 指定変数の最初の代入行を差し替えたコードを生成する（隠しテスト用）
 */
function replaceVarAssignment(code, varName, newExpr) {
  const re = new RegExp(`^([ \\t　]*${varName}[ \\t　]*[=＝←]).*$`, 'm');
  if (!re.test(code)) return null;
  return code.replace(re, `$1 ${newExpr}`);
}

/**
 * コメントを除去した実コードに特定のキーワードが含まれるか確認
 */
function codeWithoutComments(code) {
  return code
    .split(/\r?\n/)
    .map((line) => line.replace(/#.*$/, ''))
    .join('\n');
}

/**
 * チュートリアル各章の正誤判定を行う
 * @param {string} chapterId
 * @param {string} code
 * @param {string} starterCode
 * @returns {{
 *   passed: boolean,
 *   reason: 'pass'|'empty'|'unchanged'|'error'|'mismatch'|'hidden_fail',
 *   message: string,
 *   hint?: string,
 *   error?: Error,
 *   output?: string[],
 *   variables?: Array,
 *   steps?: number
 * }}
 */
export function evaluateChapter(chapterId, code, starterCode) {
  if (!code || !code.trim()) {
    return {
      passed: false,
      reason: 'empty',
      message: 'プログラムが空です。コードを入力してから「✅ 答え合わせ」を押してね。',
    };
  }

  let primary;
  try {
    primary = runHeadless(code, { indexBase: 0 });
  } catch (err) {
    return {
      passed: false,
      reason: 'error',
      message: err.message,
      error: err,
    };
  }

  const output = primary.output || [];
  const variables = primary.variables || [];
  const steps = primary.steps || 0;
  const joinedOut = output.join('\n');
  const cleanCode = codeWithoutComments(code);

  // 未編集チェック（エラーにならず通過する章で、初期コードのまま提出した場合）
  if (code.trim() === (starterCode || '').trim()) {
    return {
      passed: false,
      reason: 'unchanged',
      message: 'まだ初期コードのままのようです！コメント（# ...）のところを書き足してみよう。',
      output,
      variables,
      steps,
    };
  }

  const fail = (message, reason = 'mismatch', hint = '') => ({
    passed: false,
    reason,
    message,
    hint,
    output,
    variables,
    steps,
  });

  const pass = (message = '正解！ミッションクリアです！') => ({
    passed: true,
    reason: 'pass',
    message,
    output,
    variables,
    steps,
  });

  switch (chapterId) {
    case 'ch01': {
      if (output.length < 2) {
        return fail('プログラムは動いたけれど、表示が1行しかないみたい！2行目に好きな食べ物を追加しよう。');
      }
      if (normalizeText(output[0]) !== normalizeText('こんにちは、だんける！')) {
        return fail('1行目のメッセージが「こんにちは、だんける！」と少し違うようです。見本を確認してみよう。');
      }
      if (!output[1].trim()) {
        return fail('2行目が空っぽです。好きな食べ物のメッセージを表示させてみよう！');
      }
      return pass();
    }

    case 'ch02': {
      const mikan = getVar(primary, 'みかん');
      const total = getVar(primary, '合計');
      if (mikan !== 320) {
        return fail('変数「みかん」の値が 320（80 * 4）になっていないみたい！2行目を確認しよう。');
      }
      if (total !== 680) {
        return fail('変数「合計」が 680 になっていません。「合計 = りんご + みかん」で計算しよう。');
      }
      if (!joinedOut.includes('680')) {
        return fail('計算は合っているけれど、画面に「680」が表示されていないようです。表示する(合計) を確認しよう。');
      }
      return pass();
    }

    case 'ch03': {
      const min = getVar(primary, '分');
      const sec = getVar(primary, '秒');
      if (!cleanCode.includes('÷') || !cleanCode.includes('%')) {
        return fail('整数の商「÷」と余り「%」の両方を使って計算してみよう！');
      }
      if (min !== 2 || sec !== 15) {
        return fail(`計算結果が違うようです（現在：分=${min ?? '未定義'}, 秒=${sec ?? '未定義'}）。135を60で割った商と余りを求めよう。`);
      }
      const compact = compactText(joinedOut);
      if (!compact.includes('2分15秒')) {
        return fail('変数「分」「秒」は合っていますが、出力が「2 分 15 秒」になるように表示してみよう。');
      }
      return pass();
    }

    case 'ch04': {
      if (!output.some((l) => compactText(l).includes('合格'))) {
        return fail('点数 = 85 のときに「合格！」と表示されていません。出力を見直してみよう。');
      }
      // 隠しテスト1: 点数 = 60 で「もう一歩！」が出ること
      const code60 = replaceVarAssignment(code, '点数', '60');
      if (!code60) {
        return fail('変数「点数 = ...」を使って条件分岐するように書いてください。', 'hidden_fail');
      }
      try {
        const res60 = runHeadless(code60, { indexBase: 0 });
        const out60 = compactText((res60.output || []).join('\n'));
        if (!out60.includes('もう一歩') || out60.includes('合格')) {
          return fail(
            '85点のときは合っていますが、点数を60点に変えたときに「もう一歩！」が出ないようです。「そうでなければ:」を確認しよう。',
            'hidden_fail'
          );
        }
        // 隠しテスト2: 境界値 点数 = 80 で「合格」が出ること
        const code80 = replaceVarAssignment(code, '点数', '80');
        const res80 = runHeadless(code80, { indexBase: 0 });
        if (!compactText((res80.output || []).join('\n')).includes('合格')) {
          return fail(
            '惜しい！「80点以上」なので、ちょうど80点のときも合格になるよう「>=」を使おう（> だと80点が含まれません）。',
            'hidden_fail'
          );
        }
      } catch (err) {
        return fail(`別の点数でテストしたところエラーが出ました：${err.message}`, 'hidden_fail');
      }
      return pass();
    }

    case 'ch05': {
      const compact = compactText(joinedOut);
      if (compact !== '合計は30です') {
        return fail('エラーは直りましたが、出力が「合計は 30 です」と違うようです。出力文を確認しよう。');
      }
      return pass();
    }

    case 'ch06': {
      if (!/繰り返す|くり返す|くりかえす/.test(cleanCode)) {
        return fail('「繰り返す:」のループ処理を使って計算してみよう！');
      }
      const total = getVar(primary, '合計');
      if (total !== 5050) {
        return fail(`変数「合計」が 5050 になっていません（現在：${total ?? '未定義'}）。「合計 = 合計 + i」を確認しよう。`);
      }
      if (!joinedOut.includes('5050')) {
        return fail('合計は5050になっていますが、画面に表示されていないようです。');
      }
      return pass();
    }

    case 'ch07': {
      if (!cleanCode.includes('の間繰り返す') && !cleanCode.includes('の間くり')) {
        return fail('「〜 の間繰り返す:」を使ってループを作ってみよう！');
      }
      const dice = getVar(primary, 'サイコロ');
      const count = getVar(primary, '回数');
      if (dice !== 6) {
        return fail(`終了時の「サイコロ」が 6 になっていません（現在：${dice}）。`);
      }
      if (typeof count !== 'number' || count < 1) {
        return fail('変数「回数」が 1 以上の数になっていません。「回数 = 回数 + 1」をループの中に入れよう。');
      }
      if (!joinedOut.includes(String(count)) || !joinedOut.includes('6')) {
        return fail('回数と「6」が出力に含まれるように表示してみよう。');
      }
      return pass();
    }

    case 'ch08': {
      const total = getVar(primary, '合計');
      const avg = getVar(primary, '平均');
      if (total !== 400 || avg !== 80) {
        return fail(`合計（400）や平均（80）が正しく計算できていません（現在：合計=${total}, 平均=${avg}）。`);
      }
      if (!joinedOut.includes('80')) {
        return fail('出力に平均点「80」が含まれていません。');
      }
      // 隠しテスト: 要素数が異なる配列 [100, 80, 60] でも動くか確認
      const codeHidden = replaceVarAssignment(code, '点数リスト', '[100, 80, 60]');
      if (!codeHidden) {
        return fail('配列「点数リスト」を使って計算してください。', 'hidden_fail');
      }
      try {
        const resHidden = runHeadless(codeHidden, { indexBase: 0 });
        if (getVar(resHidden, '合計') !== 240 || getVar(resHidden, '平均') !== 80) {
          return fail(
            'データの個数が変わったときに正しい答えになりません。「5」ではなく 長さ(点数リスト) を使っているか確認しよう。',
            'hidden_fail'
          );
        }
      } catch (err) {
        return fail(`別の配列データでテストしたところエラーが出ました：${err.message}`, 'hidden_fail');
      }
      return pass();
    }

    case 'ch09': {
      const maxVal = getVar(primary, '最大値');
      if (maxVal !== 95) {
        return fail(`変数「最大値」が 95 になっていません（現在：${maxVal ?? '未定義'}）。`);
      }
      if (!joinedOut.includes('95')) {
        return fail('出力に最大値「95」が含まれていません。');
      }
      // 隠しテスト1: 別の並び
      const codeH1 = replaceVarAssignment(code, 'データ', '[12, 77, 34, 99, 50]');
      if (!codeH1) {
        return fail('配列「データ」から探索するコードにしてください。', 'hidden_fail');
      }
      try {
        const resH1 = runHeadless(codeH1, { indexBase: 0 });
        if (getVar(resH1, '最大値') !== 99) {
          return fail(
            '現在のデータでは95になりましたが、別のデータ [12, 77, 34, 99, 50] でテストすると最大値(99)が見つかりませんでした。条件式を見直そう。',
            'hidden_fail'
          );
        }
        // 隠しテスト2: すべて負の数
        const codeH2 = replaceVarAssignment(code, 'データ', '[-10, -3, -25]');
        const resH2 = runHeadless(codeH2, { indexBase: 0 });
        if (getVar(resH2, '最大値') !== -3) {
          return fail(
            'マイナスの数だけの配列 [-10, -3, -25] でテストすると正しく動作しませんでした。初期値は 0 ではなく データ[0] を使おう。',
            'hidden_fail'
          );
        }
      } catch (err) {
        return fail(`別の配列データでテストしたところエラーが出ました：${err.message}`, 'hidden_fail');
      }
      return pass();
    }

    case 'ch10': {
      if (!cleanCode.includes('を返す')) {
        return fail('関数の中で計算結果を戻す「〜 を返す」を使ってください。');
      }
      const total = getVar(primary, '合計');
      if (total !== 935) {
        return fail(`変数「合計」が 935 になっていません（現在：${total ?? '未定義'}）。「結果 を返す」が書けているか確認しよう。`);
      }
      if (!joinedOut.includes('935')) {
        return fail('出力に「935」が含まれていません。');
      }
      // 隠しテスト: 税込計算(200) が 220 を返すこと
      try {
        const resHidden = runHeadless(`${code}\n__テスト結果 = 税込計算(200)`, { indexBase: 0 });
        if (getVar(resHidden, '__テスト結果') !== 220) {
          return fail('関数「税込計算(200)」の結果が 220 になりませんでした。関数の処理を見直してみよう。', 'hidden_fail');
        }
      } catch (err) {
        return fail(`関数「税込計算」の単体テストでエラーが出ました：${err.message}`, 'hidden_fail');
      }
      return pass();
    }

    default:
      return fail('不明な章IDです。');
  }
}
