@echo off
chcp 65001 > nul
echo ==================================================
echo   WebAnimationKit を起動しています...
echo ==================================================

rem 既定のブラウザで直接 index.html を開く（サーバー不要で動作します）
start "" "%~dp0index.html"

exit
