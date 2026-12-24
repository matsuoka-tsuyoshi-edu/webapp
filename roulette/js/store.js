/**
 * KirariPick State Store
 * 参加者リスト（数値範囲／テキスト）、除外設定、履歴、UI設定を localStorage に自動保存
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});
  const STORAGE_KEY = 'kiraripick_v1_state';

  const PALETTE = [
    '#FF6B6B', '#FFB830', '#20C997', '#4D96FF',
    '#845EF7', '#FF78B4', '#FFA94D', '#38BDF8',
    '#51CF66', '#F06595', '#748FFC', '#FCC419'
  ];

  function uid() {
    return 'i_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
  }

  function createDefaultState() {
    const start = 1;
    const end = 12;
    return {
      inputMode: 'range', // 'range' | 'text'
      rangeStart: start,
      rangeEnd: end,
      rangePrefix: '',
      rangeSuffix: '',
      textInput: [
        'りんごチーム',
        'みかんチーム',
        'ぶどうチーム',
        'めろんチーム',
        'ももチーム',
        'いちごチーム',
        'れもんチーム',
        'さくらチーム'
      ].join('\n'),
      allowDuplicate: false,
      activeMode: 'roulette',
      soundEnabled: true,
      cardAutoFlip: false,
      participants: buildRangeItems(start, end, '', ''),
      history: [] // { id, itemId, label, color, mode, timestamp, excluded }
    };
  }

  function buildRangeItems(start, end, prefix, suffix) {
    let s = parseInt(start, 10);
    let e = parseInt(end, 10);
    if (isNaN(s)) s = 1;
    if (isNaN(e)) e = 12;
    if (s > e) {
      const tmp = s;
      s = e;
      e = tmp;
    }
    /* パフォーマンス保護のため上限 500 */
    if (e - s + 1 > 500) {
      e = s + 499;
    }
    const p = (prefix || '').toString();
    const sf = (suffix || '').toString();
    const items = [];
    for (let n = s; n <= e; n++) {
      items.push({
        id: 'n_' + n + '_' + (n - s),
        label: p + String(n) + sf,
        color: PALETTE[(n - s) % PALETTE.length],
        excluded: false
      });
    }
    return items;
  }

  function buildTextItems(text) {
    const rawLines = (text || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, 500);
    return rawLines.map((label, idx) => ({
      id: uid(),
      label,
      color: PALETTE[idx % PALETTE.length],
      excluded: false
    }));
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      const merged = Object.assign(def, parsed);
      if (!Array.isArray(merged.participants) || merged.participants.length === 0) {
        merged.participants = merged.inputMode === 'text'
          ? buildTextItems(merged.textInput)
          : buildRangeItems(merged.rangeStart, merged.rangeEnd, merged.rangePrefix, merged.rangeSuffix);
      }
      if (!Array.isArray(merged.history)) merged.history = [];
      return merged;
    } catch (_) {
      return createDefaultState();
    }
  }

  const listeners = new Set();
  let state = loadState();

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      /* 容量不足やプライベートモード等の場合は無視 */
    }
  }

  function emit(reason) {
    saveState();
    listeners.forEach((fn) => {
      try {
        fn(state, reason);
      } catch (err) {
        console.error('Store listener error:', err);
      }
    });
  }

  KP.store = {
    PALETTE,
    STORAGE_KEY,

    getState() {
      return state;
    },

    getRemaining() {
      if (state.allowDuplicate) {
        return state.participants.slice();
      }
      return state.participants.filter((p) => !p.excluded);
    },

    getAllParticipants() {
      return state.participants.slice();
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    setMode(modeId) {
      if (state.activeMode === modeId) return;
      state.activeMode = modeId;
      emit('mode');
    },

    setSound(enabled) {
      state.soundEnabled = Boolean(enabled);
      emit('sound');
    },

    setCardAutoFlip(auto) {
      state.cardAutoFlip = Boolean(auto);
      emit('cardOption');
    },

    setAllowDuplicate(allow) {
      state.allowDuplicate = Boolean(allow);
      emit('rule');
    },

    setInputMode(mode) {
      if (mode !== 'range' && mode !== 'text') return;
      state.inputMode = mode;
      emit('inputMode');
    },

    applyRange(start, end, prefix, suffix) {
      let s = parseInt(start, 10);
      let e = parseInt(end, 10);
      if (isNaN(s)) s = 1;
      if (isNaN(e)) e = 12;
      if (s > e) {
        const tmp = s;
        s = e;
        e = tmp;
      }
      if (e - s + 1 > 500) {
        e = s + 499;
      }
      state.inputMode = 'range';
      state.rangeStart = s;
      state.rangeEnd = e;
      state.rangePrefix = (prefix || '').toString();
      state.rangeSuffix = (suffix || '').toString();
      state.participants = buildRangeItems(s, e, state.rangePrefix, state.rangeSuffix);
      state.history = [];
      emit('participants');
      return state.participants.length;
    },

    applyText(text) {
      const items = buildTextItems(text);
      if (items.length === 0) return 0;
      state.inputMode = 'text';
      state.textInput = text;
      state.participants = items;
      state.history = [];
      emit('participants');
      return items.length;
    },

    shuffleParticipants() {
      const arr = state.participants.slice();
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      state.participants = arr;
      emit('participants');
    },

    recordWin(item, modeId) {
      if (!item) return null;
      const shouldExclude = !state.allowDuplicate;
      if (shouldExclude) {
        const target = state.participants.find((p) => p.id === item.id);
        if (target) target.excluded = true;
      }
      const entry = {
        id: uid(),
        itemId: item.id,
        label: item.label,
        color: item.color,
        mode: modeId || state.activeMode,
        timestamp: new Date().toISOString(),
        excluded: shouldExclude
      };
      state.history.push(entry);
      emit('win');
      return entry;
    },

    undoLastWin() {
      if (state.history.length === 0) return null;
      const last = state.history.pop();
      if (last && last.excluded) {
        const target = state.participants.find((p) => p.id === last.itemId);
        if (target) target.excluded = false;
      }
      emit('undo');
      return last;
    },

    resetHistory() {
      state.participants.forEach((p) => {
        p.excluded = false;
      });
      state.history = [];
      emit('reset');
    },

    clearAllData() {
      try {
        global.localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
      state = createDefaultState();
      emit('reset');
    }
  };
})(window);
