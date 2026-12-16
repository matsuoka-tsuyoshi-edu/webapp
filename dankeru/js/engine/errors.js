/**
 * だんける (Dunkel) - 新DNCLエラー定義
 * 小学校高学年にもわかりやすい日本語のエラーメッセージを表現します。
 */

export class DnclError extends Error {
  /**
   * @param {string} message 子ども向けのわかりやすい説明メッセージ
   * @param {number} line エラーが発生した行番号（1始まり）
   * @param {'syntax'|'runtime'|'limit'} [kind='syntax'] エラーの種類
   * @param {string} [hint=''] なおし方のヒント
   */
  constructor(message, line = 1, kind = 'syntax', hint = '') {
    super(message);
    this.name = 'DnclError';
    this.line = line;
    this.kind = kind;
    this.hint = hint;
  }
}
