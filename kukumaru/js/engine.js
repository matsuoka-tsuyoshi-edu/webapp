(function (global) {
  'use strict';

  var DIFFICULTY_CONFIGS = {
    easy: {
      id: 'easy',
      label: 'じっくり',
      cols: 4,
      rows: 5,
      danCount: 1,
      minPlayable: 4,
      feverGoal: 5,
      cooldownCount: 2,
      rankScale: 0.7
    },
    challenge: {
      id: 'challenge',
      label: 'チャレンジ',
      cols: 4,
      rows: 5,
      danCount: 2,
      minPlayable: 5,
      feverGoal: 5,
      cooldownCount: 2,
      rankScale: 0.85
    },
    hard: {
      id: 'hard',
      label: 'ハード',
      cols: 6,
      rows: 6,
      danCount: 3,
      minPlayable: 6,
      feverGoal: 6,
      cooldownCount: 3,
      rankScale: 1.0
    }
  };

  var FEVER_DURATION = 10.0;    // Seconds
  var FEVER_TIME_BONUS = 5.0;   // +5s added when fever starts
  var COMBO_WINDOW = 6.5;       // Seconds before combo resets
  var HINT_IDLE_TIME = 6.0;     // Subtle auto hint if idle
  var HERO_PAIR_BONUS = 100;    // Extra base points when BOTH factors are target hero dans (W主役)
  var SHOWCASE_DURATION = 0.52; // Seconds to hold & spotlight matched formula before popping

  var STORAGE_PREFIX = 'kukumaru_';
  var SETTINGS_KEY = STORAGE_PREFIX + 'settings_v1';
  var BEST_KEY_PREFIX = STORAGE_PREFIX + 'best_v2_';

  function makePairKey(a, b) {
    var lo = Math.min(a, b);
    var hi = Math.max(a, b);
    return lo + 'x' + hi;
  }

  function shuffleArray(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  /**
   * 小学2年生の九九ルール: かける数・かけられる数はどちらも 2〜9 に限定する
   */
  function isKukuPair(x, y) {
    return x >= 2 && x <= 9 && y >= 2 && y <= 9;
  }

  /**
   * バランスよく3つの主役段を抽選（ハード用: 2〜5から1〜2個 ＋ 6〜9から1〜2個、重複なし）
   */
  function rollBalancedTargetDans() {
    var easy = shuffleArray([2, 3, 4, 5]);
    var hard = shuffleArray([6, 7, 8, 9]);
    var easyCount = Math.random() < 0.5 ? 2 : 1;
    var hardCount = 3 - easyCount;
    return shuffleArray(easy.slice(0, easyCount).concat(hard.slice(0, hardCount)));
  }

  /**
   * チャレンジモード用: 選択グループ（2〜5 または 6〜9）からランダムに2段抽選
   */
  function rollGroupTargetDans(group) {
    var pool = group === 'high' ? [6, 7, 8, 9] : [2, 3, 4, 5];
    return shuffleArray(pool.slice()).slice(0, 2);
  }

  /**
   * ツンツンモード専用: 厳密に ①かけられる数（主役の段）→ ②かける数（2〜9）→ ③答え（①×②） の順で判定
   */
  function evaluateTapFromHero(balls, targetDans) {
    var empty = {
      valid: false, a: 0, b: 0, product: 0, isHard: false, isHeroPair: false,
      text: '', eqIds: {}, wrappedIds: {}, wrappedCount: 0, factorBall: null, productBall: null
    };
    if (!balls || balls.length !== 3) return empty;
    var b0 = balls[0];
    var fac = balls[1];
    var prod = balls[2];
    if (targetDans && targetDans.indexOf(b0.value) === -1) return empty;
    if (!isKukuPair(b0.value, fac.value) || b0.value * fac.value !== prod.value) return empty;

    var lo = Math.min(b0.value, fac.value);
    var hi = Math.max(b0.value, fac.value);
    var isHard = (lo >= 6 && hi >= 6);
    var isHeroPair = !!(targetDans && targetDans.length >= 2 && targetDans.indexOf(fac.value) !== -1);
    var eqIds = {};
    eqIds[b0.id] = 'first';
    eqIds[fac.id] = 'factor';
    eqIds[prod.id] = 'last';
    return {
      valid: true,
      a: b0.value,
      b: fac.value,
      product: prod.value,
      isHard: isHard,
      isHeroPair: isHeroPair,
      text: b0.value + ' × ' + fac.value + ' = ' + prod.value,
      eqIds: eqIds,
      wrappedIds: {},
      wrappedCount: 0,
      factorBall: fac,
      productBall: prod
    };
  }

  /**
   * Suika-game inspired radius scale: larger numbers appear bigger & chunkier.
   */
  function getBallScale(value) {
    var v = Math.min(81, Math.max(2, Number(value) || 2));
    return 0.78 + 0.44 * Math.pow((v - 2) / 79, 0.45);
  }

  function getDivisors2to9(n) {
    var res = [];
    for (var d = 2; d <= 9; d++) {
      if (n % d === 0) {
        var q = n / d;
        if (q >= 2 && q <= 9) {
          res.push(d);
        }
      }
    }
    return res;
  }

  function getRank(score, difficulty, durationMin) {
    var cfg = DIFFICULTY_CONFIGS[difficulty] || DIFFICULTY_CONFIGS.hard;
    var scale = cfg.rankScale * (durationMin || 1);
    if (score >= Math.round(6000 * scale)) return 'S';
    if (score >= Math.round(3800 * scale)) return 'A';
    if (score >= Math.round(2200 * scale)) return 'B';
    if (score >= Math.round(1100 * scale)) return 'C';
    return 'D';
  }

  function KukuEngine(sound, callbacks) {
    this.sound = sound;
    this.cb = callbacks || {};
    this.nextBallId = 1;
    this.mode = 'tap'; // ツンツンモード専用

    var saved = this.loadSettings();
    this.difficulty = saved.difficulty;         // 'easy' | 'challenge' | 'hard'
    this.easyDan = saved.easyDan;               // 2..9
    this.challengeGroup = saved.challengeGroup; // 'low' (2..5) | 'high' (6..9)
    this.durationMin = saved.durationMin;       // 1 | 2 | 3

    var cfg = this.getConfig();
    this.cols = cfg.cols;
    this.rows = cfg.rows;
    this.targetDans = this.computeDefaultTargetDans();

    this.grid = [];
    this.selected = [];
    this.cooldownQueue = []; // Recent { key, label } entries (max per-difficulty cooldownCount)

    this.particles = [];
    this.floaters = [];
    this.shockwaves = [];
    this.clearBeams = [];
    this.tapRipples = [];
    this.clearShowcases = [];
    this.invalidFlashTimer = 0;
    this.lastShowcasePreview = null;
    this.lastCooldownText = '';
    this.hintTriple = null;
    this.hintInfo = null;

    this.phase = 'title'; // 'title' | 'playing' | 'result'
    this.timeLeft = this.durationMin * 60;
    this.score = 0;
    this.bestScore = this.loadBestScore();
    this.newBest = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.clears = 0;
    this.hardCount = 0;
    this.heroPairCount = 0;
    this.feverCount = 0;
    this.feverCharge = 0;
    this.feverTimer = 0;
    this.history = [];

    this.idleTimer = 0;
    this.manualHintTimer = 0;
    this.shuffleCooldown = 0;
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.lastTickSec = 6;
    this.bonusTimeFlash = 0;
    this.elapsed = 0;

    // Layout metrics set by renderer
    this.layout = {
      width: 400,
      height: 400,
      dx: 56,
      dy: 48,
      radius: 26,
      originX: 40,
      originY: 40
    };

    this.initBoard(true);
  }

  KukuEngine.prototype.getConfig = function () {
    return DIFFICULTY_CONFIGS[this.difficulty] || DIFFICULTY_CONFIGS.easy;
  };

  KukuEngine.prototype.getTotalTime = function () {
    return this.durationMin * 60.0;
  };

  KukuEngine.prototype.getFeverGoal = function () {
    return this.getConfig().feverGoal;
  };

  KukuEngine.prototype.getCooldownCount = function () {
    return this.getConfig().cooldownCount || 2;
  };

  KukuEngine.prototype.computeDefaultTargetDans = function () {
    if (this.difficulty === 'easy') return [this.easyDan];
    if (this.difficulty === 'challenge') return rollGroupTargetDans(this.challengeGroup);
    return rollBalancedTargetDans();
  };

  KukuEngine.prototype.loadSettings = function () {
    var def = {
      difficulty: 'easy',
      easyDan: 2,
      challengeGroup: 'low',
      durationMin: 1
    };
    try {
      var raw = global.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return def;
      var parsed = JSON.parse(raw);
      if (parsed.difficulty === 'easy' || parsed.difficulty === 'challenge' || parsed.difficulty === 'hard') {
        def.difficulty = parsed.difficulty;
      }
      var ed = parseInt(parsed.easyDan, 10);
      if (ed >= 2 && ed <= 9) def.easyDan = ed;
      if (parsed.challengeGroup === 'low' || parsed.challengeGroup === 'high') {
        def.challengeGroup = parsed.challengeGroup;
      }
      var dm = parseInt(parsed.durationMin, 10);
      if (dm === 1 || dm === 2 || dm === 3) def.durationMin = dm;
    } catch (e) {}
    return def;
  };

  KukuEngine.prototype.saveSettings = function () {
    try {
      global.localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        difficulty: this.difficulty,
        easyDan: this.easyDan,
        challengeGroup: this.challengeGroup,
        durationMin: this.durationMin
      }));
    } catch (e) {}
  };

  KukuEngine.prototype.getBestKey = function () {
    var sub = this.difficulty === 'easy'
      ? ('d' + this.easyDan)
      : (this.difficulty === 'challenge' ? this.challengeGroup : 'all');
    return BEST_KEY_PREFIX + this.difficulty + '_' + sub + '_' + this.durationMin + 'm';
  };

  KukuEngine.prototype.loadBestScore = function () {
    try {
      var val = parseInt(global.localStorage.getItem(this.getBestKey()), 10);
      return isNaN(val) ? 0 : Math.max(0, val);
    } catch (e) {
      return 0;
    }
  };

  KukuEngine.prototype.saveBestScore = function (val) {
    try {
      global.localStorage.setItem(this.getBestKey(), String(val));
    } catch (e) {}
  };

  KukuEngine.prototype.applySettings = function (patch) {
    var changedBoardSize = false;
    if (patch.difficulty && DIFFICULTY_CONFIGS[patch.difficulty]) {
      if (this.difficulty !== patch.difficulty) {
        this.difficulty = patch.difficulty;
        changedBoardSize = true;
      }
    }
    if (patch.easyDan !== undefined) {
      var ed = parseInt(patch.easyDan, 10);
      if (ed >= 2 && ed <= 9) this.easyDan = ed;
    }
    if (patch.challengeGroup === 'low' || patch.challengeGroup === 'high') {
      this.challengeGroup = patch.challengeGroup;
    }
    if (patch.durationMin !== undefined) {
      var dm = parseInt(patch.durationMin, 10);
      if (dm === 1 || dm === 2 || dm === 3) this.durationMin = dm;
    }

    var cfg = this.getConfig();
    this.cols = cfg.cols;
    this.rows = cfg.rows;
    this.targetDans = this.computeDefaultTargetDans();
    this.timeLeft = this.getTotalTime();
    this.bestScore = this.loadBestScore();
    this.saveSettings();

    if (this.phase === 'title') {
      this.cooldownQueue = [];
      this.initBoard(true);
    }
    this.emitHUD();
    this.emitEquation();
    if (changedBoardSize && this.cb.onBoardConfigChange) {
      this.cb.onBoardConfigChange(cfg);
    }
  };

  KukuEngine.prototype.getCooldownRemaining = function (a, b) {
    var key = makePairKey(a, b);
    var idx = -1;
    for (var i = 0; i < this.cooldownQueue.length; i++) {
      if (this.cooldownQueue[i].key === key) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return 0;
    var rem = this.getCooldownCount() - (this.cooldownQueue.length - 1 - idx);
    return rem > 0 ? rem : 0;
  };

  KukuEngine.prototype.getCooldownList = function () {
    var out = [];
    var len = this.cooldownQueue.length;
    var maxCd = this.getCooldownCount();
    for (var i = len - 1; i >= 0; i--) {
      var entry = this.cooldownQueue[i];
      var rem = maxCd - (len - 1 - i);
      if (rem > 0) {
        out.push({
          key: entry.key,
          label: entry.label,
          remaining: rem
        });
      }
    }
    return out;
  };

  KukuEngine.prototype.slotToXY = function (r, c) {
    var l = this.layout;
    var offset = (r % 2 === 1) ? l.dx * 0.5 : 0;
    return {
      x: l.originX + c * l.dx + offset,
      y: l.originY + r * l.dy
    };
  };

  KukuEngine.prototype.updateLayout = function (layout) {
    this.layout = layout;
    for (var r = 0; r < this.rows; r++) {
      for (var c = 0; c < this.cols; c++) {
        var b = this.grid[r] && this.grid[r][c];
        if (!b) continue;
        var pos = this.slotToXY(r, c);
        b.targetX = pos.x;
        b.targetY = pos.y;
        b.x = pos.x;
        b.y = pos.y;
        b.vy = 0;
      }
    }
  };

  KukuEngine.prototype.createBall = function (r, c, kind, value, dropOffset) {
    var pos = this.slotToXY(r, c);
    return {
      id: this.nextBallId++,
      r: r,
      c: c,
      kind: kind, // 'factor' | 'answer'
      value: value,
      x: pos.x,
      y: pos.y - (dropOffset || 0),
      targetX: pos.x,
      targetY: pos.y,
      vx: 0,
      vy: 0,
      scaleX: 1,
      scaleY: 1,
      rot: 0,
      vrot: 0,
      phase: Math.random() * Math.PI * 2,
      spawnScale: dropOffset > 0 ? 0.9 : 1,
      errorFlash: 0,
      landed: !(dropOffset > 0)
    };
  };

  KukuEngine.prototype.isTargetDan = function (v) {
    return this.targetDans && this.targetDans.indexOf(v) !== -1;
  };

  KukuEngine.prototype.getBoardStats = function () {
    var total = 0;
    var answers = 0;
    var heroes = 0;
    var others = 0;
    var factors = [];
    var answerValues = [];
    var heroCounts = {};
    var factorCounts = {};
    for (var d = 2; d <= 9; d++) factorCounts[d] = 0;
    for (var hd = 0; hd < this.targetDans.length; hd++) heroCounts[this.targetDans[hd]] = 0;

    for (var r = 0; r < this.rows; r++) {
      for (var c = 0; c < this.cols; c++) {
        var b = this.grid[r] && this.grid[r][c];
        if (!b) continue;
        total++;
        if (b.kind === 'answer') {
          answers++;
          answerValues.push(b.value);
        } else {
          factors.push(b.value);
          factorCounts[b.value] = (factorCounts[b.value] || 0) + 1;
          if (this.isTargetDan(b.value)) {
            heroes++;
            heroCounts[b.value] = (heroCounts[b.value] || 0) + 1;
          } else {
            others++;
          }
        }
      }
    }
    return {
      total: total,
      answers: answers,
      heroes: heroes,
      others: others,
      factors: factors,
      answerValues: answerValues,
      heroCounts: heroCounts,
      factorCounts: factorCounts
    };
  };

  KukuEngine.prototype.pickBallSpec = function () {
    var stats = this.getBoardStats();
    var targetTotal = this.cols * this.rows;
    var heroRatio = this.difficulty === 'easy' ? 0.30 : (this.difficulty === 'challenge' ? 0.36 : 0.38);
    var ansRatio = this.difficulty === 'easy' ? 0.35 : 0.32;
    var targetHeroes = Math.round(targetTotal * heroRatio);
    var targetAnswers = Math.round(targetTotal * ansRatio);
    var targetOthers = targetTotal - targetHeroes - targetAnswers;

    var dHero = Math.max(0.2, targetHeroes - stats.heroes);
    var dAns = Math.max(0.2, targetAnswers - stats.answers);
    var dOther = Math.max(0.2, targetOthers - stats.others);
    var sumD = dHero + dAns + dOther;
    var roll = Math.random() * sumD;

    var dans = this.targetDans;

    if (roll < dHero) {
      // Spawn one of the hero target dans, balancing evenly across them
      var wSum = 0;
      var ws = [];
      for (var i = 0; i < dans.length; i++) {
        var w = 1 / (1 + (stats.heroCounts[dans[i]] || 0) * 0.55);
        ws.push(w);
        wSum += w;
      }
      var rPick = Math.random() * wSum;
      var acc = 0;
      for (var j = 0; j < dans.length; j++) {
        acc += ws[j];
        if (rPick <= acc) return { kind: 'factor', value: dans[j] };
      }
      return { kind: 'factor', value: dans[0] };
    }

    if (roll < dHero + dAns) {
      // Prefer products that are NOT currently on cooldown
      for (var tries = 0; tries < 5; tries++) {
        var hd = dans[randInt(0, dans.length - 1)];
        var partner = (stats.factors.length >= 1 && Math.random() < 0.68)
          ? stats.factors[randInt(0, stats.factors.length - 1)]
          : randInt(2, 9);
        if (isKukuPair(hd, partner)) {
          if (this.getCooldownRemaining(hd, partner) === 0 || tries === 4) {
            return { kind: 'answer', value: hd * partner };
          }
        }
      }
      var hd2 = dans[randInt(0, dans.length - 1)];
      return { kind: 'answer', value: hd2 * randInt(2, 9) };
    }

    // Spawn a partner factor (2..9, preferring divisors of active answers)
    var nonHeroes = [];
    for (var f = 2; f <= 9; f++) {
      if (!this.isTargetDan(f)) nonHeroes.push(f);
    }
    if (stats.answerValues.length > 0 && Math.random() < 0.72) {
      var weights = {};
      var sumW = 0;
      for (var ai = 0; ai < stats.answerValues.length; ai++) {
        var divs = getDivisors2to9(stats.answerValues[ai]);
        for (var di = 0; di < divs.length; di++) {
          var dv = divs[di];
          if (this.isTargetDan(dv) && this.difficulty !== 'easy') continue;
          var damp = 1 / (1 + Math.max(0, (stats.factorCounts[dv] || 0) - 2) * 0.5);
          weights[dv] = (weights[dv] || 0) + damp;
        }
      }
      var keys = Object.keys(weights);
      for (var ki = 0; ki < keys.length; ki++) sumW += weights[keys[ki]];
      if (sumW > 0) {
        var pick = Math.random() * sumW;
        var pAcc = 0;
        for (var m = 0; m < keys.length; m++) {
          pAcc += weights[keys[m]];
          if (pick <= pAcc) return { kind: 'factor', value: parseInt(keys[m], 10) };
        }
      }
    }
    if (this.difficulty === 'easy') {
      return { kind: 'factor', value: randInt(2, 9) };
    }
    return { kind: 'factor', value: nonHeroes[randInt(0, nonHeroes.length - 1)] || randInt(2, 9) };
  };

  KukuEngine.prototype.initBoard = function (instant) {
    var cfg = this.getConfig();
    this.cols = cfg.cols;
    this.rows = cfg.rows;
    this.grid = [];
    for (var r = 0; r < this.rows; r++) {
      this.grid[r] = new Array(this.cols);
    }

    for (var r2 = 0; r2 < this.rows; r2++) {
      for (var c2 = 0; c2 < this.cols; c2++) {
        var spec = this.pickBallSpec();
        var drop = instant ? 0 : (this.layout.dy * (this.rows - r2 + 1.5) + c2 * 18);
        this.grid[r2][c2] = this.createBall(r2, c2, spec.kind, spec.value, drop);
      }
    }

    this.ensurePlayable(cfg.minPlayable);
    if (instant) {
      for (var r3 = 0; r3 < this.rows; r3++) {
        for (var c3 = 0; c3 < this.cols; c3++) {
          var b = this.grid[r3][c3];
          var pos = this.slotToXY(r3, c3);
          b.x = b.targetX = pos.x;
          b.y = b.targetY = pos.y;
          b.landed = true;
          b.vy = 0;
        }
      }
    }
    this.selected = [];
    this.hintTriple = null;
    this.hintInfo = null;
  };

  KukuEngine.prototype.findAllValidTriples = function (limit, ignoreCooldown) {
    var results = [];
    var maxItems = limit || 80;
    var flat = [];
    for (var fr = 0; fr < this.rows; fr++) {
      for (var fc = 0; fc < this.cols; fc++) {
        if (this.grid[fr] && this.grid[fr][fc] && !this.grid[fr][fc].clearing) {
          flat.push(this.grid[fr][fc]);
        }
      }
    }
    var n = flat.length;
    for (var i = 0; i < n; i++) {
      var ba = flat[i];
      if (!this.isTargetDan(ba.value)) continue;
      for (var j = 0; j < n; j++) {
        if (j === i) continue;
        var bb = flat[j];
        if (!isKukuPair(ba.value, bb.value)) continue;
        if (!ignoreCooldown && this.getCooldownRemaining(ba.value, bb.value) > 0) continue;
        var prodAB = ba.value * bb.value;
        for (var k = 0; k < n; k++) {
          if (k === i || k === j) continue;
          var bc = flat[k];
          if (bc.value === prodAB) {
            var evTap = evaluateTapFromHero([ba, bb, bc], this.targetDans);
            if (evTap.valid) {
              results.push({ balls: [ba, bb, bc], eval: evTap });
              if (results.length >= maxItems) return results;
            }
          }
        }
      }
    }
    return results;
  };

  KukuEngine.prototype.ensurePlayable = function (minCount) {
    var guard = 0;
    while (guard < 14) {
      var list = this.findAllValidTriples(Math.max(minCount, 6), false);
      if (list.length >= minCount) return list;

      var flat = [];
      for (var rr = 0; rr < this.rows; rr++) {
        for (var cc = 0; cc < this.cols; cc++) {
          if (this.grid[rr][cc] && !this.grid[rr][cc].clearing) flat.push(this.grid[rr][cc]);
        }
      }
      if (flat.length < 3) break;

      var picked = [];
      while (picked.length < 3) {
        var cand = flat[randInt(0, flat.length - 1)];
        if (picked.indexOf(cand) === -1) picked.push(cand);
      }

      var heroVal = this.targetDans[randInt(0, this.targetDans.length - 1)];
      var partnerCandidates = [];
      for (var pv = 2; pv <= 9; pv++) {
        if (this.getCooldownRemaining(heroVal, pv) === 0) {
          partnerCandidates.push(pv);
        }
      }
      var partnerVal = partnerCandidates.length > 0
        ? partnerCandidates[randInt(0, partnerCandidates.length - 1)]
        : randInt(2, 9);

      var order = [
        { kind: 'factor', value: heroVal },
        { kind: 'factor', value: partnerVal },
        { kind: 'answer', value: heroVal * partnerVal }
      ];
      if (Math.random() < 0.45) {
        var tp = order[1];
        order[1] = order[2];
        order[2] = tp;
      }
      for (var t = 0; t < 3; t++) {
        picked[t].kind = order[t].kind;
        picked[t].value = order[t].value;
      }
      guard++;
    }
    return this.findAllValidTriples(12, false);
  };

  KukuEngine.prototype.startGame = function (presetDans) {
    var cfg = this.getConfig();
    this.cols = cfg.cols;
    this.rows = cfg.rows;
    if (presetDans && presetDans.length > 0) {
      this.targetDans = presetDans.slice();
    } else {
      this.targetDans = this.computeDefaultTargetDans();
    }
    this.phase = 'playing';
    this.timeLeft = this.getTotalTime();
    this.score = 0;
    this.newBest = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.clears = 0;
    this.hardCount = 0;
    this.heroPairCount = 0;
    this.feverCount = 0;
    this.feverCharge = 0;
    this.feverTimer = 0;
    this.history = [];
    this.cooldownQueue = [];
    this.idleTimer = 0;
    this.hintTriple = null;
    this.hintInfo = null;
    this.manualHintTimer = 0;
    this.shuffleCooldown = 0;
    this.lastTickSec = 6;
    this.bonusTimeFlash = 0;
    this.particles = [];
    this.floaters = [];
    this.shockwaves = [];
    this.clearBeams = [];
    this.tapRipples = [];
    this.clearShowcases = [];
    this.invalidFlashTimer = 0;
    this.lastShowcasePreview = null;
    this.lastCooldownText = '';
    this.selected = [];
    this.bestScore = this.loadBestScore();

    if (this.cb.onBoardConfigChange) this.cb.onBoardConfigChange(cfg);
    this.initBoard(false);
    this.sound && this.sound.unlock();
    this.emitHUD();
    this.emitEquation();
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('playing');
  };

  KukuEngine.prototype.toTitle = function () {
    this.phase = 'title';
    this.selected = [];
    this.cooldownQueue = [];
    this.feverTimer = 0;
    this.hintTriple = null;
    this.hintInfo = null;
    this.clearShowcases = [];
    this.lastShowcasePreview = null;
    this.lastCooldownText = '';
    this.timeLeft = this.getTotalTime();
    this.bestScore = this.loadBestScore();
    this.emitHUD();
    this.emitEquation();
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('title');
  };

  KukuEngine.prototype.endGame = function () {
    this.phase = 'result';
    this.timeLeft = 0;
    this.selected = [];
    this.feverTimer = 0;
    this.hintTriple = null;
    this.hintInfo = null;
    this.clearShowcases = [];
    this.lastShowcasePreview = null;
    this.lastCooldownText = '';
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.newBest = true;
      this.saveBestScore(this.bestScore);
    }
    this.sound && this.sound.playTimeUp();
    this.emitHUD();
    if (this.cb.onResult) {
      this.cb.onResult({
        score: this.score,
        bestScore: this.bestScore,
        newBest: this.newBest,
        rank: getRank(this.score, this.difficulty, this.durationMin),
        clears: this.clears,
        maxCombo: this.maxCombo,
        hardCount: this.hardCount,
        feverCount: this.feverCount,
        heroPairCount: this.heroPairCount,
        targetDans: this.targetDans.slice(),
        history: this.history.slice(-18),
        difficulty: this.difficulty,
        difficultyLabel: this.getConfig().label,
        durationMin: this.durationMin
      });
    }
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('result');
  };

  KukuEngine.prototype.shuffleBoard = function (isAuto) {
    if (this.phase !== 'playing') return;
    if (!isAuto && this.shuffleCooldown > 0) return;

    this.shuffleCooldown = 0.55;
    this.selected = [];
    this.hintTriple = null;
    this.hintInfo = null;
    this.idleTimer = 0;
    this.manualHintTimer = 0;
    this.lastShowcasePreview = null;
    this.lastCooldownText = '';

    if (this.clearShowcases && this.clearShowcases.length > 0) {
      for (var sc = 0; sc < this.clearShowcases.length; sc++) {
        var scBalls = this.clearShowcases[sc].balls;
        for (var sb = 0; sb < scBalls.length; sb++) {
          scBalls[sb].clearing = false;
        }
      }
      this.clearShowcases = [];
    }

    var all = [];
    for (var r = 0; r < this.rows; r++) {
      for (var c = 0; c < this.cols; c++) {
        if (this.grid[r][c]) all.push(this.grid[r][c]);
      }
    }
    shuffleArray(all);

    var idx = 0;
    for (var r2 = 0; r2 < this.rows; r2++) {
      for (var c2 = 0; c2 < this.cols; c2++) {
        var b = all[idx++];
        b.r = r2;
        b.c = c2;
        var pos = this.slotToXY(r2, c2);
        b.targetX = pos.x;
        b.targetY = pos.y;
        b.vy = -(this.layout.radius * (6 + Math.random() * 6));
        b.y = Math.min(b.y, pos.y) - (8 + Math.random() * 14);
        b.vrot = (Math.random() - 0.5) * 9;
        b.landed = false;
        this.grid[r2][c2] = b;
      }
    }

    this.ensurePlayable(this.getConfig().minPlayable);
    this.sound && this.sound.playShuffle();
    this.addFloater(
      this.layout.width * 0.5,
      this.layout.height * 0.5,
      isAuto ? 'じどうシャッフル!' : 'シャッフル!',
      '#e07b00',
      this.layout.radius * 0.95
    );
    this.emitEquation();
  };

  KukuEngine.prototype.triggerHint = function () {
    if (this.phase !== 'playing') return;
    var list = this.findAllValidTriples(80, false);
    if (list.length === 0) {
      this.shuffleBoard(true);
      return;
    }
    var pick = list[randInt(0, list.length - 1)];
    this.hintTriple = pick.balls;
    this.hintInfo = pick;
    this.manualHintTimer = 4.5;
    this.sound && this.sound.playSelect(0, false);
  };

  KukuEngine.prototype.findBallAt = function (x, y, extraFactor) {
    var scaleExtra = extraFactor || 1.15;
    var best = null;
    var bestNorm = 1.0001;
    var bestRadius = Infinity;
    for (var r = 0; r < this.rows; r++) {
      for (var c = 0; c < this.cols; c++) {
        var b = this.grid[r] && this.grid[r][c];
        if (!b || b.clearing) continue;
        var bRad = this.layout.radius * getBallScale(b.value);
        var hitR = Math.max(this.layout.radius * 0.92, bRad * scaleExtra);
        var dx = x - b.x;
        var dy = y - b.y;
        var norm = Math.hypot(dx, dy) / hitR;
        if (norm <= 1.0) {
          if (norm < bestNorm - 0.04 || (Math.abs(norm - bestNorm) <= 0.04 && bRad < bestRadius)) {
            bestNorm = norm;
            bestRadius = bRad;
            best = b;
          }
        }
      }
    }
    return best;
  };

  KukuEngine.prototype.addTapRipple = function (x, y, color) {
    this.tapRipples.push({
      x: x,
      y: y,
      r: this.layout.radius * 0.72,
      maxR: this.layout.radius * 1.65,
      color: color || '#38a3f1',
      life: 0.28,
      maxLife: 0.28
    });
  };

  KukuEngine.prototype.onPointerDown = function (x, y) {
    if (this.phase !== 'playing') return;
    this.sound && this.sound.unlock();

    if (this.invalidFlashTimer > 0) {
      this.invalidFlashTimer = 0;
      this.lastCooldownText = '';
      this.selected = [];
    }

    var tapped = this.findBallAt(x, y, 1.28);
    if (!tapped) return;

    var existingIdx = -1;
    for (var i = 0; i < this.selected.length; i++) {
      if (this.selected[i].id === tapped.id) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx !== -1) {
      this.selected.splice(existingIdx, 1);
      tapped.scaleX = 0.92;
      tapped.scaleY = 1.08;
      this.sound && this.sound.playTone(360, 0.06, 'sine', 0.08, 0, 290);
      this.emitEquation();
      return;
    }

    if (this.selected.length === 0 && !this.isTargetDan(tapped.value)) {
      tapped.errorFlash = 0.28;
      tapped.scaleX = 1.12;
      tapped.scaleY = 0.88;
      this.sound && this.sound.playInvalid();
      if (this.cb.onNeedTargetDan) this.cb.onNeedTargetDan(this.targetDans);
      return;
    }

    if (this.selected.length === 1 && !isKukuPair(this.selected[0].value, tapped.value)) {
      tapped.errorFlash = 0.28;
      tapped.scaleX = 1.12;
      tapped.scaleY = 0.88;
      this.sound && this.sound.playInvalid();
      if (this.cb.onNeedFactor) this.cb.onNeedFactor();
      return;
    }

    this.selected.push(tapped);
    tapped.scaleX = 1.26;
    tapped.scaleY = 0.80;
    this.addTapRipple(tapped.x, tapped.y, this.isTargetDan(tapped.value) ? '#f5a623' : '#38a3f1');

    if (this.selected.length < 3) {
      this.sound && this.sound.playSelect(this.selected.length - 1, false);
      this.emitEquation();
      return;
    }

    var b0 = this.selected[0];
    var b1 = this.selected[1];
    var b2 = this.selected[2];
    var evTap = evaluateTapFromHero([b0, b1, b2], this.targetDans);

    if (evTap.valid) {
      var cdRem = this.getCooldownRemaining(evTap.a, evTap.b);
      if (cdRem > 0) {
        // Blocked by same-kuku cooldown!
        this.sound && this.sound.playInvalid();
        for (var cIdx = 0; cIdx < 3; cIdx++) {
          this.selected[cIdx].errorFlash = 0.42;
          this.selected[cIdx].scaleX = 1.1;
          this.selected[cIdx].scaleY = 0.92;
        }
        this.lastCooldownText = evTap.a + '×' + evTap.b + ' はおやすみ中！（あと' + cdRem + '回）';
        this.triggerShake(0.14, 3.6);
        this.invalidFlashTimer = 0.65;
        if (this.cb.onCooldownBlocked) {
          this.cb.onCooldownBlocked(evTap, cdRem);
        }
        this.emitEquation();
        return;
      }
      this.resolveMatch([b0, b1, b2], evTap);
      this.emitEquation();
    } else {
      this.lastCooldownText = '';
      this.sound && this.sound.playInvalid();
      for (var j = 0; j < 3; j++) {
        this.selected[j].errorFlash = 0.34;
        this.selected[j].scaleX = 1.12;
        this.selected[j].scaleY = 0.9;
      }
      this.triggerShake(0.14, 4.0);
      this.invalidFlashTimer = 0.34;
      this.emitEquation();
    }
  };

  KukuEngine.prototype.onPointerMove = function () {};
  KukuEngine.prototype.onPointerUp = function () {};

  KukuEngine.prototype.resolveMatch = function (balls, ev) {
    this.selected = [];
    this.lastCooldownText = '';
    this.hintTriple = null;
    this.hintInfo = null;
    this.idleTimer = 0;
    this.manualHintTimer = 0;

    // Push into cooldown queue (normalized key for rule check, actual tapped order for display)
    var pKey = makePairKey(ev.a, ev.b);
    this.cooldownQueue.push({
      key: pKey,
      label: ev.a + '×' + ev.b
    });
    var maxCd = this.getCooldownCount();
    while (this.cooldownQueue.length > maxCd) {
      this.cooldownQueue.shift();
    }

    var inFever = this.feverTimer > 0;
    var feverGoal = this.getFeverGoal();

    this.clears++;
    this.combo++;
    this.comboTimer = COMBO_WINDOW;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    var isHeroPair = !!(ev.isHeroPair && this.targetDans.length >= 2);
    ev.isHeroPair = isHeroPair;
    var heroBonus = isHeroPair ? HERO_PAIR_BONUS : 0;
    if (isHeroPair) this.heroPairCount++;

    var base = 100 + Math.min(this.combo - 1, 15) * 20 + heroBonus;
    var mult = 1;
    if (ev.isHard) {
      mult *= 2;
      this.hardCount++;
    }
    if (inFever) {
      mult *= 3;
    }
    var gained = Math.round(base * mult);
    this.score += gained;

    this.history.push({ text: ev.a + '×' + ev.b + '=' + ev.product, isHard: ev.isHard || isHeroPair });

    for (var i = 0; i < balls.length; i++) {
      balls[i].clearing = true;
      balls[i].scaleX = 1.15;
      balls[i].scaleY = 1.15;
    }

    var labelText = ev.text
      + (isHeroPair ? (' ★Wしゅやく+' + (heroBonus * mult)) : '')
      + (ev.isHard ? ' ×2' : '');

    this.clearShowcases.push({
      balls: balls.slice(),
      eval: ev,
      gained: gained,
      inFever: inFever,
      timer: SHOWCASE_DURATION,
      maxTimer: SHOWCASE_DURATION,
      label: labelText,
      color: (ev.isHard || isHeroPair) ? '#f5a623' : (inFever ? '#ff5d8f' : '#22b573')
    });

    this.lastShowcasePreview = {
      state: (ev.isHard || isHeroPair) ? 'hard' : 'valid',
      values: balls.map(function (b) { return b.value; }),
      text: labelText,
      slots: { first: String(ev.a), factor: String(ev.b), prod: String(ev.product) },
      hint: isHeroPair ? ('★Wしゅやく +' + (heroBonus * mult) + '!') : (ev.isHard ? 'むずかしい ×2!' : 'せいかい！ +' + gained),
      matches: [],
      ballGroupMap: {},
      wrappedIds: {},
      eqIds: ev.eqIds || {}
    };

    if (this.cb.onBonusToast) {
      if (isHeroPair && ev.isHard) {
        this.cb.onBonusToast('Wしゅやく+' + (heroBonus * mult) + ' & むずかしい×2!');
      } else if (isHeroPair) {
        this.cb.onBonusToast('★Wしゅやくボーナス +' + (heroBonus * mult) + '!');
      } else if (ev.isHard) {
        this.cb.onBonusToast('むずかしい ×2! ' + ev.text);
      }
    }

    var feverTriggered = false;
    if (!inFever) {
      this.feverCharge += 1;
      if (this.feverCharge >= feverGoal) {
        this.feverCharge = 0;
        this.feverTimer = FEVER_DURATION;
        this.timeLeft = Math.min(240, this.timeLeft + FEVER_TIME_BONUS);
        this.bonusTimeFlash = 1.1;
        this.feverCount++;
        feverTriggered = true;
        this.lastTickSec = 6;
        this.triggerShake(0.32, 8);
        if (this.cb.onFeverToast) this.cb.onFeverToast('FEVER ×3! +5びょう!');
      }
    }

    if (ev.isHard) {
      this.triggerShake(0.18, 5);
    }

    if (feverTriggered) {
      this.sound && this.sound.playFever();
    } else {
      this.sound && this.sound.playMatch(this.combo, ev.isHard, inFever);
    }

    this.emitEquation();
    this.emitHUD();
  };

  KukuEngine.prototype.finalizeShowcase = function (sc) {
    var balls = sc.balls;
    var ev = sc.eval;
    var inFever = sc.inFever;
    var gained = sc.gained;
    var colors = ['#ff8fb1', '#6ec6f8', '#ffe055', '#5de3a0', '#c7a4ff'];

    var cx = 0;
    var cy = 0;
    for (var ci = 0; ci < balls.length; ci++) {
      cx += balls[ci].x;
      cy += balls[ci].y;
    }
    cx /= balls.length;
    cy /= balls.length;

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      var count = ev.isHard ? 14 : 9;
      for (var p = 0; p < count; p++) {
        var ang = (Math.PI * 2 * p) / count + (Math.random() - 0.5) * 0.4;
        var spd = this.layout.radius * (3.2 + Math.random() * 4.8);
        this.particles.push({
          x: b.x,
          y: b.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          size: 3.5 + Math.random() * (ev.isHard ? 5.2 : 3.5),
          color: (ev.isHard || b.value >= 20) ? (p % 2 === 0 ? '#ffd83b' : '#ff9820') : colors[p % colors.length],
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          star: (ev.isHard || b.value >= 20 || (p % 3 === 0))
        });
      }
      if (this.grid[b.r] && this.grid[b.r][b.c] && this.grid[b.r][b.c].id === b.id) {
        this.grid[b.r][b.c] = null;
      }
    }

    var beamPts = [];
    for (var bp = 0; bp < balls.length; bp++) {
      beamPts.push({ x: balls[bp].x, y: balls[bp].y, value: balls[bp].value });
    }
    this.clearBeams.push({
      pts: beamPts,
      color: sc.color,
      isHard: ev.isHard,
      life: 0.28,
      maxLife: 0.28
    });

    this.shockwaves.push({
      x: cx,
      y: cy,
      r: this.layout.radius * 0.8,
      maxR: this.layout.radius * (ev.isHard ? 4.0 : 2.9),
      color: sc.color,
      life: ev.isHard ? 0.44 : 0.32,
      maxLife: ev.isHard ? 0.44 : 0.32
    });

    this.addFloater(cx, cy - 8, ev.text, ev.isHard ? '#b85c00' : '#0f7348', this.layout.radius * 0.60);
    this.addFloater(cx, cy + 16, '+' + gained, inFever ? '#e03e75' : (ev.isHard ? '#e07b00' : '#1b76c2'), this.layout.radius * 0.78);

    this.refillColumns();

    if (this.clearShowcases.length === 0) {
      this.lastShowcasePreview = null;
      if (this.selected.length === 0) this.emitEquation();
    }
    if (this.findAllValidTriples(1, false).length === 0) {
      this.shuffleBoard(true);
    }
  };

  KukuEngine.prototype.refillColumns = function () {
    for (var c = 0; c < this.cols; c++) {
      var survivors = [];
      for (var r = this.rows - 1; r >= 0; r--) {
        if (this.grid[r][c]) {
          survivors.push(this.grid[r][c]);
          this.grid[r][c] = null;
        }
      }
      var writeR = this.rows - 1;
      for (var i = 0; i < survivors.length; i++) {
        var b = survivors[i];
        b.r = writeR;
        b.c = c;
        var pos = this.slotToXY(writeR, c);
        b.targetX = pos.x;
        b.targetY = pos.y;
        if (Math.abs(b.y - b.targetY) > 2) {
          b.landed = false;
        }
        this.grid[writeR][c] = b;
        writeR--;
      }
      var spawnOrder = 1;
      while (writeR >= 0) {
        var spec = this.pickBallSpec();
        var dropOffset = this.layout.dy * (spawnOrder + 1.5) + Math.random() * 14;
        var nb = this.createBall(writeR, c, spec.kind, spec.value, dropOffset);
        nb.y = this.layout.originY - this.layout.dy * spawnOrder - this.layout.radius * 0.6;
        this.grid[writeR][c] = nb;
        writeR--;
        spawnOrder++;
      }
    }
  };

  KukuEngine.prototype.addFloater = function (x, y, text, color, size) {
    this.floaters.push({
      x: x,
      y: y,
      vy: -56,
      text: text,
      color: color,
      size: size || 20,
      life: 0.95,
      maxLife: 0.95
    });
  };

  KukuEngine.prototype.triggerShake = function (duration, mag) {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMag = Math.max(this.shakeMag, mag);
  };

  KukuEngine.prototype.update = function (dt) {
    this.elapsed += dt;

    if (this.shuffleCooldown > 0) this.shuffleCooldown = Math.max(0, this.shuffleCooldown - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.bonusTimeFlash > 0) this.bonusTimeFlash = Math.max(0, this.bonusTimeFlash - dt);

    if (this.invalidFlashTimer > 0) {
      this.invalidFlashTimer -= dt;
      if (this.invalidFlashTimer <= 0) {
        this.invalidFlashTimer = 0;
        this.lastCooldownText = '';
        this.selected = [];
        this.emitEquation();
      }
    }

    if (this.phase === 'playing') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 5.0 && this.timeLeft > 0) {
        var secCeil = Math.ceil(this.timeLeft);
        if (secCeil < this.lastTickSec) {
          this.lastTickSec = secCeil;
          this.sound && this.sound.playTick();
        }
      }
      if (this.timeLeft <= 0) {
        this.endGame();
      } else {
        if (this.feverTimer > 0) {
          this.feverTimer = Math.max(0, this.feverTimer - dt);
        }
        if (this.combo > 0) {
          this.comboTimer -= dt;
          if (this.comboTimer <= 0) {
            this.combo = 0;
            this.comboTimer = 0;
          }
        }
        this.idleTimer += dt;
        if (this.manualHintTimer > 0) {
          this.manualHintTimer = Math.max(0, this.manualHintTimer - dt);
          if (this.manualHintTimer <= 0 && this.idleTimer < HINT_IDLE_TIME) {
            this.hintTriple = null;
            this.hintInfo = null;
          }
        } else if (this.idleTimer >= HINT_IDLE_TIME && !this.hintTriple) {
          var triples = this.findAllValidTriples(80, false);
          if (triples.length > 0) {
            var autoPick = triples[randInt(0, triples.length - 1)];
            this.hintTriple = autoPick.balls;
            this.hintInfo = autoPick;
          }
        }
        this.emitHUD();
      }
    }

    if (this.clearShowcases && this.clearShowcases.length > 0) {
      for (var cs = this.clearShowcases.length - 1; cs >= 0; cs--) {
        var sc = this.clearShowcases[cs];
        sc.timer -= dt;
        if (sc.timer <= 0) {
          this.clearShowcases.splice(cs, 1);
          this.finalizeShowcase(sc);
        }
      }
    }

    var gravity = Math.max(1500, this.layout.height * 4.2);
    for (var r = 0; r < this.rows; r++) {
      for (var c = 0; c < this.cols; c++) {
        var b = this.grid[r] && this.grid[r][c];
        if (!b) continue;

        b.x += (b.targetX - b.x) * Math.min(1, dt * 16);

        if (!b.landed || b.y < b.targetY - 0.5) {
          b.vy += gravity * dt;
          b.y += b.vy * dt;
          if (b.y >= b.targetY) {
            b.y = b.targetY;
            if (b.vy > 180) {
              var impact = Math.min(0.24, b.vy / 2600);
              b.scaleX = 1 + impact;
              b.scaleY = 1 - impact;
              b.vy = -b.vy * 0.28;
            } else {
              b.vy = 0;
              b.landed = true;
            }
          }
        }

        if (Math.abs(b.rot) > 0.002 || Math.abs(b.vrot) > 0.01) {
          b.rot += b.vrot * dt;
          b.vrot *= Math.pow(0.06, dt);
          b.rot *= Math.pow(0.02, dt);
        } else {
          b.rot = 0;
          b.vrot = 0;
        }

        b.scaleX += (1 - b.scaleX) * Math.min(1, dt * 14);
        b.scaleY += (1 - b.scaleY) * Math.min(1, dt * 14);
        b.spawnScale += (1 - b.spawnScale) * Math.min(1, dt * 12);

        if (b.errorFlash > 0) b.errorFlash = Math.max(0, b.errorFlash - dt);
      }
    }

    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 460 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.25, dt);
    }

    for (var j = this.shockwaves.length - 1; j >= 0; j--) {
      var sw = this.shockwaves[j];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(j, 1);
        continue;
      }
      var prog = 1 - sw.life / sw.maxLife;
      sw.r = sw.maxR * (0.2 + 0.8 * (1 - Math.pow(1 - prog, 3)));
    }

    for (var bIdx = this.clearBeams.length - 1; bIdx >= 0; bIdx--) {
      var bm = this.clearBeams[bIdx];
      bm.life -= dt;
      if (bm.life <= 0) {
        this.clearBeams.splice(bIdx, 1);
      }
    }

    for (var rIdx = this.tapRipples.length - 1; rIdx >= 0; rIdx--) {
      var rp = this.tapRipples[rIdx];
      rp.life -= dt;
      if (rp.life <= 0) {
        this.tapRipples.splice(rIdx, 1);
        continue;
      }
      var rProg = 1 - rp.life / rp.maxLife;
      rp.r = rp.maxR * (0.35 + 0.65 * (1 - Math.pow(1 - rProg, 2)));
    }

    for (var k = this.floaters.length - 1; k >= 0; k--) {
      var fl = this.floaters[k];
      fl.life -= dt;
      if (fl.life <= 0) {
        this.floaters.splice(k, 1);
        continue;
      }
      fl.y += fl.vy * dt;
      fl.vy *= Math.pow(0.28, dt);
    }
  };

  KukuEngine.prototype.getSelectionPreview = function () {
    if (this.selected.length === 0) {
      if (this.lastShowcasePreview && this.clearShowcases && this.clearShowcases.length > 0) {
        return this.lastShowcasePreview;
      }
      return {
        state: 'idle',
        values: [],
        text: '',
        slots: { first: '?', factor: '?', prod: '?' },
        hint: '①しゅやく → ②かける数 → ③こたえ！',
        matches: [],
        ballGroupMap: {},
        wrappedIds: {},
        eqIds: {}
      };
    }

    var vals = this.selected.map(function (b) { return b.value; });
    if (this.selected.length === 1) {
      return {
        state: 'selecting',
        values: vals,
        text: vals[0] + ' × ? = ?',
        slots: { first: String(vals[0]), factor: '?', prod: '?' },
        hint: '② かける数（2〜9）をえらぼう！',
        matches: [],
        ballGroupMap: {},
        wrappedIds: {},
        eqIds: {}
      };
    }
    if (this.selected.length === 2) {
      var tv0 = vals[0];
      var tv1 = vals[1];
      if (isKukuPair(tv0, tv1)) {
        var ans = tv0 * tv1;
        var cd = this.getCooldownRemaining(tv0, tv1);
        var showAnsHint = (this.difficulty === 'easy');
        return {
          state: cd > 0 ? 'cooldown' : 'selecting',
          values: vals,
          text: showAnsHint
            ? (tv0 + ' × ' + tv1 + ' = ' + ans + (cd > 0 ? '（おやすみ中）' : '（あと「' + ans + '」！）'))
            : (tv0 + ' × ' + tv1 + ' = ?' + (cd > 0 ? '（おやすみ中）' : '')),
          slots: { first: String(tv0), factor: String(tv1), prod: '?' },
          hint: cd > 0
            ? (tv0 + '×' + tv1 + ' はおやすみ中！あと' + cd + '回')
            : (showAnsHint ? ('③ こたえ「' + ans + '」をツンツン！') : '③ こたえのキャラをツンツン！'),
          matches: [],
          ballGroupMap: {},
          wrappedIds: {},
          eqIds: {}
        };
      }
      return {
        state: 'selecting',
        values: vals,
        text: tv0 + ' × ' + tv1 + ' = ?',
        slots: { first: String(tv0), factor: String(tv1), prod: '?' },
        hint: '③ こたえのキャラをツンツン！',
        matches: [],
        ballGroupMap: {},
        wrappedIds: {},
        eqIds: {}
      };
    }

    var ev = evaluateTapFromHero(this.selected, this.targetDans);
    if (ev.valid) {
      if (this.lastCooldownText) {
        return {
          state: 'cooldown',
          values: vals,
          text: this.lastCooldownText,
          slots: { first: String(ev.a), factor: String(ev.b), prod: String(ev.product) },
          hint: this.lastCooldownText,
          matches: [],
          ballGroupMap: {},
          wrappedIds: {},
          eqIds: ev.eqIds
        };
      }
      var tapLabel = ev.text + (ev.isHeroPair ? ' ★Wしゅやく+' + HERO_PAIR_BONUS : '') + (ev.isHard ? ' ×2' : (!ev.isHeroPair ? ' ✓' : ''));
      return {
        state: (ev.isHard || ev.isHeroPair) ? 'hard' : 'valid',
        values: vals,
        text: tapLabel,
        slots: { first: String(ev.a), factor: String(ev.b), prod: String(ev.product) },
        hint: ev.isHeroPair ? '★Wしゅやくボーナス！' : (ev.isHard ? 'むずかしい ×2!' : 'せいかい！'),
        matches: [{ indices: [0, 1, 2], balls: this.selected, eval: ev }],
        ballGroupMap: {},
        wrappedIds: {},
        eqIds: ev.eqIds
      };
    }

    return {
      state: 'invalid',
      values: vals,
      text: vals[0] + ' × ' + vals[1] + ' ≠ ' + vals[2],
      slots: { first: String(vals[0]), factor: String(vals[1]), prod: String(vals[2]) },
      hint: 'あれれ？もういちどためしてみよう！',
      matches: [],
      ballGroupMap: {},
      wrappedIds: {},
      eqIds: {}
    };
  };

  KukuEngine.prototype.emitEquation = function () {
    if (this.cb.onEquation) {
      this.cb.onEquation(this.getSelectionPreview());
    }
  };

  KukuEngine.prototype.emitHUD = function () {
    if (!this.cb.onHUD) return;
    var isFever = this.feverTimer > 0;
    var feverPct = isFever
      ? Math.max(0, Math.min(100, (this.feverTimer / FEVER_DURATION) * 100))
      : Math.max(0, Math.min(100, (this.feverCharge / this.getFeverGoal()) * 100));
    this.cb.onHUD({
      timeLeft: this.timeLeft,
      score: this.score,
      bestScore: this.bestScore,
      combo: this.combo,
      isFever: isFever,
      feverPct: feverPct,
      feverTimer: this.feverTimer,
      bonusTimeFlash: this.bonusTimeFlash > 0,
      mode: this.mode,
      difficulty: this.difficulty,
      difficultyLabel: this.getConfig().label,
      easyDan: this.easyDan,
      challengeGroup: this.challengeGroup,
      durationMin: this.durationMin,
      targetDans: this.targetDans,
      cooldownList: this.getCooldownList(),
      cooldownCount: this.getCooldownCount()
    });
  };

  global.KukuTsumu = global.KukuTsumu || {};
  global.KukuTsumu.KukuEngine = KukuEngine;
  global.KukuTsumu.DIFFICULTY_CONFIGS = DIFFICULTY_CONFIGS;
  global.KukuTsumu.getBallScale = getBallScale;
  global.KukuTsumu.rollBalancedTargetDans = rollBalancedTargetDans;
  global.KukuTsumu.rollGroupTargetDans = rollGroupTargetDans;
  global.KukuTsumu.evaluateTapFromHero = evaluateTapFromHero;
  global.KukuTsumu.HERO_PAIR_BONUS = HERO_PAIR_BONUS;
})(window);
