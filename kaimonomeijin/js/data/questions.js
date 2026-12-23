/**
 * 問題データ・ステージ定義・ライバル定義
 *
 * 将来の拡張メモ:
 * - category に 'cost_profit' (原価・利益), 'saltwater' (食塩水), 'reverse_base' (もとにする量の逆算) などを追加可能
 * - discountSteps は配列なので、1回割引・二重割引・多重割引・定額クーポン併用を統一スキーマで表現
 */
(function (global) {
  'use strict';

  const INITIAL_BUDGET = 3000;

  /**
   * 割引ステップから最終金額を厳密計算（整数丸め誤差を避けるため小数演算後にround）
   * step: { type: 'percent_off' | 'wari_off' | 'decimal_off' | 'fixed_off', value: number, label: string }
   */
  function calcFinalPrice(basePrice, steps) {
    let price = basePrice;
    if (!steps || steps.length === 0) return price;
    for (const s of steps) {
      if (s.type === 'percent_off') {
        price = Math.round(price * (100 - s.value) / 100);
      } else if (s.type === 'wari_off') {
        // value は割単位 (例: 2.5 = 2割5分)
        price = Math.round(price * (10 - s.value) / 10);
      } else if (s.type === 'decimal_off') {
        price = Math.round(price * (100 - Math.round(s.value * 100)) / 100);
      } else if (s.type === 'fixed_off') {
        price = Math.max(0, price - s.value);
      }
    }
    return price;
  }

  /**
   * 比較定規（テープ図・数直線）に渡す正規化率を返す
   */
  function getStepRatio(step) {
    if (step.type === 'percent_off') return (100 - step.value) / 100;
    if (step.type === 'wari_off') return (10 - step.value) / 10;
    if (step.type === 'decimal_off') return 1 - step.value;
    return null;
  }

  const RIVALS = {
    obasama: {
      id: 'obasama',
      name: '勢い派のオバサマ',
      shortName: 'オバサマ',
      badge: '割引シールハンター',
      desc: '大きな割引シールに目がない！でもときどき鋭い勘でお得を見抜くよ。',
      color: '#e76f51',
      // 高い店・罠に引っかかる確率（入門〜応用）
      mistakeChance: { easy: 0.45, normal: 0.42, hard: 0.50 },
      lines: {
        start: 'あら〜！今日は特売日よ！割引シールをガンガン見つけるわ！',
        cheaper: 'ふふん、さっすがあたし！いい買い物したわ〜！',
        mistake: 'あっれ〜！？割引シールに飛びついちゃったら、こっちの方が高かったわ！',
        kanteiWin: 'よしっ！この鑑定はバッチリ当たったわよ！',
        kanteiLose: 'うう〜ん、定価がちがうのをうっかり見落としちゃった…！',
        playerWin: 'やるわね〜！あなたこそ本当のお買い物名人だわ！',
        playerLose: 'オホホ！まだまだあたしの買い物テクにはかなわないわね！',
        draw: 'まぁ！ピタリ同じ残金だわ！いい勝負だったわね！'
      }
    },
    ojisama: {
      id: 'ojisama',
      name: '堅実派のオジサマ',
      shortName: 'オジサマ',
      badge: '1円単位の達人',
      desc: '電卓と数直線を使いこなす強敵。油断するとすぐに差をつけられるぞ！',
      color: '#2a6f97',
      mistakeChance: { easy: 0.18, normal: 0.15, hard: 0.12 },
      lines: {
        start: 'ふむ、まず「もとにする量（100%）」を確かめるとしようか。',
        cheaper: '計算どおり。同じ土俵（実額）で比べれば一目りょうぜんだね。',
        mistake: 'おっと…二重割引の計算で少し急ぎすぎたかな。',
        kanteiWin: 'なるほど、やはり実額の比較が基本だね。',
        kanteiLose: 'ぐぬぬ、見事な計算だ。一本取られたよ。',
        playerWin: '素晴らしい！君の割合の感覚は本物だね。完敗だよ。',
        playerLose: 'おしいね。比較定規のテープ図でもう一度たしかめてみよう。',
        draw: 'なんと引き分けか！次こそ勝負をつけようじゃないか。'
      }
    }
  };

  const STAGES = [
    {
      id: 'easy',
      name: '入門コース',
      level: 1,
      badge: '基本の割引',
      desc: '小数・％・割の基本的な割引にチャレンジ！',
      budget: INITIAL_BUDGET,
      tags: ['％', '割', '小数'],
      accent: '#2a9d8f',
      events: [
        {
          type: 'race',
          category: 'basic_discount',
          itemName: '国産りんご 1袋',
          itemIcon: 'apple',
          story: 'まずは果物コーナー！どちらのお店で買う？',
          stores: [
            {
              id: 'A',
              name: 'A店（ひまわり青果）',
              basePrice: 1000,
              displayTag: '2割引！',
              displaySub: '定価 1,000円から',
              steps: [{ type: 'wari_off', value: 2, label: '2割引' }],
              hint: '2割引は「10 − 2 = 8割（0.8倍）」のねだんになるよ。1,000円を10等分した8つ分だよ。'
            },
            {
              id: 'B',
              name: 'B店（スマイルマート）',
              basePrice: 850,
              displayTag: 'ポッキリ 850円',
              displaySub: '割引なし',
              steps: [],
              hint: '割引がないので、そのまま 850円 だよ。'
            }
          ],
          tip: '「2割引」は 100% − 20% = 80%（0.8）をのこすこと。1,000 × 0.8 = 800円 でA店が50円お得！'
        },
        {
          type: 'race',
          category: 'basic_discount',
          itemName: '新鮮たまご＆牛乳セット',
          itemIcon: 'milk',
          story: '毎日の朝ごはんセット。パッと見にだまされないで！',
          stores: [
            {
              id: 'A',
              name: 'A店（ひまわり青果）',
              basePrice: 580,
              displayTag: 'ポッキリ 580円',
              displaySub: 'タイム特価',
              steps: [],
              hint: '割引なしのそのまま 580円 だよ。'
            },
            {
              id: 'B',
              name: 'B店（スマイルマート）',
              basePrice: 800,
              displayTag: '30%引き！',
              displaySub: '定価 800円から',
              steps: [{ type: 'percent_off', value: 30, label: '30%引き' }],
              hint: '30%引きは「のこりは70%（0.7）」。800 × 0.7（または 800 − 240）を計算しよう！'
            }
          ],
          tip: '800円の30%は 240円。800 − 240 = 560円 なので、B店が20円お得だったよ！'
        },
        {
          type: 'kantei',
          category: 'different_base',
          title: 'お買い物鑑定団！',
          itemName: '国産お米 2kg',
          itemIcon: 'rice',
          bonus: 150,
          story: '定価も割引率もバラバラ！本当にいちばん安いのはどれ？',
          prompt: 'いちばん安いお米を選んで、そのねだんを入力しよう！',
          options: [
            {
              id: '1',
              label: '① 特選お米',
              basePrice: 1500,
              displayTag: '30%引き！',
              displaySub: '定価 1,500円から',
              steps: [{ type: 'percent_off', value: 30, label: '30%引き' }],
              hint: '1,500 × 0.7 = 1,050円 だよ。'
            },
            {
              id: '2',
              label: '② ふっくら米',
              basePrice: 1200,
              displayTag: '10%引き',
              displaySub: '定価 1,200円から',
              steps: [{ type: 'percent_off', value: 10, label: '10%引き' }],
              hint: '1,200 × 0.9 = 1,080円 だよ。'
            },
            {
              id: '3',
              label: '③ お買い得米',
              basePrice: 1000,
              displayTag: 'ポッキリ 1,000円',
              displaySub: '定価そのまま',
              steps: [],
              hint: 'そのまま 1,000円 だよ。'
            }
          ],
          tip: '割引率が一番大きい「30%引き」でも、もとの定価が1,500円だから1,050円。実額で比べると③の1,000円が一番お得！'
        },
        {
          type: 'race',
          category: 'decimal_discount',
          itemName: 'こだわりパンセット',
          itemIcon: 'bread',
          story: '小数と割の対決！計算してみると意外な結果が…？',
          stores: [
            {
              id: 'A',
              name: 'A店（ひまわりベーカリー）',
              basePrice: 600,
              displayTag: '0.25引き！',
              displaySub: '定価 600円から',
              steps: [{ type: 'decimal_off', value: 0.25, label: '0.25引き' }],
              hint: '0.25引きは「のこり 1 − 0.25 = 0.75」。600 × 0.75 は「4分の3」と同じだよ！'
            },
            {
              id: 'B',
              name: 'B店（スマイルマート）',
              basePrice: 500,
              displayTag: '1割引！',
              displaySub: '定価 500円から',
              steps: [{ type: 'wari_off', value: 1, label: '1割引' }],
              hint: '1割引は「のこり 0.9」。500 × 0.9 を計算しよう。'
            }
          ],
          tip: 'A店もB店も、なんとピッタリ 450円 でおなじねだん！定価がちがうときは必ず計算して確かめよう。'
        },
        {
          type: 'race',
          category: 'basic_discount',
          itemName: '週末のぶた肉パック',
          itemIcon: 'meat',
          story: 'いよいよラスト！10円の差まで見極めよう！',
          stores: [
            {
              id: 'A',
              name: 'A店（ひまわり精肉）',
              basePrice: 1000,
              displayTag: '15%引き！',
              displaySub: '定価 1,000円から',
              steps: [{ type: 'percent_off', value: 15, label: '15%引き' }],
              hint: '15%引きは「のこり85%（0.85）」。1,000 × 0.85 を計算しよう。'
            },
            {
              id: 'B',
              name: 'B店（スマイルマート）',
              basePrice: 1200,
              displayTag: '3割引！',
              displaySub: '定価 1,200円から',
              steps: [{ type: 'wari_off', value: 3, label: '3割引' }],
              hint: '3割引は「のこり7割（0.7）」。1,200 × 0.7 を計算しよう。'
            }
          ],
          tip: 'A店は850円、B店は840円。B店が10円だけ安かったよ！小さな差もつみかさねると大きいね。'
        }
      ]
    },
    {
      id: 'normal',
      name: '標準コース',
      level: 2,
      badge: '割・分＆比較',
      desc: '「2割5分引き」や定価がちがう比較に挑戦！',
      budget: INITIAL_BUDGET,
      tags: ['割・分', '％', '鑑定2回'],
      accent: '#f4a261',
      events: [
        {
          type: 'race',
          category: 'buai_discount',
          itemName: '季節のいちごパック',
          itemIcon: 'strawberry',
          story: 'あまい、いちごがお買い得！どちらを選ぶ？',
          stores: [
            {
              id: 'A',
              name: 'A店（フレッシュ市場）',
              basePrice: 1200,
              displayTag: '3割引！',
              displaySub: '定価 1,200円から',
              steps: [{ type: 'wari_off', value: 3, label: '3割引' }],
              hint: '3割引は「のこり7割（0.7）」。1,200 × 0.7 を計算しよう。'
            },
            {
              id: 'B',
              name: 'B店（サンシャイン）',
              basePrice: 860,
              displayTag: 'ポッキリ 860円',
              displaySub: '本日の特売',
              steps: [],
              hint: '割引なしなので 860円 だよ。'
            }
          ],
          tip: '1,200 × 0.7 = 840円 なので、A店の方が20円お得！'
        },
        {
          type: 'race',
          category: 'buai_discount',
          itemName: '鶏むね肉 大パック',
          itemIcon: 'meat',
          story: '「割・分」の登場！2割5分って小数だと何かな？',
          stores: [
            {
              id: 'A',
              name: 'A店（フレッシュ市場）',
              basePrice: 800,
              displayTag: '2割5分引き！',
              displaySub: '定価 800円から',
              steps: [{ type: 'wari_off', value: 2.5, label: '2割5分引き' }],
              hint: '2割5分は 0.25（25%）。のこり 0.75（4分の3）だから、800 × 0.75 だよ。'
            },
            {
              id: 'B',
              name: 'B店（サンシャイン）',
              basePrice: 900,
              displayTag: '30%引き！',
              displaySub: '定価 900円から',
              steps: [{ type: 'percent_off', value: 30, label: '30%引き' }],
              hint: '30%引きは「のこり0.7」。900 × 0.7 を計算しよう。'
            }
          ],
          tip: '「30%引き」の方が割引率は大きいけど、A店は600円、B店は630円。もとの定価が小さいA店が30円お得！'
        },
        {
          type: 'kantei',
          category: 'different_base',
          title: 'お買い物鑑定団！',
          itemName: '高級みかん 1箱',
          itemIcon: 'orange',
          bonus: 200,
          story: '「40%引き！」の大きなシールに気をつけろ！',
          prompt: 'いちばん安いみかん箱を選んで、ねだんを入力しよう！',
          options: [
            {
              id: '1',
              label: '① 特大みかん',
              basePrice: 2000,
              displayTag: '40%引き！',
              displaySub: '定価 2,000円から',
              steps: [{ type: 'percent_off', value: 40, label: '40%引き' }],
              hint: '2,000 × 0.6 = 1,200円 だよ。'
            },
            {
              id: '2',
              label: '② あまみみかん',
              basePrice: 1500,
              displayTag: '2割5分引き！',
              displaySub: '定価 1,500円から',
              steps: [{ type: 'wari_off', value: 2.5, label: '2割5分引き' }],
              hint: '1,500 × 0.75 は「1,500 − 375」で 1,125円 だよ！'
            },
            {
              id: '3',
              label: '③ お手軽みかん',
              basePrice: 1400,
              displayTag: '15%引き',
              displaySub: '定価 1,400円から',
              steps: [{ type: 'percent_off', value: 15, label: '15%引き' }],
              hint: '1,400 × 0.85 は「1,400 − 210」で 1,190円 だよ。'
            }
          ],
          tip: '40%引きでも定価2,000円なら1,200円！②の2割5分引き（1,125円）が一番安かったね。'
        },
        {
          type: 'race',
          category: 'buai_discount',
          itemName: '焼きそば＆野菜セット',
          itemIcon: 'veggies',
          story: '35%引き vs 2割引！10円の差を見逃すな！',
          stores: [
            {
              id: 'A',
              name: 'A店（フレッシュ市場）',
              basePrice: 600,
              displayTag: '35%引き！',
              displaySub: '定価 600円から',
              steps: [{ type: 'percent_off', value: 35, label: '35%引き' }],
              hint: '35%引きは「のこり65%（0.65）」。600 × 0.65（または 600 − 210）だよ。'
            },
            {
              id: 'B',
              name: 'B店（サンシャイン）',
              basePrice: 500,
              displayTag: '2割引！',
              displaySub: '定価 500円から',
              steps: [{ type: 'wari_off', value: 2, label: '2割引' }],
              hint: '2割引は「のこり8割（0.8）」。500 × 0.8 だよ。'
            }
          ],
          tip: 'A店は390円、B店は400円。A店が10円安かったよ！'
        },
        {
          type: 'race',
          category: 'buai_discount',
          itemName: 'サーモン切り身',
          itemIcon: 'fish',
          story: 'お夕飯のメイン！70円の差があるぞ。',
          stores: [
            {
              id: 'A',
              name: 'A店（フレッシュ市場）',
              basePrice: 1000,
              displayTag: '1割5分引き',
              displaySub: '定価 1,000円から',
              steps: [{ type: 'wari_off', value: 1.5, label: '1割5分引き' }],
              hint: '1割5分引きは「のこり0.85」。1,000 × 0.85 だよ。'
            },
            {
              id: 'B',
              name: 'B店（サンシャイン）',
              basePrice: 1200,
              displayTag: '35%引き！',
              displaySub: '定価 1,200円から',
              steps: [{ type: 'percent_off', value: 35, label: '35%引き' }],
              hint: '35%引きは「のこり0.65」。1,200 × 0.65（1,200 − 420）だよ。'
            }
          ],
          tip: 'A店は850円、B店は780円。定価は高くても35%引きのB店が70円お得！'
        },
        {
          type: 'kantei',
          category: 'different_base',
          title: 'お買い物鑑定団 第2弾！',
          itemName: '特選お茶セット',
          itemIcon: 'tea',
          bonus: 150,
          story: 'ファイナル鑑定！落ち着いて全部くらべてみよう。',
          prompt: 'いちばん安いお茶セットを選んで、ねだんを入力しよう！',
          options: [
            {
              id: '1',
              label: '① 緑茶セット',
              basePrice: 1200,
              displayTag: '3割引',
              displaySub: '定価 1,200円から',
              steps: [{ type: 'wari_off', value: 3, label: '3割引' }],
              hint: '1,200 × 0.7 = 840円 だよ。'
            },
            {
              id: '2',
              label: '② ほうじ茶セット',
              basePrice: 1000,
              displayTag: '20%引き',
              displaySub: '定価 1,000円から',
              steps: [{ type: 'percent_off', value: 20, label: '20%引き' }],
              hint: '1,000 × 0.8 = 800円 だよ。'
            },
            {
              id: '3',
              label: '③ 特上煎茶セット',
              basePrice: 1500,
              displayTag: '4割引！',
              displaySub: '定価 1,500円から',
              steps: [{ type: 'wari_off', value: 4, label: '4割引' }],
              hint: '1,500 × 0.6 = 900円 だよ。'
            }
          ],
          tip: '「4割引」に目をうばわれがちだけど、①840円・②800円・③900円で②が一番お得！'
        }
      ]
    },
    {
      id: 'hard',
      name: '応用コース',
      level: 3,
      badge: '二重割引＆逆算',
      desc: '「2割引からさらに1割引」の罠や定価の逆算に挑め！',
      budget: INITIAL_BUDGET,
      tags: ['二重割引', 'クーポン', '逆算'],
      accent: '#e63946',
      events: [
        {
          type: 'race',
          category: 'double_discount',
          itemName: '国産牛こま肉パック',
          itemIcon: 'meat',
          story: '出た！名物「二重割引のワナ」！3割引と同じかな？',
          stores: [
            {
              id: 'A',
              name: 'A店（名店スーパー）',
              basePrice: 1000,
              displayTag: '2割引 → さらに1割引！',
              displaySub: '定価 1,000円から',
              steps: [
                { type: 'wari_off', value: 2, label: 'まず2割引' },
                { type: 'wari_off', value: 1, label: 'さらに1割引' }
              ],
              hint: 'まず 1,000 × 0.8 = 800円。つぎはこの800円を「あたらしい100%」にして、800 × 0.9 を計算するよ！'
            },
            {
              id: 'B',
              name: 'B店（お得ストア）',
              basePrice: 1000,
              displayTag: '3割引！',
              displaySub: '定価 1,000円から',
              steps: [{ type: 'wari_off', value: 3, label: '3割引' }],
              hint: '1,000 × 0.7 = 700円 だよ。'
            }
          ],
          tip: '二重割引は「たし算で3割引」にはならない！1,000 × 0.8 × 0.9 = 720円。だから3割引（700円）の方が20円安いんだ！'
        },
        {
          type: 'race',
          category: 'double_discount',
          itemName: 'フルーツ盛り合わせ',
          itemIcon: 'apple',
          story: '25%引きから、さらにタイムセール20%引き！',
          stores: [
            {
              id: 'A',
              name: 'A店（名店スーパー）',
              basePrice: 1200,
              displayTag: '25%引き → さらに20%引き',
              displaySub: '定価 1,200円から',
              steps: [
                { type: 'percent_off', value: 25, label: 'まず25%引き' },
                { type: 'percent_off', value: 20, label: 'さらに20%引き' }
              ],
              hint: 'まず 1,200 × 0.75 = 900円。つぎに 900 × 0.8 を計算しよう！'
            },
            {
              id: 'B',
              name: 'B店（お得ストア）',
              basePrice: 750,
              displayTag: 'ポッキリ 750円',
              displaySub: '特別価格',
              steps: [],
              hint: '割引なしなので 750円 だよ。'
            }
          ],
          tip: '1,200 × 0.75 = 900円、さらに 900 × 0.8 = 720円！（45%引きの660円ではないけど、750円よりは30円安い！）'
        },
        {
          type: 'kantei',
          category: 'double_discount',
          title: 'お買い物鑑定団！',
          itemName: 'お楽しみスイーツ箱',
          itemIcon: 'cake',
          bonus: 200,
          story: '二重割引とクーポン引きが激突！本当の最安はどれ？',
          prompt: 'いちばん安いスイーツ箱を選んで、ねだんを入力しよう！',
          options: [
            {
              id: '1',
              label: '① 二重割引スイーツ',
              basePrice: 1500,
              displayTag: '2割引 → さらに2割引',
              displaySub: '定価 1,500円から',
              steps: [
                { type: 'wari_off', value: 2, label: 'まず2割引' },
                { type: 'wari_off', value: 2, label: 'さらに2割引' }
              ],
              hint: '1,500 × 0.8 = 1,200円。さらに 1,200 × 0.8 = 960円 だよ！'
            },
            {
              id: '2',
              label: '② 35%引きスイーツ',
              basePrice: 1500,
              displayTag: '35%引き',
              displaySub: '定価 1,500円から',
              steps: [{ type: 'percent_off', value: 35, label: '35%引き' }],
              hint: '1,500 × 0.65 = 975円 だよ。'
            },
            {
              id: '3',
              label: '③ クーポンスイーツ',
              basePrice: 1100,
              displayTag: '150円引きクーポン',
              displaySub: '定価 1,100円から',
              steps: [{ type: 'fixed_off', value: 150, label: '150円引き' }],
              hint: '1,100 − 150 = 950円 だよ。'
            }
          ],
          tip: '「2割引のさらに2割引」は4割引（900円）ではなく960円！③のクーポン引き（950円）が一番安かったね。'
        },
        {
          type: 'race',
          category: 'coupon_order',
          itemName: '新鮮サラダ＆ドレッシング',
          itemIcon: 'veggies',
          story: '同じ「20%引きと100円引き」でも順番がちがうと…！？',
          stores: [
            {
              id: 'A',
              name: 'A店（名店スーパー）',
              basePrice: 800,
              displayTag: '20%引き → 100円引き',
              displaySub: '定価 800円から',
              steps: [
                { type: 'percent_off', value: 20, label: 'まず20%引き' },
                { type: 'fixed_off', value: 100, label: 'あとから100円引き' }
              ],
              hint: 'まず 800 × 0.8 = 640円。そこから 100円 を引こう！'
            },
            {
              id: 'B',
              name: 'B店（お得ストア）',
              basePrice: 800,
              displayTag: '100円引き → 20%引き',
              displaySub: '定価 800円から',
              steps: [
                { type: 'fixed_off', value: 100, label: 'まず100円引き' },
                { type: 'percent_off', value: 20, label: 'あとから20%引き' }
              ],
              hint: 'まず 800 − 100 = 700円。そこから 700 × 0.8 を計算しよう！'
            }
          ],
          tip: '先に20%引きすると大きい金額（800円）から20%引けるので、A店が540円、B店が560円！順番で20円の差！'
        },
        {
          type: 'race',
          category: 'double_discount',
          itemName: 'まぐろのお刺身',
          itemIcon: 'fish',
          story: '1割引からさらに1割5分引き！25%引きとくらべてみよう。',
          stores: [
            {
              id: 'A',
              name: 'A店（名店スーパー）',
              basePrice: 1000,
              displayTag: '1割引 → さらに1割5分引き',
              displaySub: '定価 1,000円から',
              steps: [
                { type: 'wari_off', value: 1, label: 'まず1割引' },
                { type: 'wari_off', value: 1.5, label: 'さらに1割5分引き' }
              ],
              hint: 'まず 1,000 × 0.9 = 900円。つぎに 900 × 0.85 を計算しよう！'
            },
            {
              id: 'B',
              name: 'B店（お得ストア）',
              basePrice: 1000,
              displayTag: '25%引き！',
              displaySub: '定価 1,000円から',
              steps: [{ type: 'percent_off', value: 25, label: '25%引き' }],
              hint: '1,000 × 0.75 = 750円 だよ。'
            }
          ],
          tip: 'A店は 900 × 0.85 = 765円、B店は 750円。やはりまとめて25%引きのB店が15円安かったね！'
        },
        {
          type: 'kantei',
          mode: 'reverse_base',
          category: 'reverse_base',
          title: '鑑定団・逆算チャレンジ！',
          itemName: 'なぞの値札のお米',
          itemIcon: 'rice',
          bonus: 250,
          story: '定価が消えちゃった！「20%引きで 800円」になっているよ。',
          prompt: 'もとの定価（100%）はいくらだったでしょう？',
          givenFinalPrice: 800,
          givenDiscountLabel: '20%引き',
          givenRatio: 0.8,
          answer: 1000,
          choices: [960, 1000, 1040],
          hint: '800円が「のこり80%（0.8）」にあたるよ！800 ÷ 0.8 を計算してみよう。',
          tip: '「800円の20%増し＝960円」ではないよ！もとにする量（100%）を求めるときは 800 ÷ 0.8 = 1,000円！'
        }
      ]
    }
  ];

  // 各選択肢・店舗の正解金額を事前計算して付与
  STAGES.forEach((stage) => {
    stage.events.forEach((ev) => {
      if (ev.type === 'race') {
        ev.stores.forEach((st) => {
          st.finalPrice = calcFinalPrice(st.basePrice, st.steps);
        });
        ev.minPrice = Math.min(...ev.stores.map((s) => s.finalPrice));
        ev.maxPrice = Math.max(...ev.stores.map((s) => s.finalPrice));
      } else if (ev.type === 'kantei' && ev.mode !== 'reverse_base') {
        ev.options.forEach((opt) => {
          opt.finalPrice = calcFinalPrice(opt.basePrice, opt.steps);
        });
        ev.minPrice = Math.min(...ev.options.map((o) => o.finalPrice));
      }
    });
  });

  global.GameData = {
    INITIAL_BUDGET,
    RIVALS,
    STAGES,
    calcFinalPrice,
    getStepRatio
  };
})(window);
