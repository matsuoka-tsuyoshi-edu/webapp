@echo off
chcp 65001 > nul
echo ==================================================
echo   WebAnimationKit ローカルサーバーを起動中...
echo ==================================================
echo.
echo ブラウザで http://localhost:8080/ を開きます。
echo 終了するときはこの黒い画面を閉じてください。
echo.

start "" "http://localhost:8080/"
python -m http.server 8080
