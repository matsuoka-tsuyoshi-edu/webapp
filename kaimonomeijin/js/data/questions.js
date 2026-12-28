/**
 * 問題データ・割引道場データ・日豊本線駅名プール・シャッフル性格定義
 */
(function (global) {
  'use strict';

  const INITIAL_BUDGET = 5000;
  const RACE_SET_SIZE = 3;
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

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 日豊本線の駅名プール（大分県・佐伯市〜延岡エリア中心）
  const NIPPO_STATIONS = [
    { name: '佐伯', kana: 'さいき' },
    { name: '上岡', kana: 'かみおか' },
    { name: '直見', kana: 'なおみ' },
    { name: '直川', kana: 'なおかわ' },
    { name: '重岡', kana: 'しげおか' },
    { name: '宗太郎', kana: 'そうたろう' },
    { name: '海崎', kana: 'かいざき' },
    { name: '狩生', kana: 'かりう' },
    { name: '浅海井', kana: 'あざむい' },
    { name: '日代', kana: 'ひしろ' },
    { name: '津久見', kana: 'つくみ' },
    { name: '臼杵', kana: 'うすき' },
    { name: '上臼杵', kana: 'かみうすき' },
    { name: '熊崎', kana: 'くまさき' },
    { name: '佐志生', kana: 'さしう' },
    { name: '幸崎', kana: 'こうざき' },
    { name: '坂ノ市', kana: 'さかのいち' },
    { name: '大在', kana: 'おおざい' },
    { name: '鶴崎', kana: 'つるさき' },
    { name: '高城', kana: 'たかじょう' },
    { name: '牧', kana: 'まき' },
    { name: '大分', kana: 'おおいた' },
    { name: '西大分', kana: 'にしおおいた' },
    { name: '東別府', kana: 'ひがしべっぷ' },
    { name: '別府', kana: 'べっぷ' },
    { name: '亀川', kana: 'かめがわ' },
    { name: '日出', kana: 'ひじ' },
    { name: '杵築', kana: 'きつき' },
    { name: '宇佐', kana: 'うさ' },
    { name: '中津', kana: 'なかつ' },
    { name: '延岡', kana: 'のべおか' }
  ];

  // 見た目アバター5種（画面上は見た目の名前を出さない。口癖・語尾のみ固有）
  const AVATAR_IDS = ['obasama', 'ojisama', 'oneesan', 'salaryman', 'okochama'];

  // 性格（買い物のクセ・AIの強さ）5種（毎回シャッフルして最初からオープン表示）
  const PERSONALITIES = {
    sticker: {
      id: 'sticker',
      badge: 'シール大好き',
      desc: '大きな割引シールに目がない！',
      color: '#e76f51',
      strategy: 'normal',
      mistakeChance: 0.45
    },
    steady: {
      id: 'steady',
      badge: '1円単位の達人',
      desc: '落ち着いて実額で比べる堅実派。',
      color: '#2a6f97',
      strategy: 'normal',
      mistakeChance: 0.16
    },
    brand: {
      id: 'brand',
      badge: 'ブランド派',
      desc: '高い定価につられがち。たまに大当たり！',
      color: '#b56576',
      strategy: 'prefer_high_base',
      mistakeChance: 0.55
    },
    impulse: {
      id: 'impulse',
      badge: '直感ダイブ',
      desc: 'あまり考えず勢いで決めちゃう派！',
      color: '#5c6b73',
      strategy: 'impulse',
      mistakeChance: 0.72
    },
    master: {
      id: 'master',
      badge: '実は最強！',
      desc: 'テープ図でピッタリ最安を見抜く！',
      color: '#d97706',
      strategy: 'normal',
      mistakeChance: 0.04
    }
  };
  const PERSONALITY_IDS = Object.keys(PERSONALITIES);

  // 口癖（アバター固有）× 性格（シャッフル）のセリフ生成
  const VOICE_STYLE = {
    obasama: {
      start: {
        sticker: '特売シールをガンガン見つけるわよ！',
        steady: '今日は1円単位でしっかり比べるわよ！',
        brand: 'せっかくなら高級なほうを選ぶわよ♪',
        impulse: '時間ないから、えいっ！直感でいくわよ！',
        master: 'テープ図でバッチリ最安を見抜くわよ！'
      },
      winRound: {
        sticker: 'オホホ！あたしの目にくるいなし！',
        steady: '計算どおりよ！実額で見ればカンタン！',
        brand: '高級品がお得なんて最高だわ〜！',
        impulse: 'オホホ！勘がドンピシャだったわ！',
        master: 'ほらね！最安はバッチリお見通しよ！'
      },
      loseRound: {
        sticker: 'あらら〜！シールにつられちゃったわ！',
        steady: 'むむっ…少し急ぎすぎちゃったわ！',
        brand: 'あらやだ、高いのが安いわけじゃないのね！',
        impulse: 'あちゃ〜！よく考えず買っちゃったわ！',
        master: 'まぁ！めずらしく計算ミスしちゃったわ！'
      },
      kanteiWin: 'やったわ！大当たりよ〜！',
      kanteiLose: 'うわっ、定価を見落としちゃったわ！',
      resultWin: 'オホホ！今日はあたしの勝ちね！',
      resultLose: 'やるわね〜！あなたこそ買い物名人だわ！'
    },
    ojisama: {
      start: {
        sticker: 'ふむ、大きい割引シールを探すとしよう。',
        steady: 'まず100%の基準を確かめるとしよう。',
        brand: 'せっかくだ、いい品を選びたいものだね。',
        impulse: 'よし、今日は勘を信じてみるかな。',
        master: 'テープ図を使えば、迷わず最安がわかるね。'
      },
      winRound: {
        sticker: 'ふむ、シールにねらいをつけた甲斐があった！',
        steady: '計算どおり。実額で見ればカンタンだね。',
        brand: 'おっ、いい品が安く買えて大満足だね。',
        impulse: 'おおっ、直感が冴えているじゃないか！',
        master: 'やはり最安。計算どおりの買い物だね。'
      },
      loseRound: {
        sticker: 'おっと、シールにつられてしまったよ。',
        steady: 'むむっ…少し急ぎすぎたかな。',
        brand: 'うむ、定価が高いだけではお得でないな。',
        impulse: 'あちゃー、ちゃんと計算すべきだったね。',
        master: 'おっと、珍しくうっかりしてしまったよ。'
      },
      kanteiWin: 'ふむ、鑑定もバッチリだね。',
      kanteiLose: 'ぐぬぬ、一本取られたよ。',
      resultWin: 'ふむ、今日は私の勝利のようだね。',
      resultLose: '素晴らしい計算力だ！完敗だよ。'
    },
    oneesan: {
      start: {
        sticker: '大きな割引シール、見逃さないですわ♪',
        steady: '1円単位でスマートに比べますわ♪',
        brand: 'せっかくなら高級なほうにしましょ♪',
        impulse: '今日は直感におまかせですわ♪',
        master: 'テープ図で完璧にお得を見抜きますわ♪'
      },
      winRound: {
        sticker: 'うふふ、シール選び大成功ですわ♪',
        steady: 'エレガントに計算どおりですわ♪',
        brand: '高級品がお得って最高ですわ〜♪',
        impulse: 'うふふ、勘が冴えていますわ〜♪',
        master: 'おほほ、最安なんて余裕ですわ♪'
      },
      loseRound: {
        sticker: 'あら…割引シールにつられましたわ！',
        steady: 'あら…今回は少し急いでしまいましたわ。',
        brand: 'ええっ…高いのが安いわけじゃないの？',
        impulse: 'あちゃ…よく考えず買っちゃいましたわ！',
        master: 'あらやだ、珍しいミスですわ…！'
      },
      kanteiWin: 'うふふ、目利きには自信がありますわ！',
      kanteiLose: 'あら…お値段のチェックが甘かったですわ。',
      resultWin: '優雅なお買い物の勝利ですわ♪',
      resultLose: 'お見事ね！次は負けないわよ〜！'
    },
    salaryman: {
      start: {
        sticker: 'デカい割引シール、ねらっていきます！',
        steady: '1円単位でキッチリ計算します！',
        brand: 'せっかくなので高級品でいきます！',
        impulse: '時間ないんで、えいっ！直感でいきます！',
        master: 'テープ図で完璧に最安を取ります！'
      },
      winRound: {
        sticker: 'よっしゃ！シールねらい的中です！',
        steady: '計算どおり！バッチリです！',
        brand: 'おおっ、いい品がお得に買えました！',
        impulse: 'おおっ！？勘がドンピシャ！ラッキー！',
        master: '完璧！最安をピタリ当てました！'
      },
      loseRound: {
        sticker: 'あちゃ〜、シールにつられました…！',
        steady: 'むむっ、確認不足でした…！',
        brand: 'うぅ…定価が高いのにだまされた〜！',
        impulse: 'あちゃ〜！よく考えず買っちまった！',
        master: 'うそっ！？たまにはミスしますね…！'
      },
      kanteiWin: 'やった！上司にじまんしよう！',
      kanteiLose: 'うぅ…電卓たたくべきだった〜！',
      resultWin: 'よっしゃー！勝利ゲットです！',
      resultLose: 'お見事です…次はちゃんと計算します！'
    },
    okochama: {
      start: {
        sticker: 'おおきいシール、みつけるよ！',
        steady: '1えんずつ、ちゃんとくらべるよ！',
        brand: 'たかそうな、いいのがほしいな！',
        impulse: 'えいっ、ちょっかんで いくよ！',
        master: 'テープ図で やすいのえらぶよ！'
      },
      winRound: {
        sticker: 'わーい！シールえらび あたったよ！',
        steady: 'えへへ！けいさんどおり だったよ！',
        brand: 'やったー！いいのが やすかったよ！',
        impulse: 'わーい！かんが あたったよ！',
        master: 'えへへ！こっちが やすかったよ！'
      },
      loseRound: {
        sticker: 'あうっ、シールにつられちゃった…',
        steady: 'う〜ん、ちょっと急いじゃった…',
        brand: 'ええっ、たかいほうが やすくないの？',
        impulse: 'あうっ、よくかんがえなかったよ…',
        master: 'あうっ、ちょっとまちがえちゃった…'
      },
      kanteiWin: 'わーい！ぴったんこ大せいかい！',
      kanteiLose: 'う〜ん、むずかしかったなぁ…',
      resultWin: 'やったー！1ばんとれたよ！えへへ！',
      resultLose: 'すごいなぁ！つぎはがんばるよ！'
    }
  };

  function getLine(avatarId, personalityId, kind) {
    const style = VOICE_STYLE[avatarId] || VOICE_STYLE.obasama;
    const entry = style[kind];
    if (!entry) return '';
    if (typeof entry === 'string') return entry;
    return entry[personalityId] || entry.steady || '';
  }

  /**
   * 見た目5人 × 日豊本線駅名5つ × 性格5種 をシャッフルしたメンバーリストを生成
   */
  function generateRoster() {
    const pickedStations = shuffle(NIPPO_STATIONS).slice(0, AVATAR_IDS.length);
    const pickedPersonalities = shuffle(PERSONALITY_IDS);
    return AVATAR_IDS.map((avatarId, idx) => {
      const st = pickedStations[idx];
      const p = PERSONALITIES[pickedPersonalities[idx]];
      return {
        id: 'r' + idx,
        avatarId,
        stationName: st.name,
        kana: st.kana,
        shortName: st.name + 'さん',
        name: st.name + 'さん',
        personalityId: p.id,
        badge: p.badge,
        desc: p.desc,
        color: p.color,
        strategy: p.strategy,
        mistakeChance: p.mistakeChance
      };
    });
  }

  // お買い物レース問題プール（7問から毎回ランダムで3問出題！）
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
      story: '25%引きと2割引の対決！10円の差を見抜こう！',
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
          basePrice: 550,
          displayTag: '2割引！',
          displaySub: '定価 550円から',
          steps: [{ type: 'wari_off', value: 2, label: '2割引' }],
          hint: '550円の2割引は 550 × 0.8 だよ。'
        }
      ],
      tip: 'A店は450円、B店は440円。B店が10円お得！'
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

  function buildRaceSet() {
    return shuffle(RACE_EVENTS).slice(0, RACE_SET_SIZE);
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
    RACE_SET_SIZE,
    DOJO_SET_SIZE,
    NIPPO_STATIONS,
    PERSONALITIES,
    AVATAR_IDS,
    getLine,
    generateRoster,
    RACE_EVENTS,
    buildRaceSet,
    DOJO_MODES,
    buildDojoSet,
    calcFinalPrice,
    getStepRatio
  };
})(window);
