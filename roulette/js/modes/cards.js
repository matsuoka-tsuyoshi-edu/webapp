/**
 * KirariPick Mode: Cards (カード抽選 v2)
 * カードゲーム風の本格的な「ぐちゃぐちゃシャッフル」演出！
 * 画面上部のシャッフルボタン＆タップで直接めくり。
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});
  const MAX_DECK = 20;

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
      <div class="cards-grid" role="list"></div>
    `;
    container.appendChild(wrap);

    const gridEl = wrap.querySelector('.cards-grid');
    const shuffleBtn = wrap.querySelector('.cards-shuffle-btn');
    const infoEl = wrap.querySelector('.cards-deck-info');
    const toggleBtns = Array.from(wrap.querySelectorAll('.toggle-chip'));

    let deck = [];
    let busy = false;
    let readyToPick = true;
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
      const shuffled = shuffleArray(remaining);
      deck = shuffled.slice(0, MAX_DECK);
      if (remaining.length === 0) {
        infoEl.textContent = '';
      } else if (remaining.length > MAX_DECK) {
        infoEl.textContent = `ランダム${deck.length}枚（残り${remaining.length}）`;
      } else {
        infoEl.textContent = `${deck.length}枚`;
      }
    }

    function renderGrid() {
      gridEl.innerHTML = '';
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
            <div class="card-face card-front" style="--card-accent:${item.color || '#FFB830'}; background:${item.color || '#FFFFFF'}28">
              <span class="card-front-spark" aria-hidden="true">★</span>
              <span class="card-front-label" style="color:${textColor}">${escapeHtml(item.label)}</span>
            </div>
          </div>
        `;
        card.addEventListener('click', () => onCardTap(card, idx));
        gridEl.appendChild(card);
      });
    }

    function revealCard(cardEl, idx) {
      if (!cardEl || !deck[idx]) return;
      busy = true;
      readyToPick = false;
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
        ctx.onWin(item, 'cards', { inlineOnly: !showPopup });
      }, showPopup ? 680 : 320));
    }

    function onCardTap(cardEl, idx) {
      if (busy || !readyToPick) return;
      ctx.sound.unlock();
      revealCard(cardEl, idx);
    }

    /* カードゲーム風の本格的な「ぐちゃぐちゃシャッフル」 */
    function runMessyShuffle() {
      const remaining = ctx.getRemaining();
      if (remaining.length === 0) {
        ctx.onEmpty();
        return;
      }
      if (busy) return;
      busy = true;
      readyToPick = false;
      shuffleBtn.disabled = true;
      ctx.setBusy(true);
      ctx.sound.unlock();

      buildDeck();
      renderGrid();

      const cards = Array.from(gridEl.querySelectorAll('.lottery-card'));
      const gRect = gridEl.getBoundingClientRect();
      const centerX = gRect.left + gRect.width / 2;
      const centerY = gRect.top + gRect.height / 2;

      /* 各カードの元の相対中央オフセットを記録 */
      const origins = cards.map((c) => {
        const r = c.getBoundingClientRect();
        return {
          cx: r.left + r.width / 2,
          cy: r.top + r.height / 2
        };
      });

      gridEl.classList.add('is-shuffling');

      /* ステップ1: 中央へぐちゃっと集めて山積みに */
      ctx.sound.shuffle();
      cards.forEach((c, i) => {
        const dx = (centerX - origins[i].cx) + (Math.random() - 0.5) * 90;
        const dy = (centerY - origins[i].cy) + (Math.random() - 0.5) * 70;
        const rot = (Math.random() - 0.5) * 110;
        c.style.zIndex = String(Math.floor(Math.random() * 60) + 1);
        c.style.transition = 'transform 0.34s cubic-bezier(.34,1.35,.64,1)';
        c.style.transform = `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(1.04)`;
      });

      /* ステップ2〜5: 机の上で何度も混ぜ散らかす（ウォッシュシャッフル） */
      const spreadWaves = 4;
      for (let w = 0; w < spreadWaves; w++) {
        timers.push(global.setTimeout(() => {
          ctx.sound.shuffle();
          const spreadX = Math.min(gRect.width * 0.42, 240);
          const spreadY = Math.min(gRect.height * 0.38, 170);
          cards.forEach((c, i) => {
            const ang = (Math.random() * Math.PI * 2);
            const dist = (w % 2 === 0 ? 0.55 : 0.2) + Math.random() * 0.55;
            const tx = (centerX - origins[i].cx) + Math.cos(ang) * spreadX * dist;
            const ty = (centerY - origins[i].cy) + Math.sin(ang) * spreadY * dist;
            const rot = (Math.random() - 0.5) * 260;
            c.style.zIndex = String(Math.floor(Math.random() * 80) + 1);
            c.style.transition = 'transform 0.28s cubic-bezier(.25,.9,.35,1.15)';
            c.style.transform = `translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${0.92 + Math.random() * 0.16})`;
          });
        }, 320 + w * 250));
      }

      /* ステップ6: 順番にシュパッ！と配り直す */
      const dealStart = 320 + spreadWaves * 250 + 80;
      timers.push(global.setTimeout(() => {
        ctx.sound.shuffle();
        const order = shuffleArray(cards.map((_, i) => i));
        order.forEach((cardIdx, seq) => {
          const c = cards[cardIdx];
          timers.push(global.setTimeout(() => {
            c.style.zIndex = '';
            c.style.transition = 'transform 0.36s cubic-bezier(.22,1.28,.36,1)';
            c.style.transform = '';
          }, seq * 28));
        });
      }, dealStart));

      /* 完了 */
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
            timers.push(global.setTimeout(() => revealCard(target, pickIdx), 320));
          }
        } else {
          busy = false;
          readyToPick = true;
          ctx.setBusy(false);
          ctx.toast('好きなカードを1枚タップしてね！');
        }
      }, dealStart + cards.length * 28 + 380));
    }

    function render() {
      clearTimers();
      busy = false;
      readyToPick = true;
      shuffleBtn.disabled = false;
      syncToggleUI();
      buildDeck();
      renderGrid();
    }

    shuffleBtn.addEventListener('click', runMessyShuffle);

    toggleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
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
      start: runMessyShuffle,
      reset() {
        clearTimers();
        busy = false;
        readyToPick = true;
        shuffleBtn.disabled = false;
        ctx.setBusy(false);
        render();
      },
      resize() {},
      onStateChange(reason) {
        if (reason === 'cardOption') {
          syncToggleUI();
          return;
        }
        if (reason === 'textColor') {
          const tc = ctx.getState().labelTextColor || '#111827';
          gridEl.querySelectorAll('.card-front-label').forEach((el) => { el.style.color = tc; });
          return;
        }
        if (reason === 'win' && !ctx.getState().showResultPopup) return;
        if (!busy && reason !== 'resultsPanel' && reason !== 'popupOption' && reason !== 'sound') {
          render();
        }
      },
      destroy() {
        clearTimers();
      }
    };
  }

  KP.registry.register({
    id: 'cards',
    label: 'カード',
    fullLabel: 'カード抽選',
    order: 3,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="17" rx="2"/><path d="M4 7v11a2 2 0 0 0 2 2h9"/><path d="M12 8.5l1.1 2.2 2.4.4-1.7 1.7.4 2.4-2.2-1.1-2.2 1.1.4-2.4-1.7-1.7 2.4-.4z"/></svg>',
    create: createCards
  });
})(window);
