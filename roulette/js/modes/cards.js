/**
 * KirariPick Mode: Cards (カード抽選 v2.2)
 * ・円を描くようにグルグル回る本格的なシャッフル演出！
 * ・1枚めくって結果を表示した後、もう一度タップすると自動で次の抽選へ進める！
 * ・ダブルタップズームを徹底防止。
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function createCards(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-cards';
    wrap.innerHTML = `
      <div class="cards-toolbar">
        <button type="button" class="stage-pill-btn primary cards-shuffle-btn">🔀 シャッフル</button>
        <div class="cards-mode-toggle" role="group" aria-label="めくり方">
          <button type="button" class="toggle-chip" data-auto="false">タップでめくる</button>
          <button type="button" class="toggle-chip" data-auto="true">自動でめくる</button>
        </div>
        <span class="cards-deck-info"></span>
      </div>
      <div class="cards-scroll scrollable">
        <div class="cards-grid" role="list"></div>
      </div>
      <div class="cards-next-hint" hidden>もう一度タップすると次のカードへ進みます♪</div>
    `;
    container.appendChild(wrap);

    const scrollEl = wrap.querySelector('.cards-scroll');
    const gridEl = wrap.querySelector('.cards-grid');
    const shuffleBtn = wrap.querySelector('.cards-shuffle-btn');
    const infoEl = wrap.querySelector('.cards-deck-info');
    const nextHint = wrap.querySelector('.cards-next-hint');
    const toggleBtns = Array.from(wrap.querySelectorAll('.toggle-chip'));

    let deck = [];
    let busy = false;
    let awaitingContinue = false; // 1枚めくり済み：もう一度タップで続行
    let timers = [];

    function clearTimers() {
      timers.forEach((id) => global.clearTimeout(id));
      timers = [];
    }

    function syncToggleUI() {
      const auto = Boolean(ctx.getState().cardAutoFlip);
      toggleBtns.forEach((btn) => {
        const isAuto = btn.getAttribute('data-auto') === 'true';
        btn.classList.toggle('is-active', isAuto === auto);
      });
    }

    function buildDeck() {
      const remaining = ctx.getRemaining();
      deck = shuffleArray(remaining);
      if (remaining.length === 0) infoEl.textContent = '';
      else infoEl.textContent = `残り ${remaining.length}枚`;
    }

    function renderGrid() {
      gridEl.innerHTML = '';
      nextHint.hidden = true;
      if (deck.length === 0) {
        gridEl.innerHTML = '<div class="stage-empty-msg">全員決定しました！</div>';
        return;
      }

      const count = deck.length;
      gridEl.dataset.count = count <= 4 ? 'sm' : count <= 9 ? 'md' : count <= 14 ? 'lg' : 'xl';
      const textColor = (ctx.getState && ctx.getState().labelTextColor) || '#111827';

      deck.forEach((item, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'lottery-card';
        card.setAttribute('role', 'listitem');
        card.setAttribute('aria-label', `カード ${idx + 1} をめくる`);
        card.dataset.idx = String(idx);
        card.innerHTML = `
          <div class="card-inner">
            <div class="card-face card-back">
              <span class="card-back-pattern" aria-hidden="true"></span>
              <span class="card-back-mark">✦</span>
              <span class="card-back-num">${idx + 1}</span>
            </div>
            <div class="card-face card-front" style="--card-accent:${item.color || '#FFB830'}; background:#FFFFFF">
              <span class="card-front-spark" aria-hidden="true">★</span>
              <span class="card-front-label" style="color:${textColor}">${escapeHtml(item.label)}</span>
            </div>
          </div>
        `;
        card.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          onCardTap(card, idx);
        });
        gridEl.appendChild(card);
      });
    }

    function continueToNextRound() {
      awaitingContinue = false;
      nextHint.hidden = true;
      const rem = ctx.getRemaining();
      if (rem.length === 0) {
        buildDeck();
        renderGrid();
        ctx.onEmpty();
        return;
      }
      ctx.sound.click();
      buildDeck();
      renderGrid();
    }

    function revealCard(cardEl, idx) {
      if (!cardEl || !deck[idx]) return;
      busy = true;
      ctx.setBusy(true);
      ctx.sound.flip();

      const item = deck[idx];
      cardEl.classList.add('is-flipped', 'is-selected');
      Array.from(gridEl.children).forEach((el) => {
        if (el !== cardEl) el.classList.add('is-dimmed');
      });

      const showPopup = ctx.getState().showResultPopup;
      timers.push(global.setTimeout(() => {
        busy = false;
        ctx.setBusy(false);
        awaitingContinue = true;
        if (!showPopup) {
          nextHint.hidden = false;
        }
        ctx.onWin(item, 'cards', { inlineOnly: !showPopup });
      }, showPopup ? 680 : 320));
    }

    function onCardTap(cardEl, idx) {
      if (busy) return;
      ctx.sound.unlock();
      if (awaitingContinue) {
        continueToNextRound();
        return;
      }
      revealCard(cardEl, idx);
    }

    /* 盤面の余白タップでも次のカードへ進める */
    wrap.addEventListener('click', (e) => {
      if (awaitingContinue && !e.target.closest('button')) {
        continueToNextRound();
      }
    });

    /* 円を描くようにグルグル混ぜ散らかすシャッフル演出！ */
    function runCircularShuffle() {
      const remaining = ctx.getRemaining();
      if (remaining.length === 0) {
        ctx.onEmpty();
        return;
      }
      if (busy) return;
      busy = true;
      awaitingContinue = false;
      nextHint.hidden = true;
      shuffleBtn.disabled = true;
      ctx.setBusy(true);
      ctx.sound.unlock();

      buildDeck();
      renderGrid();

      const cards = Array.from(gridEl.querySelectorAll('.lottery-card'));
      scrollEl.scrollTop = 0;
      const gRect = scrollEl.getBoundingClientRect();
      const centerX = gRect.left + gRect.width / 2;
      const centerY = gRect.top + gRect.height / 2;
      const origins = cards.map((c) => {
        const r = c.getBoundingClientRect();
        return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      });
      const baseAngles = cards.map((_, i) => (i / Math.max(1, cards.length)) * Math.PI * 2);
      const orbitR = Math.min(gRect.width * 0.36, gRect.height * 0.34, 185);

      gridEl.classList.add('is-shuffling');

      /* ステップ1: 中央を囲む円軌道へ吸い込み */
      ctx.sound.shuffle();
      const steps = 6;
      const stepMs = 210;
      for (let s = 0; s < steps; s++) {
        timers.push(global.setTimeout(() => {
          ctx.sound.shuffle();
          const spinOffset = s * (Math.PI * 0.62);
          const radialPulse = s % 2 === 0 ? 1.0 : 0.42;
          cards.forEach((c, i) => {
            const ang = baseAngles[i] + spinOffset + (Math.random() - 0.5) * 0.7;
            const r = orbitR * radialPulse * (0.65 + Math.random() * 0.55);
            const tx = (centerX - origins[i].cx) + Math.cos(ang) * r;
            const ty = (centerY - origins[i].cy) + Math.sin(ang) * r;
            const rot = (ang * 180) / Math.PI + (Math.random() - 0.5) * 90;
            c.style.zIndex = String(Math.floor(Math.random() * 80) + 1);
            c.style.transition = `transform ${stepMs + 30}ms cubic-bezier(.34,1.1,.5,1)`;
            c.style.transform = `translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${0.92 + Math.random() * 0.14})`;
          });
        }, s * stepMs));
      }

      /* ステップ最終: 順番にシュパッ！と元のグリッドへ配り直す */
      const dealStart = steps * stepMs + 80;
      timers.push(global.setTimeout(() => {
        ctx.sound.shuffle();
        const order = shuffleArray(cards.map((_, i) => i));
        order.forEach((cardIdx, seq) => {
          const c = cards[cardIdx];
          timers.push(global.setTimeout(() => {
            c.style.zIndex = '';
            c.style.transition = 'transform 0.34s cubic-bezier(.22,1.25,.36,1)';
            c.style.transform = '';
          }, seq * 28));
        });
      }, dealStart));

      timers.push(global.setTimeout(() => {
        gridEl.classList.remove('is-shuffling');
        cards.forEach((c) => { c.style.transition = ''; c.style.zIndex = ''; });
        shuffleBtn.disabled = false;

        const auto = Boolean(ctx.getState().cardAutoFlip);
        if (auto) {
          const pickIdx = Math.floor(Math.random() * deck.length);
          const target = cards[pickIdx];
          if (target) {
            target.classList.add('is-hover-hint');
            timers.push(global.setTimeout(() => revealCard(target, pickIdx), 300));
          }
        } else {
          busy = false;
          ctx.setBusy(false);
          ctx.toast('好きなカードを1枚タップしてね！');
        }
      }, dealStart + cards.length * 28 + 380));
    }

    function render() {
      clearTimers();
      busy = false;
      awaitingContinue = false;
      shuffleBtn.disabled = false;
      syncToggleUI();
      buildDeck();
      renderGrid();
    }

    shuffleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      runCircularShuffle();
    });

    toggleBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        ctx.sound.unlock();
        ctx.sound.click();
        const auto = btn.getAttribute('data-auto') === 'true';
        ctx.setCardAutoFlip(auto);
        syncToggleUI();
      });
    });

    render();

    return {
      render,
      start: runCircularShuffle,
      reset() {
        clearTimers();
        busy = false;
        awaitingContinue = false;
        shuffleBtn.disabled = false;
        ctx.setBusy(false);
        render();
      },
      resize() {},
      onStateChange(reason) {
        if (reason === 'cardOption') { syncToggleUI(); return; }
        if (reason === 'textColor') {
          const tc = ctx.getState().labelTextColor || '#111827';
          gridEl.querySelectorAll('.card-front-label').forEach((el) => { el.style.color = tc; });
          return;
        }
        if (reason === 'win' || reason === 'resultsPanel' || reason === 'popupOption' || reason === 'sound') {
          return;
        }
        if (!busy) render();
      },
      destroy() { clearTimers(); }
    };
  }

  KP.registry.register({
    id: 'cards',
    label: 'カード',
    fullLabel: 'カード抽選',
    category: 'pick',
    order: 3,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="17" rx="2"/><path d="M4 7v11a2 2 0 0 0 2 2h9"/><path d="M12 8.5l1.1 2.2 2.4.4-1.7 1.7.4 2.4-2.2-1.1-2.2 1.1.4-2.4-1.7-1.7 2.4-.4z"/></svg>',
    create: createCards
  });
})(window);
