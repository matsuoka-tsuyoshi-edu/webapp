/* ============================================================
 * KAND word-mode.js — 第1弾「やさしいWebワープロ」モード
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  let editorEl = null;
  let selectedImg = null;
  let inputTimer = null;

  KAND.initWordMode = function (app) {
    editorEl = document.getElementById('wordEditor');
    if (!editorEl) return;

    // 入力変更 → 自動保存・文字数・履歴
    editorEl.addEventListener('input', () => {
      app.doc.wordHtml = editorEl.innerHTML;
      app.updateCounts();
      app.scheduleAutoSave();
      clearTimeout(inputTimer);
      inputTimer = setTimeout(() => {
        app.pushHistory();
      }, 600);
    });

    // 画像タップ選択 → サイズ調整モーダル
    editorEl.addEventListener('click', (e) => {
      const target = e.target;
      if (selectedImg && selectedImg !== target) {
        selectedImg.classList.remove('is-img-selected');
        selectedImg = null;
      }
      if (target && target.tagName === 'IMG') {
        selectedImg = target;
        selectedImg.classList.add('is-img-selected');
        openWordImageModal(app, selectedImg);
      }
    });

    // 書式コマンドボタン
    document.querySelectorAll('#wordToolbar .fmt-btn[data-cmd]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        editorEl.focus();
        document.execCommand(btn.dataset.cmd, false, null);
        syncFromDom(app);
      });
    });

    // 段落スタイル（ふつう / おおみだし / こみだし）
    const wfBlock = document.getElementById('wfBlock');
    wfBlock.addEventListener('change', () => {
      editorEl.focus();
      document.execCommand('formatBlock', false, wfBlock.value);
      syncFromDom(app);
    });

    // 文字サイズ（小 / 中 / 大 / 特大）
    const wfSize = document.getElementById('wfSize');
    wfSize.addEventListener('change', () => {
      applyInlineFontSize(wfSize.value + 'px');
      syncFromDom(app);
    });

    // 文字色スウォッチ
    document.querySelectorAll('#wordToolbar .swatch[data-color]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        editorEl.focus();
        document.execCommand('foreColor', false, btn.dataset.color);
        syncFromDom(app);
      });
    });

    // 文字色 自由ピッカー
    const wfPicker = document.getElementById('wfColorPicker');
    if (wfPicker) {
      wfPicker.addEventListener('input', () => {
        editorEl.focus();
        document.execCommand('foreColor', false, wfPicker.value);
        app.doc.wordHtml = editorEl.innerHTML;
        app.scheduleAutoSave();
      });
      wfPicker.addEventListener('change', () => {
        syncFromDom(app);
      });
    }

    // 画像挿入
    const inputImg = document.getElementById('inputImageWord');
    document.getElementById('btnWordInsertImg').addEventListener('click', () => {
      inputImg.value = '';
      inputImg.click();
    });
    inputImg.addEventListener('change', async () => {
      const file = inputImg.files && inputImg.files[0];
      if (!file) return;
      try {
        const res = await KAND.readImageAsDataUrl(file, 1000);
        editorEl.focus();
        const imgHtml = '<p><img src="' + res.dataUrl + '" style="width:65%;" alt="しゃしん"></p>';
        document.execCommand('insertHTML', false, imgHtml);
        syncFromDom(app);
        app.toast(KAND.t('toastImgAdded'));
      } catch (err) {
        app.toast(KAND.t('toastImgFail'));
      }
    });

    // かんたん表挿入
    document.getElementById('btnWordInsertTable').addEventListener('click', () => {
      editorEl.focus();
      const tbl =
        '<table>' +
        '<tr><th>項目</th><th>内容</th></tr>' +
        '<tr><td><br></td><td><br></td></tr>' +
        '<tr><td><br></td><td><br></td></tr>' +
        '</table><p><br></p>';
      document.execCommand('insertHTML', false, tbl);
      syncFromDom(app);
      app.toast(KAND.t('toastTableAdded'));
    });

    // 今のワープロ文をDTPモードへ送る
    document.getElementById('btnWordToDtp').addEventListener('click', () => {
      const text = (editorEl.innerText || '').trim();
      if (!text) {
        app.toast(KAND.t('toastNeedText'));
        return;
      }
      const p = KAND.PAPER[app.doc.meta.orientation || 'portrait'];
      const obj = {
        id: KAND.uid('txt'),
        type: 'text',
        x: 48,
        y: 60,
        width: Math.min(p.w - 96, 520),
        height: Math.min(p.h - 140, 420),
        rotation: 0,
        zIndex: KAND.nextZIndex(app.doc),
        data: {
          text: text,
          writingMode: 'horizontal-tb',
          fontSize: 18,
          lineHeight: 1.7,
          color: '#1e293b',
          bg: 'transparent',
          border: false,
          fontFamily: 'mincho',
          align: 'left',
          autoTcy: true
        }
      };
      app.doc.objects.push(obj);
      app.pushHistory();
      app.setMode('dtp');
      KAND.selectDtpObject(obj.id);
      app.toast(KAND.t('toastSentDtp'));
    });
  };

  function applyInlineFontSize(pxStr) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    if (sel.isCollapsed) {
      editorEl.style.fontSize = pxStr;
      return;
    }
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.style.fontSize = pxStr;
    try {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    } catch (e) {
      document.execCommand('fontSize', false, '4');
    }
  }

  function syncFromDom(app) {
    app.doc.wordHtml = editorEl.innerHTML;
    app.updateCounts();
    app.scheduleAutoSave();
    app.pushHistory();
  }

  function openWordImageModal(app, imgEl) {
    app.openModal({
      title: KAND.t('wordImgTitle'),
      bodyHtml:
        '<p class="sub-hint">' + KAND.t('wordImgDesc') + '</p>' +
        '<div class="field-grid-2" style="margin-top:10px;">' +
        '<button type="button" class="btn" data-w="35%">' + KAND.t('imgSizeS') + '</button>' +
        '<button type="button" class="btn" data-w="65%">' + KAND.t('imgSizeM') + '</button>' +
        '<button type="button" class="btn" data-w="100%">' + KAND.t('imgSizeL') + '</button>' +
        '<button type="button" class="btn btn-danger" data-w="del">' + KAND.t('delete') + '</button>' +
        '</div>',
      footerHtml: '<button type="button" class="btn" id="mWordImgDone">' + KAND.t('close') + '</button>',
      onMount: (body, footer, close) => {
        body.querySelectorAll('button[data-w]').forEach((b) => {
          b.addEventListener('click', () => {
            if (b.dataset.w === 'del') {
              imgEl.remove();
              selectedImg = null;
            } else {
              imgEl.style.width = b.dataset.w;
              imgEl.classList.remove('is-img-selected');
            }
            syncFromDom(app);
            close();
          });
        });
        footer.querySelector('#mWordImgDone').addEventListener('click', () => {
          imgEl.classList.remove('is-img-selected');
          close();
        });
      }
    });
  }

  KAND.renderWordMode = function (doc) {
    if (!editorEl) editorEl = document.getElementById('wordEditor');
    if (editorEl && editorEl.innerHTML !== (doc.wordHtml || '')) {
      editorEl.innerHTML = doc.wordHtml || '';
    }
  };

  KAND.getWordCharCount = function () {
    if (!editorEl) return 0;
    const raw = editorEl.innerText || '';
    return raw.replace(/[\s\u3000\r\n]/g, '').length;
  };
})(window);
