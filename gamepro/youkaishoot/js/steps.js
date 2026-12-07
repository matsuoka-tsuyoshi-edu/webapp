/**
 * steps.js
 * 中学生向け「妖怪退散！お札シューティング」スモールステップ定義（全7ステージ・単一の弾・全ステージ解放）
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
    desc: '「◀ 左」「右 ▶」ボタンで自機（青い■）が動くようにブロックを組み、左右の★マーカー（x = -120, +120）にふれよう！',
    hint: '「◀ 左が押されているとき」の中に「自機の x を (-5) 変える」、「右 ▶が押されているとき」の中に「自機の x を (5) 変える」を入れて「▶ 実行」を押してみよう。',
    clearMessage: '正解！右がプラス（＋）、左がマイナス（－）のx座標で自機を動かせるようになったね！',
    goalType: 'move_lr',
    maxShots: 0,
    toolboxMode: 'step1',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="15" y="15"></block>
        <block type="event_right_pressed" x="15" y="135"></block>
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
    desc: '今のままだと画面の外へ消えてしまうよ（バグ）。「もし 自機のx座標 > -160 なら」の不等式で、左右の端でピタッと止めよう！',
    hint: '左へ動かす前に「もし [自機の x座標] > [-160] なら」、右へ動かす前に「もし [自機の x座標] < [160] なら」を入れてみよう。そして左右の端マーカーにタッチ！',
    clearMessage: '正解！デバッグ大成功！不等式（x > -160, x < 160）を使って、動ける範囲（変域）をコントロールできたね！',
    goalType: 'bounds',
    maxShots: 0,
    toolboxMode: 'step2',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="15" y="15">
          <statement name="DO">
            <block type="act_player_move_x">
              <value name="DX"><shadow type="math_number"><field name="NUM">-5</field></shadow></value>
            </block>
          </statement>
        </block>
        <block type="event_right_pressed" x="15" y="140">
          <statement name="DO">
            <block type="act_player_move_x">
              <value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value>
            </block>
          </statement>
        </block>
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
    desc: '「🧿 お札」ボタンでお札を1枚出し、毎コマ y座標 を +7 ずつ増やして上空のテスト標的（y = +90）まで飛ばそう！',
    hint: '「お札が押されたとき」に「お札を1枚まっすぐ上に出す」を、「お札が飛んでいるとき（毎コマ）」に「お札の y を (7) 変える」を入れて「▶ 実行」→「🧿 お札をはなつ」！',
    clearMessage: '正解！毎コマ一定の割合で y が増える動きは、まさに数学の「1次関数（y = y₀ + vt）」そのものだね！',
    goalType: 'shoot_target',
    maxShots: 1,
    toolboxMode: 'step3',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="15" y="15">
          <statement name="DO">
            <block type="ctrl_if">
              <value name="COND"><block type="cond_compare"><field name="OP">&gt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">-160</field></shadow></value></block></value>
              <statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">-5</field></shadow></value></block></statement>
            </block>
          </statement>
        </block>
        <block type="event_right_pressed" x="15" y="145">
          <statement name="DO">
            <block type="ctrl_if">
              <value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">160</field></shadow></value></block></value>
              <statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block></statement>
            </block>
          </statement>
        </block>
        <block type="event_shoot_pressed" x="15" y="275"></block>
        <block type="event_ofuda_step" x="15" y="375"></block>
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
    desc: '今のままだとお札が妖怪をすり抜けてしまうよ！「お札と妖怪のきょり < 26」なら妖怪を退散させ、3体の妖怪をすべて退散させよう！',
    hint: '「お札が飛んでいるとき（毎コマ）」の中で、yを増やした後に「もし [お札と妖怪のきょり] < [26] なら」を入れ、その中に「当たった妖怪を退散させ お札を消す」「スコアを100点ふやす」を入れよう！',
    clearMessage: '正解！お札が当たって妖怪が逃げていったね！2点間の距離（三平方の定理）で当たり判定が作れるんだ！',
    goalType: 'banish_static',
    maxShots: 1,
    toolboxMode: 'step4',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="15" y="15">
          <statement name="DO">
            <block type="ctrl_if">
              <value name="COND"><block type="cond_compare"><field name="OP">&gt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">-160</field></shadow></value></block></value>
              <statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">-5</field></shadow></value></block></statement>
            </block>
          </statement>
        </block>
        <block type="event_right_pressed" x="15" y="140">
          <statement name="DO">
            <block type="ctrl_if">
              <value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">160</field></shadow></value></block></value>
              <statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block></statement>
            </block>
          </statement>
        </block>
        <block type="event_shoot_pressed" x="15" y="265">
          <statement name="DO"><block type="act_spawn_ofuda_simple"></block></statement>
        </block>
        <block type="event_ofuda_step" x="15" y="355">
          <statement name="DO">
            <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">7</field></shadow></value></block>
          </statement>
        </block>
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
    desc: '8体の妖怪が隊列で登場！横に動かして、画面の端についたら向きを反転して1段下にさげるプログラムを組んで全員退散させよう！',
    hint: '「妖怪の隊列が動くとき（毎コマ）」の中に「妖怪の隊列を横に (1.6) 動かす」を入れ、さらに「もし [妖怪が画面の端についた] なら」の中に「向きを反転し下に (20) 下げる」を入れよう！',
    clearMessage: '正解！まさにインベーダーゲームのような隊列の動きができたね！あと少しでゲーム完成だ！',
    goalType: 'invader_basic',
    maxShots: 1,
    toolboxMode: 'step5',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="15" y="15">
          <statement name="DO"><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&gt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">-160</field></shadow></value></block></value><statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">-5</field></shadow></value></block></statement></block></statement>
        </block>
        <block type="event_right_pressed" x="15" y="135">
          <statement name="DO"><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">160</field></shadow></value></block></value><statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block></statement></block></statement>
        </block>
        <block type="event_shoot_pressed" x="15" y="255">
          <statement name="DO"><block type="act_spawn_ofuda_simple"></block></statement>
        </block>
        <block type="event_ofuda_step" x="15" y="340">
          <statement name="DO">
            <block type="act_ofuda_move_y">
              <value name="DY"><shadow type="math_number"><field name="NUM">8</field></shadow></value>
              <next>
                <block type="ctrl_if">
                  <value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_ofuda_youkai_dist"></block></value><value name="B"><shadow type="math_number"><field name="NUM">26</field></shadow></value></block></value>
                  <statement name="DO">
                    <block type="act_banish_youkai"><next><block type="act_add_score"><value name="PTS"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block></next></block>
                  </statement>
                </block>
              </next>
            </block>
          </statement>
        </block>
        <block type="event_youkai_step" x="15" y="510"></block>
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
    desc: '妖怪の「おどかし玉」攻撃（確率）と「防衛ライン」を追加しよう！上空を横切るレア妖怪にもお札を当てて、15体すべて退散させれば完全クリア！',
    hint: '「妖怪の攻撃・防衛チェック（毎コマ）」に「確率 (2)%で おどかし玉を落とす」「おどかし玉が当たったら集中力 -1」「防衛ライン到達でやり直しにする」の3つを入れてみよう！',
    clearMessage: '完全制覇おめでとう！！ゼロからスモールステップで、立派なインベーダー風・妖怪退散シューティングを自分の手で作り上げたね！',
    goalType: 'full_game',
    maxShots: 1,
    toolboxMode: 'full',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="15" y="15">
          <statement name="DO"><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&gt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">-160</field></shadow></value></block></value><statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">-5</field></shadow></value></block></statement></block></statement>
        </block>
        <block type="event_right_pressed" x="15" y="135">
          <statement name="DO"><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">160</field></shadow></value></block></value><statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block></statement></block></statement>
        </block>
        <block type="event_shoot_pressed" x="15" y="255">
          <statement name="DO"><block type="act_spawn_ofuda_simple"></block></statement>
        </block>
        <block type="event_ofuda_step" x="15" y="340">
          <statement name="DO">
            <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">8</field></shadow></value>
              <next><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_ofuda_youkai_dist"></block></value><value name="B"><shadow type="math_number"><field name="NUM">26</field></shadow></value></block></value><statement name="DO"><block type="act_banish_youkai"><next><block type="act_add_score"><value name="PTS"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block></next></block></statement></block></next>
            </block>
          </statement>
        </block>
        <block type="event_youkai_step" x="15" y="505">
          <statement name="DO">
            <block type="act_youkai_move_group"><value name="SPEED"><shadow type="math_number"><field name="NUM">1.8</field></shadow></value>
              <next><block type="ctrl_if"><value name="COND"><block type="cond_youkai_edge"></block></value><statement name="DO"><block type="act_youkai_turn_drop"><value name="DROP"><shadow type="math_number"><field name="NUM">20</field></shadow></value></block></statement></block></next>
            </block>
          </statement>
        </block>
        <block type="event_youkai_attack" x="15" y="645"></block>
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
    desc: '「🖼 画像」ボタンから自分の描いた妖怪画像を読み込んで、お札のスピード・妖怪の速さ・敵の数などを自由に改造して遊ぼう！',
    hint: 'お札の速さ（yを+12など）や妖怪の動き（横に2.5動かすなど）を変えると、ゲームの難易度や手触りが大きく変わるよ！',
    clearMessage: '',
    goalType: 'free',
    maxShots: 1,
    toolboxMode: 'full',
    defaultXml: `
      <xml>
        <block type="event_left_pressed" x="15" y="15">
          <statement name="DO"><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&gt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">-160</field></shadow></value></block></value><statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">-6</field></shadow></value></block></statement></block></statement>
        </block>
        <block type="event_right_pressed" x="15" y="135">
          <statement name="DO"><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_player_x"></block></value><value name="B"><shadow type="math_number"><field name="NUM">160</field></shadow></value></block></value><statement name="DO"><block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">6</field></shadow></value></block></statement></block></statement>
        </block>
        <block type="event_shoot_pressed" x="15" y="255">
          <statement name="DO"><block type="act_spawn_ofuda_simple"></block></statement>
        </block>
        <block type="event_ofuda_step" x="15" y="340">
          <statement name="DO">
            <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">9</field></shadow></value>
              <next><block type="ctrl_if"><value name="COND"><block type="cond_compare"><field name="OP">&lt;</field><value name="A"><block type="val_ofuda_youkai_dist"></block></value><value name="B"><shadow type="math_number"><field name="NUM">26</field></shadow></value></block></value><statement name="DO"><block type="act_banish_youkai"><next><block type="act_add_score"><value name="PTS"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block></next></block></statement></block></next>
            </block>
          </statement>
        </block>
        <block type="event_youkai_step" x="15" y="505">
          <statement name="DO">
            <block type="act_youkai_move_group"><value name="SPEED"><shadow type="math_number"><field name="NUM">1.8</field></shadow></value>
              <next><block type="ctrl_if"><value name="COND"><block type="cond_youkai_edge"></block></value><statement name="DO"><block type="act_youkai_turn_drop"><value name="DROP"><shadow type="math_number"><field name="NUM">20</field></shadow></value></block></statement></block></next>
            </block>
          </statement>
        </block>
        <block type="event_youkai_attack" x="15" y="645">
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
        <block type="event_left_pressed"></block>
        <block type="event_right_pressed"></block>
        <block type="ctrl_if"></block>
        <block type="cond_compare"><field name="OP">&gt;</field></block>
        <block type="val_player_x"></block>
        <block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block>
        <block type="math_number"><field name="NUM">-160</field></block>
        <block type="math_number"><field name="NUM">160</field></block>
      </xml>
    `;
  }
  if (mode === 'step3') {
    return `
      <xml id="toolbox">
        <block type="event_shoot_pressed"></block>
        <block type="event_ofuda_step"></block>
        <block type="act_spawn_ofuda_simple"></block>
        <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">7</field></shadow></value></block>
        <block type="event_left_pressed"></block>
        <block type="event_right_pressed"></block>
        <block type="ctrl_if"></block>
        <block type="cond_compare"></block>
        <block type="val_player_x"></block>
        <block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block>
        <block type="math_number"><field name="NUM">7</field></block>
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
        <block type="event_shoot_pressed"></block>
        <block type="event_ofuda_step"></block>
        <block type="act_spawn_ofuda_simple"></block>
        <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">7</field></shadow></value></block>
        <block type="math_number"><field name="NUM">26</field></block>
      </xml>
    `;
  }
  if (mode === 'step5') {
    return `
      <xml id="toolbox">
        <block type="event_youkai_step"></block>
        <block type="act_youkai_move_group"><value name="SPEED"><shadow type="math_number"><field name="NUM">1.6</field></shadow></value></block>
        <block type="ctrl_if"></block>
        <block type="cond_youkai_edge"></block>
        <block type="act_youkai_turn_drop"><value name="DROP"><shadow type="math_number"><field name="NUM">20</field></shadow></value></block>
        <block type="act_banish_youkai"></block>
        <block type="act_add_score"><value name="PTS"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block>
        <block type="math_number"><field name="NUM">20</field></block>
      </xml>
    `;
  }

  // full (Step 6 & 7)
  return `
    <xml id="toolbox">
      <block type="event_youkai_attack"></block>
      <block type="act_youkai_drop_scare"><value name="PCT"><shadow type="math_number"><field name="NUM">2</field></shadow></value></block>
      <block type="act_player_hit_check"></block>
      <block type="act_game_over_defense"></block>
      <block type="cond_youkai_defense"></block>
      <block type="event_left_pressed"></block>
      <block type="event_right_pressed"></block>
      <block type="event_shoot_pressed"></block>
      <block type="event_ofuda_step"></block>
      <block type="event_youkai_step"></block>
      <block type="ctrl_if"></block>
      <block type="cond_compare"></block>
      <block type="cond_youkai_edge"></block>
      <block type="val_player_x"></block>
      <block type="val_ofuda_youkai_dist"></block>
      <block type="act_player_move_x"><value name="DX"><shadow type="math_number"><field name="NUM">5</field></shadow></value></block>
      <block type="act_spawn_ofuda_simple"></block>
      <block type="act_ofuda_move_y"><value name="DY"><shadow type="math_number"><field name="NUM">8</field></shadow></value></block>
      <block type="act_banish_youkai"></block>
      <block type="act_add_score"><value name="PTS"><shadow type="math_number"><field name="NUM">100</field></shadow></value></block>
      <block type="act_youkai_move_group"><value name="SPEED"><shadow type="math_number"><field name="NUM">1.8</field></shadow></value></block>
      <block type="act_youkai_turn_drop"><value name="DROP"><shadow type="math_number"><field name="NUM">20</field></shadow></value></block>
      <block type="math_number"><field name="NUM">10</field></block>
    </xml>
  `;
};
