/**
 * steps.js
 * 小学5年算数「正多角形」スモールステップ定義・ツールボックス・解説データ
 */
window.TakakukeiApp = window.TakakukeiApp || {};

window.TakakukeiApp.STEPS = [
  {
    id: 1,
    shortName: '1. 線',
    title: 'ステップ1：まっすぐな線を かこう',
    badge: 'ステップ 1',
    isSecret: false,
    forcePenOffStart: false,
    hasExplain: false,
    desc: '「◯ 歩うごかす」ブロックの あなに「100」を はめて、まっすぐな線を かこう！',
    hint: '左のリストから「歩うごかす」と「100」をおいて、パチンと合体させてみよう！できたら「▶ じっこう」をおしてね。',
    clearMessage: 'バッチリ！「100 歩うごかす」で まっすぐな線がかけたね！\n（※ 右下の「ペンを下ろしっぱなし」を外すと、「ペンを下ろす／上げる」ブロックもつかえるよ）',
    goalType: 'line',
    drawScale: 2.4,
    startPos: { x: 210, y: 330, angle: -90 },
    toolboxMode: 'step1',
    defaultXml: ''
  },
  {
    id: 2,
    shortName: '2. 角',
    title: 'ステップ2：曲がって「角（かど）」をかこう',
    badge: 'ステップ 2',
    isSecret: false,
    forcePenOffStart: false,
    hasExplain: false,
    desc: '「100 歩うごかす」→「右に 90 度まわす」→「100 歩うごかす」をつなげて、かどを かこう！',
    hint: 'すすんでから「右に 90 度まわす」をいれて、そのあともう一度「100 歩うごかす」をつなげてみよう。',
    clearMessage: '大せいこう！「まわす」ブロックをつかうと、むきをかえて まがることができるね！',
    goalType: 'corner',
    drawScale: 2.2,
    startPos: { x: 100, y: 320, angle: -90 },
    toolboxMode: 'step2',
    defaultXml: ''
  },
  {
    id: 3,
    shortName: '3. 四角形',
    title: 'ステップ3：1辺が 100 の 正方形をかこう',
    badge: 'ステップ 3',
    isSecret: false,
    forcePenOffStart: false,
    hasExplain: true,
    explainPromptOnEnter: false,
    desc: '1辺が 100 の 正方形を かこう！「4 回くりかえす」ブロックをつかうと 短くかけるよ！',
    hint: '正方形は 4回 すすんで、90度ずつ 右に まがるよ。「4 回くりかえす」の中に「100 歩うごかす」と「右に 90 度まわす」をいれてみよう！',
    clearMessage: 'すごい！正方形が かけたね！同じことのくりかえしは「くりかえす」をつかうと カンタンだね！',
    goalType: 'square',
    drawScale: 2.2,
    startPos: { x: 100, y: 320, angle: -90 },
    toolboxMode: 'full',
    defaultXml: ''
  },
  {
    id: 4,
    shortName: '4. 三角形',
    title: 'ステップ4：正三角形を デバッグしよう！',
    badge: 'ステップ 4',
    isSecret: false,
    forcePenOffStart: false,
    hasExplain: true,
    explainAfterTries: 2,
    explainPromptOnEnter: false,
    desc: '今のプログラムは「60度」になっていて、うまくかけないよ（バグ）。まずは「▶ じっこう」をおして、どこがちがうか かんがえよう！',
    hint: 'キャラクターが まっすぐ進む むき（点線）から、外回りに どれくらい まがれば いいか かんがえてみよう！',
    clearMessage: 'やったね！デバッグ大せいこう！三角形の内側の 60度 ではなく、外回りの「120度」まわるのがポイントだね！',
    goalType: 'triangle',
    drawScale: 1.6,
    startPos: { x: 90, y: 315, angle: -90 },
    toolboxMode: 'full',
    // 教科書p.180のバグ体験用初期ブロック（3回くりかえす・100歩・右に60度）
    defaultXml: `
      <xml>
        <block type="custom_repeat" x="10" y="16">
          <value name="TIMES">
            <shadow type="math_number"><field name="NUM">3</field></shadow>
          </value>
          <statement name="DO">
            <block type="move_steps">
              <value name="STEPS">
                <shadow type="math_number"><field name="NUM">100</field></shadow>
              </value>
              <next>
                <block type="turn_degrees">
                  <field name="DIRECTION">RIGHT</field>
                  <value name="DEGREES">
                    <shadow type="math_number"><field name="NUM">60</field></shadow>
                  </value>
                </block>
              </next>
            </block>
          </statement>
        </block>
      </xml>
    `
  },
  {
    id: 5,
    shortName: '5. 六角形',
    title: 'ステップ5【ひみつ】：正六角形をかこう',
    badge: 'ひみつ 1',
    isSecret: true,
    unlockAfter: 4,
    forcePenOffStart: false,
    hasExplain: false,
    explainPromptOnEnter: false,
    desc: 'ひみつのステージへ ようこそ！これまでの 学習を おもいだして、1辺が 100 の 正六角形を じぶんの力で かいてみよう！',
    hint: '',
    clearMessage: 'お見事！ヒントなしで 正六角形が かけたね！つぎは 五角形にちょうせんだ！',
    goalType: 'hexagon',
    drawScale: 1.35,
    startPos: { x: 93, y: 278, angle: -90 },
    toolboxMode: 'full',
    defaultXml: ''
  },
  {
    id: 6,
    shortName: '6. 五角形',
    title: 'ステップ6【ひみつ】：正五角形をかこう',
    badge: 'ひみつ 2',
    isSecret: true,
    unlockAfter: 5,
    forcePenOffStart: false,
    hasExplain: true,
    explainPromptOnEnter: false,
    desc: 'きまり（360 ÷ 辺の数）をつかって、1辺が 100 の 正五角形を かこう！',
    hint: '1周ぐるっとまわると 360度！五角形は 5回まわるから、1回にまわる角度は「360 ÷ 5 ＝ ？度」かな？',
    clearMessage: 'すばらしい！正五角形が かけたね！つぎは いよいよ さいごの「星型（★）」にちょうせんだ！',
    goalType: 'pentagon',
    drawScale: 1.75,
    startPos: { x: 80, y: 298, angle: -90 },
    toolboxMode: 'full',
    defaultXml: ''
  },
  {
    id: 7,
    shortName: '7. 星型',
    title: 'ステップ7【ひみつ】：星型（★）にちょうせん！',
    badge: 'ひみつ 3',
    isSecret: true,
    unlockAfter: 6,
    forcePenOffStart: false,
    hasExplain: true,
    explainPromptOnEnter: false,
    desc: '5回くりかえして、1辺が 100 の 星型（★）を かこう！何回まわるかな？',
    hint: '星のトゲの 内側の角は 36度。だから外回りに「180 − 36 ＝ 144度」ずつ、5回まわってみよう！（長さは 100 がおてほん通りだよ）',
    clearMessage: 'やったね！星型（★）が大せいこう！つぎは さらにふしぎな「ひみつ 4」が あらわれたよ！！',
    goalType: 'star',
    drawScale: 2.5,
    startPos: { x: 85, y: 175, angle: 0 },
    toolboxMode: 'full',
    defaultXml: ''
  },
  {
    id: 8,
    shortName: '8. 七角形',
    title: 'ステップ8【ひみつ】：正七角形をかこう',
    badge: 'ひみつ 4',
    isSecret: true,
    unlockAfter: 7,
    forcePenOffStart: false,
    hasExplain: true,
    explainPromptOnEnter: false,
    desc: 'ひみつのステージ！360 ÷ 7 は わりきれないけど……？ 左に あらわれた「360 ÷ ◯」ブロックを つかって、1辺 100 の 正七角形を かいてみよう！',
    hint: '360 ÷ 7 は わりきれないから、左のリストに出た緑色の「360 ÷ 6」ブロックの「6」を「7」に変えて、「右に ◯ 度まわす」のあなに はめてみよう！（7回・100歩）',
    clearMessage: 'パーフェクト！！わりきれない 360 ÷ 7 ＝ 51.4285...° でも、「360 ÷ 7」ブロックなら ピタッとかけたね！\n全ステージ完全制覇おめでとう！！',
    goalType: 'heptagon',
    drawScale: 1.15,
    startPos: { x: 84, y: 268, angle: -90 },
    toolboxMode: 'advanced',
    defaultXml: ''
  },
  {
    id: 9,
    shortName: 'じゆう',
    title: 'じゆうモード：いろいろな図形・模様をかこう！',
    badge: 'じゆう',
    isSecret: false,
    isFree: true,
    forcePenOffStart: false,
    hasExplain: true,
    explainPromptOnEnter: false,
    desc: 'いろいろな正多角形や模様を自由に作ってみよう！（「8. 七角形」をクリアすると四則演算と「360 ÷ ◯」ブロックも使えるようになるよ！）',
    hint: 'はみだすときは 歩数を「25」や「20」に短くしてみよう。「8. 七角形」クリア後は 緑色の「360 ÷ ◯」や四則演算ブロックも使えるよ！',
    clearMessage: '',
    goalType: 'free',
    drawScale: 1.5,
    startPos: { x: 210, y: 250, angle: -90 },
    toolboxMode: 'advanced',
    defaultXml: ''
  },
  {
    id: 10,
    shortName: '🔵 円をかこう',
    title: '発展①：円をかこう（全6問）',
    badge: 'ひみつ・円',
    isSecret: true,
    unlockAfter: 4,
    isChallenge: true,
    challengeGroup: 'circle',
    forcePenOffStart: false,
    hasExplain: true,
    explainPromptOnEnter: false,
    desc: '辺の数をふやして、円に 近づけてみよう！（※「8. 七角形」クリアで、27角形と「360 ÷ ◯」ブロックも解放！）',
    hint: '',
    clearMessage: '',
    goalType: 'challenge',
    drawScale: 1.5,
    startPos: { x: 210, y: 210, angle: -90 },
    toolboxMode: 'advanced',
    defaultXml: ''
  },
  {
    id: 11,
    shortName: '🎓 6年の学習',
    title: '発展②：6年の学習（全13問）',
    badge: 'ひみつ・6年',
    isSecret: true,
    unlockAfter: 4,
    isChallenge: true,
    challengeGroup: 'grade6',
    forcePenOffStart: false,
    hasExplain: true,
    explainPromptOnEnter: false,
    desc: 'くりかえしの入れ子（二重ループ）など、6年生のプログラミングに挑戦！（「8. 七角形」クリアで四則演算と問題12・13も解放！）',
    hint: '',
    clearMessage: '',
    goalType: 'challenge',
    drawScale: 1.5,
    startPos: { x: 210, y: 210, angle: -90 },
    toolboxMode: 'advanced',
    defaultXml: ''
  }
];

window.TakakukeiApp.getToolboxXml = function (mode, alwaysPenDown) {
  const penBlocks = alwaysPenDown ? '' : `
    <block type="pen_down"></block>
    <block type="pen_up"></block>
  `;

  if (mode === 'step1') {
    return `
      <xml id="toolbox">
        <block type="move_steps"></block>
        ${penBlocks}
        <block type="math_number"><field name="NUM">100</field></block>
      </xml>
    `;
  }

  if (mode === 'step2') {
    return `
      <xml id="toolbox">
        <block type="move_steps">
          <value name="STEPS">
            <shadow type="math_number"><field name="NUM">100</field></shadow>
          </value>
        </block>
        <block type="turn_degrees">
          <field name="DIRECTION">RIGHT</field>
        </block>
        ${penBlocks}
        <block type="math_number"><field name="NUM">10</field></block>
      </xml>
    `;
  }

  const mathArithBlocks = mode === 'advanced' ? `
    <block type="math_arithmetic_kids">
      <field name="OP">DIVIDE</field>
      <value name="A"><shadow type="math_number"><field name="NUM">360</field></shadow></value>
      <value name="B"><shadow type="math_number"><field name="NUM">6</field></shadow></value>
    </block>
    <block type="math_arithmetic_kids">
      <field name="OP">ADD</field>
      <value name="A"><shadow type="math_number"><field name="NUM">10</field></shadow></value>
      <value name="B"><shadow type="math_number"><field name="NUM">10</field></shadow></value>
    </block>
  ` : '';

  return `
    <xml id="toolbox">
      <block type="move_steps">
        <value name="STEPS">
          <shadow type="math_number"><field name="NUM">100</field></shadow>
        </value>
      </block>
      <block type="turn_degrees">
        <field name="DIRECTION">RIGHT</field>
      </block>
      ${penBlocks}
      <block type="custom_repeat">
        <value name="TIMES">
          <shadow type="math_number"><field name="NUM">4</field></shadow>
        </value>
      </block>
      <block type="math_number"><field name="NUM">10</field></block>
      ${mathArithBlocks}
    </xml>
  `;
};
