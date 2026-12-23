/**
 * 比較定規エンジン（文字すっきり・コマ送り＆「にょーんっ！」縮小アニメ付きテープ図 ＋ 2本の数直線）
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
      const w = Math.floor(pct / 10);
      const b = pct % 10;
      return b === 0 ? `${w}割` : `${w}割${b}分`;
    }
    return (pct / 100).toFixed(pct % 10 === 0 ? 1 : 2);
  }

  function createRulerState(items) {
    return {
      tab: 'tape',          // 'tape' | 'numberline'
      unit: 'percent',      // 'decimal' | 'percent' | 'wari'
      selectedIdx: 0,
      hideAnswer: false,
      sliderPct: 100,
      frame: 0,             // コマ送り番号
      autoTimer: null,
      items: items || []
    };
  }

  function stopAuto(state) {
    if (state && state.autoTimer) {
      clearInterval(state.autoTimer);
      state.autoTimer = null;
    }
  }

  function analyzeItem(item) {
    const steps = item.steps || [];
    const base = item.basePrice || 0;
    if (steps.length === 0) {
      return {
        isDouble: false,
        maxFrame: 0,
        label: item.label || item.name || '',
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
        isDouble: true,
        maxFrame: 5,
        label: item.label || item.name || '',
        basePrice: base,
        step1: s1,
        step2: s2,
        keepPct1: r1 !== null ? Math.round(r1 * 100) : Math.round((after1 / base) * 100),
        keepPct2: r2 !== null ? Math.round(r2 * 100) : Math.round((after2 / after1) * 100),
        keepPctTotal: Math.round((after2 / base) * 100),
        afterStep1: after1,
        finalPrice: after2,
        steps
      };
    }

    return {
      isDouble: false,
      maxFrame: 2,
      label: item.label || item.name || '',
      basePrice: base,
      step1: s1,
      keepPct: r1 !== null ? Math.round(r1 * 100) : Math.round((after1 / base) * 100),
      afterStep1: after1,
      finalPrice: after1,
      steps
    };
  }

  /**
   * 現在のコマ状態から「にょーんっ！」HTMLテープ図の描画データを計算
   */
  function getTapeFrameData(info, frame, hide) {
    // 割引なし
    if (info.maxFrame === 0) {
      return {
        caption: '割引なし',
        barWidthPct: 100,
        keepRatioWithinBar: 100,
        cutVisible: false,
        barColor: 'teal',
        glow: false,
        centerText: fmtYen(info.basePrice),
        cutText: '',
        subFormula: ''
      };
    }

    // 1回割引 (0:満タン -> 1:赤く分ける -> 2:にょーんっ！縮む)
    if (!info.isDouble) {
      if (frame <= 0) {
        return {
          caption: 'もとの定価',
          barWidthPct: 100,
          keepRatioWithinBar: 100,
          cutVisible: false,
          barColor: 'blue',
          glow: false,
          centerText: fmtYen(info.basePrice),
          cutText: '',
          subFormula: `定価 ${fmtYen(info.basePrice)}`
        };
      }
      if (frame === 1) {
        const cutPct = 100 - info.keepPct;
        return {
          caption: `✂️ ${info.step1.label} を切るよ！`,
          barWidthPct: 100,
          keepRatioWithinBar: info.keepPct,
          cutVisible: true,
          barColor: 'blue',
          glow: false,
          centerText: hide ? '？円' : fmtYen(info.finalPrice),
          cutText: cutPct >= 16 ? info.step1.label : '',
          subFormula: `${fmtYen(info.basePrice)} − ${hide ? '？' : fmtYen(info.basePrice - info.finalPrice)}`
        };
      }
      return {
        caption: 'にょーんっ！この長さが答え！',
        barWidthPct: info.keepPct,
        keepRatioWithinBar: 100,
        cutVisible: false,
        barColor: 'teal',
        glow: true,
        centerText: hide ? '？円' : fmtYen(info.finalPrice),
        cutText: '',
        subFormula: `${fmtYen(info.basePrice)} × ${(info.keepPct / 100).toFixed(info.keepPct % 10 === 0 ? 1 : 2)} ＝ ${hide ? '？円' : fmtYen(info.finalPrice)}`
      };
    }

    // 二重割引 (0..5)
    if (frame <= 0) {
      return {
        caption: 'もとの定価',
        barWidthPct: 100,
        keepRatioWithinBar: 100,
        cutVisible: false,
        barColor: 'blue',
        glow: false,
        centerText: fmtYen(info.basePrice),
        cutText: '',
        subFormula: `100% ＝ ${fmtYen(info.basePrice)}`
      };
    }
    if (frame === 1) {
      const cutPct = 100 - info.keepPct1;
      return {
        caption: `① まず ${info.step1.label}！`,
        barWidthPct: 100,
        keepRatioWithinBar: info.keepPct1,
        cutVisible: true,
        barColor: 'blue',
        glow: false,
        centerText: hide ? '？円' : fmtYen(info.afterStep1),
        cutText: cutPct >= 16 ? info.step1.label : '',
        subFormula: `${fmtYen(info.basePrice)} → ${hide ? '？円' : fmtYen(info.afterStep1)}`
      };
    }
    if (frame === 2) {
      return {
        caption: 'にょーんっ！1回目おわり',
        barWidthPct: info.keepPct1,
        keepRatioWithinBar: 100,
        cutVisible: false,
        barColor: 'teal',
        glow: false,
        centerText: hide ? '？円' : fmtYen(info.afterStep1),
        cutText: '',
        subFormula: `${fmtYen(info.basePrice)} × ${(info.keepPct1 / 100).toFixed(info.keepPct1 % 10 === 0 ? 1 : 2)} ＝ ${hide ? '？円' : fmtYen(info.afterStep1)}`
      };
    }
    if (frame === 3) {
      return {
        caption: '✨ これが「あたらしい100%」！',
        barWidthPct: info.keepPct1,
        keepRatioWithinBar: 100,
        cutVisible: false,
        barColor: 'gold',
        glow: true,
        centerText: hide ? '？円' : fmtYen(info.afterStep1),
        cutText: '',
        subFormula: `新100% ＝ ${hide ? '？円' : fmtYen(info.afterStep1)}`
      };
    }
    if (frame === 4) {
      const cutPct = 100 - info.keepPct2;
      const showCutLabel = (info.keepPct1 * cutPct / 100) >= 16;
      return {
        caption: `② ${info.step2.label}！`,
        barWidthPct: info.keepPct1,
        keepRatioWithinBar: info.keepPct2,
        cutVisible: true,
        barColor: 'gold',
        glow: false,
        centerText: hide ? '？円' : fmtYen(info.finalPrice),
        cutText: showCutLabel ? info.step2.label : '',
        subFormula: `${hide ? '？' : fmtYen(info.afterStep1)} × ${(info.keepPct2 / 100).toFixed(info.keepPct2 % 10 === 0 ? 1 : 2)}`
      };
    }
    return {
      caption: 'にょーんっ！これが答え！',
      barWidthPct: info.keepPctTotal,
      keepRatioWithinBar: 100,
      cutVisible: false,
      barColor: 'teal',
      glow: true,
      centerText: hide ? '？円' : fmtYen(info.finalPrice),
      cutText: '',
      subFormula: `${hide ? '？' : fmtYen(info.afterStep1)} × ${(info.keepPct2 / 100).toFixed(info.keepPct2 % 10 === 0 ? 1 : 2)} ＝ ${hide ? '？円' : fmtYen(info.finalPrice)}`
    };
  }

  function renderTapeHtml(info, state) {
    const d = getTapeFrameData(info, state.frame, state.hideAnswer);
    const keepW = d.cutVisible ? d.keepRatioWithinBar : 100;
    const cutW = d.cutVisible ? (100 - d.keepRatioWithinBar) : 0;
    const dots = [];
    for (let i = 0; i <= info.maxFrame; i++) {
      dots.push(`<span class="frame-dot ${i === state.frame ? 'active' : i < state.frame ? 'done' : ''}"></span>`);
    }

    return `
      <div class="nyon-stage">
        <div class="nyon-caption">${d.caption}</div>

        <div class="nyon-ruler-track">
          <!-- 点線の「もとの長さ100%」ガイド -->
          <div class="nyon-ghost-full">
            <span class="nyon-ghost-label">${fmtYen(info.basePrice)}</span>
          </div>

          <!-- にょーんっ！と縮むテープ本体 -->
          <div class="nyon-bar-outer" id="nyonBarOuter" style="width: ${d.barWidthPct}%;">
            <div class="nyon-keep-part color-${d.barColor} ${d.glow ? 'glow' : ''}" id="nyonKeepPart" style="width: ${keepW}%;">
              <span class="nyon-bar-text" id="nyonBarText">${d.centerText}</span>
            </div>
            <div class="nyon-cut-part ${d.cutVisible ? 'show' : ''}" id="nyonCutPart" style="width: ${cutW}%;">
              <span class="nyon-cut-text">${d.cutText}</span>
            </div>
          </div>
        </div>

        <div class="nyon-formula" id="nyonFormula">${d.subFormula}</div>

        ${info.maxFrame > 0 ? `
          <div class="nyon-controls">
            <button type="button" class="mini-btn" id="btnFramePrev" ${state.frame <= 0 ? 'disabled' : ''}>◀ もどる</button>
            <button type="button" class="mini-btn play" id="btnFramePlay">${state.autoTimer ? '⏸ 止める' : '▶ にょーんっ再生'}</button>
            <button type="button" class="mini-btn active" id="btnFrameNext" ${state.frame >= info.maxFrame ? 'disabled' : ''}>つぎへ ▶</button>
          </div>
          <div class="frame-dots" aria-hidden="true">${dots.join('')}</div>
        ` : ''}
      </div>
    `;
  }

  function updateTapeInPlace(container, info, state) {
    const d = getTapeFrameData(info, state.frame, state.hideAnswer);
    const caption = container.querySelector('.nyon-caption');
    const outer = container.querySelector('#nyonBarOuter');
    const keep = container.querySelector('#nyonKeepPart');
    const cut = container.querySelector('#nyonCutPart');
    const barText = container.querySelector('#nyonBarText');
    const cutText = container.querySelector('.nyon-cut-text');
    const formula = container.querySelector('#nyonFormula');
    const prev = container.querySelector('#btnFramePrev');
    const next = container.querySelector('#btnFrameNext');
    const play = container.querySelector('#btnFramePlay');

    if (!outer || !keep || !cut) return false;

    caption.textContent = d.caption;
    outer.style.width = d.barWidthPct + '%';
    keep.style.width = (d.cutVisible ? d.keepRatioWithinBar : 100) + '%';
    keep.className = `nyon-keep-part color-${d.barColor} ${d.glow ? 'glow' : ''}`;
    cut.style.width = (d.cutVisible ? (100 - d.keepRatioWithinBar) : 0) + '%';
    cut.className = `nyon-cut-part ${d.cutVisible ? 'show' : ''}`;
    barText.textContent = d.centerText;
    cutText.textContent = d.cutText;
    formula.textContent = d.subFormula;

    if (prev) prev.disabled = state.frame <= 0;
    if (next) next.disabled = state.frame >= info.maxFrame;
    if (play) play.textContent = state.autoTimer ? '⏸ 止める' : '▶ にょーんっ再生';

    container.querySelectorAll('.frame-dot').forEach((dot, i) => {
      dot.className = `frame-dot ${i === state.frame ? 'active' : i < state.frame ? 'done' : ''}`;
    });
    return true;
  }

  function renderNumberLineSvg(info, state) {
    const W = 540;
    const hide = state.hideAnswer;
    const unit = state.unit;
    const x0 = 56;
    const x100 = 468;
    const lineW = x100 - x0;
    const targetPct = info.isDouble ? info.keepPctTotal : info.keepPct;
    const pct = state.sliderPct;
    const markerX = x0 + (lineW * pct) / 100;
    const currentYen = Math.round((info.basePrice * pct) / 100);
    const isTarget = pct === targetPct;

    return `
    <svg viewBox="0 0 ${W} 195" class="visual-svg" role="img" aria-label="2本の数直線">
      <rect x="${x100 - 34}" y="18" width="68" height="148" rx="10" fill="#fff3b0" stroke="#e09f3e" stroke-width="2" stroke-dasharray="5 3"/>
      <text x="${x100}" y="33" font-size="11" font-weight="bold" fill="#9c6644" text-anchor="middle">もと(100%)</text>

      <line x1="${markerX}" y1="42" x2="${markerX}" y2="154" stroke="${isTarget ? '#2a9d8f' : '#e63946'}" stroke-width="3" stroke-dasharray="4 3"/>

      <text x="18" y="80" font-size="13" font-weight="bold" fill="#1d3557">円</text>
      <line x1="${x0}" y1="76" x2="512" y2="76" stroke="#1d3557" stroke-width="3"/>
      <polygon points="512,70 524,76 512,82" fill="#1d3557"/>

      <text x="16" y="144" font-size="12" font-weight="bold" fill="#1d3557">${unit === 'percent' ? '%' : unit === 'wari' ? '割' : '倍'}</text>
      <line x1="${x0}" y1="140" x2="512" y2="140" stroke="#1d3557" stroke-width="3"/>
      <polygon points="512,134 524,140 512,146" fill="#1d3557"/>

      <text x="${x0}" y="62" font-size="12" font-weight="bold" fill="#1d3557" text-anchor="middle">0</text>
      <text x="${x0}" y="162" font-size="12" font-weight="bold" fill="#1d3557" text-anchor="middle">0</text>

      ${Array.from({ length: 9 }, (_, idx) => {
        const i = idx + 1;
        const mx = x0 + (lineW * i) / 10;
        return `
          <line x1="${mx}" y1="71" x2="${mx}" y2="81" stroke="#8d99ae" stroke-width="1.5"/>
          <line x1="${mx}" y1="135" x2="${mx}" y2="145" stroke="#8d99ae" stroke-width="1.5"/>
          ${i % 2 === 0 ? `<text x="${mx}" y="162" font-size="11" fill="#495057" text-anchor="middle">${fmtRate(i / 10, unit)}</text>` : ''}
        `;
      }).join('')}

      <rect x="${x100 - 30}" y="42" width="60" height="22" rx="6" fill="#e09f3e"/>
      <text x="${x100}" y="57" font-size="12" font-weight="bold" fill="#fff" text-anchor="middle">${fmtYen(info.basePrice)}</text>
      <text x="${x100}" y="162" font-size="12.5" font-weight="bold" fill="#9c6644" text-anchor="middle">${fmtRate(1, unit)}</text>

      <circle cx="${markerX}" cy="76" r="7" fill="${isTarget ? '#2a9d8f' : '#e63946'}" stroke="#fff" stroke-width="2"/>
      <circle cx="${markerX}" cy="140" r="7" fill="${isTarget ? '#2a9d8f' : '#e63946'}" stroke="#fff" stroke-width="2"/>
      <rect x="${Math.max(58, Math.min(395, markerX - 38))}" y="94" width="76" height="24" rx="12" fill="${isTarget ? '#2a9d8f' : '#e63946'}"/>
      <text x="${Math.max(96, Math.min(433, markerX))}" y="110" font-size="12.5" font-weight="bold" fill="#fff" text-anchor="middle">${hide ? '？円' : fmtYen(currentYen)}</text>

      <text x="270" y="185" font-size="13" font-weight="bold" fill="#1d3557" text-anchor="middle">
        × ${(pct / 100).toFixed(pct % 10 === 0 ? 1 : 2)}
      </text>
    </svg>`;
  }

  function renderRulerBody(container, state, onUpdate) {
    const items = state.items;
    if (!items || items.length === 0) return;
    if (state.selectedIdx >= items.length) state.selectedIdx = 0;

    const currentItem = items[state.selectedIdx];
    const info = analyzeItem(currentItem);
    const targetPct = info.isDouble ? info.keepPctTotal : info.keepPct;

    const itemTabsHtml = items.length > 1 ? `
      <div class="ruler-items">
        ${items.map((it, idx) => `
          <button type="button" class="ruler-chip ${idx === state.selectedIdx ? 'active' : ''}" data-r-item="${idx}">
            ${it.label || it.name || ('商品' + (idx + 1))}
          </button>
        `).join('')}
      </div>` : '';

    const unitButtonsHtml = state.tab === 'numberline' ? `
      <div class="ruler-units">
        <button type="button" class="unit-btn ${state.unit === 'decimal' ? 'active' : ''}" data-r-unit="decimal">小数</button>
        <button type="button" class="unit-btn ${state.unit === 'percent' ? 'active' : ''}" data-r-unit="percent">％</button>
        <button type="button" class="unit-btn ${state.unit === 'wari' ? 'active' : ''}" data-r-unit="wari">割</button>
      </div>` : '';

    container.innerHTML = `
      <div class="ruler-mode-tabs">
        <button type="button" class="tab-btn ${state.tab === 'tape' ? 'active' : ''}" data-r-tab="tape">📏 テープ図</button>
        <button type="button" class="tab-btn ${state.tab === 'numberline' ? 'active' : ''}" data-r-tab="numberline">↔️ 2本の数直線</button>
      </div>
      ${itemTabsHtml}
      ${unitButtonsHtml}
      <div class="ruler-stage">
        ${state.tab === 'tape' ? renderTapeHtml(info, state) : renderNumberLineSvg(info, state)}
      </div>
      ${state.tab === 'numberline' ? `
        <div class="ruler-slider-box">
          <div class="slider-labels">
            <span><strong>${fmtRate(state.sliderPct / 100, state.unit)}</strong></span>
            <button type="button" class="mini-btn snap" data-r-snap="${targetPct}">問題の位置へ</button>
          </div>
          <input type="range" id="rulerSlider" class="ruler-range" min="0" max="100" step="5" value="${state.sliderPct}">
        </div>` : ''}
      <div class="ruler-footer-tools">
        <label class="hide-toggle">
          <input type="checkbox" id="rulerHideAnswer" ${state.hideAnswer ? 'checked' : ''}>
          <span>金額をかくす</span>
        </label>
      </div>
    `;

    // タブ切替
    container.querySelectorAll('[data-r-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopAuto(state);
        state.tab = btn.dataset.rTab;
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    });

    // 商品切替
    container.querySelectorAll('[data-r-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopAuto(state);
        state.selectedIdx = parseInt(btn.dataset.rItem, 10);
        const newInfo = analyzeItem(state.items[state.selectedIdx]);
        state.sliderPct = newInfo.isDouble ? newInfo.keepPctTotal : newInfo.keepPct;
        state.frame = 0;
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    });

    // 単位切替
    container.querySelectorAll('[data-r-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.unit = btn.dataset.rUnit;
        if (global.GameAudio) global.GameAudio.click();
        onUpdate();
      });
    });

    // テープ図コマ送り（DOMをそのまま更新して滑らかな「にょーんっ！」遷移！）
    const btnPrev = container.querySelector('#btnFramePrev');
    const btnNext = container.querySelector('#btnFrameNext');
    const btnPlay = container.querySelector('#btnFramePlay');

    if (btnPrev) {
      btnPrev.addEventListener('click', () => {
        stopAuto(state);
        state.frame = Math.max(0, state.frame - 1);
        if (global.GameAudio) global.GameAudio.click();
        updateTapeInPlace(container, info, state);
      });
    }
    if (btnNext) {
      btnNext.addEventListener('click', () => {
        stopAuto(state);
        state.frame = Math.min(info.maxFrame, state.frame + 1);
        if (global.GameAudio) global.GameAudio.key();
        updateTapeInPlace(container, info, state);
      });
    }
    if (btnPlay) {
      btnPlay.addEventListener('click', () => {
        if (state.autoTimer) {
          stopAuto(state);
          updateTapeInPlace(container, info, state);
          return;
        }
        state.frame = 0;
        updateTapeInPlace(container, info, state);
        if (global.GameAudio) global.GameAudio.click();
        state.autoTimer = setInterval(() => {
          if (state.frame >= info.maxFrame) {
            stopAuto(state);
            updateTapeInPlace(container, info, state);
            return;
          }
          state.frame++;
          if (global.GameAudio) global.GameAudio.key();
          if (!updateTapeInPlace(container, info, state)) {
            stopAuto(state);
          }
        }, 1050);
        updateTapeInPlace(container, info, state);
      });
    }

    // スライダー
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
        if (svgHost) svgHost.innerHTML = renderNumberLineSvg(info, state);
        if (labelStrong) labelStrong.textContent = fmtRate(state.sliderPct / 100, state.unit);
      });
    }

    // 金額かくす
    const hideCheck = container.querySelector('#rulerHideAnswer');
    if (hideCheck) {
      hideCheck.addEventListener('change', () => {
        state.hideAnswer = hideCheck.checked;
        if (global.GameAudio) global.GameAudio.click();
        if (state.tab === 'tape') {
          updateTapeInPlace(container, info, state);
        } else {
          onUpdate();
        }
      });
    }
  }

  global.GameVisuals = {
    createRulerState,
    stopAuto,
    analyzeItem,
    renderRulerBody
  };
})(window);
