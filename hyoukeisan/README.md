# まなび表計算（配布用パッケージ）

小学校高学年から中学校技術科の授業で使える、軽快な表計算Webアプリの配布用フォルダ（`dist`）です。

## 構成ファイル

- `index.html` / `css/` / `js/` / `version.json` : アプリケーション本体
- `.htaccess` / `_headers` : Webサーバー側でのキャッシュ完全無効化設定
- `manual/` : Word・PowerPoint に落とし込み可能なマニュアルドキュメント一式
- `CHANGELOG.md` : アップデートログ
- `LICENSE` : MIT License 全文

## ライセンスと外部依存の明記

- 本ソフトウェアは **MIT License** で提供されます（詳細は同フォルダ内の `LICENSE` をご覧ください）。
- 本アプリは **サードパーティ製ライブラリや外部CDNを一切使用しない完全ゼロ依存設計**（Pure Vanilla JavaScript + HTML + CSS）です。Excel（`.xlsx`）のZIP圧縮・展開およびOpenXML読み書き、統計計算、SVGグラフ描画もすべて標準Web APIと独自実装（MIT License）で構成されているため、追加で明記すべきサードパーティライセンスはありません。
- ブラウザ標準機能として、ZIP圧縮展開（`CompressionStream` / `DecompressionStream`、非対応環境向けPure JS Inflateフォールバック搭載）、Web Share API（AirDrop等のファイル共有）、印刷機能（`window.print()`）を利用しています。
