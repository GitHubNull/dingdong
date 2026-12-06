#!/bin/sh
# 从现有版本复制骨架 + 同步 shared 素材，创建新试验版本。
# 用法: sh new-version.sh v02-xxx [--from v01-keynote]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
PROMO=$(cd "$HERE/.." && pwd)
SKILL=${SKILL:-/home/wgh/.qoder/skills/motion-showreel}
NAME=${1:?usage: new-version.sh <vNN-name> [--from <version-dir>]}
FROM=""
if [ "${2:-}" = "--from" ]; then FROM=${3:?--from 需要版本目录名}; fi
V="$PROMO/$NAME"
if [ -e "$V/index.html" ]; then echo "✗ $V/index.html 已存在，换一个版本名"; exit 1; fi
mkdir -p "$V"
sh "$SKILL/scripts/scaffold.sh" "$V" --audio synth
sh "$HERE/sync-shared.sh" "$V"
if [ -n "$FROM" ]; then
  for f in index.html scene.js scene-motion.js scene-kit.js fx.js interactions.js motion.js cover.js copy.js timeline.js score.mjs brief.md; do
    if [ -f "$PROMO/$FROM/$f" ]; then cp -p "$PROMO/$FROM/$f" "$V/$f"; fi
  done
  echo "✓ 已从 $FROM 复制源码"
fi
http_proxy=${http_proxy:-} https_proxy=${https_proxy:-} sh "$HERE/make-cjk-subset.sh" "$V"
echo "✓ 新版本就绪: $V"
