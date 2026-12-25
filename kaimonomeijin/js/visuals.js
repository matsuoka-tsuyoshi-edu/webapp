/**
 * テープ図や数直線で考える（v2026.12.25-05）
 * - ドラッグハンドル廃止 → テープ図のどこをドラッグしても10%単位で伸縮（案A）
 * - 穴埋めは空のタップ枠（<button>）→ iPadスクリーンキーボードを絶対出さない！
 * - 自前の「🔢 テンキー ⇔ ✍️ 手書き」別枠ドックで入力
 * - 割引分のマイナス表記（-200）廃止 → 上段: 割引き / 下段: 金額 の2段表示
 */
(function (global) {
  'use strict';

  function num(n) {
    return Math.round(n).toLocaleString('ja-JP');
  }

  function parseNum(v) {
    const cleaned = String(v || '').replace(/[^\d]/g, '');
    return cleaned === '' ? NaN : parseInt(cleaned, 10);
  }

  function isHalfFive(pct) {
    return pct % 10 === 5;
  }

  function stepInfo(basePrice, step) {
    const r = global.GameData.getStepRatio(step);
    const keepPct = r !== null ? Math.round(r * 100) : 100;
    const offPct = 100 - keepPct;
    const finalPrice = global.GameData.calcFinalPrice(basePrice, [step]);
    const offAmt = basePrice - finalPrice;
    const tenPctAmt = basePrice / 10;
    return { basePrice, step, keepPct, offPct, finalPrice, offAmt, tenPctAmt };
  }

  function createPanelState(item) {
    const steps = item.steps || [];
    const s0 = steps.length > 0 ? stepInfo(item.basePrice, steps[0]) : null;
    const s1 = steps.length > 1 ? stepInfo(s0.finalPrice, steps[1]) : null;
    return {
      item,
      stageIdx: 0,
      stages: [s0, s1].filter(Boolean),
      // テープ図
      tapePhase: 0, // 0:定価, 1:10%, 2:割引分(＋ドラッグ), 3:式穴埋め, 4:完了
      tapeConfirmed: false, // 正解後に「つぎへ →」で確認待ちにするフラグ
      showCellNums: true,   // ドラッグ中も小部屋の「10% / ◯円」を表示するトグル
      dragKeepPct: 100,
      inputs: { base: '', ten: '', off: '', eqBase: '', eqOff: '', eqAns: '' },
      tapeMsg: '',
      tapeMsgKind: '',
      tapeHighlightTrap: false,
      // 数直線
      nlPhase: 0, // 0:10%, 1:移動→答え, 2:完了
      nlConfirmed: false,
      nlInputTen: '',
      nlInputAns: '',
      nlMsg: '',
      nlMsgKind: '',
      nlTrapVal: null,
      nlMoved: false
    };
  }

  function createRulerState(items) {
    return {
      tab: 'tape',
      percentOnTop: false,
      mobileIdx: 0,
      panels: (items || []).map(createPanelState),
      // 自前入力ドック状態
      activeSlot: null,   // { pIdx, kind: 'tape'|'nl', field, label }
      dockMode: 'calc',   // 'calc' | 'hand'
      dockPads: []
    };
  }

  function currentStage(ps) {
    return ps.stages[ps.stageIdx] || null;
  }

  function resetPanelForStage(ps) {
    ps.tapePhase = 0;
    ps.tapeConfirmed = false;
    ps.showCellNums = true;
    ps.dragKeepPct = 100;
    ps.inputs = { base: '', ten: '', off: '', eqBase: '', eqOff: '', eqAns: '' };
    ps.tapeMsg = '';
    ps.tapeMsgKind = '';
    ps.tapeHighlightTrap = false;
    ps.nlPhase = 0;
    ps.nlConfirmed = false;
    ps.nlInputTen = '';
    ps.nlInputAns = '';
    ps.nlMsg = '';
    ps.nlMsgKind = '';
    ps.nlTrapVal = null;
    ps.nlMoved = false;
  }

  function getSlotValue(state, slot) {
    if (!slot) return '';
    const ps = state.panels[slot.pIdx];
    if (!ps) return '';
    if (slot.kind === 'tape') return ps.inputs[slot.field] || '';
    return slot.field === 'ten' ? (ps.nlInputTen || '') : (ps.nlInputAns || '');
  }

  function setSlotValue(state, slot, val) {
    if (!slot) return;
    const ps = state.panels[slot.pIdx];
    if (!ps) return;
    if (slot.kind === 'tape') ps.inputs[slot.field] = val;
    else if (slot.field === 'ten') ps.nlInputTen = val;
    else ps.nlInputAns = val;
  }

  function isSlotActive(state, pIdx, kind, field) {
    const s = state.activeSlot;
    return !!(s && s.pIdx === pIdx && s.kind === kind && s.field === field);
  }

  function renderArcBracketSvg(labelText, isRevealed, isSmall) {
    const h = isSmall ? 26 : 30;
    const text = isRevealed ? labelText : '？';
    return `
      <div class="arc-wrap ${isRevealed ? 'revealed' : ''}">
        <svg viewBox="0 0 360 ${h}" class="arc-svg" preserveAspectRatio="none" aria-hidden="true">
          <path d="M4 ${h - 2} Q4 4 46 4 L145 4" class="arc-path arc-left"/>
          <path d="M356 ${h - 2} Q356 4 314 4 L215 4" class="arc-path arc-right"/>
        </svg>
        <div class="arc-pill">定価 <strong>${text}</strong></div>
      </div>`;
  }

  function renderSlotBtn(state, pIdx, kind, field, label, extraClass) {
    const val = getSlotValue(state, { pIdx, kind, field });
    const active = isSlotActive(state, pIdx, kind, field);
    return `<button type="button" class="tp-slot-btn ${extraClass || ''} ${active ? 'active' : ''} ${val !== '' ? 'filled' : ''}" data-slot-pidx="${pIdx}" data-slot-kind="${kind}" data-slot-field="${field}" data-slot-label="${label}" aria-label="${label}">${val !== '' ? Number(val).toLocaleString('ja-JP') : '&nbsp;'}</button>`;
  }

  /**
   * 1店舗ぶんのテープ図（ハンドルなし・どこでもドラッグ・10%単位・2段正数表示）
   */
  function renderTapePanel(state, ps, pIdx) {
    const item = ps.item;
    const st = currentStage(ps);
    const hasDiscount = !!st;
    const isDouble = ps.stages.length > 1;
    const stageLabel = isDouble ? (ps.stageIdx === 0 ? '① 1回目の割引' : '② 2回目の割引（残りが新100%）') : '';

    if (!hasDiscount) {
      return `
        <div class="tp-card">
          <div class="tp-head">
            <span class="tp-store">${item.label || ''}</span>
            <span class="tp-pitch">${item.pitch || item.displayTag || ''}</span>
          </div>
          <div class="tp-no-disc">
            ${renderArcBracketSvg(num(item.basePrice), true, true)}
            <div class="tp-bar-track static">
              <div class="tp-bar-keep" style="width:100%"><span>${num(item.basePrice)}</span></div>
            </div>
            <div class="tp-note">割引なし → そのまま <strong>${num(item.basePrice)}</strong></div>
            <button type="button" class="mini-btn active" data-apply="${item.basePrice}" data-pidx="${pIdx}">この金額をレジへ</button>
          </div>
        </div>`;
    }

    const baseKnown = ps.tapePhase >= 1 || (ps.tapePhase === 0 && ps.tapeConfirmed);
    const tenKnown = ps.tapePhase >= 2 || (ps.tapePhase === 1 && ps.tapeConfirmed);
    const offKnown = ps.tapePhase >= 3 || (ps.tapePhase === 2 && ps.tapeConfirmed);
    const allDone = ps.tapePhase >= 4;

    const isFiveStep = isHalfFive(st.offPct);
    const showTenGrid = ps.tapePhase >= 1;
    const showTenNums = (ps.tapePhase === 1 && ps.tapeConfirmed) || (ps.tapePhase === 2 && ps.showCellNums);
    const gridLines = showTenGrid
      ? `<div class="tp-grid-10">${Array.from({ length: 10 }, (_, i) => {
          const isFirst = ps.tapePhase === 1 && i === 0;
          const cellNum = showTenNums
            ? `<span class="tp-cell-num ${isFirst ? 'main' : 'sub'}"><span class="cn-top">10%</span><span class="cn-yen">${num(st.tenPctAmt)}円</span></span>`
            : '';
          return `<div class="tp-cell ${isFirst ? 'glow-first' : ''} ${isFiveStep ? 'has-half' : ''}">${cellNum}</div>`;
        }).join('')}</div>`
      : '';

    const currentKeepW = ps.tapePhase >= 2 ? ps.dragKeepPct : 100;
    const currentCutW = 100 - currentKeepW;
    const draggable = ps.tapePhase >= 2 && !ps.tapeConfirmed && ps.tapePhase <= 3;

    const keepInnerText = (ps.tapePhase === 0 && !ps.tapeConfirmed)
      ? ''
      : (ps.tapePhase === 0 && ps.tapeConfirmed)
        ? num(st.basePrice)
        : (ps.tapePhase === 1 && ps.tapeConfirmed)
          ? '' // 10マス内の数字を見やすくするため中央は空に
          : ps.tapePhase === 1
            ? num(st.basePrice)
            : ps.tapePhase === 2
              ? ''
              : ps.tapePhase === 3
                ? `${num(st.basePrice)} − ${num(st.offAmt)}`
                : `${num(st.finalPrice)}`;

    // 最後の式穴埋め時の赤枠フォーカス連動
    let focusTarget = '';
    if (ps.tapePhase === 3) {
      if (isSlotActive(state, pIdx, 'tape', 'eqBase')) focusTarget = 'base';
      else if (isSlotActive(state, pIdx, 'tape', 'eqOff')) focusTarget = 'off';
      else focusTarget = 'ans'; // eqAns選択中またはデフォルトは「求める金額（青い残り）」
    }

    // マイナス表記なし！上段：割引き / 下段：金額 の2段表示
    // ドラッグ中に10%表示ONのときは小部屋文字と重ならないようカット内テキストを控えめに
    let cutInnerHtml = '';
    if (ps.tapePhase >= 2 && currentCutW > 0) {
      if (offKnown) {
        cutInnerHtml = `<span class="cut-top">${st.step.label}</span><span class="cut-amt">${num(st.offAmt)}</span>`;
      } else if (!ps.showCellNums) {
        cutInnerHtml = `<span class="cut-top">${currentCutW}%引き</span>`;
      }
    }

    const draggedOffPct = 100 - currentKeepW;
    const isDragTarget = draggedOffPct === st.offPct;

    let stepUi = '';
    if (ps.tapeConfirmed) {
      stepUi = `
        <div class="tp-step-box done">
          <div class="tp-done-text">${ps.tapePhase === 0 ? `◯ もとの定価 ${num(st.basePrice)}！` : ps.tapePhase === 1 ? `◯ 10%分 ＝ ${num(st.tenPctAmt)}！` : `◯ ${st.step.label}分 ＝ ${num(st.offAmt)}！`}</div>
          <button type="button" class="mini-btn active" data-tadvance="${pIdx}">つぎへ →</button>
        </div>`;
    } else if (ps.tapePhase === 0) {
      stepUi = `
        <div class="tp-step-box">
          <div class="tp-step-title">① もとの定価をタップして入れよう</div>
          <div class="tp-inline-form">
            <span>もとの定価</span>
            ${renderSlotBtn(state, pIdx, 'tape', 'base', 'もとの定価')}
            <button type="button" class="mini-btn active" data-tcheck="base" data-pidx="${pIdx}">OK</button>
          </div>
        </div>`;
    } else if (ps.tapePhase === 1) {
      stepUi = `
        <div class="tp-step-box">
          <div class="tp-step-title">② 10等分した <strong>1こ分（10%／1割）</strong> は？</div>
          <div class="tp-inline-form">
            <span>10%分 ＝</span>
            ${renderSlotBtn(state, pIdx, 'tape', 'ten', '10%分')}
            <button type="button" class="mini-btn active" data-tcheck="ten" data-pidx="${pIdx}">OK</button>
          </div>
        </div>`;
    } else if (ps.tapePhase === 2) {
      const halfHint = isHalfFive(st.offPct)
        ? `10%＝${num(st.tenPctAmt)}、5%＝${num(st.tenPctAmt / 2)}`
        : `10%＝${num(st.tenPctAmt)}`;
      const unitNote = isHalfFive(st.offPct) ? '（5%ずつ）' : '';
      stepUi = `
        <div class="tp-step-box">
          <div class="tp-step-title">③ テープをドラッグして <strong>${st.step.label}</strong> にし、金額を入れよう（${halfHint}）</div>
          <div class="tp-drag-row">
            <span class="tp-drag-hint" data-drag-status="${pIdx}">↔ いま：<strong>${draggedOffPct}%引き</strong>${isDragTarget ? ' ✨ピッタリ！' : unitNote}</span>
            <button type="button" class="tp-mini-toggle ${ps.showCellNums ? 'active' : ''}" data-toggle-cells="${pIdx}">10%表示 ${ps.showCellNums ? 'ON' : 'OFF'}</button>
          </div>
          <div class="tp-inline-form">
            <span>${st.step.label}分 ＝</span>
            ${renderSlotBtn(state, pIdx, 'tape', 'off', `${st.step.label}分`)}
            <button type="button" class="mini-btn active" data-tcheck="off" data-pidx="${pIdx}">OK</button>
          </div>
        </div>`;
    } else if (ps.tapePhase === 3) {
      stepUi = `
        <div class="tp-step-box">
          <div class="tp-step-title">④ 最後の式を穴埋めしよう</div>
          <div class="eq-grid-labels">
            <span>定価</span><span></span><span>割引きぶん</span><span></span><span>求める金額</span>
          </div>
          <div class="eq-grid-inputs">
            ${renderSlotBtn(state, pIdx, 'tape', 'eqBase', '定価', 'sm')}
            <span class="eq-op">−</span>
            ${renderSlotBtn(state, pIdx, 'tape', 'eqOff', '割引きぶん', 'sm')}
            <span class="eq-op">＝</span>
            ${renderSlotBtn(state, pIdx, 'tape', 'eqAns', '求める金額', 'sm')}
          </div>
          <div class="tp-eq-actions">
            <button type="button" class="mini-btn active" data-tcheck="eq" data-pidx="${pIdx}">たしかめる</button>
          </div>
        </div>`;
    } else {
      if (isDouble && ps.stageIdx === 0) {
        stepUi = `
          <div class="tp-step-box done">
            <div class="tp-done-text">◯ 1回目クリア！ <strong>${num(st.finalPrice)}</strong> が新100%！</div>
            <button type="button" class="mini-btn active" data-next-stage="${pIdx}">② 2回目の割引へ →</button>
          </div>`;
      } else {
        stepUi = `
          <div class="tp-step-box done">
            <div class="tp-done-text">◯ バッチリ！ <strong>${num(st.finalPrice)}</strong></div>
            <button type="button" class="mini-btn active" data-apply="${st.finalPrice}" data-pidx="${pIdx}">この金額をレジへ</button>
          </div>`;
      }
    }

    const trapClass = ps.tapeHighlightTrap ? 'trap-highlight' : '';

    return `
      <div class="tp-card ${allDone ? 'is-done' : ''}" data-tp-card="${pIdx}">
        <div class="tp-head">
          <span class="tp-store">${item.label || ''}</span>
          <span class="tp-pitch">${item.pitch || item.displayTag || ''}</span>
        </div>
        ${stageLabel ? `<div class="tp-stage-badge">${stageLabel}</div>` : ''}

        <div class="${focusTarget === 'base' ? 'arc-red-focus' : ''}">
          ${renderArcBracketSvg(num(st.basePrice), baseKnown, false)}
        </div>

        <!-- ハンドルなし・どこをドラッグしても10%単位で伸び縮み！ -->
        <div class="tp-bar-track ${draggable ? 'is-draggable' : ''} ${trapClass} ${focusTarget === 'base' ? 'red-focus' : ''}" data-drag-track="${pIdx}" ${draggable ? 'title="左右にドラッグして伸縮"' : ''}>
          ${gridLines}
          <div class="tp-bar-keep ${ps.tapePhase >= 3 ? 'is-formula' : ''} ${currentCutW === 0 ? 'is-full' : ''} ${focusTarget === 'ans' ? 'red-focus' : ''}" style="width:${currentKeepW}%">
            <span>${keepInnerText}</span>
          </div>
          ${ps.tapePhase >= 2 ? `
            <div class="tp-bar-cut ${offKnown ? 'is-filled' : ''} ${currentCutW === 0 ? 'is-empty' : ''} ${focusTarget === 'off' ? 'red-focus' : ''}" style="width:${currentCutW}%">
              ${cutInnerHtml}
            </div>
          ` : ''}
        </div>

        ${ps.tapeMsg ? `<div class="tp-msg ${ps.tapeMsgKind}">${ps.tapeMsg}</div>` : ''}
        ${stepUi}
      </div>`;
  }

  /**
   * 1店舗ぶんの2本の数直線
   */
  function renderNumberLinePanel(state, ps, pIdx, percentOnTop) {
    const item = ps.item;
    const st = currentStage(ps);
    const isDouble = ps.stages.length > 1;

    if (!st) {
      return `
        <div class="tp-card">
          <div class="tp-head">
            <span class="tp-store">${item.label || ''}</span>
            <span class="tp-pitch">${item.pitch || item.displayTag || ''}</span>
          </div>
          <div class="tp-note">割引なし → そのまま <strong>${num(item.basePrice)}</strong></div>
          <button type="button" class="mini-btn active" data-apply="${item.basePrice}" data-pidx="${pIdx}">この金額をレジへ</button>
        </div>`;
    }

    const W = 440;
    const x0 = 46;
    const x100 = 398;
    const lineW = x100 - x0;
    const yTop = 64;
    const yBot = 128;
    const yYen = percentOnTop ? yBot : yTop;
    const yPct = percentOnTop ? yTop : yBot;

    const tenKnown = ps.nlPhase >= 1;
    const targetPct = st.keepPct;
    const markerPct = ps.nlMoved ? targetPct : 100;
    const markerX = x0 + (lineW * markerPct) / 100;
    const ansDone = ps.nlPhase >= 2;

    const ticks = Array.from({ length: 11 }, (_, i) => {
      const tx = x0 + (lineW * i) / 10;
      const pctTxt = i * 10;
      const showPctLbl = i === 0 || i === 5 || (i % 2 === 0 && i < 10);
      const cellMidX = x0 + (lineW * (i + 0.5)) / 10;
      const cellHint = (tenKnown && i < 10)
        ? `<text x="${cellMidX}" y="${yYen + (percentOnTop ? 22 : -15)}" font-size="9" fill="#607d8b" opacity="0.6" text-anchor="middle">${num(st.tenPctAmt)}</text>`
        : '';
      return `
        <line x1="${tx}" y1="${yTop - 5}" x2="${tx}" y2="${yBot + 5}" stroke="#cbd5e1" stroke-width="${i === 0 || i === 10 ? 0 : 1}" stroke-dasharray="3 3"/>
        <line x1="${tx}" y1="${yYen - 6}" x2="${tx}" y2="${yYen + 6}" stroke="#1d3557" stroke-width="${i === 0 || i === 10 ? 2.5 : 1.5}"/>
        <line x1="${tx}" y1="${yPct - 6}" x2="${tx}" y2="${yPct + 6}" stroke="#1d3557" stroke-width="${i === 0 || i === 10 ? 2.5 : 1.5}"/>
        ${showPctLbl ? `<text x="${tx}" y="${yPct + (percentOnTop ? -12 : 19)}" font-size="10.5" fill="#334155" text-anchor="middle">${pctTxt}%</text>` : ''}
        ${cellHint}
      `;
    }).join('');

    const trapSvg = (ps.nlTrapVal !== null) ? (() => {
      const trapPct = Math.round((ps.nlTrapVal / st.basePrice) * 100);
      const tx = Math.max(x0, Math.min(x100, x0 + (lineW * trapPct) / 100));
      return `
        <line x1="${tx}" y1="${yTop - 16}" x2="${tx}" y2="${yBot + 14}" stroke="#e63946" stroke-width="2.5" stroke-dasharray="4 2"/>
        <rect x="${Math.max(8, Math.min(W - 88, tx - 40))}" y="${yTop - 48}" width="80" height="19" rx="9" fill="#e63946"/>
        <text x="${Math.max(48, Math.min(W - 48, tx))}" y="${yTop - 35}" font-size="9.5" font-weight="bold" fill="#fff" text-anchor="middle">ここ(${num(ps.nlTrapVal)})</text>
      `;
    })() : '';

    let stepUi = '';
    if (ps.nlConfirmed) {
      stepUi = `
        <div class="tp-step-box done">
          <div class="tp-done-text">◯ 10%分 ＝ <strong>${num(st.tenPctAmt)}</strong>！目盛りに入ったね。</div>
          <button type="button" class="mini-btn active" data-nladvance="${pIdx}">つぎへ →</button>
        </div>`;
    } else if (ps.nlPhase === 0) {
      stepUi = `
        <div class="tp-step-box">
          <div class="tp-step-title">① まず <strong>10%分</strong> の金額をタップして入れよう</div>
          <div class="tp-inline-form">
            <span>10% ＝</span>
            ${renderSlotBtn(state, pIdx, 'nl', 'ten', '10%分')}
            <button type="button" class="mini-btn active" data-nlcheck="ten" data-pidx="${pIdx}">OK</button>
          </div>
        </div>`;
    } else if (ps.nlPhase === 1) {
      stepUi = `
        <div class="tp-step-box">
          <div class="tp-step-title">② <strong>${targetPct}%</strong> のところの金額を入れよう</div>
          <div class="tp-inline-form">
            <span>${targetPct}% ＝</span>
            ${renderSlotBtn(state, pIdx, 'nl', 'ans', `${targetPct}%の金額`)}
            <button type="button" class="mini-btn active" data-nlcheck="ans" data-pidx="${pIdx}">OK</button>
          </div>
        </div>`;
    } else {
      if (isDouble && ps.stageIdx === 0) {
        stepUi = `
          <div class="tp-step-box done">
            <div class="tp-done-text">◯ 1回目クリア！ <strong>${num(st.finalPrice)}</strong> が新100%</div>
            <button type="button" class="mini-btn active" data-next-stage="${pIdx}">② 2回目へ →</button>
          </div>`;
      } else {
        stepUi = `
          <div class="tp-step-box done">
            <div class="tp-done-text">◯ せいかい！ <strong>${num(st.finalPrice)}</strong></div>
            <button type="button" class="mini-btn active" data-apply="${st.finalPrice}" data-pidx="${pIdx}">この金額をレジへ</button>
          </div>`;
      }
    }

    // 100%縦線の上側ラベル（マーカーが100%位置にあるときは重複しないよう非表示！）
    const hideTop100Yen = (!percentOnTop && !ps.nlMoved && !ansDone);

    return `
      <div class="tp-card ${ansDone ? 'is-done' : ''}">
        <div class="tp-head">
          <span class="tp-store">${item.label || ''}</span>
          <span class="tp-pitch">${item.pitch || item.displayTag || ''}</span>
        </div>
        ${isDouble ? `<div class="tp-stage-badge">${ps.stageIdx === 0 ? '① 1回目' : '② 2回目（残りが新100%）'}</div>` : ''}
        ${renderArcBracketSvg(num(st.basePrice), true, true)}

        <div class="nl-wrap">
          <svg viewBox="0 -8 ${W} 184" class="visual-svg" role="img" aria-label="2本の数直線">
            <line x1="${x100}" y1="${yTop - 16}" x2="${x100}" y2="${yBot + 16}" stroke="#e09f3e" stroke-width="3"/>
            ${hideTop100Yen ? '' : `<text x="${x100}" y="${yTop - 24}" font-size="10.5" font-weight="bold" fill="#b5651d" text-anchor="middle">${percentOnTop ? '100%' : num(st.basePrice)}</text>`}
            <text x="${x100}" y="${yBot + 31}" font-size="10.5" font-weight="bold" fill="#b5651d" text-anchor="middle">${percentOnTop ? num(st.basePrice) : '100%'}</text>

            <text x="14" y="${yYen + 4}" font-size="12" font-weight="bold" fill="#1d3557">円</text>
            <line x1="${x0}" y1="${yYen}" x2="${W - 14}" y2="${yYen}" stroke="#1d3557" stroke-width="2.6"/>
            <polygon points="${W - 16},${yYen - 5} ${W - 6},${yYen} ${W - 16},${yYen + 5}" fill="#1d3557"/>

            <text x="14" y="${yPct + 4}" font-size="12" font-weight="bold" fill="#2a9d8f">％</text>
            <line x1="${x0}" y1="${yPct}" x2="${W - 14}" y2="${yPct}" stroke="#2a9d8f" stroke-width="2.6"/>
            <polygon points="${W - 16},${yPct - 5} ${W - 6},${yPct} ${W - 16},${yPct + 5}" fill="#2a9d8f"/>

            <text x="${x0}" y="${yTop - 10}" font-size="10" fill="#475569" text-anchor="middle">0</text>
            <text x="${x0}" y="${yBot + 18}" font-size="10" fill="#475569" text-anchor="middle">0</text>

            ${ticks}
            ${trapSvg}

            <g class="nl-mover" style="transform: translateX(${markerX - x100}px);">
              <line x1="${x100}" y1="${yTop - 8}" x2="${x100}" y2="${yBot + 8}" stroke="${ansDone ? '#2a9d8f' : '#ff6b2b'}" stroke-width="3.2"/>
              <circle cx="${x100}" cy="${yPct}" r="6" fill="${ansDone ? '#2a9d8f' : '#ff6b2b'}" stroke="#fff" stroke-width="2"/>
              <rect x="${x100 - 24}" y="${yYen - 12}" width="48" height="24" rx="7" fill="${ansDone ? '#2a9d8f' : '#fff'}" stroke="${ansDone ? '#1d6f65' : '#ff6b2b'}" stroke-width="2.5"/>
              <text x="${x100}" y="${yYen + 4}" font-size="11.5" font-weight="bold" fill="${ansDone ? '#fff' : '#c94812'}" text-anchor="middle">${ansDone ? num(st.finalPrice) : (ps.nlMoved ? '' : num(st.basePrice))}</text>
            </g>
          </svg>
        </div>

        ${ps.nlMsg ? `<div class="tp-msg ${ps.nlMsgKind}">${ps.nlMsg}</div>` : ''}
        ${stepUi}
      </div>`;
  }

  /**
   * 自前の入力ドック（🔢 テンキー ⇔ ✍️ 手書き）を描画
   * ※OSスクリーンキーボードを絶対出さないための専用別枠！
   */
  function renderDock(dockHost, state, rerender) {
    if (!state.activeSlot) {
      dockHost.innerHTML = '';
      dockHost.classList.add('hidden');
      return;
    }
    const slot = state.activeSlot;
    const curVal = getSlotValue(state, slot);
    dockHost.classList.remove('hidden');

    dockHost.innerHTML = `
      <div class="rdock-head">
        <span class="rdock-title">入力中：<strong>${slot.label}</strong> ＝ <em id="rdockPreview">${curVal !== '' ? Number(curVal).toLocaleString('ja-JP') : ''}</em></span>
        <div class="rdock-mode-tabs">
          <button type="button" class="rdock-mtab ${state.dockMode === 'calc' ? 'active' : ''}" data-dm="calc">🔢 テンキー</button>
          <button type="button" class="rdock-mtab ${state.dockMode === 'hand' ? 'active' : ''}" data-dm="hand">✍️ 手書き</button>
        </div>
        <button type="button" class="rdock-close" id="btnDockClose" aria-label="入力パッドを閉じる">✕</button>
      </div>
      ${state.dockMode === 'calc' ? `
        <div class="rdock-pad">
          ${['1','2','3','4','5','6','7','8','9','0','00','back'].map((k) =>
            `<button type="button" class="rdock-key" data-dk="${k}">${k === 'back' ? '⌫' : k}</button>`
          ).join('')}
          <button type="button" class="rdock-key clear" data-dk="clear">C</button>
          <button type="button" class="rdock-key ok" data-dk="ok">OK</button>
        </div>
      ` : `
        <div class="rdock-hand">
          <div class="rdock-hand-grid">
            ${['千','百','十','一'].map((lbl, i) => `
              <div class="rh-slot">
                <div class="rh-head">${lbl}<button type="button" class="hs-clr" data-rhclr="${i}">✕</button></div>
                <canvas class="hs-canvas" id="rhCanvas${i}"></canvas>
                <div class="hs-bubble" id="rhBubble${i}">${i === 0 ? '空OK' : 'かく'}</div>
              </div>`).join('')}
          </div>
          <div class="rdock-hand-btns">
            <button type="button" class="rdock-key clear" id="btnRhClear">ぜんぶ消す</button>
            <button type="button" class="rdock-key ok" id="btnRhOk">OK（判定する）</button>
          </div>
        </div>
      `}
    `;

    // タブ切替
    dockHost.querySelectorAll('[data-dm]').forEach((b) => {
      b.addEventListener('click', () => {
        state.dockMode = b.dataset.dm;
        if (global.GameAudio) global.GameAudio.click();
        renderDock(dockHost, state, rerender);
      });
    });

    const closeBtn = dockHost.querySelector('#btnDockClose');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        state.activeSlot = null;
        if (global.GameAudio) global.GameAudio.click();
        rerender();
      });
    }

    // テンキー処理
    dockHost.querySelectorAll('[data-dk]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.dk;
        let v = getSlotValue(state, slot);
        if (k === 'clear') { v = ''; if (global.GameAudio) global.GameAudio.key(); }
        else if (k === 'back') { v = v.slice(0, -1); if (global.GameAudio) global.GameAudio.key(); }
        else if (k === 'ok') {
          runSlotCheck(state, slot, rerender);
          return;
        } else {
          if (global.GameAudio) global.GameAudio.key();
          if (v.length < 5) v = (v === '0' ? '' : v) + k;
        }
        setSlotValue(state, slot, v);
        const prev = dockHost.querySelector('#rdockPreview');
        if (prev) prev.textContent = v !== '' ? Number(v).toLocaleString('ja-JP') : '';
        updateSlotButtonText(state, slot);
      });
    });

    // 手書きパッド初期化（下位桁が未記入なら自動0補完せず全部書かせる！）
    if (state.dockMode === 'hand' && global.DigitPad) {
      state.dockPads = [];
      const readDockHand = () => {
        const len = state.dockPads.length;
        let firstFilled = -1;
        for (let i = 0; i < len; i++) {
          if (state.dockPads[i].hasStrokes) { firstFilled = i; break; }
        }
        if (firstFilled < 0) return { val: '', incomplete: false, display: '' };
        let missing = false;
        let str = '';
        let disp = [];
        for (let i = firstFilled; i < len; i++) {
          const p = state.dockPads[i];
          if (!p.hasStrokes) {
            missing = true;
            disp.push('_');
          } else {
            if (!p.prediction) p.recognizeNow();
            const d = p.prediction ? String(p.prediction.digit) : '_';
            if (d === '_') missing = true;
            str += d;
            disp.push(d);
          }
        }
        if (missing) return { val: '', incomplete: true, display: disp.join(' ') };
        return { val: String(parseInt(str, 10)), incomplete: false, display: Number(parseInt(str, 10)).toLocaleString('ja-JP') };
      };

      const syncHandToSlot = () => {
        const res = readDockHand();
        setSlotValue(state, slot, res.val);
        const prev = dockHost.querySelector('#rdockPreview');
        if (prev) prev.textContent = res.display;
        updateSlotButtonText(state, slot);
      };

      for (let i = 0; i < 4; i++) {
        const c = dockHost.querySelector('#rhCanvas' + i);
        const bb = dockHost.querySelector('#rhBubble' + i);
        if (!c) continue;
        state.dockPads.push(new global.DigitPad({
          canvas: c,
          bubbleEl: bb,
          placeholderText: i === 0 ? '空OK' : 'かく',
          disallowZero: false,
          onUpdate: syncHandToSlot
        }));
      }

      dockHost.querySelectorAll('[data-rhclr]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (global.GameAudio) global.GameAudio.key();
          const p = state.dockPads[parseInt(btn.dataset.rhclr, 10)];
          if (p) p.clear();
        });
      });
      const clrAll = dockHost.querySelector('#btnRhClear');
      if (clrAll) clrAll.addEventListener('click', () => {
        if (global.GameAudio) global.GameAudio.key();
        state.dockPads.forEach((p) => p.clear());
      });
      const okHand = dockHost.querySelector('#btnRhOk');
      if (okHand) okHand.addEventListener('click', () => {
        const res = readDockHand();
        if (res.incomplete) {
          if (global.GameAudio) global.GameAudio.wrong();
          const prev = dockHost.querySelector('#rdockPreview');
          if (prev) prev.textContent = `${res.display}（全部かこう！）`;
          return;
        }
        syncHandToSlot();
        runSlotCheck(state, slot, rerender);
      });
    }
  }

  function updateSlotButtonText(state, slot) {
    const val = getSlotValue(state, slot);
    const btn = document.querySelector(`[data-slot-pidx="${slot.pIdx}"][data-slot-kind="${slot.kind}"][data-slot-field="${slot.field}"]`);
    if (btn) {
      btn.innerHTML = val !== '' ? Number(val).toLocaleString('ja-JP') : '&nbsp;';
      btn.classList.toggle('filled', val !== '');
    }
  }

  function runSlotCheck(state, slot, rerender) {
    // 式穴埋め（eqBase / eqOff / eqAns）でドック内OKを押したときは、未入力枠があれば自動で次へ進む！
    if (slot.kind === 'tape' && slot.field.startsWith('eq')) {
      const ps = state.panels[slot.pIdx];
      if (ps) {
        const order = [
          { field: 'eqBase', label: '定価' },
          { field: 'eqOff', label: '割引きぶん' },
          { field: 'eqAns', label: '求める金額' }
        ];
        const curIdx = order.findIndex((o) => o.field === slot.field);
        const nextEmpty = order.slice(curIdx + 1).concat(order.slice(0, curIdx))
          .find((o) => (ps.inputs[o.field] || '') === '');
        if (nextEmpty) {
          state.activeSlot = { pIdx: slot.pIdx, kind: 'tape', field: nextEmpty.field, label: nextEmpty.label };
          if (global.GameAudio) global.GameAudio.click();
          rerender();
          return;
        }
      }
    }
    const kind = slot.kind === 'tape'
      ? (slot.field.startsWith('eq') ? 'eq' : slot.field)
      : slot.field;
    const sel = slot.kind === 'tape'
      ? `[data-tcheck="${kind}"][data-pidx="${slot.pIdx}"]`
      : `[data-nlcheck="${kind}"][data-pidx="${slot.pIdx}"]`;
    const btn = document.querySelector(sel);
    if (btn) btn.click();
    else rerender();
  }

  function renderRulerBody(container, state, onApplyAnswer) {
    const panels = state.panels;
    if (!panels || panels.length === 0) return;
    if (state.mobileIdx >= panels.length) state.mobileIdx = 0;

    const rerender = () => renderRulerBody(container, state, onApplyAnswer);

    const mobileTabs = panels.length > 1 ? `
      <div class="ruler-mobile-tabs">
        ${panels.map((ps, idx) => `
          <button type="button" class="ruler-chip ${idx === state.mobileIdx ? 'active' : ''}" data-m-tab="${idx}">
            ${ps.item.label || ('商品' + (idx + 1))}
          </button>`).join('')}
      </div>` : '';

    const nlOrderSwitch = state.tab === 'numberline' ? `
      <button type="button" class="mini-btn order-btn" id="btnToggleNlOrder">
        上下切替：${state.percentOnTop ? '％が上 / 円が下' : '円が上 / ％が下'}
      </button>` : '';

    container.innerHTML = `
      <div class="ruler-toolbar">
        <div class="ruler-mode-tabs">
          <button type="button" class="tab-btn ${state.tab === 'tape' ? 'active' : ''}" data-r-tab="tape">テープ図</button>
          <button type="button" class="tab-btn ${state.tab === 'numberline' ? 'active' : ''}" data-r-tab="numberline">2本の数直線</button>
        </div>
        ${nlOrderSwitch}
      </div>
      ${mobileTabs}
      <div class="ruler-compare-grid count-${panels.length}">
        ${panels.map((ps, idx) => `
          <div class="ruler-col ${idx === state.mobileIdx ? 'mobile-show' : ''}">
            ${state.tab === 'tape'
              ? renderTapePanel(state, ps, idx)
              : renderNumberLinePanel(state, ps, idx, state.percentOnTop)}
          </div>`).join('')}
      </div>
      <div id="rulerKeypadDock" class="ruler-dock hidden"></div>
    `;

    const dockHost = container.querySelector('#rulerKeypadDock');
    renderDock(dockHost, state, rerender);

    // タブ切替
    container.querySelectorAll('[data-r-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        state.tab = b.dataset.rTab;
        state.activeSlot = null;
        if (global.GameAudio) global.GameAudio.click();
        rerender();
      });
    });
    container.querySelectorAll('[data-m-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        state.mobileIdx = parseInt(b.dataset.mTab, 10);
        state.activeSlot = null;
        if (global.GameAudio) global.GameAudio.click();
        rerender();
      });
    });
    const orderBtn = container.querySelector('#btnToggleNlOrder');
    if (orderBtn) {
      orderBtn.addEventListener('click', () => {
        state.percentOnTop = !state.percentOnTop;
        if (global.GameAudio) global.GameAudio.click();
        rerender();
      });
    }

    // 穴埋め枠タップ → 自前入力ドックを開く（OSキーボード絶対回避！）
    container.querySelectorAll('[data-slot-pidx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (global.GameAudio) global.GameAudio.click();
        state.activeSlot = {
          pIdx: parseInt(btn.dataset.slotPidx, 10),
          kind: btn.dataset.slotKind,
          field: btn.dataset.slotField,
          label: btn.dataset.slotLabel
        };
        container.querySelectorAll('.tp-slot-btn').forEach((x) => x.classList.remove('active'));
        btn.classList.add('active');
        // 最後の式穴埋め時はタップした欄に対応するテープ図領域を赤枠フォーカス！
        if (state.activeSlot.kind === 'tape' && state.activeSlot.field.startsWith('eq')) {
          const card = container.querySelector(`[data-tp-card="${state.activeSlot.pIdx}"]`);
          if (card) {
            card.querySelectorAll('.red-focus, .arc-red-focus').forEach((el) => el.classList.remove('red-focus', 'arc-red-focus'));
            if (state.activeSlot.field === 'eqBase') {
              const arc = card.querySelector('.arc-wrap')?.parentElement;
              const trk = card.querySelector('.tp-bar-track');
              if (arc) arc.classList.add('arc-red-focus');
              if (trk) trk.classList.add('red-focus');
            } else if (state.activeSlot.field === 'eqOff') {
              const cut = card.querySelector('.tp-bar-cut');
              if (cut) cut.classList.add('red-focus');
            } else if (state.activeSlot.field === 'eqAns') {
              const keep = card.querySelector('.tp-bar-keep');
              if (keep) keep.classList.add('red-focus');
            }
          }
        }
        renderDock(dockHost, state, rerender);
      });
    });

    // テープ図チェック（正解したら確認待ち → 「つぎへ →」で進む！）
    container.querySelectorAll('[data-tcheck]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pIdx = parseInt(btn.dataset.pidx, 10);
        const ps = panels[pIdx];
        const st = currentStage(ps);
        const kind = btn.dataset.tcheck;
        ps.tapeHighlightTrap = false;

        if (kind === 'base') {
          const val = parseNum(ps.inputs.base);
          if (val === st.basePrice) {
            ps.tapeConfirmed = true;
            state.activeSlot = null;
            ps.tapeMsg = '';
            ps.tapeMsgKind = '';
            if (global.GameAudio) global.GameAudio.select();
          } else {
            ps.tapeMsg = 'あらら💦 上の商売文句の「定価」を見てみよう！';
            ps.tapeMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          }
          rerender();
        } else if (kind === 'ten') {
          const val = parseNum(ps.inputs.ten);
          if (val === st.tenPctAmt) {
            ps.tapeConfirmed = true;
            state.activeSlot = null;
            ps.tapeMsg = '';
            ps.tapeMsgKind = '';
            if (global.GameAudio) global.GameAudio.select();
          } else {
            ps.tapeMsg = `あらら💦 ${num(st.basePrice)} を10等分（÷10）してみよう！`;
            ps.tapeMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          }
          rerender();
        } else if (kind === 'off') {
          const val = parseNum(ps.inputs.off);
          if (val === st.offAmt) {
            const unit = isHalfFive(st.offPct) ? 5 : 10;
            ps.tapeConfirmed = true;
            state.activeSlot = null;
            ps.dragKeepPct = Math.round(st.keepPct / unit) * unit;
            ps.tapeMsg = '';
            ps.tapeMsgKind = '';
            if (global.GameAudio) global.GameAudio.select();
          } else if (val === st.finalPrice) {
            ps.tapeMsg = `おっ！${num(val)} は「のこりの金額」だよ！ここは「${st.step.label}分（赤いところ）」を入れよう。`;
            ps.tapeMsgKind = 'trap';
            ps.tapeHighlightTrap = true;
            if (global.GameAudio) global.GameAudio.wrong();
          } else {
            ps.tapeMsg = `あらら💦 10%＝${num(st.tenPctAmt)} を使って ${st.offPct}%分を求めよう！`;
            ps.tapeMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          }
          rerender();
        } else if (kind === 'eq') {
          const eb = parseNum(ps.inputs.eqBase);
          const eo = parseNum(ps.inputs.eqOff);
          const ea = parseNum(ps.inputs.eqAns);
          const missing = [];
          if (Number.isNaN(eb)) missing.push('定価');
          if (Number.isNaN(eo)) missing.push('割引きぶん');
          if (Number.isNaN(ea)) missing.push('求める金額');
          if (missing.length > 0) {
            ps.tapeMsg = `まだ空いている枠（${missing.join('・')}）も入れてね！`;
            ps.tapeMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          } else if (eb === st.basePrice && eo === st.offAmt && ea === st.finalPrice) {
            ps.tapePhase = 4;
            ps.tapeMsg = '';
            state.activeSlot = null;
            if (global.GameAudio) global.GameAudio.correct();
          } else if (ea === st.offAmt) {
            ps.tapeMsg = `おっ！${num(ea)} は「${st.step.label}分（赤いところ）」だよ！求めたいのは「青いところ（のこり）」だよ！`;
            ps.tapeMsgKind = 'trap';
            ps.tapeHighlightTrap = true;
            if (global.GameAudio) global.GameAudio.wrong();
          } else if (eb !== st.basePrice) {
            ps.tapeMsg = `あらら💦「定価」は ${num(st.basePrice)} だよ！`;
            ps.tapeMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          } else if (eo !== st.offAmt) {
            ps.tapeMsg = `あらら💦「割引きぶん」は ${num(st.offAmt)} だよ！`;
            ps.tapeMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          } else {
            ps.tapeMsg = `あらら💦 ${num(st.basePrice)} − ${num(st.offAmt)} の答えをたしかめよう！`;
            ps.tapeMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          }
          rerender();
        }
      });
    });

    // 10%表示 ON/OFF トグル
    container.querySelectorAll('[data-toggle-cells]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ps = panels[parseInt(btn.dataset.toggleCells, 10)];
        ps.showCellNums = !ps.showCellNums;
        if (global.GameAudio) global.GameAudio.click();
        rerender();
      });
    });

    // テープ図「つぎへ →」ボタン（1割の後は満タン100%から子どもが自分でドラッグ！）
    container.querySelectorAll('[data-tadvance]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pIdx = parseInt(btn.dataset.tadvance, 10);
        const ps = panels[pIdx];
        const st = currentStage(ps);
        ps.tapeConfirmed = false;
        ps.tapeMsg = '';
        if (ps.tapePhase === 0) {
          ps.tapePhase = 1;
          state.activeSlot = { pIdx, kind: 'tape', field: 'ten', label: '10%分' };
        } else if (ps.tapePhase === 1) {
          ps.tapePhase = 2;
          ps.dragKeepPct = 100; // あらかじめ縮めない！満タンから自分で動かす！
          state.activeSlot = { pIdx, kind: 'tape', field: 'off', label: `${st.step.label}分` };
        } else if (ps.tapePhase === 2) {
          const unit = isHalfFive(st.offPct) ? 5 : 10;
          ps.tapePhase = 3;
          ps.dragKeepPct = Math.round(st.keepPct / unit) * unit;
          state.activeSlot = { pIdx, kind: 'tape', field: 'eqBase', label: '定価' };
        }
        if (global.GameAudio) global.GameAudio.select();
        rerender();
      });
    });

    // 数直線チェック（10%正解時は「つぎへ →」で確認してから移動！）
    container.querySelectorAll('[data-nlcheck]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pIdx = parseInt(btn.dataset.pidx, 10);
        const ps = panels[pIdx];
        const st = currentStage(ps);
        const kind = btn.dataset.nlcheck;
        ps.nlTrapVal = null;

        if (kind === 'ten') {
          const val = parseNum(ps.nlInputTen);
          if (val === st.tenPctAmt) {
            ps.nlConfirmed = true;
            state.activeSlot = null;
            ps.nlMsg = `10%＝${num(st.tenPctAmt)} をたしかめて「つぎへ」を押そう！`;
            ps.nlMsgKind = 'good';
            if (global.GameAudio) global.GameAudio.select();
          } else {
            ps.nlMsg = `あらら💦 ${num(st.basePrice)} ÷ 10 を入れてみよう！`;
            ps.nlMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          }
          rerender();
        } else if (kind === 'ans') {
          const val = parseNum(ps.nlInputAns);
          if (val === st.finalPrice) {
            ps.nlPhase = 2;
            ps.nlMoved = true;
            ps.nlMsg = '';
            state.activeSlot = null;
            if (global.GameAudio) global.GameAudio.correct();
          } else if (val === st.offAmt) {
            ps.nlTrapVal = val;
            ps.nlMsg = `おっ！${num(val)} は「${st.offPct}%（ひく分）」のところだよ！求めたいのはオレンジ線の ${st.keepPct}% だよ！`;
            ps.nlMsgKind = 'trap';
            if (global.GameAudio) global.GameAudio.wrong();
          } else {
            ps.nlMsg = `あらら💦 10%＝${num(st.tenPctAmt)} の仕切りを数えてみよう！`;
            ps.nlMsgKind = 'warn';
            if (global.GameAudio) global.GameAudio.wrong();
          }
          rerender();
        }
      });
    });

    // 数直線「つぎへ →」ボタン（ここでゆっくり割引位置へ移動！）
    container.querySelectorAll('[data-nladvance]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pIdx = parseInt(btn.dataset.nladvance, 10);
        const ps = panels[pIdx];
        const st = currentStage(ps);
        ps.nlConfirmed = false;
        ps.nlPhase = 1;
        ps.nlMoved = false;
        ps.nlMsg = `ゆっくり ${st.keepPct}% へ移動したよ！`;
        ps.nlMsgKind = 'good';
        state.activeSlot = { pIdx, kind: 'nl', field: 'ans', label: `${st.keepPct}%の金額` };
        if (global.GameAudio) global.GameAudio.select();
        rerender();
        setTimeout(() => {
          ps.nlMoved = true;
          const mover = container.querySelectorAll('.nl-mover')[pIdx];
          if (mover) {
            const mx = 46 + ((398 - 46) * st.keepPct) / 100;
            mover.style.transform = `translateX(${mx - 398}px)`;
            const t = mover.querySelector('text');
            if (t) t.textContent = '';
          }
        }, 80);
      });
    });

    // 二重割引の次段階
    container.querySelectorAll('[data-next-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ps = panels[parseInt(btn.dataset.nextStage, 10)];
        ps.stageIdx++;
        resetPanelForStage(ps);
        state.activeSlot = null;
        if (global.GameAudio) global.GameAudio.select();
        rerender();
      });
    });

    // この金額をレジへ
    container.querySelectorAll('[data-apply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeSlot = null;
        const val = parseInt(btn.dataset.apply, 10);
        const pIdx = parseInt(btn.dataset.pidx, 10);
        if (onApplyAnswer) onApplyAnswer(pIdx, val);
      });
    });

    // ハンドルなし！テープ図のどこをドラッグしても伸び縮み（◯5%問題は5%単位、他は10%単位！）
    container.querySelectorAll('[data-drag-track].is-draggable').forEach((track) => {
      const pIdx = parseInt(track.dataset.dragTrack, 10);
      const ps = panels[pIdx];
      const st = currentStage(ps);
      const stepUnit = (st && isHalfFive(st.offPct)) ? 5 : 10;
      const updateFromClientX = (clientX) => {
        const rect = track.getBoundingClientRect();
        if (!rect.width) return;
        let pct = Math.round(((clientX - rect.left) / rect.width) * (100 / stepUnit)) * stepUnit;
        pct = Math.max(stepUnit, Math.min(100, pct));
        if (ps.dragKeepPct === pct) return;
        ps.dragKeepPct = pct;
        const offPctNow = 100 - pct;
        const keepEl = track.querySelector('.tp-bar-keep');
        const cutEl = track.querySelector('.tp-bar-cut');
        if (keepEl) {
          keepEl.style.width = pct + '%';
          keepEl.classList.toggle('is-full', offPctNow === 0);
        }
        if (cutEl) {
          cutEl.style.width = offPctNow + '%';
          cutEl.classList.toggle('is-empty', offPctNow === 0);
          if (ps.tapePhase === 2) {
            cutEl.innerHTML = (offPctNow > 0 && !ps.showCellNums) ? `<span class="cut-top">${offPctNow}%引き</span>` : '';
          }
        }
        const statusEl = container.querySelector(`[data-drag-status="${pIdx}"]`);
        if (statusEl && st) {
          const hit = offPctNow === st.offPct;
          const unitNote = isHalfFive(st.offPct) ? '（5%ずつ）' : '';
          statusEl.innerHTML = `↔ いま：<strong>${offPctNow}%引き</strong>${hit ? ' ✨ピッタリ！' : unitNote}`;
        }
      };

      track.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { track.setPointerCapture(e.pointerId); } catch (_) {}
        updateFromClientX(e.clientX);
        const onMove = (ev) => { ev.preventDefault(); updateFromClientX(ev.clientX); };
        const onUp = () => {
          track.removeEventListener('pointermove', onMove);
          track.removeEventListener('pointerup', onUp);
          track.removeEventListener('pointercancel', onUp);
        };
        track.addEventListener('pointermove', onMove);
        track.addEventListener('pointerup', onUp);
        track.addEventListener('pointercancel', onUp);
      });
    });
  }

  global.GameVisuals = {
    createRulerState,
    stopAuto() {},
    renderRulerBody
  };
})(window);
