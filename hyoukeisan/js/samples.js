/**
 * 授業ですぐに使える教材サンプル（おてほんデータ）
 * - 小学校高学年向け：おこづかい・買い物リスト（合計・平均・円グラフ）
 * - 中学校技術科・数学向け：体力テスト記録（合計・平均・標準偏差・並び替え・棒グラフ）
 * - 理科・技術科向け：1週間の気温と降水量（折れ線グラフ）
 */
(function (global) {
  'use strict';

  function makeCell(raw, style = {}, isText = false) {
    return { raw: String(raw), isText, style };
  }

  const SAMPLES = [
    {
      id: 'pocket-money',
      title: 'おこづかい・買い物リスト（小学校向け）',
      description: '買ったものの合計・平均・割合を計算して、円グラフにしてみよう！',
      fileName: 'おこづかいリスト',
      recommendedChart: {
        type: 'pie',
        range: { c1: 0, r1: 0, c2: 1, r2: 5 },
        title: '使ったお金のわりあい',
        palette: 'cud'
      },
      sheets: [
        {
          name: 'おこづかい',
          cols: 50,
          rows: 1000,
          colWidths: { 0: 140, 1: 105, 2: 105, 3: 110 },
          cells: {
            '0,0': makeCell('品物', { bold: true, bg: '#DBEAFE', align: 'center', border: true }, true),
            '1,0': makeCell('ねだん(円)', { bold: true, bg: '#DBEAFE', align: 'center', border: true }, true),
            '2,0': makeCell('個数', { bold: true, bg: '#DBEAFE', align: 'center', border: true }, true),
            '3,0': makeCell('小計(円)', { bold: true, bg: '#DBEAFE', align: 'center', border: true }, true),

            '0,1': makeCell('ノート', { border: true }, true),
            '1,1': makeCell(180, { border: true, numFmt: 'yen' }),
            '2,1': makeCell(3, { border: true }),
            '3,1': makeCell('=B2*C2', { border: true, numFmt: 'yen' }),

            '0,2': makeCell('えんぴつ', { border: true }, true),
            '1,2': makeCell(90, { border: true, numFmt: 'yen' }),
            '2,2': makeCell(5, { border: true }),
            '3,2': makeCell('=B3*C3', { border: true, numFmt: 'yen' }),

            '0,3': makeCell('消しゴム', { border: true }, true),
            '1,3': makeCell(120, { border: true, numFmt: 'yen' }),
            '2,3': makeCell(2, { border: true }),
            '3,3': makeCell('=B4*C4', { border: true, numFmt: 'yen' }),

            '0,4': makeCell('おかし', { border: true }, true),
            '1,4': makeCell(260, { border: true, numFmt: 'yen' }),
            '2,4': makeCell(2, { border: true }),
            '3,4': makeCell('=B5*C5', { border: true, numFmt: 'yen' }),

            '0,5': makeCell('色ペン', { border: true }, true),
            '1,5': makeCell(350, { border: true, numFmt: 'yen' }),
            '2,5': makeCell(1, { border: true }),
            '3,5': makeCell('=B6*C6', { border: true, numFmt: 'yen' }),

            '0,6': makeCell('合計', { bold: true, bg: '#FEF3C7', border: true }, true),
            '1,6': makeCell('', { bg: '#FEF3C7', border: true }),
            '2,6': makeCell('=SUM(C2:C6)', { bold: true, bg: '#FEF3C7', border: true }),
            '3,6': makeCell('=SUM(D2:D6)', { bold: true, bg: '#FEF3C7', border: true, numFmt: 'yen' }),

            '0,7': makeCell('1品あたり平均', { bold: true, bg: '#ECFDF5', border: true }, true),
            '1,7': makeCell('=AVERAGE(B2:B6)', { bold: true, bg: '#ECFDF5', border: true, numFmt: 'dec1' }),
            '2,7': makeCell('', { bg: '#ECFDF5', border: true }),
            '3,7': makeCell('=AVERAGE(D2:D6)', { bold: true, bg: '#ECFDF5', border: true, numFmt: 'dec1' })
          }
        }
      ]
    },
    {
      id: 'fitness-test',
      title: '体力テスト記録と分析（中学校技術・数学向け）',
      description: '平均や標準偏差（ばらつき）を求めたり、記録順に並び替えて棒グラフを作ろう！',
      fileName: '体力テスト分析',
      recommendedChart: {
        type: 'bar',
        range: { c1: 0, r1: 0, c2: 2, r2: 8 },
        title: '班のシャトルランと反復横とび',
        palette: 'cud'
      },
      sheets: [
        {
          name: '体力テスト',
          cols: 50,
          rows: 1000,
          colWidths: { 0: 110, 1: 115, 2: 115, 3: 115 },
          cells: {
            '0,0': makeCell('氏名', { bold: true, bg: '#DBEAFE', align: 'center', border: true }, true),
            '1,0': makeCell('シャトルラン(回)', { bold: true, bg: '#DBEAFE', align: 'center', border: true }, true),
            '2,0': makeCell('反復横とび(点)', { bold: true, bg: '#DBEAFE', align: 'center', border: true }, true),
            '3,0': makeCell('50m走(秒)', { bold: true, bg: '#DBEAFE', align: 'center', border: true }, true),

            '0,1': makeCell('あおい', { border: true }, true),
            '1,1': makeCell(78, { border: true }),
            '2,1': makeCell(52, { border: true }),
            '3,1': makeCell(8.2, { border: true, numFmt: 'dec1' }),

            '0,2': makeCell('れん', { border: true }, true),
            '1,2': makeCell(94, { border: true }),
            '2,2': makeCell(58, { border: true }),
            '3,2': makeCell(7.6, { border: true, numFmt: 'dec1' }),

            '0,3': makeCell('ひなた', { border: true }, true),
            '1,3': makeCell(65, { border: true }),
            '2,3': makeCell(46, { border: true }),
            '3,3': makeCell(8.8, { border: true, numFmt: 'dec1' }),

            '0,4': makeCell('そうた', { border: true }, true),
            '1,4': makeCell(85, { border: true }),
            '2,4': makeCell(55, { border: true }),
            '3,4': makeCell(7.9, { border: true, numFmt: 'dec1' }),

            '0,5': makeCell('めい', { border: true }, true),
            '1,5': makeCell(72, { border: true }),
            '2,5': makeCell(49, { border: true }),
            '3,5': makeCell(8.5, { border: true, numFmt: 'dec1' }),

            '0,6': makeCell('はるき', { border: true }, true),
            '1,6': makeCell(102, { border: true }),
            '2,6': makeCell(61, { border: true }),
            '3,6': makeCell(7.4, { border: true, numFmt: 'dec1' }),

            '0,7': makeCell('ゆい', { border: true }, true),
            '1,7': makeCell(80, { border: true }),
            '2,7': makeCell(50, { border: true }),
            '3,7': makeCell(8.1, { border: true, numFmt: 'dec1' }),

            '0,8': makeCell('たいが', { border: true }, true),
            '1,8': makeCell(88, { border: true }),
            '2,8': makeCell(54, { border: true }),
            '3,8': makeCell(7.8, { border: true, numFmt: 'dec1' }),

            '0,9': makeCell('平均', { bold: true, bg: '#ECFDF5', border: true }, true),
            '1,9': makeCell('=AVERAGE(B2:B9)', { bold: true, bg: '#ECFDF5', border: true, numFmt: 'dec1' }),
            '2,9': makeCell('=AVERAGE(C2:C9)', { bold: true, bg: '#ECFDF5', border: true, numFmt: 'dec1' }),
            '3,9': makeCell('=AVERAGE(D2:D9)', { bold: true, bg: '#ECFDF5', border: true, numFmt: 'dec2' }),

            '0,10': makeCell('標準偏差(全体)', { bold: true, bg: '#F3E8FF', border: true }, true),
            '1,10': makeCell('=STDEV.P(B2:B9)', { bold: true, bg: '#F3E8FF', border: true, numFmt: 'dec2' }),
            '2,10': makeCell('=STDEV.P(C2:C9)', { bold: true, bg: '#F3E8FF', border: true, numFmt: 'dec2' }),
            '3,10': makeCell('=STDEV.P(D2:D9)', { bold: true, bg: '#F3E8FF', border: true, numFmt: 'dec2' })
          }
        }
      ]
    },
    {
      id: 'weather-log',
      title: '1週間の気温と湿度（計測データ例）',
      description: 'センサーや観測で集めたデータの変化を折れ線グラフで確認しよう！',
      fileName: '1週間の気温計測',
      recommendedChart: {
        type: 'line',
        range: { c1: 0, r1: 0, c2: 2, r2: 7 },
        title: '1週間の最高・最低気温の変化',
        palette: 'cud'
      },
      sheets: [
        {
          name: '気温記録',
          cols: 50,
          rows: 1000,
          colWidths: { 0: 90, 1: 115, 2: 115, 3: 110 },
          cells: {
            '0,0': makeCell('曜日', { bold: true, bg: '#E0F2FE', align: 'center', border: true }, true),
            '1,0': makeCell('最高気温(℃)', { bold: true, bg: '#E0F2FE', align: 'center', border: true }, true),
            '2,0': makeCell('最低気温(℃)', { bold: true, bg: '#E0F2FE', align: 'center', border: true }, true),
            '3,0': makeCell('気温差(℃)', { bold: true, bg: '#E0F2FE', align: 'center', border: true }, true),

            '0,1': makeCell('月曜', { align: 'center', border: true }, true),
            '1,1': makeCell(18.5, { border: true, numFmt: 'dec1' }),
            '2,1': makeCell(9.2, { border: true, numFmt: 'dec1' }),
            '3,1': makeCell('=B2-C2', { border: true, numFmt: 'dec1' }),

            '0,2': makeCell('火曜', { align: 'center', border: true }, true),
            '1,2': makeCell(20.1, { border: true, numFmt: 'dec1' }),
            '2,2': makeCell(10.4, { border: true, numFmt: 'dec1' }),
            '3,2': makeCell('=B3-C3', { border: true, numFmt: 'dec1' }),

            '0,3': makeCell('水曜', { align: 'center', border: true }, true),
            '1,3': makeCell(16.8, { border: true, numFmt: 'dec1' }),
            '2,3': makeCell(11.0, { border: true, numFmt: 'dec1' }),
            '3,3': makeCell('=B4-C4', { border: true, numFmt: 'dec1' }),

            '0,4': makeCell('木曜', { align: 'center', border: true }, true),
            '1,4': makeCell(15.2, { border: true, numFmt: 'dec1' }),
            '2,4': makeCell(7.8, { border: true, numFmt: 'dec1' }),
            '3,4': makeCell('=B5-C5', { border: true, numFmt: 'dec1' }),

            '0,5': makeCell('金曜', { align: 'center', border: true }, true),
            '1,5': makeCell(19.4, { border: true, numFmt: 'dec1' }),
            '2,5': makeCell(8.6, { border: true, numFmt: 'dec1' }),
            '3,5': makeCell('=B6-C6', { border: true, numFmt: 'dec1' }),

            '0,6': makeCell('土曜', { align: 'center', border: true }, true),
            '1,6': makeCell(21.5, { border: true, numFmt: 'dec1' }),
            '2,6': makeCell(11.5, { border: true, numFmt: 'dec1' }),
            '3,6': makeCell('=B7-C7', { border: true, numFmt: 'dec1' }),

            '0,7': makeCell('日曜', { align: 'center', border: true }, true),
            '1,7': makeCell(22.0, { border: true, numFmt: 'dec1' }),
            '2,7': makeCell(12.3, { border: true, numFmt: 'dec1' }),
            '3,7': makeCell('=B8-C8', { border: true, numFmt: 'dec1' }),

            '0,8': makeCell('平均', { bold: true, bg: '#FEF3C7', align: 'center', border: true }, true),
            '1,8': makeCell('=AVERAGE(B2:B8)', { bold: true, bg: '#FEF3C7', border: true, numFmt: 'dec1' }),
            '2,8': makeCell('=AVERAGE(C2:C8)', { bold: true, bg: '#FEF3C7', border: true, numFmt: 'dec1' }),
            '3,8': makeCell('=AVERAGE(D2:D8)', { bold: true, bg: '#FEF3C7', border: true, numFmt: 'dec1' })
          }
        }
      ]
    }
  ];

  global.SampleWorkbooks = SAMPLES;
})(window);
