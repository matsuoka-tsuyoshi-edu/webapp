/**
 * 問題データ・割引道場データ・ライバル定義（全5名）
 */
(function (global) {
  'use strict';

  const INITIAL_BUDGET = 5000;
  const DOJO_SET_SIZE = 5;

  function calcFinalPrice(basePrice, steps) {
    let price = basePrice;
    if (!steps || steps.length === 0) return price;
    for (const s of steps) {
      if (s.type === 'percent_off') {
        price = Math.round(price * (100 - s.value) / 100);
      } else if (s.type === 'wari_off') {
        price = Math.round(price * (10 - s.value) / 10);
      } else if (s.type === 'decimal_off') {
        price = Math.round(price * (100 - Math.round(s.value * 100)) / 100);
      } else if (s.type === 'fixed_off') {
        price = Math.max(0, price - s.value);
      }
    }
    return price;
  }

  function getStepRatio(step) {
    if (step.type === 'percent_off') return (100 - step.value) / 100;
    if (step.type === 'wari_off') return (10 - step.value) / 10;
    if (step.type === 'decimal_off') return 1 - step.value;
    return null;
  }

  // 全5キャラクター
  const RIVALS = {
    obasama: {
      id: 'obasama',
      name: '勢い派のオバサマ',
      shortName: 'オバサマ',
      badge: 'シール大好き',
      desc: '大きな割引シールに目がない！',
      color: '#e76f51',
      strategy: 'normal',
      mistakeChance: 0.45,
      lines: {
        start: '特売シールをガンガン見つけるわよ！',
        winRound: 'オホホ！あたしの目にくるいなし！',
        loseRound: 'あらら〜！シールにつられちゃったわ！',
        kanteiWin: 'やったわ！大当たり〜！',
        kanteiLose: 'うわっ、定価を見落としちゃった！',
        resultWin: 'オホホ！まだまだあたしの勝ちね！',
        resultLose: 'やるわね〜！あなたこそ買い物名人！',
        draw: 'まぁ！ピタリ同じ残金だわ！'
      }
    },
    ojisama: {
      id: 'ojisama',
      name: '堅実派のオジサマ',
      shortName: 'オジサマ',
      badge: '1円単位の達人',
      desc: '落ち着いて実額で比べる堅実派。',
      color: '#2a6f97',
      strategy: 'normal',
      mistakeChance: 0.16,
      lines: {
        start: 'まず100%の基準を確かめよう。',
        winRound: '計算どおり。実額で見ればカンタンだ。',
        loseRound: 'むむっ…少し急ぎすぎたかな。',
        kanteiWin: 'ふむ、鑑定もバッチリだね。',
        kanteiLose: 'ぐぬぬ、一本取られたよ。',
        resultWin: 'ふむ、堅実な買い物の勝利だね。',
        resultLose: '素晴らしい計算力だ！完敗だよ。',
        draw: 'なんと同額か！いい勝負だった。'
      }
    },
    oneesan: {
      id: 'oneesan',
      name: '高級志向のおねえさん',
      shortName: 'おねえさん',
      badge: 'ブランド派',
      desc: '高い定価につられがち。たまに大当たり！',
      color: '#b56576',
      strategy: 'prefer_high_base',
      mistakeChance: 0.55,
      lines: {
        start: 'せっかくなら高級なほうにしましょ♪',
        winRound: '高級品がお得って最高ですわ〜♪',
        loseRound: 'ええっ…高いのが安いわけじゃなかったの？',
        kanteiWin: 'うふふ、目利きには自信がありますわ！',
        kanteiLose: 'あら…お値段のチェックが甘かったですわ。',
        resultWin: '優雅なお買い物の勝利ですわ♪',
        resultLose: 'お見事ね！次は負けないわよ〜！',
        draw: 'あら、センスが同じですわね♪'
      }
    },
    salaryman: {
      id: 'salaryman',
      name: 'よく考えないサラリーマン',
      shortName: 'サラリーマン',
      badge: '直感ダイブ',
      desc: '計算せず勢いで決めるうっかり派！',
      color: '#5c6b73',
      strategy: 'impulse',
      mistakeChance: 0.72,
      lines: {
        start: '時間ないんで、えいっ！直感でいきます！',
        winRound: 'おおっ！？勘がドンピシャ！ラッキー！',
        loseRound: 'あちゃ〜！またよく考えず買っちまった！',
        kanteiWin: '奇跡だ！上司にじまんしよう！',
        kanteiLose: 'うぅ…電卓たたくべきだった〜！',
        resultWin: 'まさかの勝利！？運も実力のうちです！',
        resultLose: 'ですよね〜…次はちゃんと計算します！',
        draw: '引き分け！今日はいい仕事した気分だ！'
      }
    },
    okochama: {
      id: 'okochama',
      name: 'はじめてのお使いのおこちゃま',
      shortName: 'おこちゃま',
      badge: '実は最強！',
      desc: 'テープ図でピッタリ最安を見抜く強敵！',
      color: '#f4a261',
      strategy: 'normal',
      mistakeChance: 0.04,
      lines: {
        start: 'おかあさんのため、やすいのえらぶよ！',
        winRound: 'えへへ！こっちのほうがやすかったよ！',
        loseRound: 'あうっ、ちょっとまちがえちゃった…',
        kanteiWin: 'わーい！ぴったんこ大せいかい！',
        kanteiLose: 'う〜ん、むずかしかったなぁ…',
        resultWin: 'やったー！1ばんとれたよ！えへへ！',
        resultLose: 'おにいちゃん・おねえちゃん、すごいなぁ！',
        draw: 'おなじだね！いっしょにうれしいな！'
      }
    }
  };

  // お買い物レース（やさしい1本構成・全7問：後半に二重割引が登場！）
  const RACE_EVENTS = [
    {
      type: 'race',
      category: 'basic_discount',
      itemName: '国産りんご 1袋',
      itemIcon: 'apple',
      story: 'まずは果物コーナー！どちらのお店が安いかな？',
      stores: [
        {
          id: 'A',
          name: 'A店（ひまわり青果）',
          basePrice: 1000,
          displayTag: '2割引！',
          displaySub: '定価 1,000円から',
          steps: [{ type: 'wari_off', value: 2, label: '2割引' }],
          hint: '1,000円の2割引 → のこりは8割（0.8倍）だよ。'
        },
        {
          id: 'B',
          name: 'B店（スマイルマート）',
          basePrice: 850,
          displayTag: 'ポッキリ 850円',
          displaySub: '割引なし',
          steps: [],
          hint: 'そのまま 850円 だよ。'
        }
      ],
      tip: '1,000 × 0.8 ＝ 800円。A店が50円お得！'
    },
    {
      type: 'race',
      category: 'basic_discount',
      itemName: '新鮮たまご＆牛乳',
      itemIcon: 'milk',
      story: '朝ごはんセット！割引シールをよく見よう。',
      stores: [
        {
          id: 'A',
          name: 'A店（ひまわり青果）',
          basePrice: 580,
          displayTag: 'ポッキリ 580円',
          displaySub: 'タイム特価',
          steps: [],
          hint: 'そのまま 580円 だよ。'
        },
        {
          id: 'B',
          name: 'B店（スマイルマート）',
          basePrice: 800,
          displayTag: '30%引き！',
          displaySub: '定価 800円から',
          steps: [{ type: 'percent_off', value: 30, label: '30%引き' }],
          hint: '800円の30%引き → のこり70%（0.7倍）だよ。'
        }
      ],
      tip: '800 × 0.7 ＝ 560円。B店が20円お得！'
    },
    {
      type: 'race',
      category: 'basic_discount',
      itemName: 'こだわりパンセット',
      itemIcon: 'bread',
      story: '25%引きと1割引の対決！計算してみると…？',
      stores: [
        {
          id: 'A',
          name: 'A店（ひまわりパン）',
          basePrice: 600,
          displayTag: '25%引き！',
          displaySub: '定価 600円から',
          steps: [{ type: 'percent_off', value: 25, label: '25%引き' }],
          hint: '600円の25%は150円（4分の1）。600 − 150 だよ！'
        },
        {
          id: 'B',
          name: 'B店（スマイルマート）',
          basePrice: 500,
          displayTag: '1割引！',
          displaySub: '定価 500円から',
          steps: [{ type: 'wari_off', value: 1, label: '1割引' }],
          hint: '500円の1割引は 500 × 0.9 だよ。'
        }
      ],
      tip: 'どちらもピッタリ 450円！同じ値段だったね！'
    },
    {
      type: 'kantei',
      category: 'different_base',
      title: 'お買い物鑑定団！',
      itemName: '国産お米 2kg',
      itemIcon: 'rice',
      bonus: 150,
      story: '定価も割引もバラバラ！本当に一番安いのはどれ？',
      options: [
        {
          id: '1',
          label: '① 特選お米',
          basePrice: 1500,
          displayTag: '30%引き！',
          displaySub: '定価 1,500円から',
          steps: [{ type: 'percent_off', value: 30, label: '30%引き' }],
          hint: '1,500 × 0.7 ＝ 1,050円 だよ。'
        },
        {
          id: '2',
          label: '② ふっくら米',
          basePrice: 1200,
          displayTag: '10%引き',
          displaySub: '定価 1,200円から',
          steps: [{ type: 'percent_off', value: 10, label: '10%引き' }],
          hint: '1,200 × 0.9 ＝ 1,080円 だよ。'
        },
        {
          id: '3',
          label: '③ お買い得米',
          basePrice: 1000,
          displayTag: 'ポッキリ 1,000円',
          displaySub: '割引なし',
          steps: [],
          hint: 'そのまま 1,000円 だよ。'
        }
      ],
      tip: '30%引きでも①は1,050円。③の1,000円がいちばん安い！'
    },
    {
      type: 'race',
      category: 'basic_discount',
      itemName: '週末のぶた肉パック',
      itemIcon: 'meat',
      story: '10円の差までしっかり見極めよう！',
      stores: [
        {
          id: 'A',
          name: 'A店（ひまわり精肉）',
          basePrice: 1000,
          displayTag: '15%引き！',
          displaySub: '定価 1,000円から',
          steps: [{ type: 'percent_off', value: 15, label: '15%引き' }],
          hint: '1,000 × 0.85 ＝ 850円 だよ。'
        },
        {
          id: 'B',
          name: 'B店（スマイルマート）',
          basePrice: 1200,
          displayTag: '3割引！',
          displaySub: '定価 1,200円から',
          steps: [{ type: 'wari_off', value: 3, label: '3割引' }],
          hint: '1,200 × 0.7 ＝ 840円 だよ。'
        }
      ],
      tip: 'A店は850円、B店は840円。B店が10円お得！'
    },
    {
      type: 'race',
      category: 'double_discount',
      itemName: '国産牛こま肉パック',
      itemIcon: 'meat',
      story: '後半戦！「2割引から、さらに1割引」の二重割引だ！',
      stores: [
        {
          id: 'A',
          name: 'A店（名店スーパー）',
          basePrice: 1000,
          displayTag: '2割引 → さらに1割引！',
          displaySub: '定価 1,000円から',
          steps: [
            { type: 'wari_off', value: 2, label: '2割引' },
            { type: 'wari_off', value: 1, label: 'さらに1割引' }
          ],
          hint: 'まず 1,000×0.8＝800円。つぎに 800×0.9 を計算しよう！'
        },
        {
          id: 'B',
          name: 'B店（お得ストア）',
          basePrice: 1000,
          displayTag: '3割引！',
          displaySub: '定価 1,000円から',
          steps: [{ type: 'wari_off', value: 3, label: '3割引' }],
          hint: '1,000 × 0.7 ＝ 700円 だよ。'
        }
      ],
      tip: '二重割引は720円！3割引の700円の方が20円お得！'
    },
    {
      type: 'race',
      category: 'double_discount',
      itemName: 'フルーツ盛り合わせ',
      itemIcon: 'strawberry',
      story: 'いよいよラスト！二重割引を見抜いてゴールしよう！',
      stores: [
        {
          id: 'A',
          name: 'A店（名店スーパー）',
          basePrice: 1200,
          displayTag: '25%引き → さらに20%引き！',
          displaySub: '定価 1,200円から',
          steps: [
            { type: 'percent_off', value: 25, label: '25%引き' },
            { type: 'percent_off', value: 20, label: 'さらに20%引き' }
          ],
          hint: 'まず 1,200×0.75＝900円。つぎに 900×0.8 だよ！'
        },
        {
          id: 'B',
          name: 'B店（お得ストア）',
          basePrice: 750,
          displayTag: 'ポッキリ 750円',
          displaySub: '特別価格',
          steps: [],
          hint: 'そのまま 750円 だよ。'
        }
      ],
      tip: '1,200 × 0.75 × 0.8 ＝ 720円。A店が30円お得！'
    }
  ];

  // 正解金額を事前計算
  RACE_EVENTS.forEach((ev) => {
    if (ev.type === 'race') {
      ev.stores.forEach((st) => {
        st.finalPrice = calcFinalPrice(st.basePrice, st.steps);
      });
      ev.minPrice = Math.min(...ev.stores.map((s) => s.finalPrice));
      ev.maxPrice = Math.max(...ev.stores.map((s) => s.finalPrice));
      ev.maxBasePrice = Math.max(...ev.stores.map((s) => s.basePrice));
    } else if (ev.type === 'kantei') {
      ev.options.forEach((opt) => {
        opt.finalPrice = calcFinalPrice(opt.basePrice, opt.steps);
      });
      ev.minPrice = Math.min(...ev.options.map((o) => o.finalPrice));
    }
  });

  // 割引道場（テーマ選択・5題セット）
  const DOJO_MODES = [
    { id: 'percent', name: '％引き', desc: '20%引き・35%引きなど', accent: '#2a9d8f' },
    { id: 'wari', name: '割引き', desc: '3割引・2割5分引きなど', accent: '#f4a261' },
    { id: 'double', name: '二重割引', desc: '2割引→さらに1割引など', accent: '#e63946' },
    { id: 'mix', name: 'ミックス', desc: '全部からランダム5題！', accent: '#2a6f97' }
  ];

  const DOJO_POOL = {
    percent: [
      { basePrice: 500, displayTag: '20%引き', steps: [{ type: 'percent_off', value: 20, label: '20%引き' }], itemIcon: 'apple', tip: '500 × 0.8 ＝ 400円（500 − 100）' },
      { basePrice: 800, displayTag: '25%引き', steps: [{ type: 'percent_off', value: 25, label: '25%引き' }], itemIcon: 'milk', tip: '800 × 0.75 ＝ 600円（4分の1の200円を引く）' },
      { basePrice: 1200, displayTag: '30%引き', steps: [{ type: 'percent_off', value: 30, label: '30%引き' }], itemIcon: 'meat', tip: '1,200 × 0.7 ＝ 840円（1,200 − 360）' },
      { basePrice: 600, displayTag: '15%引き', steps: [{ type: 'percent_off', value: 15, label: '15%引き' }], itemIcon: 'bread', tip: '600 × 0.85 ＝ 510円（600 − 90）' },
      { basePrice: 1000, displayTag: '35%引き', steps: [{ type: 'percent_off', value: 35, label: '35%引き' }], itemIcon: 'fish', tip: '1,000 × 0.65 ＝ 650円' },
      { basePrice: 400, displayTag: '40%引き', steps: [{ type: 'percent_off', value: 40, label: '40%引き' }], itemIcon: 'orange', tip: '400 × 0.6 ＝ 240円' },
      { basePrice: 2000, displayTag: '25%引き', steps: [{ type: 'percent_off', value: 25, label: '25%引き' }], itemIcon: 'cake', tip: '2,000 × 0.75 ＝ 1,500円' },
      { basePrice: 1500, displayTag: '20%引き', steps: [{ type: 'percent_off', value: 20, label: '20%引き' }], itemIcon: 'rice', tip: '1,500 × 0.8 ＝ 1,200円' }
    ],
    wari: [
      { basePrice: 500, displayTag: '3割引', steps: [{ type: 'wari_off', value: 3, label: '3割引' }], itemIcon: 'bread', tip: '500 × 0.7 ＝ 350円' },
      { basePrice: 1000, displayTag: '2割引', steps: [{ type: 'wari_off', value: 2, label: '2割引' }], itemIcon: 'apple', tip: '1,000 × 0.8 ＝ 800円' },
      { basePrice: 800, displayTag: '1割引', steps: [{ type: 'wari_off', value: 1, label: '1割引' }], itemIcon: 'veggies', tip: '800 × 0.9 ＝ 720円' },
      { basePrice: 600, displayTag: '5割引', steps: [{ type: 'wari_off', value: 5, label: '5割引' }], itemIcon: 'strawberry', tip: '5割引はちょうど半分！600 ÷ 2 ＝ 300円' },
      { basePrice: 1200, displayTag: '4割引', steps: [{ type: 'wari_off', value: 4, label: '4割引' }], itemIcon: 'meat', tip: '1,200 × 0.6 ＝ 720円' },
      { basePrice: 400, displayTag: '2割5分引き', steps: [{ type: 'wari_off', value: 2.5, label: '2割5分引き' }], itemIcon: 'tea', tip: '400 × 0.75 ＝ 300円' },
      { basePrice: 1000, displayTag: '1割5分引き', steps: [{ type: 'wari_off', value: 1.5, label: '1割5分引き' }], itemIcon: 'fish', tip: '1,000 × 0.85 ＝ 850円' },
      { basePrice: 1500, displayTag: '2割引', steps: [{ type: 'wari_off', value: 2, label: '2割引' }], itemIcon: 'rice', tip: '1,500 × 0.8 ＝ 1,200円' }
    ],
    double: [
      { basePrice: 1000, displayTag: '2割引 → さらに1割引', steps: [{ type: 'wari_off', value: 2, label: '2割引' }, { type: 'wari_off', value: 1, label: 'さらに1割引' }], itemIcon: 'meat', tip: '1,000×0.8＝800 → 800×0.9＝720円' },
      { basePrice: 1200, displayTag: '25%引き → さらに20%引き', steps: [{ type: 'percent_off', value: 25, label: '25%引き' }, { type: 'percent_off', value: 20, label: 'さらに20%引き' }], itemIcon: 'strawberry', tip: '1,200×0.75＝900 → 900×0.8＝720円' },
      { basePrice: 1000, displayTag: '1割引 → さらに2割引', steps: [{ type: 'wari_off', value: 1, label: '1割引' }, { type: 'wari_off', value: 2, label: 'さらに2割引' }], itemIcon: 'apple', tip: '1,000×0.9＝900 → 900×0.8＝720円' },
      { basePrice: 500, displayTag: '2割引 → さらに2割引', steps: [{ type: 'wari_off', value: 2, label: '2割引' }, { type: 'wari_off', value: 2, label: 'さらに2割引' }], itemIcon: 'bread', tip: '500×0.8＝400 → 400×0.8＝320円' },
      { basePrice: 1500, displayTag: '2割引 → さらに2割引', steps: [{ type: 'wari_off', value: 2, label: '2割引' }, { type: 'wari_off', value: 2, label: 'さらに2割引' }], itemIcon: 'cake', tip: '1,500×0.8＝1,200 → 1,200×0.8＝960円' },
      { basePrice: 2000, displayTag: '3割引 → さらに1割引', steps: [{ type: 'wari_off', value: 3, label: '3割引' }, { type: 'wari_off', value: 1, label: 'さらに1割引' }], itemIcon: 'rice', tip: '2,000×0.7＝1,400 → 1,400×0.9＝1,260円' },
      { basePrice: 1000, displayTag: '20%引き → さらに50%引き', steps: [{ type: 'percent_off', value: 20, label: '20%引き' }, { type: 'percent_off', value: 50, label: 'さらに50%引き' }], itemIcon: 'orange', tip: '1,000×0.8＝800 → 半分で400円！' }
    ]
  };

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildDojoSet(modeId) {
    let source = [];
    if (modeId === 'mix') {
      source = [].concat(DOJO_POOL.percent, DOJO_POOL.wari, DOJO_POOL.double);
    } else {
      source = DOJO_POOL[modeId] || DOJO_POOL.percent;
    }
    return shuffle(source).slice(0, DOJO_SET_SIZE).map((q) => ({
      ...q,
      finalPrice: calcFinalPrice(q.basePrice, q.steps)
    }));
  }

  global.GameData = {
    INITIAL_BUDGET,
    DOJO_SET_SIZE,
    RIVALS,
    RACE_EVENTS,
    DOJO_MODES,
    buildDojoSet,
    calcFinalPrice,
    getStepRatio
  };
})(window);
