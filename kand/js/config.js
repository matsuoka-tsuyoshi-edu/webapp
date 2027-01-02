/* ============================================================
 * KAND config.js — 定数・バージョン・テンプレート・表記切替辞書
 * ============================================================ */
(function (global) {
  'use strict';

  const KAND = global.KAND = global.KAND || {};

  KAND.APP_NAME = 'KAND';
  KAND.APP_SUBTITLE = 'かんたんDTP・やさしいWebワープロ';
  KAND.APP_VERSION = '0.6.3';
  KAND.MARGIN_MM = 15;
  KAND.PX_PER_MM = 794 / 210; // A4(210mm) = 794px 基準 (約3.781px/mm)
  KAND.BUILD_DATE = '2027-01-02';
  KAND.STORAGE_KEY = 'kand_doc_v1';
  KAND.STORAGE_KEY_PREFS = 'kand_prefs_v1';

  // 表記モード・余白幅設定（standard: 標準・漢字 / easy: やさしい・かな多め）
  let currentPrefs = { lang: 'standard', marginMm: 15 };
  try {
    const raw = localStorage.getItem(KAND.STORAGE_KEY_PREFS);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && (p.lang === 'standard' || p.lang === 'easy')) {
        currentPrefs.lang = p.lang;
      }
      if (p && typeof p.marginMm === 'number' && p.marginMm >= 0 && p.marginMm <= 40) {
        currentPrefs.marginMm = Math.round(p.marginMm);
      }
    }
  } catch (e) { /* noop */ }

  KAND.getLang = function () {
    return currentPrefs.lang === 'easy' ? 'easy' : 'standard';
  };

  KAND.setLang = function (lang) {
    currentPrefs.lang = lang === 'easy' ? 'easy' : 'standard';
    try {
      localStorage.setItem(KAND.STORAGE_KEY_PREFS, JSON.stringify(currentPrefs));
    } catch (e) { /* noop */ }
  };

  KAND.getSavedMarginMm = function () {
    return typeof currentPrefs.marginMm === 'number' ? currentPrefs.marginMm : KAND.MARGIN_MM;
  };

  KAND.saveMarginMm = function (mm) {
    const v = Math.max(0, Math.min(40, Math.round(Number(mm) || 0)));
    currentPrefs.marginMm = v;
    try {
      localStorage.setItem(KAND.STORAGE_KEY_PREFS, JSON.stringify(currentPrefs));
    } catch (e) { /* noop */ }
    return v;
  };

  // UI文言辞書（標準＝小学校高学年〜中学生向け／かな＝ひらがな多め）
  KAND.DICT = {
    standard: {
      newDocTitle: '新しい文書',
      modeWord: 'ワープロ',
      modeGenkou: '原稿用紙',
      modeDtp: 'DTP',
      undo: '戻す',
      redo: 'やり直す',
      template: 'テンプレート',
      fileMenu: '保存・出力',
      fullscreen: '全画面',
      manual: '使い方マニュアル',
      // ワープロ書式バー
      blockP: '標準',
      blockH1: '大見出し',
      blockH2: '小見出し',
      sizeS: '小',
      sizeM: '中',
      sizeL: '大',
      sizeXL: '特大',
      alignL: '≡左',
      alignC: '≡中',
      alignR: '≡右',
      listUl: '・一覧',
      insertImg: '写真',
      insertTable: '表',
      drawLineBtn: '罫線',
      wordToDtp: 'DTPへ送る',
      dtpConfirmTitle: 'DTPへ送る確認',
      dtpConfirmBody: '現在の仕様では、<strong>文章（テキスト）のみ</strong>がDTPへ送られます（写真・表・罫線は送られません）。よろしいですか？',
      dtpConfirmOk: '送る',
      tblModalTitle: '表を挿入',
      tblRows: '行数（よこ）',
      tblCols: '列数（たて）',
      tblHeader: '1行目を見出しにする',
      tblInsert: '挿入',
      imgPosFront: '前面',
      imgPosInline: '一行',
      imgPosEmbed: '埋め込み',
      imgPosBack: '背面',
      drawGuide: 'ドラッグ（または矢印キー→Enter）で線／枠を引きます',
      drawDiag: '斜め',
      drawUndo: '1本戻す',
      drawDone: '終了',
      wordPlaceholder: 'ここに文章を入力してください。右上の「テンプレート」からも始められます。',
      // DTPパレット
      paletteMain: 'ツール',
      paletteSub: '設定',
      paletteSubHint: '追加・ヒント',
      toolSelect: '選択',
      toolTextH: '横書き',
      toolTextV: '縦書き',
      toolWordArt: '飾り文字',
      toolImage: '写真',
      toolShape: '図形',
      // サブパレット
      hintDefault: 'パーツをタップして移動・拡大縮小。<strong>ダブルタップ</strong>で文字や写真を編集できます。',
      hintTextH: '紙面をタップすると<strong>横書きの文章枠</strong>を配置します。',
      hintTextV: '紙面をタップすると<strong>縦書きの文章枠</strong>を配置します。入力は横書きで快適に行えます。',
      hintWordArt: '紙面をタップすると<strong>SVG飾り文字</strong>を配置します。',
      hintShape: '図形を選んで配置',
      placeCenter: '中央に配置',
      addH: '＋横書き',
      addV: '＋縦書き',
      addWa: '＋飾り文字',
      addImg: '＋写真',
      shpRounded: '角丸',
      shpRect: '四角',
      shpCircle: '丸',
      shpBubble: '吹き出し',
      shpLine: '線',
      objText: '文章枠',
      objWordArt: '飾り文字',
      objImage: '写真',
      objShape: '図形',
      editText: '文章を編集',
      editWordArt: '飾り文字を編集',
      editImage: '切り抜き・ぼかし',
      featherLabel: 'ぼかし',
      cornerRadius: '角の丸み',
      strokeWidthLabel: '線の太さ',
      tabFill: '塗り',
      tabStroke: '線',
      opacityLabel: '不透明度',
      customColorTitle: '自由に色を選ぶ',
      colorLabel: '色',
      front: '前面へ',
      back: '背面へ',
      duplicate: '複製',
      delete: '削除',
      // ステータスバー
      paperPortrait: 'A4 縦',
      paperLandscape: 'A4 横',
      rotatePaper: '向き',
      snapOn: '吸着:ON',
      snapOff: '吸着:OFF',
      grid: '方眼',
      marginGuide: '余白',
      multiSelect: '複数選択',
      multiCount: '個選択中',
      alignLabel: '整列',
      alignLeft: '左',
      alignCenterX: '中央',
      alignRight: '右',
      alignTop: '上',
      alignCenterY: '上下中',
      alignBottom: '下',
      distLabel: '等間隔に配列',
      distH: '横方向',
      distV: '縦方向',
      group: 'グループ化',
      ungroup: '解除',
      frameImgAdd: '中に写真',
      frameImgEdit: '写真の位置',
      frameImgRemove: '写真を外す',
      frameModalTitle: '図形の中の写真を調整',
      frameModalHint: '写真を<strong>ドラッグ</strong>して位置を調整できます。スライダーで拡大・縮小も可能です。',
      frameZoomLabel: '写真の拡大',
      frameOpLabel: '写真の不透明度',
      frameReset: '位置をリセット',
      frameChange: '別の写真',
      ctxEmpty: '追加・表示',
      ctxEditTitle: '編集',
      ctxCut: '切り取り',
      ctxCopy: 'コピー',
      ctxPaste: '貼り付け',
      ctxSelectAll: 'すべて選択',
      toastCopied: 'コピーしました',
      toastCut: '切り取りました',
      toastPasteDenied: 'Ctrl+V（⌘+V）で貼り付けてください',
      tabText: '文字',
      tabColor: '色',
      tabColorBorder: '色・枠',
      colorNone: 'なし',
      bgColorLabel: '背景の色',
      boxBorderWLabel: '枠の太さ',
      boxBorderCLabel: '枠の色',
      marginWidthLabel: '余白の幅',
      zoomWidth: '幅',
      zoomFit: '全体',
      genkouTabEdit: '入力',
      genkouTabPreview: '原稿用紙',
      genkouTitleLabel: '題名（3マス下げ）',
      genkouAuthorLabel: '学年・名前（下揃え）',
      genkouBodyLabel: '本文（横書きで入力 → 縦書き原稿用紙へ自動配置）',
      genkouSizeLabel: 'マス数',
      genkouColorLabel: '罫線色',
      genkouFontLabel: '書体',
      genkouColorGreen: '緑',
      genkouColorBrown: '茶',
      genkouColorGray: '灰',
      genkouKinsoku: '句読点・小書きのぶら下げ',
      genkouAutoHeader: '題名・名前を自動配置',
      genkouPrintGrid: '印刷・画像にマス目を出す',
      genkouFromWord: 'ワープロから取込',
      genkouPageUnit: '枚目',
      wordDocStyleBtn: '文書書式',
      wordDocStyleTitle: '文書全体の書式',
      selStyleTitle: '選択部分の書式',
      tblBarTitle: '表編集',
      tblAddCol: '＋右に列',
      tblAddRow: '＋下に行',
      tblDelCol: '列削除',
      tblDelRow: '行削除',
      tblDelTable: '表削除',
      ctxFormatTitle: '書式',
      ctxFmtSel: '字間・行間など…',
      cardMakerBtn: 'カード作成',
      cardMakerTitle: 'ラベル・カード作成（○×○）',
      cardCopyRight: '右へコピー',
      cardCopyDown: '下へコピー',
      cardCopyAll: '全部へコピー',
      cardSettings: '枠の設定',
      cardClose: '終了',
      cardEditSingle: 'このカードを編集',
      cardBackToList: '一覧に戻る',
      cardFocusHint: '1枚を大きく編集中。パーツを自由に置いて「一覧に戻る」を押してください。',
      saveOk: '自動保存OK',
      saving: '保存中...',
      saveWarn: '容量注意',
      langBtnLabel: 'かな',
      langBtnTitle: 'ひらがな多めの表示に切り替える',
      // 枚数表示
      unitChar: '文字',
      unitPage: '枚',
      // モーダル・メニュー
      close: '閉じる',
      cancel: 'キャンセル',
      save: '保存',
      apply: '適用',
      saveAndApply: '保存して反映',
      okGotIt: '了解',
      fmTitle: '保存・読み込み・出力',
      fmPrintTitle: '印刷 / PDF',
      fmPrintDesc: 'A4サイズぴったりで出力',
      fmShareTitle: '画像（PNG）で共有',
      fmShareDesc: 'ロイロノート・写真アプリへ',
      fmDocxOutTitle: 'Word (.docx) で保存',
      fmDocxOutDesc: 'Word形式でダウンロード',
      fmDocxInTitle: 'Word (.docx) を読み込み',
      fmDocxInDesc: 'ワープロに文章を取り込む',
      fmJsonOutTitle: 'KANDデータ (.json) 保存',
      fmJsonOutDesc: 'あとでそのまま続きを編集',
      fmJsonInTitle: 'KANDデータ (.json) 読込',
      fmJsonInDesc: '保存したデータを開く',
      fmTplTitle: 'テンプレート',
      fmTplDesc: '作文・レポート・新聞から開始',
      fmInstallTitle: 'アプリとしてインストール',
      fmInstallDesc: 'ホーム画面から全画面で起動',
      fmCacheTitle: '最新版に更新',
      fmCacheDesc: 'キャッシュを削除して再読み込み',
      fmLangTitle: '表記：標準（漢字）',
      fmLangDesc: 'タップで「かな多め」に切替',
      fmNote: '※ 作成したデータや写真は、すべてこの端末内だけで処理され、外部へは送信されません。',
      tplTitle: 'テンプレートを選ぶ',
      tplLead: '選ぶと、現在の文書をテンプレートで新しく作り直します。',
      tplBlank: '白紙から始める',
      // テンプレート名
      tpl_essay_name: 'ふつうの作文',
      tpl_essay_desc: '題名・名前・本文が入った、基本の作文シートです。',
      tpl_report_name: '写真付きレポート',
      tpl_report_desc: '調べたことを、見出し・表・写真で分かりやすくまとめます。',
      tpl_newspaper_name: 'かんたん新聞（DTP）',
      tpl_newspaper_desc: '飾り文字の見出しと、縦書きの記事が並んだ新聞テンプレートです。',
      // 編集モーダル
      wordImgTitle: '写真のサイズ',
      wordImgDesc: '選択した写真のサイズを変更したり、削除したりできます。',
      imgSizeS: '小（35%）',
      imgSizeM: '中（65%）',
      imgSizeL: '大（100%）',
      textModalTitleV: '縦書きの文章を編集',
      textModalTitleH: '横書きの文章を編集',
      textModalHint: 'ここでは<strong>横書き</strong>で快適に入力できます。「保存して反映」を押すと紙面の向きに反映されます。',
      textLabel: '文章',
      dirLabel: '向き',
      dirH: '横書き',
      dirV: '縦書き（新聞）',
      fontLabel: '書体',
      fontNote: '※ お使いの端末（iPad / PC / Android）によって見え方が少し変わります。',
      fontSizeLabel: '文字サイズ',
      letterSpacingLabel: '字間',
      lineHeightLabel: '行間',
      fontColorLabel: '文字色',
      borderCheck: '点線枠',
      boldCheck: '太字',
      tcyCheck: '2桁の数字を横並び（縦中横）',
      waTitle: '飾り文字をデザイン',
      waText: '文字',
      waFill1: '塗り色1',
      waFill2: '塗り色2（グラデ）',
      waStroke: '縁取り色',
      waDirH: '横',
      waDirV: '縦',
      waStrokeW: '縁取りの太さ',
      waGrad: 'グラデーション',
      waShadow: '影をつける',
      imTitle: '写真の切り抜き・ぼかし',
      imClipLabel: '切り抜く形',
      imClipNone: '四角（そのまま）',
      imClipRounded: '角丸',
      imClipCircle: '丸',
      imClipOval: '楕円',
      imClipDiamond: 'ひし形',
      imFeatherLabel: '縁のぼかし',
      imNote: '※ 印刷や画像共有のときも、ぼかしを自動で綺麗に焼き込みます。',
      iosFsTitle: '全画面で使う方法',
      infoTitle: '著作権・ライセンス情報',
      // トースト
      toastImgAdded: '写真を追加しました',
      toastImgFail: '写真を読み込めませんでした',
      toastTableAdded: '表を挿入しました',
      toastNeedText: '先に文章を入力してください',
      toastSentDtp: 'DTPの紙面へ送りました',
      toastPrinting: '印刷を準備中...',
      toastMakingPng: '画像を作成中...',
      toastPngSaved: '画像（PNG）を保存しました',
      toastShared: '共有しました',
      toastPngFail: '画像の出力に失敗しました',
      toastDocxSaved: 'Word（.docx）を保存しました',
      toastDocxFail: 'Word保存に失敗しました',
      toastDocxLoading: 'Wordファイルを読み込み中...',
      toastDocxLoaded: 'Wordファイルを読み込みました',
      toastJsonSaved: 'KANDデータを保存しました',
      toastJsonLoaded: 'KANDデータを開きました',
      toastJsonFail: 'データを開けませんでした',
      toastBlank: '白紙の用紙にしました',
      toastOpened: 'を開きました',
      toastLangChanged: '表記を「標準（漢字）」にしました'
    },
    easy: {
      newDocTitle: 'あたらしい文書',
      modeWord: 'ワープロ',
      modeGenkou: 'げんこう用紙',
      modeDtp: 'DTP',
      undo: 'もどす',
      redo: 'やりなおす',
      template: 'ひながた',
      fileMenu: 'ほぞん・しゅつりょく',
      fullscreen: 'ぜんがめん',
      manual: 'つかいかたマニュアル',
      // ワープロ書式バー
      blockP: 'ふつう',
      blockH1: 'おおみだし',
      blockH2: 'こみだし',
      sizeS: '小',
      sizeM: '中',
      sizeL: '大',
      sizeXL: '特大',
      alignL: '≡左',
      alignC: '≡中',
      alignR: '≡右',
      listUl: '・一覧',
      insertImg: 'しゃしん',
      insertTable: 'ひょう',
      drawLineBtn: 'けい線',
      wordToDtp: 'DTPへ送る',
      dtpConfirmTitle: 'DTPへ送るかくにん',
      dtpConfirmBody: 'いまは<strong>文章（もじ）だけ</strong>がDTPへ送られます（写真・ひょう・せんは送られません）。よろしいですか？',
      dtpConfirmOk: '送る',
      tblModalTitle: 'ひょうを入れる',
      tblRows: '行の数（よこ）',
      tblCols: 'れつの数（たて）',
      tblHeader: '1行目を見出しにする',
      tblInsert: '入れる',
      imgPosFront: '前面',
      imgPosInline: '一行',
      imgPosEmbed: 'うめこみ',
      imgPosBack: '背面',
      drawGuide: 'ドラッグ（または矢印キー→Enter）でせん／ワクを引きます',
      drawDiag: 'ななめ',
      drawUndo: '1本もどす',
      drawDone: 'おわり',
      wordPlaceholder: 'ここに文を入力してみよう！右上の「ひながた」からもはじめられます。',
      // DTPパレット
      paletteMain: 'どうぐ',
      paletteSub: 'しあげ',
      paletteSubHint: 'ついか・ヒント',
      toolSelect: 'えらぶ',
      toolTextH: 'よこ文',
      toolTextV: 'たて文',
      toolWordArt: 'かざり',
      toolImage: 'しゃしん',
      toolShape: 'ずけい',
      // サブパレット
      hintDefault: 'パーツをタップして移動・拡大縮小。<strong>ダブルタップ</strong>で文字や写真を直せます。',
      hintTextH: '紙の上をタップすると<strong>よこ書きの枠</strong>を置きます。',
      hintTextV: '紙の上をタップすると<strong>たて書きの枠</strong>を置きます。入力はよこ書きでラクラク！',
      hintWordArt: '紙の上をタップすると<strong>SVGかざり文字</strong>を置きます。',
      hintShape: 'ずけいをえらんで置く',
      placeCenter: 'まんなかに置く',
      addH: '＋よこ文',
      addV: '＋たて文',
      addWa: '＋かざり',
      addImg: '＋しゃしん',
      shpRounded: 'かどまる',
      shpRect: 'しかく',
      shpCircle: 'まる',
      shpBubble: 'ふきだし',
      shpLine: 'せん',
      objText: 'ぶんしょう枠',
      objWordArt: 'かざり文字',
      objImage: 'しゃしん',
      objShape: 'ずけい',
      editText: 'ぶんを直す',
      editWordArt: 'かざりを直す',
      editImage: '切りぬき・ぼかし',
      featherLabel: 'ぼかし',
      cornerRadius: 'かどの丸み',
      strokeWidthLabel: 'せんの太さ',
      tabFill: 'ぬり',
      tabStroke: 'せん',
      opacityLabel: 'こさ（とおめい）',
      customColorTitle: 'じゆうに色をえらぶ',
      colorLabel: '色',
      front: 'まえへ',
      back: 'うしろへ',
      duplicate: 'ふくせい',
      delete: '消す',
      // ステータスバー
      paperPortrait: 'A4 たて',
      paperLandscape: 'A4 よこ',
      rotatePaper: 'むき',
      snapOn: '吸着:ON',
      snapOff: '吸着:OFF',
      grid: '方眼',
      marginGuide: 'よはく',
      multiSelect: 'まとめ選択',
      multiCount: 'こ選択中',
      alignLabel: 'そろえる',
      alignLeft: '左',
      alignCenterX: '中央',
      alignRight: '右',
      alignTop: '上',
      alignCenterY: '上下中',
      alignBottom: '下',
      distLabel: '等かんかく',
      distH: 'よこ方向',
      distV: 'たて方向',
      group: 'グループ化',
      ungroup: '解除',
      frameImgAdd: '中に写真',
      frameImgEdit: '写真の位置',
      frameImgRemove: '写真を外す',
      frameModalTitle: '図形の中の写真をちょうせい',
      frameModalHint: '写真を<strong>ドラッグ</strong>して位置を動かせます。スライダーで拡大・縮小もできます。',
      frameZoomLabel: 'しゃしんの拡大',
      frameOpLabel: 'しゃしんのこさ',
      frameReset: '位置をもどす',
      frameChange: 'べつの写真',
      ctxEmpty: 'ついか・表示',
      ctxEditTitle: 'へんしゅう',
      ctxCut: '切りとり',
      ctxCopy: 'コピー',
      ctxPaste: 'はりつけ',
      ctxSelectAll: 'すべて選択',
      toastCopied: 'コピーしました',
      toastCut: '切りとりました',
      toastPasteDenied: 'Ctrl+V（⌘+V）ではりつけてください',
      tabText: '文字',
      tabColor: '色',
      tabColorBorder: '色・ワク',
      colorNone: 'なし',
      bgColorLabel: 'はいけいの色',
      boxBorderWLabel: 'ワクの太さ',
      boxBorderCLabel: 'ワクの色',
      marginWidthLabel: 'よはくの幅',
      zoomWidth: '幅',
      zoomFit: '全体',
      genkouTabEdit: '入力',
      genkouTabPreview: '用紙',
      genkouTitleLabel: 'だいめい（3マス下げ）',
      genkouAuthorLabel: '学年・なまえ（下ぞろえ）',
      genkouBodyLabel: '本文（よこ書きで入力 → たて書き用紙へ反映）',
      genkouSizeLabel: 'マス数',
      genkouColorLabel: 'せんの色',
      genkouFontLabel: 'しょたい',
      genkouColorGreen: 'みどり',
      genkouColorBrown: 'ちゃ',
      genkouColorGray: 'グレー',
      genkouKinsoku: '「、。っ」のぶら下げ',
      genkouAutoHeader: 'だいめい・なまえ自動配置',
      genkouPrintGrid: 'いんさつにマスを出す',
      genkouFromWord: 'ワープロから取込',
      genkouPageUnit: '枚目',
      wordDocStyleBtn: '文書しょ式',
      wordDocStyleTitle: '文書ぜんたいの書式',
      selStyleTitle: 'えらんだ所の書式',
      tblBarTitle: 'ひょう編集',
      tblAddCol: '＋右に列',
      tblAddRow: '＋下に行',
      tblDelCol: '列を消す',
      tblDelRow: '行を消す',
      tblDelTable: '表を消す',
      ctxFormatTitle: 'しょ式',
      ctxFmtSel: '字の間・行の間…',
      cardMakerBtn: 'カード作成',
      cardMakerTitle: 'ラベル・カード作成（○×○）',
      cardCopyRight: '右へコピー',
      cardCopyDown: '下へコピー',
      cardCopyAll: '全部へコピー',
      cardSettings: 'ワクの設定',
      cardClose: 'おわり',
      cardEditSingle: 'このカードを編集',
      cardBackToList: '一覧にもどる',
      cardFocusHint: '1枚を大きく編集中。おわったら「一覧にもどる」を押してね。',
      saveOk: '自動保存OK',
      saving: 'ほぞん中...',
      saveWarn: '容量注意',
      langBtnLabel: '標準',
      langBtnTitle: '漢字を使った標準表示に切り替える',
      // 枚数表示
      unitChar: '文字',
      unitPage: '枚',
      // モーダル・メニュー
      close: 'とじる',
      cancel: 'キャンセル',
      save: 'ほぞん',
      apply: 'てきよう',
      saveAndApply: 'ほぞんして反映',
      okGotIt: 'わかった！',
      fmTitle: 'ほぞん・よみこみ・しゅつりょく',
      fmPrintTitle: 'いんさつ / PDF',
      fmPrintDesc: 'A4サイズぴったりで出力',
      fmShareTitle: 'しゃしん（PNG）で共有',
      fmShareDesc: 'ロイロノート・写真アプリへ',
      fmDocxOutTitle: 'Word (.docx) でほぞん',
      fmDocxOutDesc: 'Word形式でダウンロード',
      fmDocxInTitle: 'Word (.docx) をよみこむ',
      fmDocxInDesc: 'ワープロに文章をとりこむ',
      fmJsonOutTitle: 'KANDデータ (.json) ほぞん',
      fmJsonOutDesc: 'あとでそのまま続きを編集',
      fmJsonInTitle: 'KANDデータ (.json) よみこむ',
      fmJsonInDesc: '保存したデータをひらく',
      fmTplTitle: 'ひながた（テンプレート）',
      fmTplDesc: '作文・レポート・新聞から開始',
      fmInstallTitle: 'アプリとしていれる',
      fmInstallDesc: 'ホーム画面から全画面でひらけます',
      fmCacheTitle: '最新ばんに更新',
      fmCacheDesc: 'キャッシュを消して読みなおす',
      fmLangTitle: 'ひょうき：かな多め',
      fmLangDesc: 'タップで「標準（漢字）」に切替',
      fmNote: '※ つくったデータや写真は、すべてこの端末の中だけで処理され、外には送られません。',
      tplTitle: 'ひながたをえらぶ',
      tplLead: 'えらぶと、今の文書をひながたで新しく作りなおします。',
      tplBlank: 'まっさらな紙からはじめる',
      tpl_essay_name: 'ふつうの作文',
      tpl_essay_desc: 'だいめい・なまえ・本文が入った、基本の作文シートです。',
      tpl_report_name: 'しゃしん付きレポート',
      tpl_report_desc: '調べたことを、見出しと表・写真で分かりやすくまとめます。',
      tpl_newspaper_name: 'かんたん新聞（DTP）',
      tpl_newspaper_desc: 'かざり文字の見出しと、たて書きの記事が並んだ新聞テンプレートです。',
      wordImgTitle: 'しゃしんの大きさ',
      wordImgDesc: 'えらんだしゃしんの大きさをかえたり、消したりできます。',
      imgSizeS: '小（35%）',
      imgSizeM: '中（65%）',
      imgSizeL: '大（100%）',
      textModalTitleV: 'たて書きのぶんを直す',
      textModalTitleH: 'よこ書きのぶんを直す',
      textModalHint: 'ここでは<strong>よこ書き</strong>で楽に入力できます。「ほぞんして反映」を押すと紙の上の向きに反映されます。',
      textLabel: '文章',
      dirLabel: 'むき',
      dirH: 'よこ書き',
      dirV: 'たて書き（新聞）',
      fontLabel: 'しょたい',
      fontNote: '※ つかう端末によって見え方がすこし変わります。',
      fontSizeLabel: 'もじの大きさ',
      letterSpacingLabel: 'もじの間',
      lineHeightLabel: '行の間',
      fontColorLabel: 'もじの色',
      borderCheck: 'てんせん枠',
      boldCheck: '太字',
      tcyCheck: '数字2けたを横ならび',
      waTitle: 'かざり文字をデザイン',
      waText: 'もじ',
      waFill1: 'ぬり色1',
      waFill2: 'ぬり色2（グラデ）',
      waStroke: 'フチの色',
      waDirH: 'よこ',
      waDirV: 'たて',
      waStrokeW: 'フチの太さ',
      waGrad: 'グラデーション',
      waShadow: 'かげをつける',
      imTitle: 'しゃしんの切りぬき・ぼかし',
      imClipLabel: '切りぬく形',
      imClipNone: 'しかく（そのまま）',
      imClipRounded: 'かどまる',
      imClipCircle: 'まる',
      imClipOval: 'だえん',
      imClipDiamond: 'ひしがた',
      imFeatherLabel: 'ふちのぼかし',
      imNote: '※ 印刷や画像共有のときも、自動でぼかしをきれいに焼きこみます。',
      iosFsTitle: '全画面（ぜんがめん）でつかう方法',
      infoTitle: '著作権・ライセンス情報',
      toastImgAdded: 'しゃしんを入れました',
      toastImgFail: 'しゃしんを入れられませんでした',
      toastTableAdded: 'ひょうを入れました',
      toastNeedText: '先に文を入力してね',
      toastSentDtp: 'DTPの紙に送りました！',
      toastPrinting: 'いんさつじゅんび中...',
      toastMakingPng: 'しゃしんをつくっています...',
      toastPngSaved: 'しゃしん(PNG)をほぞんしました',
      toastShared: 'きょうゆうしました',
      toastPngFail: 'しゃしんの出力に失敗しました',
      toastDocxSaved: 'Word (.docx) をほぞんしました',
      toastDocxFail: 'Word保存に失敗しました',
      toastDocxLoading: 'Wordファイルをよみこんでいます...',
      toastDocxLoaded: 'Wordファイルをよみこみました！',
      toastJsonSaved: 'KANDデータをほぞんしました',
      toastJsonLoaded: 'KANDデータをひらきました！',
      toastJsonFail: 'データをひらけませんでした',
      toastBlank: 'あたらしい紙にしました',
      toastOpened: 'をひらきました',
      toastLangChanged: 'ひょうきを「かな多め」にしました'
    }
  };

  KAND.t = function (key) {
    const lang = KAND.getLang();
    const d = KAND.DICT[lang] || KAND.DICT.standard;
    return (d[key] !== undefined) ? d[key] : (KAND.DICT.standard[key] || key);
  };

  // A4用紙サイズ (96dpi相当)
  KAND.PAPER = {
    portrait: { w: 794, h: 1123, css: '210mm 297mm' },
    landscape: { w: 1123, h: 794, css: '297mm 210mm' }
  };

  // フォント定義（案A: 端末標準フォント厳選6種 / 将来 source:'local-woff2' で案B追加可能）
  KAND.FONTS = [
    {
      id: 'gothic',
      name: 'ゴシック体',
      easyName: 'ゴシック（見やすい）',
      sample: 'あいう 漢 A',
      css: '"Hiragino Kaku Gothic ProN", "Hiragino Sans", "BIZ UDPGothic", "Yu Gothic UI", "Meiryo", "Noto Sans JP", sans-serif',
      weight: '500',
      source: 'system'
    },
    {
      id: 'mincho',
      name: '明朝体',
      easyName: 'みんちょう（新聞）',
      sample: 'あいう 漢 A',
      css: '"Hiragino Mincho ProN", "BIZ UDPMincho", "Yu Mincho", "MS PMincho", "Noto Serif JP", serif',
      weight: '500',
      source: 'system'
    },
    {
      id: 'rounded',
      name: '丸ゴシック',
      easyName: 'まるゴシック',
      sample: 'あいう 漢 A',
      css: '"Hiragino Maru Gothic ProN", "Tsukushi A Round Gothic", "HG丸ｺﾞｼｯｸM-PRO", "UD Digi Kyokasho N-R", "Meiryo UI", "Noto Sans JP", sans-serif',
      weight: '500',
      source: 'system'
    },
    {
      id: 'kyokasho',
      name: '教科書・手書き風',
      easyName: 'きょうかしょ風',
      sample: 'あいう 漢 A',
      css: '"Klee One", "Klee", "UD Digi Kyokasho NK-R", "UD Digi Kyokasho N-R", "Hannotate SC", "Hiragino Maru Gothic ProN", "Yu Mincho", serif',
      weight: '500',
      source: 'system'
    },
    {
      id: 'pop',
      name: '極太・ポップ風',
      easyName: 'ふとく・ポップ',
      sample: 'あいう 漢 A',
      css: '"HGP創英角ﾎﾟｯﾌﾟ体", "HG創英角ﾎﾟｯﾌﾟ体", "Hiragino Kaku Gothic StdN", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif',
      weight: '900',
      source: 'system'
    },
    {
      id: 'mono',
      name: '等幅・デジタル風',
      easyName: 'デジタル・等幅',
      sample: 'あいう 123 A',
      css: '"Osaka-Mono", "BIZ UDGothic", "MS Gothic", ui-monospace, "Cascadia Mono", Consolas, monospace',
      weight: '500',
      source: 'system'
    }
  ];

  KAND.getFontInfo = function (id) {
    return KAND.FONTS.find((f) => f.id === id) || KAND.FONTS[0];
  };

  KAND.fontName = function (f) {
    return KAND.getLang() === 'easy' ? f.easyName : f.name;
  };

  // サンプルカラーパレット（黒・赤・黄・青・緑・オレンジ・ピンク）
  KAND.SAMPLE_COLORS = [
    { name: '黒', easyName: 'くろ', hex: '#1e293b' },
    { name: '赤', easyName: 'あか', hex: '#dc2626' },
    { name: '黄', easyName: 'きいろ', hex: '#eab308' },
    { name: '青', easyName: 'あお', hex: '#2563eb' },
    { name: '緑', easyName: 'みどり', hex: '#16a34a' },
    { name: 'オレンジ', easyName: 'オレンジ', hex: '#f97316' },
    { name: 'ピンク', easyName: 'ピンク', hex: '#ec4899' }
  ];

  // 厳選カラーパレット（セレクト等用・白を含む）
  KAND.COLORS = KAND.SAMPLE_COLORS.concat([
    { name: '白', easyName: 'しろ', hex: '#ffffff' }
  ]);

  KAND.colorName = function (c) {
    return KAND.getLang() === 'easy' ? c.easyName : c.name;
  };

  KAND.paperLabel = function (ori) {
    return ori === 'landscape' ? KAND.t('paperLandscape') : KAND.t('paperPortrait');
  };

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

  // ワープロ文書全体の書式初期値
  KAND.createDefaultWordStyle = function () {
    return {
      fontFamily: 'mincho',
      fontSize: 16,
      lineHeight: 1.8,
      letterSpacing: 0
    };
  };

  // DTPカード・ラベル作成（○×○面付け）初期値
  KAND.createDefaultCardLayout = function () {
    return {
      enabled: false,
      cols: 2,
      rows: 5,
      gapMm: 0,
      marginMm: 10,
      showCutLines: true,
      printCutLines: true,
      bgPattern: { type: 'none', color: '#0284c7', opacity: 18, scale: 'md' },
      cellBgs: {}
    };
  };

  // 原稿用紙初期データ
  KAND.createDefaultGenkou = function () {
    return {
      title: 'わたしの作文',
      author: '○年○組　名前',
      body: '　ここに作文を入力すると、右の原稿用紙に自動で縦書きになって並びます。\n　「、」や「。」、「っ」「ゃ」「ゅ」「ょ」は、行の先頭に来ないように前のマスへぶら下げます。\n「楽しいね！」\n　と、みんなが笑顔になりました。',
      size: 400,
      gridColor: 'green',
      fontFamily: 'mincho',
      kinsoku: true,
      autoHeader: true,
      printGrid: true
    };
  };

  // 初期ドキュメント生成
  KAND.createEmptyDoc = function () {
    return {
      meta: {
        title: KAND.t('newDocTitle'),
        mode: 'word',
        paperSize: 'A4',
        orientation: 'portrait',
        version: KAND.APP_VERSION,
        updatedAt: new Date().toISOString()
      },
      wordHtml: '',
      wordDrawings: [],
      wordStyle: KAND.createDefaultWordStyle(),
      cardLayout: KAND.createDefaultCardLayout(),
      genkou: KAND.createDefaultGenkou(),
      objects: []
    };
  };

  // テンプレート定義
  KAND.TEMPLATES = [
    {
      id: 'essay',
      mode: 'word',
      orientation: 'portrait',
      title: 'わたしの作文',
      wordHtml:
        '<h1>ここに作文の題名を書く</h1>' +
        '<p style="text-align:right;">○年○組　名前：＿＿＿＿＿＿</p>' +
        '<p>　ここに、はじめに思ったことや、いつ・どこであったかを書きましょう。</p>' +
        '<h2>いちばん心に残ったこと</h2>' +
        '<p>　見たこと・聞いたこと・話したこと・そのとき思ったことを、くわしく書いてみましょう。</p>' +
        '<h2>まとめ</h2>' +
        '<p>　このことから分かったことや、これからやってみたいことを書きましょう。</p>',
      objects: []
    },
    {
      id: 'report',
      mode: 'word',
      orientation: 'portrait',
      title: '調べ学習レポート',
      wordHtml:
        '<h1>調べ学習レポート：テーマを書こう</h1>' +
        '<p style="text-align:right;">○年○組　名前：＿＿＿＿＿＿</p>' +
        '<h2>1. 調べたこと（目的）</h2>' +
        '<p>　何が気になって、調べることにしたのかを書きます。</p>' +
        '<h2>2. 分かったこと</h2>' +
        '<ul><li>分かったポイント 1</li><li>分かったポイント 2</li><li>分かったポイント 3</li></ul>' +
        '<table><tr><th>項目</th><th>内容</th></tr>' +
        '<tr><td>場所・時期</td><td>ここに入力</td></tr>' +
        '<tr><td>特徴</td><td>ここに入力</td></tr></table>' +
        '<h2>3. 写真・メモ</h2>' +
        '<p>　上の「写真」ボタンから画像を入れられます。</p>',
      objects: []
    },
    {
      id: 'newspaper',
      mode: 'dtp',
      orientation: 'portrait',
      title: 'かんたん新聞',
      wordHtml: '',
      objects: [
        {
          id: 'tpl_np_title',
          type: 'wordart',
          x: 40, y: 36, width: 714, height: 110, rotation: 0, zIndex: 10,
          data: {
            text: 'みんなの学校新聞',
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
            text: '第1号　2027年1月　発行：○年○組　編集チーム',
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
            text: '　今日は学校のみんなで大きな発見をしました。\n　この枠をダブルタップすると、横書きで快適に文章を編集できます。\n　紙面の上では自動で「縦書き」に表示されるので、本物の新聞のように仕上がります。',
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
            radius: 20,
            text: 'ここに写真を配置'
          }
        },
        {
          id: 'tpl_np_cap',
          type: 'text',
          x: 48, y: 478, width: 326, height: 64, rotation: 0, zIndex: 7,
          data: {
            text: '▲ 写真の説明を書くところ。「ツール」の「写真」から画像を追加できます。',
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
          data: { shape: 'rounded', fill: '#fefce8', stroke: '#d97706', strokeWidth: 3, radius: 18, text: '' }
        },
        {
          id: 'tpl_np_col2',
          type: 'text',
          x: 64, y: 700, width: 666, height: 340, rotation: 0, zIndex: 7,
          data: {
            text: '【みんなのインタビューコーナー】\n\n・Q：いちばん楽しかったことは？\n　A：ここに友達や先生の答えを書こう！\n\n・Q：次にやってみたいことは？\n　A：飾り文字を選んで、自分だけの色や縁取りをつけてみよう！\n\n★右上の「保存・出力」から、印刷や画像での共有（ロイロノートなど）ができます。',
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
