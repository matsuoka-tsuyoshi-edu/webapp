/**
 * だんける (Dunkel) - 新DNCLインタプリタ (Generatorベース AST評価器)
 *
 * - Generator関数 (function*) により1行ずつのステップ実行と一括実行の両方に対応
 * - 配列・文字列の厳密な境界チェック（0始まり / 1始まり切り替え対応）
 * - 無限ループ保護（デフォルト上限 10,000ステップ）
 * - 小学校高学年向けのやさしい実行トレースメッセージを生成
 */

import { DnclError } from './errors.js?v=20261216-02';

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
  if (typeof val === 'boolean') return val ? 'true (○)' : 'false (×)';
  if (Array.isArray(val)) {
    return `[${val.map((item) => formatForWatch(item)).join(', ')}]`;
  }
  return String(val);
}

export function getTypeLabel(val) {
  if (typeof val === 'number') return 'かず';
  if (typeof val === 'string') return 'もじ';
  if (typeof val === 'boolean') return '○か×';
  if (Array.isArray(val)) return 'ならび（配列）';
  return 'そのほか';
}

function deepCloneIfArray(val) {
  if (Array.isArray(val)) {
    return val.map(deepCloneIfArray);
  }
  return val;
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

  const globalEnv = new Environment(null, false);
  const functions = new Map();
  const output = [];
  let steps = 0;
  let callDepth = 0;
  let lastLine = 1;

  // トップレベルの関数定義を事前登録（呼び出し順を問わないようにする）
  for (const stmt of ast.body) {
    if (stmt.type === 'FuncDef') {
      functions.set(stmt.name, stmt);
    }
  }

  function countStep(line) {
    lastLine = line || lastLine;
    steps += 1;
    if (steps > maxSteps) {
      throw new DnclError(
        `くり返しが ${maxSteps.toLocaleString()}かい をこえて止まらなくなったみたい！おわるじょうけんを みなおしてみよう。`,
        lastLine,
        'limit',
        'くり返しの数をふやしたりへらしたりする計算や、おわる条件がただしいか かくにんしてね。'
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
      output: [...output],
      newOutputLine,
      changedVars,
      variables: buildWatchList(activeEnv, changedSet),
      steps,
    };
  }

  function ensureNumber(val, line, opName) {
    if (typeof val !== 'number' || Number.isNaN(val)) {
      throw new DnclError(
        `${line}ぎょうめ：「${opName}」は かず（数値）にしか つかえないよ！`,
        line,
        'runtime',
        'もじ や 配列 がまざっていないか へんすうのなかみを みてみよう。'
      );
    }
    return val;
  }

  function resolveIndex(target, targetName, rawIdx, line) {
    if (typeof rawIdx !== 'number' || !Number.isInteger(rawIdx)) {
      throw new DnclError(
        `${line}ぎょうめ：「[ ]」のなかの ばんごう は整数（0, 1, 2...）にしてね！`,
        line,
        'runtime'
      );
    }
    const jsIdx = rawIdx - indexBase;
    if (jsIdx < 0 || jsIdx >= target.length) {
      if (target.length === 0) {
        throw new DnclError(
          `${line}ぎょうめ：「${targetName}」は まだからっぽ（0こ）だよ！${rawIdx}ばんめ はとりだせないよ。`,
          line,
          'runtime',
          'さきにデータをいれてから つかおう。'
        );
      }
      const minIdx = indexBase;
      const maxIdx = indexBase + target.length - 1;
      throw new DnclError(
        `${line}ぎょうめ：「${targetName}」には ${target.length}こ しかデータが入っていないよ（${minIdx}ばんめ〜${maxIdx}ばんめ）。${rawIdx}ばんめ はまだ作られていないみたい！`,
        line,
        'runtime',
        `「${targetName}[ばんごう]」の ばんごう が ${minIdx} から ${maxIdx} のあいだになるように しよう。`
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
        if (!env.has(node.name)) {
          throw new DnclError(
            `${node.line}ぎょうめ：「${node.name}」というへんすうは まだ作られていないよ！`,
            node.line,
            'runtime',
            `つかうまえに「${node.name} = ...」で 値（あたい）をいれておくか、なまえのかきまちがいがないか みてみよう。`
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
          `${node.line}ぎょうめ：「${targetName}」は ならび（配列）や もじ ではないから「[ ]」はつかえないよ！`,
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
        throw new DnclError(`${node.line}ぎょうめ：知らない記号「${node.op}」だよ。`, node.line, 'runtime');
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
                  `${node.line}ぎょうめ：ならび（配列）にかける数は 0以上の整数にしてね！`,
                  node.line,
                  'runtime'
                );
              }
              if (count > 5000) {
                throw new DnclError(
                  `${node.line}ぎょうめ：ならび（配列）の長さがおおきすぎるよ（5,000こまで）。`,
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
                `${node.line}ぎょうめ：0で わり算は できないよ！`,
                node.line,
                'runtime',
                'わる数が 0 になっていないか たしかめてみよう。'
              );
            }
            return a / b;
          }

          case '÷': {
            const a = ensureNumber(left, node.line, '÷');
            const b = ensureNumber(right, node.line, '÷');
            if (b === 0) {
              throw new DnclError(
                `${node.line}ぎょうめ：0で わり算は できないよ！`,
                node.line,
                'runtime',
                'わる数が 0 になっていないか たしかめてみよう。'
              );
            }
            return Math.floor(a / b);
          }

          case '%': {
            const a = ensureNumber(left, node.line, '%');
            const b = ensureNumber(right, node.line, '%');
            if (b === 0) {
              throw new DnclError(
                `${node.line}ぎょうめ：0で わったあまり は計算できないよ！`,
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
              `${node.line}ぎょうめ：わからない計算「${node.op}」だよ。`,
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
          `${node.line}ぎょうめ：実行できない命令（${node.type}）だよ。`,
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
        `${line}ぎょうめ：ちがうしゅるいのデータ（${getTypeLabel(a)} と ${getTypeLabel(b)}）の大きさは くらべられないよ！`,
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
    const args = [];
    for (const argExpr of node.args) {
      args.push(yield* evalExpr(argExpr, env));
    }

    const name = node.callee;

    // 組込み関数
    if (name === '表示する') {
      const lineText = args.map((a) => formatForOutput(a)).join(' ');
      output.push(lineText);
      return null;
    }

    if (name === '長さ' || name === '要素数') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}ぎょうめ：「${name}( )」のなかには 1つだけ 配列かもじ をいれてね！`,
          node.line,
          'runtime'
        );
      }
      const target = args[0];
      if (Array.isArray(target)) return target.length;
      if (typeof target === 'string') return Array.from(target).length;
      throw new DnclError(
        `${node.line}ぎょうめ：「${name}( )」は ならび（配列）や もじ の長さをしらべる命令だよ！`,
        node.line,
        'runtime'
      );
    }

    if (name === '整数') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}ぎょうめ：「整数( )」のなかには 1つだけ 値（あたい）をいれてね！`,
          node.line,
          'runtime'
        );
      }
      const v = args[0];
      if (typeof v === 'number') return Math.trunc(v);
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) {
        return Math.trunc(Number(v));
      }
      throw new DnclError(
        `${node.line}ぎょうめ：「${v}」は 整数（せいすう）に なおせないよ！`,
        node.line,
        'runtime'
      );
    }

    if (name === '実数') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}ぎょうめ：「実数( )」のなかには 1つだけ 値（あたい）をいれてね！`,
          node.line,
          'runtime'
        );
      }
      const v = args[0];
      if (typeof v === 'number') return v;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) {
        return Number(v);
      }
      throw new DnclError(
        `${node.line}ぎょうめ：「${v}」は 数（じっすう）に なおせないよ！`,
        node.line,
        'runtime'
      );
    }

    if (name === '文字列') {
      if (args.length !== 1) {
        throw new DnclError(
          `${node.line}ぎょうめ：「文字列( )」のなかには 1つだけ 値（あたい）をいれてね！`,
          node.line,
          'runtime'
        );
      }
      return formatForOutput(args[0]);
    }

    if (name === '乱数') {
      if (args.length !== 0) {
        throw new DnclError(
          `${node.line}ぎょうめ：「乱数()」のカッコのなかは からっぽ にするよ（0〜1未満の数がでるよ）！`,
          node.line,
          'runtime',
          'たとえば 1〜6のさいころなら「整数(乱数() * 6) + 1」とかくよ。'
        );
      }
      return Math.random();
    }

    // ユーザー定義関数
    const fn = functions.get(name);
    if (!fn) {
      throw new DnclError(
        `${node.line}ぎょうめ：「${name}( )」という命令は まだ作られていないよ！`,
        node.line,
        'runtime',
        '名まえのスペルが あっているか かくにんしてね。（表示する、長さ、整数、乱数 など）'
      );
    }

    if (args.length !== fn.params.length) {
      throw new DnclError(
        `${node.line}ぎょうめ：関数「${name}」には ${fn.params.length}こ のデータが必要だよ（いまは ${args.length}こ）。`,
        node.line,
        'runtime'
      );
    }

    callDepth += 1;
    if (callDepth > maxCallDepth) {
      throw new DnclError(
        `${node.line}ぎょうめ：関数「${name}」がなんども自分自身をよびすぎて 止まらなくなったよ！`,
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
        `関数「${name}」をよびだしたよ！`,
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
            `「${stmt.target.name}」に ${formatForWatch(val)} をいれたよ！`,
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
            `${stmt.line}ぎょうめ：もじ（文字列）の 1文字だけ をあとから書きかえることは できないよ！`,
            stmt.line,
            'runtime'
          );
        }
        if (!Array.isArray(targetObj)) {
          throw new DnclError(
            `${stmt.line}ぎょうめ：「${rootName}」は ならび（配列）ではないから 書きかえられないよ！`,
            stmt.line,
            'runtime'
          );
        }
        const jsIdx = resolveIndex(targetObj, rootName, rawIdx, stmt.line);
        targetObj[jsIdx] = val;
        yield makeStepPayload(
          stmt.line,
          'exec',
          `「${rootName}[${rawIdx}]」を ${formatForWatch(val)} に書きかえたよ！`,
          env,
          [rootName]
        );
        return null;
      }

      case 'ExprStmt': {
        const prevLen = output.length;
        yield* evalExpr(stmt.expr, env);
        const newLine = output.length > prevLen ? output[output.length - 1] : null;
        const msg =
          newLine !== null
            ? `がめんに「${newLine}」と表示したよ！`
            : `${stmt.line}ぎょうめ をうごかしたよ！`;
        yield makeStepPayload(stmt.line, 'exec', msg, env, [], newLine);
        return null;
      }

      case 'IfStmt': {
        for (const branch of stmt.branches) {
          if (branch.condition === null) {
            yield makeStepPayload(
              branch.line,
              'branch',
              '「そうでなければ:」のなかにすすむよ！',
              env
            );
            return yield* execBlock(branch.body, env);
          }
          const cond = Boolean(yield* evalExpr(branch.condition, env));
          yield makeStepPayload(
            branch.line,
            'branch',
            cond
              ? 'じょうけんが ○（あってる）だから、なかにすすむよ！'
              : 'じょうけんが ×（ちがう）だから、つぎをみるよ。',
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
            `${stmt.line}ぎょうめ：「ずつ」のまえの数は 0よりおおきい数にしてね！`,
            stmt.line,
            'runtime',
            '減らしたいときは「減らしながら繰り返す:」をつかって、数はプラスにするよ。'
          );
        }

        let current = startVal;
        env.set(stmt.varName, current);

        while (stmt.direction === 'up' ? current <= endVal : current >= endVal) {
          countStep(stmt.line);
          yield makeStepPayload(
            stmt.line,
            'loop',
            `「${stmt.varName}」が ${formatNumber(current)} になったよ！（${formatNumber(startVal)} から ${formatNumber(endVal)} まで）`,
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
          `「${stmt.varName}」が ${formatNumber(current)} になって、くり返しはおしまい！`,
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
              ? 'じょうけんが ○（あってる）から もう1回くり返すよ！'
              : 'じょうけんが ×（ちがう）になったから くり返しはおしまい！',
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

      case 'ReturnStmt': {
        const val = stmt.value ? yield* evalExpr(stmt.value, env) : null;
        yield makeStepPayload(
          stmt.line,
          'return',
          `けっか（${formatForWatch(val)}）をかえすよ！`,
          env
        );
        return new ReturnSignal(val);
      }

      case 'BreakStmt':
        yield makeStepPayload(stmt.line, 'loop', 'くり返しから ぬけるよ！', env);
        return new BreakSignal();

      default:
        throw new DnclError(
          `${stmt.line}ぎょうめ：しらない命令（${stmt.type}）だよ。`,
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
        `${stmt.line}ぎょうめ：「繰り返すを抜ける」は くり返しのなかだけで つかえるよ！`,
        stmt.line,
        'runtime'
      );
    }
  }

  return {
    done: true,
    line: null,
    action: 'done',
    narration: 'ぜんぶ うまく うごいたね！バッチリだよ！',
    output: [...output],
    newOutputLine: null,
    changedVars: [],
    variables: buildWatchList(globalEnv, new Set()),
    steps,
  };
}
