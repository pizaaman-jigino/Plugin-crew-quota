@echo off
setlocal
chcp 65001 >nul
set "NODE_EXE="
for %%E in (node.exe) do set "NODE_EXE=%%~$PATH:E"
if not defined NODE_EXE (
  echo 请先从 https://nodejs.org/ 安装 Node.js 24 LTS，再重新打开本文件。
  pause
  exit /b 1
)
"%NODE_EXE%" "%~dp0install.cjs"
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
