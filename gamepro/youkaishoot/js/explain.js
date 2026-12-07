/**
 * explain.js
 * 中学生向け「数学×プログラミング」解説コンテンツ（単一の弾・中学数学連携版）
 */
window.YoukaiApp = window.YoukaiApp || {};

window.YoukaiApp.EXPLAINS = {
  step1: {
    title: '📐 ステップ1の数学：平面座標 (x, y) と正負の数',
    html: `
      <div class="explain-box">
        <span class="explain-math-tag">中学1年 数学：正負の数・座標</span>
        <h3>画面の中は「x軸」と「y軸」の座標平面！</h3>
        <p>ゲームのステージは、真ん中を <strong>(0, 0)</strong> とする座標平面になっています。</p>
        <ul>
          <li><strong>右（▶）</strong>へ動く ＝ <code>x</code> に <strong>正の数（+5）</strong> を足す</li>
          <li><strong>左（◀）</strong>へ動く ＝ <code>x</code> に <strong>負の数（-5）</strong> を足す</li>
        </ul>
        <p>最初は「■（四角枠）」で位置関係を考えることで、絵にまどわされず正確に座標の動きを確認できます。</p>
      </div>
    `
  },
  step2: {
    title: '📐 ステップ2の数学：不等式と変域（デバッグ）',
    html: `
      <div class="explain-box">
        <span class="explain-math-tag">中学1〜2年 数学：不等式・変域</span>
        <h3>はみ出しを防ぐ「変域（はんい）」の条件</h3>
        <p>自機が画面から消えてしまうバグは、<strong>不等式</strong>を使って防ぎます。</p>
        <ul>
          <li>左に動く条件：<code>自機の x &gt; -160</code>（-160 より大きいときだけ左へ動かせる）</li>
          <li>右に動く条件：<code>自機の x &lt; 160</code>（160 より小さいときだけ右へ動かせる）</li>
        </ul>
        <p>数学の <strong>-160 ≦ x ≦ 160</strong> という「変域」を、プログラミングでは <code>もし 〜 なら</code> で表します！</p>
      </div>
    `
  },
  step3: {
    title: '📐 ステップ3の数学：1次関数と変化の割合',
    html: `
      <div class="explain-box">
        <span class="explain-math-tag">中学2年 数学：1次関数 y = ax + b</span>
        <h3>1発のお札がまっすぐ飛ぶ式</h3>
        <p>お札が自機の位置 <code>y₀</code> から毎コマ <code>v = 7</code> ずつ上に進むと、<code>t</code> コマ後の高さは</p>
        <p style="font-size:1.05rem;font-weight:800;text-align:center;color:#0f766e;">y(t) = y₀ + 7t</p>
        <p>となります。これは中学2年で習う <strong>1次関数</strong>（変化の割合 = 7 ＝ 速さ）そのものです！<br>
        弾が1発だけのときは、時間が経つと高さがどう変わるかという <strong>「t（時間）」1つの変数</strong> だけで動きを表せます。</p>
      </div>
    `
  },
  step4: {
    title: '📐 ステップ4の数学：2点間の距離（三平方の定理）',
    html: `
      <div class="explain-box">
        <span class="explain-math-tag">中学3年 数学：三平方の定理</span>
        <h3>お札と妖怪がぶつかったか（当たり判定）の計算</h3>
        <p>お札 <code>(x₁, y₁)</code> と妖怪 <code>(x₂, y₂)</code> の距離 <code>d</code> は、直角三角形の斜辺を求める <strong>三平方の定理</strong> で計算しています。</p>
        <p style="font-size:1.02rem;font-weight:800;text-align:center;color:#0f766e;">d = √((x₁ − x₂)² + (y₁ − y₂)²)</p>
        <p>この距離 <code>d</code> が <code>26</code> より小さくなったら「命中！」と判定し、妖怪を傷つけるのではなく<strong>お札の力で「退散！」</strong>させます。</p>
      </div>
    `
  },
  step5: {
    title: '📐 ステップ5のプログラミング：ループと符号の反転',
    html: `
      <div class="explain-box">
        <span class="explain-math-tag">アルゴリズム：状態管理と −1 倍</span>
        <h3>すべての妖怪を同時に動かすしくみ</h3>
        <p>インベーダーゲームでは、配列（リスト）に入った複数の妖怪を毎コマ少しずつ動かします。</p>
        <ul>
          <li>向きを表す変数 <code>dir</code>（右なら <code>+1</code>、左なら <code>-1</code>）を用意する</li>
          <li>誰か1体でも端（<code>|x| ≧ 205</code>）についたら <code>dir = dir × (-1)</code> で向きを逆転し、<code>y</code> を <code>-20</code> 下げる</li>
        </ul>
        <p>マイナスをかけると符号がひっくり返る数学の性質を活かしています！</p>
      </div>
    `
  },
  step6: {
    title: '📐 ステップ6の解説：完成ゲームと確率・防衛ライン',
    html: `
      <div class="explain-box">
        <span class="explain-math-tag">中学2年 数学：確率 ＋ ゲームデザイン</span>
        <h3>確率を使った妖怪の攻撃と勝利条件</h3>
        <ul>
          <li><strong>確率（2%）：</strong>毎コマ 0〜1 の乱数を引き、<code>0.02</code> 未満ならおどかし玉を落とします。</li>
          <li><strong>防衛ライン（不等式）：</strong>妖怪の <code>y ≦ -98</code> になったらやり直しになります。</li>
          <li><strong>単一の弾の戦略性：</strong>画面に出せるお札は1枚ずつなので、「いつ撃つか・どこを狙うか」がインベーダーゲームならではの面白さになります。</li>
          <li><strong>平和的な表現：</strong>お札を当てても倒す（殺す）のではなく「退散！」させて元の世界へ帰すゲーム設計です。</li>
        </ul>
      </div>
    `
  }
};

window.YoukaiApp.mountExplainInteractive = function () {};
