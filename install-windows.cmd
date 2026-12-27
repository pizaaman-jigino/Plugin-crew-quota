@echo off
setlocal
chcp 65001 >nul
set "NODE_EXE="
for %%E in (node.exe) do set "NODE_EXE=%%~$PATH:E"
if not defined NODE_EXE (
  echo 请先从 https://nodejs.org/ 安装 Node.js 24 LTS，再重新打开本文件。
  echo Install Node.js 24 LTS from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)
"%NODE_EXE%" "%~dp0install.cjs"
set "RESULT=%ERRORLEVEL%"
echo 按任意键关闭。 / Press any key to close.
pause >nul
exit /b %RESULT%
