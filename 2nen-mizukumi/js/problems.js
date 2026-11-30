/**
 * problems.js
 * 小学校2年生向けプログラミング問題データ定義
 * 新しい問題やテーマも、このデータ構造に1ブロック追加するだけで拡張できる。
 */
(function (global) {
  "use strict";

  var CARDS_LIB = {
    n1: { id: "n1", kind: "number", value: 1, label: "1", html: "1" },
    n2: { id: "n2", kind: "number", value: 2, label: "2", html: "2" },
    n3: { id: "n3", kind: "number", value: 3, label: "3", html: "3" },
    n4: { id: "n4", kind: "number", value: 4, label: "4", html: "4" },
    n5: { id: "n5", kind: "number", value: 5, label: "5", html: "5" },

    repeat: {
      id: "repeat",
      kind: "control",
      value: "repeat",
      label: "くりかえす。",
      html: "くりかえす。"
    },

    cup1L: {
      id: "cup1L",
      kind: "tool",
      value: 10, // dL単位
      theme: "water",
      label: "1Lます",
      html: "1Lます"
    },
    cup5dL: {
      id: "cup5dL",
      kind: "tool",
      value: 5, // dL単位
      theme: "water",
      label: "5dLます",
      html: "5dLます"
    },
    cup1dL: {
      id: "cup1dL",
      kind: "tool",
      value: 1, // dL単位
      theme: "water",
      label: "1dLます",
      html: "1dLます"
    },

    scoopWater: {
      id: "scoopWater",
      kind: "action",
      value: "take",
      theme: "water",
      label: "水を くむ。",
      html: "<ruby>水<rt>みず</rt></ruby>を くむ。"
    },
    pourWater: {
      id: "pourWater",
      kind: "action",
      value: "put",
      theme: "water",
      label: "水を 入れる。",
      html: "<ruby>水<rt>みず</rt></ruby>を <ruby>入<rt>い</rt></ruby>れる。"
    },

    pick1: {
      id: "pick1",
      kind: "tool",
      value: 1,
      theme: "mushroom",
      label: "1こずつ",
      html: "1こずつ"
    },
    pick2: {
      id: "pick2",
      kind: "tool",
      value: 2,
      theme: "mushroom",
      label: "2こずつ",
      html: "2こずつ"
    },
    takeMushroom: {
      id: "takeMushroom",
      kind: "action",
      value: "take",
      theme: "mushroom",
      label: "きのこを とる。",
      html: "きのこを とる。"
    },
    putMushroom: {
      id: "putMushroom",
      kind: "action",
      value: "put",
      theme: "mushroom",
      label: "きのこを 入れる。",
      html: "きのこを <ruby>入<rt>い</rt></ruby>れる。"
    }
  };

  /**
   * 水のかさ(dL)を「○L△dL」表記に変換する
   */
  function formatWater(dl) {
    if (dl <= 0) return "0dL";
    var l = Math.floor(dl / 10);
    var rem = dl % 10;
    if (l > 0 && rem > 0) return l + "L" + rem + "dL";
    if (l > 0) return l + "L";
    return rem + "dL";
  }

  function formatAmount(theme, amount) {
    if (theme === "mushroom") {
      return amount + "こ";
    }
    return formatWater(amount);
  }

  var WATER_SAMPLE_4L = {
    theme: "water",
    targetTotal: 40,
    maxScale: 50,
    subtitle: "おてほん：バケツから <ruby>金魚<rt>きんぎょ</rt></ruby>ばちに 4Lの <ruby>水<rt>みず</rt></ruby>を うつす",
    clearSubMessage: "おてほんの とおり 4L うつせたね！ こんどは もんだいに チャレンジしよう！",
    repeatCount: CARDS_LIB.n4,
    repeatAction: CARDS_LIB.repeat,
    sourcePrefix: "バケツから",
    tool: CARDS_LIB.cup1L,
    toolSuffix: "で",
    step1Action: CARDS_LIB.scoopWater,
    targetPrefix: "<ruby>金魚<rt>きんぎょ</rt></ruby>ばちに",
    step2Action: CARDS_LIB.pourWater
  };

  var MUSHROOM_SAMPLE_3 = {
    theme: "mushroom",
    targetTotal: 3,
    maxScale: 5,
    subtitle: "おてほん：もりから かごに 3この きのこを いれる",
    clearSubMessage: "おてほんの とおり 3こ あつまったね！ こんどは もんだいに チャレンジしよう！",
    repeatCount: CARDS_LIB.n3,
    repeatAction: CARDS_LIB.repeat,
    sourcePrefix: "もりから",
    tool: CARDS_LIB.pick1,
    toolSuffix: "えらんで",
    step1Action: CARDS_LIB.takeMushroom,
    targetPrefix: "かごに",
    step2Action: CARDS_LIB.putMushroom
  };

  var MUSHROOM_LABELS = {
    sourcePrefix: "もりから",
    toolPlaceholder: "どうやって？",
    toolSuffix: "えらんで",
    targetPrefix: "かごに"
  };

  var PROBLEMS = [
    {
      id: "water-textbook-5dl",
      number: 1,
      theme: "water",
      title: "のこり 5dL を うつそう！",
      tag: "きょうかしょ",
      tagColor: "blue",
      goalText: "5dL",
      missionHtml:
        "ロボくんに <ruby>金魚<rt>きんぎょ</rt></ruby>ばちへ <strong>4L5dL</strong> うつして もらうよ。<br>" +
        "4L は おてほんの とおりに うつしたから、<strong>のこりの 5dL</strong> を うつす めいれい書を つくろう！",
      sample: WATER_SAMPLE_4L,
      sampleNote: "これは 1Lますで 4かい（4L） うつす おてほんだよ。",
      flowchartLabels: {
        sourcePrefix: "バケツから",
        toolSuffix: "で",
        targetPrefix: "<ruby>金魚<rt>きんぎょ</rt></ruby>ばちに"
      },
      startAmount: 0,
      targetTotal: 5,
      maxScale: 6,
      unitMode: "dL",
      clearSubMessage: "まえの 4L と あわせて 4L5dL が かんせい したよ！",
      cards: [
        CARDS_LIB.scoopWater,
        CARDS_LIB.pourWater,
        CARDS_LIB.repeat,
        CARDS_LIB.cup1L,
        CARDS_LIB.cup1dL,
        CARDS_LIB.n1,
        CARDS_LIB.n2,
        CARDS_LIB.n3,
        CARDS_LIB.n4,
        CARDS_LIB.n5
      ],
      initialSlots: null,
      hintHtml:
        "<p><strong>① なにを つかう？</strong><br>5dL を うつすから、小さい <strong>「1dLます」</strong> を えらぼう！</p>" +
        "<p><strong>② なんかい くりかえす？</strong><br>1dLます で 5dL に するには、<strong>「5」回「くりかえす。」</strong> だよ！</p>"
    },
    {
      id: "water-tweak-3l",
      number: 2,
      theme: "water",
      title: "3L に へんしんさせよう！",
      tag: "少しかえてみよう",
      tagColor: "orange",
      goalText: "3L",
      missionHtml:
        "いま、おてほんと おなじ <strong>4L</strong> の めいれい書が はいっているよ。<br>" +
        "カードを <strong>1つだけ</strong> いれかえて、<strong>3L</strong> の <ruby>水<rt>みず</rt></ruby>を うつす プログラムに かえてみよう！",
      sample: WATER_SAMPLE_4L,
      sampleNote: "すうじの カードを 1つ かえるだけで 3L に なるよ！",
      flowchartLabels: {
        sourcePrefix: "バケツから",
        toolSuffix: "で",
        targetPrefix: "<ruby>金魚<rt>きんぎょ</rt></ruby>ばちに"
      },
      startAmount: 0,
      targetTotal: 30,
      maxScale: 40,
      unitMode: "L",
      clearSubMessage: "1つ かえるだけで べつの りょうも うつせるね！",
      cards: [
        CARDS_LIB.scoopWater,
        CARDS_LIB.pourWater,
        CARDS_LIB.repeat,
        CARDS_LIB.cup1L,
        CARDS_LIB.cup1dL,
        CARDS_LIB.n1,
        CARDS_LIB.n2,
        CARDS_LIB.n3,
        CARDS_LIB.n4,
        CARDS_LIB.n5
      ],
      initialSlots: {
        repeatCount: CARDS_LIB.n4,
        repeatAction: CARDS_LIB.repeat,
        toolCard: CARDS_LIB.cup1L,
        step1Action: CARDS_LIB.scoopWater,
        step2Action: CARDS_LIB.pourWater
      },
      hintHtml:
        "<p>1Lます を 1回 くむと 1L だね。<br>3L に するには、<strong>「4」の カードを はずして「3」</strong> を いれよう！</p>"
    },
    {
      id: "water-5dl-cup",
      number: 3,
      theme: "water",
      title: "5dLます で 1L5dL うつそう！",
      tag: "ます が かわるよ",
      tagColor: "blue",
      goalText: "1L5dL",
      missionHtml:
        "こんどは <strong>「5dLます」</strong> が あるよ！（1L ＝ 10dL だね）<br>" +
        "<strong>1L5dL（15dL）</strong> の <ruby>水<rt>みず</rt></ruby>を うつすには、なん回 くりかえせば いいかな？",
      sample: WATER_SAMPLE_4L,
      sampleNote: "1L5dL は 15dL。5dL が いくつ ぶん かな？",
      flowchartLabels: {
        sourcePrefix: "バケツから",
        toolSuffix: "で",
        targetPrefix: "<ruby>金魚<rt>きんぎょ</rt></ruby>ばちに"
      },
      startAmount: 0,
      targetTotal: 15,
      maxScale: 25,
      unitMode: "dL",
      clearSubMessage: "5dL × 3かい ＝ 15dL（1L5dL）！ バッチリだね！",
      cards: [
        CARDS_LIB.scoopWater,
        CARDS_LIB.pourWater,
        CARDS_LIB.repeat,
        CARDS_LIB.cup5dL,
        CARDS_LIB.cup1dL,
        CARDS_LIB.n1,
        CARDS_LIB.n2,
        CARDS_LIB.n3,
        CARDS_LIB.n4,
        CARDS_LIB.n5
      ],
      initialSlots: null,
      hintHtml:
        "<p>1L ＝ 10dL だから、1L5dL ＝ <strong>15dL</strong> だよ。</p>" +
        "<p>5dLます で 1回(5dL)、2回(10dL = 1L)、<strong>3回(15dL = 1L5dL)</strong> だね！</p>"
    },
    {
      id: "water-twist-remain",
      number: 4,
      theme: "water",
      title: "ぜんぶで 5L に しよう！",
      tag: "ひねりもんだい",
      tagColor: "purple",
      goalText: "ぜんぶで 5L",
      missionHtml:
        "<ruby>金魚<rt>きんぎょ</rt></ruby>ばちに <strong>もう 2L</strong> <ruby>水<rt>みず</rt></ruby>が <ruby>入<rt>はい</rt></ruby>っているよ！<br>" +
        "ぜんぶで <strong>5L</strong> に するには、あと なん回 くめば いいかな？",
      sample: WATER_SAMPLE_4L,
      sampleNote: "さいしょから 2L あることに きをつけてね！",
      flowchartLabels: {
        sourcePrefix: "バケツから",
        toolSuffix: "で",
        targetPrefix: "<ruby>金魚<rt>きんぎょ</rt></ruby>ばちに"
      },
      startAmount: 20,
      targetTotal: 50,
      maxScale: 60,
      unitMode: "L",
      clearSubMessage: "2L ＋ 3L ＝ 5L！ ひきざんも つかえたね！",
      cards: [
        CARDS_LIB.scoopWater,
        CARDS_LIB.pourWater,
        CARDS_LIB.repeat,
        CARDS_LIB.cup1L,
        CARDS_LIB.cup1dL,
        CARDS_LIB.n1,
        CARDS_LIB.n2,
        CARDS_LIB.n3,
        CARDS_LIB.n4,
        CARDS_LIB.n5
      ],
      initialSlots: null,
      hintHtml:
        "<p>ぜんぶで 5L に したいけれど、さいしょから <strong>2L</strong> 入っているよ。</p>" +
        "<p>5L － 2L ＝ <strong>あと 3L</strong>！<br><strong>「1Lます」</strong> で <strong>「3」回</strong> くもう！</p>"
    },
    {
      id: "mushroom-basic-4",
      number: 5,
      theme: "mushroom",
      title: "きのこを 4こ とってこよう！",
      tag: "きのこがり",
      tagColor: "green",
      goalText: "4こ",
      missionHtml:
        "こんどは もりへ きのこがり！<br>" +
        "<ruby>水<rt>みず</rt></ruby>くみと おなじ しくみで、きのこを <strong>4こ</strong> とって かごに <ruby>入<rt>い</rt></ruby>れよう！",
      sample: WATER_SAMPLE_4L,
      sampleNote: "「水を くむ」→「きのこを とる」、「水を 入れる」→「きのこを 入れる」にかえるだけ！",
      flowchartLabels: MUSHROOM_LABELS,
      startAmount: 0,
      targetTotal: 4,
      maxScale: 6,
      unitMode: "count",
      clearSubMessage: "水くみと おなじ くりかえしで きのこも できたね！",
      cards: [
        CARDS_LIB.takeMushroom,
        CARDS_LIB.putMushroom,
        CARDS_LIB.repeat,
        CARDS_LIB.pick1,
        CARDS_LIB.pick2,
        CARDS_LIB.n1,
        CARDS_LIB.n2,
        CARDS_LIB.n3,
        CARDS_LIB.n4,
        CARDS_LIB.n5
      ],
      initialSlots: null,
      hintHtml:
        "<p>おてほんと おなじ かたちに いれよう！</p>" +
        "<p><strong>「4」回「くりかえす。」</strong> ／ <strong>「1こずつ」</strong> えらんで <strong>「きのこを とる。」</strong> ／ かごに <strong>「きのこを 入れる。」</strong></p>"
    },
    {
      id: "mushroom-two-by-three",
      number: 6,
      theme: "mushroom",
      title: "きのこを 6こ あつめよう！",
      tag: "まとめて とろう",
      tagColor: "green",
      goalText: "6こ",
      missionHtml:
        "きのこを <strong>6こ</strong> あつめたいよ！<br>" +
        "でも すうじカードは「5」までしか ないね。どうすれば <strong>6こ</strong> とれるかな？",
      sample: MUSHROOM_SAMPLE_3,
      sampleNote: "おてほんは 1こずつ 3回（3こ）だよ。1回に 2こずつ とると…？",
      flowchartLabels: MUSHROOM_LABELS,
      startAmount: 0,
      targetTotal: 6,
      maxScale: 8,
      unitMode: "count",
      clearSubMessage: "2こずつ × 3かい ＝ 6こ！ かしこいね！",
      cards: [
        CARDS_LIB.takeMushroom,
        CARDS_LIB.putMushroom,
        CARDS_LIB.repeat,
        CARDS_LIB.pick1,
        CARDS_LIB.pick2,
        CARDS_LIB.n1,
        CARDS_LIB.n2,
        CARDS_LIB.n3,
        CARDS_LIB.n4,
        CARDS_LIB.n5
      ],
      initialSlots: null,
      hintHtml:
        "<p>1回に <strong>「2こずつ」</strong> とれる カードが あるよ！</p>" +
        "<p>2こずつ を <strong>「3」回</strong> くりかえすと、2＋2＋2 ＝ <strong>6こ</strong> に なるね！</p>"
    },
    {
      id: "mushroom-twist-8",
      number: 7,
      theme: "mushroom",
      title: "ぜんぶで 8こ に しよう！",
      tag: "ひねりもんだい",
      tagColor: "purple",
      goalText: "ぜんぶで 8こ",
      missionHtml:
        "かごに <strong>もう 2こ</strong> きのこが <ruby>入<rt>はい</rt></ruby>っているよ。<br>" +
        "ぜんぶで <strong>8こ</strong> に するには、どんな めいれい書に すれば いいかな？",
      sample: MUSHROOM_SAMPLE_3,
      sampleNote: "あと いくつ とれば 8こ に なるか かんがえてみよう！",
      flowchartLabels: MUSHROOM_LABELS,
      startAmount: 2,
      targetTotal: 8,
      maxScale: 10,
      unitMode: "count",
      clearSubMessage: "2こ ＋（2こ × 3かい）＝ 8こ！ だいせいこう！",
      cards: [
        CARDS_LIB.takeMushroom,
        CARDS_LIB.putMushroom,
        CARDS_LIB.repeat,
        CARDS_LIB.pick1,
        CARDS_LIB.pick2,
        CARDS_LIB.n1,
        CARDS_LIB.n2,
        CARDS_LIB.n3,
        CARDS_LIB.n4,
        CARDS_LIB.n5
      ],
      initialSlots: null,
      hintHtml:
        "<p>8こ － 2こ ＝ <strong>あと 6こ</strong> とれば いいね！</p>" +
        "<p><strong>「2こずつ」</strong> を <strong>「3」回</strong> くりかえせば 6こ とれるよ！</p>"
    },
    {
      id: "mushroom-transform-10",
      number: 8,
      theme: "mushroom",
      title: "水くみ → きのこ に へんしん！",
      tag: "少しかえてみよう",
      tagColor: "orange",
      goalText: "10こ",
      missionHtml:
        "さいしょに <strong>水くみ（4L）の プログラム</strong> が はいっているよ。<br>" +
        "カードを いれかえて、<strong>きのこを 10こ</strong> あつめる プログラムに へんしんさせよう！",
      sample: WATER_SAMPLE_4L,
      sampleNote: "「4→5」「1Lます→2こずつ」「水をくむ→きのこをとる」のように かえるだけ！",
      flowchartLabels: MUSHROOM_LABELS,
      startAmount: 0,
      targetTotal: 10,
      maxScale: 10,
      unitMode: "count",
      clearSubMessage: "少しかえるだけで ぜんぜん ちがう おしごとも できたね！",
      cards: [
        CARDS_LIB.takeMushroom,
        CARDS_LIB.putMushroom,
        CARDS_LIB.repeat,
        CARDS_LIB.pick1,
        CARDS_LIB.pick2,
        CARDS_LIB.n1,
        CARDS_LIB.n2,
        CARDS_LIB.n3,
        CARDS_LIB.n4,
        CARDS_LIB.n5
      ],
      initialSlots: {
        repeatCount: CARDS_LIB.n4,
        repeatAction: CARDS_LIB.repeat,
        toolCard: CARDS_LIB.cup1L,
        step1Action: CARDS_LIB.scoopWater,
        step2Action: CARDS_LIB.pourWater
      },
      hintHtml:
        "<p>水くみの カードを きのこがりの カードに いれかえよう！</p>" +
        "<p>10こ あつめるには <strong>「5」回</strong> × <strong>「2こずつ」</strong> だね！<br>" +
        "「くりかえす。」は そのまま つかえるよ！</p>"
    }
  ];

  global.ROBO_PROBLEMS = {
    list: PROBLEMS,
    cardsLib: CARDS_LIB,
    formatWater: formatWater,
    formatAmount: formatAmount,
    getById: function (id) {
      for (var i = 0; i < PROBLEMS.length; i++) {
        if (PROBLEMS[i].id === id) return PROBLEMS[i];
      }
      return PROBLEMS[0];
    }
  };
})(window);
