/**
 * engine.js
 * フローチャートを1ステップずつ解釈・実行し、
 * ロボくんの移動・水くみ/きのこがり・ハイライト・タップ手動送り・自動再生を制御する実行エンジン
 */
(function (global) {
  "use strict";

  var SPEED_DELAYS = {
    tap: 920,
    slow: 920,
    normal: 540,
    fast: 260
  };

  function FlowchartEngine(callbacks) {
    this.cb = callbacks || {};
    this.speed = "tap";
    this.running = false;
    this.runToken = 0;
    this.tapResolver = null;
    this.waitingPart = null;
  }

  FlowchartEngine.prototype.setSpeed = function (speed) {
    if (SPEED_DELAYS[speed] === undefined) return;
    this.speed = speed;
    // タップ待ち中に自動モードへ切り替えられた場合は即座に次へ進める
    if (speed !== "tap" && this.tapResolver) {
      var resolve = this.tapResolver;
      this.tapResolver = null;
      this.waitingPart = null;
      if (this.cb.onWaitingTap) this.cb.onWaitingTap(null, "");
      resolve(true);
    }
  };

  FlowchartEngine.prototype.getDelay = function (factor) {
    var base = SPEED_DELAYS[this.speed] || SPEED_DELAYS.slow;
    return Math.round(base * (factor || 1));
  };

  FlowchartEngine.prototype.sleep = function (ms, token) {
    return new Promise(function (resolve) {
      setTimeout(function () {
        resolve(token === this.runToken);
      }.bind(this), ms);
    }.bind(this));
  };

  /**
   * タップモード時に光っているブロックがタップされたら呼ばれる
   */
  FlowchartEngine.prototype.advanceTap = function (partName) {
    if (!this.running || !this.tapResolver) return false;
    var matches =
      partName === this.waitingPart ||
      (this.waitingPart === "loopback" && partName === "header");
    if (!matches) return false;

    var resolve = this.tapResolver;
    this.tapResolver = null;
    this.waitingPart = null;
    if (this.cb.onWaitingTap) this.cb.onWaitingTap(null, "");
    resolve(true);
    return true;
  };

  FlowchartEngine.prototype.waitForStep = function (partName, token, autoFactor, tapPrompt) {
    if (token !== this.runToken) return Promise.resolve(false);
    if (this.speed !== "tap") {
      return this.sleep(this.getDelay(autoFactor), token);
    }

    var self = this;
    this.waitingPart = partName;
    if (this.cb.onWaitingTap) {
      this.cb.onWaitingTap(partName, tapPrompt);
    }
    return new Promise(function (resolve) {
      self.tapResolver = function (ok) {
        resolve(ok && token === self.runToken);
      };
    });
  };

  FlowchartEngine.prototype.stop = function () {
    this.runToken += 1;
    this.running = false;
    this.waitingPart = null;
    if (this.tapResolver) {
      var resolve = this.tapResolver;
      this.tapResolver = null;
      resolve(false);
    }
    if (this.cb.onWaitingTap) this.cb.onWaitingTap(null, "");
  };

  FlowchartEngine.prototype.isRunning = function () {
    return this.running;
  };

  /**
   * ロボくんをスムーズにx座標へ歩かせる
   */
  FlowchartEngine.prototype.walkRobot = function (fromX, toX, facing, heldItem, token) {
    var self = this;
    var steps = this.speed === "fast" ? 4 : 7;
    var stepTime = Math.max(28, Math.round(this.getDelay(0.65) / steps));
    var idx = 0;

    function nextStep() {
      if (token !== self.runToken) return Promise.resolve(false);
      idx += 1;
      var t = idx / steps;
      var curX = Math.round(fromX + (toX - fromX) * t);
      self.cb.onRobotPose({
        x: curX,
        y: 128,
        facing: facing,
        walking: idx % 2 === 1 && idx < steps,
        armAngle: 0
      });
      if (heldItem !== undefined) {
        self.cb.onHeldItem(heldItem);
      }
      if (idx >= steps) {
        return Promise.resolve(true);
      }
      return self.sleep(stepTime, token).then(function (ok) {
        return ok ? nextStep() : false;
      });
    }

    return nextStep();
  };

  /**
   * プログラムを実行する
   */
  FlowchartEngine.prototype.run = function (problem, slots) {
    var self = this;
    this.stop();
    var token = this.runToken;
    this.running = true;

    var emptyKeys = [];
    ["repeatCount", "repeatAction", "toolCard", "step1Action", "step2Action"].forEach(function (k) {
      if (!slots[k]) emptyKeys.push(k);
    });

    if (emptyKeys.length > 0) {
      this.running = false;
      this.cb.onRobotFace("confused");
      this.cb.onHighlightError(emptyKeys);
      this.cb.onSpeech("まだ カードが はいっていない ところが あるよ！");
      this.cb.onFinish({
        status: "incomplete",
        title: "カードが たりないよ",
        desc: "あいている わくに ことばカードを いれてね。",
        currentAmount: problem.startAmount || 0
      });
      return Promise.resolve();
    }

    if (slots.repeatCount.kind !== "number") {
      this.running = false;
      this.cb.onRobotFace("confused");
      this.cb.onHighlightError(["repeatCount"]);
      this.cb.onSpeech("ここには すうじの カードを いれよう！");
      this.cb.onFinish({
        status: "error",
        title: "すうじを いれよう",
        desc: "「回」の まえには 1〜5の すうじカードを いれるよ。",
        currentAmount: problem.startAmount || 0
      });
      return Promise.resolve();
    }

    if (slots.repeatAction.value !== "repeat") {
      this.running = false;
      this.cb.onHighlightStep("header");
      this.cb.onHighlightError(["repeatAction"]);
      this.cb.onRobotFace("confused");
      this.cb.onSpeech("？ くりかえすのかどうか わからないよ！");
      this.cb.onFinish({
        status: "error",
        title: "「くりかえす。」を いれよう",
        desc: "うえの わくには「くりかえす。」の カードが はいるよ。",
        currentAmount: problem.startAmount || 0
      });
      return Promise.resolve();
    }

    var totalLoops = slots.repeatCount.value;
    var currentAmount = problem.startAmount || 0;
    var robotX = 185;
    var isMushroom = problem.theme === "mushroom";
    var sourceLabel = isMushroom ? "もり" : "バケツ";
    var targetLabel = isMushroom ? "かご" : "金魚ばち";
    var joinWord = (problem.flowchartLabels && problem.flowchartLabels.toolSuffix) || "で";

    self.cb.onAmountChange(currentAmount);
    self.cb.onRobotFace("working");
    self.cb.onHeldItem(null);

    function formatAmt(val) {
      return global.ROBO_PROBLEMS.formatAmount(problem.theme, val);
    }

    function makeHeld(toolCard, full) {
      if (isMushroom) {
        return { theme: "mushroom", count: toolCard.value, full: full };
      }
      var cupLabel = toolCard.label.replace("ます", "");
      return { theme: "water", label: cupLabel, full: full };
    }

    function runIteration(iter) {
      if (token !== self.runToken) return Promise.resolve();

      var headerWaitPromise;
      if (iter === 1) {
        self.cb.onHighlightStep("header", iter, totalLoops);
        self.cb.onSpeech(totalLoops + "かい くりかえすよ！（いま " + iter + "かいめ）");
        self.cb.onSummary("くりかえし：" + iter + "かいめ ／ " + totalLoops + "かい");
        headerWaitPromise = self.waitForStep(
          "header",
          token,
          0.85,
          "👆 光っている「くりかえす」を タップしてね！"
        );
      } else {
        headerWaitPromise = Promise.resolve(true);
      }

      return headerWaitPromise.then(function (okHeader) {
        if (!okHeader) return;

        // 1. ステップ1（くむ / とる）
        self.cb.onHighlightStep("step1", iter, totalLoops);
        self.cb.onSummary(iter + "かいめ：" + sourceLabel + "の わくを じゅんばんに みるよ");

        return self.waitForStep(
          "step1",
          token,
          0.18,
          "👆 光っている「" + sourceLabel + "から」の わくを タップしてね！"
        );
      }).then(function (okStep1Tap) {
        if (!okStep1Tap) return;

        if (slots.toolCard.kind !== "tool") {
          self.running = false;
          self.cb.onHighlightError(["toolCard"]);
          self.cb.onRobotFace("confused");
          var toolHint = isMushroom ? "1こずつ や 2こずつ" : "1Lます や 1dLます";
          self.cb.onSpeech("「" + slots.toolCard.label + "」じゃ " + (isMushroom ? "とれないよ！" : "くめないよ！"));
          self.cb.onFinish({
            status: "error",
            title: "どうぐ（ます・かず）を えらぼう",
            desc: "「" + joinWord + "」の まえには「" + toolHint + "」を いれるよ。",
            currentAmount: currentAmount
          });
          return;
        }

        if (slots.step1Action.kind !== "action") {
          self.running = false;
          self.cb.onHighlightError(["step1Action"]);
          self.cb.onRobotFace("confused");
          self.cb.onSpeech("なにを するのか わからないよ！");
          self.cb.onFinish({
            status: "error",
            title: "うごきの カードを いれよう",
            desc: sourceLabel + "で なにを するか カードを いれてね。",
            currentAmount: currentAmount
          });
          return;
        }

        if (slots.step1Action.value === "put") {
          return self.walkRobot(robotX, 125, -1, makeHeld(slots.toolCard, false), token).then(function (okWalk) {
            if (!okWalk) return;
            robotX = 125;
            self.running = false;
            self.cb.onHighlightError(["step1Action"]);
            self.cb.onRobotFace("confused");
            self.cb.onSpeech("あれれ？ まだ " + (isMushroom ? "とって" : "くんで") + "ないよ！");
            self.cb.onFinish({
              status: "error",
              title: "じゅんばんが ぎゃくだよ！",
              desc: "さきに「" + (isMushroom ? "きのこを とる。" : "水を くむ。") + "」をしてから、入れよう！",
              currentAmount: currentAmount
            });
          });
        }

        var emptyHeld = makeHeld(slots.toolCard, false);
        var fullHeld = makeHeld(slots.toolCard, true);
        self.cb.onSpeech(sourceLabel + "から " + slots.toolCard.label + " " + joinWord + " " + slots.step1Action.label);
        self.cb.onSummary(iter + "かいめ：" + sourceLabel + "から " + slots.toolCard.label + " " + joinWord + " " + slots.step1Action.label);

        return self.walkRobot(robotX, 118, -1, emptyHeld, token).then(function (okWalk1) {
          if (!okWalk1) return;
          robotX = 118;
          self.cb.onRobotPose({ x: robotX, y: 128, facing: -1, walking: false, armAngle: 26 });
          return self.sleep(self.getDelay(0.45), token);
        }).then(function (okScoop) {
          if (!okScoop) return;
          self.cb.onHeldItem(fullHeld);
          self.cb.onRobotPose({ x: robotX, y: 128, facing: -1, walking: false, armAngle: -10 });
          self.cb.onSplash(76, 136, isMushroom ? "#f87171" : "#38bdf8");
          return self.sleep(self.getDelay(0.45), token);
        }).then(function (okAfterScoop) {
          if (!okAfterScoop) return;
          self.cb.onClearFx();

          // 2. ステップ2（入れる）
          self.cb.onHighlightStep("step2", iter, totalLoops);
          self.cb.onSummary(iter + "かいめ：" + targetLabel + "の わくを みるよ");

          return self.waitForStep(
            "step2",
            token,
            0.18,
            "👆 光っている「" + targetLabel + "に」の わくを タップしてね！"
          );
        }).then(function (okStep2Tap) {
          if (!okStep2Tap) return;

          if (slots.step2Action.kind !== "action") {
            self.running = false;
            self.cb.onHighlightError(["step2Action"]);
            self.cb.onRobotFace("confused");
            self.cb.onSpeech(targetLabel + "で なにを するか わからないよ！");
            self.cb.onFinish({
              status: "error",
              title: "入れる カードを えらぼう",
              desc: targetLabel + "に なにを するか カードを いれてね。",
              currentAmount: currentAmount
            });
            return;
          }

          if (slots.step2Action.value === "take") {
            self.running = false;
            self.cb.onHighlightError(["step2Action"]);
            self.cb.onRobotFace("confused");
            self.cb.onSpeech("もう もっているよ！" + targetLabel + "に いれなきゃ！");
            self.cb.onFinish({
              status: "error",
              title: "2かいとも「とる」に なっているよ",
              desc: "したの わくには「" + (isMushroom ? "きのこを 入れる。" : "水を 入れる。") + "」を いれよう！",
              currentAmount: currentAmount
            });
            return;
          }

          self.cb.onSpeech(targetLabel + "に " + slots.step2Action.label);
          self.cb.onSummary(iter + "かいめ：" + targetLabel + "に " + slots.step2Action.label);

          return self.walkRobot(robotX, 252, 1, fullHeld, token).then(function (okWalk2) {
            if (!okWalk2) return;
            robotX = 252;
            self.cb.onRobotPose({ x: robotX, y: 128, facing: 1, walking: false, armAngle: 32 });
            currentAmount += slots.toolCard.value;
            self.cb.onAmountChange(currentAmount);
            self.cb.onHeldItem(emptyHeld);
            self.cb.onSplash(332, 132, isMushroom ? "#fbbf24" : "#38bdf8");
            self.cb.onSpeech("いま " + formatAmt(currentAmount) + " に なったよ！");
            self.cb.onSummary(iter + "かいめ おわり（いま " + formatAmt(currentAmount) + "）");
            return self.sleep(self.getDelay(0.55), token);
          }).then(function (okPour) {
            if (!okPour) return;
            self.cb.onClearFx();
            self.cb.onRobotPose({ x: robotX, y: 128, facing: 1, walking: false, armAngle: 0 });

            if (iter < totalLoops) {
              self.cb.onHighlightStep("loopback", iter, totalLoops);
              self.cb.onSpeech("うえに もどって、" + (iter + 1) + "かいめ を くりかえすよ！");
              return self.waitForStep(
                "loopback",
                token,
                0.55,
                "👆 したの オレンジの ところを タップすると " + (iter + 1) + "かいめへ もどるよ！"
              ).then(function (okLoop) {
                if (okLoop) return runIteration(iter + 1);
              });
            }

            return self.walkRobot(robotX, 185, 1, null, token).then(function (okEnd) {
              if (!okEnd) return;
              self.running = false;
              self.cb.onHighlightStep(null);
              self.evaluateResult(problem, currentAmount);
            });
          });
        });
      });
    }

    return runIteration(1);
  };

  FlowchartEngine.prototype.evaluateResult = function (problem, currentAmount) {
    var target = problem.targetTotal;
    function formatAmt(val) {
      return global.ROBO_PROBLEMS.formatAmount(problem.theme, val);
    }

    if (currentAmount === target) {
      this.cb.onRobotFace("happy");
      this.cb.onSparkles();
      this.cb.onSpeech("やったー！ ぴったり " + formatAmt(target) + " だね！");
      this.cb.onSummary("せいこう！ ぴったり " + formatAmt(target) + " になったよ！");
      this.cb.onFinish({
        status: "clear",
        title: "はなまる！ だいせいこう！",
        desc: problem.clearSubMessage || ("ぴったり " + formatAmt(target) + " できたよ！"),
        currentAmount: currentAmount
      });
    } else if (currentAmount < target) {
      var diffLow = target - currentAmount;
      this.cb.onRobotFace("confused");
      this.cb.onSpeech("いま " + formatAmt(currentAmount) + " だよ。あと " + formatAmt(diffLow) + " たりないな…");
      this.cb.onSummary("おしい！ あと " + formatAmt(diffLow) + " たりないよ。");
      this.cb.onFinish({
        status: "retry",
        title: "あと " + formatAmt(diffLow) + " たりないよ！",
        desc: "いま " + formatAmt(currentAmount) + " だよ。くりかえす 回数や カードを かえてみよう！",
        currentAmount: currentAmount
      });
    } else {
      var diffHigh = currentAmount - target;
      this.cb.onRobotFace("confused");
      this.cb.onSpeech("あわわ！" + formatAmt(diffHigh) + " おおすぎちゃったよ！");
      this.cb.onSummary("おおすぎ！ " + formatAmt(currentAmount) + " に なっちゃったよ。");
      this.cb.onFinish({
        status: "retry",
        title: formatAmt(diffHigh) + " おおすぎちゃった！",
        desc: "めあては " + formatAmt(target) + " だよ。回数や ます・かずを みなおしてみよう！",
        currentAmount: currentAmount
      });
    }
  };

  global.FlowchartEngine = FlowchartEngine;
})(window);
