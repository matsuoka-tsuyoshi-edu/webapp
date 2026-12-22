(function (global) {
  'use strict';

  var COLS = 6;
  var ROWS = 6;
  var TOTAL_TIME = 60.0;
  var FEVER_GOAL_TAP = 6;      // Clears needed in tap (ツンツン) mode
  var FEVER_GOAL_TRACE = 5;    // Clears needed in trace (なぞり) mode
  var FEVER_DURATION = 10.0;   // Seconds
  var FEVER_TIME_BONUS = 5.0;  // +5s added when fever starts
  var ANSWER_RATIO = 0.35;     // Target 30–40% product balls (internal balance)
  var COMBO_WINDOW = 6.5;      // Seconds before combo resets
  var HINT_IDLE_TIME = 6.0;    // Subtle auto hint if idle
  var MAX_TRACE_LEN = 4;       // Sandwich trace: 3 or 4 balls (◯ × ... × △ = ▢)
  var SANDWICH_WRAP_BONUS = 60; // Extra base points per wrapped bystander ball
  var HERO_PAIR_BONUS = 100;   // Extra base points when BOTH factors are target hero dans (W主役)
  var SHOWCASE_DURATION = 0.52; // Seconds to hold & spotlight matched formula before popping
  var BEST_STORAGE_KEY = 'kukutsumu_best_score';

  /**
   * バランスよく3つの主役段を抽選（2〜5から1〜2個 ＋ 6〜9から1〜2個、重複なし）
   */
  function rollBalancedTargetDans() {
    var easy = [2, 3, 4, 5];
    var hard = [6, 7, 8, 9];
    function shuffle(arr) {
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
      }
      return arr;
    }
    shuffle(easy);
    shuffle(hard);
    var easyCount = Math.random() < 0.5 ? 2 : 1;
    var hardCount = 3 - easyCount;
    var out = easy.slice(0, easyCount).concat(hard.slice(0, hardCount));
    return shuffle(out);
  }

  /**
   * ツンツンモード専用: 1個目(◯)を主役の段にして、残り2つで ◯×△=▢（順不同）が成立するか判定
   */
  function evaluateTapFromHero(balls, targetDans) {
    if (!balls || balls.length !== 3) {
      return { valid: false, a: 0, b: 0, product: 0, isHard: false, isHeroPair: false, text: '', eqIds: {}, wrappedIds: {}, wrappedCount: 0 };
    }
    var b0 = balls[0];
    if (targetDans && targetDans.indexOf(b0.value) === -1) {
      return { valid: false, a: 0, b: 0, product: 0, isHard: false, isHeroPair: false, text: '', eqIds: {}, wrappedIds: {}, wrappedCount: 0 };
    }
    var candidates = [
      [balls[1], balls[2]],
      [balls[2], balls[1]]
    ];
    for (var i = 0; i < candidates.length; i++) {
      var fac = candidates[i][0];
      var prod = candidates[i][1];
      if (isKukuPair(b0.value, fac.value) && b0.value * fac.value === prod.value) {
        var lo = Math.min(b0.value, fac.value);
        var hi = Math.max(b0.value, fac.value);
        var isHard = (lo >= 6 && hi >= 6);
        var isHeroPair = !!(targetDans && targetDans.indexOf(fac.value) !== -1);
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
          wrappedCount: 0
        };
      }
    }
    return { valid: false, a: 0, b: 0, product: 0, isHard: false, isHeroPair: false, text: '', eqIds: {}, wrappedIds: {}, wrappedCount: 0 };
  }

  /**
   * 小学2年生の九九ルール: かける数・かけられる数はどちらも 2〜9 に限定する
   * （27×2=54 や 12×3=36 などの九九以外の計算を除外）
   */
  function isKukuPair(x, y) {
    return x >= 2 && x <= 9 && y >= 2 && y <= 9;
  }
  var BEST_TRACE_STORAGE_KEY = 'kukutsumu_best_score_trace';
  var MODE_STORAGE_KEY = 'kukutsumu_play_mode';

  /**
   * Suika-game inspired radius scale: larger numbers appear bigger & chunkier.
   */
  function getBallScale(value) {
    var v = Math.min(81, Math.max(2, Number(value) || 2));
    return 0.78 + 0.44 * Math.pow((v - 2) / 79, 0.45);
  }

  // Valid pairs (2..9) excluding 2x2=4
  var VALID_PAIRS = [];
  var ALL_PRODUCTS = [];
  (function buildTables() {
    var seen = {};
    for (var a = 2; a <= 9; a++) {
      for (var b = a; b <= 9; b++) {
        var p = a * b;
        if (p < 6) continue;
        VALID_PAIRS.push([a, b, p]);
        if (!seen[p]) {
          seen[p] = true;
          ALL_PRODUCTS.push(p);
        }
      }
    }
  })();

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

  /**
   * Order-independent multiplication evaluation for 3 numbers.
   * Returns { valid, a, b, product, isHard, text }
   */
  function evaluateTriple(v1, v2, v3) {
    var pairs = [
      [v1, v2, v3],
      [v1, v3, v2],
      [v2, v3, v1]
    ];
    for (var i = 0; i < pairs.length; i++) {
      var x = pairs[i][0];
      var y = pairs[i][1];
      var z = pairs[i][2];
      if (isKukuPair(x, y) && x * y === z) {
        var lo = Math.min(x, y);
        var hi = Math.max(x, y);
        var isHard = (lo >= 6 && hi >= 6);
        return {
          valid: true,
          a: lo,
          b: hi,
          product: z,
          isHard: isHard,
          text: lo + ' × ' + hi + ' = ' + z
        };
      }
    }
    return { valid: false, a: 0, b: 0, product: 0, isHard: false, text: '' };
  }

  /**
   * Find optimal strictly non-overlapping contiguous triples (i, i+1, i+2)
   * along a traced chain of balls.
   * Uses DP to maximize match count first, then hard-bonus / product sum.
   * Example:
   *  [3, 4, 12, 4, 5, 20]    -> 2 matches: [3,4,12], [4,5,20]
   *  [3, 4, 12, 7, 4, 5, 20] -> 2 matches: [3,4,12], [4,5,20] (7 stays)
   *  [3, 3, 4, 12, 3, 9]     -> 1 match:   [3,4,12] (3,3,9 NOT contiguous)
   */
  function findContiguousValidMatches(balls) {
    var n = balls ? balls.length : 0;
    if (n < 3) {
      return { matches: [], ballGroupMap: {}, unmatchedCount: n };
    }

    var evals = new Array(n);
    for (var i = 0; i <= n - 3; i++) {
      var ev = evaluateTriple(balls[i].value, balls[i + 1].value, balls[i + 2].value);
      evals[i] = ev.valid ? ev : null;
    }

    // dp[k] = best result using suffix balls[k..n-1]
    var dpCount = new Array(n + 1);
    var dpScore = new Array(n + 1);
    var take = new Array(n + 1);
    dpCount[n] = 0;
    dpScore[n] = 0;
    for (var k = n - 1; k >= 0; k--) {
      var skipC = dpCount[k + 1];
      var skipS = dpScore[k + 1];
      dpCount[k] = skipC;
      dpScore[k] = skipS;
      take[k] = false;

      if (k <= n - 3 && evals[k]) {
        var evK = evals[k];
        var takeC = 1 + dpCount[k + 3];
        var takeS = (evK.isHard ? 1000 : 0) + evK.product + dpScore[k + 3];
        if (takeC > skipC || (takeC === skipC && takeS > skipS)) {
          dpCount[k] = takeC;
          dpScore[k] = takeS;
          take[k] = true;
        }
      }
    }

    var matches = [];
    var ballGroupMap = {};
    var idx = 0;
    while (idx <= n - 3) {
      if (take[idx]) {
        var groupIdx = matches.length;
        var grpBalls = [balls[idx], balls[idx + 1], balls[idx + 2]];
        matches.push({
          indices: [idx, idx + 1, idx + 2],
          balls: grpBalls,
          eval: evals[idx]
        });
        ballGroupMap[grpBalls[0].id] = groupIdx;
        ballGroupMap[grpBalls[1].id] = groupIdx;
        ballGroupMap[grpBalls[2].id] = groupIdx;
        idx += 3;
      } else {
        idx += 1;
      }
    }

    return {
      matches: matches,
      ballGroupMap: ballGroupMap,
      unmatchedCount: n - matches.length * 3
    };
  }

  /**
   * かけ算サンド判定（なぞりモード専用）
   * 3個または4個のなぞり列で、最初(◯) × 間にある1つ(△) = 最後(▢) を判定する。
   * - 3個: [◯, △, ▢] -> ◯ × △ = ▢（ぴったり消し）
   * - 4個: [◯, m1, m2, ▢] -> ◯ × m1 = ▢ または ◯ × m2 = ▢（残りの1つは巻き込み消し！）
   */
  function evaluateSandwich(balls) {
    var n = balls ? balls.length : 0;
    if (n !== 3 && n !== 4) {
      return { valid: false, a: 0, b: 0, product: 0, isHard: false, text: '', eqIds: {}, wrappedIds: {}, wrappedCount: 0, factorIndex: -1 };
    }
    var first = balls[0];
    var last = balls[n - 1];
    var mIndices = n === 3 ? [1] : [1, 2];

    for (var i = 0; i < mIndices.length; i++) {
      var mi = mIndices[i];
      var mid = balls[mi];
      if (isKukuPair(first.value, mid.value) && first.value * mid.value === last.value) {
        var lo = Math.min(first.value, mid.value);
        var hi = Math.max(first.value, mid.value);
        var isHard = (lo >= 6 && hi >= 6);
        var eqIds = {};
        eqIds[first.id] = 'first';
        eqIds[mid.id] = 'factor';
        eqIds[last.id] = 'last';
        var wrappedIds = {};
        var wrappedCount = 0;
        for (var j = 1; j < n - 1; j++) {
          if (j !== mi) {
            wrappedIds[balls[j].id] = true;
            wrappedCount++;
          }
        }
        return {
          valid: true,
          a: first.value,
          b: mid.value,
          product: last.value,
          isHard: isHard,
          text: first.value + ' × ' + mid.value + ' = ' + last.value,
          eqIds: eqIds,
          wrappedIds: wrappedIds,
          wrappedCount: wrappedCount,
          factorIndex: mi
        };
      }
    }
    return { valid: false, a: 0, b: 0, product: 0, isHard: false, text: '', eqIds: {}, wrappedIds: {}, wrappedCount: 0, factorIndex: -1 };
  }

  function getNeighbors(r, c) {
    var deltas = (r % 2 === 0)
      ? [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]]
      : [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]];
    var out = [];
    for (var i = 0; i < deltas.length; i++) {
      var nr = r + deltas[i][0];
      var nc = c + deltas[i][1];
      if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
        out.push({ r: nr, c: nc });
      }
    }
    return out;
  }

  function areNeighbors(a, b) {
    if (!a || !b) return false;
    var list = getNeighbors(a.r, a.c);
    for (var i = 0; i < list.length; i++) {
      if (list[i].r === b.r && list[i].c === b.c) return true;
    }
    return false;
  }

  function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function getRank(score, mode) {
    if (mode === 'trace') {
      if (score >= 3500) return 'S';
      if (score >= 2200) return 'A';
      if (score >= 1200) return 'B';
      if (score >= 600) return 'C';
      return 'D';
    }
    if (score >= 6000) return 'S';
    if (score >= 3800) return 'A';
    if (score >= 2200) return 'B';
    if (score >= 1100) return 'C';
    return 'D';
  }

  function KukuEngine(sound, callbacks) {
    this.sound = sound;
    this.cb = callbacks || {};
    this.cols = COLS;
    this.rows = ROWS;
    this.nextBallId = 1;

    this.mode = this.loadMode(); // 'tap' (ツンツン) | 'trace' (なぞり)
    this.targetDans = rollBalancedTargetDans(); // 今回の主役の3つの段
    this.grid = [];
    this.selected = []; // array of ball refs
    this.pointerActive = false;
    this.pointerPos = { x: 0, y: 0 };

    this.particles = [];
    this.floaters = [];
    this.shockwaves = [];
    this.clearBeams = [];
    this.tapRipples = [];
    this.clearShowcases = [];
    this.invalidFlashTimer = 0;
    this.lastTraceMatchCount = 0;
    this.lastShowcasePreview = null;
    this.hintInfo = null;

    this.phase = 'title'; // 'title' | 'playing' | 'result'
    this.timeLeft = TOTAL_TIME;
    this.score = 0;
    this.bestScore = this.loadBestScore(this.mode);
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
    this.hintTriple = null;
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

  KukuEngine.prototype.loadMode = function () {
    try {
      var m = global.localStorage.getItem(MODE_STORAGE_KEY);
      return m === 'trace' ? 'trace' : 'tap';
    } catch (e) {
      return 'tap';
    }
  };

  KukuEngine.prototype.setMode = function (mode) {
    var next = mode === 'trace' ? 'trace' : 'tap';
    this.mode = next;
    try {
      global.localStorage.setItem(MODE_STORAGE_KEY, next);
    } catch (e) {}
    this.bestScore = this.loadBestScore(next);
    this.selected = [];
    this.hintTriple = null;
    this.invalidFlashTimer = 0;
    this.lastTraceMatchCount = 0;
    this.emitHUD();
    this.emitEquation();
  };

  KukuEngine.prototype.getFeverGoal = function () {
    return this.mode === 'trace' ? FEVER_GOAL_TRACE : FEVER_GOAL_TAP;
  };

  KukuEngine.prototype.loadBestScore = function (mode) {
    var key = (mode === 'trace') ? BEST_TRACE_STORAGE_KEY : BEST_STORAGE_KEY;
    try {
      var val = parseInt(global.localStorage.getItem(key), 10);
      return isNaN(val) ? 0 : Math.max(0, val);
    } catch (e) {
      return 0;
    }
  };

  KukuEngine.prototype.saveBestScore = function (val, mode) {
    var key = (mode === 'trace') ? BEST_TRACE_STORAGE_KEY : BEST_STORAGE_KEY;
    try {
      global.localStorage.setItem(key, String(val));
    } catch (e) {}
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
    // Snap settled balls smoothly to new layout positions
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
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

  KukuEngine.prototype.setTargetDans = function (dans) {
    if (dans && dans.length === 3) {
      this.targetDans = dans.slice();
    } else {
      this.targetDans = rollBalancedTargetDans();
    }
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

    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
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
    var targetTotal = COLS * ROWS;
    var targetHeroes = Math.round(targetTotal * 0.38);  // ~14 hero start balls
    var targetAnswers = Math.round(targetTotal * 0.32); // ~12 product balls
    var targetOthers = targetTotal - targetHeroes - targetAnswers; // ~10 partner balls

    var dHero = Math.max(0.2, targetHeroes - stats.heroes);
    var dAns = Math.max(0.2, targetAnswers - stats.answers);
    var dOther = Math.max(0.2, targetOthers - stats.others);
    var sumD = dHero + dAns + dOther;
    var roll = Math.random() * sumD;

    var dans = this.targetDans;

    if (roll < dHero) {
      // Spawn one of the 3 hero target dans, balancing evenly across the 3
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
      // Spawn a product strictly belonging to one of the 3 target dans (d * k, k in 2..9)
      if (stats.factors.length >= 1 && Math.random() < 0.68) {
        var hd = dans[randInt(0, dans.length - 1)];
        var partner = stats.factors[randInt(0, stats.factors.length - 1)];
        if (isKukuPair(hd, partner)) {
          return { kind: 'answer', value: hd * partner };
        }
      }
      var hd2 = dans[randInt(0, dans.length - 1)];
      var k2 = randInt(2, 9);
      return { kind: 'answer', value: hd2 * k2 };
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
          if (this.isTargetDan(dv)) continue;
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
    return { kind: 'factor', value: nonHeroes[randInt(0, nonHeroes.length - 1)] || randInt(2, 9) };
  };

  KukuEngine.prototype.initBoard = function (instant) {
    this.grid = [];
    for (var r = 0; r < ROWS; r++) {
      this.grid[r] = new Array(COLS);
    }

    for (var r2 = 0; r2 < ROWS; r2++) {
      for (var c2 = 0; c2 < COLS; c2++) {
        var spec = this.pickBallSpec();
        var drop = instant ? 0 : (this.layout.dy * (ROWS - r2 + 1.5) + c2 * 18);
        this.grid[r2][c2] = this.createBall(r2, c2, spec.kind, spec.value, drop);
      }
    }

    this.ensurePlayable(this.mode === 'trace' ? 8 : 6);
    if (instant) {
      for (var r3 = 0; r3 < ROWS; r3++) {
        for (var c3 = 0; c3 < COLS; c3++) {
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
  };

  KukuEngine.prototype.findAllValidTriples = function (limit) {
    var results = [];
    var maxItems = limit || 80;

    if (this.mode === 'tap') {
      var flat = [];
      for (var fr = 0; fr < ROWS; fr++) {
        for (var fc = 0; fc < COLS; fc++) {
          if (this.grid[fr][fc] && !this.grid[fr][fc].clearing) flat.push(this.grid[fr][fc]);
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
    }

    var seenKeys = {};
    // 1) Exact 3-cell paths: first(targetDan) × mid(2..9) = last
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var a = this.grid[r][c];
        if (!a || a.clearing || !this.isTargetDan(a.value)) continue;
        var n1 = getNeighbors(r, c);
        for (var i2 = 0; i2 < n1.length; i2++) {
          var b = this.grid[n1[i2].r][n1[i2].c];
          if (!b || b.clearing || b.id === a.id || b.value < 2 || b.value > 9) continue;
          var target3 = a.value * b.value;
          var n2 = getNeighbors(b.r, b.c);
          for (var j2 = 0; j2 < n2.length; j2++) {
            var ch = this.grid[n2[j2].r][n2[j2].c];
            if (!ch || ch.clearing || ch.id === a.id || ch.id === b.id) continue;
            if (ch.value === target3) {
              var ids = a.id + '-' + b.id + '-' + ch.id;
              if (!seenKeys[ids]) {
                seenKeys[ids] = true;
                var ev3 = evaluateSandwich([a, b, ch]);
                ev3.isHeroPair = this.isTargetDan(b.value);
                results.push({ balls: [a, b, ch], eval: ev3 });
                if (results.length >= maxItems) return results;
              }
            }
          }
        }
      }
    }

    // 2) 4-cell sandwich paths: first(targetDan) × (m1 or m2 in 2..9) = last
    for (var r4 = 0; r4 < ROWS; r4++) {
      for (var c4 = 0; c4 < COLS; c4++) {
        var s0 = this.grid[r4][c4];
        if (!s0 || s0.clearing || !this.isTargetDan(s0.value)) continue;
        var nb1 = getNeighbors(r4, c4);
        for (var x1 = 0; x1 < nb1.length; x1++) {
          var m1 = this.grid[nb1[x1].r][nb1[x1].c];
          if (!m1 || m1.clearing || m1.id === s0.id) continue;
          var nb2 = getNeighbors(m1.r, m1.c);
          for (var x2 = 0; x2 < nb2.length; x2++) {
            var m2 = this.grid[nb2[x2].r][nb2[x2].c];
            if (!m2 || m2.clearing || m2.id === s0.id || m2.id === m1.id) continue;
            var p1 = isKukuPair(s0.value, m1.value) ? (s0.value * m1.value) : -1;
            var p2 = isKukuPair(s0.value, m2.value) ? (s0.value * m2.value) : -1;
            if (p1 < 0 && p2 < 0) continue;
            var nb3 = getNeighbors(m2.r, m2.c);
            for (var x3 = 0; x3 < nb3.length; x3++) {
              var s3 = this.grid[nb3[x3].r][nb3[x3].c];
              if (!s3 || s3.clearing || s3.id === s0.id || s3.id === m1.id || s3.id === m2.id) continue;
              if (s3.value === p1 || s3.value === p2) {
                var key4 = s0.id + '-' + m1.id + '-' + m2.id + '-' + s3.id;
                if (!seenKeys[key4]) {
                  seenKeys[key4] = true;
                  var ev4 = evaluateSandwich([s0, m1, m2, s3]);
                  ev4.isHeroPair = this.isTargetDan(ev4.b);
                  results.push({ balls: [s0, m1, m2, s3], eval: ev4 });
                  if (results.length >= maxItems) return results;
                }
              }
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
      var list = this.findAllValidTriples(Math.max(minCount, 6));
      if (list.length >= minCount) return list;

      var cells = null;
      if (this.mode === 'tap') {
        var flat = [];
        for (var rr = 0; rr < ROWS; rr++) {
          for (var cc = 0; cc < COLS; cc++) {
            if (this.grid[rr][cc]) flat.push(this.grid[rr][cc]);
          }
        }
        if (flat.length >= 3) {
          var picked = [];
          while (picked.length < 3) {
            var cand = flat[randInt(0, flat.length - 1)];
            if (picked.indexOf(cand) === -1) picked.push(cand);
          }
          cells = picked;
        }
      } else {
        // Pick a random 3-cell adjacent chain and implant a valid multiplication triple
        var sr = randInt(0, ROWS - 1);
        var sc = randInt(0, COLS - 1);
        var n1 = getNeighbors(sr, sc);
        var p1 = n1[randInt(0, n1.length - 1)];
        var n2 = getNeighbors(p1.r, p1.c).filter(function (pt) {
          return !(pt.r === sr && pt.c === sc);
        });
        if (n2.length > 0) {
          var p2 = n2[randInt(0, n2.length - 1)];
          cells = [
            this.grid[sr][sc],
            this.grid[p1.r][p1.c],
            this.grid[p2.r][p2.c]
          ];
        }
      }

      if (!cells) {
        guard++;
        continue;
      }

      var heroVal = this.targetDans[randInt(0, this.targetDans.length - 1)];
      var partnerVal = randInt(2, 9);
      var order = [
        { kind: 'factor', value: heroVal },
        { kind: 'factor', value: partnerVal },
        { kind: 'answer', value: heroVal * partnerVal }
      ];
      if (this.mode === 'tap' && Math.random() < 0.45) {
        // Keep hero at slot 0; allow swapping partner and answer in tap mode
        var tp = order[1];
        order[1] = order[2];
        order[2] = tp;
      }
      for (var t = 0; t < 3; t++) {
        cells[t].kind = order[t].kind;
        cells[t].value = order[t].value;
      }
      guard++;
    }
    return this.findAllValidTriples(12);
  };

  KukuEngine.prototype.startGame = function (presetDans) {
    if (presetDans && presetDans.length === 3) {
      this.targetDans = presetDans.slice();
    } else {
      this.targetDans = rollBalancedTargetDans();
    }
    this.phase = 'playing';
    this.timeLeft = TOTAL_TIME;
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
    this.idleTimer = 0;
    this.hintTriple = null;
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
    this.lastTraceMatchCount = 0;
    this.lastShowcasePreview = null;
    this.hintInfo = null;
    this.selected = [];
    this.pointerActive = false;
    this.bestScore = this.loadBestScore(this.mode);

    this.initBoard(false);
    this.sound && this.sound.unlock();
    this.emitHUD();
    this.emitEquation();
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('playing');
  };

  KukuEngine.prototype.toTitle = function () {
    this.phase = 'title';
    this.selected = [];
    this.pointerActive = false;
    this.feverTimer = 0;
    this.hintTriple = null;
    this.hintInfo = null;
    this.clearShowcases = [];
    this.lastShowcasePreview = null;
    this.emitHUD();
    this.emitEquation();
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('title');
  };

  KukuEngine.prototype.endGame = function () {
    this.phase = 'result';
    this.timeLeft = 0;
    this.selected = [];
    this.pointerActive = false;
    this.feverTimer = 0;
    this.hintTriple = null;
    this.hintInfo = null;
    this.clearShowcases = [];
    this.lastShowcasePreview = null;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.newBest = true;
      this.saveBestScore(this.bestScore, this.mode);
    }
    this.sound && this.sound.playTimeUp();
    this.emitHUD();
    if (this.cb.onResult) {
      this.cb.onResult({
        score: this.score,
        bestScore: this.bestScore,
        newBest: this.newBest,
        rank: getRank(this.score, this.mode),
        clears: this.clears,
        maxCombo: this.maxCombo,
        hardCount: this.hardCount,
        feverCount: this.feverCount,
        heroPairCount: this.heroPairCount,
        targetDans: this.targetDans.slice(),
        history: this.history.slice(-18),
        mode: this.mode
      });
    }
    if (this.cb.onPhaseChange) this.cb.onPhaseChange('result');
  };

  KukuEngine.prototype.shuffleBoard = function (isAuto) {
    if (this.phase !== 'playing') return;
    if (!isAuto && this.shuffleCooldown > 0) return;

    this.shuffleCooldown = 0.55;
    this.selected = [];
    this.pointerActive = false;
    this.hintTriple = null;
    this.hintInfo = null;
    this.idleTimer = 0;
    this.manualHintTimer = 0;
    this.lastShowcasePreview = null;

    // Immediately finish any pending showcases so no ball gets stuck mid-clear
    if (this.clearShowcases && this.clearShowcases.length > 0) {
      for (var sc = 0; sc < this.clearShowcases.length; sc++) {
        var scBalls = this.clearShowcases[sc].balls;
        for (var sb = 0; sb < scBalls.length; sb++) {
          scBalls[sb].clearing = false;
        }
      }
      this.clearShowcases = [];
    }

    // Collect all balls and Fisher-Yates shuffle
    var all = [];
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (this.grid[r][c]) all.push(this.grid[r][c]);
      }
    }
    for (var i = all.length - 1; i > 0; i--) {
      var j = randInt(0, i);
      var tmp = all[i];
      all[i] = all[j];
      all[j] = tmp;
    }

    var idx = 0;
    for (var r2 = 0; r2 < ROWS; r2++) {
      for (var c2 = 0; c2 < COLS; c2++) {
        var b = all[idx++];
        b.r = r2;
        b.c = c2;
        var pos = this.slotToXY(r2, c2);
        b.targetX = pos.x;
        b.targetY = pos.y;
        // Parabolic bounce toss effect
        b.vy = -(this.layout.radius * (6 + Math.random() * 6));
        b.y = Math.min(b.y, pos.y) - (8 + Math.random() * 14);
        b.vrot = (Math.random() - 0.5) * 9;
        b.landed = false;
        this.grid[r2][c2] = b;
      }
    }

    this.ensurePlayable(this.mode === 'trace' ? 8 : 6);
    this.sound && this.sound.playShuffle();
    this.addFloater(
      this.layout.width * 0.5,
      this.layout.height * 0.5,
      isAuto ? '自動シャッフル!' : 'シャッフル!',
      '#e07b00',
      this.layout.radius * 0.95
    );
    this.emitEquation();
  };

  KukuEngine.prototype.triggerHint = function () {
    if (this.phase !== 'playing') return;
    var list = this.findAllValidTriples();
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

  // Hit-testing normalized by each ball's Suika-style visual radius
  // so huge high-value characters never steal taps from smaller neighbors.
  KukuEngine.prototype.findBallAt = function (x, y, extraFactor) {
    var scaleExtra = extraFactor || 1.15;
    var best = null;
    var bestNorm = 1.0001;
    var bestRadius = Infinity;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var b = this.grid[r][c];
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

    if (this.mode === 'tap') {
      // Clear any brief invalid preview right away so rapid tapping never stalls
      if (this.invalidFlashTimer > 0) {
        this.invalidFlashTimer = 0;
        this.selected = [];
      }

      var tapped = this.findBallAt(x, y, 1.28);
      if (!tapped) return;

      // Tapping an already selected ball deselects it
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

      this.selected.push(tapped);
      tapped.scaleX = 1.26;
      tapped.scaleY = 0.80;
      this.addTapRipple(tapped.x, tapped.y, this.isTargetDan(tapped.value) ? '#f5a623' : '#38a3f1');

      if (this.selected.length < 3) {
        this.sound && this.sound.playSelect(this.selected.length - 1, false);
        this.emitEquation();
        return;
      }

      // 3rd ball tapped -> evaluate & start 0.52s showcase!
      var b0 = this.selected[0];
      var b1 = this.selected[1];
      var b2 = this.selected[2];
      var evTap = evaluateTapFromHero([b0, b1, b2], this.targetDans);
      if (evTap.valid) {
        this.resolveMatch([b0, b1, b2], evTap);
        this.emitEquation();
      } else {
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
      return;
    }

    // Trace mode (かけ算サンド: 3 or 4 adjacent cells, ◯ × △ = ▢)
    this.pointerActive = true;
    this.pointerPos.x = x;
    this.pointerPos.y = y;
    this.lastTraceMatchCount = 0;
    var b = this.findBallAt(x, y, 1.18);
    if (b) {
      if (!this.isTargetDan(b.value)) {
        b.errorFlash = 0.28;
        b.scaleX = 1.12;
        b.scaleY = 0.88;
        this.pointerActive = false;
        this.sound && this.sound.playInvalid();
        if (this.cb.onNeedTargetDan) this.cb.onNeedTargetDan(this.targetDans);
        return;
      }
      this.selected = [b];
      b.scaleX = 1.22;
      b.scaleY = 0.84;
      this.addTapRipple(b.x, b.y, '#f59e0b');
      this.sound && this.sound.playSelect(0, false);
      this.emitEquation();
    }
  };

  KukuEngine.prototype.onPointerMove = function (x, y) {
    if (this.mode === 'tap') return;
    if (this.phase !== 'playing' || !this.pointerActive) return;
    this.pointerPos.x = x;
    this.pointerPos.y = y;

    if (this.selected.length === 0) {
      var startBall = this.findBallAt(x, y, 1.12);
      if (startBall && this.isTargetDan(startBall.value)) {
        this.selected = [startBall];
        this.lastTraceMatchCount = 0;
        startBall.scaleX = 1.2;
        startBall.scaleY = 0.86;
        this.sound && this.sound.playSelect(0, false);
        this.emitEquation();
      }
      return;
    }

    // Backtrack if moving over the previous ball
    if (this.selected.length >= 2) {
      var prev = this.selected[this.selected.length - 2];
      var prevHitR = Math.max(this.layout.radius * 0.85, this.layout.radius * getBallScale(prev.value) * 0.92);
      var dp = Math.hypot(x - prev.x, y - prev.y);
      if (dp <= prevHitR) {
        this.selected.pop();
        var backEv = evaluateSandwich(this.selected);
        this.lastTraceMatchCount = backEv.valid ? 1 : 0;
        this.sound && this.sound.playSelect(Math.min(2, this.selected.length - 1), backEv.valid);
        this.emitEquation();
        return;
      }
    }

    if (this.selected.length >= MAX_TRACE_LEN) return;

    // Slightly tighter radius while dragging to avoid accidental skips
    var cand = this.findBallAt(x, y, 1.0);
    if (!cand) return;

    for (var i = 0; i < this.selected.length; i++) {
      if (this.selected[i].id === cand.id) return;
    }

    var last = this.selected[this.selected.length - 1];
    if (!areNeighbors(last, cand)) return;

    this.selected.push(cand);
    cand.scaleX = 1.20;
    cand.scaleY = 0.84;

    var swEv = evaluateSandwich(this.selected);
    var newlyValid = swEv.valid && this.lastTraceMatchCount === 0;
    this.lastTraceMatchCount = swEv.valid ? 1 : 0;
    if (newlyValid) {
      this.addTapRipple(cand.x, cand.y, swEv.isHard ? '#f5a623' : '#22b573');
    }
    this.sound && this.sound.playSelect(Math.min(2, this.selected.length - 1), swEv.valid);
    this.emitEquation();
  };

  KukuEngine.prototype.onPointerUp = function () {
    if (this.mode === 'tap') return;
    if (!this.pointerActive) return;
    this.pointerActive = false;

    if (this.phase !== 'playing') {
      this.selected = [];
      this.lastTraceMatchCount = 0;
      return;
    }

    if (this.selected.length === 3 || this.selected.length === 4) {
      var swEv = evaluateSandwich(this.selected);
      if (swEv.valid) {
        this.resolveMatches([{ balls: this.selected.slice(), eval: swEv }]);
      } else {
        this.sound && this.sound.playInvalid();
        for (var i = 0; i < this.selected.length; i++) {
          this.selected[i].errorFlash = 0.35;
        }
        this.triggerShake(0.16, 4.5);
        this.selected = [];
      }
    } else {
      this.selected = [];
    }
    this.lastTraceMatchCount = 0;
    this.emitEquation();
  };

  KukuEngine.prototype.resolveMatch = function (balls, ev) {
    this.resolveMatches([{ balls: balls, eval: ev }]);
  };

  KukuEngine.prototype.resolveMatches = function (matches) {
    if (!matches || matches.length === 0) return;

    this.selected = [];
    this.lastTraceMatchCount = 0;
    this.hintTriple = null;
    this.hintInfo = null;
    this.idleTimer = 0;
    this.manualHintTimer = 0;

    var inFever = this.feverTimer > 0;
    var chainCount = matches.length;
    var chainMult = chainCount >= 2 ? (1 + (chainCount - 1) * 0.25) : 1;
    var anyHard = false;
    var feverTriggered = false;
    var feverGoal = this.getFeverGoal();

    for (var m = 0; m < matches.length; m++) {
      var balls = matches[m].balls;
      var ev = matches[m].eval;

      this.clears++;
      this.combo++;
      this.comboTimer = COMBO_WINDOW;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      var isHeroPair = !!(ev.isHeroPair || (this.isTargetDan(ev.a) && this.isTargetDan(ev.b)));
      ev.isHeroPair = isHeroPair;
      var heroBonus = isHeroPair ? HERO_PAIR_BONUS : 0;
      if (isHeroPair) this.heroPairCount++;

      var wrappedBonus = (ev.wrappedCount || 0) * SANDWICH_WRAP_BONUS;
      var base = 100 + Math.min(this.combo - 1, 15) * 20 + wrappedBonus + heroBonus;
      var mult = 1;
      if (ev.isHard) {
        mult *= 2;
        this.hardCount++;
        anyHard = true;
      }
      if (inFever) {
        mult *= 3;
      }
      var gained = Math.round(base * mult * chainMult);
      this.score += gained;

      // Record history
      this.history.push({ text: ev.a + '×' + ev.b + '=' + ev.product, isHard: ev.isHard || isHeroPair });

      // Mark balls as clearing and hold a 0.52s learning showcase before popping!
      for (var i = 0; i < balls.length; i++) {
        balls[i].clearing = true;
        balls[i].scaleX = (ev.wrappedIds && ev.wrappedIds[balls[i].id]) ? 0.94 : 1.15;
        balls[i].scaleY = (ev.wrappedIds && ev.wrappedIds[balls[i].id]) ? 0.94 : 1.15;
      }

      var labelText = ev.text
        + (isHeroPair ? (' ★W主役+' + (heroBonus * mult)) : '')
        + (ev.wrappedCount > 0 ? (' 巻き込み+' + (wrappedBonus * mult)) : '')
        + (ev.isHard ? ' ×2' : '');
      this.clearShowcases.push({
        balls: balls.slice(),
        eval: ev,
        gained: gained,
        inFever: inFever,
        wrappedBonus: wrappedBonus * mult,
        timer: SHOWCASE_DURATION,
        maxTimer: SHOWCASE_DURATION,
        label: labelText,
        color: (ev.isHard || isHeroPair) ? '#f5a623' : (inFever ? '#ff5d8f' : '#22b573')
      });

      this.lastShowcasePreview = {
        state: (ev.isHard || isHeroPair) ? 'hard' : 'valid',
        values: balls.map(function (b) { return b.value; }),
        text: labelText,
        matches: [],
        ballGroupMap: {},
        wrappedIds: ev.wrappedIds || {},
        eqIds: ev.eqIds || {}
      };

      // Bonus notification
      if (chainCount === 1 && this.cb.onBonusToast) {
        if (isHeroPair && ev.isHard) {
          this.cb.onBonusToast('W主役+' + (heroBonus * mult) + ' & 難問×2!');
        } else if (isHeroPair) {
          this.cb.onBonusToast('★W主役ボーナス +' + (heroBonus * mult) + '!');
        } else if (ev.isHard && ev.wrappedCount > 0) {
          this.cb.onBonusToast('難問×2 ＋ 巻き込み! ' + ev.text);
        } else if (ev.isHard) {
          this.cb.onBonusToast('難問 ×2! ' + ev.text);
        } else if (ev.wrappedCount > 0) {
          this.cb.onBonusToast('かけ算サンド! 巻き込み +' + (wrappedBonus * mult));
        }
      }

      // Fever charge (only charges outside fever)
      if (!inFever && !feverTriggered) {
        this.feverCharge += 1;
        if (this.feverCharge >= feverGoal) {
          this.feverCharge = 0;
          this.feverTimer = FEVER_DURATION;
          this.timeLeft = Math.min(99, this.timeLeft + FEVER_TIME_BONUS);
          this.bonusTimeFlash = 1.1;
          this.feverCount++;
          feverTriggered = true;
          this.lastTickSec = 6;
          this.triggerShake(0.32, 8);
          if (this.cb.onFeverToast) this.cb.onFeverToast('FEVER ×3! +5秒!');
        }
      }
    }

    if (anyHard) {
      this.triggerShake(0.18, 5);
    }

    if (feverTriggered) {
      this.sound && this.sound.playFever();
    } else {
      this.sound && this.sound.playMatch(this.combo, anyHard, inFever);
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
      var isWrapped = !!(ev.wrappedIds && ev.wrappedIds[b.id]);
      var count = ev.isHard ? 14 : (isWrapped ? 10 : 9);
      for (var p = 0; p < count; p++) {
        var ang = (Math.PI * 2 * p) / count + (Math.random() - 0.5) * 0.4;
        var spd = this.layout.radius * (3.2 + Math.random() * 4.8);
        this.particles.push({
          x: b.x,
          y: b.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          size: 3.5 + Math.random() * (ev.isHard ? 5.2 : 3.5),
          color: isWrapped ? '#b6bec8' : ((ev.isHard || b.value >= 20) ? (p % 2 === 0 ? '#ffd83b' : '#ff9820') : colors[p % colors.length]),
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          star: !isWrapped && (ev.isHard || b.value >= 20 || (p % 3 === 0))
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
    this.addFloater(cx, cy + 16, '+' + gained, inFever ? '#e03e75' : (ev.isHard || ev.wrappedCount > 0 ? '#e07b00' : '#1b76c2'), this.layout.radius * 0.78);

    this.refillColumns();

    if (this.clearShowcases.length === 0) {
      this.lastShowcasePreview = null;
      if (this.selected.length === 0) this.emitEquation();
    }
    if (this.findAllValidTriples(1).length === 0) {
      this.shuffleBoard(true);
    }
  };

  KukuEngine.prototype.refillColumns = function () {
    for (var c = 0; c < COLS; c++) {
      var survivors = [];
      for (var r = ROWS - 1; r >= 0; r--) {
        if (this.grid[r][c]) {
          survivors.push(this.grid[r][c]);
          this.grid[r][c] = null;
        }
      }
      var writeR = ROWS - 1;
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
        // Spawn from above the top of the board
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

    // Clear invalid tap flash automatically
    if (this.invalidFlashTimer > 0) {
      this.invalidFlashTimer -= dt;
      if (this.invalidFlashTimer <= 0) {
        this.invalidFlashTimer = 0;
        if (this.mode === 'tap') {
          this.selected = [];
          this.emitEquation();
        }
      }
    }

    if (this.phase === 'playing') {
      // Timer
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
        // Fever timer
        if (this.feverTimer > 0) {
          this.feverTimer = Math.max(0, this.feverTimer - dt);
        }
        // Combo timeout
        if (this.combo > 0) {
          this.comboTimer -= dt;
          if (this.comboTimer <= 0) {
            this.combo = 0;
            this.comboTimer = 0;
          }
        }
        // Auto subtle hint if player idles
        this.idleTimer += dt;
        if (this.manualHintTimer > 0) {
          this.manualHintTimer = Math.max(0, this.manualHintTimer - dt);
          if (this.manualHintTimer <= 0 && this.idleTimer < HINT_IDLE_TIME) {
            this.hintTriple = null;
            this.hintInfo = null;
          }
        } else if (this.idleTimer >= HINT_IDLE_TIME && !this.hintTriple) {
          var triples = this.findAllValidTriples();
          if (triples.length > 0) {
            var autoPick = triples[randInt(0, triples.length - 1)];
            this.hintTriple = autoPick.balls;
            this.hintInfo = autoPick;
          }
        }
        this.emitHUD();
      }
    }

    // Update 0.52s clear showcases (spotlight matched equation before popping!)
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

    // Physics update for balls (gravity + bounce + spring squash/stretch)
    var gravity = Math.max(1500, this.layout.height * 4.2);
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var b = this.grid[r][c];
        if (!b) continue;

        // Horizontal smooth settle
        b.x += (b.targetX - b.x) * Math.min(1, dt * 16);

        // Vertical drop with bounce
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

        // Rotation settle
        if (Math.abs(b.rot) > 0.002 || Math.abs(b.vrot) > 0.01) {
          b.rot += b.vrot * dt;
          b.vrot *= Math.pow(0.06, dt);
          b.rot *= Math.pow(0.02, dt);
        } else {
          b.rot = 0;
          b.vrot = 0;
        }

        // Elastic scale settle
        b.scaleX += (1 - b.scaleX) * Math.min(1, dt * 14);
        b.scaleY += (1 - b.scaleY) * Math.min(1, dt * 14);
        b.spawnScale += (1 - b.spawnScale) * Math.min(1, dt * 12);

        if (b.errorFlash > 0) b.errorFlash = Math.max(0, b.errorFlash - dt);
      }
    }

    // Particles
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

    // Shockwaves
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

    // Clear beams (energy link flash on match)
    for (var bIdx = this.clearBeams.length - 1; bIdx >= 0; bIdx--) {
      var bm = this.clearBeams[bIdx];
      bm.life -= dt;
      if (bm.life <= 0) {
        this.clearBeams.splice(bIdx, 1);
      }
    }

    // Tap ripples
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

    // Floaters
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
      return { state: 'idle', values: [], text: '', matches: [], ballGroupMap: {}, wrappedIds: {}, eqIds: {} };
    }
    var vals = this.selected.map(function (b) { return b.value; });

    if (this.mode === 'trace') {
      var v0 = vals[0];
      if (this.selected.length === 1) {
        return { state: 'selecting', values: vals, text: v0 + ' × ? = ?', matches: [], ballGroupMap: {}, wrappedIds: {}, eqIds: {} };
      }
      if (this.selected.length === 2) {
        var hint2 = isKukuPair(v0, vals[1])
          ? (v0 + ' × ' + vals[1] + ' = ' + (v0 * vals[1]) + '（あと1〜2こ）')
          : (v0 + ' × ? = ?（九九の数をとおろう）');
        return { state: 'selecting', values: vals, text: hint2, matches: [], ballGroupMap: {}, wrappedIds: {}, eqIds: {} };
      }

      var sw = evaluateSandwich(this.selected);
      if (sw.valid) {
        var swHeroPair = this.isTargetDan(sw.a) && this.isTargetDan(sw.b);
        sw.isHeroPair = swHeroPair;
        var label = sw.text;
        if (swHeroPair) {
          label += ' ★W主役+' + HERO_PAIR_BONUS;
        }
        if (sw.wrappedCount > 0) {
          label += ' 巻き込み+' + SANDWICH_WRAP_BONUS;
        }
        if (sw.isHard) {
          label += ' ×2';
        } else if (!swHeroPair && sw.wrappedCount === 0) {
          label += ' ✓';
        }
        return {
          state: (sw.isHard || swHeroPair) ? 'hard' : 'valid',
          values: vals,
          text: label,
          matches: [{ balls: this.selected, eval: sw }],
          ballGroupMap: {},
          wrappedIds: sw.wrappedIds,
          eqIds: sw.eqIds
        };
      }

      if (this.selected.length === 3) {
        // Still allow 4th ball to complete the sandwich (only genuine 2..9 × 2..9 kuku!)
        var cands = [];
        if (isKukuPair(v0, vals[1])) cands.push(v0 + '×' + vals[1] + '=' + (v0 * vals[1]));
        if (vals[2] !== vals[1] && isKukuPair(v0, vals[2])) cands.push(v0 + '×' + vals[2] + '=' + (v0 * vals[2]));
        if (cands.length > 0) {
          return {
            state: 'selecting',
            values: vals,
            text: 'あと1こ！ ' + cands.join(' / '),
            matches: [],
            ballGroupMap: {},
            wrappedIds: {},
            eqIds: {}
          };
        }
        return {
          state: 'invalid',
          values: vals,
          text: '九九にならないよ（2〜9×2〜9）',
          matches: [],
          ballGroupMap: {},
          wrappedIds: {},
          eqIds: {}
        };
      }

      return {
        state: 'invalid',
        values: vals,
        text: v0 + ' × ? ≠ ' + vals[vals.length - 1] + ' ✗',
        matches: [],
        ballGroupMap: {},
        wrappedIds: {},
        eqIds: {}
      };
    }

    if (this.selected.length === 1) {
      return { state: 'selecting', values: vals, text: vals[0] + ' × ? = ?', matches: [], ballGroupMap: {}, wrappedIds: {}, eqIds: {} };
    }
    if (this.selected.length === 2) {
      var tv0 = vals[0];
      var tv1 = vals[1];
      if (isKukuPair(tv0, tv1)) {
        return { state: 'selecting', values: vals, text: tv0 + ' × ' + tv1 + ' = ' + (tv0 * tv1) + '（あと「' + (tv0 * tv1) + '」！）', matches: [], ballGroupMap: {}, wrappedIds: {}, eqIds: {} };
      }
      if (tv1 % tv0 === 0 && isKukuPair(tv0, tv1 / tv0)) {
        var q = tv1 / tv0;
        return { state: 'selecting', values: vals, text: tv0 + ' × ? = ' + tv1 + '（あと「' + q + '」！）', matches: [], ballGroupMap: {}, wrappedIds: {}, eqIds: {} };
      }
      return { state: 'selecting', values: vals, text: vals.join(' · '), matches: [], ballGroupMap: {}, wrappedIds: {}, eqIds: {} };
    }
    var ev = evaluateTapFromHero(this.selected, this.targetDans);
    if (ev.valid) {
      var tapLabel = ev.text + (ev.isHeroPair ? ' ★W主役+' + HERO_PAIR_BONUS : '') + (ev.isHard ? ' ×2' : (!ev.isHeroPair ? ' ✓' : ''));
      return {
        state: (ev.isHard || ev.isHeroPair) ? 'hard' : 'valid',
        values: vals,
        text: tapLabel,
        matches: [{ indices: [0, 1, 2], balls: this.selected, eval: ev }],
        ballGroupMap: {},
        wrappedIds: {},
        eqIds: ev.eqIds
      };
    }
    return { state: 'invalid', values: vals, text: vals.join(' · ') + ' ✗', matches: [], ballGroupMap: {}, wrappedIds: {}, eqIds: {} };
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
      targetDans: this.targetDans
    });
  };

  global.KukuTsumu = global.KukuTsumu || {};
  global.KukuTsumu.KukuEngine = KukuEngine;
  global.KukuTsumu.evaluateTriple = evaluateTriple;
  global.KukuTsumu.evaluateSandwich = evaluateSandwich;
  global.KukuTsumu.findContiguousValidMatches = findContiguousValidMatches;
  global.KukuTsumu.getBallScale = getBallScale;
  global.KukuTsumu.rollBalancedTargetDans = rollBalancedTargetDans;
  global.KukuTsumu.evaluateTapFromHero = evaluateTapFromHero;
  global.KukuTsumu.HERO_PAIR_BONUS = HERO_PAIR_BONUS;
  global.KukuTsumu.COLS = COLS;
  global.KukuTsumu.ROWS = ROWS;
})(window);
