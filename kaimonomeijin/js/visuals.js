/**
 * 比較定規エンジン（テープ図 ＆ 2本の数直線）
 * 外部ライブラリ不使用 / インタラクティブSVG + スライダー連動
 */
(function (global) {
  'use strict';

  function fmtYen(n) {
    return Math.round(n).toLocaleString('ja-JP') + '円';
  }

  function fmtRate(ratio, unit) {
    const pct = Math.round(ratio * 100);
    if (unit === 'percent') return pct + '%';
    if (unit === 'wari') {
      const wari10 = Math.round(ratio * 100); // 100 -> 10割
      const w = Math.floor(wari10 / 10);
      const b = wari10 % 10;
      return b === 0 ? `${w}割` : `${w}割${b}分`;
    }
    return (pct / 100).toFixed(pct % 10 === 0 ? 1 : 2);
  }

  function fmtOffRate(offRatio, unit) {
    const pct = Math.round(offRatio * 100);
    if (unit === 'percent') return pct + '%引き';
    if (unit === 'wari') {
      const wari10 = Math.round(offRatio * 100);
      const w = Math.floor(wari10 / 10);
      const b = wari10 % 10;
      return b === 0 ? `${w}割引` : `${w}割${b}分引き`;
    }
    return (pct / 100).toFixed(pct % 10 === 0 ? 1 : 2) + '引き';
  }

  function createRulerState(items) {
    return {
      tab: 'tape',          // 'tape' | 'numberline'
      unit: 'percent',      // 'decimal' | 'percent' | 'wari'
      selectedIdx: 0,
      hideAnswer: false,    // true なら金額を「?円」にして見積もり練習
      sliderPct: 100,       // スライダー値（残る割合 0〜100%）
      doubleStepPhase: 0,   // 二重割引アニメ段階 0:最初 1:1回目カット 2:新100%+2回目カット
      compareTrap: false,   // 二重割引の「単純足し算」との比較表示
      items: items || []
    };
  }

  /**
   * 比較対象1つの「ステップ1の割合」などを抽出
   */
  function analyzeItem(item) {
    if (item.mode === 'reverse_base') {
      return {
        isReverse: true,
        isDouble: false,
        hasFixed: false,
        label: item.label || 'なぞの値札',
        basePrice: item.answer,
        givenFinalPrice: item.givenFinalPrice,
        givenRatio: item.givenRatio,
        keepPct: Math.round(item.givenRatio * 100),
        offLabel: item.givenDiscountLabel
      };
    }

    const steps = item.steps || [];
    const base = item.basePrice || 0;

    if (steps.length === 0) {
      return {
        isReverse: false,
        isDouble: false,
        hasFixed: false,
        label: item.label || item.name,
        basePrice: base,
        keepPct: 100,
        afterStep1: base,
        finalPrice: base,
        steps
      };
    }

    const s1 = steps[0];
    const r1 = global.GameData.getStepRatio(s1);
    const after1 = global.GameData.calcFinalPrice(base, [s1]);

    if (steps.length >= 2) {
      const s2 = steps[1];
      const r2 = global.GameData.getStepRatio(s2);
      const after2 = global.GameData.calcFinalPrice(base, steps);
      return {
        isReverse: false,
        isDouble: r1 !== null && r2 !== null,
        isMixed: r1 === null || r2 === null,
        hasFixed: s1.type === 'fixed_off' || s2.type === 'fixed_off',
        label: item.label || item.name,
        basePrice: base,
        step1: s1,
        step2: s2,
        r1,
        r2,
        keepPct1: r1 !== null ? Math.round(r1 * 100) : Math.round((after1 / base) * 100),
        keepPct2: r2 !== null ? Math.round(r2 * 100) : Math.round((after2 / after1) * 100),
        keepPctTotal: Math.round((after2 / base) * 100),
        afterStep1: after1,
        finalPrice: after2,
        steps
      };
    }

    return {
      isReverse: false,
      isDouble: false,
      hasFixed: r1 === null,
      label: item.label || item.name,
      basePrice: base,
      step1: s1,
      keepPct: r1 !== null ? Math.round(r1 * 100) : Math.round((after1 / base) * 100),
      afterStep1: after1,
      finalPrice: after1,
      steps
    };
  }

  function renderTapeSvg(info, state) {
    const W = 540;
    const hide = state.hideAnswer;
    const pct = state.sliderPct;
    const unit = state.unit;

    // 逆算チャレンジ用テープ図
    if (info.isReverse) {
      const givenPct = info.keepPct;
      const barX = 40;
      const barW = 460;
      const keepW = (barW * givenPct) / 100;
      return `
      <svg viewBox="0 0 ${W} 215" class="visual-svg" role="img" aria-label="逆算のテープ図">
        <text x="${barX}" y="26" font-size="14" font-weight="bold" fill="#264653">全体の定価（もとにする量＝100%）はいくつかな？</text>
        <!-- 全長ブラケット -->
        <path d="M${barX} 42 L${barX} 36 L${barX + barW} 36 L${barX + barW} 42" fill="none" stroke="#e76f51" stroke-width="2.5"/>
        <rect x="${barX + barW / 2 - 48}" y="25" width="96" height="22" rx="11" fill="#e76f51"/>
        <text x="${barX + barW / 2}" y="40" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">${hide ? '？円' : fmtYen(info.basePrice)}</text>

        <!-- テープ本体 -->
        <rect x="${barX}" y="62" width="${keepW}" height="52" rx="6" fill="#2a9d8f" stroke="#1d6f65" stroke-width="2.5"/>
        <rect x="${barX + keepW + 4}" y="62" width="${barW - keepW - 4}" height="52" rx="6" fill="#ffe5d9" stroke="#e76f51" stroke-width="2.5" stroke-dasharray="6 4"/>

        <text x="${barX + keepW / 2}" y="84" font-size="15" font-weight="bold" fill="#fff" text-anchor="middle">のこり ${fmtRate(givenPct / 100, unit)}</text>
        <text x="${barX + keepW / 2}" y="104" font-size="14" font-weight="bold" fill="#fffde7" text-anchor="middle">${fmtYen(info.givenFinalPrice)}</text>

        <text x="${barX + keepW + (barW - keepW) / 2}" y="84" font-size="12" font-weight="bold" fill="#c1121f" text-anchor="middle">${info.offLabel}</text>
        <text x="${barX + keepW + (barW - keepW) / 2}" y="103" font-size="12" font-weight="bold" fill="#c1121f" text-anchor="middle">${fmtRate((100 - givenPct) / 100, unit)}</text>

        <!-- 下のガイド目盛り -->
        <line x1="${barX}" y1="136" x2="${barX + barW}" y2="136" stroke="#457b9d" stroke-width="2"/>
        <line x1="${barX}" y1="130" x2="${barX}" y2="142" stroke="#457b9d" stroke-width="2"/>
        <line x1="${barX + keepW}" y1="128" x2="${barX + keepW}" y2="144" stroke="#2a9d8f" stroke-width="3"/>
        <line x1="${barX + barW}" y1="130" x2="${barX + barW}" y2="142" stroke="#e76f51" stroke-width="2.5"/>
        <text x="${barX}" y="158" font-size="12" fill="#457b9d" text-anchor="middle">0</text>
        <text x="${barX + keepW}" y="160" font-size="13" font-weight="bold" fill="#2a9d8f" text-anchor="middle">${fmtRate(givenPct / 100, unit)}</text>
        <text x="${barX + barW}" y="160" font-size="13" font-weight="bold" fill="#e76f51" text-anchor="middle">${fmtRate(1, unit)}</text>

        <rect x="40" y="174" width="460" height="34" rx="10" fill="#fff8d6" stroke="#f4a261" stroke-width="1.5"/>
        <text x="270" y="196" font-size="13.5" font-weight="bold" fill="#7f4f24" text-anchor="middle">
          式: ${fmtYen(info.givenFinalPrice)} ÷ ${ (givenPct / 100).toFixed(1) } ＝ ${hide ? '？円' : fmtYen(info.basePrice)}
        </text>
      </svg>`;
    }

    // 二重割引・混合ステップ（2段テープ図）
    if (info.isDouble || info.isMixed) {
      const barX = 40;
      const barW = 460;
      const phase = state.doubleStepPhase;
      const w1 = (barW * info.keepPct1) / 100;
      const w2 = (w1 * info.keepPct2) / 100;
      const trapPct = (info.isDouble && info.r1 !== null && info.r2 !== null)
        ? Math.max(0, 100 - Math.round((1 - info.r1) * 100) - Math.round((1 - info.r2) * 100))
        : null;
      const trapW = trapPct !== null ? (barW * trapPct) / 100 : 0;
      const trapPrice = trapPct !== null ? Math.round(info.basePrice * trapPct / 100) : 0;

      const cutOffset1 = phase >= 1 ? 14 : 0;
      const cutOffset2 = phase >= 2 ? 14 : 0;

      return `
      <svg viewBox="0 0 ${W} 285" class="visual-svg" role="img" aria-label="二重割引のテープ図">
        <!-- 1段目 -->
        <text x="${barX}" y="22" font-size="13" font-weight="bold" fill="#264653">① 最初の基準（100%）＝ ${fmtYen(info.basePrice)}</text>
        <rect x="${barX}" y="30" width="${w1}" height="44" rx="6" fill="#2a9d8f" stroke="#1d6f65" stroke-width="2.2"/>
        <text x="${barX + w1 / 2}" y="50" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">${fmtRate(info.keepPct1 / 100, unit)}</text>
        <text x="${barX + w1 / 2}" y="66" font-size="12" font-weight="bold" fill="#fffde7" text-anchor="middle">${hide && phase < 1 ? '？円' : fmtYen(info.afterStep1)}</text>

        <g transform="translate(${cutOffset1}, 0)" style="transition: transform 0.35s ease;">
          <rect x="${barX + w1 + 2}" y="30" width="${Math.max(4, barW - w1 - 2)}" height="44" rx="6" fill="#ffd6cc" stroke="#e76f51" stroke-width="2" stroke-dasharray="5 3"/>
          <text x="${barX + w1 + (barW - w1) / 2}" y="49" font-size="11.5" font-weight="bold" fill="#c1121f" text-anchor="middle">${info.step1.label}</text>
          <text x="${barX + w1 + (barW - w1) / 2}" y="65" font-size="11" fill="#c1121f" text-anchor="middle">−${fmtYen(info.basePrice - info.afterStep1)}</text>
        </g>

        <!-- 矢印 -->
        <path d="M${barX + 14} 78 L${barX + 14} 102 M${barX + w1 - 10} 78 L${barX + w1 - 10} 102" stroke="#457b9d" stroke-width="2" stroke-dasharray="4 3"/>
        <text x="${barX + w1 / 2}" y="97" font-size="12" font-weight="bold" fill="#1d3557" text-anchor="middle">↓ この残りが「あたらしい100%」になる！</text>

        <!-- 2段目 -->
        <text x="${barX}" y="122" font-size="13" font-weight="bold" fill="#264653">② 新しい基準（100%）＝ ${hide && phase < 1 ? '？円' : fmtYen(info.afterStep1)}</text>
        <rect x="${barX}" y="130" width="${w2}" height="48" rx="6" fill="#219ebc" stroke="#023047" stroke-width="2.2"/>
        <text x="${barX + w2 / 2}" y="151" font-size="13" font-weight="bold" fill="#fff" text-anchor="middle">支払い</text>
        <text x="${barX + w2 / 2}" y="169" font-size="13.5" font-weight="bold" fill="#fffde7" text-anchor="middle">${hide ? '？円' : fmtYen(info.finalPrice)}</text>

        <g transform="translate(${cutOffset2}, 0)" style="transition: transform 0.35s ease;">
          <rect x="${barX + w2 + 2}" y="130" width="${Math.max(4, w1 - w2 - 2)}" height="48" rx="6" fill="#ffccd5" stroke="#d90429" stroke-width="2" stroke-dasharray="5 3"/>
          ${(w1 - w2) >= 72 ? `
            <text x="${barX + w2 + (w1 - w2) / 2}" y="150" font-size="11.5" font-weight="bold" fill="#9d0208" text-anchor="middle">${info.step2.label}</text>
            <text x="${barX + w2 + (w1 - w2) / 2}" y="167" font-size="11" fill="#9d0208" text-anchor="middle">−${fmtYen(info.afterStep1 - info.finalPrice)}</text>
          ` : `
            <line x1="${barX + w2 + (w1 - w2) / 2}" y1="129" x2="${barX + w2 + (w1 - w2) / 2}" y2="117" stroke="#d90429" stroke-width="1.5"/>
            <text x="${Math.min(W - 22, barX + w1)}" y="114" font-size="11" font-weight="bold" fill="#9d0208" text-anchor="end">${info.step2.label} (−${fmtYen(info.afterStep1 - info.finalPrice)})</text>
          `}
        </g>

        <!-- 2回目の切り残し（最初からはもう無かった部分） -->
        <rect x="${barX + w1 + 2}" y="130" width="${Math.max(0, barW - w1 - 2)}" height="48" rx="6" fill="#f1f3f5" stroke="#ced4da" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.5"/>

        <!-- 単純足し算ワナ比較線 -->
        ${state.compareTrap && trapPct !== null ? `
          <line x1="${barX + trapW}" y1="126" x2="${barX + trapW}" y2="196" stroke="#d90429" stroke-width="3" stroke-dasharray="6 3"/>
          <rect x="${barX + trapW - 65}" y="196" width="135" height="24" rx="8" fill="#d90429"/>
          <text x="${barX + trapW + 2}" y="212" font-size="11.5" font-weight="bold" fill="#fff" text-anchor="middle">単純足し算 ${trapPct}% (${fmtYen(trapPrice)})</text>
        ` : ''}

        <!-- まとめバー -->
        <rect x="34" y="232" width="472" height="44" rx="10" fill="#fff8d6" stroke="#f4a261" stroke-width="1.5"/>
        <text x="270" y="251" font-size="12.5" font-weight="bold" fill="#7f4f24" text-anchor="middle">
          合計の割引額: ${fmtYen(info.basePrice - info.finalPrice)}（1回目 −${fmtYen(info.basePrice - info.afterStep1)}、2回目 −${fmtYen(info.afterStep1 - info.finalPrice)}）
        </text>
        <text x="270" y="268" font-size="12" fill="#9c6644" text-anchor="middle">
          ${state.compareTrap && trapPct !== null
            ? `2回目は「小さくなった金額」から引くので、単純な${100 - trapPct}%引きより ${fmtYen(info.finalPrice - trapPrice)} 高くなる！`
            : '「段階ボタン」を押すと、テープが2回に分かれて切れるよ！'}
        </text>
      </svg>`;
    }

    // 通常の1回割引 or 割引なし（スライダー完全連動）
    const barX = 40;
    const barW = 460;
    const keepW = (barW * pct) / 100;
    const cutW = barW - keepW;
    const cutOffset = pct < 100 ? 12 : 0;
    const currentYen = Math.round((info.basePrice * pct) / 100);
    const cutYen = info.basePrice - currentYen;
    const isTarget = pct === info.keepPct;

    return `
    <svg viewBox="0 0 ${W} 230" class="visual-svg" role="img" aria-label="割引のテープ図">
      <!-- 全体 -->
      <text x="${barX}" y="22" font-size="13.5" font-weight="bold" fill="#264653">
        もとの定価（100%＝1）: ${fmtYen(info.basePrice)}
      </text>
      <path d="M${barX} 38 L${barX} 32 L${barX + barW} 32 L${barX + barW} 38" fill="none" stroke="#457b9d" stroke-width="2"/>

      <!-- のこり（支払う分） -->
      <rect x="${barX}" y="52" width="${Math.max(0, keepW)}" height="62" rx="8" fill="${isTarget ? '#2a9d8f' : '#3a86ff'}" stroke="${isTarget ? '#1d6f65' : '#1d3557'}" stroke-width="2.5"/>
      ${keepW > 55 ? `
        <text x="${barX + keepW / 2}" y="79" font-size="15" font-weight="bold" fill="#fff" text-anchor="middle">
          ${fmtRate(pct / 100, unit)}
        </text>
        <text x="${barX + keepW / 2}" y="101" font-size="14" font-weight="bold" fill="#fffde7" text-anchor="middle">
          ${hide ? '？円' : fmtYen(currentYen)}
        </text>
      ` : ''}

      <!-- 切る分（割引分） -->
      ${cutW > 1 ? `
        <g transform="translate(${cutOffset}, 0)">
          <rect x="${barX + keepW}" y="52" width="${Math.max(0, cutW)}" height="62" rx="8" fill="#ffd6cc" stroke="#e76f51" stroke-width="2.5" stroke-dasharray="6 4"/>
          ${cutW > 60 ? `
            <text x="${barX + keepW + cutW / 2}" y="79" font-size="13" font-weight="bold" fill="#c1121f" text-anchor="middle">
              ${fmtOffRate((100 - pct) / 100, unit)}
            </text>
            <text x="${barX + keepW + cutW / 2}" y="100" font-size="12.5" font-weight="bold" fill="#c1121f" text-anchor="middle">
              ${hide ? '−？円' : '−' + fmtYen(cutYen)}
            </text>
          ` : ''}
        </g>
        <!-- ハサミ記号 -->
        <text x="${barX + keepW + 6}" y="47" font-size="16" text-anchor="middle">✂️</text>
      ` : ''}

      <!-- 10%ごとの区切り目盛り -->
      ${Array.from({ length: 11 }, (_, i) => {
        const mx = barX + (barW * i) / 10;
        const bold = i === 0 || i === 10 || i === 5;
        return `<line x1="${mx}" y1="120" x2="${mx}" y2="${bold ? 132 : 127}" stroke="#6c757d" stroke-width="${bold ? 2 : 1.2}"/>` +
          (i % 2 === 0 ? `<text x="${mx}" y="146" font-size="11" fill="#495057" text-anchor="middle">${fmtRate(i / 10, unit)}</text>` : '');
      }).join('')}

      <!-- 解説プレート -->
      <rect x="34" y="160" width="472" height="58" rx="12" fill="${isTarget ? '#e9f7f4' : '#fff8d6'}" stroke="${isTarget ? '#2a9d8f' : '#f4a261'}" stroke-width="2"/>
      <text x="270" y="184" font-size="14" font-weight="bold" fill="#264653" text-anchor="middle">
        ${isTarget ? '✨ 問題にピッタリ！ ' : 'スライダー位置: '}
        ${fmtYen(info.basePrice)} × ${(pct / 100).toFixed(pct % 10 === 0 ? 1 : 2)} ＝ ${hide ? '？円' : fmtYen(currentYen)}
      </text>
      <text x="270" y="206" font-size="12.5" fill="#457b9d" text-anchor="middle">
        「${fmtOffRate((100 - pct) / 100, unit)}」は、全体の「${fmtRate(pct / 100, unit)}」がのこること！
      </text>
    </svg>`;
  }

  function renderNumberLineSvg(info, state) {
    const W = 540;
    const hide = state.hideAnswer;
    const unit = state.unit;
    const x0 = 56;
    const x100 = 468; // 1（100%）の位置を固定強調
    const lineW = x100 - x0;
    const targetPct = info.isDouble || info.isMixed ? info.keepPctTotal : info.keepPct;
    const pct = state.sliderPct;
    const markerX = x0 + (lineW * pct) / 100;
    const currentYen = Math.round((info.basePrice * pct) / 100);
    const isTarget = pct === targetPct;

    const topBaseText = info.isReverse && hide ? '？円' : fmtYen(info.basePrice);
    const markerYenText = info.isReverse
      ? (pct === info.keepPct ? fmtYen(info.givenFinalPrice) : (hide ? '？円' : fmtYen(currentYen)))
      : (hide ? '？円' : fmtYen(currentYen));

    return `
    <svg viewBox="0 0 ${W} 250" class="visual-svg" role="img" aria-label="2本の数直線">
      <text x="24" y="22" font-size="13" font-weight="bold" fill="#264653">
        ★ ルール：下の「${fmtRate(1, unit)}」の真上にある数字が「もとにする量（基準）」だよ！
      </text>

      <!-- 基準（100%）の縦ハイライト帯 -->
      <rect x="${x100 - 34}" y="38" width="68" height="148" rx="10" fill="#fff3b0" stroke="#e09f3e" stroke-width="2" stroke-dasharray="5 3"/>
      <text x="${x100}" y="53" font-size="11" font-weight="bold" fill="#9c6644" text-anchor="middle">基準(100%)</text>

      <!-- 現在のスライダー位置の縦線 -->
      <line x1="${markerX}" y1="62" x2="${markerX}" y2="174" stroke="${isTarget ? '#2a9d8f' : '#e63946'}" stroke-width="3" stroke-dasharray="4 3"/>

      <!-- 上段: 金額 -->
      <text x="20" y="92" font-size="12.5" font-weight="bold" fill="#1d3557">金額</text>
      <text x="20" y="106" font-size="11" fill="#457b9d">(円)</text>
      <line x1="${x0}" y1="96" x2="512" y2="96" stroke="#1d3557" stroke-width="3"/>
      <polygon points="512,90 524,96 512,102" fill="#1d3557"/>

      <!-- 下段: 割合 -->
      <text x="20" y="156" font-size="12.5" font-weight="bold" fill="#1d3557">割合</text>
      <text x="20" y="170" font-size="11" fill="#457b9d">(${unit === 'percent' ? '%' : unit === 'wari' ? '割' : '小数'})</text>
      <line x1="${x0}" y1="160" x2="512" y2="160" stroke="#1d3557" stroke-width="3"/>
      <polygon points="512,154 524,160 512,166" fill="#1d3557"/>

      <!-- 0 目盛り -->
      <line x1="${x0}" y1="88" x2="${x0}" y2="104" stroke="#1d3557" stroke-width="2.5"/>
      <text x="${x0}" y="80" font-size="12" font-weight="bold" fill="#1d3557" text-anchor="middle">0</text>
      <line x1="${x0}" y1="152" x2="${x0}" y2="168" stroke="#1d3557" stroke-width="2.5"/>
      <text x="${x0}" y="182" font-size="12" font-weight="bold" fill="#1d3557" text-anchor="middle">0</text>

      <!-- 10等分グリッド目盛り -->
      ${Array.from({ length: 9 }, (_, idx) => {
        const i = idx + 1;
        const mx = x0 + (lineW * i) / 10;
        return `
          <line x1="${mx}" y1="91" x2="${mx}" y2="101" stroke="#8d99ae" stroke-width="1.5"/>
          <line x1="${mx}" y1="155" x2="${mx}" y2="165" stroke="#8d99ae" stroke-width="1.5"/>
          ${i % 2 === 0 ? `<text x="${mx}" y="181" font-size="10.5" fill="#495057" text-anchor="middle">${fmtRate(i / 10, unit)}</text>` : ''}
        `;
      }).join('')}

      <!-- 100% 目盛り -->
      <line x1="${x100}" y1="86" x2="${x100}" y2="106" stroke="#b5651d" stroke-width="3"/>
      <rect x="${x100 - 30}" y="60" width="60" height="22" rx="6" fill="#e09f3e"/>
      <text x="${x100}" y="75" font-size="12" font-weight="bold" fill="#fff" text-anchor="middle">${topBaseText}</text>
      <line x1="${x100}" y1="150" x2="${x100}" y2="170" stroke="#b5651d" stroke-width="3"/>
      <text x="${x100}" y="183" font-size="12.5" font-weight="bold" fill="#9c6644" text-anchor="middle">${fmtRate(1, unit)}</text>

      <!-- スライダー連動マーカー -->
      <circle cx="${markerX}" cy="96" r="7" fill="${isTarget ? '#2a9d8f' : '#e63946'}" stroke="#fff" stroke-width="2"/>
      <circle cx="${markerX}" cy="160" r="7" fill="${isTarget ? '#2a9d8f' : '#e63946'}" stroke="#fff" stroke-width="2"/>
      <rect x="${Math.max(58, Math.min(395, markerX - 38))}" y="110" width="76" height="22" rx="11" fill="${isTarget ? '#2a9d8f' : '#e63946'}"/>
      <text x="${Math.max(96, Math.min(433, markerX))}" y="125" font-size="12" font-weight="bold" fill="#fff" text-anchor="middle">${markerYenText}</text>

      <!-- 矢印式ガイド -->
      <rect x="34" y="198" width="472" height="44" rx="10" fill="#eef6ff" stroke="#457b9d" stroke-width="1.5"/>
      <text x="270" y="217" font-size="13" font-weight="bold" fill="#1d3557" text-anchor="middle">
        ${info.isReverse
          ? `逆算: ${fmtYen(info.givenFinalPrice)} ÷ ${ (info.keepPct / 100).toFixed(1) } ＝ ${hide ? '？円' : fmtYen(info.basePrice)}`
          : info.isDouble || info.isMixed
            ? `2段階計算: まず ${fmtYen(info.afterStep1)} → つぎに ${hide ? '？円' : fmtYen(info.finalPrice)}`
            : `倍の計算: ${fmtYen(info.basePrice)} × ${(pct / 100).toFixed(pct % 10 === 0 ? 1 : 2)} ＝ ${hide ? '？円' : fmtYen(currentYen)}`}
      </text>
      <text x="270" y="234" font-size="11.5" fill="#457b9d" text-anchor="middle">
        ${fmtRate(1, unit)} が ×${(pct / 100).toFixed(pct % 10 === 0 ? 1 : 2)} になったから、上の金額も同じだけ ×${(pct / 100).toFixed(pct % 10 === 0 ? 1 : 2)} ！
      </text>
    </svg>`;
  }

  function renderRulerBody(container, state, onUpdate) {
    const items = state.items;
    if (!items || items.length === 0) return;
    if (state.selectedIdx >= items.length) state.selectedIdx = 0;

    const currentItem = items[state.selectedIdx];
    const info = analyzeItem(currentItem);
    const targetPct = info.isDouble || info.isMixed ? info.keepPctTotal : info.keepPct;

    const itemTabsHtml = items.length > 1 ? `
      <div class="ruler-items">
        ${items.map((it, idx) => `
          <button type="button" class="ruler-chip ${idx === state.selectedIdx ? 'active' : ''}" data-r-item="${idx}">
            ${it.label || it.name || ('商品' + (idx + 1))}
          </button>
        `).join('')}
      </div>` : '';

    const unitButtonsHtml = `
      <div class="ruler-units" role="group" aria-label="割合の単位切り替え">
        <button type="button" class="unit-btn ${state.unit === 'decimal' ? 'active' : ''}" data-r-unit="decimal">小数 (0〜1)</button>
        <button type="button" class="unit-btn ${state.unit === 'percent' ? 'active' : ''}" data-r-unit="percent">％ (0〜100%)</button>
        <button type="button" class="unit-btn ${state.unit === 'wari' ? 'active' : ''}" data-r-unit="wari">割 (0〜10割)</button>
      </div>`;

    const doubleControls = (state.tab === 'tape' && (info.isDouble || info.isMixed)) ? `
      <div class="double-controls">
        <button type="button" class="mini-btn ${state.doubleStepPhase === 0 ? 'active' : ''}" data-r-phase="0">① 最初</button>
        <button type="button" class="mini-btn ${state.doubleStepPhase === 1 ? 'active' : ''}" data-r-phase="1">② 1回目を切る</button>
        <button type="button" class="mini-btn ${state.doubleStepPhase === 2 ? 'active' : ''}" data-r-phase="2">③ 2回目を切る</button>
        ${info.isDouble ? `<button type="button" class="mini-btn warn ${state.compareTrap ? 'active' : ''}" data-r-trap="1">単純足し算と比べる</button>` : ''}
      </div>` : '';

    const showSlider = !(state.tab === 'tape' && (info.isDouble || info.isMixed || info.isReverse));

    container.innerHTML = `
      <div class="ruler-mode-tabs">
        <button type="button" class="tab-btn ${state.tab === 'tape' ? 'active' : ''}" data-r-tab="tape">📏 テープ図</button>
        <button type="button" class="tab-btn ${state.tab === 'numberline' ? 'active' : ''}" data-r-tab="numberline">↔️ 2本の数直線</button>
      </div>
      ${itemTabsHtml}
      ${unitButtonsHtml}
      <div class="ruler-stage">
        ${state.tab === 'tape' ? renderTapeSvg(info, state) : renderNumberLineSvg(info, state)}
      </div>
      ${doubleControls}
      ${showSlider ? `
        <div class="ruler-slider-box">
          <div class="slider-labels">
            <span>のこりの割合を動かしてみよう: <strong>${fmtRate(state.sliderPct / 100, state.unit)}</strong></span>
            <button type="button" class="mini-btn snap" data-r-snap="${targetPct}">問題の位置に合わせる</button>
          </div>
          <input type="range" id="rulerSlider" class="ruler-range" min="0" max="100" step="5" value="${state.sliderPct}" aria-label="のこりの割合スライダー">
        </div>` : ''}
      <div class="ruler-footer-tools">
        <label class="hide-toggle">
          <input type="checkbox" id="rulerHideAnswer" ${state.hideAnswer ? 'checked' : ''}>
          <span>金額をかくして「ざっくり見積もり」する</span>
        </label>
      </div>
    `;

    // イベント登録
    container.querySelectorAll('[data-r-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.rTab;
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    });
    container.querySelectorAll('[data-r-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedIdx = parseInt(btn.dataset.rItem, 10);
        const newInfo = analyzeItem(state.items[state.selectedIdx]);
        state.sliderPct = newInfo.isDouble || newInfo.isMixed ? newInfo.keepPctTotal : newInfo.keepPct;
        state.doubleStepPhase = 2;
        state.compareTrap = false;
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    });
    container.querySelectorAll('[data-r-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.unit = btn.dataset.rUnit;
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    });
    container.querySelectorAll('[data-r-phase]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.doubleStepPhase = parseInt(btn.dataset.rPhase, 10);
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    });
    const trapBtn = container.querySelector('[data-r-trap]');
    if (trapBtn) {
      trapBtn.addEventListener('click', () => {
        state.compareTrap = !state.compareTrap;
        state.doubleStepPhase = 2;
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    }
    const snapBtn = container.querySelector('[data-r-snap]');
    if (snapBtn) {
      snapBtn.addEventListener('click', () => {
        state.sliderPct = parseInt(snapBtn.dataset.rSnap, 10);
        if (global.GameAudio) global.GameAudio.select();
        onUpdate();
      });
    }
    const slider = container.querySelector('#rulerSlider');
    if (slider) {
      slider.addEventListener('input', () => {
        state.sliderPct = parseInt(slider.value, 10);
        const svgHost = container.querySelector('.ruler-stage');
        const labelStrong = container.querySelector('.slider-labels strong');
        if (svgHost) {
          svgHost.innerHTML = state.tab === 'tape' ? renderTapeSvg(info, state) : renderNumberLineSvg(info, state);
        }
        if (labelStrong) {
          labelStrong.textContent = fmtRate(state.sliderPct / 100, state.unit);
        }
      });
    }
    const hideCheck = container.querySelector('#rulerHideAnswer');
    if (hideCheck) {
      hideCheck.addEventListener('change', () => {
        state.hideAnswer = hideCheck.checked;
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    }
  }

  global.GameVisuals = {
    createRulerState,
    analyzeItem,
    renderRulerBody
  };
})(window);
