(function (global) {
  'use strict';

  /**
   * 1年生算数「うごきを わけよう！」ミッション定義
   * 各ミッションは「正しい順番」と「途中で間違えた時のロボットくんの反応」を持つ。
   */
  var MISSIONS = [
    {
      id: 'hamigaki',
      shortTitle: 'はみがき',
      badge: 'れいだい',
      icon: '🪥',
      title: 'はみがきを しよう',
      prompt: 'はみがきを する ときの うごきを 「小さい うごき」に わけて みよう！',
      stageTheme: 'bathroom',
      successMessage: 'やったね！ はが ピカピカに なったよ！ 6つの うごきに わけられたね！',
      initialPose: 'idle',
      initialSpeech: 'はみがき するよ！ どの じゅんばんで うごけば いいかな？',
      cards: [
        { id: 'hold_brush', label: 'はブラシを もつ。', icon: '🪥', color: '#3B82F6', anim: 'brush-hold', speech: '1ばん！ はブラシを ぎゅっと もったよ！' },
        { id: 'put_paste', label: 'はみがきこを つける。', icon: '🧴', color: '#06B6D4', anim: 'brush-paste', speech: 'むにゅっ！ はみがきこを つけたよ！' },
        { id: 'in_mouth', label: 'はブラシを くちに いれる。', icon: '😮', color: '#8B5CF6', anim: 'brush-in', speech: 'あーん！ くちに いれたよ！' },
        { id: 'brush_teeth', label: 'はを みがく。', icon: '✨', color: '#10B981', anim: 'brush-scrub', speech: 'シャカシャカ！ はを みがいて いるよ！' },
        { id: 'out_mouth', label: 'はブラシを くちから だす。', icon: '💨', color: '#F59E0B', anim: 'brush-out', speech: 'すっ！ くちから だしたよ！' },
        { id: 'rinse_mouth', label: 'くちを ゆすぐ。', icon: '🥤', color: '#EC4899', anim: 'brush-rinse', speech: 'ぶくぶく ぺっ！ くちを ゆすいだよ！' }
      ],
      correctOrder: ['hold_brush', 'put_paste', 'in_mouth', 'brush_teeth', 'out_mouth', 'rinse_mouth'],
      shuffleOrder: ['in_mouth', 'hold_brush', 'rinse_mouth', 'put_paste', 'out_mouth', 'brush_teeth'],
      validateStep: function (stepId, doneSet) {
        if (stepId === 'put_paste') {
          if (!doneSet.hold_brush) {
            return { ok: false, anim: 'error-no-brush', msg: 'あれれ？ はブラシを もって いないのに、てに はみがきこを だしちゃった！' };
          }
          if (doneSet.in_mouth && !doneSet.out_mouth) {
            return { ok: false, anim: 'error-paste-in-mouth', msg: 'うわっ！ くちの なかに いれた あとに はみがきこを つけようと してるよ！' };
          }
        }
        if (stepId === 'in_mouth') {
          if (!doneSet.hold_brush) {
            return { ok: false, anim: 'error-no-brush', msg: 'あれ？ まだ はブラシを もって いないよ！ さきに はブラシを もとうね！' };
          }
          if (!doneSet.put_paste) {
            return { ok: false, anim: 'error-no-paste', msg: 'あっ！ はみがきこを つける まえに くちに いれちゃった！' };
          }
        }
        if (stepId === 'brush_teeth') {
          if (!doneSet.hold_brush) {
            return { ok: false, anim: 'error-air-brush', msg: 'あれれ？ はブラシが ないのに、くうきを みがいて いるよ！' };
          }
          if (!doneSet.in_mouth) {
            return { ok: false, anim: 'error-air-brush', msg: 'くちを あけて いれる まえに みがこうと しちゃった！' };
          }
          if (doneSet.out_mouth) {
            return { ok: false, anim: 'error-air-brush', msg: 'もう くちから だした あとだから、はを みがけないよ！' };
          }
        }
        if (stepId === 'out_mouth') {
          if (!doneSet.in_mouth) {
            return { ok: false, anim: 'error-confused', msg: 'まだ はブラシを くちに いれて いないから、だせないよ！' };
          }
          if (!doneSet.brush_teeth) {
            return { ok: false, anim: 'error-confused', msg: 'あっ！ まだ はを みがいて いないのに、だしたら もったいないよ！' };
          }
        }
        if (stepId === 'rinse_mouth') {
          if (!doneSet.brush_teeth) {
            return { ok: false, anim: 'error-confused', msg: 'まだ はを みがいて いないよ！ さきに みがいてから ゆすごうね！' };
          }
          if (doneSet.in_mouth && !doneSet.out_mouth) {
            return { ok: false, anim: 'error-rinse-with-brush', msg: 'ぶくぶく！ はブラシを くちに いれた まま みずを のんじゃった！ さきに だそうね！' };
          }
        }
        return { ok: true };
      }
    },

    {
      id: 'enpitsu',
      shortTitle: 'えんぴつ',
      badge: 'やってみよう',
      icon: '✏️',
      title: 'えんぴつを けずろう',
      prompt: 'えんぴつを けずる ときの うごきを 「小さい うごき」に わけて みよう！',
      stageTheme: 'desk',
      successMessage: 'すごい！ えんぴつが とがって、つくえも きれいに なったね！',
      initialPose: 'idle',
      initialSpeech: 'えんぴつが まるく なっちゃった！ どうやって けずるのかな？',
      cards: [
        { id: 'hold_pencil', label: 'えんぴつを もつ。', icon: '✏️', color: '#F59E0B', anim: 'pencil-hold', speech: 'えんぴつを もったよ！' },
        { id: 'insert_pencil', label: 'けずりきに いれる。', icon: '📥', color: '#3B82F6', anim: 'pencil-insert', speech: 'カチッ！ けずりきに さしたよ！' },
        { id: 'turn_handle', label: 'ハンドルを まわす。', icon: '🔄', color: '#10B981', anim: 'pencil-crank', speech: 'ぐるぐる〜！ ハンドルを まわしているよ！' },
        { id: 'pull_pencil', label: 'えんぴつを ぬく。', icon: '📤', color: '#8B5CF6', anim: 'pencil-pull', speech: 'すぽっ！ ピンと とがった えんぴつを ぬいたよ！' },
        { id: 'empty_shavings', label: 'けずりかすを すてる。', icon: '🗑️', color: '#EC4899', anim: 'pencil-trash', speech: 'ポイッ！ けずりかすを ごみばこに すてたよ！' }
      ],
      correctOrder: ['hold_pencil', 'insert_pencil', 'turn_handle', 'pull_pencil', 'empty_shavings'],
      shuffleOrder: ['turn_handle', 'empty_shavings', 'hold_pencil', 'pull_pencil', 'insert_pencil'],
      validateStep: function (stepId, doneSet) {
        if (stepId === 'insert_pencil' && !doneSet.hold_pencil) {
          return { ok: false, anim: 'error-confused', msg: 'あれれ？ えんぴつを もって いないから、けずりきに いれられないよ！' };
        }
        if (stepId === 'turn_handle' && !doneSet.insert_pencil) {
          return { ok: false, anim: 'error-empty-crank', msg: 'カラカラカラ… えんぴつが はいって いないのに まわしちゃった！' };
        }
        if (stepId === 'pull_pencil') {
          if (!doneSet.insert_pencil) {
            return { ok: false, anim: 'error-confused', msg: 'まだ けずりきに えんぴつを いれて いないよ！' };
          }
          if (!doneSet.turn_handle) {
            return { ok: false, anim: 'error-dull-pencil', msg: 'すぽっ… あれ？ ハンドルを まわして いないから まだ まるい ままだった！' };
          }
        }
        if (stepId === 'empty_shavings') {
          if (!doneSet.turn_handle) {
            return { ok: false, anim: 'error-confused', msg: 'まだ けずって いないから、けずりかすが ぜんぜん ないよ！' };
          }
          if (!doneSet.pull_pencil) {
            return { ok: false, anim: 'error-confused', msg: 'あっ！ えんぴつが ささった ままだよ！ さきに えんぴつを ぬこうね！' };
          }
        }
        return { ok: true };
      }
    },

    {
      id: 'tearai',
      shortTitle: 'てあらい',
      badge: 'もんだい 3',
      icon: '🫧',
      title: 'てを あらおう',
      prompt: 'そとから かえったら てあらい！ 「小さい うごき」に わけて みよう！',
      stageTheme: 'bathroom',
      successMessage: 'ぴっかぴか！ バイキンも いなくなって いい きもち！',
      initialPose: 'idle',
      initialSpeech: 'あそんだ あとは てあらいだね！ じゅんばんを おしえて！',
      cards: [
        { id: 'turn_faucet', label: 'みずを だす。', icon: '🚰', color: '#0EA5E9', anim: 'wash-faucet', speech: 'ジャーッ！ みずを だして てを ぬらしたよ！' },
        { id: 'put_soap', label: 'せっけんを つける。', icon: '🧼', color: '#EC4899', anim: 'wash-soap', speech: 'プッシュ！ せっけんを てに つけたよ！' },
        { id: 'scrub_hands', label: 'ごしごし あらう。', icon: '🫧', color: '#10B981', anim: 'wash-scrub', speech: 'あわあわ ごしごし！ ゆびの あいだも あらうよ！' },
        { id: 'rinse_hands', label: 'みずで ながす。', icon: '💧', color: '#3B82F6', anim: 'wash-rinse', speech: 'ザーッ！ あわを みずで きれいに ながしたよ！' },
        { id: 'wipe_towel', label: 'タオルで ふく。', icon: '🧻', color: '#F59E0B', anim: 'wash-towel', speech: 'ふきふき！ タオルで きれいに ふいたよ！' }
      ],
      correctOrder: ['turn_faucet', 'put_soap', 'scrub_hands', 'rinse_hands', 'wipe_towel'],
      shuffleOrder: ['scrub_hands', 'wipe_towel', 'turn_faucet', 'rinse_hands', 'put_soap'],
      validateStep: function (stepId, doneSet) {
        if (stepId === 'put_soap' && !doneSet.turn_faucet) {
          return { ok: false, anim: 'error-confused', msg: 'てが かわいた まま せっけんを つけちゃった！ さきに みずを だそうね！' };
        }
        if (stepId === 'scrub_hands' && !doneSet.put_soap) {
          return { ok: false, anim: 'error-no-bubbles', msg: 'ごしごし… せっけんが ついて いないから あわが でないよ！' };
        }
        if (stepId === 'rinse_hands') {
          if (!doneSet.turn_faucet) {
            return { ok: false, anim: 'error-confused', msg: 'みずが でて いないよ！ さきに みずを だそうね！' };
          }
          if (!doneSet.scrub_hands) {
            return { ok: false, anim: 'error-confused', msg: 'まだ ごしごし あらって いないよ！ しっかり あらってから ながそうね！' };
          }
        }
        if (stepId === 'wipe_towel') {
          if (!doneSet.turn_faucet) {
            return { ok: false, anim: 'error-confused', msg: 'まだ てを あらって いないのに、タオルで ふいちゃった！' };
          }
          if (doneSet.put_soap && !doneSet.rinse_hands) {
            return { ok: false, anim: 'error-soapy-towel', msg: 'うわぁ！ あわが ついた まま タオルで ふいたら ベタベタに なっちゃった！' };
          }
        }
        return { ok: true };
      }
    },

    {
      id: 'asagao',
      shortTitle: 'あさがお',
      badge: 'もんだい 4',
      icon: '🌺',
      title: 'あさがおに みずを やろう',
      prompt: 'あさがおに みずを あげる うごきを 「小さい うごき」に わけて みよう！',
      stageTheme: 'garden',
      successMessage: 'あさがおが ニコニコ！ おおきな はなが さいたね！',
      initialPose: 'idle',
      initialSpeech: 'あさがおが のど かわいたって！ どうやって みずを あげるかな？',
      cards: [
        { id: 'hold_can', label: 'じょうろを もつ。', icon: '🪣', color: '#3B82F6', anim: 'flower-hold', speech: 'じょうろを しっかり もったよ！' },
        { id: 'fill_water', label: 'みずを いれる。', icon: '💧', color: '#06B6D4', anim: 'flower-fill', speech: 'とぷとぷ… じょうろに みずを いれたよ！' },
        { id: 'go_to_flower', label: 'はちの まえに いく。', icon: '🚶', color: '#8B5CF6', anim: 'flower-walk', speech: 'てくてく… あさがおの はちの まえに きたよ！' },
        { id: 'water_flower', label: 'みずを かける。', icon: '🌧️', color: '#10B981', anim: 'flower-water', speech: 'しゃわ〜！ あさがおに みずを かけたよ！' },
        { id: 'put_away_can', label: 'じょうろを もどす。', icon: '✨', color: '#F59E0B', anim: 'flower-away', speech: 'きちん！ じょうろを もとの ばしょに もどしたよ！' }
      ],
      correctOrder: ['hold_can', 'fill_water', 'go_to_flower', 'water_flower', 'put_away_can'],
      shuffleOrder: ['water_flower', 'go_to_flower', 'put_away_can', 'hold_can', 'fill_water'],
      validateStep: function (stepId, doneSet) {
        if (stepId === 'fill_water' && !doneSet.hold_can) {
          return { ok: false, anim: 'error-confused', msg: 'あれれ？ じょうろを もって いないから、みずが こぼれちゃった！' };
        }
        if (stepId === 'go_to_flower' && !doneSet.fill_water) {
          return { ok: false, anim: 'error-empty-can', msg: 'はちの まえに きたけど、じょうろに みずが はいって いないよ！' };
        }
        if (stepId === 'water_flower') {
          if (!doneSet.hold_can || !doneSet.fill_water) {
            return { ok: false, anim: 'error-empty-can', msg: 'ざんねん！ じょうろに みずが ないから、みずが でないよ！' };
          }
          if (!doneSet.go_to_flower) {
            return { ok: false, anim: 'error-water-floor', msg: 'あわわ！ はちから とおい ところで かけちゃった！' };
          }
        }
        if (stepId === 'put_away_can' && !doneSet.water_flower) {
          return { ok: false, anim: 'error-confused', msg: 'まだ あさがおに みずを あげて いないのに、かたづけちゃった！' };
        }
        return { ok: true };
      }
    },

    {
      id: 'onigiri',
      shortTitle: 'おにぎり',
      badge: 'もんだい 5',
      icon: '🍙',
      title: 'おにぎりを つくろう',
      prompt: 'おいしい おにぎりを つくる うごきを 「小さい うごき」に わけて みよう！',
      stageTheme: 'kitchen',
      successMessage: 'おいしそう！ じょうずに おにぎりが つくれたね！ いただきます！',
      initialPose: 'idle',
      initialSpeech: 'おなか すいたなぁ！ おにぎり つくりの じゅんばんを おしえて！',
      cards: [
        { id: 'wash_hands_rice', label: 'てを あらう。', icon: '🫧', color: '#0EA5E9', anim: 'rice-wash', speech: 'きゅっきゅ！ まずは てを きれいに あらったよ！' },
        { id: 'scoop_rice', label: 'ごはんを とる。', icon: '🍚', color: '#F59E0B', anim: 'rice-scoop', speech: 'ほかほか ごはんを とったよ！' },
        { id: 'shape_rice', label: 'さんかくに にぎる。', icon: '🔺', color: '#10B981', anim: 'rice-shape', speech: 'ぎゅっ ぎゅっ！ さんかくに にぎったよ！' },
        { id: 'wrap_nori', label: 'のりを まく。', icon: '⬛', color: '#6366F1', anim: 'rice-nori', speech: 'くるっ！ ぱりぱりの のりを まいたよ！' },
        { id: 'eat_onigiri', label: 'おさらに のせる。', icon: '🍙', color: '#EC4899', anim: 'rice-plate', speech: 'はい できあがり！ いただきます！' }
      ],
      correctOrder: ['wash_hands_rice', 'scoop_rice', 'shape_rice', 'wrap_nori', 'eat_onigiri'],
      shuffleOrder: ['wrap_nori', 'shape_rice', 'eat_onigiri', 'wash_hands_rice', 'scoop_rice'],
      validateStep: function (stepId, doneSet) {
        if (stepId !== 'wash_hands_rice' && !doneSet.wash_hands_rice) {
          return { ok: false, anim: 'error-dirty-hands', msg: 'あっ！ りょうりを する まえは、いちばん さきに てを あらおうね！' };
        }
        if (stepId === 'shape_rice' && !doneSet.scoop_rice) {
          return { ok: false, anim: 'error-air-rice', msg: 'ぎゅっ ぎゅっ… あれれ？ ごはんが ないから くうきを にぎっちゃった！' };
        }
        if (stepId === 'wrap_nori' && !doneSet.shape_rice) {
          return { ok: false, anim: 'error-confused', msg: 'ごはんを さんかくに にぎる まえに のりだけに なっちゃった！' };
        }
        if (stepId === 'eat_onigiri' && !doneSet.wrap_nori) {
          return { ok: false, anim: 'error-confused', msg: 'まだ のりを まいて いないよ！ のりを まいてから おさらに のせよう！' };
        }
        return { ok: true };
      }
    }
  ];

  global.AppMissions = MISSIONS;
})(window);
