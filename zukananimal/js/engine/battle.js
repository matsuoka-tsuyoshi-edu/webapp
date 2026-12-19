/**
 * battle.js — バトル・ダメージ・アニマルカードふういん・強制保護ロジック
 */

/**
 * 相棒の攻撃ダメージ計算
 */
export function calcPlayerDamage(partner, mode = 'normal', wrongCount = 0) {
  const base = mode === 'skill' ? Math.round(partner.atk * (partner.skillMult || 1.9)) : partner.atk;
  // 1発正解ボーナス
  const bonus = wrongCount === 0 ? 4 : 0;
  // ほんの少しランダム幅（±2）
  const jitter = Math.floor(Math.random() * 5) - 2;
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
  const ratio = enemyHp / enemyMaxHp; // 0..1
  let chance = Math.round((1 - ratio * 0.85) * 100);
  if (isBoss) chance -= 10;
  return Math.max(15, Math.min(98, chance));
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
