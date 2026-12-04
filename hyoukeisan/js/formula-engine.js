/**
 * 表計算・関数エンジン（安全・高速な再帰降下パーサ）
 * - eval() を一切使用せず数式を評価
 * - 四則演算、括弧、比較演算、文字列、セル参照($A$1等)、範囲参照(A1:B5)に対応
 * - 合計(SUM)、平均(AVERAGE)、標準偏差(STDEV.P / STDEV.S)、最大/最小/個数/中央値/IF等をサポート
 */
(function (global) {
  'use strict';

  const ERROR_VALUES = new Set(['#DIV/0!', '#VALUE!', '#NAME?', '#REF!', '#NUM!', '#CIRC!', '#ERROR!']);

  /**
   * 列番号(0始まり) -> 列文字 (0 -> A, 25 -> Z, 26 -> AA)
   */
  function colToLetter(col) {
    let s = '';
    let n = col;
    while (n >= 0) {
      s = String.fromCharCode((n % 26) + 65) + s;
      n = Math.floor(n / 26) - 1;
    }
    return s;
  }

  /**
   * 列文字 -> 列番号(0始まり)
   */
  function letterToCol(letters) {
    let col = 0;
    const up = letters.toUpperCase();
    for (let i = 0; i < up.length; i++) {
      col = col * 26 + (up.charCodeAt(i) - 64);
    }
    return col - 1;
  }

  /**
   * セル番地文字列 ($A$1 / A1) を { col, row, absCol, absRow } に分解
   */
  function parseCellRef(refStr) {
    const m = /^\$?([A-Za-z]{1,3})\$?([1-9][0-9]*)$/.exec(refStr.trim());
    if (!m) return null;
    const absCol = refStr.trim().startsWith('$');
    const dollarIdx = refStr.trim().indexOf('$', absCol ? 1 : 0);
    const absRow = dollarIdx !== -1;
    return {
      col: letterToCol(m[1]),
      row: parseInt(m[2], 10) - 1,
      absCol,
      absRow
    };
  }

  /**
   * 行列番号(0始まり) -> "A1"
   */
  function formatCellAddress(col, row) {
    return `${colToLetter(col)}${row + 1}`;
  }

  /**
   * コピーやオートフィル時に数式内のセル参照をずらす（$絶対参照は保持）
   */
  function adjustFormulaReferences(formula, dCol, dRow) {
    if (typeof formula !== 'string' || !formula.startsWith('=')) return formula;
    // 文字列リテラル内は置換しないよう分割処理
    let out = '';
    let inString = false;
    let i = 0;
    while (i < formula.length) {
      const ch = formula[i];
      if (ch === '"') {
        inString = !inString;
        out += ch;
        i++;
        continue;
      }
      if (!inString) {
        const rest = formula.slice(i);
        const match = /^(\$?[A-Za-z]{1,3}\$?[1-9][0-9]*)(?![A-Za-z0-9_])/.exec(rest);
        // 直前が識別子文字でないことを確認
        const prev = i > 0 ? formula[i - 1] : '';
        if (match && !/[A-Za-z0-9_.]/.test(prev)) {
          const parsed = parseCellRef(match[1]);
          if (parsed) {
            const newCol = parsed.absCol ? parsed.col : Math.max(0, parsed.col + dCol);
            const newRow = parsed.absRow ? parsed.row : Math.max(0, parsed.row + dRow);
            const prefixCol = parsed.absCol ? '$' : '';
            const prefixRow = parsed.absRow ? '$' : '';
            out += `${prefixCol}${colToLetter(newCol)}${prefixRow}${newRow + 1}`;
            i += match[1].length;
            continue;
          }
        }
      }
      out += ch;
      i++;
    }
    return out;
  }

  /**
   * 行または列の挿入・削除時に数式内のセル参照および範囲参照を自動調整する
   * @param {string} formula
   * @param {'row'|'col'} axis
   * @param {number} index 0始まりの挿入/削除位置
   * @param {number} delta 挿入は正、削除は負
   */
  function shiftFormulaOnInsertDelete(formula, axis, index, delta) {
    if (typeof formula !== 'string' || !formula.startsWith('=') || delta === 0) return formula;
    const isRow = axis === 'row';
    const delCount = delta < 0 ? -delta : 0;

    function formatRef(parsed, col, row) {
      const pCol = parsed.absCol ? '$' : '';
      const pRow = parsed.absRow ? '$' : '';
      return `${pCol}${colToLetter(col)}${pRow}${row + 1}`;
    }

    function shiftCoord(coord) {
      if (delta > 0) {
        return coord >= index ? coord + delta : coord;
      }
      if (coord >= index && coord < index + delCount) return null; // #REF!
      return coord >= index + delCount ? coord - delCount : coord;
    }

    let out = '';
    let inString = false;
    let i = 0;
    while (i < formula.length) {
      const ch = formula[i];
      if (ch === '"') {
        inString = !inString;
        out += ch;
        i++;
        continue;
      }
      if (!inString) {
        const rest = formula.slice(i);
        const rangeMatch = /^(\$?[A-Za-z]{1,3}\$?[1-9][0-9]*)(?:\s*:\s*(\$?[A-Za-z]{1,3}\$?[1-9][0-9]*))?(?![A-Za-z0-9_])/.exec(rest);
        const prev = i > 0 ? formula[i - 1] : '';
        if (rangeMatch && !/[A-Za-z0-9_.]/.test(prev)) {
          const p1 = parseCellRef(rangeMatch[1]);
          const p2 = rangeMatch[2] ? parseCellRef(rangeMatch[2]) : null;
          if (p1 && p2) {
            const c1 = isRow ? p1.col : p1.col;
            const c2 = isRow ? p2.col : p2.col;
            const r1 = p1.row;
            const r2 = p2.row;
            const v1 = isRow ? r1 : c1;
            const v2 = isRow ? r2 : c2;
            const minV = Math.min(v1, v2);
            const maxV = Math.max(v1, v2);
            let newMinV = minV;
            let newMaxV = maxV;
            let refError = false;

            if (delta > 0) {
              if (minV >= index) newMinV = minV + delta;
              if (maxV >= index) newMaxV = maxV + delta;
            } else {
              if (minV >= index && maxV < index + delCount) {
                refError = true;
              } else {
                if (minV >= index + delCount) newMinV = minV - delCount;
                else if (minV >= index) newMinV = index;

                if (maxV >= index + delCount) newMaxV = maxV - delCount;
                else if (maxV >= index) newMaxV = index - 1;
              }
            }

            if (refError || newMaxV < newMinV) {
              out += '#REF!';
            } else {
              const nv1 = v1 <= v2 ? newMinV : newMaxV;
              const nv2 = v1 <= v2 ? newMaxV : newMinV;
              const s1 = formatRef(p1, isRow ? c1 : nv1, isRow ? nv1 : r1);
              const s2 = formatRef(p2, isRow ? c2 : nv2, isRow ? nv2 : r2);
              out += `${s1}:${s2}`;
            }
            i += rangeMatch[0].length;
            continue;
          } else if (p1) {
            const nc = isRow ? p1.col : shiftCoord(p1.col);
            const nr = isRow ? shiftCoord(p1.row) : p1.row;
            out += (nc === null || nr === null) ? '#REF!' : formatRef(p1, nc, nr);
            i += rangeMatch[1].length;
            continue;
          }
        }
      }
      out += ch;
      i++;
    }
    return out;
  }

  /**
   * 数値変換ユーティリティ
   */
  function toNumber(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed === '') return 0;
      if (trimmed.endsWith('%')) {
        const num = Number(trimmed.slice(0, -1).replace(/,/g, ''));
        return Number.isFinite(num) ? num / 100 : NaN;
      }
      const cleaned = trimmed.replace(/[¥￥,]/g, '');
      const num = Number(cleaned);
      return Number.isFinite(num) ? num : NaN;
    }
    return NaN;
  }

  function isNumericValue(val) {
    if (typeof val === 'number') return Number.isFinite(val);
    if (typeof val === 'string') {
      const t = val.trim();
      if (t === '') return false;
      if (t.endsWith('%')) return Number.isFinite(Number(t.slice(0, -1).replace(/,/g, '')));
      return Number.isFinite(Number(t.replace(/[¥￥,]/g, '')));
    }
    return false;
  }

  /**
   * 字句解析（トークナイザ）
   */
  function tokenize(expr) {
    const tokens = [];
    let i = 0;
    const len = expr.length;

    while (i < len) {
      const ch = expr[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // 文字列リテラル
      if (ch === '"') {
        let str = '';
        i++;
        while (i < len) {
          if (expr[i] === '"' && expr[i + 1] === '"') {
            str += '"';
            i += 2;
          } else if (expr[i] === '"') {
            i++;
            break;
          } else {
            str += expr[i];
            i++;
          }
        }
        tokens.push({ type: 'STRING', value: str });
        continue;
      }

      // 数値リテラル
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] || ''))) {
        let numStr = '';
        while (i < len && /[0-9.]/.test(expr[i])) {
          numStr += expr[i++];
        }
        if (i < len && (expr[i] === 'e' || expr[i] === 'E')) {
          let expPart = expr[i];
          if (expr[i + 1] === '+' || expr[i + 1] === '-') {
            expPart += expr[i + 1];
            i++;
          }
          i++;
          while (i < len && /[0-9]/.test(expr[i])) {
            expPart += expr[i++];
          }
          numStr += expPart;
        }
        const val = Number(numStr);
        tokens.push({ type: 'NUMBER', value: val });
        continue;
      }

      // 2文字比較演算子
      const two = expr.slice(i, i + 2);
      if (two === '<=' || two === '>=' || two === '<>') {
        tokens.push({ type: 'OP', value: two });
        i += 2;
        continue;
      }

      // 1文字演算子・記号
      if ('+-*/^%()=,;:<>'.includes(ch)) {
        if (ch === '(') tokens.push({ type: 'LPAREN', value: ch });
        else if (ch === ')') tokens.push({ type: 'RPAREN', value: ch });
        else if (ch === ',' || ch === ';') tokens.push({ type: 'COMMA', value: ',' });
        else if (ch === ':') tokens.push({ type: 'COLON', value: ':' });
        else tokens.push({ type: 'OP', value: ch });
        i++;
        continue;
      }

      // 識別子（関数名・セル参照・真偽値）
      if (/[A-Za-z_$]/.test(ch)) {
        let ident = '';
        while (i < len && /[A-Za-z0-9_.$]/.test(expr[i])) {
          ident += expr[i++];
        }
        const upper = ident.toUpperCase();
        if (upper === 'TRUE') {
          tokens.push({ type: 'BOOL', value: true });
        } else if (upper === 'FALSE') {
          tokens.push({ type: 'BOOL', value: false });
        } else {
          tokens.push({ type: 'IDENT', value: ident });
        }
        continue;
      }

      throw new Error('#ERROR!');
    }

    return tokens;
  }

  /**
   * 統計・数学関数テーブル
   */
  function extractNumbers(args) {
    const nums = [];
    for (const arg of args) {
      if (Array.isArray(arg)) {
        for (const item of arg) {
          if (typeof item === 'string' && ERROR_VALUES.has(item)) throw new Error(item);
          if (typeof item === 'number' && Number.isFinite(item)) {
            nums.push(item);
          } else if (typeof item === 'string' && item.trim() !== '' && isNumericValue(item)) {
            nums.push(toNumber(item));
          }
        }
      } else {
        if (typeof arg === 'string' && ERROR_VALUES.has(arg)) throw new Error(arg);
        if (arg !== null && arg !== undefined && arg !== '') {
          const n = toNumber(arg);
          if (Number.isNaN(n)) throw new Error('#VALUE!');
          nums.push(n);
        }
      }
    }
    return nums;
  }

  const FUNCTIONS = {
    SUM: (args) => {
      const nums = extractNumbers(args);
      return nums.reduce((acc, v) => acc + v, 0);
    },
    AVERAGE: (args) => {
      const nums = extractNumbers(args);
      if (nums.length === 0) throw new Error('#DIV/0!');
      return nums.reduce((acc, v) => acc + v, 0) / nums.length;
    },
    AVG: (args) => FUNCTIONS.AVERAGE(args),
    'STDEV.P': (args) => {
      const nums = extractNumbers(args);
      if (nums.length === 0) throw new Error('#DIV/0!');
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const variance = nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / nums.length;
      return Math.sqrt(variance);
    },
    STDEVP: (args) => FUNCTIONS['STDEV.P'](args),
    'STDEV.S': (args) => {
      const nums = extractNumbers(args);
      if (nums.length < 2) throw new Error('#DIV/0!');
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const variance = nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (nums.length - 1);
      return Math.sqrt(variance);
    },
    STDEV: (args) => FUNCTIONS['STDEV.S'](args),
    'VAR.P': (args) => {
      const nums = extractNumbers(args);
      if (nums.length === 0) throw new Error('#DIV/0!');
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      return nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / nums.length;
    },
    'VAR.S': (args) => {
      const nums = extractNumbers(args);
      if (nums.length < 2) throw new Error('#DIV/0!');
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      return nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (nums.length - 1);
    },
    MAX: (args) => {
      const nums = extractNumbers(args);
      if (nums.length === 0) return 0;
      return Math.max(...nums);
    },
    MIN: (args) => {
      const nums = extractNumbers(args);
      if (nums.length === 0) return 0;
      return Math.min(...nums);
    },
    MEDIAN: (args) => {
      const nums = extractNumbers(args).sort((a, b) => a - b);
      if (nums.length === 0) throw new Error('#NUM!');
      const mid = Math.floor(nums.length / 2);
      return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
    },
    COUNT: (args) => {
      const nums = extractNumbers(args);
      return nums.length;
    },
    COUNTA: (args) => {
      let count = 0;
      for (const arg of args) {
        if (Array.isArray(arg)) {
          for (const item of arg) {
            if (item !== null && item !== undefined && item !== '') count++;
          }
        } else if (arg !== null && arg !== undefined && arg !== '') {
          count++;
        }
      }
      return count;
    },
    ROUND: (args) => {
      if (args.length < 1) throw new Error('#VALUE!');
      const num = toNumber(args[0]);
      const digits = args.length >= 2 ? Math.trunc(toNumber(args[1])) : 0;
      if (Number.isNaN(num) || Number.isNaN(digits)) throw new Error('#VALUE!');
      const factor = 10 ** digits;
      return Math.round(num * factor) / factor;
    },
    ROUNDUP: (args) => {
      if (args.length < 1) throw new Error('#VALUE!');
      const num = toNumber(args[0]);
      const digits = args.length >= 2 ? Math.trunc(toNumber(args[1])) : 0;
      const factor = 10 ** digits;
      return (num >= 0 ? Math.ceil(num * factor) : Math.floor(num * factor)) / factor;
    },
    ROUNDDOWN: (args) => {
      if (args.length < 1) throw new Error('#VALUE!');
      const num = toNumber(args[0]);
      const digits = args.length >= 2 ? Math.trunc(toNumber(args[1])) : 0;
      const factor = 10 ** digits;
      return Math.trunc(num * factor) / factor;
    },
    INT: (args) => {
      if (args.length < 1) throw new Error('#VALUE!');
      const num = toNumber(args[0]);
      if (Number.isNaN(num)) throw new Error('#VALUE!');
      return Math.floor(num);
    },
    ABS: (args) => {
      if (args.length < 1) throw new Error('#VALUE!');
      const num = toNumber(args[0]);
      if (Number.isNaN(num)) throw new Error('#VALUE!');
      return Math.abs(num);
    },
    SQRT: (args) => {
      if (args.length < 1) throw new Error('#VALUE!');
      const num = toNumber(args[0]);
      if (Number.isNaN(num) || num < 0) throw new Error('#NUM!');
      return Math.sqrt(num);
    },
    IF: (args) => {
      if (args.length < 2) throw new Error('#VALUE!');
      const cond = Boolean(args[0]);
      return cond ? args[1] : (args.length >= 3 ? args[2] : false);
    },
    SUMIF: (args) => {
      if (args.length < 2) throw new Error('#VALUE!');
      const range = Array.isArray(args[0]) ? args[0] : [args[0]];
      const criteria = args[1];
      const sumRange = args.length >= 3 && Array.isArray(args[2]) ? args[2] : range;
      let total = 0;
      for (let i = 0; i < range.length; i++) {
        if (matchesCriteria(range[i], criteria)) {
          const val = sumRange[i];
          if (typeof val === 'number') total += val;
          else if (isNumericValue(val)) total += toNumber(val);
        }
      }
      return total;
    },
    COUNTIF: (args) => {
      if (args.length < 2) throw new Error('#VALUE!');
      const range = Array.isArray(args[0]) ? args[0] : [args[0]];
      const criteria = args[1];
      let count = 0;
      for (const item of range) {
        if (matchesCriteria(item, criteria)) count++;
      }
      return count;
    }
  };

  function matchesCriteria(val, criteria) {
    if (typeof criteria === 'string') {
      const m = /^(>=|<=|<>|>|<|=)(.*)$/.exec(criteria);
      if (m) {
        const op = m[1];
        const rhsRaw = m[2];
        const rhsNum = isNumericValue(rhsRaw) ? toNumber(rhsRaw) : rhsRaw;
        const lhsNum = isNumericValue(val) ? toNumber(val) : String(val ?? '');
        if (typeof lhsNum === 'number' && typeof rhsNum === 'number') {
          if (op === '>') return lhsNum > rhsNum;
          if (op === '>=') return lhsNum >= rhsNum;
          if (op === '<') return lhsNum < rhsNum;
          if (op === '<=') return lhsNum <= rhsNum;
          if (op === '<>') return lhsNum !== rhsNum;
          if (op === '=') return lhsNum === rhsNum;
        }
        const ls = String(val ?? '');
        const rs = String(rhsRaw);
        if (op === '=') return ls === rs;
        if (op === '<>') return ls !== rs;
        return false;
      }
    }
    if (isNumericValue(val) && isNumericValue(criteria)) {
      return toNumber(val) === toNumber(criteria);
    }
    return String(val ?? '').toLowerCase() === String(criteria ?? '').toLowerCase();
  }

  /**
   * 式評価クラス（シート上のセル取得関数を受け取る）
   */
  function evaluateFormula(rawFormula, getCellValue, getRangeValues) {
    const body = rawFormula.slice(1).trim();
    if (!body) return '';

    const tokens = tokenize(body);
    let pos = 0;

    function peek() {
      return tokens[pos];
    }

    function consume() {
      return tokens[pos++];
    }

    function parseComparison() {
      let left = parseAddSub();
      while (peek() && peek().type === 'OP' && ['=', '<>', '<', '<=', '>', '>='].includes(peek().value)) {
        const op = consume().value;
        const right = parseAddSub();
        if (typeof left === 'string' && ERROR_VALUES.has(left)) return left;
        if (typeof right === 'string' && ERROR_VALUES.has(right)) return right;
        if (op === '=') left = left === right;
        else if (op === '<>') left = left !== right;
        else {
          const lNum = typeof left === 'string' && !isNumericValue(left) ? left : toNumber(left);
          const rNum = typeof right === 'string' && !isNumericValue(right) ? right : toNumber(right);
          if (op === '<') left = lNum < rNum;
          else if (op === '<=') left = lNum <= rNum;
          else if (op === '>') left = lNum > rNum;
          else if (op === '>=') left = lNum >= rNum;
        }
      }
      return left;
    }

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        if (typeof left === 'string' && ERROR_VALUES.has(left)) return left;
        if (typeof right === 'string' && ERROR_VALUES.has(right)) return right;
        const ln = toNumber(left);
        const rn = toNumber(right);
        if (Number.isNaN(ln) || Number.isNaN(rn)) throw new Error('#VALUE!');
        left = op === '+' ? ln + rn : ln - rn;
      }
      return left;
    }

    function parseMulDiv() {
      let left = parsePower();
      while (peek() && peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parsePower();
        if (typeof left === 'string' && ERROR_VALUES.has(left)) return left;
        if (typeof right === 'string' && ERROR_VALUES.has(right)) return right;
        const ln = toNumber(left);
        const rn = toNumber(right);
        if (Number.isNaN(ln) || Number.isNaN(rn)) throw new Error('#VALUE!');
        if (op === '*') {
          left = ln * rn;
        } else {
          if (rn === 0) throw new Error('#DIV/0!');
          left = ln / rn;
        }
      }
      return left;
    }

    function parsePower() {
      let left = parseUnary();
      if (peek() && peek().type === 'OP' && peek().value === '^') {
        consume();
        const right = parsePower();
        const ln = toNumber(left);
        const rn = toNumber(right);
        if (Number.isNaN(ln) || Number.isNaN(rn)) throw new Error('#VALUE!');
        return ln ** rn;
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = parseUnary();
        const n = toNumber(val);
        if (Number.isNaN(n)) throw new Error('#VALUE!');
        return op === '-' ? -n : n;
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek() && peek().type === 'OP' && peek().value === '%') {
        consume();
        const n = toNumber(val);
        if (Number.isNaN(n)) throw new Error('#VALUE!');
        val = n / 100;
      }
      return val;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('#ERROR!');

      if (tok.type === 'NUMBER' || tok.type === 'STRING' || tok.type === 'BOOL') {
        consume();
        return tok.value;
      }

      if (tok.type === 'LPAREN') {
        consume();
        const val = parseComparison();
        if (!peek() || peek().type !== 'RPAREN') throw new Error('#ERROR!');
        consume();
        return val;
      }

      if (tok.type === 'IDENT') {
        consume();
        // 関数呼び出し
        if (peek() && peek().type === 'LPAREN') {
          consume();
          const fnName = tok.value.toUpperCase();
          const args = [];
          if (peek() && peek().type !== 'RPAREN') {
            while (true) {
              args.push(parseArg());
              if (peek() && peek().type === 'COMMA') {
                consume();
              } else {
                break;
              }
            }
          }
          if (!peek() || peek().type !== 'RPAREN') throw new Error('#ERROR!');
          consume();
          const fn = FUNCTIONS[fnName];
          if (!fn) throw new Error('#NAME?');
          return fn(args);
        }

        // 範囲参照 A1:B5
        if (peek() && peek().type === 'COLON') {
          consume();
          const endTok = peek();
          if (!endTok || endTok.type !== 'IDENT') throw new Error('#REF!');
          consume();
          const startRef = parseCellRef(tok.value);
          const endRef = parseCellRef(endTok.value);
          if (!startRef || !endRef) throw new Error('#REF!');
          return getRangeValues(startRef.col, startRef.row, endRef.col, endRef.row);
        }

        // 単一セル参照 A1
        const ref = parseCellRef(tok.value);
        if (ref) {
          return getCellValue(ref.col, ref.row);
        }
        throw new Error('#NAME?');
      }

      throw new Error('#ERROR!');
    }

    function parseArg() {
      // 引数として範囲 (A1:B5) が来る場合を先読み処理
      if (
        peek() && peek().type === 'IDENT' &&
        tokens[pos + 1] && tokens[pos + 1].type === 'COLON' &&
        tokens[pos + 2] && tokens[pos + 2].type === 'IDENT'
      ) {
        const startTok = consume();
        consume(); // COLON
        const endTok = consume();
        const startRef = parseCellRef(startTok.value);
        const endRef = parseCellRef(endTok.value);
        if (!startRef || !endRef) throw new Error('#REF!');
        return getRangeValues(startRef.col, startRef.row, endRef.col, endRef.row);
      }
      return parseComparison();
    }

    try {
      const result = parseComparison();
      if (pos < tokens.length) return '#ERROR!';
      if (Array.isArray(result)) return '#VALUE!';
      if (typeof result === 'number' && !Number.isFinite(result)) return '#DIV/0!';
      // 浮動小数点誤差を軽く整える (例: 0.1+0.2 = 0.3)
      if (typeof result === 'number') {
        return Math.abs(result) < 1e-12 ? 0 : Number(result.toPrecision(14));
      }
      return result;
    } catch (err) {
      const msg = err && err.message ? err.message : '#ERROR!';
      return ERROR_VALUES.has(msg) ? msg : '#ERROR!';
    }
  }

  /**
   * シート全体のセルを再計算する
   * cellsMap: { "col,row": { raw: string|number, ... } }
   */
  function recalculateSheet(sheet) {
    const cache = new Map();
    const visiting = new Set();

    function evalCell(col, row) {
      const key = `${col},${row}`;
      if (cache.has(key)) return cache.get(key);
      if (visiting.has(key)) return '#CIRC!';

      const cell = sheet.cells[key];
      if (!cell || cell.raw === '' || cell.raw === undefined || cell.raw === null) {
        cache.set(key, '');
        return '';
      }

      const rawStr = String(cell.raw);
      if (!rawStr.startsWith('=')) {
        if (isNumericValue(rawStr) && !cell.isText) {
          const num = toNumber(rawStr);
          cache.set(key, num);
          cell.value = num;
          return num;
        }
        cache.set(key, rawStr);
        cell.value = rawStr;
        return rawStr;
      }

      visiting.add(key);
      const val = evaluateFormula(
        rawStr,
        (c, r) => evalCell(c, r),
        (c1, r1, c2, r2) => {
          const minC = Math.min(c1, c2);
          const maxC = Math.max(c1, c2);
          const minR = Math.min(r1, r2);
          const maxR = Math.max(r1, r2);
          const arr = [];
          for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
              arr.push(evalCell(c, r));
            }
          }
          return arr;
        }
      );
      visiting.delete(key);

      cell.value = val;
      cache.set(key, val);
      return val;
    }

    for (const key of Object.keys(sheet.cells)) {
      const [c, r] = key.split(',').map(Number);
      evalCell(c, r);
    }
  }

  global.FormulaEngine = {
    ERROR_VALUES,
    colToLetter,
    letterToCol,
    parseCellRef,
    formatCellAddress,
    adjustFormulaReferences,
    shiftFormulaOnInsertDelete,
    toNumber,
    isNumericValue,
    evaluateFormula,
    recalculateSheet
  };
})(window);
