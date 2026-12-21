/**
 * だんける (Dunkel) - 新DNCL構文解析器 (Parser)
 * 再帰下降構文解析によりAST（抽象構文木）を生成します。
 */

import { DnclError } from './errors.js?v=20261221-01';

const COMPARE_OPS = new Set(['==', '!=', '<', '<=', '>', '>=']);

export function parse(tokens) {
  let pos = 0;

  function peek(offset = 0) {
    return tokens[pos + offset] || tokens[tokens.length - 1];
  }

  function advance() {
    const tok = tokens[pos];
    if (pos < tokens.length - 1) pos += 1;
    return tok;
  }

  function check(type, value = undefined) {
    const tok = peek();
    if (tok.type !== type) return false;
    if (value !== undefined && tok.value !== value) return false;
    return true;
  }

  function skipNewlines() {
    while (check('NEWLINE')) {
      advance();
    }
  }

  function expectLineEnd(contextLine) {
    if (check('NEWLINE')) {
      advance();
      return;
    }
    if (check('EOF') || check('DEDENT')) {
      return;
    }
    const tok = peek();
    throw new DnclError(
      `${tok.line || contextLine}行目：文の末尾に不要な記述「${tok.value ?? tok.type}」があります。`,
      tok.line || contextLine,
      'syntax',
      'カッコの閉じ忘れや、演算子の抜けがないか確認してください。'
    );
  }

  function expectColonAndNewline(line, hint = '行末に「:」（コロン）を付けて、次の行へ進んでください。') {
    if (!check('COLON')) {
      const tok = peek();
      throw new DnclError(
        `${tok.line || line}行目：行末に「:」（コロン）が抜けています。`,
        tok.line || line,
        'syntax',
        hint
      );
    }
    advance(); // COLON
    if (check('NEWLINE')) {
      advance();
    } else if (!check('EOF')) {
      const tok = peek();
      throw new DnclError(
        `${tok.line || line}行目：「:」の後ろは改行して、次の行から処理を書いてください。`,
        tok.line || line,
        'syntax',
        '「:」のあとで Enter を押し、字下げをしてから中の処理を書きます。'
      );
    }
  }

  function parseBlock(headerLine) {
    skipNewlines();
    if (!check('INDENT')) {
      throw new DnclError(
        `${headerLine}行目：「:」の次の行は、スペースを入れて字下げ（インデント）してください。`,
        headerLine,
        'syntax',
        '「字下げ」ボタンまたはスペース4つを入れてから処理を書いてください。'
      );
    }
    advance(); // INDENT

    const body = [];
    while (!check('DEDENT') && !check('EOF')) {
      skipNewlines();
      if (check('DEDENT') || check('EOF')) break;
      body.push(parseStatement());
    }
    if (check('DEDENT')) {
      advance();
    }
    return body;
  }

  function parseProgram() {
    const body = [];
    skipNewlines();
    while (!check('EOF')) {
      body.push(parseStatement());
      skipNewlines();
    }
    return { type: 'Program', body };
  }

  function parseStatement() {
    const tok = peek();
    const line = tok.line;

    // もし 〜 ならば:
    if (tok.type === 'KEYWORD' && tok.value === 'もし') {
      return parseIfStatement();
    }

    // もし がないのに そうでなくもし / そうでなければ が来た場合
    if (
      tok.type === 'KEYWORD' &&
      (tok.value === 'そうでなくもし' || tok.value === 'そうでなければ')
    ) {
      throw new DnclError(
        `${line}行目：「${tok.value}」に対応する「もし 〜 ならば:」が見つかりません。`,
        line,
        'syntax',
        '最初は「もし 〜 ならば:」から始め、同じインデント幅にそろえてください。'
      );
    }

    // 関数定義
    if (tok.type === 'KEYWORD' && tok.value === '関数') {
      return parseFuncDef();
    }

    // 繰り返すを抜ける
    if (tok.type === 'KEYWORD' && tok.value === '繰り返すを抜ける') {
      advance();
      expectLineEnd(line);
      return { type: 'BreakStmt', line };
    }

    // 拡張ループ: くり返す <終了条件> まで:
    if (tok.type === 'KEYWORD' && tok.value === '繰り返す') {
      return parseUntilStatement();
    }

    // 「変数 を 初期値 から 終了値 まで 増減値 ずつ増やしながら繰り返す:」の判定
    if (
      tok.type === 'IDENT' &&
      peek(1).type === 'KEYWORD' &&
      peek(1).value === 'を'
    ) {
      return parseForRangeStatement();
    }

    // 式・代入・条件ループ・return のいずれか
    const expr = parseExpression();

    // 代入文
    if (check('ASSIGN')) {
      const assignTok = advance();
      if (expr.type !== 'Identifier' && expr.type !== 'IndexExpr') {
        throw new DnclError(
          `${line}行目：「${assignTok.value}」の左辺には変数名または配列要素（例：Data[0]）を指定してください。`,
          line,
          'syntax',
          '例：「答え = 10」「Data[0] = 5」のように書きます。'
        );
      }
      const value = parseExpression();
      expectLineEnd(line);
      return { type: 'Assign', target: expr, value, line };
    }

    // 拡張条件ループ: <左辺> が <右辺/条件> の間繰り返す:
    if (check('KEYWORD', 'が')) {
      return parseGaWhileStatement(expr, line);
    }

    // 条件指定ループ: <条件式> の間繰り返す:
    if (check('KEYWORD', 'の間繰り返す')) {
      advance();
      expectColonAndNewline(line);
      const body = parseBlock(line);
      return { type: 'WhileStmt', condition: expr, body, line };
    }

    // 戻り値: <式> を返す
    if (check('KEYWORD', 'を返す')) {
      advance();
      expectLineEnd(line);
      return { type: 'ReturnStmt', value: expr, line };
    }

    // コロンが来たのにキーワードがない場合
    if (check('COLON')) {
      throw new DnclError(
        `${line}行目：「:」の前に「ならば」や「の間繰り返す」が抜けています。`,
        line,
        'syntax',
        '条件分岐なら「もし 〜 ならば:」、ループなら「〜 の間繰り返す:」と書きます。'
      );
    }

    // 関数呼び出しのカッコ忘れを親切に指摘
    if (expr.type === 'Identifier' && (check('STRING') || check('NUMBER') || check('IDENT'))) {
      throw new DnclError(
        `${line}行目：「${expr.name}」の後ろに「( )」が抜けていませんか？`,
        line,
        'syntax',
        `関数を呼び出すときは「${expr.name}(...)」のようにカッコを付けます。`
      );
    }

    expectLineEnd(line);
    return { type: 'ExprStmt', expr, line };
  }

  function parseIfStatement() {
    const startTok = advance(); // もし
    const startLine = startTok.line;
    const branches = [];

    const firstCond = parseIfCondition(startLine, 'もし');
    expectColonAndNewline(startLine);
    const firstBody = parseBlock(startLine);
    branches.push({ condition: firstCond, body: firstBody, line: startLine });

    while (
      check('KEYWORD', 'そうでなくもし') ||
      check('KEYWORD', 'そうでなければ')
    ) {
      const branchTok = advance();
      const bLine = branchTok.line;

      if (branchTok.value === 'そうでなくもし') {
        const cond = parseIfCondition(bLine, 'そうでなくもし');
        expectColonAndNewline(bLine);
        const body = parseBlock(bLine);
        branches.push({ condition: cond, body, line: bLine });
      } else {
        expectColonAndNewline(bLine);
        const body = parseBlock(bLine);
        branches.push({ condition: null, body, line: bLine });
        break;
      }
    }

    return { type: 'IfStmt', branches, line: startLine };
  }

  function parseIfCondition(line, kwName) {
    if (check('KEYWORD', 'ならば') || check('COLON') || check('NEWLINE')) {
      throw new DnclError(
        `${line}行目：「${kwName}」と「ならば:」の間に条件式を書いてください。`,
        line,
        'syntax',
        '例：「もし 点数 >= 80 ならば:」'
      );
    }
    const cond = parseExpression();
    if (check('ASSIGN')) {
      throw new DnclError(
        `${line}行目：「${kwName}」の条件式には「=」ではなく「==」を使います。`,
        line,
        'syntax',
        '「=」は代入、「==」は左右が等しいかどうかの比較です。'
      );
    }
    if (!check('KEYWORD', 'ならば')) {
      throw new DnclError(
        `${line}行目：「${kwName}」の後ろに「ならば:」が見つかりません。`,
        line,
        'syntax',
        `「${kwName} 条件式 ならば:」の形になっているか確認してください。`
      );
    }
    advance(); // ならば
    return cond;
  }

  function parseForRangeStatement() {
    const varTok = advance(); // IDENT
    const line = varTok.line;
    advance(); // を

    const start = parseExpression();
    if (!check('KEYWORD', 'から')) {
      throw new DnclError(
        `${line}行目：繰り返しの構文に「から」が見つかりません。`,
        line,
        'syntax',
        '例：「i を 1 から 5 まで 1 ずつ増やしながら繰り返す:」'
      );
    }
    advance(); // から

    const end = parseExpression();
    if (!check('KEYWORD', 'まで')) {
      throw new DnclError(
        `${line}行目：繰り返しの構文に「まで」が見つかりません。`,
        line,
        'syntax',
        '例：「i を 1 から 5 まで 1 ずつ増やしながら繰り返す:」'
      );
    }
    advance(); // まで

    let step;
    if (check('KEYWORD', '増やしながら繰り返す') || check('KEYWORD', '減らしながら繰り返す')) {
      step = { type: 'NumberLiteral', value: 1, line };
    } else {
      step = parseExpression();
      if (!check('KEYWORD', 'ずつ')) {
        throw new DnclError(
          `${line}行目：増減値の後ろに「ずつ」が必要です。`,
          line,
          'syntax',
          '例：「1 ずつ増やしながら繰り返す:」'
        );
      }
      advance(); // ずつ
    }

    let direction;
    if (check('KEYWORD', '増やしながら繰り返す')) {
      direction = 'up';
      advance();
    } else if (check('KEYWORD', '減らしながら繰り返す')) {
      direction = 'down';
      advance();
    } else {
      throw new DnclError(
        `${line}行目：「増やしながら繰り返す:」または「減らしながら繰り返す:」が見つかりません。`,
        line,
        'syntax',
        '「ずつ」の後ろに「増やしながら繰り返す:」または「減らしながら繰り返す:」を付けてください。'
      );
    }

    expectColonAndNewline(line);
    const body = parseBlock(line);
    return {
      type: 'ForRangeStmt',
      varName: varTok.value,
      start,
      end,
      step,
      direction,
      body,
      line,
    };
  }

  function parseFuncDef() {
    const startTok = advance(); // 関数
    const line = startTok.line;

    if (!check('IDENT')) {
      throw new DnclError(
        `${line}行目：「関数」の後ろに関数名を指定してください。`,
        line,
        'syntax',
        '例：「関数 足し算(a, b):」'
      );
    }
    const nameTok = advance();

    if (!check('LPAREN')) {
      throw new DnclError(
        `${line}行目：関数「${nameTok.value}」の後ろに「( )」を付けてください。`,
        line,
        'syntax',
        `例：「関数 ${nameTok.value}(x):」`
      );
    }
    advance(); // (

    const params = [];
    if (!check('RPAREN')) {
      while (true) {
        if (!check('IDENT')) {
          throw new DnclError(
            `${line}行目：関数「${nameTok.value}」のカッコ内には引数名（変数名）を指定してください。`,
            line,
            'syntax'
          );
        }
        params.push(advance().value);
        if (check('COMMA')) {
          advance();
          if (check('RPAREN')) break;
        } else {
          break;
        }
      }
    }

    if (!check('RPAREN')) {
      throw new DnclError(
        `${line}行目：関数「${nameTok.value}」の「)」が閉じられていません。`,
        line,
        'syntax'
      );
    }
    advance(); // )

    expectColonAndNewline(line);
    const body = parseBlock(line);
    return { type: 'FuncDef', name: nameTok.value, params, body, line };
  }

  function parseUntilStatement() {
    const startTok = advance(); // 繰り返す
    const line = startTok.line;

    if (check('KEYWORD', 'まで') || check('COLON') || check('NEWLINE')) {
      throw new DnclError(
        `${line}行目：「くり返す」と「まで:」の間に終了条件を書いてください。`,
        line,
        'syntax',
        '例：「くり返す i > 10 まで:」'
      );
    }

    const cond = parseExpression();
    if (check('ASSIGN')) {
      throw new DnclError(
        `${line}行目：「くり返す 〜 まで:」の条件式には「=」ではなく「==」を使います。`,
        line,
        'syntax',
        '「=」は代入、「==」は左右が等しいかどうかの比較です。'
      );
    }
    if (!check('KEYWORD', 'まで')) {
      throw new DnclError(
        `${line}行目：「くり返す」の条件の後ろに「まで:」が見つかりません。`,
        line,
        'syntax',
        '例：「くり返す i >= 10 まで:」または「くり返す x <> 0 まで:」'
      );
    }
    advance(); // まで
    expectColonAndNewline(line);
    const body = parseBlock(line);
    return { type: 'UntilStmt', condition: cond, body, line };
  }

  function parseGaWhileStatement(leftExpr, line) {
    advance(); // が

    let condExpr;
    if (check('OP') && COMPARE_OPS.has(peek().value)) {
      const op = advance().value;
      const right = parseExpression();
      condExpr = { type: 'BinaryExpr', op, left: leftExpr, right, line };
    } else {
      const right = parseExpression();
      const suffixMap = {
        '未満': '<',
        'より小さい': '<',
        '以下': '<=',
        '以上': '>=',
        'より大きい': '>',
        'ではない': '!=',
        'でない': '!=',
      };
      if (check('IDENT') && Object.prototype.hasOwnProperty.call(suffixMap, peek().value)) {
        const op = suffixMap[advance().value];
        condExpr = { type: 'BinaryExpr', op, left: leftExpr, right, line };
      } else {
        condExpr = { type: 'BinaryExpr', op: '==', left: leftExpr, right, line };
      }
    }

    if (!check('KEYWORD', 'の間繰り返す')) {
      throw new DnclError(
        `${line}行目：「〜 が 〜」の後ろに「の間くり返す:」が見つかりません。`,
        line,
        'syntax',
        '例：「続ける が "はい" の間くり返す:」や「i が 10 以下 の間くり返す:」'
      );
    }
    advance(); // の間繰り返す
    expectColonAndNewline(line);
    const body = parseBlock(line);
    return { type: 'WhileStmt', condition: condExpr, body, line };
  }

  // ---- 式 (Expressions) ----

  function parseExpression() {
    return parseOr();
  }

  function parseOr() {
    let left = parseAnd();
    while (check('KEYWORD', 'or')) {
      const tok = advance();
      const right = parseAnd();
      left = { type: 'BinaryExpr', op: 'or', left, right, line: tok.line };
    }
    return left;
  }

  function parseAnd() {
    let left = parseNot();
    while (check('KEYWORD', 'and')) {
      const tok = advance();
      const right = parseNot();
      left = { type: 'BinaryExpr', op: 'and', left, right, line: tok.line };
    }
    return left;
  }

  function parseNot() {
    if (check('KEYWORD', 'not')) {
      const tok = advance();
      const argument = parseNot();
      return { type: 'UnaryExpr', op: 'not', argument, line: tok.line };
    }
    return parseComparison();
  }

  function parseComparison() {
    const first = parseAddSub();
    if (!check('OP') || !COMPARE_OPS.has(peek().value)) {
      return first;
    }

    const exprs = [first];
    const ops = [];
    const line = peek().line;

    while (check('OP') && COMPARE_OPS.has(peek().value)) {
      ops.push(advance().value);
      exprs.push(parseAddSub());
    }

    if (ops.length === 1) {
      return {
        type: 'BinaryExpr',
        op: ops[0],
        left: exprs[0],
        right: exprs[1],
        line,
      };
    }
    return { type: 'ChainedCompare', ops, exprs, line };
  }

  function parseAddSub() {
    let left = parseMulDiv();
    while (check('OP') && (peek().value === '+' || peek().value === '-')) {
      const tok = advance();
      const right = parseMulDiv();
      left = { type: 'BinaryExpr', op: tok.value, left, right, line: tok.line };
    }
    return left;
  }

  function parseMulDiv() {
    let left = parseUnary();
    while (
      check('OP') &&
      (peek().value === '*' ||
        peek().value === '/' ||
        peek().value === '÷' ||
        peek().value === '%')
    ) {
      const tok = advance();
      const right = parseUnary();
      left = { type: 'BinaryExpr', op: tok.value, left, right, line: tok.line };
    }
    return left;
  }

  function parseUnary() {
    if (check('OP') && (peek().value === '-' || peek().value === '+')) {
      const tok = advance();
      const argument = parseUnary();
      return { type: 'UnaryExpr', op: tok.value, argument, line: tok.line };
    }
    return parsePower();
  }

  function parsePower() {
    const left = parsePostfix();
    if (check('OP', '**')) {
      const tok = advance();
      const right = parseUnary(); // 右結合
      return { type: 'BinaryExpr', op: '**', left, right, line: tok.line };
    }
    return left;
  }

  function parsePostfix() {
    let expr = parsePrimary();
    while (true) {
      if (check('LPAREN')) {
        const parenTok = advance();
        if (expr.type !== 'Identifier') {
          throw new DnclError(
            `${parenTok.line}行目：「( )」の前に関数名を指定してください。`,
            parenTok.line,
            'syntax'
          );
        }
        const args = [];
        if (!check('RPAREN')) {
          while (true) {
            args.push(parseExpression());
            if (check('COMMA')) {
              advance();
              if (check('RPAREN')) break;
            } else {
              break;
            }
          }
        }
        if (!check('RPAREN')) {
          throw new DnclError(
            `${parenTok.line}行目：「${expr.name}(...)」の「)」が閉じられていません。`,
            parenTok.line,
            'syntax'
          );
        }
        advance();
        expr = { type: 'CallExpr', callee: expr.name, args, line: parenTok.line };
      } else if (check('LBRACKET')) {
        const brTok = advance();
        if (check('RBRACKET')) {
          throw new DnclError(
            `${brTok.line}行目：「[ ]」の中に参照するインデックス（番号）を指定してください。`,
            brTok.line,
            'syntax'
          );
        }
        // 1次元 A[i] と 2次元 A[i, j] の両方をサポート
        while (true) {
          const idxExpr = parseExpression();
          expr = { type: 'IndexExpr', object: expr, index: idxExpr, line: brTok.line };
          if (check('COMMA')) {
            advance();
          } else {
            break;
          }
        }
        if (!check('RBRACKET')) {
          throw new DnclError(
            `${brTok.line}行目：「[」の閉じカッコ「]」が見つかりません。`,
            brTok.line,
            'syntax'
          );
        }
        advance();
      } else {
        break;
      }
    }
    return expr;
  }

  function parsePrimary() {
    const tok = peek();

    if (tok.type === 'NUMBER') {
      advance();
      return { type: 'NumberLiteral', value: tok.value, line: tok.line };
    }
    if (tok.type === 'STRING') {
      advance();
      return { type: 'StringLiteral', value: tok.value, line: tok.line };
    }
    if (tok.type === 'BOOLEAN') {
      advance();
      return { type: 'BooleanLiteral', value: tok.value, line: tok.line };
    }
    if (tok.type === 'IDENT') {
      advance();
      return { type: 'Identifier', name: tok.value, line: tok.line };
    }
    if (tok.type === 'LPAREN') {
      advance();
      if (check('RPAREN')) {
        throw new DnclError(
          `${tok.line}行目：「( )」の中身が空です。`,
          tok.line,
          'syntax'
        );
      }
      const expr = parseExpression();
      if (!check('RPAREN')) {
        throw new DnclError(
          `${tok.line}行目：「(」の閉じカッコ「)」が見つかりません。`,
          tok.line,
          'syntax'
        );
      }
      advance();
      return expr;
    }
    if (tok.type === 'LBRACKET') {
      advance();
      const elements = [];
      if (!check('RBRACKET')) {
        while (true) {
          elements.push(parseExpression());
          if (check('COMMA')) {
            advance();
            if (check('RBRACKET')) break;
          } else {
            break;
          }
        }
      }
      if (!check('RBRACKET')) {
        throw new DnclError(
          `${tok.line}行目：配列の「]」が閉じられていません。`,
          tok.line,
          'syntax'
        );
      }
      advance();
      return { type: 'ArrayLiteral', elements, line: tok.line };
    }

    throw new DnclError(
      `${tok.line}行目：式または値が必要です。`,
      tok.line,
      'syntax',
      '記号の書き間違いや、式が途中で終わっていないか確認してください。'
    );
  }

  return parseProgram();
}
