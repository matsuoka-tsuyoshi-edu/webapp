/**
 * だんける (Dunkel) - 新DNCLインタプリタ (Generatorベース AST評価器)
 *
 * - Generator関数 (function*) により1行ずつのステップ実行と一括実行の両方に対応
 * - 配列・文字列の厳密な境界チェック（0始まり / 1始まり切り替え対応）
 * - 無限ループ保護（デフォルト上限 10,000ステップ）
 * - 小学校高学年向けのやさしい実行トレースメッセージを生成
 */

import { DnclError } from './errors.js?v=20261221-03';

const DEFAULT_MAX_STEPS = 10000;
const DEFAULT_MAX_CALL_DEPTH = 200;

class ReturnSignal {
  constructor(value) {
    this.value = value;
  }
}

class BreakSignal {}

class Environment {
  constructor(parent = null, isFunctionScope = false) {
    this.vars = new Map();
    this.parent = parent;
    this.isFunctionScope = isFunctionScope;
  }

  hasOwn(name) {
    return this.vars.has(name);
  }

  get(name) {
    if (this.vars.has(name)) {
      return this.vars.get(name);
    }
    if (this.parent) {
      return this.parent.get(name);
    }
    return undefined;
  }

  has(name) {
    if (this.vars.has(name)) return true;
    if (this.parent) return this.parent.has(name);
    return false;
  }

  set(name, value) {
    // すでに親スコープ（ただし関数境界を越えない、または配列・グローバル更新）にあるか確認
    if (this.vars.has(name)) {
      this.vars.set(name, value);
      return;
    }
    if (this.parent && !this.isFunctionScope && this.parent.has(name)) {
      this.parent.set(name, value);
      return;
    }
    this.vars.set(name, value);
  }
}

function formatNumber(n) {
  if (Object.is(n, -0)) return '0';
  if (!Number.isFinite(n)) return String(n);
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toPrecision(12)));
}

export function formatForOutput(val) {
  if (typeof val === 'number') return formatNumber(val);
  if (typeof val === 'string') return val;
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (Array.isArray(val)) {
    return `[${val.map((item) => formatForWatch(item)).join(', ')}]`;
  }
  return String(val);
}

export function formatForWatch(val) {
  if (typeof val === 'number') return formatNumber(val);
  if (typeof val === 'string') return `"${val}"`;
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (Array.isArray(val)) {
    return `[${val.map((item) => formatForWatch(item)).join(', ')}]`;
  }
  return String(val);
}

export function getTypeLabel(val) {
  if (typeof val === 'number') return '数値';
  if (typeof val === 'string') return '文字列';
  if (typeof val === 'boolean') return '真偽値';
  if (Array.isArray(val)) return '配列';
  return 'その他';
}

function deepCloneIfArray(val) {
  if (Array.isArray(val)) {
    return val.map(deepCloneIfArray);
  }
  return val;
}

function normalizeFullwidthNumberText(str) {
  return String(str)
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xff10 + 0x30))
    .replace(/[－−]/g, '-')
    .replace(/．/g, '.')
    .replace(/\u3000/g, ' ')
    .trim();
}

/**
 * 入力文字列を自動判定して数値または文字列へ変換する
 * - 通常数値（0, 14, -25, 3.14, 全角数値）は数値へ変換
 * - 007 や 090... など 0 から始まる複数桁の数字列や一般文字列は文字列として保持
 */
export function parseSmartInput(rawStr, mode = 'auto') {
  const s = rawStr === undefined || rawStr === null ? '' : String(rawStr);
  if (mode === '文字' || mode === 'string') {
    return s;
  }
  const norm = normalizeFullwidthNumberText(s);
  if (norm === '') {
    return mode === 'number' ? NaN : '';
  }
  if (mode === 'number') {
    const n = Number(norm);
    return Number.isFinite(n) ? n : NaN;
  }
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(norm)) {
    const n = Number(norm);
    if (Number.isFinite(n)) return n;
  }
  return s;
}

function valuesEqual(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!valuesEqual(a[i], b[i])) return false;
    }
    return true;
  }
  return a === b;
}

function getRootIdentName(node) {
  let cur = node;
  while (cur && cur.type === 'IndexExpr') {
    cur = cur.object;
  }
  return cur && cur.type === 'Identifier' ? cur.name : '配列';
}

/**
 * インタプリタのジェネレータを作成する
 * @param {object} ast
 * @param {{ indexBase?: 0|1, maxSteps?: number, maxCallDepth?: number }} [options]
 */
export function* createInterpreter(ast, options = {}) {
  const indexBase = options.indexBase === 1 ? 1 : 0;
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  const maxCallDepth = options.maxCallDepth ?? DEFAULT_MAX_CALL_DEPTH;
  const consumeKey = typeof options.consumeKey === 'function' ? options.consumeKey : () => '';
  const onKeyUsed = typeof options.onKeyUsed === 'function' ? options.onKeyUsed : () => {};
  const gfx = options.gfx || null;

  const globalEnv = new Environment(null, false);
  const functions = new Map();

  // 仮想テキストコンソール状態（位置指定・8色文字/背景・クリア対応）
  const screenGrid = [];
  let consoleBg = 0; // 0:黒 .. 7:白
  let fgColor = 7;   // 7:白 (デフォルト)
  let textBgColor = null; // null の場合はコンソール背景色を継承
  let cursorRow = 0;
  let cursorCol = 0;
  let lastPrintedText = null;
  let lastInputNarration = null;

  let steps = 0;
  let consecutiveSteps = 0;
  let callDepth = 0;
  let lastLine = 1;

  function writeConsoleText(text) {
    const parts = String(text).split('\n');
    for (let p = 0; p < parts.length; p++) {
      if (p > 0) {
        cursorRow += 1;
        cursorCol = 0;
      }
      if (!screenGrid[cursorRow]) {
        screenGrid[cursorRow] = [];
      }
      const row = screenGrid[cursorRow];
      while (row.length < cursorCol) {
        row.push({ ch: ' ', fg: fgColor, bg: null });
      }
      const chars = Array.from(parts[p]);
      for (const ch of chars) {
        row[cursorCol] = { ch, fg: fgColor, bg: textBgColor };
        cursorCol += 1;
      }
    }
    cursorRow += 1;
    cursorCol = 0;
    lastPrintedText = text;
  }

  function getPlainOutput() {
    if (screenGrid.length === 0) return [];
    const lines = [];
    for (let r = 0; r < screenGrid.length; r++) {
      const row = screenGrid[r];
      if (!row || row.length === 0) {
        lines.push('');
      } else {
        lines.push(row.map((cell) => cell.ch).join('').replace(/\s+$/, ''));
      }
    }
    return lines;
  }

  function getRichLines() {
    if (screenGrid.length === 0) return [];
    const rich = [];
    for (let r = 0; r < screenGrid.length; r++) {
      const row = screenGrid[r];
      if (!row || row.length === 0) {
        rich.push([]);
        continue;
      }
      const segs = [];
      let curFg = row[0].fg;
      let curBg = row[0].bg;
      let curText = row[0].ch;
      for (let c = 1; c < row.length; c++) {
        const cell = row[c];
        if (cell.fg === curFg && cell.bg === curBg) {
          curText += cell.ch;
        } else {
          segs.push({ text: curText, fg: curFg, bg: curBg });
          curFg = cell.fg;
          curBg = cell.bg;
          curText = cell.ch;
        }
      }
      segs.push({ text: curText, fg: curFg, bg: curBg });
      rich.push(segs);
    }
    return rich;
  }

  // トップレベルの関数定義を事前登録（呼び出し順を問わないようにする）
  for (const stmt of ast.body) {
    if (stmt.type === 'FuncDef') {
      functions.set(stmt.name, stmt);
    }
  }

  function countStep(line) {
    lastLine = line || lastLine;
    steps += 1;
    consecutiveSteps += 1;
    if (consecutiveSteps > maxSteps) {
      throw new DnclError(
        `くり返しが ${maxSteps.toLocaleString()} 回を超えて停止しました（無限ループの可能性があります）。`,
        lastLine,
        'limit',
        'カウンタを増減させる処理や、繰り返しの終了条件を見直してください。'
      );
    }
  }

  function buildWatchList(activeEnv, changedSet) {
    const entries = [];
    const seen = new Set();

    // ローカル変数がグローバルと別にある場合は先に表示
    if (activeEnv !== globalEnv) {
      for (const [name, val] of activeEnv.vars.entries()) {
        seen.add(name);
        entries.push({
          name,
          scope: '関数の中',
          rawValue: val,
          displayValue: formatForWatch(val),
          typeLabel: getTypeLabel(val),
          isChanged: changedSet.has(name),
        });
      }
    }

    for (const [name, val] of globalEnv.vars.entries()) {
      const labelName = seen.has(name) ? `${name} (全体)` : name;
      entries.push({
        name: labelName,
        scope: '全体',
        rawValue: val,
        displayValue: formatForWatch(val),
        typeLabel: getTypeLabel(val),
        isChanged: !seen.has(name) && changedSet.has(name),
      });
    }
    return entries;
  }

  function makeStepPayload(line, action, narration, activeEnv, changedVars = [], newOutputLine = null) {
    const changedSet = new Set(changedVars);
    return {
      done: false,
      line,
      action,
      narration,
      output: getPlainOutput(),
      richLines: getRichLines(),
      consoleBg,
      newOutputLine,
      changedVars,
      variables: buildWatchList(activeEnv, changedSet),
      steps,
    };
  }

  function ensureIntInRange(val, min, max, line, label) {
    if (typeof val !== 'number' || !Number.isInteger(val) || val < min || val > max) {
      throw new DnclError(
        `${line}行目：${label}は ${min} 〜 ${max} の整数で指定してください。`,
        line,
        'runtime'
      );
    }
    return val;
  }

  function ensureColorCode(val, line) {
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 7) {
      throw new DnclError(
        `${line}行目：色の番号は 0〜7 の整数で指定してください（0:黒 1:青 2:赤 3:紫 4:緑 5:水色 6:黄 7:白）。`,
        line,
        'runtime'
      );
    }
    return val;
  }

  function ensureNumber(val, line, opName) {
    if (typeof val !== 'number' || Number.isNaN(val)) {
      throw new DnclError(
        `${line}行目：「${opName}」は数値にのみ使用できます。`,
        line,
        'runtime',
        '文字列や配列が混ざっていないか、変数の型を確認してください。'
      );
    }
    return val;
  }

  function resolveIndex(target, targetName, rawIdx, line) {
    if (typeof rawIdx !== 'number' || !Number.isInteger(rawIdx)) {
      throw new DnclError(
        `${line}行目：「[ ]」の中の添字（インデックス）は整数で指定してください。`,
        line,
        'runtime'
      );
    }
    const jsIdx = rawIdx - indexBase;
    if (jsIdx < 0 || jsIdx >= target.length) {
      if (target.length === 0) {
        throw new DnclError(
          `${line}行目：「${targetName}」は空（要素数 0）のため、${rawIdx}番目は参照できません。`,
          line,
          'runtime',
          '先に要素を追加してからアクセスしてください。'
        );
      }
      const minIdx = indexBase;
      const maxIdx = indexBase + target.length - 1;
      throw new DnclError(
        `${line}行目：「${targetName}」には ${target.length} 個しか要素がありません（${minIdx}番目〜${maxIdx}番目）。${rawIdx}番目は範囲外です。`,
        line,
        'runtime',
        `「${targetName}[添字]」の添字が ${minIdx} 〜 ${maxIdx} の範囲に収まるように見直してください。`
      );
    }
    return jsIdx;
  }

  function* evalExpr(node, env) {
    switch (node.type) {
      case 'NumberLiteral':
      case 'StringLiteral':
      case 'BooleanLiteral':
        return node.value;

      case 'ArrayLiteral': {
        const arr = [];
        for (const el of node.elements) {
          arr.push(yield* evalExpr(el, env));
        }
        return arr;
      }

      case 'Identifier': {
        if (node.name === 'キー入力' && !env.has('キー入力')) {
          onKeyUsed();
          const k = consumeKey() || '';
          if (k !== '') consecutiveSteps = 0;
          return k;
        }
        if (!env.has(node.name)) {
          throw new DnclError(
            `${node.line}行目：変数「${node.name}」はまだ定義されていません。`,
            node.line,
            'runtime',
            `使う前に「${node.name} = ...」で値を代入するか、変数名のスペルを確認してください。`
          );
        }
        return env.get(node.name);
      }

      case 'IndexExpr': {
        const target = yield* evalExpr(node.object, env);
        const rawIdx = yield* evalExpr(node.index, env);
        const targetName = getRootIdentName(node.object);

        if (Array.isArray(target)) {
          const jsIdx = resolveIndex(target, targetName, rawIdx, node.line);
          return target[jsIdx];
        }
        if (typeof target === 'string') {
          const chars = Array.from(target);
          const jsIdx = resolveIndex(chars, targetName, rawIdx, node.line);
          return chars[jsIdx];
        }
        throw new DnclError(
          `${node.line}行目：「${targetName}」は配列または文字列ではないため「[ ]」で参照できません。`,
          node.line,
          'runtime'
        );
      }

      case 'UnaryExpr': {
        const val = yield* evalExpr(node.argument, env);
        if (node.op === '-') {
          return -ensureNumber(val, node.line, '-');
        }
        if (node.op === '+') {
          return +ensureNumber(val, node.line, '+');
        }
        if (node.op === 'not') {
          return !Boolean(val);
        }
        throw new DnclError(`${node.line}行目：未対応の演算子「${node.op}」です。`, node.line, 'runtime');
      }

      case 'BinaryExpr': {
        if (node.op === 'and') {
          const left = yield* evalExpr(node.left, env);
          if (!Boolean(left)) return false;
          const right = yield* evalExpr(node.right, env);
          return Boolean(right);
        }
        if (node.op === 'or') {
          const left = yield* evalExpr(node.left, env);
          if (Boolean(left)) return true;
          const right = yield* evalExpr(node.right, env);
          return Boolean(right);
        }

        const left = yield* evalExpr(node.left, env);
        const right = yield* evalExpr(node.right, env);

        switch (node.op) {
          case '+':
            if (typeof left === 'string' || typeof right === 'string') {
              return formatForOutput(left) + formatForOutput(right);
            }
            if (Array.isArray(left) && Array.isArray(right)) {
              return [...left, ...right];
            }
            return ensureNumber(left, node.line, '+') + ensureNumber(right, node.line, '+');

          case '-':
            return ensureNumber(left, node.line, '-') - ensureNumber(right, node.line, '-');

          case '*':
            // 配列の繰り返し生成 [0] * 5 をサポート
            if (Array.isArray(left) && typeof right === 'number') {
              const count = Math.trunc(right);
              if (count < 0 || !Number.isInteger(right)) {
                throw new DnclError(
                  `${node.line}行目：配列の繰り返し数は 0 以上の整数で指定してください。`,
                  node.line,
                  'runtime'
                );
              }
              if (count > 5000) {
                throw new DnclError(
                  `${node.line}行目：配列の要素数が大きすぎます（上限 5,000 個）。`,
                  node.line,
                  'limit'
                );
              }
              const res = [];
              for (let i = 0; i < count; i++) {
                for (const item of left) {
                  res.push(deepCloneIfArray(item));
                }
              }
              return res;
            }
            if (typeof left === 'string' && typeof right === 'number') {
              const count = Math.max(0, Math.trunc(right));
              return left.repeat(count);
            }
            return ensureNumber(left, node.line, '*') * ensureNumber(right, node.line, '*');

          case '/': {
            const a = ensureNumber(left, node.line, '/');
            const b = ensureNumber(right, node.line, '/');
            if (b === 0) {
              throw new DnclError(
                `${node.line}行目：0 で割り算することはできません。`,
                node.line,
                'runtime',
                '割る数が 0 になっていないか確認してください。'
              );
            }
            return a / b;
          }

          case '÷': {
            const a = ensureNumber(left, node.line, '÷');
            const b = ensureNumber(right, node.line, '÷');
            if (b === 0) {
              throw new DnclError(
                `${node.line}行目：0 で割り算することはできません。`,
                node.line,
                'runtime',
                '割る数が 0 になっていないか確認してください。'
              );
            }
            return Math.floor(a / b);
          }

          case '%': {
            const a = ensureNumber(left, node.line, '%');
            const b = ensureNumber(right, node.line, '%');
            if (b === 0) {
              throw new DnclError(
                `${node.line}行目：0 で割った余りは計算できません。`,
                node.line,
                'runtime'
              );
            }
            // Python / 新DNCL互換の剰余
            return ((a % b) + b) % b;
          }

          case '**': {
            const a = ensureNumber(left, node.line, '**');
            const b = ensureNumber(right, node.line, '**');
            return a ** b;
          }

          case '==':
            return valuesEqual(left, right);
          case '!=':
            return !valuesEqual(left, right);
          case '<':
            return compareValues(left, right, '<', node.line);
          case '<=':
            return compareValues(left, right, '<=', node.line);
          case '>':
            return compareValues(left, right, '>', node.line);
          case '>=':
            return compareValues(left, right, '>=', node.line);

          default:
            throw new DnclError(
              `${node.line}行目：未対応の演算「${node.op}」です。`,
              node.line,
              'runtime'
            );
        }
      }

      case 'ChainedCompare': {
        let prev = yield* evalExpr(node.exprs[0], env);
        for (let i = 0; i < node.ops.length; i++) {
          const next = yield* evalExpr(node.exprs[i + 1], env);
          if (!compareValues(prev, next, node.ops[i], node.line)) {
            return false;
          }
          prev = next;
        }
        return true;
      }

      case 'CallExpr':
        return yield* evalCall(node, env);

      default:
        throw new DnclError(
          `${node.line}行目：実行できない命令（${node.type}）です。`,
          node.line,
          'runtime'
        );
    }
  }

  function compareValues(a, b, op, line) {
    if (op === '==') return valuesEqual(a, b);
    if (op === '!=') return !valuesEqual(a, b);

    if (typeof a !== typeof b || (typeof a !== 'number' && typeof a !== 'string')) {
      throw new DnclError(
        `${line}行目：異なるデータ型（${getTypeLabel(a)} と ${getTypeLabel(b)}）の大小は比較できません。`,
        line,
        'runtime'
      );
    }
    if (op === '<') return a < b;
    if (op === '<=') return a <= b;
    if (op === '>') return a > b;
    if (op === '>=') return a >= b;
    return false;
  }

  function* evalCall(node, env) {
    const name = node.callee;

    // 入力する(...) は変数参照（左辺）を受け取る可能性があるため引数評価より先に処理
    if (name === '入力する') {
      if (node.args.length > 2) {
        throw new DnclError(
          `${node.line}行目：「入力する」の引数は2つまでです（例：入力する(変数) または 入力する(変数, "文字")）。`,
          node.line,
          'runtime'
        );
      }

      let mode = 'auto';
      let promptText = '';
      const firstArg = node.args[0];

      if (node.args.length === 2) {
        const secondVal = yield* evalExpr(node.args[1], env);
        if (secondVal === '文字' || secondVal === '数値' || secondVal === '自動') {
          mode = secondVal === '自動' ? 'auto' : secondVal === '数値' ? 'number' : '文字';
        } else {
          promptText = formatForOutput(secondVal);
        }
      }

      if (!firstArg || firstArg.type === 'StringLiteral') {
        if (firstArg && firstArg.type === 'StringLiteral') {
          promptText = firstArg.value;
        }
        const payload = makeStepPayload(
          node.line,
          'wait_input',
          promptText ? `${promptText}（入力待ち）` : '入力を待っています...',
          env
        );
        payload.waitInput = {
          prompt: promptText || '値を入力して「送信」を押してください',
          mode,
          varName: null,
        };
        const rawVal = yield payload;
        consecutiveSteps = 0;
        const val = parseSmartInput(rawVal, mode);
        if (mode === 'number' && Number.isNaN(val)) {
          throw new DnclError(
            `${node.line}行目：「${rawVal}」は数値として読み取れませんでした。`,
            node.line,
            'runtime'
          );
        }
        lastInputNarration = `${formatForWatch(val)} を入力しました。`;
        return val;
      }

      if (firstArg.type === 'Identifier' || firstArg.type === 'IndexExpr') {
        const targetName =
          firstArg.type === 'Identifier' ? firstArg.name : getRootIdentName(firstArg);
        const payload = makeStepPayload(
          node.line,
          'wait_input',
          `「${targetName}」への入力を待っています...`,
          env
        );
        payload.waitInput = {
          prompt: promptText || `「${targetName}」に入れる値を入力してください`,
          mode,
          varName: targetName,
        };
        const rawVal = yield payload;
        consecutiveSteps = 0;
        const val = parseSmartInput(rawVal, mode);
        if (mode === 'number' && Number.isNaN(val)) {
          throw new DnclError(
            `${node.line}行目：「${rawVal}」は数値として読み取れませんでした。`,
            node.line,
            'runtime'
          );
        }

        if (firstArg.type === 'Identifier') {
          env.set(firstArg.name, val);
        } else {
          const targetObj = yield* evalExpr(firstArg.object, env);
          const rawIdx = yield* evalExpr(firstArg.index, env);
          if (!Array.isArray(targetObj)) {
            throw new DnclError(
              `${node.line}行目：「${targetName}」は配列ではないため要素に代入できません。`,
              node.line,
              'runtime'
            );
          }
          const jsIdx = resolveIndex(targetObj, targetName, rawIdx, node.line);
          targetObj[jsIdx] = val;
        }
        lastInputNarration = `「${targetName}」に ${formatForWatch(val)} を入力しました。`;
        return val;
      }

      throw new DnclError(
        `${node.line}行目：「入力する( )」には変数名またはメッセージを指定してください。`,
        node.line,
        'runtime'
      );
    }

    const args = [];
    for (const argExpr of node.args) {
      args.push(yield* evalExpr(argExpr, env));
    }

    // 組込み関数
    if (name === '表示する') {
      const lineText = args.map((a) => formatForOutput(a)).join(' ');
      writeConsoleText(lineText);
      return null;
    }

    if (name === 'コンソールを消去する') {
      if (args.length !== 0) {
        throw new DnclError(
          `${node.line}行目：「コンソールを消去する()」に引数は不要です。`,
          node.line,
          'runtime'
        );
      }
      screenGrid.length = 0;
      cursorRow = 0;
      cursorCol = 0;
      return null;
    }

    if (name === '行桁を指定する') {
      if (args.length !== 2) {
        throw new DnclError(
          `${node.line}行目：「行桁を指定する(行, 桁)」には 行 と 桁 の2つの数値を指定してください。`,
          node.line,
          'runtime'
        );
      }
      cursorRow = ensureIntInRange(args[0], 0, 100, node.line, '行番号');
      cursorCol = ensureIntInRange(args[1], 0, 200, node.line, '桁番号');
      return null;
    }

    if (name === 'コンソールの背景') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「コンソールの背景(色)」には 0〜7 の色番号を1つ指定してください。`,
          node.line,
          'runtime'
        );
      }
      consoleBg = ensureColorCode(args[0], node.line);
      return null;
    }

    if (name === '文字の色') {
      if (args.length < 1 || args.length > 2) {
        throw new DnclError(
          `${node.line}行目：「文字の色(文字色[, 背景色])」には 0〜7 の色番号を1つまたは2つ指定してください。`,
          node.line,
          'runtime'
        );
      }
      fgColor = ensureColorCode(args[0], node.line);
      textBgColor = args.length === 2 ? ensureColorCode(args[1], node.line) : null;
      return null;
    }

    if (name === '文字数') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「文字数( )」の引数は1つだけ指定してください。`,
          node.line,
          'runtime'
        );
      }
      const target = args[0];
      if (typeof target === 'string') return Array.from(target).length;
      if (Array.isArray(target)) {
        throw new DnclError(
          `${node.line}行目：配列の要素数を調べるときは「長さ( )」または「要素数( )」を使ってください。`,
          node.line,
          'runtime'
        );
      }
      throw new DnclError(
        `${node.line}行目：「文字数( )」には文字列を指定してください。`,
        node.line,
        'runtime'
      );
    }

    if (name === '左から取り出す' || name === '右から取り出す') {
      if (args.length !== 2) {
        throw new DnclError(
          `${node.line}行目：「${name}(文字列, 文字数)」には2つの引数を指定してください。`,
          node.line,
          'runtime'
        );
      }
      if (typeof args[0] !== 'string') {
        throw new DnclError(
          `${node.line}行目：「${name}」の1つ目の引数には文字列を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const count = ensureIntInRange(args[1], 0, 100000, node.line, '文字数');
      const chars = Array.from(args[0]);
      if (name === '左から取り出す') {
        return chars.slice(0, count).join('');
      }
      return count === 0 ? '' : chars.slice(-count).join('');
    }

    if (name === '取り出す') {
      if (args.length !== 3) {
        throw new DnclError(
          `${node.line}行目：「取り出す(文字列, 開始位置, 文字数)」には3つの引数を指定してください。`,
          node.line,
          'runtime'
        );
      }
      if (typeof args[0] !== 'string') {
        throw new DnclError(
          `${node.line}行目：「取り出す」の1つ目の引数には文字列を指定してください。`,
          node.line,
          'runtime'
        );
      }
      if (typeof args[1] !== 'number' || !Number.isInteger(args[1])) {
        throw new DnclError(
          `${node.line}行目：「取り出す」の開始位置は整数で指定してください。`,
          node.line,
          'runtime'
        );
      }
      const startIdx = args[1] - indexBase;
      if (startIdx < 0) {
        throw new DnclError(
          `${node.line}行目：「取り出す」の開始位置は ${indexBase} 以上で指定してください（現在：${args[1]}）。`,
          node.line,
          'runtime'
        );
      }
      const count = ensureIntInRange(args[2], 0, 100000, node.line, '文字数');
      const chars = Array.from(args[0]);
      return chars.slice(startIdx, startIdx + count).join('');
    }

    if (name === '長さ' || name === '要素数') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「${name}( )」の引数は1つだけ指定してください。`,
          node.line,
          'runtime'
        );
      }
      const target = args[0];
      if (Array.isArray(target)) return target.length;
      if (typeof target === 'string') return Array.from(target).length;
      throw new DnclError(
        `${node.line}行目：「${name}( )」は配列または文字列の長さを調べる関数です。`,
        node.line,
        'runtime'
      );
    }

    if (name === '整数') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「整数( )」の引数は1つだけ指定してください。`,
          node.line,
          'runtime'
        );
      }
      const v = args[0];
      if (typeof v === 'number') return Math.trunc(v);
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'string') {
        const norm = normalizeFullwidthNumberText(v);
        if (norm !== '' && !Number.isNaN(Number(norm))) {
          return Math.trunc(Number(norm));
        }
      }
      throw new DnclError(
        `${node.line}行目：「${v}」は整数に変換できません。`,
        node.line,
        'runtime'
      );
    }

    if (name === '実数' || name === '数字' || name === '数値') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「${name}( )」の引数は1つだけ指定してください。`,
          node.line,
          'runtime'
        );
      }
      const v = args[0];
      if (typeof v === 'number') return v;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'string') {
        const norm = normalizeFullwidthNumberText(v);
        if (norm !== '' && !Number.isNaN(Number(norm)) && Number.isFinite(Number(norm))) {
          return Number(norm);
        }
      }
      throw new DnclError(
        `${node.line}行目：「${v}」は数値に変換できません。`,
        node.line,
        'runtime'
      );
    }

    if (name === '文字列' || name === '文字') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「${name}( )」の引数は1つだけ指定してください。`,
          node.line,
          'runtime'
        );
      }
      return formatForOutput(args[0]);
    }

    if (name === 'キー入力') {
      if (args.length !== 0) {
        throw new DnclError(
          `${node.line}行目：「キー入力()」に引数は不要です。`,
          node.line,
          'runtime'
        );
      }
      onKeyUsed();
      const k = consumeKey() || '';
      if (k !== '') consecutiveSteps = 0;
      return k;
    }

    if (name === '待つ') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「待つ(ミリ秒)」には待つ時間（例：1000 で1秒）を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const ms = ensureIntInRange(args[0], 0, 60000, node.line, '待ち時間(ミリ秒)');
      const payload = makeStepPayload(node.line, 'wait_ms', `${ms} ミリ秒待っています...`, env);
      payload.waitMs = ms;
      yield payload;
      consecutiveSteps = 0;
      return null;
    }

    if (name === '乱数') {
      if (args.length !== 0) {
        throw new DnclError(
          `${node.line}行目：「乱数()」に引数は不要です（0以上1未満の乱数を返します）。`,
          node.line,
          'runtime',
          '1〜6のサイコロを作る場合は「整数(乱数() * 6) + 1」と書きます。'
        );
      }
      return Math.random();
    }

    // ---- グラフィック & スプライト拡張命令 ----
    const ensureGfx = () => {
      if (!gfx) {
        throw new DnclError(
          `${node.line}行目：グラフィック機能はこの実行環境では利用できません。`,
          node.line,
          'runtime'
        );
      }
      return gfx;
    };

    const ensureGfxColor = (val) => {
      if (val === undefined) return undefined;
      if (typeof val === 'number') {
        return ensureColorCode(val, node.line);
      }
      if (typeof val === 'string' && val.trim() !== '') {
        return val.trim();
      }
      throw new DnclError(
        `${node.line}行目：色は 0〜7 の番号または色名（例："#ff0000"）で指定してください。`,
        node.line,
        'runtime'
      );
    };

    if (name === 'グラフィックを消去する') {
      ensureGfx().clear(args.length >= 1 ? ensureGfxColor(args[0]) : 0);
      return null;
    }

    if (name === 'グラフィックの背景') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「グラフィックの背景(色)」には色（0〜7または色名）を1つ指定してください。`,
          node.line,
          'runtime'
        );
      }
      ensureGfx().setBackground(ensureGfxColor(args[0]));
      return null;
    }

    if (name === '描画の色') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「描画の色(色)」には色（0〜7または色名）を1つ指定してください。`,
          node.line,
          'runtime'
        );
      }
      ensureGfx().setDrawColor(ensureGfxColor(args[0]));
      return null;
    }

    if (name === '点を描く') {
      if (args.length < 2 || args.length > 3) {
        throw new DnclError(
          `${node.line}行目：「点を描く(x, y[, 色])」の引数が正しくありません。`,
          node.line,
          'runtime'
        );
      }
      ensureGfx().drawPixel(
        ensureNumber(args[0], node.line, 'x'),
        ensureNumber(args[1], node.line, 'y'),
        args.length === 3 ? ensureGfxColor(args[2]) : undefined
      );
      return null;
    }

    if (name === '線を描く') {
      if (args.length < 4 || args.length > 6) {
        throw new DnclError(
          `${node.line}行目：「線を描く(x1, y1, x2, y2[, 色[, 太さ]])」には4〜6個の引数を指定してください。`,
          node.line,
          'runtime'
        );
      }
      ensureGfx().drawLine(
        ensureNumber(args[0], node.line, 'x1'),
        ensureNumber(args[1], node.line, 'y1'),
        ensureNumber(args[2], node.line, 'x2'),
        ensureNumber(args[3], node.line, 'y2'),
        args.length >= 5 ? ensureGfxColor(args[4]) : undefined,
        args.length === 6 ? ensureNumber(args[5], node.line, '太さ') : 2
      );
      return null;
    }

    if (name === '四角を描く' || name === '四角を塗る') {
      if (args.length < 4 || args.length > 6) {
        throw new DnclError(
          `${node.line}行目：「${name}(x, y, 幅, 高さ[, 色])」には4〜5個の引数を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const filled = name === '四角を塗る' ? true : Boolean(args[5]);
      ensureGfx().drawRect(
        ensureNumber(args[0], node.line, 'x'),
        ensureNumber(args[1], node.line, 'y'),
        ensureNumber(args[2], node.line, '幅'),
        ensureNumber(args[3], node.line, '高さ'),
        args.length >= 5 ? ensureGfxColor(args[4]) : undefined,
        filled
      );
      return null;
    }

    if (name === '丸を描く' || name === '丸を塗る') {
      if (args.length < 3 || args.length > 5) {
        throw new DnclError(
          `${node.line}行目：「${name}(x, y, 半径[, 色])」には3〜4個の引数を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const filled = name === '丸を塗る' ? true : Boolean(args[4]);
      ensureGfx().drawCircle(
        ensureNumber(args[0], node.line, 'x'),
        ensureNumber(args[1], node.line, 'y'),
        ensureNumber(args[2], node.line, '半径'),
        args.length >= 4 ? ensureGfxColor(args[3]) : undefined,
        filled
      );
      return null;
    }

    if (name === '塗りつぶす') {
      if (args.length < 2 || args.length > 3) {
        throw new DnclError(
          `${node.line}行目：「塗りつぶす(x, y[, 色])」には座標(x, y)を指定してください。`,
          node.line,
          'runtime'
        );
      }
      ensureGfx().floodFill(
        ensureNumber(args[0], node.line, 'x'),
        ensureNumber(args[1], node.line, 'y'),
        args.length === 3 ? ensureGfxColor(args[2]) : undefined
      );
      return null;
    }

    if (name === 'グラフィック文字') {
      if (args.length < 3 || args.length > 5) {
        throw new DnclError(
          `${node.line}行目：「グラフィック文字(x, y, 文字[, 色[, サイズ]])」を指定してください。`,
          node.line,
          'runtime'
        );
      }
      ensureGfx().drawText(
        ensureNumber(args[0], node.line, 'x'),
        ensureNumber(args[1], node.line, 'y'),
        formatForOutput(args[2]),
        args.length >= 4 ? ensureGfxColor(args[3]) : undefined,
        args.length === 5 ? ensureNumber(args[4], node.line, 'サイズ') : 18
      );
      return null;
    }

    if (name === '画像を読む') {
      if (args.length !== 2) {
        throw new DnclError(
          `${node.line}行目：「画像を読む(番号, "画像名")」には番号と画像名を指定してください。`,
          node.line,
          'runtime',
          '例：画像を読む(0, "dunkel")（ほし, ボール, ロケット, ハート, コイン, おばけ, りんご 等が使えます）'
        );
      }
      const slot = ensureIntInRange(args[0], 0, 31, node.line, '画像番号');
      const ok = ensureGfx().loadImageSlot(slot, String(args[1]));
      if (!ok) {
        throw new DnclError(
          `${node.line}行目：画像「${args[1]}」が見つかりません。`,
          node.line,
          'runtime',
          '内蔵画像（dunkel, ほし, ボール, ロケット, ハート, コイン, おばけ, りんご）または「🖼️ 画像」から読み込んだ名前を指定してください。'
        );
      }
      return null;
    }

    if (name === '画像を表示') {
      if (args.length < 3 || args.length > 5) {
        throw new DnclError(
          `${node.line}行目：「画像を表示(画像番号または名前, x, y[, 幅, 高さ])」を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const ok = ensureGfx().drawImageSlot(
        args[0],
        ensureNumber(args[1], node.line, 'x'),
        ensureNumber(args[2], node.line, 'y'),
        args.length >= 4 ? ensureNumber(args[3], node.line, '幅') : null,
        args.length === 5 ? ensureNumber(args[4], node.line, '高さ') : null
      );
      if (!ok) {
        throw new DnclError(
          `${node.line}行目：指定された画像（${args[0]}）はまだ読み込まれていません。`,
          node.line,
          'runtime'
        );
      }
      return null;
    }

    if (name === 'スプライト作成') {
      if (args.length < 2 || args.length > 4) {
        throw new DnclError(
          `${node.line}行目：「スプライト作成(番号, 画像番号または名前[, 幅, 高さ])」を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const sid = ensureIntInRange(args[0], 0, 31, node.line, 'スプライト番号');
      const w = args.length >= 3 ? ensureNumber(args[2], node.line, '幅') : 48;
      const h = args.length === 4 ? ensureNumber(args[3], node.line, '高さ') : 48;
      const ok = ensureGfx().createSprite(sid, args[1], w, h);
      if (!ok) {
        throw new DnclError(
          `${node.line}行目：スプライトに使う画像（${args[1]}）が見つかりません。`,
          node.line,
          'runtime'
        );
      }
      return null;
    }

    if (name === 'スプライト移動') {
      if (args.length !== 3) {
        throw new DnclError(
          `${node.line}行目：「スプライト移動(番号, x, y)」を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const sid = ensureIntInRange(args[0], 0, 31, node.line, 'スプライト番号');
      const ok = ensureGfx().moveSprite(
        sid,
        ensureNumber(args[1], node.line, 'x'),
        ensureNumber(args[2], node.line, 'y')
      );
      if (!ok) {
        throw new DnclError(
          `${node.line}行目：スプライト ${sid} 番はまだ作られていません。先に「スプライト作成」を呼んでください。`,
          node.line,
          'runtime'
        );
      }
      return null;
    }

    if (name === 'スプライトサイズ') {
      if (args.length !== 3) {
        throw new DnclError(
          `${node.line}行目：「スプライトサイズ(番号, 幅, 高さ)」を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const sid = ensureIntInRange(args[0], 0, 31, node.line, 'スプライト番号');
      const ok = ensureGfx().resizeSprite(
        sid,
        ensureNumber(args[1], node.line, '幅'),
        ensureNumber(args[2], node.line, '高さ')
      );
      if (!ok) {
        throw new DnclError(
          `${node.line}行目：スプライト ${sid} 番はまだ作られていません。`,
          node.line,
          'runtime'
        );
      }
      return null;
    }

    if (name === 'スプライト表示') {
      if (args.length < 1 || args.length > 2) {
        throw new DnclError(
          `${node.line}行目：「スプライト表示(番号[, true/false])」を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const sid = ensureIntInRange(args[0], 0, 31, node.line, 'スプライト番号');
      const vis = args.length === 2 ? Boolean(args[1]) : true;
      const ok = ensureGfx().setSpriteVisible(sid, vis);
      if (!ok) {
        throw new DnclError(
          `${node.line}行目：スプライト ${sid} 番はまだ作られていません。`,
          node.line,
          'runtime'
        );
      }
      return null;
    }

    if (name === 'スプライト削除') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「スプライト削除(番号)」を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const sid = ensureIntInRange(args[0], 0, 31, node.line, 'スプライト番号');
      ensureGfx().deleteSprite(sid);
      return null;
    }

    if (name === 'スプライト全消去') {
      ensureGfx().clearSprites();
      return null;
    }

    if (name === 'スプライトX' || name === 'スプライトY') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}行目：「${name}(番号)」にはスプライト番号を1つ指定してください。`,
          node.line,
          'runtime'
        );
      }
      const sid = ensureIntInRange(args[0], 0, 31, node.line, 'スプライト番号');
      const pos = ensureGfx().getSpritePos(sid);
      if (!pos) {
        throw new DnclError(
          `${node.line}行目：スプライト ${sid} 番はまだ作られていません。`,
          node.line,
          'runtime'
        );
      }
      return name === 'スプライトX' ? pos.x : pos.y;
    }

    if (name === 'スプライトがぶつかった') {
      if (args.length !== 2) {
        throw new DnclError(
          `${node.line}行目：「スプライトがぶつかった(番号1, 番号2)」には2つの番号を指定してください。`,
          node.line,
          'runtime'
        );
      }
      const id1 = ensureIntInRange(args[0], 0, 31, node.line, 'スプライト番号1');
      const id2 = ensureIntInRange(args[1], 0, 31, node.line, 'スプライト番号2');
      return ensureGfx().checkSpriteCollision(id1, id2);
    }

    // ユーザー定義関数
    const fn = functions.get(name);
    if (!fn) {
      throw new DnclError(
        `${node.line}行目：関数「${name}( )」は定義されていません。`,
        node.line,
        'runtime',
        '関数名のスペルを確認してください。（組込み関数：表示する, 長さ, 整数, 実数, 文字列, 乱数）'
      );
    }

    if (args.length !== fn.params.length) {
      throw new DnclError(
        `${node.line}行目：関数「${name}」には ${fn.params.length} 個の引数が必要です（現在 ${args.length} 個）。`,
        node.line,
        'runtime'
      );
    }

    callDepth += 1;
    if (callDepth > maxCallDepth) {
      throw new DnclError(
        `${node.line}行目：関数「${name}」の呼び出し回数が上限を超えました（無限再帰の可能性があります）。`,
        node.line,
        'limit'
      );
    }

    const localEnv = new Environment(globalEnv, true);
    for (let i = 0; i < fn.params.length; i++) {
      localEnv.set(fn.params[i], args[i]);
    }

    try {
      yield makeStepPayload(
        fn.line,
        'call',
        `関数「${name}」を呼び出しました。`,
        localEnv,
        fn.params
      );
      const signal = yield* execBlock(fn.body, localEnv);
      if (signal instanceof ReturnSignal) {
        return signal.value;
      }
      return null;
    } finally {
      callDepth -= 1;
    }
  }

  function* execBlock(stmts, env) {
    for (const stmt of stmts) {
      const sig = yield* execStmt(stmt, env);
      if (sig instanceof ReturnSignal || sig instanceof BreakSignal) {
        return sig;
      }
    }
    return null;
  }

  function* execStmt(stmt, env) {
    countStep(stmt.line);

    switch (stmt.type) {
      case 'FuncDef':
        functions.set(stmt.name, stmt);
        return null;

      case 'Assign': {
        const val = yield* evalExpr(stmt.value, env);
        if (stmt.target.type === 'Identifier') {
          env.set(stmt.target.name, val);
          yield makeStepPayload(
            stmt.line,
            'exec',
            `「${stmt.target.name}」に ${formatForWatch(val)} を代入しました。`,
            env,
            [stmt.target.name]
          );
          return null;
        }

        // 配列要素の書き換え (Data[i] = val または Matrix[i][j] = val)
        const targetObj = yield* evalExpr(stmt.target.object, env);
        const rawIdx = yield* evalExpr(stmt.target.index, env);
        const rootName = getRootIdentName(stmt.target.object);

        if (typeof targetObj === 'string') {
          throw new DnclError(
            `${stmt.line}行目：文字列の1文字だけを直接書き換えることはできません。`,
            stmt.line,
            'runtime'
          );
        }
        if (!Array.isArray(targetObj)) {
          throw new DnclError(
            `${stmt.line}行目：「${rootName}」は配列ではないため要素を書き換えられません。`,
            stmt.line,
            'runtime'
          );
        }
        const jsIdx = resolveIndex(targetObj, rootName, rawIdx, stmt.line);
        targetObj[jsIdx] = val;
        yield makeStepPayload(
          stmt.line,
          'exec',
          `「${rootName}[${rawIdx}]」を ${formatForWatch(val)} に更新しました。`,
          env,
          [rootName]
        );
        return null;
      }

      case 'ExprStmt': {
        lastPrintedText = null;
        lastInputNarration = null;
        yield* evalExpr(stmt.expr, env);
        const newLine = lastPrintedText;
        const msg =
          lastInputNarration !== null
            ? lastInputNarration
            : newLine !== null
              ? `「${newLine}」を画面に出力しました。`
              : `${stmt.line}行目を実行しました。`;
        yield makeStepPayload(stmt.line, 'exec', msg, env, [], newLine);
        return null;
      }

      case 'IfStmt': {
        for (const branch of stmt.branches) {
          if (branch.condition === null) {
            yield makeStepPayload(
              branch.line,
              'branch',
              '「そうでなければ:」のブロックへ進みます。',
              env
            );
            return yield* execBlock(branch.body, env);
          }
          const cond = Boolean(yield* evalExpr(branch.condition, env));
          yield makeStepPayload(
            branch.line,
            'branch',
            cond
              ? '条件が true（成立）のため、ブロック内へ進みます。'
              : '条件が false（不成立）のため、次の分岐を確認します。',
            env
          );
          if (cond) {
            return yield* execBlock(branch.body, env);
          }
        }
        return null;
      }

      case 'ForRangeStmt': {
        const startVal = ensureNumber(yield* evalExpr(stmt.start, env), stmt.line, 'から');
        const endVal = ensureNumber(yield* evalExpr(stmt.end, env), stmt.line, 'まで');
        const stepVal = ensureNumber(yield* evalExpr(stmt.step, env), stmt.line, 'ずつ');

        if (stepVal <= 0) {
          throw new DnclError(
            `${stmt.line}行目：「ずつ」の前の増減値は 0 より大きい数にしてください。`,
            stmt.line,
            'runtime',
            '減らしたいときは「減らしながら繰り返す:」を使い、増減値自体はプラスの数にします。'
          );
        }

        let current = startVal;
        env.set(stmt.varName, current);

        while (stmt.direction === 'up' ? current <= endVal : current >= endVal) {
          countStep(stmt.line);
          yield makeStepPayload(
            stmt.line,
            'loop',
            `「${stmt.varName}」= ${formatNumber(current)} で繰り返しを実行します（${formatNumber(startVal)} 〜 ${formatNumber(endVal)}）。`,
            env,
            [stmt.varName]
          );

          const sig = yield* execBlock(stmt.body, env);
          if (sig instanceof ReturnSignal) {
            return sig;
          }
          if (sig instanceof BreakSignal) {
            break;
          }

          // ループ内で変数が増減された可能性も踏まえて現在値または加算値で進める
          current = current + (stmt.direction === 'up' ? stepVal : -stepVal);
          env.set(stmt.varName, current);
        }

        // ループ終了時の最終値もウォッチ表へ反映
        yield makeStepPayload(
          stmt.line,
          'loop',
          `「${stmt.varName}」が ${formatNumber(current)} になり、繰り返しを終了しました。`,
          env,
          [stmt.varName]
        );
        return null;
      }

      case 'WhileStmt': {
        while (true) {
          countStep(stmt.line);
          const cond = Boolean(yield* evalExpr(stmt.condition, env));
          yield makeStepPayload(
            stmt.line,
            'loop',
            cond
              ? '条件が true（成立）のため、繰り返しを続けます。'
              : '条件が false（不成立）になったため、繰り返しを終了します。',
            env
          );
          if (!cond) break;

          const sig = yield* execBlock(stmt.body, env);
          if (sig instanceof ReturnSignal) {
            return sig;
          }
          if (sig instanceof BreakSignal) {
            break;
          }
        }
        return null;
      }

      case 'UntilStmt': {
        while (true) {
          countStep(stmt.line);
          const cond = Boolean(yield* evalExpr(stmt.condition, env));
          yield makeStepPayload(
            stmt.line,
            'loop',
            cond
              ? '終了条件が true（成立）になったため、繰り返しを終了します。'
              : '終了条件が false（未成立）のため、繰り返しを続けます。',
            env
          );
          if (cond) break;

          const sig = yield* execBlock(stmt.body, env);
          if (sig instanceof ReturnSignal) {
            return sig;
          }
          if (sig instanceof BreakSignal) {
            break;
          }
        }
        return null;
      }

      case 'ReturnStmt': {
        const val = stmt.value ? yield* evalExpr(stmt.value, env) : null;
        yield makeStepPayload(
          stmt.line,
          'return',
          `戻り値 ${formatForWatch(val)} を返します。`,
          env
        );
        return new ReturnSignal(val);
      }

      case 'BreakStmt':
        yield makeStepPayload(stmt.line, 'loop', '繰り返しを途中で抜けます。', env);
        return new BreakSignal();

      default:
        throw new DnclError(
          `${stmt.line}行目：未対応の構文（${stmt.type}）です。`,
          stmt.line,
          'runtime'
        );
    }
  }

  for (const stmt of ast.body) {
    if (stmt.type === 'FuncDef') continue;
    const sig = yield* execStmt(stmt, globalEnv);
    if (sig instanceof ReturnSignal) {
      break;
    }
    if (sig instanceof BreakSignal) {
      throw new DnclError(
        `${stmt.line}行目：「繰り返すを抜ける」はループの中でのみ使用できます。`,
        stmt.line,
        'runtime'
      );
    }
  }

  return {
    done: true,
    line: null,
    action: 'done',
    narration: 'すべての処理が正常に完了しました！',
    output: getPlainOutput(),
    richLines: getRichLines(),
    consoleBg,
    newOutputLine: null,
    changedVars: [],
    variables: buildWatchList(globalEnv, new Set()),
    steps,
  };
}
