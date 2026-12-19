/**
 * worlds.js — ぜん5ワールドの NetHackふう 2Dマップデータ（15×11タイル）
 *
 * タイル凡例:
 *   '.' : ゆか（あるける）
 *   '#' : かべ・き・いわ（とおれない）
 *   '~' : みず・おほり（とおれない）
 *   ',' : かざり（あるける：くさ・はな・すなもよう・ゆき）
 *   'H' : かいふくの いずみ（あるくと HPが ぜんかいふく！）
 *   'S' : スタート地点（あるける）
 */

export const WORLDS = [
  {
    id: 1,
    name: 'はじまりの もり',
    shortName: 'もり',
    mathLabel: 'たしざん・ひきざん（くり上がりなし）',
    bossId: 6,
    animalIds: [1, 2, 3, 4, 5, 6],
    theme: {
      floor: '#214728',
      floorAlt: '#27522f',
      accent: '#3e8544',
      wall: '#132a17',
      wallTop: '#2f6d31',
      wallMark: '#56c257',
      water: '#1e63b8',
      border: '#72d669',
      bg: '#0f2012',
    },
    map: [
      '###############',
      '#S..#..,...#..#',
      '#...#..#...#..#',
      '#.,..,.#..,...#',
      '###.##...###..#',
      '#...H..#...#..#',
      '#..###.#..##..#',
      '#.,...,,..#.,.#',
      '#..#..##..#...#',
      '#..#...,.#....#',
      '###############',
    ],
    spawns: {
      1: { x: 3, y: 2 },
      2: { x: 8, y: 2 },
      3: { x: 1, y: 7 },
      4: { x: 6, y: 5 },
      5: { x: 12, y: 3 },
      6: { x: 13, y: 9 }, // boss
    },
    healPos: { x: 4, y: 5 },
  },
  {
    id: 2,
    name: 'きらきら みずべ',
    shortName: 'みずべ',
    mathLabel: '10のまとまり・かずのぶんかい',
    bossId: 12,
    animalIds: [7, 8, 9, 10, 11, 12],
    theme: {
      floor: '#255c82',
      floorAlt: '#2a6892',
      accent: '#5cc8d7',
      wall: '#122f47',
      wallTop: '#1d5680',
      wallMark: '#99d5ff',
      water: '#15447a',
      border: '#66d2ff',
      bg: '#0d2233',
    },
    map: [
      '###############',
      '#S..~~~...~~~.#',
      '#.,..~..,..~..#',
      '#..#...##.....#',
      '#..##..H..##..#',
      '#...,.~~,.,...#',
      '#.~~..~~..~~..#',
      '#..#..,...#.,.#',
      '#..#..##..#...#',
      '#..,...~......#',
      '###############',
    ],
    spawns: {
      7: { x: 3, y: 2 },
      8: { x: 8, y: 1 },
      9: { x: 1, y: 7 },
      10: { x: 11, y: 5 },
      11: { x: 6, y: 7 },
      12: { x: 13, y: 9 }, // boss
    },
    healPos: { x: 7, y: 4 },
  },
  {
    id: 3,
    name: 'ほしぞら さばく',
    shortName: 'さばく',
    mathLabel: 'さくらんぼ けいさん（くり上がり）',
    bossId: 18,
    animalIds: [13, 14, 15, 16, 17, 18],
    theme: {
      floor: '#805c29',
      floorAlt: '#8c662f',
      accent: '#ffd942',
      wall: '#3b2810',
      wallTop: '#6b481b',
      wallMark: '#f0b84e',
      water: '#2b5f8f',
      border: '#ffd942',
      bg: '#1c1528',
    },
    map: [
      '###############',
      '#S..,..#..,...#',
      '#..##..#..##..#',
      '#..,...H..,...#',
      '#...#..#..#...#',
      '##..#.,.,.#..##',
      '#...#..#..#...#',
      '#.,...###...,.#',
      '#..##..~..##..#',
      '#..,...~..,...#',
      '###############',
    ],
    spawns: {
      13: { x: 5, y: 1 },
      14: { x: 11, y: 1 },
      15: { x: 2, y: 6 },
      16: { x: 7, y: 5 },
      17: { x: 12, y: 6 },
      18: { x: 13, y: 9 }, // boss
    },
    healPos: { x: 7, y: 3 },
  },
  {
    id: 4,
    name: 'こおりの やま',
    shortName: 'こおり',
    mathLabel: 'くり下がりのある ひきざん',
    bossId: 24,
    animalIds: [19, 20, 21, 22, 23, 24],
    theme: {
      floor: '#466c8c',
      floorAlt: '#4f7a9c',
      accent: '#dff2ff',
      wall: '#1d3247',
      wallTop: '#315475',
      wallMark: '#a8dcff',
      water: '#254a78',
      border: '#a8e1ff',
      bg: '#112133',
    },
    map: [
      '###############',
      '#S..#..,...#..#',
      '#.,.#..##..#..#',
      '#...#..H...#..#',
      '#.##...#..##..#',
      '#.,...,.,..,.##',
      '##..##...##...#',
      '#...#..#..#.,.#',
      '#.,.#..#..#...#',
      '#...#..,...#..#',
      '###############',
    ],
    spawns: {
      19: { x: 2, y: 2 },
      20: { x: 9, y: 1 },
      21: { x: 12, y: 2 },
      22: { x: 6, y: 5 },
      23: { x: 2, y: 8 },
      24: { x: 13, y: 9 }, // boss
    },
    healPos: { x: 7, y: 3 },
  },
  {
    id: 5,
    name: 'たいようの とう',
    shortName: 'とう',
    mathLabel: 'ぜんぶ ミックス（そうふくしゅう）',
    bossId: 30,
    animalIds: [25, 26, 27, 28, 29, 30],
    theme: {
      floor: '#4c346b',
      floorAlt: '#563c78',
      accent: '#ffd942',
      wall: '#211333',
      wallTop: '#3d245c',
      wallMark: '#f5b041',
      water: '#1e355e',
      border: '#ffb84d',
      bg: '#150b21',
    },
    map: [
      '###############',
      '#S..#..,...#..#',
      '#...#..#...#..#',
      '#.###..H..###.#',
      '#..,...#..,...#',
      '#.###..#..###.#',
      '#...,.###.,...#',
      '#.##...#...##.#',
      '#..,.#...#.,..#',
      '#..#...,.#....#',
      '###############',
    ],
    spawns: {
      25: { x: 6, y: 1 },
      26: { x: 12, y: 1 },
      27: { x: 2, y: 4 },
      28: { x: 12, y: 4 },
      29: { x: 7, y: 8 },
      30: { x: 13, y: 9 }, // final boss
    },
    healPos: { x: 7, y: 3 },
  },
];

export const MAP_WIDTH = 15;
export const MAP_HEIGHT = 11;

export function getWorldById(id) {
  return WORLDS.find((w) => w.id === id) || WORLDS[0];
}

export function getTile(world, x, y) {
  if (y < 0 || y >= MAP_HEIGHT || x < 0 || x >= MAP_WIDTH) return '#';
  return world.map[y][x] || '#';
}

export function isWalkable(world, x, y) {
  const t = getTile(world, x, y);
  return t !== '#' && t !== '~';
}

export function getStartPos(world) {
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      if (world.map[y][x] === 'S') return { x, y };
    }
  }
  return { x: 1, y: 1 };
}
