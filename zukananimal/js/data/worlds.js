/**
 * worlds.js — ぜん5ワールド定義 ＋ 4×4ルームのランダムマップ生成
 *
 * マップ構造:
 *   - 4列 × 4行（計16ルーム）のランダムダンジョン／フィールド
 *   - 各ルーム内寸: 6×5 タイル（外枠＋仕切り壁 1タイル）
 *   - マップ全体サイズ: 29 × 25 タイル（スクロール探索）
 *   - 通路幅: 2タイル（小学1年生がひっかかりにくい広め設計）
 *   - 生成アルゴリズム: ランダムDFS（全16ルーム連結保証）＋追加ループ通路
 */

export const GRID_COLS = 4;
export const GRID_ROWS = 4;
export const ROOM_W = 6;
export const ROOM_H = 5;
export const MAP_WIDTH = 1 + GRID_COLS * (ROOM_W + 1);  // 29
export const MAP_HEIGHT = 1 + GRID_ROWS * (ROOM_H + 1); // 25

export const WORLDS = [
  {
    id: 1,
    name: 'はじまりの もり',
    shortName: 'もり',
    mathLabel: 'たし・ひき（なし）＋さくらんぼ',
    bossId: 6,
    animalIds: [1, 2, 3, 4, 5, 6],
    theme: {
      floor: '#214728',
      floorAlt: '#27522f',
      accent: '#4e9e54',
      wall: '#132a17',
      wallTop: '#2f6d31',
      wallMark: '#56c257',
      water: '#1e63b8',
      border: '#72d669',
      bg: '#0f2012',
      bossFloor: '#3d3f22',
    },
  },
  {
    id: 2,
    name: 'きらきら みずべ',
    shortName: 'みずべ',
    mathLabel: 'さくらんぼ＋くり上がり たしざん',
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
      bossFloor: '#2a5a75',
    },
  },
  {
    id: 3,
    name: 'ほしぞら さばく',
    shortName: 'さばく',
    mathLabel: 'くり上がり中心＋さくらんぼ・ひき',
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
      bossFloor: '#6b4a1e',
    },
  },
  {
    id: 4,
    name: 'こおりの やま',
    shortName: 'こおり',
    mathLabel: 'くり下がり とうじょう！ 5しゅ',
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
      bossFloor: '#3d587a',
    },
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
      bossFloor: '#5c3c29',
    },
  },
  {
    id: 6,
    name: 'ミラーワールド',
    shortName: 'ミラー',
    hidden: true,
    mirror: true,
    mathLabel: 'くりあり たし・ひき（HPかいふくあり！）',
    bossId: 40,
    animalIds: [31, 32, 33, 34, 35, 36, 37, 38, 39, 40],
    theme: {
      floor: '#2b3e66',
      floorAlt: '#334975',
      accent: '#a8f0ff',
      wall: '#121b33',
      wallTop: '#3b4e7d',
      wallMark: '#d6a4ff',
      water: '#1d4d73',
      border: '#99eeff',
      bg: '#0c1024',
      bossFloor: '#4d2b66',
    },
  },
];

export const MIRROR_WORLD_ID = 6;

function shuffle(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function roomOrigin(rc, rr) {
  return {
    x: 1 + rc * (ROOM_W + 1),
    y: 1 + rr * (ROOM_H + 1),
  };
}

function roomCenter(rc, rr) {
  const o = roomOrigin(rc, rr);
  return {
    x: o.x + Math.floor(ROOM_W / 2) - 1, // x+2
    y: o.y + Math.floor(ROOM_H / 2),     // y+2
  };
}

export function getRoomCoord(tx, ty) {
  const rc = Math.max(0, Math.min(GRID_COLS - 1, Math.floor((tx - 1) / (ROOM_W + 1))));
  const rr = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((ty - 1) / (ROOM_H + 1))));
  return { rc, rr };
}

export function roomKey(rc, rr) {
  return `${rc},${rr}`;
}

/**
 * 4×4 ルームのランダムマップを生成する
 */
export function generateRandomWorldMap(world) {
  // 1) 全タイルを壁で初期化
  const grid = Array.from({ length: MAP_HEIGHT }, () => Array(MAP_WIDTH).fill('#'));

  // 2) 各ルームの床をくり抜く
  for (let rr = 0; rr < GRID_ROWS; rr++) {
    for (let rc = 0; rc < GRID_COLS; rc++) {
      const o = roomOrigin(rc, rr);
      for (let y = 0; y < ROOM_H; y++) {
        for (let x = 0; x < ROOM_W; x++) {
          // ランダムな飾りドットを少し混ぜる
          const isDecor = Math.random() < 0.14;
          grid[o.y + y][o.x + x] = isDecor ? ',' : '.';
        }
      }
      // 角にたまにかわいいオブジェ（柱 or みずたまり）を配置（通路・中央をふさがない）
      if (!(rc === 0 && rr === 0) && !(rc === GRID_COLS - 1 && rr === GRID_ROWS - 1)) {
        const cornerChance = Math.random();
        if (cornerChance < 0.55) {
          const corners = shuffle([
            [o.x, o.y],
            [o.x + ROOM_W - 1, o.y],
            [o.x, o.y + ROOM_H - 1],
            [o.x + ROOM_W - 1, o.y + ROOM_H - 1],
          ]);
          const count = Math.random() < 0.5 ? 1 : 2;
          const obj = Math.random() < 0.5 ? '#' : '~';
          for (let i = 0; i < count; i++) {
            const [cx, cy] = corners[i];
            grid[cy][cx] = obj;
          }
        }
      }
    }
  }

  // 3) 4×4ルーム連結（ランダムDFS + 余分なループ開口）
  const visited = new Set();
  const roomLinks = {}; // "rc,rr" -> { N, S, E, W }
  for (let rr = 0; rr < GRID_ROWS; rr++) {
    for (let rc = 0; rc < GRID_COLS; rc++) {
      roomLinks[roomKey(rc, rr)] = { N: false, S: false, E: false, W: false };
    }
  }

  const openDoor = (c1, r1, c2, r2) => {
    const o1 = roomOrigin(c1, r1);
    if (c2 === c1 + 1) {
      // 東の壁を2タイル開口
      const wx = o1.x + ROOM_W;
      grid[o1.y + 1][wx] = '.';
      grid[o1.y + 2][wx] = '.';
      grid[o1.y + 3][wx] = '.';
      roomLinks[roomKey(c1, r1)].E = true;
      roomLinks[roomKey(c2, r2)].W = true;
    } else if (c2 === c1 - 1) {
      openDoor(c2, r2, c1, r1);
    } else if (r2 === r1 + 1) {
      // 南の壁を2タイル開口
      const wy = o1.y + ROOM_H;
      grid[wy][o1.x + 2] = '.';
      grid[wy][o1.x + 3] = '.';
      roomLinks[roomKey(c1, r1)].S = true;
      roomLinks[roomKey(c2, r2)].N = true;
    } else if (r2 === r1 - 1) {
      openDoor(c2, r2, c1, r1);
    }
  };

  // DFSで全16ルームを連結
  const stack = [[0, 0]];
  visited.add(roomKey(0, 0));
  while (stack.length > 0) {
    const [rc, rr] = stack[stack.length - 1];
    const neighbors = shuffle([
      [rc + 1, rr],
      [rc - 1, rr],
      [rc, rr + 1],
      [rc, rr - 1],
    ]).filter(([nc, nr]) =>
      nc >= 0 && nc < GRID_COLS && nr >= 0 && nr < GRID_ROWS && !visited.has(roomKey(nc, nr))
    );
    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const [nc, nr] = neighbors[0];
      openDoor(rc, rr, nc, nr);
      visited.add(roomKey(nc, nr));
      stack.push([nc, nr]);
    }
  }

  // 行き止まりだらけにならないよう、残りの壁を約40%追加で開ける
  for (let rr = 0; rr < GRID_ROWS; rr++) {
    for (let rc = 0; rc < GRID_COLS; rc++) {
      if (rc + 1 < GRID_COLS && !roomLinks[roomKey(rc, rr)].E && Math.random() < 0.40) {
        openDoor(rc, rr, rc + 1, rr);
      }
      if (rr + 1 < GRID_ROWS && !roomLinks[roomKey(rc, rr)].S && Math.random() < 0.40) {
        openDoor(rc, rr, rc, rr + 1);
      }
    }
  }

  // 4) スタート・ボス・回復の泉・どうぶつの配置
  // スタートはランダムな四隅のどれかにせず、わかりやすく (0,0) → ボスは (3,3)
  const startRoom = { rc: 0, rr: 0 };
  const bossRoom = { rc: GRID_COLS - 1, rr: GRID_ROWS - 1 };
  const startPos = roomCenter(startRoom.rc, startRoom.rr);
  grid[startPos.y][startPos.x] = 'S';

  const spawns = {};
  const animalRooms = {};
  const bossPos = roomCenter(bossRoom.rc, bossRoom.rr);
  spawns[world.bossId] = bossPos;
  animalRooms[world.bossId] = bossRoom;
  grid[bossPos.y][bossPos.x] = '.';

  // 残りの14ルームをシャッフル
  const middleRooms = [];
  for (let rr = 0; rr < GRID_ROWS; rr++) {
    for (let rc = 0; rc < GRID_COLS; rc++) {
      if (rc === startRoom.rc && rr === startRoom.rr) continue;
      if (rc === bossRoom.rc && rr === bossRoom.rr) continue;
      middleRooms.push({ rc, rr });
    }
  }
  const pickedRooms = shuffle(middleRooms);

  // 通常どうぶつ5体を別々のルームに配置
  const regularIds = world.animalIds.filter((id) => id !== world.bossId);
  regularIds.forEach((aid, idx) => {
    const rm = pickedRooms[idx];
    const pos = roomCenter(rm.rc, rm.rr);
    spawns[aid] = pos;
    animalRooms[aid] = rm;
    grid[pos.y][pos.x] = '.';
  });

  // かいふくのいずみ（H）を2か所配置（探索が楽しく安心）
  const healPositions = [];
  const healRooms = [];
  for (let h = 0; h < 2; h++) {
    const rm = pickedRooms[regularIds.length + h];
    if (rm) {
      const pos = roomCenter(rm.rc, rm.rr);
      grid[pos.y][pos.x] = 'H';
      healPositions.push(pos);
      healRooms.push(rm);
    }
  }

  return {
    worldId: world.id,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    gridCols: GRID_COLS,
    gridRows: GRID_ROWS,
    roomW: ROOM_W,
    roomH: ROOM_H,
    map: grid.map((row) => row.join('')),
    spawns,
    animalRooms,
    healPositions,
    healRooms,
    startPos,
    startRoom,
    bossRoom,
    roomLinks,
    visitedRooms: new Set([roomKey(startRoom.rc, startRoom.rr)]),
  };
}

export function getWorldById(id) {
  return WORLDS.find((w) => w.id === id) || WORLDS[0];
}

export function getTile(mapData, x, y) {
  if (!mapData || y < 0 || y >= mapData.height || x < 0 || x >= mapData.width) return '#';
  return mapData.map[y][x] || '#';
}

export function isWalkable(mapData, x, y) {
  const t = getTile(mapData, x, y);
  return t !== '#' && t !== '~';
}
