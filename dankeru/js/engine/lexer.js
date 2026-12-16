/**
 * だんける (Dunkel) - 新DNCL字句解析器 (Lexer)
 *
 * - 文字列リテラルの外側にある全角英数字・全角記号・全角スペースを自動正規化
 * - 共通テスト紙面の罫線記号（│, └ など）をインデントとして解釈
 * - インデント増減から INDENT / DEDENT トークンを生成
 */

import { DnclError } from './errors.js?v=20261216-02';

const FULLWIDTH_MAP = {
  '　': ' ',
  '＝': '=',
  '＋': '+',
  '－': '-',
  '−': '-',
  '＊': '*',
  '×': '*',
  '／': '/',
  '％': '%',
  '（': '(',
  '）': ')',
  '［': '[',
  '］': ']',
  '｛': '{',
  '｝': '}',
  '：': ':',
  '，': ',',
  '、': ',',
  '＜': '<',
  '＞': '>',
  '！': '!',
  '．': '.',
  '＃': '#',
  '｜': '|',
};

const INDENT_BOX_CHARS = new Set(['│', '├', '└', '┃', '┣', '┗', '｜']);

const KEYWORDS = new Set([
  'もし',
  'ならば',
  'そうでなくもし',
  'そうでなければ',
  'を',
  'から',
  'まで',
  'ずつ',
  '増やしながら繰り返す',
  '減らしながら繰り返す',
  'の間繰り返す',
  '増やしながら',
  '減らしながら',
  'の間',
  '繰り返す',
  '関数',
  'を返す',
  '返す',
  '繰り返すを抜ける',
  'and',
  'or',
  'not',
  'かつ',
  'または',
  'true',
  'false',
  'True',
  'False',
  '真',
  '偽',
]);

const SUFFIX_SPLITS = [
  { suffix: '増やしながら繰り返す', normalized: '増やしながら繰り返す' },
  { suffix: '増やしながらくり返す', normalized: '増やしながら繰り返す' },
  { suffix: '増やしながらくりかえす', normalized: '増やしながら繰り返す' },
  { suffix: '減らしながら繰り返す', normalized: '減らしながら繰り返す' },
  { suffix: '減らしながらくり返す', normalized: '減らしながら繰り返す' },
  { suffix: '減らしながらくりかえす', normalized: '減らしながら繰り返す' },
  { suffix: 'の間繰り返す', normalized: 'の間繰り返す' },
  { suffix: 'の間くり返す', normalized: 'の間繰り返す' },
  { suffix: 'の間くりかえす', normalized: 'の間繰り返す' },
  { suffix: 'を返す', normalized: 'を返す' },
];

const IDENT_CANONICAL = {
  'くり返す': '繰り返す',
  'くりかえす': '繰り返す',
  '増やしながらくり返す': '増やしながら繰り返す',
  '増やしながらくりかえす': '増やしながら繰り返す',
  '減らしながらくり返す': '減らしながら繰り返す',
  '減らしながらくりかえす': '減らしながら繰り返す',
  'の間くり返す': 'の間繰り返す',
  'の間くりかえす': 'の間繰り返す',
  'くり返しを抜ける': '繰り返すを抜ける',
  'くりかえしを抜ける': '繰り返すを抜ける',
};

/**
 * 文字列リテラルの外側で1文字を半角正規化する
 */
function normalizeCharOutsideString(ch) {
  const code = ch.charCodeAt(0);
  // 全角英数字 ０-９, Ａ-Ｚ, ａ-ｚ
  if (code >= 0xff10 && code <= 0xff19) {
    return String.fromCharCode(code - 0xff10 + 0x30);
  }
  if (code >= 0xff21 && code <= 0xff3a) {
    return String.fromCharCode(code - 0xff21 + 0x41);
  }
  if (code >= 0xff41 && code <= 0xff5a) {
    return String.fromCharCode(code - 0xff41 + 0x61);
  }
  if (Object.prototype.hasOwnProperty.call(FULLWIDTH_MAP, ch)) {
    return FULLWIDTH_MAP[ch];
  }
  return ch;
}

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isIdentStart(ch) {
  if (!ch) return false;
  if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || ch === '_') {
    return true;
  }
  const code = ch.charCodeAt(0);
  // ひらがな、カタカナ、漢字、長音符、々、ヶ、ヵ
  return (
    (code >= 0x3041 && code <= 0x309f) ||
    (code >= 0x30a0 && code <= 0x30ff) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    ch === 'ー' ||
    ch === '々' ||
    ch === 'ヶ' ||
    ch === 'ヵ'
  );
}

function isIdentPart(ch) {
  return isIdentStart(ch) || isDigit(ch);
}

function emitWordToken(rawWord, lineNo, tokens) {
  const canonical = IDENT_CANONICAL[rawWord] || rawWord;

  // もし「フラグの間繰り返す」のようにスペースが抜けてつながった場合を安全に分割
  for (const { suffix, normalized } of SUFFIX_SPLITS) {
    if (canonical.length > suffix.length && canonical.endsWith(suffix)) {
      const prefix = canonical.slice(0, canonical.length - suffix.length);
      emitWordToken(prefix, lineNo, tokens);
      tokens.push({ type: 'KEYWORD', value: normalized, line: lineNo });
      return;
    }
  }

  if (canonical === 'true' || canonical === 'True' || canonical === '真') {
    tokens.push({ type: 'BOOLEAN', value: true, raw: rawWord, line: lineNo });
    return;
  }
  if (canonical === 'false' || canonical === 'False' || canonical === '偽') {
    tokens.push({ type: 'BOOLEAN', value: false, raw: rawWord, line: lineNo });
    return;
  }
  if (canonical === 'かつ') {
    tokens.push({ type: 'KEYWORD', value: 'and', line: lineNo });
    return;
  }
  if (canonical === 'または') {
    tokens.push({ type: 'KEYWORD', value: 'or', line: lineNo });
    return;
  }

  if (KEYWORDS.has(canonical)) {
    tokens.push({ type: 'KEYWORD', value: canonical, line: lineNo });
  } else {
    tokens.push({ type: 'IDENT', value: canonical, line: lineNo });
  }
}

/**
 * 隣り合う複数語の日本語キーワードを1つにまとめる
 */
function mergeMultiWordKeywords(tokens) {
  const merged = [];
  let i = 0;
  while (i < tokens.length) {
    const a = tokens[i];
    const b = tokens[i + 1];
    const c = tokens[i + 2];

    if (
      a &&
      b &&
      a.line === b.line &&
      a.type === 'KEYWORD' &&
      b.type === 'KEYWORD'
    ) {
      if (a.value === '増やしながら' && b.value === '繰り返す') {
        merged.push({ type: 'KEYWORD', value: '増やしながら繰り返す', line: a.line });
        i += 2;
        continue;
      }
      if (a.value === '減らしながら' && b.value === '繰り返す') {
        merged.push({ type: 'KEYWORD', value: '減らしながら繰り返す', line: a.line });
        i += 2;
        continue;
      }
      if (a.value === 'の間' && b.value === '繰り返す') {
        merged.push({ type: 'KEYWORD', value: 'の間繰り返す', line: a.line });
        i += 2;
        continue;
      }
      if (a.value === 'を' && b.value === '返す') {
        merged.push({ type: 'KEYWORD', value: 'を返す', line: a.line });
        i += 2;
        continue;
      }
    }

    if (
      a &&
      b &&
      c &&
      a.line === b.line &&
      b.line === c.line &&
      a.value === '繰り返す' &&
      b.value === 'を' &&
      (c.value === '抜ける' || c.value === 'ぬける')
    ) {
      merged.push({ type: 'KEYWORD', value: '繰り返すを抜ける', line: a.line });
      i += 3;
      continue;
    }

    merged.push(a);
    i += 1;
  }
  return merged;
}

/**
 * ソースコードをトークン列に変換する
 * @param {string} source
 * @returns {Array<{type: string, value?: any, line: number}>}
 */
export function tokenize(source) {
  const normalizedSource = source.replace(/\r\n?/g, '\n');
  const lines = normalizedSource.split('\n');

  const tokens = [];
  const indentStack = [0];
  let parenDepth = 0;

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    const lineNo = idx + 1;

    // 行頭の空白・全角スペース・罫線記号を読んでインデント量を計算
    let pos = 0;
    let indent = 0;
    while (pos < rawLine.length) {
      const ch = rawLine[pos];
      if (ch === ' ') {
        indent += 1;
        pos += 1;
      } else if (ch === '\t') {
        indent += 4;
        pos += 1;
      } else if (ch === '　') {
        indent += 2;
        pos += 1;
      } else if (INDENT_BOX_CHARS.has(ch)) {
        indent += 2;
        pos += 1;
      } else {
        break;
      }
    }

    // 空行またはコメントのみの行はインデントに影響させずスキップ
    if (pos >= rawLine.length) {
      continue;
    }
    const firstNonSpace = normalizeCharOutsideString(rawLine[pos]);
    if (firstNonSpace === '#') {
      continue;
    }

    // カッコ内でない場合のみインデント増減をチェック
    if (parenDepth === 0) {
      const currentIndent = indentStack[indentStack.length - 1];
      if (indent > currentIndent) {
        indentStack.push(indent);
        tokens.push({ type: 'INDENT', line: lineNo });
      } else if (indent < currentIndent) {
        while (indentStack.length > 1 && indentStack[indentStack.length - 1] > indent) {
          indentStack.pop();
          tokens.push({ type: 'DEDENT', line: lineNo });
        }
        if (indentStack[indentStack.length - 1] !== indent) {
          throw new DnclError(
            `${lineNo}ぎょうめ：ぎょうのあたまのスペース（字下げ）のはばが まえの行と あっていないよ！`,
            lineNo,
            'syntax',
            'まえの行とおなじ数のスペースに そろえてみてね。'
          );
        }
      }
    }

    // 行の中身をトークン化
    while (pos < rawLine.length) {
      const rawCh = rawLine[pos];

      // 文字列リテラル ("...", '...', 「...」, “...”, ‘...’)
      if (
        rawCh === '"' ||
        rawCh === "'" ||
        rawCh === '「' ||
        rawCh === '“' ||
        rawCh === '‘'
      ) {
        const closeQuote =
          rawCh === '「'
            ? '」'
            : rawCh === '“'
              ? '”'
              : rawCh === '‘'
                ? '’'
                : rawCh;
        pos += 1;
        let strVal = '';
        let closed = false;
        while (pos < rawLine.length) {
          const c = rawLine[pos];
          if (c === '\\' && pos + 1 < rawLine.length) {
            const nextC = rawLine[pos + 1];
            if (nextC === 'n') strVal += '\n';
            else if (nextC === 't') strVal += '\t';
            else if (nextC === '\\') strVal += '\\';
            else if (nextC === '"' || nextC === "'" || nextC === '」') strVal += nextC;
            else strVal += nextC;
            pos += 2;
            continue;
          }
          if (c === closeQuote || (rawCh === '“' && c === '"') || (rawCh === '‘' && c === "'")) {
            closed = true;
            pos += 1;
            break;
          }
          strVal += c;
          pos += 1;
        }
        if (!closed) {
          throw new DnclError(
            `${lineNo}ぎょうめ：もじのかっこ（${rawCh} や ${closeQuote}）が さいごまで とじられていないよ！`,
            lineNo,
            'syntax',
            `もじのおわりに「${closeQuote}」をつけてね。`
          );
        }
        tokens.push({ type: 'STRING', value: strVal, line: lineNo });
        continue;
      }

      const ch = normalizeCharOutsideString(rawCh);

      // 空白（および行途中の罫線もしあれば無視）
      if (ch === ' ' || ch === '\t') {
        pos += 1;
        continue;
      }

      // コメント
      if (ch === '#') {
        break;
      }

      // 数値リテラル
      if (isDigit(ch)) {
        let numStr = ch;
        pos += 1;
        let hasDot = false;
        while (pos < rawLine.length) {
          const nextCh = normalizeCharOutsideString(rawLine[pos]);
          if (isDigit(nextCh)) {
            numStr += nextCh;
            pos += 1;
          } else if (
            nextCh === '.' &&
            !hasDot &&
            pos + 1 < rawLine.length &&
            isDigit(normalizeCharOutsideString(rawLine[pos + 1]))
          ) {
            hasDot = true;
            numStr += '.';
            pos += 1;
          } else {
            break;
          }
        }
        // 数字の直後に識別子文字がつながっていないかチェック
        if (pos < rawLine.length) {
          const afterCh = normalizeCharOutsideString(rawLine[pos]);
          if (isIdentStart(afterCh)) {
            // 「10の間繰り返す:」のように数字のすぐ後ろにキーワードが来たケースは許容して分割
            const rest = rawLine.slice(pos);
            if (
              !rest.startsWith('の間繰り返す') &&
              !rest.startsWith('の間くり返す') &&
              !rest.startsWith('の間くりかえす') &&
              !rest.startsWith('を返す')
            ) {
              throw new DnclError(
                `${lineNo}ぎょうめ：すうじ「${numStr}」のすぐうしろに「${afterCh}」がつながっているよ！`,
                lineNo,
                'syntax',
                'かけ算のときは「*」や「×」をいれてね。へんすうの名まえは すうじからはじめられないよ。'
              );
            }
          }
        }
        tokens.push({ type: 'NUMBER', value: Number(numStr), line: lineNo });
        continue;
      }

      // 2文字演算子の先読み
      const nextNorm = pos + 1 < rawLine.length ? normalizeCharOutsideString(rawLine[pos + 1]) : '';
      const twoChar = ch + nextNorm;

      if (twoChar === '**') {
        tokens.push({ type: 'OP', value: '**', line: lineNo });
        pos += 2;
        continue;
      }
      if (twoChar === '==') {
        tokens.push({ type: 'OP', value: '==', line: lineNo });
        pos += 2;
        continue;
      }
      if (twoChar === '!=') {
        tokens.push({ type: 'OP', value: '!=', line: lineNo });
        pos += 2;
        continue;
      }
      if (twoChar === '<=') {
        tokens.push({ type: 'OP', value: '<=', line: lineNo });
        pos += 2;
        continue;
      }
      if (twoChar === '>=') {
        tokens.push({ type: 'OP', value: '>=', line: lineNo });
        pos += 2;
        continue;
      }
      if (twoChar === '//') {
        throw new DnclError(
          `${lineNo}ぎょうめ：「//」はつかえないよ！`,
          lineNo,
          'syntax',
          'せいすうのわり算（商）は「÷」、メモ（コメント）は「#」をつかってね。'
        );
      }
      if (twoChar === '&&') {
        tokens.push({ type: 'KEYWORD', value: 'and', line: lineNo });
        pos += 2;
        continue;
      }
      if (twoChar === '||') {
        tokens.push({ type: 'KEYWORD', value: 'or', line: lineNo });
        pos += 2;
        continue;
      }

      // 1文字の記号・演算子
      if (ch === '=' || ch === '←') {
        tokens.push({ type: 'ASSIGN', value: ch, line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === '≠') {
        tokens.push({ type: 'OP', value: '!=', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === '≦') {
        tokens.push({ type: 'OP', value: '<=', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === '≧') {
        tokens.push({ type: 'OP', value: '>=', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === '<' || ch === '>') {
        tokens.push({ type: 'OP', value: ch, line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '÷') {
        tokens.push({ type: 'OP', value: ch, line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === '(') {
        parenDepth += 1;
        tokens.push({ type: 'LPAREN', value: '(', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === ')') {
        parenDepth = Math.max(0, parenDepth - 1);
        tokens.push({ type: 'RPAREN', value: ')', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === '[') {
        parenDepth += 1;
        tokens.push({ type: 'LBRACKET', value: '[', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === ']') {
        parenDepth = Math.max(0, parenDepth - 1);
        tokens.push({ type: 'RBRACKET', value: ']', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === ':') {
        tokens.push({ type: 'COLON', value: ':', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === ',') {
        tokens.push({ type: 'COMMA', value: ',', line: lineNo });
        pos += 1;
        continue;
      }
      if (ch === '!') {
        throw new DnclError(
          `${lineNo}ぎょうめ：「!」だけ ではつかえないよ！`,
          lineNo,
          'syntax',
          '「ちがう」ことをあらわすときは「!=」または「≠」をつかってね。'
        );
      }

      // 識別子またはキーワード
      if (isIdentStart(ch)) {
        let word = ch;
        pos += 1;
        while (pos < rawLine.length) {
          const next = normalizeCharOutsideString(rawLine[pos]);
          if (isIdentPart(next)) {
            word += next;
            pos += 1;
          } else {
            break;
          }
        }
        emitWordToken(word, lineNo, tokens);
        continue;
      }

      // 想定外の文字
      throw new DnclError(
        `${lineNo}ぎょうめ：「${rawCh}」というもじの使いかたが わからないよ！`,
        lineNo,
        'syntax',
        'もじとしてつかいたいときは「"」や「「」でかこんでみてね。'
      );
    }

    // カッコ内でなければ行末の NEWLINE を発行
    if (parenDepth === 0) {
      tokens.push({ type: 'NEWLINE', line: lineNo });
    }
  }

  if (parenDepth > 0) {
    const lastLine = lines.length || 1;
    throw new DnclError(
      `${lastLine}ぎょうめ：「(」または「[」のとじかっこが たりないみたい！`,
      lastLine,
      'syntax',
      'ひらいたカッコの数と とじたカッコの数を あわせてみてね。'
    );
  }

  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ type: 'DEDENT', line: lines.length || 1 });
  }

  tokens.push({ type: 'EOF', line: lines.length || 1 });
  return mergeMultiWordKeywords(tokens);
}
