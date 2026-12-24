/**
 * KirariPick Mode: Cards (カード抽選)
 * 裏向きカードをシャッフルし、自分でタップ or 自動でめくる演出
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

  function createCards(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-cards';
    wrap.innerHTML = `
      <div class="cards-toolbar">
        <div class="cards-mode-toggle" role="group" aria-label="めくり方">
          <button type="button" class="toggle-chip" data-auto="false">タップでめくる</button>
          <button type="button" class="toggle-chip" data-auto="true">自動でめくる</button>
        </div>
        <div class="cards-deck-info"></div>
      </div>
      <div class="cards-grid" role="list"></div>
    `;
    container.appendChild(wrap);

    const gridEl = wrap.querySelector('.cards-grid');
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
        infoEl.textContent = '対象なし';
      } else if (remaining.length > MAX_DECK) {
        infoEl.textContent = `ランダム${deck.length}枚表示（対象 ${remaining.length}件）`;
      } else {
        infoEl.textContent = `全 ${deck.length}枚`;
      }
    }

    function renderGrid() {
      gridEl.innerHTML = '';
      if (deck.length === 0) {
        gridEl.innerHTML = '<div class="stage-empty-msg">抽選対象がありません</div>';
        return;
      }

      const count = deck.length;
      gridEl.dataset.count = count <= 4 ? 'sm' : count <= 9 ? 'md' : count <= 14 ? 'lg' : 'xl';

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
            <div class="card-face card-front" style="--card-accent:${item.color || '#4D96FF'}">
              <span class="card-front-spark" aria-hidden="true">★</span>
              <span class="card-front-label">${escapeHtml(item.label)}</span>
            </div>
          </div>
        `;
        card.addEventListener('click', () => onCardTap(card, idx));
        gridEl.appendChild(card);
      });
    }

    function escapeHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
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

      timers.push(global.setTimeout(() => {
        busy = false;
        ctx.setBusy(false);
        ctx.onWin(item, 'cards');
      }, 720));
    }

    function onCardTap(cardEl, idx) {
      if (busy) return;
      if (!readyToPick) return;
      ctx.sound.unlock();
      revealCard(cardEl, idx);
    }

    function runShuffleAndMaybeFlip() {
      const remaining = ctx.getRemaining();
      if (remaining.length === 0) {
        ctx.onEmpty();
        return;
      }
      if (busy) return;
      busy = true;
      readyToPick = false;
      ctx.setBusy(true);
      ctx.sound.unlock();
      ctx.refreshActionButton();

      buildDeck();
      renderGrid();

      const cards = Array.from(gridEl.querySelectorAll('.lottery-card'));
      gridEl.classList.add('is-shuffling');

      /* 3段階の軽快なシャッフル揺れ演出 */
      let round = 0;
      function doWave() {
        ctx.sound.shuffle();
        cards.forEach((c) => {
          const rx = (Math.random() - 0.5) * 44;
          const ry = (Math.random() - 0.5) * 32;
          const rot = (Math.random() - 0.5) * 18;
          c.style.transform = `translate(${rx}px, ${ry}px) rotate(${rot}deg) scale(0.95)`;
        });
        round++;
        if (round < 4) {
          timers.push(global.setTimeout(doWave, 190));
        } else {
          timers.push(global.setTimeout(() => {
            cards.forEach((c) => {
              c.style.transform = '';
            });
            gridEl.classList.remove('is-shuffling');
            const auto = Boolean(ctx.getState().cardAutoFlip);
            if (auto) {
              const pickIdx = Math.floor(Math.random() * deck.length);
              const target = cards[pickIdx];
              if (target) {
                target.classList.add('is-hover-hint');
                timers.push(global.setTimeout(() => {
                  revealCard(target, pickIdx);
                }, 320));
              }
            } else {
              busy = false;
              readyToPick = true;
              ctx.setBusy(false);
              ctx.refreshActionButton();
              ctx.toast('好きなカードを1枚タップしてね！');
            }
          }, 260));
        }
      }

      doWave();
    }

    function render() {
      clearTimers();
      busy = false;
      readyToPick = true;
      syncToggleUI();
      buildDeck();
      renderGrid();
    }

    toggleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.sound.unlock();
        ctx.sound.click();
        const auto = btn.getAttribute('data-auto') === 'true';
        ctx.setCardAutoFlip(auto);
        syncToggleUI();
        ctx.refreshActionButton();
      });
    });

    render();

    return {
      render,
      start: runShuffleAndMaybeFlip,
      reset() {
        clearTimers();
        busy = false;
        readyToPick = true;
        ctx.setBusy(false);
        render();
      },
      resize() {},
      onStateChange(reason) {
        if (reason === 'cardOption') {
          syncToggleUI();
          ctx.refreshActionButton();
          return;
        }
        if (!busy) render();
      },
      getActionState() {
        const auto = Boolean(ctx.getState().cardAutoFlip);
        return {
          label: busy ? 'シャッフル中…' : (auto ? 'シャッフル＆めくる' : 'シャッフル！'),
          disabled: busy,
          isStop: false
        };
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
    actionLabel: 'シャッフル！',
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="17" rx="2"/><path d="M4 7v11a2 2 0 0 0 2 2h9"/><path d="M12 8.5l1.1 2.2 2.4.4-1.7 1.7.4 2.4-2.2-1.1-2.2 1.1.4-2.4-1.7-1.7 2.4-.4z"/></svg>',
    create: createCards
  });
})(window);
