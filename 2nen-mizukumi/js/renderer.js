/**
 * renderer.js
 * ステージSVG（バケツ・金魚ばち・もり・かご・ロボくん・目盛り・エフェクト）の描画とアニメーション制御
 * 任意の <svg> 要素に対してインスタンス化できるため、メイン画面・おてほんシミュレータ双方で共通利用可能。
 */
(function (global) {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var instanceCounter = 0;

  function el(tag, attrs, parent) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        node.setAttribute(k, String(attrs[k]));
      });
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function clearNode(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function StageRenderer(svgElement) {
    instanceCounter += 1;
    this.uid = "sr" + instanceCounter;
    this.svg = svgElement || document.getElementById("stage-svg");
    this.problem = null;
    this.currentAmount = 0;

    this._initSvgStructure();
  }

  StageRenderer.prototype._id = function (name) {
    return name + "-" + this.uid;
  };

  StageRenderer.prototype._initSvgStructure = function () {
    clearNode(this.svg);
    var uid = this.uid;

    var defs = el("defs", null, this.svg);

    var skyGrad = el("linearGradient", { id: "skyGrad-" + uid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: "0%", "stop-color": "#f0f9ff" }, skyGrad);
    el("stop", { offset: "100%", "stop-color": "#e0f2fe" }, skyGrad);

    var forestGrad = el("linearGradient", { id: "forestGrad-" + uid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: "0%", "stop-color": "#ecfdf5" }, forestGrad);
    el("stop", { offset: "100%", "stop-color": "#d1fae5" }, forestGrad);

    var waterGrad = el("linearGradient", { id: "waterGrad-" + uid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: "0%", "stop-color": "#38bdf8" }, waterGrad);
    el("stop", { offset: "100%", "stop-color": "#0284c7" }, waterGrad);

    var prevWaterGrad = el("linearGradient", { id: "prevWaterGrad-" + uid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: "0%", "stop-color": "#bae6fd" }, prevWaterGrad);
    el("stop", { offset: "100%", "stop-color": "#7dd3fc" }, prevWaterGrad);

    var bowlClip = el("clipPath", { id: "bowlClip-" + uid }, defs);
    el("path", { d: "M295,126 C283,138 282,192 299,210 C308,220 356,220 365,210 C382,192 381,138 369,126 Z" }, bowlClip);

    this.stageBg = el("rect", { x: 0, y: 0, width: 420, height: 270, rx: 16, fill: "url(#skyGrad-" + uid + ")" }, this.svg);
    this.stageGround = el("rect", { x: 0, y: 216, width: 420, height: 54, rx: 0, fill: "#dcfce7" }, this.svg);
    el("line", { x1: 0, y1: 216, x2: 420, y2: 216, stroke: "#86efac", "stroke-width": 3 }, this.svg);

    this.sourceGroup = el("g", null, this.svg);
    this.targetGroup = el("g", null, this.svg);
    this.fxGroup = el("g", null, this.svg);

    // ロボくん本体構築
    this.robotGroup = el("g", { transform: "translate(185, 130)" }, this.svg);
    el("ellipse", { cx: 0, cy: 84, rx: 28, ry: 7, fill: "rgba(15,23,42,0.14)" }, this.robotGroup);
    el("rect", { x: -16, y: 60, width: 11, height: 22, rx: 4, fill: "#475569" }, this.robotGroup);
    el("rect", { x: 5, y: 60, width: 11, height: 22, rx: 4, fill: "#475569" }, this.robotGroup);
    el("rect", { x: -24, y: 14, width: 48, height: 48, rx: 10, fill: "#10b981", stroke: "#065f46", "stroke-width": 2.5 }, this.robotGroup);
    el("rect", { x: -16, y: 22, width: 32, height: 26, rx: 5, fill: "#fef08a" }, this.robotGroup);
    el("circle", { cx: -7, cy: 31, r: 3.5, fill: "#ef4444" }, this.robotGroup);
    el("circle", { cx: 0, cy: 31, r: 3.5, fill: "#3b82f6" }, this.robotGroup);
    el("circle", { cx: 7, cy: 31, r: 3.5, fill: "#22c55e" }, this.robotGroup);
    el("rect", { x: -10, y: 39, width: 20, height: 5, rx: 2.5, fill: "#cbd5e1" }, this.robotGroup);
    el("path", { d: "M-24,24 L-34,42", stroke: "#64748b", "stroke-width": 7, "stroke-linecap": "round" }, this.robotGroup);
    el("line", { x1: 0, y1: -16, x2: 0, y2: -28, stroke: "#475569", "stroke-width": 3 }, this.robotGroup);
    this.robotBulb = el("circle", { cx: 0, cy: -31, r: 5, fill: "#38bdf8", stroke: "#0284c7", "stroke-width": 2 }, this.robotGroup);
    el("rect", { x: -22, y: -16, width: 44, height: 32, rx: 12, fill: "#f97316", stroke: "#9a3412", "stroke-width": 2.5 }, this.robotGroup);
    el("rect", { x: -16, y: -10, width: 32, height: 20, rx: 7, fill: "#fff7ed" }, this.robotGroup);
    this.robotFace = el("g", null, this.robotGroup);

    this.robotArm = el("g", { transform: "translate(22, 24)" }, this.robotGroup);
    el("path", { d: "M0,0 L16,12", stroke: "#475569", "stroke-width": 7, "stroke-linecap": "round" }, this.robotArm);
    el("circle", { cx: 17, cy: 13, r: 5, fill: "#94a3b8" }, this.robotArm);
    this.robotHeldItem = el("g", { transform: "translate(22, 6)" }, this.robotArm);
  };

  StageRenderer.prototype.setupProblem = function (problem) {
    this.problem = problem;
    this.currentAmount = problem.startAmount || 0;

    if (problem.theme === "mushroom") {
      this.stageBg.setAttribute("fill", "url(#" + this._id("forestGrad") + ")");
      this.stageGround.setAttribute("fill", "#bbf7d0");
    } else {
      this.stageBg.setAttribute("fill", "url(#" + this._id("skyGrad") + ")");
      this.stageGround.setAttribute("fill", "#dcfce7");
    }

    this.drawSource(problem.theme);
    this.drawTarget(problem, this.currentAmount);
    this.setRobotPose({ x: 185, y: 128, walking: false, facing: 1, armAngle: 0 });
    this.setRobotFace("normal");
    this.setHeldItem(null);
    this.clearFx();
  };

  StageRenderer.prototype.drawSource = function (theme) {
    clearNode(this.sourceGroup);
    if (theme === "mushroom") {
      el("path", { d: "M18,216 L18,128 Q18,108 38,108 L62,108 Q82,108 82,128 L82,216 Z", fill: "#92400e", stroke: "#78350f", "stroke-width": 2.5 }, this.sourceGroup);
      el("circle", { cx: 34, cy: 74, r: 34, fill: "#22c55e" }, this.sourceGroup);
      el("circle", { cx: 68, cy: 76, r: 30, fill: "#16a34a" }, this.sourceGroup);
      el("circle", { cx: 50, cy: 52, r: 32, fill: "#4ade80" }, this.sourceGroup);
      el("path", { d: "M42,218 L48,176 L104,176 L112,218 Z", fill: "#b45309", stroke: "#78350f", "stroke-width": 2 }, this.sourceGroup);
      el("ellipse", { cx: 76, cy: 176, rx: 28, ry: 8, fill: "#fde68a", stroke: "#78350f", "stroke-width": 2 }, this.sourceGroup);
      this.drawMiniMushroom(this.sourceGroup, 62, 174, 1);
      this.drawMiniMushroom(this.sourceGroup, 88, 172, 0.9);
      this.drawMiniMushroom(this.sourceGroup, 75, 180, 0.85);
      var lblM = el("text", { x: 76, y: 242, "text-anchor": "middle", "font-size": "14", "font-weight": "bold", fill: "#14532d" }, this.sourceGroup);
      lblM.textContent = "もり";
    } else {
      el("ellipse", { cx: 72, cy: 218, rx: 38, ry: 7, fill: "rgba(15,23,42,0.12)" }, this.sourceGroup);
      el("path", { d: "M38,136 L47,214 C48,220 96,220 97,214 L106,136 Z", fill: "#0284c7", stroke: "#0369a1", "stroke-width": 2.5 }, this.sourceGroup);
      el("path", { d: "M46,144 L52,206", stroke: "#38bdf8", "stroke-width": 4, "stroke-linecap": "round", opacity: "0.55" }, this.sourceGroup);
      el("ellipse", { cx: 72, cy: 136, rx: 34, ry: 9, fill: "#0369a1" }, this.sourceGroup);
      el("ellipse", { cx: 72, cy: 138, rx: 30, ry: 7, fill: "#38bdf8" }, this.sourceGroup);
      el("path", { d: "M52,138 Q62,134 72,138 T92,138", fill: "none", stroke: "#e0f2fe", "stroke-width": 2 }, this.sourceGroup);
      el("path", { d: "M38,138 Q26,158 41,175", fill: "none", stroke: "#64748b", "stroke-width": 3, "stroke-linecap": "round" }, this.sourceGroup);
      var lblB = el("text", { x: 72, y: 242, "text-anchor": "middle", "font-size": "14", "font-weight": "bold", fill: "#0c4a6e" }, this.sourceGroup);
      lblB.textContent = "バケツ";
    }
  };

  StageRenderer.prototype.drawMiniMushroom = function (parent, cx, cy, scale) {
    var g = el("g", { transform: "translate(" + cx + "," + cy + ") scale(" + scale + ")" }, parent);
    el("rect", { x: -3.5, y: -10, width: 7, height: 11, rx: 2.5, fill: "#fef3c7", stroke: "#d97706", "stroke-width": 1.2 }, g);
    el("path", { d: "M-11,-9 C-11,-20 11,-20 11,-9 Z", fill: "#ef4444", stroke: "#991b1b", "stroke-width": 1.3 }, g);
    el("circle", { cx: -4, cy: -14, r: 2, fill: "#ffffff" }, g);
    el("circle", { cx: 4, cy: -12, r: 1.7, fill: "#ffffff" }, g);
    el("circle", { cx: 0, cy: -16, r: 1.5, fill: "#ffffff" }, g);
    return g;
  };

  StageRenderer.prototype.drawTarget = function (problem, amount) {
    clearNode(this.targetGroup);
    if (problem.theme === "mushroom") {
      this.drawMushroomBasket(problem, amount);
    } else {
      this.drawFishbowl(problem, amount);
    }
  };

  StageRenderer.prototype.drawFishbowl = function (problem, amount) {
    var maxScale = problem.maxScale || 10;
    var targetTotal = problem.targetTotal;
    var startAmount = problem.startAmount || 0;
    var ratio = Math.max(0, Math.min(1.08, amount / maxScale));
    var startRatio = Math.max(0, Math.min(1, startAmount / maxScale));
    var targetRatio = Math.max(0, Math.min(1, targetTotal / maxScale));

    var bowlBottom = 214;
    var bowlHeight = 82;
    var waterTop = bowlBottom - bowlHeight * ratio;
    var prevTop = bowlBottom - bowlHeight * startRatio;
    var targetY = bowlBottom - bowlHeight * targetRatio;

    el("ellipse", { cx: 332, cy: 220, rx: 36, ry: 7, fill: "rgba(15,23,42,0.12)" }, this.targetGroup);

    el("path", {
      d: "M295,126 C283,138 282,192 299,210 C308,220 356,220 365,210 C382,192 381,138 369,126 Z",
      fill: "rgba(255,255,255,0.65)",
      stroke: "#94a3b8",
      "stroke-width": 2.5
    }, this.targetGroup);

    var waterClipped = el("g", { "clip-path": "url(#" + this._id("bowlClip") + ")" }, this.targetGroup);
    if (amount > 0) {
      el("rect", {
        x: 278,
        y: waterTop,
        width: 110,
        height: Math.max(0, bowlBottom - waterTop + 10),
        fill: amount > targetTotal ? "#fb7185" : "url(#" + this._id("waterGrad") + ")",
        opacity: "0.85"
      }, waterClipped);

      if (startAmount > 0 && amount >= startAmount) {
        el("rect", {
          x: 278,
          y: prevTop,
          width: 110,
          height: Math.max(0, bowlBottom - prevTop + 10),
          fill: "url(#" + this._id("prevWaterGrad") + ")",
          opacity: "0.6"
        }, waterClipped);
        el("line", { x1: 280, y1: prevTop, x2: 384, y2: prevTop, stroke: "#0284c7", "stroke-width": 1.5, "stroke-dasharray": "3 3" }, waterClipped);
      }

      el("ellipse", {
        cx: 332,
        cy: waterTop,
        rx: 48,
        ry: 4.5,
        fill: amount > targetTotal ? "#fda4af" : "#7dd3fc",
        opacity: "0.9"
      }, waterClipped);

      var fishY = Math.min(200, Math.max(waterTop + 13, 178));
      var fish = el("g", { transform: "translate(328," + fishY + ")" }, waterClipped);
      el("polygon", { points: "10,0 20,-7 20,7", fill: "#f97316" }, fish);
      el("ellipse", { cx: 0, cy: 0, rx: 12, ry: 7.5, fill: "#fb923c" }, fish);
      el("circle", { cx: -5, cy: -2, r: 1.8, fill: "#0f172a" }, fish);
    }

    el("ellipse", { cx: 332, cy: 126, rx: 37, ry: 7.5, fill: "rgba(224,242,254,0.45)", stroke: "#64748b", "stroke-width": 2.5 }, this.targetGroup);
    el("path", { d: "M295,144 C290,162 292,184 301,198", fill: "none", stroke: "#ffffff", "stroke-width": 3, "stroke-linecap": "round", opacity: "0.8" }, this.targetGroup);

    el("line", { x1: 282, y1: targetY, x2: 382, y2: targetY, stroke: "#ef4444", "stroke-width": 2, "stroke-dasharray": "4 3" }, this.targetGroup);
    var targetTag = el("g", { transform: "translate(378," + targetY + ")" }, this.targetGroup);
    el("rect", { x: 0, y: -10, width: 38, height: 20, rx: 5, fill: "#ef4444" }, targetTag);
    var tTxt = el("text", { x: 19, y: 4, "text-anchor": "middle", "font-size": "10", "font-weight": "bold", fill: "#ffffff" }, targetTag);
    tTxt.textContent = global.ROBO_PROBLEMS.formatWater(targetTotal);

    if (amount > targetTotal && ratio >= 1.0) {
      el("path", { d: "M294,126 Q284,142 288,162", fill: "none", stroke: "#38bdf8", "stroke-width": 4, "stroke-linecap": "round" }, this.targetGroup);
      el("path", { d: "M370,126 Q380,142 376,162", fill: "none", stroke: "#38bdf8", "stroke-width": 4, "stroke-linecap": "round" }, this.targetGroup);
    }

    var lbl = el("text", { x: 332, y: 242, "text-anchor": "middle", "font-size": "14", "font-weight": "bold", fill: "#0c4a6e" }, this.targetGroup);
    lbl.textContent = "金魚ばち（いま " + global.ROBO_PROBLEMS.formatWater(amount) + "）";
  };

  StageRenderer.prototype.drawMushroomBasket = function (problem, amount) {
    var targetTotal = problem.targetTotal;

    el("ellipse", { cx: 332, cy: 220, rx: 42, ry: 7, fill: "rgba(15,23,42,0.12)" }, this.targetGroup);
    el("ellipse", { cx: 332, cy: 156, rx: 42, ry: 11, fill: "#92400e", stroke: "#78350f", "stroke-width": 2 }, this.targetGroup);

    var countToDraw = Math.min(12, Math.max(0, amount));
    var positions = [
      [310, 162], [332, 163], [354, 162],
      [320, 155], [344, 155], [302, 156],
      [360, 156], [332, 149], [315, 148],
      [348, 148], [325, 142], [340, 142]
    ];
    for (var i = 0; i < countToDraw; i++) {
      var pos = positions[i];
      this.drawMiniMushroom(this.targetGroup, pos[0], pos[1], 0.92);
    }

    el("path", {
      d: "M290,156 L300,214 C302,220 362,220 364,214 L374,156 Z",
      fill: "#d97706",
      stroke: "#78350f",
      "stroke-width": 2.5
    }, this.targetGroup);
    el("line", { x1: 294, y1: 174, x2: 370, y2: 174, stroke: "#92400e", "stroke-width": 2 }, this.targetGroup);
    el("line", { x1: 297, y1: 194, x2: 367, y2: 194, stroke: "#92400e", "stroke-width": 2 }, this.targetGroup);
    el("line", { x1: 316, y1: 158, x2: 320, y2: 217, stroke: "#92400e", "stroke-width": 2 }, this.targetGroup);
    el("line", { x1: 348, y1: 158, x2: 344, y2: 217, stroke: "#92400e", "stroke-width": 2 }, this.targetGroup);

    var badge = el("g", { transform: "translate(372,130)" }, this.targetGroup);
    el("rect", { x: -12, y: -12, width: 52, height: 22, rx: 11, fill: amount === targetTotal ? "#16a34a" : "#ef4444" }, badge);
    var bTxt = el("text", { x: 14, y: 3, "text-anchor": "middle", "font-size": "11", "font-weight": "bold", fill: "#ffffff" }, badge);
    bTxt.textContent = "めあて " + targetTotal + "こ";

    var lbl = el("text", { x: 332, y: 242, "text-anchor": "middle", "font-size": "14", "font-weight": "bold", fill: "#14532d" }, this.targetGroup);
    lbl.textContent = "かご（いま " + amount + "こ）";
  };

  StageRenderer.prototype.updateAmount = function (amount) {
    this.currentAmount = amount;
    if (this.problem) {
      this.drawTarget(this.problem, amount);
    }
  };

  StageRenderer.prototype.setRobotPose = function (opts) {
    var x = opts.x !== undefined ? opts.x : 185;
    var y = opts.y !== undefined ? opts.y : 128;
    var facing = opts.facing !== undefined ? opts.facing : 1;
    var bob = opts.walking ? -5 : 0;
    this.robotGroup.setAttribute(
      "transform",
      "translate(" + x + "," + (y + bob) + ") scale(" + facing + ",1)"
    );
    var armAngle = opts.armAngle || 0;
    this.robotArm.setAttribute("transform", "translate(22, 24) rotate(" + armAngle + ")");
  };

  StageRenderer.prototype.setRobotFace = function (mood) {
    clearNode(this.robotFace);
    if (mood === "happy") {
      el("path", { d: "M-11,-1 Q-7,-6 -3,-1", fill: "none", stroke: "#0f172a", "stroke-width": 2.4, "stroke-linecap": "round" }, this.robotFace);
      el("path", { d: "M3,-1 Q7,-6 11,-1", fill: "none", stroke: "#0f172a", "stroke-width": 2.4, "stroke-linecap": "round" }, this.robotFace);
      el("path", { d: "M-6,4 Q0,10 6,4", fill: "#ef4444", stroke: "#0f172a", "stroke-width": 1.6 }, this.robotFace);
      this.robotBulb.setAttribute("fill", "#facc15");
    } else if (mood === "confused") {
      el("circle", { cx: -7, cy: -2, r: 3, fill: "#0f172a" }, this.robotFace);
      el("circle", { cx: 7, cy: -2, r: 3, fill: "#0f172a" }, this.robotFace);
      el("path", { d: "M-5,6 Q-2,3 0,6 T5,6", fill: "none", stroke: "#ef4444", "stroke-width": 2, "stroke-linecap": "round" }, this.robotFace);
      this.robotBulb.setAttribute("fill", "#ef4444");
    } else {
      el("circle", { cx: -7, cy: -2, r: 3.2, fill: "#0f172a" }, this.robotFace);
      el("circle", { cx: 7, cy: -2, r: 3.2, fill: "#0f172a" }, this.robotFace);
      el("path", { d: "M-5,5 Q0,9 5,5", fill: "none", stroke: "#0f172a", "stroke-width": 2, "stroke-linecap": "round" }, this.robotFace);
      this.robotBulb.setAttribute("fill", mood === "working" ? "#4ade80" : "#38bdf8");
    }
  };

  StageRenderer.prototype.setHeldItem = function (item) {
    clearNode(this.robotHeldItem);
    if (!item) return;

    if (item.theme === "water") {
      var isBig = item.label === "1L";
      var isMid = item.label === "5dL";
      var w = isBig ? 24 : isMid ? 20 : 15;
      var h = isBig ? 24 : isMid ? 20 : 15;
      var x0 = -w / 2;
      var y0 = -h / 2;

      el("path", {
        d: "M" + (x0 + w) + "," + (y0 + 4) + " Q" + (x0 + w + 8) + "," + (y0 + h / 2) + " " + (x0 + w) + "," + (y0 + h - 4),
        fill: "none",
        stroke: "#0284c7",
        "stroke-width": 2.5
      }, this.robotHeldItem);

      el("rect", {
        x: x0,
        y: y0,
        width: w,
        height: h,
        rx: 3,
        fill: "rgba(255,255,255,0.85)",
        stroke: "#0284c7",
        "stroke-width": 2
      }, this.robotHeldItem);

      if (item.full) {
        el("rect", {
          x: x0 + 2,
          y: y0 + 5,
          width: w - 4,
          height: h - 7,
          rx: 2,
          fill: "#38bdf8"
        }, this.robotHeldItem);
      }

      var txt = el("text", {
        x: 0,
        y: 4,
        "text-anchor": "middle",
        "font-size": isBig ? "9" : "7.5",
        "font-weight": "bold",
        fill: item.full ? "#0c4a6e" : "#0284c7"
      }, this.robotHeldItem);
      txt.textContent = item.label;
    } else if (item.theme === "mushroom") {
      if (item.full) {
        this.drawMiniMushroom(this.robotHeldItem, 0, 6, 0.95);
        if (item.count >= 2) {
          this.drawMiniMushroom(this.robotHeldItem, 11, 8, 0.85);
        }
      }
    }
  };

  StageRenderer.prototype.showSplash = function (x, y, color) {
    clearNode(this.fxGroup);
    var c = color || "#38bdf8";
    var pts = [[-14, -10], [0, -18], [14, -10], [-8, -22], [10, -20]];
    var self = this;
    pts.forEach(function (p) {
      el("circle", { cx: x + p[0], cy: y + p[1], r: 3.5, fill: c, opacity: "0.9" }, self.fxGroup);
    });
  };

  StageRenderer.prototype.showSparkles = function () {
    clearNode(this.fxGroup);
    var spots = [[265, 95], [385, 90], [250, 145], [395, 160], [180, 75]];
    var self = this;
    spots.forEach(function (s) {
      var t = el("text", { x: s[0], y: s[1], "font-size": "18" }, self.fxGroup);
      t.textContent = "✨";
    });
  };

  StageRenderer.prototype.clearFx = function () {
    clearNode(this.fxGroup);
  };

  global.StageRenderer = StageRenderer;
})(window);
