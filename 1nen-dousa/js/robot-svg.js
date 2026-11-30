(function (global) {
  'use strict';

  function renderThemeBackground(theme) {
    if (theme === 'bathroom') {
      return (
        '<rect x="0" y="0" width="400" height="250" fill="#E0F2FE"/>' +
        '<rect x="0" y="250" width="400" height="70" fill="#BAE6FD"/>' +
        '<line x1="0" y1="250" x2="400" y2="250" stroke="#7DD3FC" stroke-width="3"/>' +
        '<rect x="26" y="34" width="84" height="106" rx="14" fill="#F8FAFC" stroke="#93C5FD" stroke-width="4"/>' +
        '<path d="M40 54 L68 42 M40 72 L78 56" stroke="#BAE6FD" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="292" y="214" width="84" height="36" rx="8" fill="#FFFFFF" stroke="#94A3B8" stroke-width="2.5"/>' +
        '<path d="M352 214 L352 186 Q352 174 338 174 L330 174" fill="none" stroke="#64748B" stroke-width="6" stroke-linecap="round"/>'
      );
    }
    if (theme === 'desk') {
      return (
        '<rect x="0" y="0" width="400" height="236" fill="#FEF9C3" opacity="0.55"/>' +
        '<rect x="24" y="26" width="88" height="76" rx="8" fill="#DBEAFE" stroke="#93C5FD" stroke-width="4"/>' +
        '<line x1="68" y1="26" x2="68" y2="102" stroke="#93C5FD" stroke-width="3"/>' +
        '<line x1="24" y1="64" x2="112" y2="64" stroke="#93C5FD" stroke-width="3"/>' +
        '<rect x="0" y="236" width="400" height="84" fill="#FDE68A"/>' +
        '<line x1="0" y1="236" x2="400" y2="236" stroke="#D97706" stroke-width="3"/>'
      );
    }
    if (theme === 'garden') {
      return (
        '<rect x="0" y="0" width="400" height="242" fill="#E0F7FA"/>' +
        '<circle cx="56" cy="46" r="24" fill="#FDE047"/>' +
        '<rect x="0" y="242" width="400" height="78" fill="#BBF7D0"/>' +
        '<line x1="0" y1="242" x2="400" y2="242" stroke="#4ADE80" stroke-width="3"/>'
      );
    }
    // kitchen
    return (
      '<rect x="0" y="0" width="400" height="238" fill="#FFF7ED"/>' +
      '<rect x="0" y="238" width="400" height="82" fill="#FED7AA"/>' +
      '<line x1="0" y1="238" x2="400" y2="238" stroke="#FB923C" stroke-width="3"/>'
    );
  }

  function renderRobotBase(opts) {
    var eyeMode = opts.eyeMode || 'normal';
    var mouthMode = opts.mouthMode || 'smile';
    var antennaColor = opts.antennaColor || '#38BDF8';
    var bodyClass = opts.bodyClass || 'anim-bob';
    var headClass = opts.headClass || '';
    var shiftX = opts.shiftX || 0;

    var eyesSvg = '';
    if (eyeMode === 'happy') {
      eyesSvg =
        '<path d="M164 114 Q172 104 180 114" fill="none" stroke="#FDE047" stroke-width="4.5" stroke-linecap="round"/>' +
        '<path d="M200 114 Q208 104 216 114" fill="none" stroke="#FDE047" stroke-width="4.5" stroke-linecap="round"/>';
    } else if (eyeMode === 'dizzy') {
      eyesSvg =
        '<path d="M165 106 L177 118 M177 106 L165 118" stroke="#FCA5A5" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M203 106 L215 118 M215 106 L203 118" stroke="#FCA5A5" stroke-width="4" stroke-linecap="round"/>';
    } else if (eyeMode === 'wide') {
      eyesSvg =
        '<circle cx="171" cy="112" r="8" fill="#FFFFFF"/>' +
        '<circle cx="171" cy="112" r="3.5" fill="#0F172A"/>' +
        '<circle cx="209" cy="112" r="8" fill="#FFFFFF"/>' +
        '<circle cx="209" cy="112" r="3.5" fill="#0F172A"/>';
    } else {
      eyesSvg =
        '<circle cx="171" cy="112" r="7" fill="#38BDF8"/>' +
        '<circle cx="173" cy="110" r="2.2" fill="#FFFFFF"/>' +
        '<circle cx="209" cy="112" r="7" fill="#38BDF8"/>' +
        '<circle cx="211" cy="110" r="2.2" fill="#FFFFFF"/>';
    }

    var mouthSvg = '';
    if (mouthMode === 'open') {
      mouthSvg = '<ellipse cx="190" cy="134" rx="12" ry="8" fill="#F43F5E" stroke="#FFFFFF" stroke-width="2"/>';
    } else if (mouthMode === 'wavy') {
      mouthSvg = '<path d="M174 134 Q182 128 190 134 Q198 140 206 134" fill="none" stroke="#FCA5A5" stroke-width="3.5" stroke-linecap="round"/>';
    } else if (mouthMode === 'big-smile') {
      mouthSvg = '<path d="M174 128 Q190 144 206 128 Z" fill="#FDE047"/>';
    } else {
      mouthSvg = '<path d="M177 131 Q190 141 203 131" fill="none" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round"/>';
    }

    return (
      '<g transform="translate(' + shiftX + ',0)">' +
      '<g class="' + bodyClass + '">' +
        // 胴体と足
        '<rect x="164" y="236" width="18" height="32" rx="8" fill="#64748B" stroke="#334155" stroke-width="2.5"/>' +
        '<rect x="198" y="236" width="18" height="32" rx="8" fill="#64748B" stroke="#334155" stroke-width="2.5"/>' +
        '<rect x="158" y="260" width="28" height="14" rx="7" fill="#3B82F6" stroke="#1E40AF" stroke-width="2.5"/>' +
        '<rect x="194" y="260" width="28" height="14" rx="7" fill="#3B82F6" stroke="#1E40AF" stroke-width="2.5"/>' +
        // 左腕（基本位置）
        opts.leftArm +
        // 胴体
        '<rect x="148" y="156" width="84" height="84" rx="20" fill="#E2E8F0" stroke="#334155" stroke-width="3"/>' +
        '<rect x="162" y="172" width="56" height="40" rx="10" fill="#1E293B"/>' +
        '<circle cx="176" cy="192" r="5" fill="#22C55E"/>' +
        '<rect x="188" y="186" width="22" height="5" rx="2.5" fill="#38BDF8"/>' +
        '<rect x="188" y="195" width="16" height="5" rx="2.5" fill="#FBBF24"/>' +
        // 頭
        '<g class="' + headClass + '">' +
          '<line x1="190" y1="68" x2="190" y2="44" stroke="#475569" stroke-width="4" stroke-linecap="round"/>' +
          '<circle cx="190" cy="40" r="9" fill="' + antennaColor + '" stroke="#1E293B" stroke-width="2.5"/>' +
          '<rect x="136" y="68" width="108" height="84" rx="24" fill="#FFFFFF" stroke="#334155" stroke-width="3"/>' +
          '<circle cx="132" cy="110" r="8" fill="#60A5FA" stroke="#1E40AF" stroke-width="2"/>' +
          '<circle cx="248" cy="110" r="8" fill="#60A5FA" stroke="#1E40AF" stroke-width="2"/>' +
          '<rect x="148" y="84" width="84" height="60" rx="16" fill="#0F172A"/>' +
          eyesSvg +
          mouthSvg +
        '</g>' +
        // 右腕
        opts.rightArm +
      '</g>' +
      '</g>'
    );
  }

  function defaultLeftArm(angle) {
    return '<g transform="rotate(' + (angle || 12) + ' 146 168)">' +
      '<rect x="122" y="164" width="24" height="54" rx="12" fill="#CBD5E1" stroke="#334155" stroke-width="2.5"/>' +
      '<circle cx="134" cy="218" r="10" fill="#60A5FA" stroke="#1E40AF" stroke-width="2.5"/>' +
    '</g>';
  }

  function defaultRightArm(angle, extraClass) {
    return '<g class="' + (extraClass || '') + '" transform="rotate(' + (angle || -12) + ' 234 168)">' +
      '<rect x="234" y="164" width="24" height="54" rx="12" fill="#CBD5E1" stroke="#334155" stroke-width="2.5"/>' +
      '<circle cx="246" cy="218" r="10" fill="#60A5FA" stroke="#1E40AF" stroke-width="2.5"/>' +
    '</g>';
  }

  function toothbrushSvg(x, y, rot, withPaste) {
    return '<g transform="translate(' + x + ',' + y + ') rotate(' + (rot || 0) + ')">' +
      '<rect x="0" y="-4" width="66" height="8" rx="4" fill="#2563EB" stroke="#1E3A8A" stroke-width="1.5"/>' +
      '<rect x="46" y="-14" width="20" height="10" rx="2" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.5"/>' +
      (withPaste ? '<path d="M47 -14 Q56 -24 65 -14 Z" fill="#67E8F9" stroke="#0891B2" stroke-width="1.2"/>' : '') +
    '</g>';
  }

  function renderPose(missionId, animState, stageTheme) {
    var bg = renderThemeBackground(stageTheme);
    var opts = {
      eyeMode: 'normal',
      mouthMode: 'smile',
      antennaColor: '#38BDF8',
      bodyClass: 'anim-bob',
      headClass: '',
      shiftX: 0,
      leftArm: defaultLeftArm(14),
      rightArm: defaultRightArm(-14)
    };
    var props = '';
    var fx = '';

    // 共通エラー表情
    var isError = animState && animState.indexOf('error-') === 0;
    if (isError) {
      opts.eyeMode = 'dizzy';
      opts.mouthMode = 'wavy';
      opts.antennaColor = '#EF4444';
      opts.headClass = 'anim-shake-head';
      opts.leftArm = defaultLeftArm(40);
      opts.rightArm = defaultRightArm(-40);
      fx += '<text x="266" y="72" font-size="28" font-weight="bold" fill="#EF4444">！？</text>';
    }

    // 成功表情
    if (animState === 'success') {
      opts.eyeMode = 'happy';
      opts.mouthMode = 'big-smile';
      opts.antennaColor = '#22C55E';
      opts.bodyClass = 'anim-jump';
      opts.leftArm = defaultLeftArm(125);
      opts.rightArm = defaultRightArm(-125);
      fx += '<text x="58" y="64" font-size="26" class="anim-float">✨</text>' +
            '<text x="312" y="68" font-size="26" class="anim-float">🎉</text>' +
            '<text x="292" y="132" font-size="22" class="anim-float">⭐</text>';
    }

    // ===== はみがき =====
    if (animState === 'brush-hold') {
      opts.eyeMode = 'happy';
      opts.rightArm = defaultRightArm(-58) + toothbrushSvg(254, 178, -55, false);
    } else if (animState === 'brush-paste') {
      opts.eyeMode = 'wide';
      opts.leftArm = defaultLeftArm(55);
      opts.rightArm = defaultRightArm(-55) + toothbrushSvg(254, 182, -15, true);
      props += '<rect x="108" y="156" width="38" height="16" rx="5" transform="rotate(24 127 164)" fill="#22D3EE" stroke="#0E7490" stroke-width="2"/>';
    } else if (animState === 'brush-in') {
      opts.mouthMode = 'open';
      opts.rightArm = defaultRightArm(-102) + toothbrushSvg(196, 134, -172, true);
    } else if (animState === 'brush-scrub') {
      opts.eyeMode = 'happy';
      opts.mouthMode = 'open';
      opts.rightArm = '<g class="anim-scrub">' + defaultRightArm(-102) + toothbrushSvg(198, 134, -172, false) + '</g>';
      fx += '<circle cx="176" cy="134" r="6" fill="#FFFFFF" opacity="0.9"/>' +
            '<circle cx="204" cy="132" r="5" fill="#FFFFFF" opacity="0.9"/>' +
            '<text x="272" y="102" font-size="22" class="anim-float">✨</text>';
    } else if (animState === 'brush-out') {
      opts.eyeMode = 'happy';
      opts.rightArm = defaultRightArm(-48) + toothbrushSvg(252, 190, -45, false);
    } else if (animState === 'brush-rinse') {
      opts.eyeMode = 'happy';
      opts.mouthMode = 'open';
      opts.leftArm = defaultLeftArm(78);
      props += '<rect x="134" y="142" width="26" height="32" rx="4" fill="#38BDF8" stroke="#0284C7" stroke-width="2"/>' +
               '<path d="M168 158 Q152 164 146 150" fill="none" stroke="#38BDF8" stroke-width="4" stroke-linecap="round"/>';
    } else if (animState === 'error-no-brush') {
      props += '<circle cx="268" cy="198" r="10" fill="#67E8F9" stroke="#0891B2" stroke-width="2"/>';
    } else if (animState === 'error-air-brush') {
      opts.rightArm = '<g class="anim-scrub">' + defaultRightArm(-95) + '</g>';
    } else if (animState === 'error-rinse-with-brush') {
      opts.mouthMode = 'open';
      props += toothbrushSvg(196, 134, -172, false) +
               '<rect x="122" y="146" width="24" height="28" rx="4" fill="#38BDF8" stroke="#0284C7" stroke-width="2"/>';
    }

    // ===== えんぴつ =====
    var pencilSvg = function (x, y, rot, sharp) {
      return '<g transform="translate(' + x + ',' + y + ') rotate(' + (rot || 0) + ')">' +
        '<rect x="0" y="-5" width="54" height="10" rx="2" fill="#FACC15" stroke="#B45309" stroke-width="1.5"/>' +
        (sharp
          ? '<polygon points="54,-5 70,0 54,5" fill="#FDE68A" stroke="#B45309" stroke-width="1.5"/><polygon points="64,-2 70,0 64,2" fill="#1E293B"/>'
          : '<polygon points="54,-5 63,-2 63,2 54,5" fill="#FDE68A" stroke="#B45309" stroke-width="1.5"/>') +
      '</g>';
    };

    var sharpenerSvg = function (crankAnim, withShavings) {
      return '<g>' +
        '<rect x="274" y="184" width="60" height="52" rx="10" fill="#FFFFFF" stroke="#475569" stroke-width="3"/>' +
        '<rect x="282" y="212" width="44" height="20" rx="4" fill="#334155"/>' +
        '<circle cx="278" cy="200" r="6" fill="#0F172A"/>' +
        '<g class="' + (crankAnim ? 'anim-crank' : '') + '">' +
          '<circle cx="296" cy="212" r="5" fill="#94A3B8"/>' +
          '<line x1="296" y1="212" x2="314" y2="196" stroke="#475569" stroke-width="4" stroke-linecap="round"/>' +
          '<circle cx="316" cy="194" r="6" fill="#EF4444"/>' +
        '</g>' +
        (withShavings ? '<path d="M286 226 Q296 218 308 226 Q316 218 322 226" fill="#FDE68A" stroke="#D97706" stroke-width="1.5"/>' : '') +
      '</g>';
    };

    if (stageTheme === 'desk' && animState !== 'success') {
      if (animState === 'pencil-hold') {
        opts.eyeMode = 'happy';
        opts.rightArm = defaultRightArm(-52) + pencilSvg(254, 184, -30, false);
        props += sharpenerSvg(false, false);
      } else if (animState === 'pencil-insert') {
        opts.rightArm = defaultRightArm(-40);
        props += sharpenerSvg(false, false) + pencilSvg(216, 200, 0, false);
      } else if (animState === 'pencil-crank') {
        opts.eyeMode = 'happy';
        opts.rightArm = defaultRightArm(-55);
        props += sharpenerSvg(true, true) + pencilSvg(216, 200, 0, false);
        fx += '<text x="336" y="176" font-size="20" class="anim-float">🌀</text>';
      } else if (animState === 'pencil-pull') {
        opts.eyeMode = 'happy';
        opts.rightArm = defaultRightArm(-75) + pencilSvg(235, 160, -40, true);
        props += sharpenerSvg(false, true);
        fx += '<text x="292" y="128" font-size="22" class="anim-float">✨</text>';
      } else if (animState === 'pencil-trash') {
        opts.eyeMode = 'happy';
        opts.rightArm = defaultRightArm(-60);
        props += '<rect x="296" y="190" width="44" height="46" rx="6" fill="#60A5FA" stroke="#1D4ED8" stroke-width="2.5"/>' +
                 '<path d="M306 184 Q314 176 320 184 M322 182 Q330 174 334 184" fill="none" stroke="#D97706" stroke-width="3"/>';
        fx += '<text x="308" y="168" font-size="22" class="anim-float">✨</text>';
      } else if (animState === 'error-empty-crank') {
        props += sharpenerSvg(true, false);
      } else if (animState === 'error-dull-pencil') {
        opts.rightArm = defaultRightArm(-65) + pencilSvg(242, 168, -30, false);
        props += sharpenerSvg(false, false);
      } else {
        props += sharpenerSvg(false, false);
      }
    }

    // ===== てあらい =====
    if (missionId === 'tearai' && animState !== 'success') {
      if (animState === 'wash-faucet') {
        opts.eyeMode = 'happy';
        opts.rightArm = defaultRightArm(-55);
        props += '<path d="M330 182 L330 236" stroke="#38BDF8" stroke-width="8" stroke-dasharray="8 6" stroke-linecap="round"/>';
      } else if (animState === 'wash-soap') {
        opts.eyeMode = 'wide';
        opts.leftArm = defaultLeftArm(48);
        opts.rightArm = defaultRightArm(-48);
        props += '<rect x="272" y="182" width="24" height="32" rx="6" fill="#F472B6" stroke="#BE185D" stroke-width="2"/>' +
                 '<circle cx="246" cy="210" r="8" fill="#FFFFFF" stroke="#F472B6" stroke-width="2"/>';
      } else if (animState === 'wash-scrub') {
        opts.eyeMode = 'happy';
        opts.leftArm = '<g class="anim-wash-hands">' + defaultLeftArm(48) + '</g>';
        opts.rightArm = '<g class="anim-wash-hands">' + defaultRightArm(-48) + '</g>';
        fx += '<circle cx="176" cy="200" r="10" fill="#FFFFFF" stroke="#7DD3FC" stroke-width="2"/>' +
              '<circle cx="204" cy="204" r="12" fill="#FFFFFF" stroke="#7DD3FC" stroke-width="2"/>' +
              '<circle cx="190" cy="190" r="8" fill="#FFFFFF" stroke="#7DD3FC" stroke-width="2"/>';
      } else if (animState === 'wash-rinse') {
        opts.eyeMode = 'happy';
        opts.rightArm = defaultRightArm(-65);
        props += '<path d="M330 182 L330 236" stroke="#38BDF8" stroke-width="10" stroke-linecap="round"/>';
        fx += '<text x="292" y="200" font-size="22" class="anim-float">💧</text>';
      } else if (animState === 'wash-towel') {
        opts.eyeMode = 'happy';
        opts.leftArm = defaultLeftArm(45);
        opts.rightArm = defaultRightArm(-45);
        props += '<rect x="160" y="194" width="60" height="34" rx="8" fill="#FDE047" stroke="#D97706" stroke-width="2.5"/>';
        fx += '<text x="180" y="186" font-size="22" class="anim-float">✨</text>';
      } else if (animState === 'error-soapy-towel') {
        props += '<rect x="160" y="194" width="60" height="34" rx="8" fill="#FDE047" stroke="#EF4444" stroke-width="2.5"/>' +
                 '<circle cx="178" cy="206" r="8" fill="#FFFFFF" stroke="#94A3B8"/>' +
                 '<circle cx="202" cy="212" r="9" fill="#FFFFFF" stroke="#94A3B8"/>';
      }
    }

    // ===== あさがお =====
    var flowerSvg = function (bloomed) {
      return '<g transform="translate(316,176)">' +
        '<polygon points="-24,36 24,36 18,68 -18,68" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/>' +
        '<rect x="-28" y="28" width="56" height="10" rx="4" fill="#F97316" stroke="#9A3412" stroke-width="2.5"/>' +
        '<path d="M0 28 Q-6 2 4 -22" fill="none" stroke="#16A34A" stroke-width="5" stroke-linecap="round"/>' +
        '<ellipse cx="-14" cy="10" rx="12" ry="7" fill="#22C55E"/>' +
        '<ellipse cx="14" cy="2" rx="12" ry="7" fill="#22C55E"/>' +
        (bloomed
          ? '<circle cx="4" cy="-28" r="18" fill="#EC4899" stroke="#BE185D" stroke-width="2"/><circle cx="4" cy="-28" r="7" fill="#FEF08A"/>'
          : '<ellipse cx="4" cy="-24" rx="8" ry="12" fill="#F472B6" stroke="#BE185D" stroke-width="2"/>') +
      '</g>';
    };

    var canSvg = function (x, y, rot, hasWater) {
      return '<g transform="translate(' + x + ',' + y + ') rotate(' + (rot || 0) + ')">' +
        '<rect x="0" y="0" width="38" height="28" rx="6" fill="#3B82F6" stroke="#1E40AF" stroke-width="2"/>' +
        '<path d="M0 10 L-20 -6 L-24 -2" fill="none" stroke="#3B82F6" stroke-width="6" stroke-linecap="round"/>' +
        (hasWater ? '<circle cx="-24" cy="-4" r="4" fill="#38BDF8"/>' : '') +
      '</g>';
    };

    if (missionId === 'asagao' && animState !== 'success') {
      var bloom = false;
      if (animState === 'flower-hold') {
        opts.eyeMode = 'happy';
        opts.shiftX = -32;
        opts.rightArm = defaultRightArm(-40) + canSvg(246, 200, 0, false);
      } else if (animState === 'flower-fill') {
        opts.eyeMode = 'happy';
        opts.shiftX = -32;
        opts.rightArm = defaultRightArm(-45) + canSvg(246, 198, 0, true);
        fx += '<text x="256" y="176" font-size="22" class="anim-float">💧</text>';
      } else if (animState === 'flower-walk') {
        opts.eyeMode = 'happy';
        opts.shiftX = 16;
        opts.rightArm = defaultRightArm(-40) + canSvg(246, 200, 0, true);
      } else if (animState === 'flower-water') {
        opts.eyeMode = 'happy';
        opts.shiftX = 16;
        bloom = true;
        opts.rightArm = defaultRightArm(-62) + canSvg(256, 174, 24, true);
        fx += '<path d="M276 168 L296 196 M282 164 L306 192" stroke="#38BDF8" stroke-width="3.5" stroke-dasharray="5 4" stroke-linecap="round"/>';
      } else if (animState === 'flower-away') {
        opts.eyeMode = 'happy';
        bloom = true;
        props += canSvg(70, 212, 0, false);
      } else {
        opts.shiftX = -24;
      }
      props += flowerSvg(bloom);
    } else if (missionId === 'asagao' && animState === 'success') {
      props += flowerSvg(true);
    }

    // ===== おにぎり =====
    if (missionId === 'onigiri' && animState !== 'success') {
      if (animState === 'rice-wash') {
        opts.eyeMode = 'happy';
        opts.leftArm = '<g class="anim-wash-hands">' + defaultLeftArm(48) + '</g>';
        opts.rightArm = '<g class="anim-wash-hands">' + defaultRightArm(-48) + '</g>';
        fx += '<text x="180" y="182" font-size="22" class="anim-float">🫧</text>';
      } else if (animState === 'rice-scoop') {
        opts.eyeMode = 'happy';
        opts.rightArm = defaultRightArm(-52);
        props += '<path d="M274 214 Q306 250 338 214 Z" fill="#FFFFFF" stroke="#64748B" stroke-width="2.5"/>' +
                 '<ellipse cx="306" cy="214" rx="26" ry="10" fill="#F8FAFC" stroke="#CBD5E1"/>';
      } else if (animState === 'rice-shape') {
        opts.eyeMode = 'happy';
        opts.leftArm = '<g class="anim-wash-hands">' + defaultLeftArm(52) + '</g>';
        opts.rightArm = '<g class="anim-wash-hands">' + defaultRightArm(-52) + '</g>';
        props += '<polygon points="190,184 166,222 214,222" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2.5"/>';
      } else if (animState === 'rice-nori') {
        opts.eyeMode = 'happy';
        props += '<polygon points="190,184 166,222 214,222" fill="#FFFFFF" stroke="#94A3B8" stroke-width="2"/>' +
                 '<rect x="174" y="204" width="32" height="19" rx="3" fill="#1E293B"/>';
      } else if (animState === 'rice-plate') {
        opts.eyeMode = 'happy';
        opts.mouthMode = 'big-smile';
        props += '<ellipse cx="306" cy="230" rx="44" ry="12" fill="#FFFFFF" stroke="#38BDF8" stroke-width="2.5"/>' +
                 '<polygon points="306,188 282,226 330,226" fill="#FFFFFF" stroke="#94A3B8" stroke-width="2"/>' +
                 '<rect x="290" y="208" width="32" height="19" rx="3" fill="#1E293B"/>';
        fx += '<text x="296" y="176" font-size="22" class="anim-float">✨</text>';
      } else if (animState === 'error-air-rice') {
        opts.leftArm = '<g class="anim-wash-hands">' + defaultLeftArm(52) + '</g>';
        opts.rightArm = '<g class="anim-wash-hands">' + defaultRightArm(-52) + '</g>';
      }
    }

    return (
      '<svg viewBox="0 0 400 290" role="img" aria-label="ロボットくんの ステージ">' +
        bg +
        renderRobotBase(opts) +
        props +
        fx +
      '</svg>'
    );
  }

  global.AppRobotSvg = {
    renderPose: renderPose
  };
})(window);
