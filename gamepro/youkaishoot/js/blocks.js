/**
 * blocks.js
 * Blockly カスタムブロック定義・日本語化・ゲーム実行コードコンパイラ
 */
window.YoukaiApp = window.YoukaiApp || {};

window.YoukaiApp.initBlocks = function () {
  // 1. Blockly メッセージ日本語化（中学生向け）
  if (window.Blockly && Blockly.Msg) {
    Object.assign(Blockly.Msg, {
      DUPLICATE_BLOCK: '複製（コピー）',
      DELETE_BLOCK: 'ブロックを削除',
      DELETE_X_BLOCKS: '%1 個のブロックを削除',
      DELETE_ALL_BLOCKS: '%1 個のブロックをすべて削除しますか？',
      UNDO: '元に戻す',
      REDO: 'やり直す',
      CLEAN_UP: 'ブロックを整理する',
      COLLAPSE_BLOCK: '折りたたむ',
      EXPAND_BLOCK: '展開する',
      DISABLE_BLOCK: '無効にする',
      ENABLE_BLOCK: '有効にする',
      HELP: 'ヘルプ',
      CHANGE_VALUE_TITLE: '数値を入力（半角）：'
    });
  }

  // 不要なコンテキストメニュー項目を非表示
  if (Blockly.ContextMenuRegistry && Blockly.ContextMenuRegistry.registry) {
    const removeMenuIds = [
      'blockInline',
      'blockComment',
      'blockCollapseExpand',
      'blockDisable',
      'blockHelp',
      'collapseWorkspace',
      'expandWorkspace'
    ];
    removeMenuIds.forEach((id) => {
      try {
        if (Blockly.ContextMenuRegistry.registry.getItem(id)) {
          Blockly.ContextMenuRegistry.registry.unregister(id);
        }
      } catch (e) {}
    });
  }

  // 2. ブロック配色（イベント=紫、制御=黄、命令=オレンジ、数値/条件=緑）
  const COL_EVENT = '#6366F1';
  const COL_CTRL = '#EAB308';
  const COL_ACT = '#F97316';
  const COL_VAL = '#16A34A';

  Blockly.defineBlocksWithJsonArray([
    // --- イベントブロック（C型コンテナ） ---
    {
      type: 'event_left_pressed',
      message0: '「◀ 左」が押されているとき %1 %2',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      colour: COL_EVENT
    },
    {
      type: 'event_right_pressed',
      message0: '「右 ▶」が押されているとき %1 %2',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      colour: COL_EVENT
    },
    {
      type: 'event_shoot_pressed',
      message0: '「🧿 お札」が押されたとき %1 %2',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      colour: COL_EVENT
    },
    {
      type: 'event_ofuda_step',
      message0: 'お札が飛んでいるとき（毎コマ） %1 %2',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      colour: COL_EVENT
    },
    {
      type: 'event_youkai_step',
      message0: '妖怪の隊列が動くとき（毎コマ） %1 %2',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      colour: COL_EVENT
    },
    {
      type: 'event_youkai_attack',
      message0: '妖怪の攻撃・防衛チェック（毎コマ） %1 %2',
      args0: [
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      colour: COL_EVENT
    },

    // --- 制御ブロック ---
    {
      type: 'ctrl_if',
      message0: 'もし %1 なら %2 %3',
      args0: [
        { type: 'input_value', name: 'COND', check: 'Boolean' },
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      previousStatement: null,
      nextStatement: null,
      colour: COL_CTRL
    },
    {
      type: 'ctrl_repeat',
      message0: '%1 回くりかえす %2 %3',
      args0: [
        { type: 'input_value', name: 'TIMES', check: 'Number' },
        { type: 'input_dummy' },
        { type: 'input_statement', name: 'DO' }
      ],
      previousStatement: null,
      nextStatement: null,
      colour: COL_CTRL
    },

    // --- 命令ブロック ---
    {
      type: 'act_player_move_x',
      message0: '自機の x を %1 変える',
      args0: [{ type: 'input_value', name: 'DX', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_spawn_ofuda_simple',
      message0: 'お札を 1枚 まっすぐ上に出す',
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_spawn_ofuda',
      message0: '角度 %1 °・速さ %2 で お札を出す',
      args0: [
        { type: 'input_value', name: 'DEG', check: 'Number' },
        { type: 'input_value', name: 'SPEED', check: 'Number' }
      ],
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_ofuda_move_y',
      message0: 'お札の y を %1 変える',
      args0: [{ type: 'input_value', name: 'DY', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_ofuda_move_angle',
      message0: 'お札を 角度θの向きに 速さ %1 で進める',
      args0: [{ type: 'input_value', name: 'SPEED', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_banish_youkai',
      message0: '当たった妖怪を「退散！」させ お札を消す',
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_add_score',
      message0: 'スコアを %1 点ふやす',
      args0: [{ type: 'input_value', name: 'PTS', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_youkai_move_group',
      message0: '妖怪の隊列を 横に %1 動かす',
      args0: [{ type: 'input_value', name: 'SPEED', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_youkai_turn_drop',
      message0: '妖怪の向きを 反転し 下に %1 下げる',
      args0: [{ type: 'input_value', name: 'DROP', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_youkai_drop_scare',
      message0: '確率 %1 ％で おどかし玉を 落とす',
      args0: [{ type: 'input_value', name: 'PCT', check: 'Number' }],
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_player_hit_check',
      message0: 'おどかし玉が 当たったら 集中力 -1',
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },
    {
      type: 'act_game_over_defense',
      message0: '防衛ライン到達で やり直しにする',
      previousStatement: null,
      nextStatement: null,
      colour: COL_ACT
    },

    // --- 値・条件ブロック ---
    {
      type: 'val_player_x',
      message0: '自機の x座標',
      output: 'Number',
      colour: COL_VAL
    },
    {
      type: 'val_ofuda_youkai_dist',
      message0: 'お札と妖怪の きょり',
      output: 'Number',
      colour: COL_VAL
    },
    {
      type: 'val_loop_index',
      message0: 'くりかえし回数 i (0, 1, 2...)',
      output: 'Number',
      colour: COL_VAL
    },
    {
      type: 'val_math_op',
      message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'A', check: 'Number' },
        {
          type: 'field_dropdown',
          name: 'OP',
          options: [
            ['+', '+'],
            ['-', '-'],
            ['×', '*'],
            ['÷', '/']
          ]
        },
        { type: 'input_value', name: 'B', check: 'Number' }
      ],
      inputsInline: true,
      output: 'Number',
      colour: COL_VAL
    },
    {
      type: 'cond_compare',
      message0: '%1 %2 %3',
      args0: [
        { type: 'input_value', name: 'A', check: 'Number' },
        {
          type: 'field_dropdown',
          name: 'OP',
          options: [
            ['<', '<'],
            ['>', '>'],
            ['<=', '<='],
            ['>=', '>='],
            ['=', '===']
          ]
        },
        { type: 'input_value', name: 'B', check: 'Number' }
      ],
      inputsInline: true,
      output: 'Boolean',
      colour: COL_VAL
    },
    {
      type: 'cond_youkai_edge',
      message0: '妖怪が 画面の端に ついた',
      output: 'Boolean',
      colour: COL_VAL
    },
    {
      type: 'cond_youkai_defense',
      message0: '妖怪が 防衛ラインに きた',
      output: 'Boolean',
      colour: COL_VAL
    }
  ]);

  // 3. ジェネレータ定義（Blockly v9〜v12互換）
  const gen = new Blockly.Generator('YOUKAI_JS');
  gen.PRECEDENCE = 0;
  gen.forBlock = gen.forBlock || {};

  function reg(type, fn) {
    gen[type] = fn;
    gen.forBlock[type] = fn;
  }

  reg('math_number', function (block) {
    const val = Number(block.getFieldValue('NUM'));
    return [String(Number.isFinite(val) ? val : 0), gen.PRECEDENCE];
  });

  reg('val_player_x', () => ['api.getPlayerX()', gen.PRECEDENCE]);
  reg('val_ofuda_youkai_dist', () => ['api.getNearestDist()', gen.PRECEDENCE]);
  reg('val_loop_index', () => ['(typeof __loopIdx !== "undefined" ? __loopIdx : 0)', gen.PRECEDENCE]);

  reg('val_math_op', function (block) {
    const a = gen.valueToCode(block, 'A', gen.PRECEDENCE) || '0';
    const b = gen.valueToCode(block, 'B', gen.PRECEDENCE) || '0';
    const op = block.getFieldValue('OP') || '+';
    if (op === '/') {
      return [`((Number(${b}) || 0) === 0 ? 0 : (Number(${a}) || 0) / (Number(${b}) || 1))`, gen.PRECEDENCE];
    }
    return [`((Number(${a}) || 0) ${op} (Number(${b}) || 0))`, gen.PRECEDENCE];
  });

  reg('cond_compare', function (block) {
    const a = gen.valueToCode(block, 'A', gen.PRECEDENCE) || '0';
    const b = gen.valueToCode(block, 'B', gen.PRECEDENCE) || '0';
    const op = block.getFieldValue('OP') || '<';
    return [`((Number(${a}) || 0) ${op} (Number(${b}) || 0))`, gen.PRECEDENCE];
  });

  reg('cond_youkai_edge', () => ['api.isYoukaiAtEdge()', gen.PRECEDENCE]);
  reg('cond_youkai_defense', () => ['api.isYoukaiAtDefense()', gen.PRECEDENCE]);

  reg('ctrl_if', function (block) {
    const cond = gen.valueToCode(block, 'COND', gen.PRECEDENCE) || 'false';
    const branch = gen.statementToCode(block, 'DO');
    return `if (${cond}) {\n${branch}}\n`;
  });

  reg('ctrl_repeat', function (block) {
    const times = gen.valueToCode(block, 'TIMES', gen.PRECEDENCE) || '0';
    const branch = gen.statementToCode(block, 'DO');
    return `for (let __loopIdx = 0; __loopIdx < Math.min(Math.max(0, Math.floor(Number(${times}) || 0)), 30); __loopIdx++) {\n${branch}}\n`;
  });

  reg('act_player_move_x', function (block) {
    const dx = gen.valueToCode(block, 'DX', gen.PRECEDENCE) || '0';
    return `api.movePlayerX(Number(${dx}) || 0);\n`;
  });

  reg('act_spawn_ofuda_simple', () => 'api.spawnOfuda(0, 7);\n');

  reg('act_spawn_ofuda', function (block) {
    const deg = gen.valueToCode(block, 'DEG', gen.PRECEDENCE) || '0';
    const spd = gen.valueToCode(block, 'SPEED', gen.PRECEDENCE) || '7';
    return `api.spawnOfuda(Number(${deg}) || 0, Number(${spd}) || 7);\n`;
  });

  reg('act_ofuda_move_y', function (block) {
    const dy = gen.valueToCode(block, 'DY', gen.PRECEDENCE) || '0';
    return `api.moveOfudaY(Number(${dy}) || 0);\n`;
  });

  reg('act_ofuda_move_angle', function (block) {
    const spd = gen.valueToCode(block, 'SPEED', gen.PRECEDENCE) || '7';
    return `api.moveOfudaByAngle(Number(${spd}) || 7);\n`;
  });

  reg('act_banish_youkai', () => 'api.banishNearestYoukai();\n');

  reg('act_add_score', function (block) {
    const pts = gen.valueToCode(block, 'PTS', gen.PRECEDENCE) || '0';
    return `api.addScore(Number(${pts}) || 0);\n`;
  });

  reg('act_youkai_move_group', function (block) {
    const spd = gen.valueToCode(block, 'SPEED', gen.PRECEDENCE) || '1.5';
    return `api.moveYoukaiGroup(Number(${spd}) || 0);\n`;
  });

  reg('act_youkai_turn_drop', function (block) {
    const drop = gen.valueToCode(block, 'DROP', gen.PRECEDENCE) || '20';
    return `api.turnAndDropYoukai(Number(${drop}) || 0);\n`;
  });

  reg('act_youkai_drop_scare', function (block) {
    const pct = gen.valueToCode(block, 'PCT', gen.PRECEDENCE) || '2';
    return `api.dropScareOrb(Number(${pct}) || 0);\n`;
  });

  reg('act_player_hit_check', () => 'api.checkScareHitPlayer();\n');
  reg('act_game_over_defense', () => 'api.checkDefenseBreach();\n');

  // イベントコンテナブロックの登録
  const EVENT_MAP = {
    event_left_pressed: 'onLeft',
    event_right_pressed: 'onRight',
    event_shoot_pressed: 'onShoot',
    event_ofuda_step: 'onOfudaStep',
    event_youkai_step: 'onYoukaiStep',
    event_youkai_attack: 'onYoukaiAttack'
  };

  Object.keys(EVENT_MAP).forEach((type) => {
    reg(type, function (block) {
      const body = gen.statementToCode(block, 'DO');
      const key = EVENT_MAP[type];
      return `handlers.${key}.push(function(api) {\n${body}});\n`;
    });
  });

  gen.scrub_ = function (block, code, opt_thisOnly) {
    const nextBlock = block.nextConnection && block.nextConnection.targetBlock();
    const nextCode = opt_thisOnly ? '' : gen.blockToCode(nextBlock);
    return code + nextCode;
  };

  function compileWorkspace(workspace) {
    const topBlocks = workspace.getTopBlocks(true);
    let script = '';
    let eventCount = 0;

    topBlocks.forEach((blk) => {
      if (EVENT_MAP[blk.type]) {
        eventCount++;
        script += gen.blockToCode(blk) + '\n';
      }
    });

    const handlers = {
      onLeft: [],
      onRight: [],
      onShoot: [],
      onOfudaStep: [],
      onYoukaiStep: [],
      onYoukaiAttack: []
    };

    if (!script.trim()) {
      return { handlers, eventCount };
    }

    try {
      const factory = new Function('handlers', script);
      factory(handlers);
      return { handlers, eventCount, error: null };
    } catch (err) {
      return { handlers, eventCount, error: err };
    }
  }

  return {
    compileWorkspace,
    generator: gen
  };
};
