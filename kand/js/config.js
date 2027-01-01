/* ============================================================
 * KAND config.js — 定数・バージョン・テンプレート定義
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  KAND.APP_NAME = 'KAND';
  KAND.APP_SUBTITLE = 'かんたんDTP・やさしいWebワープロ';
  KAND.APP_VERSION = '0.1.0';
  KAND.BUILD_DATE = '2027-01-01';
  KAND.STORAGE_KEY = 'kand_doc_v1';
  KAND.STORAGE_KEY_PREFS = 'kand_prefs_v1';

  // A4用紙サイズ (96dpi相当)
  KAND.PAPER = {
    portrait: { w: 794, h: 1123, label: 'A4 たて', css: '210mm 297mm' },
    landscape: { w: 1123, h: 794, label: 'A4 よこ', css: '297mm 210mm' }
  };

  // 厳選カラーパレット
  KAND.COLORS = [
    { name: 'くろ', hex: '#1e293b' },
    { name: 'あか', hex: '#dc2626' },
    { name: 'あお', hex: '#2563eb' },
    { name: 'みどり', hex: '#16a34a' },
    { name: 'オレンジ', hex: '#d97706' },
    { name: 'むらさき', hex: '#7c3aed' },
    { name: 'ピンク', hex: '#db2777' },
    { name: 'しろ', hex: '#ffffff' }
  ];

  // HTMLエスケープ
  KAND.escapeHtml = function (str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // 簡易ID生成
  let _idSeq = 1;
  KAND.uid = function (prefix) {
    _idSeq += 1;
    return (prefix || 'obj') + '_' + Date.now().toString(36) + '_' + _idSeq.toString(36);
  };

  // 日付文字列（ファイル名用）
  KAND.dateStamp = function () {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  };

  // ファイル名サニタイズ
  KAND.safeFileName = function (name, ext) {
    const clean = String(name || 'kand_doc')
      .replace(/[\\/:*?"<>|]/g, '_')
      .trim()
      .slice(0, 50) || 'kand_doc';
    return clean + '_' + KAND.dateStamp() + (ext ? '.' + ext : '');
  };

  // クリップパス生成
  KAND.getClipCss = function (shape) {
    switch (shape) {
      case 'circle': return 'circle(48% at 50% 50%)';
      case 'rounded': return 'inset(0% round 22px)';
      case 'diamond': return 'polygon(50% 2%, 98% 50%, 50% 98%, 2% 50%)';
      case 'oval': return 'ellipse(48% 44% at 50% 50%)';
      default: return 'none';
    }
  };

  // ぼかし切り抜き (CSS mask-image)
  KAND.getFeatherCss = function (featherPct) {
    const f = Number(featherPct) || 0;
    if (f <= 0) return '';
    const inner = Math.max(10, 72 - f * 0.62);
    return 'radial-gradient(ellipse at center, #000 ' + inner + '%, transparent 100%)';
  };

  // 初期ドキュメント生成
  KAND.createEmptyDoc = function () {
    return {
      meta: {
        title: 'あたらしい文書',
        mode: 'word',
        paperSize: 'A4',
        orientation: 'portrait',
        version: KAND.APP_VERSION,
        updatedAt: new Date().toISOString()
      },
      wordHtml: '',
      objects: []
    };
  };

  // テンプレート定義
  KAND.TEMPLATES = [
    {
      id: 'essay',
      name: 'ふつうの作文',
      mode: 'word',
      orientation: 'portrait',
      desc: 'だいめい・なまえ・本文が入った、基本の作文シートです。',
      title: 'わたしの作文',
      wordHtml:
        '<h1>ここに作文のだいめいを書く</h1>' +
        '<p style="text-align:right;">○年○組　なまえ：＿＿＿＿＿＿</p>' +
        '<p>　ここに、はじめに思ったことや、いつ・どこであったかを書きましょう。</p>' +
        '<h2>いちばん心に残ったこと</h2>' +
        '<p>　見たこと・聞いたこと・話したこと・そのとき思ったことを、くわしく書いてみましょう。</p>' +
        '<h2>まとめ</h2>' +
        '<p>　このことからわかったことや、これからやってみたいことを書きましょう。</p>',
      objects: []
    },
    {
      id: 'report',
      name: 'しゃしん付きレポート',
      mode: 'word',
      orientation: 'portrait',
      desc: '調べたことを、見出しと表・写真で分かりやすくまとめます。',
      title: 'しらべ学習レポート',
      wordHtml:
        '<h1>しらべ学習レポート：テーマを書こう</h1>' +
        '<p style="text-align:right;">○年○組　なまえ：＿＿＿＿＿＿</p>' +
        '<h2>1. しらべたこと（目的）</h2>' +
        '<p>　なにが気になって、しらべることにしたのかを書きます。</p>' +
        '<h2>2. わかったこと</h2>' +
        '<ul><li>わかったポイント 1</li><li>わかったポイント 2</li><li>わかったポイント 3</li></ul>' +
        '<table><tr><th>こうもく</th><th>ないよう</th></tr>' +
        '<tr><td>ばしょ・じき</td><td>ここに入力</td></tr>' +
        '<tr><td>とくちょう</td><td>ここに入力</td></tr></table>' +
        '<h2>3. しゃしん・メモ</h2>' +
        '<p>　上の「しゃしん」ボタンから画像を入れられます。</p>',
      objects: []
    },
    {
      id: 'newspaper',
      name: 'かんたん新聞（DTP）',
      mode: 'dtp',
      orientation: 'portrait',
      desc: 'かざり文字の見出しと、たて書きの記事が並んだ新聞テンプレートです。',
      title: 'かんたん新聞',
      wordHtml: '',
      objects: [
        {
          id: 'tpl_np_title',
          type: 'wordart',
          x: 40, y: 36, width: 714, height: 110, rotation: 0, zIndex: 10,
          data: {
            text: 'みんなのがっこう新聞',
            fill: '#dc2626',
            fill2: '#f59e0b',
            useGradient: true,
            stroke: '#ffffff',
            strokeWidth: 8,
            shadow: true,
            writingMode: 'horizontal-tb'
          }
        },
        {
          id: 'tpl_np_line',
          type: 'shape',
          x: 40, y: 152, width: 714, height: 8, rotation: 0, zIndex: 5,
          data: { shape: 'rect', fill: '#1e293b', stroke: '#1e293b', strokeWidth: 0, text: '' }
        },
        {
          id: 'tpl_np_sub',
          type: 'text',
          x: 40, y: 168, width: 714, height: 38, rotation: 0, zIndex: 6,
          data: {
            text: '第1号　2027年1月　はっこう：○年○組　編集チーム',
            writingMode: 'horizontal-tb',
            fontSize: 16,
            lineHeight: 1.4,
            color: '#334155',
            bg: '#f1f5f9',
            border: false,
            fontFamily: 'gothic',
            align: 'right'
          }
        },
        {
          id: 'tpl_np_head',
          type: 'text',
          x: 686, y: 224, width: 68, height: 420, rotation: 0, zIndex: 8,
          data: {
            text: '大ニュース！発見がいっぱい',
            writingMode: 'vertical-rl',
            fontSize: 28,
            lineHeight: 1.4,
            color: '#0f172a',
            bg: 'transparent',
            border: false,
            fontFamily: 'gothic',
            align: 'left'
          }
        },
        {
          id: 'tpl_np_col1',
          type: 'text',
          x: 400, y: 224, width: 270, height: 420, rotation: 0, zIndex: 7,
          data: {
            text: '　今日は学校のみんなで大きな発見をしました。\n　この枠をダブルタップすると、よこ書きでラクラク文章を直せます。\n　紙の上では自動で「たて書き」に表示されるので、本物の新聞みたいに仕上がります！',
            writingMode: 'vertical-rl',
            fontSize: 17,
            lineHeight: 1.75,
            color: '#1e293b',
            bg: 'transparent',
            border: false,
            fontFamily: 'mincho',
            align: 'left'
          }
        },
        {
          id: 'tpl_np_photo_bg',
          type: 'shape',
          x: 48, y: 228, width: 326, height: 240, rotation: 0, zIndex: 4,
          data: {
            shape: 'rounded',
            fill: '#e0f2fe',
            stroke: '#0284c7',
            strokeWidth: 3,
            text: 'ここにしゃしんを置こう'
          }
        },
        {
          id: 'tpl_np_cap',
          type: 'text',
          x: 48, y: 478, width: 326, height: 64, rotation: 0, zIndex: 7,
          data: {
            text: '▲ 写真のせつめいを書くところ。「どうぐ」の「しゃしん」から画像を入れられます。',
            writingMode: 'horizontal-tb',
            fontSize: 14,
            lineHeight: 1.5,
            color: '#334155',
            bg: '#f8fafc',
            border: true,
            fontFamily: 'gothic',
            align: 'left'
          }
        },
        {
          id: 'tpl_np_box',
          type: 'shape',
          x: 40, y: 676, width: 714, height: 390, rotation: 0, zIndex: 3,
          data: { shape: 'rounded', fill: '#fefce8', stroke: '#d97706', strokeWidth: 3, text: '' }
        },
        {
          id: 'tpl_np_col2',
          type: 'text',
          x: 64, y: 700, width: 666, height: 340, rotation: 0, zIndex: 7,
          data: {
            text: '【みんなのインタビューコーナー】\n\n・Q：いちばん楽しかったことは？\n　A：ここにお友だちや先生のこたえを書こう！\n\n・Q：つぎにやってみたいことは？\n　A：かざり文字をえらんで、自分だけの色やフチをつけてみよう！\n\n★右下の「ほぞん・しゅつりょく」から、印刷や画像での共有（ロイロノートなど）ができます。',
            writingMode: 'horizontal-tb',
            fontSize: 18,
            lineHeight: 1.75,
            color: '#1e293b',
            bg: 'transparent',
            border: false,
            fontFamily: 'gothic',
            align: 'left'
          }
        }
      ]
    }
  ];

  // MITライセンス全文
  KAND.LICENSE_TEXT =
    'MIT License\n\n' +
    'Copyright (c) 2027 KAND (かんたんDTP / やさしいWebワープロ)\n\n' +
    'Permission is hereby granted, free of charge, to any person obtaining a copy\n' +
    'of this software and associated documentation files (the "Software"), to deal\n' +
    'in the Software without restriction, including without limitation the rights\n' +
    'to use, copy, modify, merge, publish, distribute, sublicense, and/or sell\n' +
    'copies of the Software, and to permit persons to whom the Software is\n' +
    'furnished to do so, subject to the following conditions:\n\n' +
    'The above copyright notice and this permission notice shall be included in all\n' +
    'copies or substantial portions of the Software.\n\n' +
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\n' +
    'IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\n' +
    'FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\n' +
    'AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\n' +
    'LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\n' +
    'OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\n' +
    'SOFTWARE.';
})(window);
