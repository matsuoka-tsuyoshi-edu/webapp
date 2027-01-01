/* ============================================================
 * KAND palettes.js — PageMaker風フローティングパレット & コンテキスト式サブパレット
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};
  let _app = null;

  KAND.initPalettes = function (app) {
    _app = app;

    // メインツール選択
    document.querySelectorAll('#mainPalette .tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.tool;
        if (tool === 'image') {
          KAND.triggerDtpImagePick();
          KAND.setDtpTool('select');
          return;
        }
        KAND.setDtpTool(tool);
      });
    });

    // 折りたたみボタン
    document.querySelectorAll('.palette-min').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pal = document.getElementById(btn.dataset.collapse);
        if (!pal) return;
        const collapsed = pal.classList.toggle('is-collapsed');
        btn.textContent = collapsed ? '＋' : '−';
      });
    });

    // パレットドラッグ移動（画面外クランプ付き）
    document.querySelectorAll('[data-drag-handle]').forEach((head) => {
      let drag = null;
      const pal = document.getElementById(head.dataset.dragHandle);
      if (!pal) return;

      head.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        if (window.innerWidth <= 680) return; // スマホ縦は下部ドック固定
        const rect = pal.getBoundingClientRect();
        drag = {
          ox: e.clientX - rect.left,
          oy: e.clientY - rect.top
        };
        head.setPointerCapture(e.pointerId);
      });

      head.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const rect = pal.getBoundingClientRect();
        const maxX = Math.max(0, window.innerWidth - rect.width);
        const maxY = Math.max(0, window.innerHeight - rect.height);
        const nx = Math.max(0, Math.min(maxX, e.clientX - drag.ox));
        const ny = Math.max(48, Math.min(maxY, e.clientY - drag.oy));
        pal.style.left = nx + 'px';
        pal.style.top = ny + 'px';
        pal.style.right = 'auto';
      });

      head.addEventListener('pointerup', () => { drag = null; });
      head.addEventListener('pointercancel', () => { drag = null; });
    });

    window.addEventListener('resize', clampAllPalettes);
    KAND.refreshSubPalette();
  };

  function clampAllPalettes() {
    if (window.innerWidth <= 680) return;
    document.querySelectorAll('.floating-palette').forEach((pal) => {
      if (pal.hidden) return;
      const rect = pal.getBoundingClientRect();
      if (rect.right > window.innerWidth) {
        pal.style.left = Math.max(0, window.innerWidth - rect.width - 8) + 'px';
        pal.style.right = 'auto';
      }
      if (rect.bottom > window.innerHeight) {
        pal.style.top = Math.max(48, window.innerHeight - rect.height - 8) + 'px';
      }
    });
  }

  KAND.refreshSubPalette = function () {
    const titleEl = document.getElementById('subPaletteTitle');
    const bodyEl = document.getElementById('subPaletteBody');
    if (!titleEl || !bodyEl || !_app) return;

    const obj = KAND.getSelectedDtpObject();
    const tool = KAND.getActiveDtpTool();

    if (obj) {
      renderSelectedInspector(obj, titleEl, bodyEl);
    } else {
      renderToolHelper(tool, titleEl, bodyEl);
    }
  };

  function renderToolHelper(tool, titleEl, bodyEl) {
    titleEl.textContent = 'ついか・ヒント';
    if (tool === 'text-h') {
      bodyEl.innerHTML =
        '<p class="sub-hint">紙の上をタップすると<strong>よこ書きの枠</strong>を置きます。</p>' +
        '<button type="button" class="sub-btn sub-btn-primary" id="spQuickAdd">まんなかに置く</button>';
      bodyEl.querySelector('#spQuickAdd').onclick = () => { KAND.addDtpText('horizontal-tb'); KAND.setDtpTool('select'); };
    } else if (tool === 'text-v') {
      bodyEl.innerHTML =
        '<p class="sub-hint">紙の上をタップすると<strong>たて書きの枠</strong>を置きます。入力はよこ書きでラクラク！</p>' +
        '<button type="button" class="sub-btn sub-btn-primary" id="spQuickAdd">まんなかに置く</button>';
      bodyEl.querySelector('#spQuickAdd').onclick = () => { KAND.addDtpText('vertical-rl'); KAND.setDtpTool('select'); };
    } else if (tool === 'wordart') {
      bodyEl.innerHTML =
        '<p class="sub-hint">紙の上をタップすると<strong>SVGかざり文字</strong>を置きます。</p>' +
        '<button type="button" class="sub-btn sub-btn-primary" id="spQuickAdd">見出しを置く</button>';
      bodyEl.querySelector('#spQuickAdd').onclick = () => { KAND.addDtpWordArt(); KAND.setDtpTool('select'); };
    } else if (tool === 'shape') {
      bodyEl.innerHTML =
        '<span class="sub-label">ずけいをえらんで置く</span>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" data-shp="rounded">かどまる</button>' +
        '<button type="button" class="sub-btn" data-shp="rect">しかく</button>' +
        '<button type="button" class="sub-btn" data-shp="circle">まる</button>' +
        '<button type="button" class="sub-btn" data-shp="bubble">ふきだし</button>' +
        '<button type="button" class="sub-btn" data-shp="line">せん</button>' +
        '</div>';
      bodyEl.querySelectorAll('[data-shp]').forEach((b) => {
        b.onclick = () => { KAND.addDtpShape(b.dataset.shp); KAND.setDtpTool('select'); };
      });
    } else {
      bodyEl.innerHTML =
        '<p class="sub-hint">パーツをタップして移動・拡大縮小。<strong>ダブルタップ</strong>で文字や写真を直せます。</p>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" id="spAddH">＋よこ文</button>' +
        '<button type="button" class="sub-btn" id="spAddV">＋たて文</button>' +
        '</div>' +
        '<div class="sub-row">' +
        '<button type="button" class="sub-btn" id="spAddWa">＋かざり</button>' +
        '<button type="button" class="sub-btn" id="spAddImg">＋しゃしん</button>' +
        '</div>';
      bodyEl.querySelector('#spAddH').onclick = () => KAND.addDtpText('horizontal-tb');
      bodyEl.querySelector('#spAddV').onclick = () => KAND.addDtpText('vertical-rl');
      bodyEl.querySelector('#spAddWa').onclick = () => KAND.addDtpWordArt();
      bodyEl.querySelector('#spAddImg').onclick = () => KAND.triggerDtpImagePick();
    }
  }

  function renderSelectedInspector(obj, titleEl, bodyEl) {
    const names = { text: 'ぶんしょう枠', wordart: 'かざり文字', image: 'しゃしん', shape: 'ずけい' };
    titleEl.textContent = names[obj.type] || 'パーツ設定';

    let specificHtml = '';
    if (obj.type === 'text') {
      specificHtml = '<button type="button" class="sub-btn sub-btn-primary" id="spEdit">ぶんを直す</button>';
    } else if (obj.type === 'wordart') {
      specificHtml = '<button type="button" class="sub-btn sub-btn-primary" id="spEdit">かざりを直す</button>';
    } else if (obj.type === 'image') {
      specificHtml =
        '<button type="button" class="sub-btn sub-btn-primary" id="spEdit">切りぬき・ぼかし</button>' +
        '<div><span class="sub-label">ぼかし: <span id="spFVal">' + (Number(obj.data.feather) || 0) + '</span>%</span>' +
        '<input type="range" id="spFeather" class="sub-range" min="0" max="100" value="' + (Number(obj.data.feather) || 0) + '"></div>';
    } else if (obj.type === 'shape') {
      const swatches = KAND.COLORS.slice(0, 6).map((c) =>
        '<button type="button" class="swatch" data-fill="' + c.hex + '" style="background:' + c.hex + '" title="' + c.name + '"></button>'
      ).join('');
      specificHtml =
        '<div><span class="sub-label">色</span><div class="sub-row">' + swatches + '</div></div>';
    }

    bodyEl.innerHTML =
      specificHtml +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn" id="spFront">まえへ</button>' +
      '<button type="button" class="sub-btn" id="spBack">うしろへ</button>' +
      '</div>' +
      '<div class="sub-row">' +
      '<button type="button" class="sub-btn" id="spDup">ふくせい</button>' +
      '<button type="button" class="sub-btn sub-btn-danger" id="spDel">消す</button>' +
      '</div>';

    const editBtn = bodyEl.querySelector('#spEdit');
    if (editBtn) editBtn.onclick = () => KAND.editSelectedDtpObject();

    const spFeather = bodyEl.querySelector('#spFeather');
    if (spFeather) {
      spFeather.addEventListener('input', () => {
        obj.data.feather = Number(spFeather.value) || 0;
        bodyEl.querySelector('#spFVal').textContent = obj.data.feather;
        const img = document.querySelector('.dtp-obj[data-id="' + obj.id + '"] img');
        if (img) {
          const m = KAND.getFeatherCss(obj.data.feather);
          img.style.webkitMaskImage = m || 'none';
          img.style.maskImage = m || 'none';
        }
      });
      spFeather.addEventListener('change', () => {
        _app.pushHistory();
        _app.scheduleAutoSave();
      });
    }

    bodyEl.querySelectorAll('[data-fill]').forEach((b) => {
      b.onclick = () => {
        obj.data.fill = b.dataset.fill;
        obj.data.stroke = b.dataset.fill === '#ffffff' ? '#334155' : b.dataset.fill;
        _app.pushHistory();
        _app.scheduleAutoSave();
        KAND.renderDtpMode(_app.doc);
        KAND.selectDtpObject(obj.id);
      };
    });

    bodyEl.querySelector('#spFront').onclick = () => KAND.reorderSelectedDtpObject('front');
    bodyEl.querySelector('#spBack').onclick = () => KAND.reorderSelectedDtpObject('back');
    bodyEl.querySelector('#spDup').onclick = () => KAND.duplicateSelectedDtpObject();
    bodyEl.querySelector('#spDel').onclick = () => KAND.deleteSelectedDtpObject();
  };
})(window);
