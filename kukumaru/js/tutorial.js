(function (global) {
  'use strict';

  /**
   * チュートリアルコントローラー（2のひよこが吹き出しで案内しながら実際に消す体験）
   */
  function TutorialController(sound, callbacks) {
    this.sound = sound;
    this.cb = callbacks || {};

    this.overlay = document.getElementById('overlay-tutorial');
    this.chickCanvas = document.getElementById('tut-chick-canvas');
    this.speechEl = document.getElementById('tut-speech');
    this.boardEl = document.getElementById('tut-board');
    this.eqFirst = document.getElementById('tut-eq-first');
    this.eqFactor = document.getElementById('tut-eq-factor');
    this.eqProd = document.getElementById('tut-eq-prod');
    this.btnNext = document.getElementById('tut-btn-next');
    this.btnSkip = document.getElementById('tut-btn-skip');
    this.btnPlay = document.getElementById('tut-btn-play');
    this.btnTitle = document.getElementById('tut-btn-title');
    this.stepDots = document.getElementById('tut-step-dots');
    this.cooldownBadge = document.getElementById('tut-cooldown-badge');

    this.step = 0;
    this.selectedIds = [];
    this.cards = [];
    this.active = false;

    this.bindEvents();
    this.drawChick();
  }

  TutorialController.prototype.drawChick = function () {
    if (!this.chickCanvas || !global.KukuTsumu.drawCharacterIcon) return;
    var size = 84;
    var dpr = Math.min(2.5, global.devicePixelRatio || 1);
    this.chickCanvas.width = Math.round(size * dpr);
    this.chickCanvas.height = Math.round(size * dpr);
    var ctx = this.chickCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    global.KukuTsumu.drawCharacterIcon(ctx, 2, size * 0.5, size * 0.55, size * 0.38);
  };

  TutorialController.prototype.bindEvents = function () {
    var self = this;
    if (this.btnNext) {
      this.btnNext.addEventListener('click', function () {
        self.sound && self.sound.unlock();
        self.sound && self.sound.playSelect(0, false);
        if (self.step === 0) {
          self.goStep(1);
        } else if (self.step === 4) {
          self.goStep(5);
        }
      });
    }
    if (this.btnSkip) {
      this.btnSkip.addEventListener('click', function () {
        self.close();
      });
    }
    if (this.btnTitle) {
      this.btnTitle.addEventListener('click', function () {
        self.close();
      });
    }
    if (this.btnPlay) {
      this.btnPlay.addEventListener('click', function () {
        self.close();
        if (self.cb.onStartGame) self.cb.onStartGame();
      });
    }
  };

  TutorialController.prototype.open = function () {
    if (!this.overlay) return;
    this.active = true;
    this.sound && this.sound.unlock();
    this.drawChick();
    this.buildBoard();
    this.overlay.classList.remove('hidden');
    this.goStep(0);
  };

  TutorialController.prototype.close = function () {
    if (!this.overlay) return;
    this.active = false;
    this.overlay.classList.add('hidden');
    if (this.cb.onClose) this.cb.onClose();
  };

  TutorialController.prototype.buildBoard = function () {
    this.cards = [
      { id: 'c2', value: 2, hero: true, cleared: false },
      { id: 'c3', value: 3, hero: false, cleared: false },
      { id: 'c6', value: 6, hero: false, cleared: false },
      { id: 'c4', value: 4, hero: false, cleared: false },
      { id: 'c8', value: 8, hero: false, cleared: false },
      { id: 'c5', value: 5, hero: false, cleared: false }
    ];
    this.selectedIds = [];
    this.renderBoard();
  };

  TutorialController.prototype.updateEquation = function (a, b, c, state) {
    if (!this.eqFirst || !this.eqFactor || !this.eqProd) return;
    this.eqFirst.textContent = a || '?';
    this.eqFactor.textContent = b || '?';
    this.eqProd.textContent = c || '?';
    var bar = this.eqFirst.closest('.tut-eq-bar');
    if (bar) {
      bar.classList.remove('is-valid', 'is-invalid', 'is-cooldown');
      if (state) bar.classList.add('is-' + state);
    }
  };

  TutorialController.prototype.bounceChick = function () {
    if (!this.chickCanvas) return;
    this.chickCanvas.classList.remove('is-hopping');
    void this.chickCanvas.offsetWidth;
    this.chickCanvas.classList.add('is-hopping');
  };

  TutorialController.prototype.renderDots = function () {
    if (!this.stepDots) return;
    var activeIdx = Math.min(4, Math.max(0, this.step));
    var html = '';
    for (var i = 0; i < 5; i++) {
      html += '<span class="tut-dot' + (i === activeIdx ? ' is-active' : (i < activeIdx ? ' is-done' : '')) + '"></span>';
    }
    this.stepDots.innerHTML = html;
  };

  TutorialController.prototype.goStep = function (stepNum) {
    this.step = stepNum;
    this.bounceChick();
    this.renderDots();

    if (this.btnNext) this.btnNext.classList.add('hidden');
    if (this.btnPlay) this.btnPlay.classList.add('hidden');
    if (this.btnTitle) this.btnTitle.classList.add('hidden');
    if (this.cooldownBadge) this.cooldownBadge.classList.add('hidden');

    if (stepNum === 0) {
      this.speechEl.innerHTML = 'ぴよっ！ぼくは <strong>「2」のひよこ</strong> だよ！<br>いっしょに九九をけしてみよう！';
      this.updateEquation('?', '?', '?', '');
      if (this.btnNext) {
        this.btnNext.textContent = 'やってみる！';
        this.btnNext.classList.remove('hidden');
      }
    } else if (stepNum === 1) {
      this.selectedIds = [];
      this.speechEl.innerHTML = 'まずは <strong>① かけられる数（しゅやくの「2」）</strong> を<br>ツンツン（タップ）してみよう！';
      this.updateEquation('?', '?', '?', '');
    } else if (stepNum === 2) {
      this.speechEl.innerHTML = 'いいね！つぎは <strong>② かける数「3」</strong> を<br>ツンツンしよう！';
      this.updateEquation('2', '?', '?', '');
    } else if (stepNum === 3) {
      this.speechEl.innerHTML = 'さいごは <strong>③ こたえ「6」</strong> をツンツン！<br><strong>①→②→③のじゅんばん</strong> でけせるよ！';
      this.updateEquation('2', '3', '?', '');
    } else if (stepNum === 4) {
      this.selectedIds = [];
      this.speechEl.innerHTML = 'やった〜！きえたね！<br><strong>おなじ九九はしばらく「おやすみ」</strong>！（じっくり・チャレンジは2回、ハードは3回）<br>こんどは <strong>2 → 4 → 8</strong> をけしてみよう！';
      this.updateEquation('?', '?', '?', '');
      if (this.cooldownBadge) {
        this.cooldownBadge.classList.remove('hidden');
      }
      // Prepare fresh board where 2×3 is shown as resting, and 2,4,8 can be cleared!
      this.cards = [
        { id: 'c2b', value: 2, hero: true, cleared: false },
        { id: 'c4b', value: 4, hero: false, cleared: false },
        { id: 'c8b', value: 8, hero: false, cleared: false },
        { id: 'c3r', value: 3, hero: false, cleared: false, resting: true },
        { id: 'c6r', value: 6, hero: false, cleared: false, resting: true },
        { id: 'c5b', value: 5, hero: false, cleared: false }
      ];
    } else if (stepNum === 5) {
      this.speechEl.innerHTML = '<strong>かんぺき！ばっちりおぼえたね！</strong><br>すきな <strong>じかん</strong> と <strong>むずかしさ</strong> をえらんで、<br>くくまる！にチャレンジしよう！';
      this.updateEquation('2', '4', '8', 'valid');
      if (this.btnPlay) this.btnPlay.classList.remove('hidden');
      if (this.btnTitle) this.btnTitle.classList.remove('hidden');
    }

    this.renderBoard();
  };

  TutorialController.prototype.handleCardTap = function (card) {
    if (!this.active || card.cleared) return;
    this.sound && this.sound.unlock();

    if (this.step === 1) {
      if (card.value === 2) {
        this.selectedIds = [card.id];
        this.sound && this.sound.playSelect(0, false);
        this.goStep(2);
      } else {
        this.sound && this.sound.playInvalid();
        this.speechEl.innerHTML = 'おしい！まずはキラキラの <strong>「2」</strong> を<br>ツンツンしてね！';
        this.bounceChick();
      }
      return;
    }

    if (this.step === 2) {
      if (card.value === 3) {
        this.selectedIds.push(card.id);
        this.sound && this.sound.playSelect(1, false);
        this.goStep(3);
      } else if (card.value !== 2) {
        this.sound && this.sound.playInvalid();
        this.speechEl.innerHTML = 'つぎは光っている <strong>「3」</strong> を<br>ツンツンしてね！';
        this.bounceChick();
      }
      return;
    }

    if (this.step === 3) {
      if (card.value === 6) {
        this.selectedIds.push(card.id);
        this.updateEquation('2', '3', '6', 'valid');
        this.sound && this.sound.playMatch(1, false, false);
        var self = this;
        for (var i = 0; i < this.cards.length; i++) {
          if (this.selectedIds.indexOf(this.cards[i].id) !== -1) {
            this.cards[i].cleared = true;
          }
        }
        this.renderBoard();
        this.speechEl.innerHTML = '<strong>ぴんぽーん！ 2 × 3 = 6 ！</strong><br>とってもじょうずだね！';
        this.bounceChick();
        setTimeout(function () {
          if (self.active && self.step === 3) {
            self.goStep(4);
          }
        }, 900);
      } else {
        this.sound && this.sound.playInvalid();
        this.speechEl.innerHTML = '2×3 のこたえは？光っている <strong>「6」</strong> を<br>ツンツンしよう！';
        this.bounceChick();
      }
      return;
    }

    if (this.step === 4) {
      if (card.resting) {
        this.sound && this.sound.playInvalid();
        this.speechEl.innerHTML = 'おっ！<strong>2×3 はおやすみ中</strong> だよ！<br>べつの九九 <strong>「2 → 4 → 8」</strong> をけしてみよう！';
        this.updateEquation('2', '3', '6', 'cooldown');
        this.bounceChick();
        return;
      }
      var idx = this.selectedIds.indexOf(card.id);
      if (idx !== -1) {
        this.selectedIds.splice(idx, 1);
        this.syncStep4Equation();
        this.renderBoard();
        return;
      }
      if (this.selectedIds.length === 0 && card.value !== 2) {
        this.sound && this.sound.playInvalid();
        this.speechEl.innerHTML = 'まずはキラキラの <strong>「2」</strong> から<br>えらんでね！';
        this.bounceChick();
        return;
      }
      if (this.selectedIds.length === 1 && card.value !== 4) {
        this.sound && this.sound.playInvalid();
        this.speechEl.innerHTML = 'おしい！じゅんばんは <strong>①2 → ②4 → ③8</strong> だよ！<br>つぎは <strong>「4」</strong> をツンツンしよう！';
        this.bounceChick();
        return;
      }
      if (this.selectedIds.length === 2 && card.value !== 8) {
        this.sound && this.sound.playInvalid();
        this.speechEl.innerHTML = 'さいごはこたえの <strong>「8」</strong> をツンツン！';
        this.bounceChick();
        return;
      }
      this.selectedIds.push(card.id);
      this.sound && this.sound.playSelect(Math.min(1, this.selectedIds.length - 1), false);
      this.syncStep4Equation();
      this.renderBoard();

      if (this.selectedIds.length === 3) {
        var vals = this.getSelectedValues();
        if (vals[0] === 2 && vals[1] === 4 && vals[2] === 8) {
          this.updateEquation('2', '4', '8', 'valid');
          this.sound && this.sound.playMatch(2, false, false);
          for (var j = 0; j < this.cards.length; j++) {
            if (this.selectedIds.indexOf(this.cards[j].id) !== -1) {
              this.cards[j].cleared = true;
            }
          }
          this.renderBoard();
          var self2 = this;
          setTimeout(function () {
            if (self2.active && self2.step === 4) {
              self2.goStep(5);
            }
          }, 700);
        } else {
          this.updateEquation(String(vals[0]), String(vals[1]), String(vals[2]), 'invalid');
          this.sound && this.sound.playInvalid();
          this.speechEl.innerHTML = 'おしい！<strong>「2」と「4」と「8」</strong> を<br>えらぶと <strong>2×4=8</strong> できえるよ！';
          this.bounceChick();
          var self3 = this;
          setTimeout(function () {
            if (self3.active && self3.step === 4) {
              self3.selectedIds = [];
              self3.updateEquation('?', '?', '?', '');
              self3.renderBoard();
            }
          }, 600);
        }
      }
    }
  };

  TutorialController.prototype.getSelectedValues = function () {
    var out = [];
    for (var i = 0; i < this.selectedIds.length; i++) {
      for (var j = 0; j < this.cards.length; j++) {
        if (this.cards[j].id === this.selectedIds[i]) {
          out.push(this.cards[j].value);
          break;
        }
      }
    }
    return out;
  };

  TutorialController.prototype.syncStep4Equation = function () {
    var vals = this.getSelectedValues();
    if (vals.length === 0) this.updateEquation('?', '?', '?', '');
    else if (vals.length === 1) this.updateEquation(String(vals[0]), '?', '?', '');
    else if (vals.length === 2) {
      if (vals[1] === 8) this.updateEquation('2', '?', '8', '');
      else this.updateEquation(String(vals[0]), String(vals[1]), '?', '');
    }
  };

  TutorialController.prototype.renderBoard = function () {
    if (!this.boardEl) return;
    var self = this;
    this.boardEl.innerHTML = '';

    var guideVal = this.step === 1 ? 2 : (this.step === 2 ? 3 : (this.step === 3 ? 6 : -1));

    for (var i = 0; i < this.cards.length; i++) {
      (function (card) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tut-card';
        if (card.cleared) btn.classList.add('is-cleared');
        if (self.selectedIds.indexOf(card.id) !== -1) btn.classList.add('is-selected');
        if (card.hero && !card.cleared && self.selectedIds.length === 0 && (self.step === 1 || self.step === 4)) {
          btn.classList.add('is-hero');
        }
        if (card.resting) btn.classList.add('is-resting');
        if (card.value === guideVal && !card.cleared) {
          btn.classList.add('is-guide');
        }
        btn.setAttribute('aria-label', card.value + ' のキャラ');

        var cv = document.createElement('canvas');
        var size = 66;
        var dpr = Math.min(2.5, global.devicePixelRatio || 1);
        cv.width = Math.round(size * dpr);
        cv.height = Math.round(size * dpr);
        cv.className = 'tut-char-canvas';
        var cx = cv.getContext('2d');
        cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (global.KukuTsumu.drawCharacterIcon) {
          global.KukuTsumu.drawCharacterIcon(cx, card.value, size * 0.5, size * 0.56, size * 0.37);
        }
        btn.appendChild(cv);

        if (card.value === guideVal && !card.cleared) {
          var pointer = document.createElement('span');
          pointer.className = 'tut-finger';
          pointer.setAttribute('aria-hidden', 'true');
          pointer.textContent = '👆';
          btn.appendChild(pointer);
        }
        if (card.resting) {
          var rest = document.createElement('span');
          rest.className = 'tut-rest-tag';
          rest.textContent = 'おやすみ';
          btn.appendChild(rest);
        }

        btn.addEventListener('click', function () {
          self.handleCardTap(card);
        });
        self.boardEl.appendChild(btn);
      })(this.cards[i]);
    }
  };

  global.KukuTsumu = global.KukuTsumu || {};
  global.KukuTsumu.TutorialController = TutorialController;
})(window);
