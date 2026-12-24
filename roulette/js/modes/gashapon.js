/**
 * KirariPick Mode: Gachapon (ガチャ v2.2)
 * ・メニュー表記は「ガチャ」！
 * ・左側にチームコイン、中央にガチャ本体、右側に共通の結果ボード！
 * ・ハンドルの文字は「タップ」
 * ・出てきたマスコットカードをタップすると、そのまま次のガチャガチャへ進める！
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  const MASCOTS = [
    { name: 'ねこ', bg: '#FFE0E6', svg: '<svg viewBox="0 0 100 90"><polygon points="22,38 14,10 40,26" fill="#FFB3C1" stroke="#1F2437" stroke-width="4" stroke-linejoin="round"/><polygon points="78,38 86,10 60,26" fill="#FFB3C1" stroke="#1F2437" stroke-width="4" stroke-linejoin="round"/><ellipse cx="50" cy="52" rx="34" ry="29" fill="#FFF0F3" stroke="#1F2437" stroke-width="4"/><circle cx="36" cy="48" r="4.5" fill="#1F2437"/><circle cx="64" cy="48" r="4.5" fill="#1F2437"/><polygon points="50,55 45,60 55,60" fill="#FF6B8B"/><path d="M42,64 Q50,70 58,64" fill="none" stroke="#1F2437" stroke-width="3" stroke-linecap="round"/><ellipse cx="26" cy="58" rx="6" ry="3.5" fill="#FF9AA2" opacity="0.7"/><ellipse cx="74" cy="58" rx="6" ry="3.5" fill="#FF9AA2" opacity="0.7"/></svg>' },
    { name: 'くま', bg: '#FFEEC7', svg: '<svg viewBox="0 0 100 90"><circle cx="24" cy="24" r="13" fill="#D4A373" stroke="#1F2437" stroke-width="4"/><circle cx="76" cy="24" r="13" fill="#D4A373" stroke="#1F2437" stroke-width="4"/><ellipse cx="50" cy="52" rx="34" ry="30" fill="#E6B98A" stroke="#1F2437" stroke-width="4"/><ellipse cx="50" cy="60" rx="14" ry="10" fill="#FFF6E5"/><circle cx="37" cy="47" r="4.5" fill="#1F2437"/><circle cx="63" cy="47" r="4.5" fill="#1F2437"/><ellipse cx="50" cy="56" rx="5" ry="3.5" fill="#1F2437"/><path d="M44,62 Q50,67 56,62" fill="none" stroke="#1F2437" stroke-width="3" stroke-linecap="round"/></svg>' },
    { name: 'うさぎ', bg: '#E8F7FF', svg: '<svg viewBox="0 0 100 90"><ellipse cx="34" cy="22" rx="10" ry="20" fill="#FFFFFF" stroke="#1F2437" stroke-width="4"/><ellipse cx="66" cy="22" rx="10" ry="20" fill="#FFFFFF" stroke="#1F2437" stroke-width="4"/><ellipse cx="34" cy="23" rx="5" ry="12" fill="#FFCCD5"/><ellipse cx="66" cy="23" rx="5" ry="12" fill="#FFCCD5"/><ellipse cx="50" cy="56" rx="31" ry="26" fill="#FFFFFF" stroke="#1F2437" stroke-width="4"/><circle cx="37" cy="52" r="4.2" fill="#1F2437"/><circle cx="63" cy="52" r="4.2" fill="#1F2437"/><ellipse cx="50" cy="59" rx="4" ry="2.8" fill="#FF8FA3"/><path d="M44,64 Q50,69 56,64" fill="none" stroke="#1F2437" stroke-width="3" stroke-linecap="round"/></svg>' },
    { name: 'ひよこ', bg: '#FFF7C2', svg: '<svg viewBox="0 0 100 90"><path d="M45,16 Q50,4 55,16" fill="#FFD166" stroke="#1F2437" stroke-width="4" stroke-linecap="round"/><ellipse cx="50" cy="52" rx="33" ry="30" fill="#FFE066" stroke="#1F2437" stroke-width="4"/><circle cx="36" cy="48" r="4.5" fill="#1F2437"/><circle cx="64" cy="48" r="4.5" fill="#1F2437"/><polygon points="50,53 42,61 58,61" fill="#FF8E3C" stroke="#1F2437" stroke-width="3" stroke-linejoin="round"/><ellipse cx="26" cy="58" rx="6" ry="3.5" fill="#FF8E3C" opacity="0.5"/><ellipse cx="74" cy="58" rx="6" ry="3.5" fill="#FF8E3C" opacity="0.5"/></svg>' },
    { name: 'カエル', bg: '#E3FCEF', svg: '<svg viewBox="0 0 100 90"><circle cx="30" cy="28" r="13" fill="#8CE99A" stroke="#1F2437" stroke-width="4"/><circle cx="70" cy="28" r="13" fill="#8CE99A" stroke="#1F2437" stroke-width="4"/><ellipse cx="50" cy="55" rx="36" ry="27" fill="#8CE99A" stroke="#1F2437" stroke-width="4"/><circle cx="30" cy="28" r="5" fill="#1F2437"/><circle cx="70" cy="28" r="5" fill="#1F2437"/><path d="M32,59 Q50,71 68,59" fill="none" stroke="#1F2437" stroke-width="4" stroke-linecap="round"/><ellipse cx="24" cy="54" rx="6" ry="3.5" fill="#FF9AA2" opacity="0.7"/><ellipse cx="76" cy="54" rx="6" ry="3.5" fill="#FF9AA2" opacity="0.7"/></svg>' },
    { name: 'ペンギン', bg: '#E7F5FF', svg: '<svg viewBox="0 0 100 90"><ellipse cx="50" cy="52" rx="33" ry="31" fill="#334155" stroke="#1F2437" stroke-width="4"/><ellipse cx="50" cy="57" rx="23" ry="22" fill="#FFFFFF"/><circle cx="37" cy="46" r="4.5" fill="#1F2437"/><circle cx="63" cy="46" r="4.5" fill="#1F2437"/><polygon points="50,50 43,58 57,58" fill="#FFB830" stroke="#1F2437" stroke-width="3" stroke-linejoin="round"/></svg>' },
    { name: 'ほしっ子', bg: '#F3EEFF', svg: '<svg viewBox="0 0 100 90"><polygon points="50,6 62,32 90,35 69,54 75,82 50,68 25,82 31,54 10,35 38,32" fill="#FFE066" stroke="#1F2437" stroke-width="4" stroke-linejoin="round"/><circle cx="39" cy="46" r="4" fill="#1F2437"/><circle cx="61" cy="46" r="4" fill="#1F2437"/><path d="M43,55 Q50,61 57,55" fill="none" stroke="#1F2437" stroke-width="3" stroke-linecap="round"/></svg>' }
  ];

  function createGashapon(container, ctx) {
    const wrap = document.createElement('div');
    wrap.className = 'mode-gashapon';
    wrap.innerHTML = `
      <!-- 左側：チームコイン -->
      <aside class="gasha-coin-panel" aria-label="チームコイン一覧">
        <div class="amida-panel-title">チームコイン</div>
        <div class="gasha-coins scrollable"></div>
      </aside>

      <!-- 中央：ガチャ本体 -->
      <div class="gasha-machine-col">
        <div class="gasha-machine">
          <div class="gasha-cap">KIRARI GACHA</div>
          <div class="gasha-dome">
            <div class="gasha-capsules"></div>
            <div class="gasha-shine" aria-hidden="true"></div>
          </div>
          <div class="gasha-panel">
            <div class="gasha-coin-slot" role="button" aria-label="コイン投入口">
              <div class="slot-slit"></div>
              <span class="slot-label">コイン</span>
            </div>
            <button type="button" class="gasha-handle" disabled aria-label="ハンドルをタップして回す">
              <span class="handle-bar"></span>
              <span class="handle-txt">タップ</span>
            </button>
          </div>
          <div class="gasha-chute">
            <div class="chute-flap">とりだし口</div>
          </div>
        </div>

        <!-- 出てきたカプセル＆マスコットカード（タップで次のガチャへ！） -->
        <div class="gasha-reveal" hidden role="button" tabindex="0" aria-label="カードをタップして次へ">
          <div class="gasha-capsule-toy">
            <div class="cap-half cap-top"></div>
            <div class="cap-half cap-bot"></div>
            <div class="cap-mascot">
              <div class="mascot-art"></div>
              <div class="mascot-team"></div>
              <div class="mascot-num"></div>
              <div class="mascot-tap-next">タップでつぎへ ♪</div>
            </div>
          </div>
        </div>
        <div class="gasha-status">左のコインを投入口へドラッグ（またはタップ）してね！</div>
      </div>
    `;
    container.appendChild(wrap);

    const domeCaps = wrap.querySelector('.gasha-capsules');
    const coinSlot = wrap.querySelector('.gasha-coin-slot');
    const handleBtn = wrap.querySelector('.gasha-handle');
    const coinsEl = wrap.querySelector('.gasha-coins');
    const revealEl = wrap.querySelector('.gasha-reveal');
    const capTop = wrap.querySelector('.cap-top');
    const capBot = wrap.querySelector('.cap-bot');
    const mascotArt = wrap.querySelector('.mascot-art');
    const mascotTeam = wrap.querySelector('.mascot-team');
    const mascotNum = wrap.querySelector('.mascot-num');
    const statusEl = wrap.querySelector('.gasha-status');

    let items = [];
    let insertedTeam = null;
    let spinning = false;
    let awaitingTapNext = false;
    let timers = [];
    let dragGhost = null;

    function clearTimers() {
      timers.forEach((id) => global.clearTimeout(id));
      timers = [];
    }

    function fillDome() {
      domeCaps.innerHTML = '';
      const colors = KP.store.PALETTE;
      for (let i = 0; i < 18; i++) {
        const c = document.createElement('span');
        c.className = 'dome-cap';
        const col = colors[i % colors.length];
        c.style.background = `linear-gradient(180deg, ${col} 50%, #FFFFFF 50%)`;
        c.style.left = (8 + (i * 19) % 76) + '%';
        c.style.bottom = (4 + Math.floor(i / 5) * 20 + (i % 3) * 4) + '%';
        c.style.transform = `rotate(${(i * 47) % 360}deg)`;
        domeCaps.appendChild(c);
      }
    }

    function syncCoins() {
      items = ctx.getRemaining();
      coinsEl.innerHTML = '';
      if (items.length === 0) {
        coinsEl.innerHTML = '<div class="amida-empty-note">🎉 全員回しました！</div>';
        if (!awaitingTapNext) statusEl.textContent = '全員のカプセルが開きました！';
        return;
      }

      items.forEach((it) => {
        const coin = document.createElement('div');
        const isIn = insertedTeam && insertedTeam.id === it.id;
        coin.className = 'team-coin' + (isIn ? ' is-inserted' : '');
        coin.style.setProperty('--coin-color', it.color || '#FFD166');
        coin.innerHTML = `<span class="coin-inner">${escapeHtml(it.label)}</span>`;
        coin.dataset.itemId = it.id;

        coin.addEventListener('pointerdown', (e) => beginCoinDrag(e, it, coin));
        coin.addEventListener('click', () => {
          if (!spinning && !awaitingTapNext && !insertedTeam) insertCoin(it);
        });
        coinsEl.appendChild(coin);
      });

      if (!insertedTeam && !spinning && !awaitingTapNext) {
        statusEl.textContent = '左のコインを投入口へドラッグ（またはタップ）してね！';
      }
    }

    function dismissReveal() {
      if (!awaitingTapNext) return;
      awaitingTapNext = false;
      revealEl.hidden = true;
      revealEl.classList.remove('is-open');
      ctx.sound.click();
      syncCoins();
    }

    function insertCoin(item) {
      if (spinning || awaitingTapNext || insertedTeam) return;
      insertedTeam = item;
      ctx.sound.unlock();
      ctx.sound.coinInsert();
      coinSlot.classList.add('has-coin');
      handleBtn.disabled = false;
      handleBtn.classList.add('is-ready');
      statusEl.textContent = `「${item.label}」のコイン投入OK！ハンドルをタップしてね！`;
      syncCoins();
    }

    function beginCoinDrag(e, item, srcEl) {
      if (spinning || awaitingTapNext || insertedTeam || e.button > 0) return;
      const sx = e.clientX, sy = e.clientY;
      const isTouch = e.pointerType === 'touch';
      let moved = false;
      let abortedForScroll = false;

      function onMove(mv) {
        if (abortedForScroll) return;
        const dx = mv.clientX - sx;
        const dy = mv.clientY - sy;
        if (!moved && Math.hypot(dx, dy) > 9) {
          /* タッチで縦スワイプした時はコイン一覧のスクロールを優先！ */
          if (isTouch && Math.abs(dy) > Math.abs(dx) * 1.15) {
            abortedForScroll = true;
            return;
          }
          moved = true;
          dragGhost = document.createElement('div');
          dragGhost.className = 'amida-drag-ghost is-coin';
          dragGhost.style.background = item.color || '#FFD166';
          dragGhost.textContent = item.label;
          document.body.appendChild(dragGhost);
          srcEl.classList.add('is-dragging');
        }
        if (moved && dragGhost) {
          mv.preventDefault();
          dragGhost.style.left = mv.clientX + 'px';
          dragGhost.style.top = mv.clientY + 'px';
          const hit = document.elementFromPoint(mv.clientX, mv.clientY);
          coinSlot.classList.toggle('is-drop-hover', Boolean(hit && hit.closest && hit.closest('.gasha-coin-slot')));
        }
      }

      function onUp(up) {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        srcEl.classList.remove('is-dragging');
        coinSlot.classList.remove('is-drop-hover');
        if (dragGhost) { dragGhost.remove(); dragGhost = null; }
        if (!moved) { insertCoin(item); return; }
        const hit = document.elementFromPoint(up.clientX, up.clientY);
        if (hit && hit.closest && hit.closest('.gasha-coin-slot')) {
          insertCoin(item);
        }
      }

      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    }

    function crankHandle() {
      if (spinning || !insertedTeam) {
        if (!insertedTeam && !awaitingTapNext) ctx.toast('先に左のコインを入れてね！');
        return;
      }

      spinning = true;
      handleBtn.disabled = true;
      handleBtn.classList.remove('is-ready');
      handleBtn.classList.add('is-turning');
      coinSlot.classList.remove('has-coin');
      domeCaps.classList.add('is-shaking');
      ctx.setBusy(true);
      ctx.sound.unlock();

      const team = insertedTeam;
      const totalAll = ctx.getAllParticipants().length;
      let chosenNumber;
      if (ctx.getState().allowDuplicate) {
        chosenNumber = 1 + Math.floor(Math.random() * Math.max(1, totalAll));
      } else {
        const usedNums = new Set(
          ctx.getState().history
            .map((h) => h.note && /番号:(\d+)/.exec(h.note))
            .filter(Boolean)
            .map((m) => parseInt(m[1], 10))
        );
        const candidates = [];
        for (let k = 1; k <= totalAll; k++) {
          if (!usedNums.has(k)) candidates.push(k);
        }
        chosenNumber = candidates.length > 0
          ? candidates[Math.floor(Math.random() * candidates.length)]
          : (1 + Math.floor(Math.random() * Math.max(1, totalAll)));
      }

      const mascot = MASCOTS[Math.floor(Math.random() * MASCOTS.length)];

      for (let i = 0; i < 4; i++) {
        timers.push(global.setTimeout(() => ctx.sound.gachaCrank(i), i * 260));
      }

      timers.push(global.setTimeout(() => {
        handleBtn.classList.remove('is-turning');
        domeCaps.classList.remove('is-shaking');
        capTop.style.background = team.color || '#FF6B6B';
        capBot.style.background = '#FFFFFF';
        mascotArt.innerHTML = mascot.svg;
        mascotArt.style.background = mascot.bg;
        mascotTeam.textContent = `${team.label}（${mascot.name}）`;
        mascotNum.textContent = `${chosenNumber}番`;
        revealEl.hidden = false;
        revealEl.classList.remove('is-open');
        void revealEl.offsetWidth;
        ctx.sound.capsulePop();

        timers.push(global.setTimeout(() => {
          revealEl.classList.add('is-open');
          statusEl.textContent = `出てきたカードをタップすると次のガチャへ進みます♪`;
          spinning = false;
          insertedTeam = null;
          awaitingTapNext = true;
          ctx.setBusy(false);

          const showPopup = ctx.getState().showResultPopup;
          ctx.onWin(
            { id: team.id, label: team.label, color: team.color },
            'gashapon',
            { inlineOnly: !showPopup, skipAutoLast: true, orderNum: chosenNumber, note: `番号:${chosenNumber} / ${mascot.name}` }
          );
          if (showPopup) {
            awaitingTapNext = false;
          }
          syncCoins();
        }, 420));
      }, 1100));
    }

    handleBtn.addEventListener('click', crankHandle);
    revealEl.addEventListener('click', dismissReveal);

    fillDome();
    syncCoins();

    return {
      render() {
        clearTimers();
        spinning = false;
        insertedTeam = null;
        awaitingTapNext = false;
        revealEl.hidden = true;
        handleBtn.disabled = true;
        handleBtn.classList.remove('is-ready', 'is-turning');
        coinSlot.classList.remove('has-coin');
        syncCoins();
      },
      start() {
        if (awaitingTapNext) dismissReveal();
        else if (insertedTeam) crankHandle();
        else if (items.length > 0) insertCoin(items[0]);
      },
      reset() {
        clearTimers();
        spinning = false;
        insertedTeam = null;
        awaitingTapNext = false;
        revealEl.hidden = true;
        handleBtn.disabled = true;
        handleBtn.classList.remove('is-ready', 'is-turning');
        coinSlot.classList.remove('has-coin');
        ctx.setBusy(false);
        syncCoins();
      },
      resize() {},
      onStateChange(reason) {
        if (reason === 'win' || reason === 'resultsPanel' || reason === 'popupOption' || reason === 'sound' || reason === 'textColor') {
          return;
        }
        if (!spinning) syncCoins();
      },
      destroy() {
        clearTimers();
        if (dragGhost) { dragGhost.remove(); dragGhost = null; }
      }
    };
  }

  KP.registry.register({
    id: 'gashapon',
    label: 'ガチャ',
    fullLabel: 'コイン式ガチャ',
    order: 6,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><rect x="6" y="13" width="12" height="8" rx="2"/><circle cx="12" cy="17" r="1.5"/><path d="M7 8h10"/></svg>',
    create: createGashapon
  });
})(window);
