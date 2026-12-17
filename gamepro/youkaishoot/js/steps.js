/**
 * steps.js
 * 中学生向け「妖怪退散！お札シューティング」スモールステップ定義
 * 方法A：既習の動きは裏で動作済みとし、各ステップでは今回学ぶイベント枠（中身は空）のみを組み立てる
 */
window.YoukaiApp = window.YoukaiApp || {};

window.YoukaiApp.STEPS = [
  {
    id: 1,
    shortName: '1. 左右移動',
    title: 'ステップ1：自機を左右に動かそう（座標と正負の数）',
    badge: 'ステップ 1',
    hasExplain: true,
    explainKey: 'step1',
    desc: '「◀ 左」「右 ▶」ボタンで自機（青い■）が動くように空の枠へブロックを組み、左右の★マーカー（x = -120, +120）にふれよう！',
    hint: '「◀ 左が押されているとき」の中に「自機の x を (-5) 変える」、「右 ▶が押されているとき」の中に「自機の x を (5) 変える」を入れて「▶ 実行」を押してみよう。',
    clearMessage: '正解！右がプラス（＋）、左がマイナス（－）のx座標で自機を動かせるようになったね！',
    goalType: 'move_lr',
    baseLevel: 0,
    maxShots: 0,
    toolboxMode: 'step1',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="20" y="20"></block>
        <block type="event_right_pressed" x="20" y="150"></block>
      </xml>
    `
  },
  {
    id: 2,
    shortName: '2. 画面のはし',
    title: 'ステップ2：画面からはみ出さないようにしよう（不等式）',
    badge: 'ステップ 2',
    hasExplain: true,
    explainKey: 'step2',
    desc: 'はみ出さずに左右の端まで動けるよう、「もし 自機のx座標 > -160 なら」「< 160 なら」を使って空の枠を完成させよう！',
    hint: '左の枠の中に「もし [自機の x座標] > [-160] なら { 自機の x を (-5) 変える }」、右の枠の中に「もし [自機の x座標] < [160] なら { 自機の x を (5) 変える }」を入れて、左右の★にタッチしよう！',
    clearMessage: '正解！不等式（x > -160, x < 160）を使って、動ける範囲（変域）をコントロールできたね！',
    goalType: 'bounds',
    baseLevel: 0,
    maxShots: 0,
    toolboxMode: 'step2',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="20" y="20"></block>
        <block type="event_right_pressed" x="20" y="150"></block>
      </xml>
    `
  },
  {
    id: 3,
    shortName: '3. お札をはなつ',
    title: 'ステップ3：お札をまっすぐ飛ばそう（1次関数・変化の割合）',
    badge: 'ステップ 3',
    hasExplain: true,
    explainKey: 'step3',
    desc: '左右移動は完成済み！空の2つの枠を使って、「🧿 お札」ボタンでお札を1枚出し、毎コマ y座標 を +7 ずつ増やして上空の標的（y = +90）まで飛ばそう！',
    hint: '「お札が押されたとき」に「お札を1枚まっすぐ上に出す」を、「お札が飛んでいるとき（毎コマ）」に「お札の y を (7) 変える」を入れて「▶ 実行」→「🧿 お札をはなつ」！',
    clearMessage: '正解！毎コマ一定の割合で y が増える動きは、まさに数学の「1次関数（y = y₀ + vt）」そのものだね！',
    goalType: 'shoot_target',
    baseLevel: 2,
    maxShots: 1,
    toolboxMode: 'step3',
    defaultXml: `
      <xml>
        <block type="event_shoot_pressed" x="20" y="20"></block>
        <block type="event_ofuda_step" x="20" y="150"></block>
      </xml>
    `
  },
  {
    id: 4,
    shortName: '4. 妖怪退散',
    title: 'ステップ4：当たり判定で妖怪を「退散」させよう（距離と三平方）',
    badge: 'ステップ 4',
    hasExplain: true,
    explainKey: 'step4',
    desc: '移動・発射・お札の飛び方は完成済み！空の枠に「お札と妖怪のきょり < 26」の当たり判定を組み、3体の妖怪をすべて退散させよう！',
    hint: '「お札が飛んでいるとき（毎コマ）」の中に「もし [お札と妖怪のきょり] < [26] なら」を入れ、その中に「当たった妖怪を退散させ お札を消す」「スコアを100点ふやす」を入れよう！',
    clearMessage: '正解！お札が当たって妖怪が逃げていったね！2点間の距離（三平方の定理）で当たり判定が作れるんだ！',
    goalType: 'banish_static',
    baseLevel: 3,
    maxShots: 1,
    toolboxMode: 'step4',
    defaultXml: `
      <xml>
        <block type="event_ofuda_step" x="20" y="20"></block>
      </xml>
    `
  },
  {
    id: 5,
    shortName: '5. 隊列の動き',
    title: 'ステップ5：インベーダーのように隊列を動かそう（反転と折り返し）',
    badge: 'ステップ 5',
    hasExplain: true,
    explainKey: 'step5',
    desc: '自機とお札の処理は完成済み！空の枠に「8体の妖怪が横に動き、画面の端についたら向きを反転して1段下にさがる」プログラムを組もう！',
    hint: '「妖怪の隊列が動くとき（毎コマ）」の中に「妖怪の隊列を横に (1.6) 動かす」を入れ、その下に「もし [妖怪が画面の端についた] なら { 向きを反転し 下に (20) 下げる }」を入れよう！',
    clearMessage: '正解！まさにインベーダーゲームのような隊列の動きができたね！あと少しでゲーム完成だ！',
    goalType: 'invader_basic',
    baseLevel: 4,
    maxShots: 1,
    toolboxMode: 'step5',
    defaultXml: `
      <xml>
        <block type="event_youkai_step" x="20" y="20"></block>
      </xml>
    `
  },
  {
    id: 6,
    shortName: '6. 完成ゲーム',
    title: 'ステップ6【集大成】：妖怪退散インベーダーを完成させよう！',
    badge: '集大成',
    hasExplain: true,
    explainKey: 'step6',
    desc: '隊列の動きまでは完成済み！最後の空枠に「おどかし玉（確率）」と「防衛ライン」の判定を入れて、15体の妖怪とレア妖怪を退散させよう！',
    hint: '「妖怪の攻撃・防衛チェック（毎コマ）」の中に「確率 (2)% で おどかし玉を落とす」「おどかし玉が当たったら集中力 -1」「防衛ライン到達でやり直しにする」の3つを入れよう！',
    clearMessage: '完全制覇おめでとう！！スモールステップをすべてクリアし、自分の手でインベーダー風・妖怪退散シューティングを完成させたね！',
    goalType: 'full_game',
    baseLevel: 5,
    maxShots: 1,
    toolboxMode: 'step6',
    defaultXml: `
      <xml>
        <block type="event_youkai_attack" x="20" y="20"></block>
      </xml>
    `
  },
  {
    id: 7,
    shortName: 'じゆう制作',
    title: '自由制作モード：自分の妖怪絵＆オリジナルルールで遊ぼう！',
    badge: '自由制作',
    isFree: true,
    hasExplain: true,
    explainKey: 'step6',
    desc: '全ブロック解放！「🖼 画像」ボタンから自分の描いた妖怪画像を読み込んで、スピード・敵の数・ルールを自由に改造して遊ぼう！',
    hint: 'お札の速さ（yを+12など）や妖怪の動き（横に2.5動かすなど）を変えると、ゲームの難易度や手触りが大きく変わるよ！',
    clearMessage: '',
    goalType: 'free',
    baseLevel: 0,
    maxShots: 1,
    toolboxMode: 'full',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="20" y="20">
          <statement name="DO"><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&gt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">-160</field></shadow></value></block></value><statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">-6</field></shadow></value></block></statement></block></statement>
        </block>
        <block type="event_right_pressed" x="20" y="200">
          <statement name="DO"><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">160</field></shadow></value></block></value><statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">6</field></shadow></value></block></statement></block></statement>
        </block>
        <block type="event_shoot_pressed" x="20" y="380">
          <statement name="DO"><block type="act_spawn_ofuda_simple"></block></statement>
        </block>
        <block type="event_ofuda_step" x="20" y="510">
          <statement name="DO">
            <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">9</field></shadow></value>
              <next><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_ofuda_youkai_dist"></block></value><value name="B"><shadow type="math_number"><field name="NUM">26</field></shadow></value></block></value><statement name="DO"><block type="act_banish_youkai"><next><block type="act_add_score"><value name="PTS"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block></next></block></statement></block></next>
            </block>
          </statement>
        </block>
        <block type="event_youkai_step" x="20" y="750">
          <statement name="DO">
            <block type="act_youkai_move_group"><value name="SPEED"><shadow type="math_number"><field name="NUM">1.8</field></shadow></value>
              <next><block type="ctrl_if"><value name="COND"><block type="cond_youkai_edge"></block></value><statement name="DO"><block type="act_youkai_turn_drop"><value name="DROP"><shadow type="math_number"><field name="NUM">20</field></shadow></value></block></statement></block></next>
            </block>
          </statement>
        </block>
        <block type="event_youkai_attack" x="20" y="960">
          <statement name="DO">
            <block type="act_youkai_drop_scare"><value name="PCT"><shadow type="math_number"><field name="NUM">2</field></shadow></value>
              <next><block type="act_player_hit_check"><next><block type="act_game_over_defense"></block></next></block></next>
            </block>
          </statement>
        </block>
      </xml>
    `
  }
];

window.YoukaiApp.getToolboxXml = function (mode) {
  if (mode === 'step1') {
    return `
      <xml id="toolbox">
        <block type="event_left_pressed"></block>
        <block type="event_right_pressed"></block>
        <block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block>
        <block type="math_number"><field name="NUM">-5</field></block>
        <block type="math_number"><field name="NUM">5</field></block>
      </xml>
    `;
  }
  if (mode === 'step2') {
    return `
      <xml id="toolbox">
        <block type="ctrl_if"></block>
        <block type="cond_compare"><field name="OP">&gt;</field></block>
        <block type="val_player_x"></block>
        <block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block>
        <block type="math_number"><field name="NUM">-160</field></block>
        <block type="math_number"><field name="NUM">160</field></block>
        <block type="math_number"><field name="NUM">-5</field></block>
        <block type="math_number"><field name="NUM">5</field></block>
        <block type="event_left_pressed"></block>
        <block type="event_right_pressed"></block>
      </xml>
    `;
  }
  if (mode === 'step3') {
    return `
      <xml id="toolbox">
        <block type="act_spawn_ofuda_simple"></block>
        <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">7</field></shadow></value></block>
        <block type="math_number"><field name="NUM">7</field></block>
        <block type="event_shoot_pressed"></block>
        <block type="event_ofuda_step"></block>
      </xml>
    `;
  }
  if (mode === 'step4') {
    return `
      <xml id="toolbox">
        <block type="ctrl_if"></block>
        <block type="cond_compare"><field name="OP">&lt;</field></block>
        <block type="val_ofuda_youkai_dist"></block>
        <block type="act_banish_youkai"></block>
        <block type="act_add_score"><value name="PTS"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block>
        <block type="math_number"><field name="NUM">26</field></block>
        <block type="math_number"><field name="NUM">100</field></block>
        <block type="event_ofuda_step"></block>
      </xml>
    `;
  }
  if (mode === 'step5') {
    return `
      <xml id="toolbox">
        <block type="act_youkai_move_group"><value name="SPEED"><shadow type="math_number"><field name="NUM">1.6</field></shadow></value></block>
        <block type="ctrl_if"></block>
        <block type="cond_youkai_edge"></block>
        <block type="act_youkai_turn_drop"><value name="DROP"><shadow type="math_number"><field name="NUM">20</field></shadow></value></block>
        <block type="math_number"><field name="NUM">1.6</field></block>
        <block type="math_number"><field name="NUM">20</field></block>
        <block type="event_youkai_step"></block>
      </xml>
    `;
  }
  if (mode === 'step6') {
    return `
      <xml id="toolbox">
        <block type="act_youkai_drop_scare"><value name="PCT"><shadow type="math_number"><field name="NUM">2</field></shadow></value></block>
        <block type="act_player_hit_check"></block>
        <block type="act_game_over_defense"></block>
        <block type="math_number"><field name="NUM">2</field></block>
        <block type="event_youkai_attack"></block>
      </xml>
    `;
  }

  // full (Step 7 じゆう制作)
  return `
    <xml id="toolbox">
      <block type="event_left_pressed"></block>
      <block type="event_right_pressed"></block>
      <block type="event_shoot_pressed"></block>
      <block type="event_ofuda_step"></block>
      <block type="event_youkai_step"></block>
      <block type="event_youkai_attack"></block>
      <block type="ctrl_if"></block>
      <block type="cond_compare"></block>
      <block type="cond_youkai_edge"></block>
      <block type="cond_youkai_defense"></block>
      <block type="val_player_x"></block>
      <block type="val_ofuda_youkai_dist"></block>
      <block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block>
      <block type="act_spawn_ofuda_simple"></block>
      <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">8</field></shadow></value></block>
      <block type="act_banish_youkai"></block>
      <block type="act_add_score"><value name="PTS"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block>
      <block type="act_youkai_move_group"><value name="SPEED"><shadow type="math_number"><field name="NUM">1.8</field></shadow></value></block>
      <block type="act_youkai_turn_drop"><value name="DROP"><shadow type="math_number"><field name="NUM">20</field></shadow></value></block>
      <block type="act_youkai_drop_scare"><value name="PCT"><shadow type="math_number"><field name="NUM">2</field></shadow></value></block>
      <block type="act_player_hit_check"></block>
      <block type="act_game_over_defense"></block>
      <block type="math_number"><field name="NUM">10</field></block>
    </xml>
  `;
};
