/**
 * battle.js — バトル・レベルアップ・EXP・ダメージ・アニマルカードふういん・強制保護ロジック
 */

export const MAX_LEVEL = 30;

/**
 * レベルに応じた相棒の最大HP
 */
export function getPartnerMaxHp(partner, level = 1) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level));
  return partner.maxHp + (lv - 1) * 3;
}

/**
 * レベルに応じた相棒のきほんこうげき力
 */
export function getPartnerAtk(partner, level = 1) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level));
  return partner.atk + Math.round((lv - 1) * 1.2);
}

/**
 * 次のレベルまでに必要なEXP
 */
export function getExpForNextLevel(level = 1) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level));
  return 16 + (lv - 1) * 6;
}

/**
 * どうぶつをふういんしたときにもらえるEXP
 */
export function calcSealExp(enemy, isPractice = false) {
  const base = enemy.boss
    ? 34 + enemy.world * 8
    : 14 + enemy.world * 4;
  return isPractice ? Math.max(6, Math.round(base * 0.5)) : base;
}

/**
 * EXPを加算してレベルアップ処理を行う
 * @returns {{ level: number, exp: number, leveledUp: boolean, gainedLevels: number }}
 */
export function applyExpGain(currentLevel = 1, currentExp = 0, gain = 0) {
  let level = Math.max(1, Math.min(MAX_LEVEL, currentLevel));
  let exp = Math.max(0, currentExp) + Math.max(0, gain);
  let gainedLevels = 0;

  while (level < MAX_LEVEL) {
    const need = getExpForNextLevel(level);
    if (exp >= need) {
      exp -= need;
      level++;
      gainedLevels++;
    } else {
      break;
    }
  }
  if (level >= MAX_LEVEL) exp = 0;

  return {
    level,
    exp,
    leveledUp: gainedLevels > 0,
    gainedLevels,
  };
}

/**
 * 相棒の攻撃ダメージ計算
 * - 通常こうげき（normal）: 安定ダメージ
 * - とくぎ（skill）: 約1.9〜2.2倍の大ダメージ！（1発正解ボーナスも大きめ）
 */
export function calcPlayerDamage(partner, mode = 'normal', wrongCount = 0, level = 1) {
  const effAtk = getPartnerAtk(partner, level);
  const isSkill = mode === 'skill';
  const base = isSkill
    ? Math.round(effAtk * (partner.skillMult || 1.9))
    : effAtk;
  const bonus = wrongCount === 0 ? (isSkill ? 6 : 2) : 0;
  const jitter = isSkill
    ? Math.floor(Math.random() * 5) - 2
    : Math.floor(Math.random() * 3) - 1;
  return Math.max(6, base + bonus + jitter);
}

/**
 * まちがえたときの敵からの反撃ダメージ
 * 1年生が急にやられないよう調整しつつ、まちがえ続けると緊張感が出るようにする
 */
export function calcEnemyDamage(enemy, partnerMaxHp) {
  const minSafe = Math.max(4, Math.floor(partnerMaxHp * 0.08));
  const raw = Math.round(enemy.atk * 0.95);
  return Math.max(minSafe, raw);
}

/**
 * アニマルカードでのふういん成功率（0〜100%）
 * HPがひくいほど成功しやすい。HP 0 は 100%。
 */
export function calcSealChance(enemyHp, enemyMaxHp, isBoss = false) {
  if (enemyHp <= 0) return 100;
  const ratio = enemyHp / enemyMaxHp;
  let chance = Math.round((1 - ratio * 0.85) * 100);
  if (isBoss) chance -= 10;
  return Math.max(15, Math.min(98, chance));
}

/**
 * ふういん成功率を1年生にもわかりやすい文章と色で返す
 */
export function getSealChanceText(chance) {
  if (chance >= 85) {
    return { text: 'ふういん するなら いま！', color: '#ffd942' };
  }
  if (chance >= 60) {
    return { text: 'けっこう ふういん できる！', color: '#84f26b' };
  }
  if (chance >= 35) {
    return { text: 'ふういん できるかも！', color: '#9ee8ff' };
  }
  return { text: 'ふういん しにくい', color: '#ffcf99' };
}

/**
 * カードを投げたときの判定
 */
export function attemptSeal(enemyHp, enemyMaxHp, isBoss = false) {
  const chance = calcSealChance(enemyHp, enemyMaxHp, isBoss);
  const roll = Math.random() * 100;
  return {
    success: roll < chance,
    chance,
  };
}

/**
 * 強制保護（ゲームオーバー）判定
 * HANDOVER.md仕様: 相棒のHPが全体の5%以下になると「いきものきょうかい」が保護！
 */
export function isRescueTriggered(partnerHp, partnerMaxHp) {
  return partnerHp <= Math.max(1, Math.floor(partnerMaxHp * 0.05));
}

/**
 * 強制保護ラインのHP値（表示用）
 */
export function getRescueThreshold(partnerMaxHp) {
  return Math.max(1, Math.floor(partnerMaxHp * 0.05));
}
