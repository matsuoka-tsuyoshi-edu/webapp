/* ============================================================
 * KAND app.js — アプリ全体制御
 * ・厳格キャッシュ削除 / Service Worker管理
 * ・縦横自動フィット / 全画面 / PWAインストール (Chrome・iOS)
 * ・誤操作防止（不要なダブルタップ拡大・ピンチ拡大・ジェスチャー防止）
 * ・モーダル / 保存・読込・出力 / 著作権(ⓘ)表示
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  let doc = KAND.loadFromStorage() || KAND.createEmptyDoc();
  const history = new KAND.History(40);
  let zoom = 1;
  let autoFit = true;
  let saveTimer = null;
  let toastTimer = null;
  let deferredPrompt = null;

  const app = {
    get doc() { return doc; },
    set doc(v) { doc = v; },
    getZoom: () => zoom,
    toast: showToast,
    openModal: openModal,
    setMode: setMode,
    updateCounts: updateCounts,
    scheduleAutoSave: scheduleAutoSave,
    pushHistory: () => {
      history.push(doc);
      updateUndoRedoButtons();
    }
  };

  // ============================================================
  // 厳格キャッシュ削除 & Service Worker 登録
  // ============================================================
  async function purgeAllCaches() {
    if ('caches' in window) {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (e) { /* noop */ }
    }
  }

  function registerStrictSw() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      return;
    }
    navigator.serviceWorker.register('./sw.js?v=' + KAND.APP_VERSION, { updateViaCache: 'none' })
      .then((reg) => {
        if (reg.update) reg.update();
      })
      .catch(() => { /* オフラインやローカルテスト時は無視 */ });
  }

  // PWAインストールイベント捕捉
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });

  // ============================================================
  // 誤操作防止（ピンチ拡大・不要なダブルタップ・ジェスチャー）
  // ============================================================
  function installTouchGuards() {
    // iOS Safari ピンチジェスチャー抑止
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => {
        e.preventDefault();
      }, { passive: false });
    });

    // 2本指ピンチズーム抑止（マルチタッチ）
    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
      }
    }, { passive: false });

    // 入力欄以外でのダブルタップ拡大抑止
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const t = e.target;
      const isInput = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (isInput) return;
      const now = Date.now();
      if (now - lastTouchEnd <= 280) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });
  }

  // ============================================================
  // トースト・モーダル
  // ============================================================
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  function openModal(opts) {
    const overlay = document.getElementById('modalOverlay');
    const titleEl = document.getElementById('modalTitle');
    const bodyEl = document.getElementById('modalBody');
    const footerEl = document.getElementById('modalFooter');
    const closeBtn = document.getElementById('modalClose');

    titleEl.textContent = opts.title || '';
    bodyEl.innerHTML = opts.bodyHtml || '';
    footerEl.innerHTML = opts.footerHtml || '';
    overlay.hidden = false;

    const close = () => { overlay.hidden = true; };
    closeBtn.onclick = close;
    overlay.onclick = (e) => { if (e.target === overlay) close(); };

    if (typeof opts.onMount === 'function') {
      opts.onMount(bodyEl, footerEl, close);
    }
  }

  // ============================================================
  // 自動保存 / Undo / Redo / 文字数
  // ============================================================
  function scheduleAutoSave() {
    const saveEl = document.getElementById('statusSave');
    if (saveEl) saveEl.textContent = 'ほぞん中...';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const res = KAND.saveToStorage(doc);
      if (saveEl) {
        saveEl.textContent = res.ok ? '自動保存OK' : '容量注意';
        saveEl.style.color = res.ok ? '#86efac' : '#fca5a5';
      }
    }, 350);
  }

  function updateUndoRedoButtons() {
    document.getElementById('btnUndo').disabled = !history.canUndo();
    document.getElementById('btnRedo').disabled = !history.canRedo();
  }

  function updateCounts() {
    const count = doc.meta.mode === 'dtp'
      ? KAND.getDtpCharCount(doc)
      : KAND.getWordCharCount();
    const pages = (count / 400).toFixed(1);
    const el = document.getElementById('statusCount');
    if (el) el.textContent = count + '文字（' + pages + '枚）';
  }

  // ============================================================
  // モード / 用紙向き / 拡大率 / ルーラー
  // ============================================================
  function setMode(mode) {
    doc.meta.mode = mode === 'dtp' ? 'dtp' : 'word';
    const isDtp = doc.meta.mode === 'dtp';

    document.body.classList.toggle('mode-dtp', isDtp);
    document.getElementById('btnModeWord').classList.toggle('is-active', !isDtp);
    document.getElementById('btnModeDtp').classList.toggle('is-active', isDtp);
    document.getElementById('wordToolbar').hidden = isDtp;
    document.getElementById('wordLayer').hidden = isDtp;
    document.getElementById('dtpLayer').hidden = !isDtp;
    document.getElementById('mainPalette').hidden = !isDtp;
    document.getElementById('subPalette').hidden = !isDtp;
    document.querySelectorAll('.dtp-only').forEach((el) => { el.hidden = !isDtp; });

    if (isDtp) {
      KAND.renderDtpMode(doc);
      KAND.refreshSubPalette();
    } else {
      KAND.renderWordMode(doc);
    }

    fitPaper();
    renderRulers();
    updateCounts();
    scheduleAutoSave();
  }

  function applyPaperOrientation() {
    const ori = doc.meta.orientation === 'landscape' ? 'landscape' : 'portrait';
    const paper = document.getElementById('paper');
    paper.classList.toggle('paper-portrait', ori === 'portrait');
    paper.classList.toggle('paper-landscape', ori === 'landscape');
    paper.dataset.orientation = ori;
    document.getElementById('statusPaper').textContent = KAND.PAPER[ori].label;
    fitPaper();
    renderRulers();
  }

  function setZoom(z, isAuto) {
    zoom = Math.max(0.25, Math.min(2.0, z));
    autoFit = !!isAuto;
    const p = KAND.PAPER[doc.meta.orientation || 'portrait'];
    const paper = document.getElementById('paper');
    const box = document.getElementById('paperScaleBox');
    paper.style.transform = 'scale(' + zoom + ')';
    box.style.width = Math.round(p.w * zoom) + 'px';
    box.style.height = Math.round(p.h * zoom) + 'px';
    document.getElementById('statusZoom').textContent = Math.round(zoom * 100) + '%';
    renderRulers();
  }

  function fitPaper() {
    const pb = document.getElementById('pasteboard');
    if (!pb) return;
    const p = KAND.PAPER[doc.meta.orientation || 'portrait'];
    const padX = window.innerWidth <= 680 ? 20 : 40;
    const padY = (doc.meta.mode === 'dtp' && window.innerWidth <= 680) ? 170 : 40;
    const availW = Math.max(160, pb.clientWidth - padX);
    const availH = Math.max(160, pb.clientHeight - padY);
    const fit = Math.min(availW / p.w, availH / p.h, 1.15);
    setZoom(Math.round(fit * 100) / 100, true);
  }

  function renderRulers() {
    const rt = document.getElementById('rulerTop');
    const rl = document.getElementById('rulerLeft');
    if (!rt || !rl || doc.meta.mode !== 'dtp') return;
    const p = KAND.PAPER[doc.meta.orientation || 'portrait'];
    const stepMm = 10;
    const pxPerMm = 3.7795 * zoom;

    let hHtml = '';
    for (let mm = 0; mm <= (doc.meta.orientation === 'landscape' ? 297 : 210); mm += stepMm) {
      const left = Math.round(mm * pxPerMm) + 16;
      hHtml += '<span style="position:absolute;left:' + left + 'px;bottom:0;height:' + (mm % 50 === 0 ? 12 : 6) +
        'px;border-left:1px solid #64748b;padding-left:2px;line-height:1;">' + (mm % 50 === 0 ? mm : '') + '</span>';
    }
    rt.innerHTML = hHtml;

    let vHtml = '';
    for (let mm = 0; mm <= (doc.meta.orientation === 'landscape' ? 210 : 297); mm += stepMm) {
      const top = Math.round(mm * pxPerMm) + 16;
      vHtml += '<span style="position:absolute;top:' + top + 'px;right:0;width:' + (mm % 50 === 0 ? 14 : 7) +
        'px;border-top:1px solid #64748b;font-size:8px;line-height:1;">' + (mm % 50 === 0 ? mm : '') + '</span>';
    }
    rl.innerHTML = vHtml;
    void p;
  }

  function renderAllFromDoc() {
    document.getElementById('docTitle').value = doc.meta.title || 'あたらしい文書';
    applyPaperOrientation();
    setMode(doc.meta.mode || 'word');
  }

  // ============================================================
  // モーダル：テンプレート
  // ============================================================
  function openTemplateModal() {
    const cards = KAND.TEMPLATES.map((t) =>
      '<button type="button" class="menu-card" data-tpl="' + t.id + '">' +
      '<strong>' + KAND.escapeHtml(t.name) + '</strong>' +
      '<span>' + KAND.escapeHtml(t.desc) + '</span></button>'
    ).join('');

    openModal({
      title: 'ひながた（テンプレート）をえらぶ',
      bodyHtml:
        '<p class="sub-hint">えらぶと、今の文書をひながたで新しく作りなおします。</p>' +
        '<div class="menu-grid">' + cards + '</div>' +
        '<button type="button" class="btn btn-danger" id="btnNewBlank" style="width:100%;">まっさらな紙からはじめる</button>',
      footerHtml: '<button type="button" class="btn" id="tplClose">とじる</button>',
      onMount: (body, footer, close) => {
        body.querySelectorAll('[data-tpl]').forEach((b) => {
          b.onclick = () => {
            const tpl = KAND.TEMPLATES.find((t) => t.id === b.dataset.tpl);
            if (!tpl) return;
            doc = {
              meta: {
                title: tpl.title,
                mode: tpl.mode,
                paperSize: 'A4',
                orientation: tpl.orientation,
                version: KAND.APP_VERSION,
                updatedAt: new Date().toISOString()
              },
              wordHtml: tpl.wordHtml,
              objects: JSON.parse(JSON.stringify(tpl.objects))
            };
            history.reset(doc);
            renderAllFromDoc();
            updateUndoRedoButtons();
            scheduleAutoSave();
            showToast('「' + tpl.name + '」をひらきました');
            close();
          };
        });
        body.querySelector('#btnNewBlank').onclick = () => {
          doc = KAND.createEmptyDoc();
          history.reset(doc);
          renderAllFromDoc();
          updateUndoRedoButtons();
          scheduleAutoSave();
          showToast('あたらしい紙にしました');
          close();
        };
        footer.querySelector('#tplClose').onclick = close;
      }
    });
  }

  // ============================================================
  // モーダル：ほぞん・読み込み・印刷・共有
  // ============================================================
  function openFileMenuModal() {
    const installCard = deferredPrompt
      ? '<button type="button" class="menu-card" id="fmInstall" style="border-color:#0284c7;background:#e0f2fe;">' +
        '<strong>アプリとしていれる</strong><span>ホーム画面から全画面でひらけます</span></button>'
      : '';

    openModal({
      title: 'ほぞん・よみこみ・しゅつりょく',
      bodyHtml:
        '<div class="menu-grid">' +
        '<button type="button" class="menu-card" id="fmPrint"><strong>いんさつ / PDF</strong><span>A4サイズぴったりで出力</span></button>' +
        '<button type="button" class="menu-card" id="fmShare"><strong>しゃしん（PNG）で共有</strong><span>ロイロノート・写真アプリへ</span></button>' +
        '<button type="button" class="menu-card" id="fmDocxOut"><strong>Word (.docx) でほぞん</strong><span>Word形式でダウンロード</span></button>' +
        '<button type="button" class="menu-card" id="fmDocxIn"><strong>Word (.docx) をよみこむ</strong><span>ワープロに文章をとりこむ</span></button>' +
        '<button type="button" class="menu-card" id="fmJsonOut"><strong>KANDデータ (.json) ほぞん</strong><span>あとでそのまま続きを編集</span></button>' +
        '<button type="button" class="menu-card" id="fmJsonIn"><strong>KANDデータ (.json) よみこむ</strong><span>保存したデータをひらく</span></button>' +
        '<button type="button" class="menu-card" id="fmTemplate"><strong>ひながた（テンプレート）</strong><span>作文・レポート・新聞から開始</span></button>' +
        installCard +
        '<button type="button" class="menu-card" id="fmClearCache"><strong>最新ばんに更新</strong><span>キャッシュを消して読みなおす</span></button>' +
        '</div>' +
        '<p class="sub-hint">※ つくったデータや写真は、すべてこの端末の中だけで処理され、外には送られません。</p>',
      footerHtml: '<button type="button" class="btn" id="fmClose">とじる</button>',
      onMount: (body, footer, close) => {
        footer.querySelector('#fmClose').onclick = close;

        body.querySelector('#fmPrint').onclick = async () => {
          close();
          showToast('いんさつじゅんび中...');
          await KAND.printPaper(doc);
        };
        body.querySelector('#fmShare').onclick = async () => {
          close();
          showToast('しゃしんをつくっています...');
          try {
            const res = await KAND.shareOrDownloadImage(doc);
            if (res.method === 'download') showToast('しゃしん(PNG)をほぞんしました');
            else if (res.method === 'share') showToast('きょうゆうしました');
          } catch (e) {
            showToast('しゃしんの出力に失敗しました');
          }
        };
        body.querySelector('#fmDocxOut').onclick = () => {
          try {
            const blob = KAND.exportDocx(doc);
            KAND.downloadBlob(blob, KAND.safeFileName(doc.meta.title, 'docx'));
            showToast('Word (.docx) をほぞんしました');
            close();
          } catch (e) {
            showToast('Word保存に失敗しました');
          }
        };
        body.querySelector('#fmDocxIn').onclick = () => {
          close();
          const inp = document.getElementById('inputDocx');
          inp.value = '';
          inp.click();
        };
        body.querySelector('#fmJsonOut').onclick = () => {
          KAND.exportJson(doc);
          showToast('KANDデータをほぞんしました');
          close();
        };
        body.querySelector('#fmJsonIn').onclick = () => {
          close();
          const inp = document.getElementById('inputJson');
          inp.value = '';
          inp.click();
        };
        body.querySelector('#fmTemplate').onclick = () => {
          close();
          openTemplateModal();
        };
        const instBtn = body.querySelector('#fmInstall');
        if (instBtn && deferredPrompt) {
          instBtn.onclick = async () => {
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
            deferredPrompt = null;
            close();
          };
        }
        body.querySelector('#fmClearCache').onclick = async () => {
          await purgeAllCaches();
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.update()));
          }
          const url = new URL(location.href);
          url.searchParams.set('nocache', Date.now().toString());
          location.replace(url.toString());
        };
      }
    });
  }

  // ============================================================
  // モーダル：全画面表示 / iOSホーム画面追加ガイド
  // ============================================================
  function handleFullscreen() {
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (isFs) {
      if (document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      return;
    }
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => openIosFullscreenGuide());
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else {
      openIosFullscreenGuide();
    }
  }

  function openIosFullscreenGuide() {
    openModal({
      title: '全画面（ぜんがめん）でつかう方法',
      bodyHtml:
        '<p>iPad / iPhone の Safari では、<strong>ホーム画面に追加</strong>すると、上のアドレスバーが消えて広い全画面でつかうことができます！</p>' +
        '<ol style="padding-left:20px;">' +
        '<li>画面の<strong>共有ボタン（□に↑）</strong>をタップ</li>' +
        '<li><strong>「ホーム画面に追加」</strong>をえらぶ</li>' +
        '<li>右上の<strong>「追加」</strong>をタップ</li>' +
        '</ol>' +
        '<p class="sub-hint">つぎからはホーム画面の「KAND」アイコンから全画面でひらけます。</p>',
      footerHtml: '<button type="button" class="btn btn-primary" id="iosOk">わかった！</button>',
      onMount: (_, footer, close) => {
        footer.querySelector('#iosOk').onclick = close;
      }
    });
  }

  // ============================================================
  // モーダル：著作権・MITライセンス表示 (ⓘボタン)
  // ============================================================
  function openInfoModal() {
    openModal({
      title: '著作権・ライセンス情報',
      bodyHtml:
        '<p style="margin-top:0;"><strong>' + KAND.APP_NAME + '</strong> — ' + KAND.APP_SUBTITLE +
        '<br>バージョン：<code>v' + KAND.APP_VERSION + '</code>（ビルド：' + KAND.BUILD_DATE + '）</p>' +
        '<p>本アプリは <strong>MITライセンス</strong> のもとで公開されています。</p>' +
        '<p><strong>使用している外部ライブラリ・部品：</strong>なし（100% 独自の HTML5 / CSS3 / Vanilla JavaScript 構成です）。</p>' +
        '<pre class="license-pre">' + KAND.escapeHtml(KAND.LICENSE_TEXT) + '</pre>',
      footerHtml: '<button type="button" class="btn btn-primary" id="infoClose">とじる</button>',
      onMount: (_, footer, close) => {
        footer.querySelector('#infoClose').onclick = close;
      }
    });
  }

  // ============================================================
  // 初期化
  // ============================================================
  function init() {
    purgeAllCaches();
    registerStrictSw();
    installTouchGuards();

    KAND.initWordMode(app);
    KAND.initDtpMode(app);
    KAND.initPalettes(app);

    // タイトル変更
    const titleInput = document.getElementById('docTitle');
    titleInput.addEventListener('input', () => {
      doc.meta.title = titleInput.value;
      scheduleAutoSave();
    });

    // モード切替
    document.getElementById('btnModeWord').addEventListener('click', () => setMode('word'));
    document.getElementById('btnModeDtp').addEventListener('click', () => setMode('dtp'));

    // Undo / Redo
    document.getElementById('btnUndo').addEventListener('click', () => {
      const prev = history.undo();
      if (!prev) return;
      doc = prev;
      renderAllFromDoc();
      updateUndoRedoButtons();
      scheduleAutoSave();
    });
    document.getElementById('btnRedo').addEventListener('click', () => {
      const next = history.redo();
      if (!next) return;
      doc = next;
      renderAllFromDoc();
      updateUndoRedoButtons();
      scheduleAutoSave();
    });

    // ショートカット Undo/Redo
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        if (document.activeElement && document.activeElement.id === 'wordEditor') return;
        e.preventDefault();
        document.getElementById('btnUndo').click();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        if (document.activeElement && document.activeElement.id === 'wordEditor') return;
        e.preventDefault();
        document.getElementById('btnRedo').click();
      }
    });

    // 各ボタン
    document.getElementById('btnTemplate').addEventListener('click', openTemplateModal);
    document.getElementById('btnFileMenu').addEventListener('click', openFileMenuModal);
    document.getElementById('btnFullscreen').addEventListener('click', handleFullscreen);
    document.getElementById('btnInfo').addEventListener('click', openInfoModal);

    // 紙の向き切替
    document.getElementById('btnRotatePaper').addEventListener('click', () => {
      doc.meta.orientation = doc.meta.orientation === 'landscape' ? 'portrait' : 'landscape';
      applyPaperOrientation();
      history.push(doc);
      updateUndoRedoButtons();
      scheduleAutoSave();
    });

    // ズーム
    document.getElementById('btnZoomOut').addEventListener('click', () => setZoom(zoom - 0.1, false));
    document.getElementById('btnZoomIn').addEventListener('click', () => setZoom(zoom + 0.1, false));
    document.getElementById('btnZoomFit').addEventListener('click', fitPaper);

    // .docx 読み込み
    const inputDocx = document.getElementById('inputDocx');
    inputDocx.addEventListener('change', async () => {
      const file = inputDocx.files && inputDocx.files[0];
      if (!file) return;
      try {
        showToast('Wordファイルをよみこんでいます...');
        const html = await KAND.importDocx(file);
        doc.meta.title = file.name.replace(/\.docx$/i, '');
        doc.meta.mode = 'word';
        doc.wordHtml = html;
        history.reset(doc);
        renderAllFromDoc();
        updateUndoRedoButtons();
        scheduleAutoSave();
        showToast('Wordファイルをよみこみました！');
      } catch (err) {
        showToast('よみこみに失敗: ' + (err.message || ''));
      }
    });

    // JSON 読み込み
    const inputJson = document.getElementById('inputJson');
    inputJson.addEventListener('change', async () => {
      const file = inputJson.files && inputJson.files[0];
      if (!file) return;
      try {
        const loaded = await KAND.importJson(file);
        doc = loaded;
        history.reset(doc);
        renderAllFromDoc();
        updateUndoRedoButtons();
        scheduleAutoSave();
        showToast('KANDデータをひらきました！');
      } catch (err) {
        showToast('データをひらけませんでした');
      }
    });

    // 画面リサイズ・向き変更 → 自動フィット
    window.addEventListener('resize', () => {
      if (autoFit) fitPaper();
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => { if (autoFit) fitPaper(); }, 220);
    });

    // 初回描画
    history.reset(doc);
    renderAllFromDoc();
    updateUndoRedoButtons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
