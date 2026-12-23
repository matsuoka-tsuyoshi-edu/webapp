/**
 * SVGイラスト・キャラクター描画（全5キャラ + 商品アイコン / 外部画像依存なし）
 */
(function (global) {
  'use strict';

  const ITEM_SVGS = {
    apple: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <path d="M40 20 C42 10, 52 8, 56 12 C50 18, 44 20, 40 20Z" fill="#52b788" stroke="#2d6a4f" stroke-width="2"/>
      <path d="M40 22 L40 12" stroke="#6c4f3d" stroke-width="4" stroke-linecap="round"/>
      <path d="M40 24 C22 18, 12 34, 16 52 C19 66, 31 72, 40 67 C49 72, 61 66, 64 52 C68 34, 58 18, 40 24Z" fill="#ef476f" stroke="#b5173d" stroke-width="2.5"/>
      <ellipse cx="29" cy="37" rx="5" ry="9" transform="rotate(-18 29 37)" fill="#ff8fab" opacity="0.7"/>
    </svg>`,
    milk: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <rect x="16" y="26" width="28" height="44" rx="4" fill="#ffffff" stroke="#457b9d" stroke-width="2.5"/>
      <polygon points="16,26 30,12 44,26" fill="#a8dadc" stroke="#457b9d" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="18" y="42" width="24" height="14" fill="#4cc9f0" opacity="0.7"/>
      <text x="30" y="53" font-size="9" font-weight="bold" fill="#1d3557" text-anchor="middle">MILK</text>
      <ellipse cx="56" cy="56" rx="12" ry="15" fill="#fff3d6" stroke="#d4a373" stroke-width="2.5"/>
      <ellipse cx="52" cy="50" rx="3.5" ry="6" transform="rotate(-15 52 50)" fill="#fff" opacity="0.8"/>
    </svg>`,
    rice: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <rect x="16" y="18" width="48" height="52" rx="10" fill="#fefae0" stroke="#bc6c25" stroke-width="2.5"/>
      <rect x="16" y="18" width="48" height="13" rx="6" fill="#dda15e" stroke="#bc6c25" stroke-width="2"/>
      <circle cx="40" cy="49" r="14" fill="#e63946"/>
      <text x="40" y="54" font-size="14" font-weight="bold" fill="#fff" text-anchor="middle">米</text>
    </svg>`,
    bread: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <path d="M16 36 C10 22, 24 14, 40 14 C56 14, 70 22, 64 36 L64 62 C64 66, 60 69, 56 69 L24 69 C20 69, 16 66, 16 62 Z" fill="#f4a261" stroke="#bc6c25" stroke-width="2.5"/>
      <path d="M22 36 C18 26, 28 20, 40 20 C52 20, 62 26, 58 36 L58 63 L22 63 Z" fill="#faedcd"/>
      <circle cx="34" cy="44" r="2.2" fill="#e9c46a"/>
      <circle cx="48" cy="38" r="2" fill="#e9c46a"/>
      <circle cx="44" cy="52" r="2.5" fill="#e9c46a"/>
    </svg>`,
    meat: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <rect x="10" y="24" width="60" height="36" rx="10" fill="#e9ecef" stroke="#adb5bd" stroke-width="2.5"/>
      <ellipse cx="40" cy="42" rx="23" ry="13" fill="#e76f51" stroke="#a4161a" stroke-width="2"/>
      <path d="M25 38 C32 34, 42 46, 54 39" stroke="#ffe5ec" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M27 46 C35 42, 44 50, 52 46" stroke="#ffe5ec" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    </svg>`,
    strawberry: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <path d="M40 16 C22 18, 16 34, 24 52 C30 65, 36 70, 40 70 C44 70, 50 65, 56 52 C64 34, 58 18, 40 16Z" fill="#e63946" stroke="#9d0208" stroke-width="2.5"/>
      <path d="M26 22 L40 28 L54 22 L46 16 L40 10 L34 16 Z" fill="#52b788" stroke="#2d6a4f" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="32" cy="36" r="2" fill="#ffe66d"/><circle cx="48" cy="36" r="2" fill="#ffe66d"/>
      <circle cx="40" cy="44" r="2" fill="#ffe66d"/><circle cx="34" cy="54" r="2" fill="#ffe66d"/>
      <circle cx="46" cy="54" r="2" fill="#ffe66d"/>
    </svg>`,
    orange: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <circle cx="40" cy="44" r="24" fill="#ff9f1c" stroke="#cc6b00" stroke-width="2.5"/>
      <path d="M40 20 C44 10, 56 10, 58 16 C51 20, 45 21, 40 20Z" fill="#52b788" stroke="#2d6a4f" stroke-width="2"/>
      <ellipse cx="31" cy="36" rx="5" ry="7" transform="rotate(-20 31 36)" fill="#ffd166" opacity="0.75"/>
    </svg>`,
    veggies: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <circle cx="32" cy="48" r="18" fill="#70e000" stroke="#38b000" stroke-width="2.5"/>
      <path d="M48 26 L62 62 C58 66, 52 66, 48 62 L44 30 Z" fill="#ff7b00" stroke="#cc5803" stroke-width="2" stroke-linejoin="round"/>
      <path d="M46 27 L42 16 M48 27 L50 15 M50 27 L56 18" stroke="#2d6a4f" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
    fish: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <polygon points="56,40 72,26 72,54" fill="#4895ef" stroke="#1d3557" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="36" cy="40" rx="25" ry="16" fill="#4cc9f0" stroke="#1d3557" stroke-width="2.5"/>
      <circle cx="20" cy="36" r="3" fill="#1d3557"/>
      <circle cx="19" cy="35" r="1" fill="#fff"/>
    </svg>`,
    tea: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <path d="M20 34 L56 34 L52 64 C51 67, 48 69, 45 69 L31 69 C28 69, 25 67, 24 64 Z" fill="#80ed99" stroke="#2d6a4f" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M55 40 C66 40, 66 56, 53 56" fill="none" stroke="#2d6a4f" stroke-width="4" stroke-linecap="round"/>
    </svg>`,
    cake: `<svg viewBox="0 0 80 80" class="art-svg" aria-hidden="true">
      <rect x="14" y="42" width="52" height="24" rx="5" fill="#fff1e6" stroke="#b07d62" stroke-width="2.5"/>
      <rect x="14" y="51" width="52" height="6" fill="#ff8fab"/>
      <path d="M14 42 C18 32, 62 32, 66 42 Z" fill="#ffccd5" stroke="#e63946" stroke-width="2"/>
      <circle cx="40" cy="24" r="9" fill="#e63946" stroke="#9d0208" stroke-width="2"/>
    </svg>`
  };

  function getItemSvg(key) {
    return ITEM_SVGS[key] || ITEM_SVGS.apple;
  }

  function mouthSvg(mood) {
    if (mood === 'shock' || mood === 'sad') {
      return `<path d="M31 56 Q40 49 49 56" stroke="#9d0208" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
    }
    if (mood === 'happy' || mood === 'smug') {
      return `<path d="M29 49 Q40 61 51 49" stroke="#5a3825" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    }
    return `<path d="M33 52 Q40 56 47 52" stroke="#5a3825" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  }

  function getRivalAvatar(rivalId, mood) {
    const isShock = mood === 'shock' || mood === 'sad';
    const isHappy = mood === 'happy' || mood === 'smug';
    const eyeY = isShock ? 39 : 41;
    const mouth = mouthSvg(mood);
    const sparkle = isHappy ? `<text x="64" y="20" font-size="13">✨</text>` : '';
    const sweat = isShock ? `<path d="M58 29 Q64 38 58 43 Q52 38 58 29Z" fill="#4cc9f0" stroke="#0077b6" stroke-width="1"/>` : '';

    if (rivalId === 'obasama') {
      return `<svg viewBox="0 0 80 80" class="avatar-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="37" fill="#ffe5d9" stroke="#e76f51" stroke-width="3"/>
        <circle cx="22" cy="28" r="13" fill="#6d4c41"/><circle cx="58" cy="28" r="13" fill="#6d4c41"/>
        <circle cx="40" cy="20" r="15" fill="#6d4c41"/>
        <circle cx="30" cy="18" r="10" fill="#8d6e63"/><circle cx="50" cy="18" r="10" fill="#8d6e63"/>
        <circle cx="40" cy="43" r="20" fill="#ffdfc4" stroke="#d4a373" stroke-width="1.5"/>
        <circle cx="27" cy="47" r="4" fill="#ff9aa2" opacity="0.7"/><circle cx="53" cy="47" r="4" fill="#ff9aa2" opacity="0.7"/>
        <circle cx="32" cy="${eyeY}" r="3" fill="#333"/><circle cx="48" cy="${eyeY}" r="3" fill="#333"/>
        <circle cx="57" cy="23" r="6" fill="#e63946" stroke="#fff" stroke-width="1.5"/>
        <text x="57" y="26" font-size="8" font-weight="bold" fill="#fff" text-anchor="middle">%</text>
        ${mouth}${sparkle}${sweat}
      </svg>`;
    }

    if (rivalId === 'ojisama') {
      return `<svg viewBox="0 0 80 80" class="avatar-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="37" fill="#dceefb" stroke="#2a6f97" stroke-width="3"/>
        <path d="M20 38 C18 16, 62 16, 60 38 L58 29 C50 23, 30 23, 22 29 Z" fill="#495057"/>
        <circle cx="40" cy="43" r="20" fill="#ffdfc4" stroke="#d4a373" stroke-width="1.5"/>
        <circle cx="32" cy="41" r="7" fill="#fff" fill-opacity="0.35" stroke="#1d3557" stroke-width="2.2"/>
        <circle cx="48" cy="41" r="7" fill="#fff" fill-opacity="0.35" stroke="#1d3557" stroke-width="2.2"/>
        <line x1="39" y1="41" x2="41" y2="41" stroke="#1d3557" stroke-width="2.2"/>
        <circle cx="32" cy="${eyeY}" r="2.6" fill="#1d3557"/><circle cx="48" cy="${eyeY}" r="2.6" fill="#1d3557"/>
        <path d="M32 50 Q40 46 48 50" stroke="#495057" stroke-width="3" fill="none" stroke-linecap="round"/>
        ${mouth}${sparkle}${sweat}
      </svg>`;
    }

    if (rivalId === 'oneesan') {
      return `<svg viewBox="0 0 80 80" class="avatar-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="37" fill="#fde2e4" stroke="#b56576" stroke-width="3"/>
        <!-- ロングウェーブヘア -->
        <path d="M16 42 C14 14, 66 14, 64 42 L68 62 C60 66, 56 58, 56 48 L24 48 C24 58, 20 66, 12 62 Z" fill="#6b3e26"/>
        <circle cx="40" cy="42" r="19" fill="#ffe5d9" stroke="#d4a373" stroke-width="1.5"/>
        <path d="M22 33 Q40 16 58 33 Q48 28 40 31 Q32 28 22 33 Z" fill="#6b3e26"/>
        <!-- 真珠イヤリング -->
        <circle cx="19" cy="49" r="4" fill="#fff" stroke="#e09f3e" stroke-width="1.5"/>
        <circle cx="61" cy="49" r="4" fill="#fff" stroke="#e09f3e" stroke-width="1.5"/>
        <!-- まつ毛つきの目 -->
        <circle cx="32" cy="${eyeY}" r="3" fill="#3a2618"/><circle cx="48" cy="${eyeY}" r="3" fill="#3a2618"/>
        <path d="M27 37 L30 39 M53 37 L50 39" stroke="#3a2618" stroke-width="1.8" stroke-linecap="round"/>
        <!-- リボン -->
        <polygon points="40,21 30,15 30,27" fill="#e09f3e"/>
        <polygon points="40,21 50,15 50,27" fill="#e09f3e"/>
        <circle cx="40" cy="21" r="3" fill="#ffd166"/>
        ${mouth}${sparkle}${sweat}
      </svg>`;
    }

    if (rivalId === 'salaryman') {
      return `<svg viewBox="0 0 80 80" class="avatar-svg" aria-hidden="true">
        <circle cx="40" cy="40" r="37" fill="#e2e8f0" stroke="#5c6b73" stroke-width="3"/>
        <!-- スーツ＆ネクタイ -->
        <path d="M22 72 L28 58 L52 58 L58 72 Z" fill="#334155"/>
        <polygon points="36,58 44,58 42,72 40,75 38,72" fill="#e63946"/>
        <!-- 髪 -->
        <path d="M20 38 C18 16, 60 14, 60 36 L54 27 L44 31 L34 26 L22 33 Z" fill="#2b2d42"/>
        <!-- 顔 -->
        <circle cx="40" cy="43" r="19" fill="#ffdfc4" stroke="#d4a373" stroke-width="1.5"/>
        <!-- ゆるい眉 -->
        <path d="M27 35 L35 37 M45 37 L53 35" stroke="#2b2d42" stroke-width="2" stroke-linecap="round"/>
        <circle cx="32" cy="${eyeY}" r="2.8" fill="#1b262c"/><circle cx="48" cy="${eyeY}" r="2.8" fill="#1b262c"/>
        <circle cx="26" cy="47" r="3.5" fill="#ffadad" opacity="0.6"/><circle cx="54" cy="47" r="3.5" fill="#ffadad" opacity="0.6"/>
        ${mouth}${sparkle}${sweat}
      </svg>`;
    }

    // はじめてのお使いのおこちゃま（実は一番強い！）
    return `<svg viewBox="0 0 80 80" class="avatar-svg" aria-hidden="true">
      <circle cx="40" cy="40" r="37" fill="#fff3b0" stroke="#f4a261" stroke-width="3"/>
      <!-- 顔 -->
      <circle cx="40" cy="46" r="19" fill="#ffe5d0" stroke="#d4a373" stroke-width="1.5"/>
      <!-- 黄色い通園帽 -->
      <path d="M18 35 C18 16, 62 16, 62 35 Z" fill="#ffd166" stroke="#d49f28" stroke-width="2.2"/>
      <path d="M13 35 Q40 28 67 35 Q40 40 13 35 Z" fill="#ffb703" stroke="#d49f28" stroke-width="2"/>
      <!-- キラキラおめめ -->
      <circle cx="32" cy="45" r="3.5" fill="#2b2d42"/><circle cx="48" cy="45" r="3.5" fill="#2b2d42"/>
      <circle cx="31" cy="43.5" r="1.2" fill="#fff"/><circle cx="47" cy="43.5" r="1.2" fill="#fff"/>
      <circle cx="26" cy="50" r="4" fill="#ff9aa2" opacity="0.7"/><circle cx="54" cy="50" r="4" fill="#ff9aa2" opacity="0.7"/>
      <!-- ほしバッジ -->
      <circle cx="40" cy="23" r="5" fill="#e63946" stroke="#fff" stroke-width="1.2"/>
      ${mouth}${sparkle}${sweat}
    </svg>`;
  }

  function getJudgeAvatar() {
    return `<svg viewBox="0 0 80 80" class="avatar-svg" aria-hidden="true">
      <circle cx="40" cy="40" r="37" fill="#fff3b0" stroke="#e09f3e" stroke-width="3"/>
      <polygon points="18,26 40,8 62,26" fill="#335c67"/>
      <rect x="14" y="24" width="52" height="6" rx="3" fill="#e09f3e"/>
      <circle cx="40" cy="46" r="19" fill="#ffdfc4" stroke="#d4a373" stroke-width="1.5"/>
      <circle cx="33" cy="44" r="3" fill="#333"/><circle cx="47" cy="44" r="3" fill="#333"/>
      <path d="M31 53 Q40 60 49 53" stroke="#5a3825" stroke-width="2.8" fill="none" stroke-linecap="round"/>
    </svg>`;
  }

  global.GameArt = {
    getItemSvg,
    getRivalAvatar,
    getJudgeAvatar
  };
})(window);
