/**
 * KirariPick Mode Registry
 * 将来の拡張モード（例: ガラポン、レース）を register() だけで追加できるレジストリ
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});
  const modes = [];
  const modeMap = new Map();

  KP.registry = {
    /**
     * 抽選モードを登録する
     * @param {Object} def
     *   id: string ('roulette' | 'slot' | 'cards' | 'amidakuji' | ...)
     *   label: string (短い表示名)
     *   fullLabel: string (説明用の名前)
     *   iconSvg: string (インラインSVGマークアップ)
     *   actionLabel: string (メイン操作ボタンの初期文言)
     *   order: number (表示順)
     *   create: function(container, ctx) => { render, start, stop?, reset?, resize?, destroy?, onStateChange?, getActionState? }
     */
    register(def) {
      if (!def || !def.id || typeof def.create !== 'function') {
        throw new Error('Invalid mode definition');
      }
      if (modeMap.has(def.id)) {
        const idx = modes.findIndex((m) => m.id === def.id);
        modes[idx] = def;
      } else {
        modes.push(def);
      }
      modeMap.set(def.id, def);
      modes.sort((a, b) => (a.order || 99) - (b.order || 99));
    },

    getAll() {
      return modes.slice();
    },

    get(id) {
      return modeMap.get(id) || modes[0] || null;
    }
  };
})(window);
