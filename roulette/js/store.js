/**
 * KirariPick State Store (v2)
 * 参加者リスト（数値範囲／テキスト）、除外設定、履歴、表示設定を localStorage に自動保存
 */
(function (global) {
  'use strict';

  const KP = (global.KirariPick = global.KirariPick || {});
  const STORAGE_KEY = 'kiraripick_v2_state';

  /* 黒文字でも白文字でも映える、明るく爽やかなフェスティバルパレット */
  const PALETTE = [
    '#FF9AA2', '#FFD166', '#8CE99A', '#74C0FC',
    '#C5A3FF', '#FFA8D5', '#FFC078', '#66D9E8',
    '#B2F2BB', '#FCC2D7', '#A5D8FF', '#FFE066'
  ];

  const TEXT_COLOR_PRESETS = [
    { label: '黒', value: '#111827' },
    { label: '濃紺', value: '#1E293B' },
    { label: '白', value: '#FFFFFF' },
    { label: '赤', value: '#B91C1C' },
    { label: '青', value: '#1D4ED8' },
    { label: '黄', value: '#FEF08A' }
  ];

  function uid() {
    return 'i_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
  }

  function buildRangeItems(start, end, prefix, suffix) {
    let s = parseInt(start, 10);
    let e = parseInt(end, 10);
    if (isNaN(s)) s = 1;
    if (isNaN(e)) e = 8;
    if (s > e) {
      const tmp = s;
      s = e;
      e = tmp;
    }
    if (e - s + 1 > 500) e = s + 499;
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

  function createDefaultState() {
    return {
      inputMode: 'range', // 'range' | 'text'
      rangeStart: 1,
      rangeEnd: 8,
      rangePrefix: '',
      rangeSuffix: '班',
      textInput: [
        '1班', '2班', '3班', '4班',
        '5班', '6班', '7班', '8班'
      ].join('\n'),
      allowDuplicate: false,
      activeMode: 'roulette',
      soundEnabled: true,
      cardAutoFlip: false,
      showResultPopup: false,
      v21PopupDefaultSet: true,
      labelTextColor: '#111827',
      resultsPanelOpen: true,
      participants: buildRangeItems(1, 8, '', '班'),
      history: [] // { id, itemId, label, color, mode, timestamp, excluded, autoLast?, note? }
    };
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      const merged = Object.assign(def, parsed);
      /* v2.1: 結果ポップアップは標準OFFへ一度だけ移行（オプションでON可） */
      if (!parsed.v21PopupDefaultSet) {
        merged.showResultPopup = false;
        merged.v21PopupDefaultSet = true;
      }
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
    } catch (_) {}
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
    TEXT_COLOR_PRESETS,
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

    setShowResultPopup(show) {
      state.showResultPopup = Boolean(show);
      emit('popupOption');
    },

    setLabelTextColor(hex) {
      if (!hex) return;
      state.labelTextColor = String(hex);
      emit('textColor');
    },

    setResultsPanelOpen(open) {
      state.resultsPanelOpen = Boolean(open);
      emit('resultsPanel');
    },

    setAllowDuplicate(allow, resetNow) {
      state.allowDuplicate = Boolean(allow);
      if (resetNow) {
        state.participants.forEach((p) => { p.excluded = false; });
        state.history = [];
      }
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
      if (isNaN(e)) e = 8;
      if (s > e) {
        const tmp = s;
        s = e;
        e = tmp;
      }
      if (e - s + 1 > 500) e = s + 499;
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

    /**
     * 当選を記録。重複なしモードで残り1件になった場合は自動的に最後の1件も確定！
     * @returns {{ entry: Object, autoLastEntry: Object|null }}
     */
    recordWin(item, modeId, extra) {
      if (!item) return { entry: null, autoLastEntry: null };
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
        excluded: shouldExclude,
        autoLast: false,
        orderNum: (extra && typeof extra.orderNum === 'number') ? extra.orderNum : null,
        note: extra && extra.note ? String(extra.note) : ''
      };
      state.history.push(entry);

      /* 残り1件だけになったら自動で最後も確定（1択ルーレットを回さない） */
      let autoLastEntry = null;
      if (shouldExclude && !(extra && extra.skipAutoLast)) {
        const left = state.participants.filter((p) => !p.excluded);
        if (left.length === 1 && state.participants.length >= 2) {
          const lastItem = left[0];
          lastItem.excluded = true;
          autoLastEntry = {
            id: uid(),
            itemId: lastItem.id,
            label: lastItem.label,
            color: lastItem.color,
            mode: modeId || state.activeMode,
            timestamp: new Date().toISOString(),
            excluded: true,
            autoLast: true,
            note: '最後の1組（自動確定）'
          };
          state.history.push(autoLastEntry);
        }
      }

      emit('win');
      return { entry, autoLastEntry };
    },

    undoLastWin() {
      if (state.history.length === 0) return null;
      const last = state.history.pop();
      if (last && last.excluded) {
        const target = state.participants.find((p) => p.id === last.itemId);
        if (target) target.excluded = false;
      }
      /* 直前が自動確定のラスト1件だったら、その1つ前も一緒に戻す */
      if (last && last.autoLast && state.history.length > 0) {
        const prev = state.history.pop();
        if (prev && prev.excluded) {
          const t2 = state.participants.find((p) => p.id === prev.itemId);
          if (t2) t2.excluded = false;
        }
        emit('undo');
        return prev;
      }
      emit('undo');
      return last;
    },

    resetHistory() {
      state.participants.forEach((p) => { p.excluded = false; });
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
