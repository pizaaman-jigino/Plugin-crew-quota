#!/bin/sh
PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export PATH
cd "$(dirname "$0")" || exit 1
if command -v node >/dev/null 2>&1; then
  node ./install.cjs
  status=$?
else
  printf '%s\n' '请先从 https://nodejs.org/ 安装 Node.js 24 LTS。' 'Install Node.js 24 LTS from https://nodejs.org/.'
  status=1
fi
printf '%s' '按回车关闭。 / Press Enter to close. '
read -r answer
exit "$status"
