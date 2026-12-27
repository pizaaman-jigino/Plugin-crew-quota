#!/bin/sh
PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export PATH
cd "$(dirname "$0")" || exit 1
if command -v node >/dev/null 2>&1; then
  node ./install.cjs
  status=$?
else
  printf '%s\n' '请先从 https://nodejs.org/ 安装 Node.js 24 LTS。'
  status=1
fi
printf '%s' '按回车关闭。'
read -r answer
exit "$status"
