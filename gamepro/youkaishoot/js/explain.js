/**
 * explain.js
 * 中学生向け「数学×プログラミング」解説コンテンツ＋偏微分インタラクティブ図解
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
        お札が1枚だけのときは、時間が経つとどう動くかという <strong>「t（時間）」1つの変数</strong> だけを考えればOKです。</p>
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
    title: '📐 ステップ6の数学：複数のお札と「偏微分（高校数学）」のヒミツ！',
    hasPartialSim: true,
    html: `
      <div class="explain-box">
        <span class="explain-math-tag">中学数学 ＋ 高校数学（三角比・偏微分）への架け橋</span>
        <h3>お札が「1つ」のときと「複数」のときで何が変わる？</h3>
        <p><strong>1つだけ（ステップ3）</strong>のときは、位置を決める変数は <strong>時間 t の1つだけ</strong>（<code>y(t) = y₀ + vt</code>）。<br>
        ところが、<strong>複数の弾（3方向ショットや連射弾）</strong>になると、位置を決める変数が <strong>「時間 t」と「発射角度 θ（または何発目か）」の2つ以上</strong> に増えます！</p>
        <p style="font-weight:800;text-align:center;color:#1e1b4b;background:#eef2ff;padding:8px;border-radius:8px;">
          x(t, θ) = v · t · sinθ　／　y(t, θ) = y₀ + v · t · cosθ
        </p>
      </div>
      <div class="explain-highschool-box">
        <h3 style="margin-top:0;color:#92400e;">🎓 高校数学の「偏微分（へんびぶん）」ってなに？</h3>
        <p style="margin-bottom:8px;">変数が2つ以上あるとき、<strong>「片方を固定（ストップ）して、もう片方だけを少し動かしたらどう変化するか」</strong>を調べるのが高校・大学で学ぶ <strong>偏微分</strong>（記号：∂）です！</p>
        <ul style="margin:0 0 8px 0;padding-left:20px;">
          <li><strong>角度 θ を固定して時間 t だけ動かす（∂x/∂t, ∂y/∂t）：</strong><br>→ 1枚のお札が飛んでいく <strong>「速度ベクトル（進路）」</strong> がわかる！</li>
          <li><strong>時間 t を固定して角度 θ だけ動かす（∂x/∂θ, ∂y/∂θ）：</strong><br>→ 同じ瞬間の複数のお札が横にどれくらい広がるか <strong>「弾幕の広がり方（波の向き）」</strong> がわかる！</li>
        </ul>
        <p style="margin:0;font-size:0.84rem;color:#78350f;">下のシミュレーターで <strong>t</strong> と <strong>θ</strong> のスライダーを動かして体感してみよう！</p>
      </div>
      <div class="partial-sim-wrap">
        <canvas id="partialSimCanvas" width="240" height="200" style="background:#020617;border-radius:8px;border:1px solid #334155;"></canvas>
        <div class="partial-sim-controls">
          <label>時間 t（経過コマ）：<strong id="simTVal">14</strong>
            <input type="range" id="simTRange" min="2" max="24" value="14">
          </label>
          <label>注目する角度 θ（度）：<strong id="simThetaVal">18°</strong>
            <input type="range" id="simThetaRange" min="-45" max="45" step="3" value="18">
          </label>
          <div id="simReadout" style="font-size:0.78rem;color:#cbd5e1;line-height:1.45;"></div>
        </div>
      </div>
    `
  },
  step7: {
    title: '📐 ステップ7の解説：完成ゲームと確率・防衛ライン',
    html: `
      <div class="explain-box">
        <span class="explain-math-tag">中学2年 数学：確率 ＋ ゲームデザイン</span>
        <h3>確率を使った妖怪の攻撃と勝利条件</h3>
        <ul>
          <li><strong>確率（2%）：</strong>毎コマ 0〜1 の乱数を引き、<code>0.02</code> 未満ならおどかし玉を落とします。</li>
          <li><strong>防衛ライン（不等式）：</strong>妖怪の <code>y ≦ -98</code> になったらやり直しになります。</li>
          <li><strong>平和的な表現：</strong>お札を当てても倒す（殺す）のではなく「退散！」させて元の世界へ帰すゲーム設計です。</li>
        </ul>
      </div>
    `
  }
};

window.YoukaiApp.mountExplainInteractive = function (container) {
  const canvas = container.querySelector('#partialSimCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const tRange = container.querySelector('#simTRange');
  const thetaRange = container.querySelector('#simThetaRange');
  const tVal = container.querySelector('#simTVal');
  const thetaVal = container.querySelector('#simThetaVal');
  const readout = container.querySelector('#simReadout');

  function draw() {
    const t = Number(tRange.value);
    const deg = Number(thetaRange.value);
    tVal.textContent = String(t);
    thetaVal.textContent = deg + '°';

    const w = canvas.width;
    const h = canvas.height;
    const ox = w / 2;
    const oy = h - 22;
    const v = 6.5;

    ctx.clearRect(0, 0, w, h);

    // 等時間円弧（t固定でθを動かした軌跡 = ∂/∂θ 方向）
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox, oy, v * t, -Math.PI * 0.8, -Math.PI * 0.2);
    ctx.stroke();

    // 3方向の線（θ固定でtを動かした軌跡 = ∂/∂t 方向）
    [-deg, 0, deg].forEach((d, idx) => {
      const rad = (d * Math.PI) / 180;
      const px = ox + v * t * Math.sin(rad);
      const py = oy - v * t * Math.cos(rad);

      ctx.strokeStyle = idx === 2 ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = idx === 2 ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(px, py);
      ctx.stroke();

      // お札の点
      ctx.fillStyle = idx === 2 ? '#fef08a' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(px, py, idx === 2 ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // 注目お札での接線ベクトル（∂/∂t と ∂/∂θ）
    const rad = (deg * Math.PI) / 180;
    const fx = ox + v * t * Math.sin(rad);
    const fy = oy - v * t * Math.cos(rad);

    // ∂/∂t ベクトル（進行方向・水色矢印）
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + 22 * Math.sin(rad), fy - 22 * Math.cos(rad));
    ctx.stroke();

    // ∂/∂θ ベクトル（広がり方向・黄色矢印）
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + 22 * Math.cos(rad), fy + 22 * Math.sin(rad));
    ctx.stroke();

    // 原点（自機）
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ox - 10, oy - 5, 20, 10);

    const xMath = (v * t * Math.sin(rad)).toFixed(1);
    const yMath = (v * t * Math.cos(rad)).toFixed(1);
    readout.innerHTML =
      `位置: (x, y) = (${xMath}, ${yMath})<br>` +
      `<span style="color:#38bdf8;">■ 水色矢印 (∂/∂t)</span>：θを止めて時間tを進めた速度<br>` +
      `<span style="color:#facc15;">■ 黄色円弧 (∂/∂θ)</span>：時間tを止めて角度θを変えた広がり`;
  }

  tRange.addEventListener('input', draw);
  thetaRange.addEventListener('input', draw);
  draw();
};
