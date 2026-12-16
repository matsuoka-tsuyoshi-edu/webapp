/**
 * だんける (Dunkel) - 新DNCL構文解析器 (Parser)
 * 再帰下降構文解析によりAST（抽象構文木）を生成します。
 */

import { DnclError } from './errors.js?v=20261216-02';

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
      `${tok.line || contextLine}ぎょうめ：文のおわりに よけいなもじ「${tok.value ?? tok.type}」があるよ！`,
      tok.line || contextLine,
      'syntax',
      'カッコのとじわすれや、つながっていない文字がないか みてみよう。'
    );
  }

  function expectColonAndNewline(line, hint = 'ぎょうのさいごに「:」（コロン）をつけて、つぎの行へいってね。') {
    if (!check('COLON')) {
      const tok = peek();
      throw new DnclError(
        `${tok.line || line}ぎょうめ：ぎょうのさいごに「:」（コロン）がぬけているみたい！`,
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
        `${tok.line || line}ぎょうめ：「:」のうしろは かいぎょう（つぎの行）にしてね！`,
        tok.line || line,
        'syntax',
        '「:」のあとで Enter をおして、つぎの行にスペースをいれてから かいてみよう。'
      );
    }
  }

  function parseBlock(headerLine) {
    skipNewlines();
    if (!check('INDENT')) {
      throw new DnclError(
        `${headerLine}ぎょうめ：「:」のつぎの行は、スペースをいれて（字下げして）なかみをかいてね！`,
        headerLine,
        'syntax',
        '「字下げ」ボタンか スペース4つを いれてから処理をかこう。'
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
        `${line}ぎょうめ：「${tok.value}」のまえに「もし 〜 ならば:」がないよ！`,
        line,
        'syntax',
        'さいしょは「もし 〜 ならば:」からはじめて、おなじ字下げのはばでそろえてね。'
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
          `${line}ぎょうめ：「${assignTok.value}」のひだり側には へんすう名か 配列[ばんごう] をかいてね！`,
          line,
          'syntax',
          'れい：「こたえ = 10」や「Data[0] = 5」のようにかくよ。'
        );
      }
      const value = parseExpression();
      expectLineEnd(line);
      return { type: 'Assign', target: expr, value, line };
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
        `${line}ぎょうめ：「:」のまえに「ならば」や「の間繰り返す」がぬけているみたい！`,
        line,
        'syntax',
        'じょうけんなら「もし 〜 ならば:」、くり返しなら「〜 の間繰り返す:」とかくよ。'
      );
    }

    // 関数呼び出しのカッコ忘れを親切に指摘
    if (expr.type === 'Identifier' && (check('STRING') || check('NUMBER') || check('IDENT'))) {
      throw new DnclError(
        `${line}ぎょうめ：「${expr.name}」のうしろに「( )」をつけわすれていないかな？`,
        line,
        'syntax',
        `たとえば「${expr.name}(...)」のように カッコでかこんでみてね。`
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
        `${line}ぎょうめ：「${kwName}」と「ならば:」のあいだに じょうけん（くらべる式）をかいてね！`,
        line,
        'syntax',
        'れい：「もし てんすう >= 80 ならば:」'
      );
    }
    const cond = parseExpression();
    if (check('ASSIGN')) {
      throw new DnclError(
        `${line}ぎょうめ：「${kwName}」のなかでは「=」ではなく「==」（イコール2つ）をつかうよ！`,
        line,
        'syntax',
        'おなじかどうか くらべるときは「==」をかいてね。'
      );
    }
    if (!check('KEYWORD', 'ならば')) {
      throw new DnclError(
        `${line}ぎょうめ：「${kwName}」のうしろに「ならば:」がみつからないよ！`,
        line,
        'syntax',
        `「${kwName} じょうけん ならば:」のかたちになっているか かくにんしてね。`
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
        `${line}ぎょうめ：くり返しの文に「から」がみつからないよ！`,
        line,
        'syntax',
        'れい：「i を 1 から 5 まで 1 ずつ増やしながら繰り返す:」'
      );
    }
    advance(); // から

    const end = parseExpression();
    if (!check('KEYWORD', 'まで')) {
      throw new DnclError(
        `${line}ぎょうめ：くり返しの文に「まで」がみつからないよ！`,
        line,
        'syntax',
        'れい：「i を 1 から 5 まで 1 ずつ増やしながら繰り返す:」'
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
          `${line}ぎょうめ：いくつずつ変えるかのうしろに「ずつ」をつけてね！`,
          line,
          'syntax',
          'れい：「1 ずつ増やしながら繰り返す:」'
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
        `${line}ぎょうめ：「増やしながら繰り返す:」または「減らしながら繰り返す:」がみつからないよ！`,
        line,
        'syntax',
        '「ずつ」のうしろに「増やしながら繰り返す:」か「減らしながら繰り返す:」をつけてね。'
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
        `${line}ぎょうめ：「関数」のうしろに 関数の名まえをかいてね！`,
        line,
        'syntax',
        'れい：「関数 たしざん(a, b):」'
      );
    }
    const nameTok = advance();

    if (!check('LPAREN')) {
      throw new DnclError(
        `${line}ぎょうめ：関数「${nameTok.value}」のうしろに「( )」をつけてね！`,
        line,
        'syntax',
        `れい：「関数 ${nameTok.value}(x):」`
      );
    }
    advance(); // (

    const params = [];
    if (!check('RPAREN')) {
      while (true) {
        if (!check('IDENT')) {
          throw new DnclError(
            `${line}ぎょうめ：関数「${nameTok.value}」のカッコのなかには 引数（へんすう名）をかいてね！`,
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
        `${line}ぎょうめ：関数「${nameTok.value}」の「)」がとじられていないよ！`,
        line,
        'syntax'
      );
    }
    advance(); // )

    expectColonAndNewline(line);
    const body = parseBlock(line);
    return { type: 'FuncDef', name: nameTok.value, params, body, line };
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
            `${parenTok.line}ぎょうめ：「( )」のまえに 関数の名まえをかいてね！`,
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
            `${parenTok.line}ぎょうめ：「${expr.name}(...)」の「)」がとじられていないよ！`,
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
            `${brTok.line}ぎょうめ：「[ ]」のなかに 何ばんめかのすうじ（そえ字）をいれてね！`,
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
            `${brTok.line}ぎょうめ：「[」のとじかっこ「]」がみつからないよ！`,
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
          `${tok.line}ぎょうめ：「( )」のなかみが からっぽだよ！`,
          tok.line,
          'syntax'
        );
      }
      const expr = parseExpression();
      if (!check('RPAREN')) {
        throw new DnclError(
          `${tok.line}ぎょうめ：「(」のとじかっこ「)」がみつからないよ！`,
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
          `${tok.line}ぎょうめ：配列の「]」がとじられていないよ！`,
          tok.line,
          'syntax'
        );
      }
      advance();
      return { type: 'ArrayLiteral', elements, line: tok.line };
    }

    throw new DnclError(
      `${tok.line}ぎょうめ：ここには けいさんの式や あたい がひつようだよ！`,
      tok.line,
      'syntax',
      '記号のかきまちがいや、式がとちゅうで終わっていないか みてみよう。'
    );
  }

  return parseProgram();
}
